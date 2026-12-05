export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const URGENCY_LEVELS = ["CRITICAL", "HIGH", "STANDARD"] as const;
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];

export const REQUEST_STATUSES = [
  "OPEN",
  "PARTIAL",
  "FULFILLED",
  "EXPIRED",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/**
 * Exact Red Blood Cell (RBC) ABO/Rh recipient compatibility matrix.
 * Key = patient/recipient blood group; Value = compatible donor blood groups.
 * Mirrors public.find_eligible_donors in supabase/migrations/001_init.sql.
 */
export const COMPATIBLE_DONOR_MAP: Record<BloodGroup, readonly BloodGroup[]> = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

export function isBloodGroup(value: unknown): value is BloodGroup {
  return (
    typeof value === "string" &&
    (BLOOD_GROUPS as readonly string[]).includes(value)
  );
}

/**
 * Returns all donor blood groups that can safely donate RBCs to a patient
 * with the specified blood group.
 */
export function getCompatibleDonorGroups(
  neededBloodGroup: BloodGroup
): readonly BloodGroup[] {
  return COMPATIBLE_DONOR_MAP[neededBloodGroup];
}

/**
 * Returns true if a donor with `donorGroup` can safely donate RBCs to a
 * patient with `recipientGroup`.
 */
export function canDonateTo(
  donorGroup: BloodGroup,
  recipientGroup: BloodGroup
): boolean {
  return COMPATIBLE_DONOR_MAP[recipientGroup].includes(donorGroup);
}

export const DONATION_COOLDOWN_DAYS = 90;

const MS_PER_DAY = 86_400_000;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface DonationEligibility {
  isEligible: boolean;
  daysRemaining: number;
  nextEligibleDate: string | null;
}

function parseIsoDateToUtcMs(dateString: string): number | null {
  const match = ISO_DATE_PATTERN.exec(dateString.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return utcMs;
}

function formatUtcMsToIsoDate(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

/**
 * Calculates 90-day medical donation eligibility from a donor's last_donation_date.
 * Accepts a `YYYY-MM-DD` string (or null/undefined if the donor has never logged a donation).
 */
export function getDonationEligibility(
  lastDonationDate: string | null | undefined,
  referenceDate: Date = new Date()
): DonationEligibility {
  if (!lastDonationDate) {
    return {
      isEligible: true,
      daysRemaining: 0,
      nextEligibleDate: null,
    };
  }

  const donationUtcMs = parseIsoDateToUtcMs(lastDonationDate);
  if (donationUtcMs === null) {
    return {
      isEligible: true,
      daysRemaining: 0,
      nextEligibleDate: null,
    };
  }

  const nextEligibleUtcMs = donationUtcMs + DONATION_COOLDOWN_DAYS * MS_PER_DAY;
  const todayUtcMs = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const nextEligibleDate = formatUtcMsToIsoDate(nextEligibleUtcMs);

  if (todayUtcMs >= nextEligibleUtcMs) {
    return {
      isEligible: true,
      daysRemaining: 0,
      nextEligibleDate,
    };
  }

  const daysRemaining = Math.ceil((nextEligibleUtcMs - todayUtcMs) / MS_PER_DAY);

  return {
    isEligible: false,
    daysRemaining,
    nextEligibleDate,
  };
}

/**
 * Formats today's local calendar date as YYYY-MM-DD for date input bounds and defaults.
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
