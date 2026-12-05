import { z } from "zod";
import { BLOOD_GROUPS } from "@/lib/blood";

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));

  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function getMaxTimezoneSafeIsoDate(): string {
  // Allow +24h buffer over UTC to accommodate users ahead of UTC near midnight.
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

export const donorProfileSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, { error: "Full name must be at least 2 characters." })
    .max(120, { error: "Full name must be 120 characters or fewer." }),
  blood_group: z.enum(BLOOD_GROUPS, {
    error: "Please select a valid ABO/Rh blood group.",
  }),
  phone: z
    .string()
    .trim()
    .min(7, { error: "Phone number must be at least 7 characters." })
    .max(30, { error: "Phone number is too long." }),
  city: z
    .string()
    .trim()
    .min(2, { error: "City or neighborhood name is required." })
    .max(100, { error: "City name must be 100 characters or fewer." }),
  lat: z
    .number({ error: "Please select your location pin on the map." })
    .min(-90, { error: "Latitude must be between -90 and 90." })
    .max(90, { error: "Latitude must be between -90 and 90." }),
  lng: z
    .number({ error: "Please select your location pin on the map." })
    .min(-180, { error: "Longitude must be between -180 and 180." })
    .max(180, { error: "Longitude must be between -180 and 180." }),
  last_donation_date: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null))
    .refine(
      (val) => val === null || isValidIsoCalendarDate(val),
      { error: "Last donation date must be a valid YYYY-MM-DD date." }
    )
    .refine(
      (val) => val === null || val <= getMaxTimezoneSafeIsoDate(),
      { error: "Last donation date cannot be in the future." }
    ),
  is_available: z.boolean(),
});

export type DonorProfileInput = z.infer<typeof donorProfileSchema>;

export const logDonationSchema = z.object({
  donated_at: z
    .string()
    .trim()
    .refine(isValidIsoCalendarDate, {
      error: "Donation date must be a valid YYYY-MM-DD date.",
    })
    .refine((val) => val <= getMaxTimezoneSafeIsoDate(), {
      error: "Donation date cannot be in the future.",
    }),
});

export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ error: "Invalid push subscription endpoint URL." }),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1, { error: "Missing p256dh key." }),
    auth: z.string().min(1, { error: "Missing auth key." }),
  }),
});
