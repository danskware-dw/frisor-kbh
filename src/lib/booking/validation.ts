import { z } from "zod";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^\d{2}:\d{2}$/;

export function isValidDateKey(date: string): boolean {
  return DATE_REGEX.test(date);
}

export function isValidTimeKey(time: string): boolean {
  return TIME_REGEX.test(time);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidPhone(phone: string): boolean {
  return phone.replace(/[^0-9]/g, "").length >= 8;
}

/** Zod schema for the POST /api/bookings request body. */
export const createBookingSchema = z.object({
  treatmentId: z.string().min(1).max(100),
  employeeId: z.string().min(1).max(100),
  date: z.string().regex(DATE_REGEX, "Ugyldig dato (YYYY-MM-DD)."),
  time: z.string().regex(TIME_REGEX, "Ugyldigt tidspunkt (HH:MM)."),
  customerName: z.string().trim().min(1, "Navn er påkrævet.").max(100, "Navnet må højst være 100 tegn."),
  customerPhone: z.string().trim().min(1, "Telefonnummer er påkrævet.").max(30, "Telefonnummeret er for langt."),
  haircutReminder: z.boolean().optional(),
  customerEmail: z.string().max(254, "E-mailadressen er for lang.").email("E-mailadressen er ugyldig."),
  notes: z.string().max(1000, "Noten må højst være 1000 tegn.").optional().default(""),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

/** Zod schema for the GET /api/availability query params. */
export const availabilityQuerySchema = z.object({
  date: z.string().regex(DATE_REGEX, "Ugyldig dato."),
  employeeId: z.string().min(1),
  treatmentId: z.string().min(1),
});
