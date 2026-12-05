import { z } from "zod";
import { BLOOD_GROUPS, URGENCY_LEVELS } from "@/lib/blood";

export const createEmergencyRequestSchema = z.object({
  requester_name: z
    .string()
    .trim()
    .min(2, { error: "Requester or patient contact name is required." })
    .max(120, { error: "Name must be 120 characters or fewer." }),
  hospital_name: z
    .string()
    .trim()
    .min(2, { error: "Hospital or medical center name is required." })
    .max(160, { error: "Hospital name must be 160 characters or fewer." }),
  patient_blood_group: z.enum(BLOOD_GROUPS, {
    error: "Please select the required blood group.",
  }),
  units_needed: z
    .number({ error: "Units needed must be a number." })
    .int({ error: "Units needed must be a whole number." })
    .min(1, { error: "At least 1 unit is required." })
    .max(20, { error: "Maximum 20 units per emergency request." }),
  urgency: z.enum(URGENCY_LEVELS, {
    error: "Please select an urgency level.",
  }),
  contact_phone: z
    .string()
    .trim()
    .min(7, { error: "Please enter a valid emergency contact phone number." })
    .max(30, { error: "Contact phone number is too long." }),
  city: z
    .string()
    .trim()
    .min(2, { error: "City or locality is required." })
    .max(100, { error: "City name must be 100 characters or fewer." }),
  lat: z
    .number({ error: "Please drop a pin on the map for the hospital location." })
    .min(-90, { error: "Latitude must be between -90 and 90." })
    .max(90, { error: "Latitude must be between -90 and 90." }),
  lng: z
    .number({ error: "Please drop a pin on the map for the hospital location." })
    .min(-180, { error: "Longitude must be between -180 and 180." })
    .max(180, { error: "Longitude must be between -180 and 180." }),
  search_radius_km: z
    .number({ error: "Search radius must be a number." })
    .int({ error: "Search radius must be a whole number." })
    .min(1, { error: "Minimum search radius is 1 km." })
    .max(100, { error: "Maximum search radius is 100 km." }),
});

export type CreateEmergencyRequestInput = z.infer<
  typeof createEmergencyRequestSchema
>;

export const respondToRequestSchema = z.object({
  action: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .pipe(
      z.enum(["ACCEPTED", "DECLINED"], {
        error: "Action must be ACCEPTED or DECLINED.",
      })
    ),
  token: z.uuid({ error: "Invalid response token." }).optional(),
});

export const updateRequestStatusSchema = z.object({
  status: z
    .string()
    .trim()
    .transform((val) => {
      const upper = val.toUpperCase();
      if (upper === "CANCELLED" || upper === "CANCELED") return "EXPIRED";
      return upper;
    })
    .pipe(
      z.enum(["OPEN", "PARTIAL", "FULFILLED", "EXPIRED"], {
        error: "Status must be OPEN, PARTIAL, FULFILLED, or EXPIRED.",
      })
    ),
});
