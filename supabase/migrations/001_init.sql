-- ============================================================================
-- 001_init.sql: Community Blood Donor Registry & Emergency Request System
-- ============================================================================

-- 1. Enable PostGIS for exact Earth-curvature distance calculations
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Donors Table (1-to-1 with Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.donors (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  blood_group TEXT NOT NULL CHECK (
    blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
  ),
  phone TEXT NOT NULL CHECK (char_length(trim(phone)) >= 7),
  email TEXT NOT NULL,
  city TEXT NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  last_donation_date DATE,
  is_available BOOLEAN NOT NULL DEFAULT true,
  push_subscription JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Emergency Blood Requests Table
CREATE TABLE IF NOT EXISTS public.emergency_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_name TEXT NOT NULL,
  hospital_name TEXT NOT NULL,
  patient_blood_group TEXT NOT NULL CHECK (
    patient_blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
  ),
  units_needed INT NOT NULL DEFAULT 1 CHECK (units_needed BETWEEN 1 AND 20),
  units_fulfilled INT NOT NULL DEFAULT 0 CHECK (units_fulfilled >= 0),
  urgency TEXT NOT NULL DEFAULT 'HIGH' CHECK (
    urgency IN ('CRITICAL', 'HIGH', 'STANDARD')
  ),
  contact_phone TEXT NOT NULL,
  city TEXT NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  search_radius_km INT NOT NULL DEFAULT 15 CHECK (search_radius_km BETWEEN 1 AND 100),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'PARTIAL', 'FULFILLED', 'EXPIRED')
  ),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Request Notifications & One-Click Donor Handshake Tokens
CREATE TABLE IF NOT EXISTS public.request_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.emergency_requests(id) ON DELETE CASCADE,
  donor_id UUID NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('EMAIL', 'PUSH')),
  delivery_status TEXT NOT NULL DEFAULT 'SENT',
  donor_response TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    donor_response IN ('PENDING', 'ACCEPTED', 'DECLINED')
  ),
  response_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  distance_km NUMERIC(6, 2),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  UNIQUE (request_id, donor_id, channel)
);

-- 5. Verified Donation History Logs
CREATE TABLE IF NOT EXISTS public.donation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id UUID NOT NULL REFERENCES public.donors(id) ON DELETE CASCADE,
  request_id UUID REFERENCES public.emergency_requests(id) ON DELETE SET NULL,
  donated_at DATE NOT NULL DEFAULT CURRENT_DATE,
  verified_by_hospital BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Spatial & Lookup Indexes
CREATE INDEX IF NOT EXISTS idx_donors_location ON public.donors USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_donors_blood_avail ON public.donors (blood_group, is_available);
CREATE INDEX IF NOT EXISTS idx_requests_location ON public.emergency_requests USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.emergency_requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_token ON public.request_notifications (response_token);

-- 7. Trigger: Automatically update donor cooldown when a donation is logged
CREATE OR REPLACE FUNCTION public.sync_last_donation_date()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.donors
  SET last_donation_date = GREATEST(COALESCE(last_donation_date, NEW.donated_at), NEW.donated_at),
      updated_at = now()
  WHERE id = NEW.donor_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_last_donation ON public.donation_logs;
CREATE TRIGGER trg_sync_last_donation
AFTER INSERT ON public.donation_logs
FOR EACH ROW
EXECUTE FUNCTION public.sync_last_donation_date();

-- 8. Row-Level Security (RLS) Policies
ALTER TABLE public.donors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_logs ENABLE ROW LEVEL SECURITY;

-- Donors: Only the authenticated donor can view/insert/update their own profile (zero public PII exposure)
CREATE POLICY "Donors read own profile" ON public.donors
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Donors insert own profile" ON public.donors
  FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY "Donors update own profile" ON public.donors
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Emergency Requests: Requesters manage their own full records
CREATE POLICY "Users read own created requests" ON public.emergency_requests
  FOR SELECT USING (auth.uid() = created_by);

CREATE POLICY "Authenticated users create requests" ON public.emergency_requests
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Creators update own requests" ON public.emergency_requests
  FOR UPDATE USING (auth.uid() = created_by) WITH CHECK (auth.uid() = created_by);

-- Notifications: Donors see alerts sent to them; requesters see responses to their requests
CREATE POLICY "Donors and requesters read relevant notifications" ON public.request_notifications
  FOR SELECT USING (
    auth.uid() = donor_id
    OR EXISTS (
      SELECT 1 FROM public.emergency_requests er
      WHERE er.id = request_id AND er.created_by = auth.uid()
    )
  );

-- Donation Logs: Donors read their own verified history
CREATE POLICY "Donors read own donation logs" ON public.donation_logs
  FOR SELECT USING (auth.uid() = donor_id);

-- 9. Safe Public View for Active Requests (hides requester contact_phone until accepted)
CREATE OR REPLACE VIEW public.public_emergency_requests AS
SELECT
  id,
  hospital_name,
  patient_blood_group,
  units_needed,
  units_fulfilled,
  urgency,
  city,
  ST_Y(location::geometry) AS lat,
  ST_X(location::geometry) AS lng,
  search_radius_km,
  status,
  created_at
FROM public.emergency_requests
WHERE status IN ('OPEN', 'PARTIAL');

GRANT SELECT ON public.public_emergency_requests TO anon, authenticated;

-- 10. Helper RPC: Upsert Donor Profile with Clean Lat/Lng Coordinates
CREATE OR REPLACE FUNCTION public.upsert_donor_profile(
  p_full_name TEXT,
  p_blood_group TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_city TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_last_donation_date DATE DEFAULT NULL,
  p_is_available BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  INSERT INTO public.donors (
    id, full_name, blood_group, phone, email, city, location, last_donation_date, is_available, updated_at
  )
  VALUES (
    v_user_id,
    p_full_name,
    p_blood_group,
    p_phone,
    p_email,
    p_city,
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    p_last_donation_date,
    p_is_available,
    now()
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    blood_group = EXCLUDED.blood_group,
    phone = EXCLUDED.phone,
    email = EXCLUDED.email,
    city = EXCLUDED.city,
    location = EXCLUDED.location,
    last_donation_date = EXCLUDED.last_donation_date,
    is_available = EXCLUDED.is_available,
    updated_at = now();

  RETURN jsonb_build_object('success', true, 'donor_id', v_user_id);
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_donor_profile TO authenticated;

-- 11. Helper RPC: Create Emergency Request (Server-Side Service Role Only)
CREATE OR REPLACE FUNCTION public.create_emergency_request(
  p_requester_name TEXT,
  p_hospital_name TEXT,
  p_patient_blood_group TEXT,
  p_units_needed INT,
  p_urgency TEXT,
  p_contact_phone TEXT,
  p_city TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_search_radius_km INT,
  p_created_by UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request_id UUID;
BEGIN
  INSERT INTO public.emergency_requests (
    requester_name, hospital_name, patient_blood_group, units_needed,
    urgency, contact_phone, city, location, search_radius_km, created_by
  )
  VALUES (
    p_requester_name,
    p_hospital_name,
    p_patient_blood_group,
    p_units_needed,
    p_urgency,
    p_contact_phone,
    p_city,
    ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
    p_search_radius_km,
    p_created_by
  )
  RETURNING id INTO v_request_id;

  RETURN v_request_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_emergency_request FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_emergency_request TO service_role;

-- 12. Core Medical & Geospatial Matching Engine (Server-Side Service Role Only)
CREATE OR REPLACE FUNCTION public.find_eligible_donors(
  req_blood_group TEXT,
  req_lat DOUBLE PRECISION,
  req_lng DOUBLE PRECISION,
  radius_km DOUBLE PRECISION DEFAULT 15
)
RETURNS TABLE (
  donor_id UUID,
  full_name TEXT,
  blood_group TEXT,
  email TEXT,
  phone TEXT,
  push_subscription JSONB,
  distance_km NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  req_point GEOGRAPHY := ST_SetSRID(ST_MakePoint(req_lng, req_lat), 4326)::geography;
  compatible_groups TEXT[];
BEGIN
  -- Exact Red Blood Cell (RBC) ABO/Rh Recipient Compatibility Matrix
  compatible_groups := CASE req_blood_group
    WHEN 'O-'  THEN ARRAY['O-']
    WHEN 'O+'  THEN ARRAY['O-', 'O+']
    WHEN 'A-'  THEN ARRAY['O-', 'A-']
    WHEN 'A+'  THEN ARRAY['O-', 'O+', 'A-', 'A+']
    WHEN 'B-'  THEN ARRAY['O-', 'B-']
    WHEN 'B+'  THEN ARRAY['O-', 'O+', 'B-', 'B+']
    WHEN 'AB-' THEN ARRAY['O-', 'A-', 'B-', 'AB-']
    WHEN 'AB+' THEN ARRAY['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']
    ELSE ARRAY[]::TEXT[]
  END;

  RETURN QUERY
  SELECT
    d.id AS donor_id,
    d.full_name,
    d.blood_group,
    d.email,
    d.phone,
    d.push_subscription,
    ROUND((ST_Distance(d.location, req_point) / 1000.0)::NUMERIC, 2) AS distance_km
  FROM public.donors d
  WHERE d.is_available = true
    AND d.blood_group = ANY(compatible_groups)
    AND (d.last_donation_date IS NULL OR d.last_donation_date <= (CURRENT_DATE - INTERVAL '90 days'))
    AND ST_DWithin(d.location, req_point, radius_km * 1000.0)
  ORDER BY ST_Distance(d.location, req_point) ASC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.find_eligible_donors FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_eligible_donors TO service_role;

-- 13. Public Anonymized Donor Supply Counter (Zero PII Exposed)
CREATE OR REPLACE FUNCTION public.get_anonymized_donor_supply(
  center_lat DOUBLE PRECISION,
  center_lng DOUBLE PRECISION,
  radius_km DOUBLE PRECISION DEFAULT 25
)
RETURNS TABLE (
  blood_group TEXT,
  eligible_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  center_point GEOGRAPHY := ST_SetSRID(ST_MakePoint(center_lng, center_lat), 4326)::geography;
BEGIN
  RETURN QUERY
  SELECT
    d.blood_group,
    COUNT(*)::BIGINT AS eligible_count
  FROM public.donors d
  WHERE d.is_available = true
    AND (d.last_donation_date IS NULL OR d.last_donation_date <= (CURRENT_DATE - INTERVAL '90 days'))
    AND ST_DWithin(d.location, center_point, radius_km * 1000.0)
  GROUP BY d.blood_group
  ORDER BY d.blood_group;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_anonymized_donor_supply TO anon, authenticated;