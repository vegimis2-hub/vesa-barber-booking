import { createClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { Database } from "@/integrations/supabase/types";
import {
  ANY_BARBER_ID,
  formatMinutesToTime,
  getNextOpenDate,
  isShopOpenDate,
  MAX_BOOKING_DAYS_AHEAD,
  parseIsoDate,
  parseTimeToMinutes,
  resolveAvailableBarberId,
  SHOP_CLOSE_MINUTES,
  SHOP_OPEN_MINUTES,
  toIsoDateUtc,
  type BookedSlot,
  type ShopBarber,
  type ShopService,
} from "@/lib/booking-schedule";

function createServerPublicClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) {
    throw new Error("Lovable Cloud configuration is missing on the server");
  }
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

function generateConfirmationCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = "";
  for (const byte of bytes) {
    suffix += alphabet[byte % alphabet.length] ?? "A";
  }
  return `VESA-${suffix}`;
}

const dateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format"),
});

const createBookingSchema = z.object({
  serviceId: z.string().uuid("Please select a valid service"),
  barberId: z.union([z.literal(ANY_BARBER_ID), z.string().uuid("Please select a valid barber")]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a valid date"),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Please pick a valid time slot"),
  customerName: z.string().trim().min(2, "Please enter your name").max(80),
  customerPhone: z
    .string()
    .trim()
    .min(7, "Please enter a valid phone number")
    .max(30)
    .refine((val) => val.replace(/\D/g, "").length >= 7, "Please enter a valid phone number"),
  customerEmail: z
    .string()
    .trim()
    .max(120)
    .refine(
      (val) => val.length === 0 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      "Please enter a valid email address",
    ),
  notes: z.string().trim().max(300),
});

export interface BookingCatalog {
  services: ShopService[];
  barbers: ShopBarber[];
  todayDate: string;
  initialDate: string;
  initialBookedSlots: BookedSlot[];
}

export interface BookingConfirmationData {
  id: string;
  confirmationCode: string;
  serviceName: string;
  barberName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  priceCents: number;
  customerName: string;
  customerPhone: string;
}

export const getBookingCatalog = createServerFn({ method: "GET" }).handler(
  async (): Promise<BookingCatalog> => {
    const supabase = createServerPublicClient();
    const todayDate = toIsoDateUtc(new Date());
    const initialDate = getNextOpenDate(todayDate);

    const [servicesRes, barbersRes, slotsRes] = await Promise.all([
      supabase
        .from("services")
        .select("id, name, description, duration_minutes, price_cents")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("barbers")
        .select("id, name, role")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.rpc("get_booked_slots", { p_date: initialDate }),
    ]);

    if (servicesRes.error) throw new Error(servicesRes.error.message);
    if (barbersRes.error) throw new Error(barbersRes.error.message);
    if (slotsRes.error) throw new Error(slotsRes.error.message);

    return {
      services: servicesRes.data ?? [],
      barbers: barbersRes.data ?? [],
      todayDate,
      initialDate,
      initialBookedSlots: slotsRes.data ?? [],
    };
  },
);

export const getBookedSlots = createServerFn({ method: "GET" })
  .inputValidator((input: { date: string }) => dateSchema.parse(input))
  .handler(async ({ data }): Promise<BookedSlot[]> => {
    const supabase = createServerPublicClient();
    const { data: rows, error } = await supabase.rpc("get_booked_slots", {
      p_date: data.date,
    });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export type CreateAppointmentResult =
  | { ok: true; booking: BookingConfirmationData }
  | { ok: false; error: string };

export const createAppointment = createServerFn({ method: "POST" })
  .inputValidator((input: z.infer<typeof createBookingSchema>) => createBookingSchema.parse(input))
  .handler(async ({ data }): Promise<CreateAppointmentResult> => {
    const todayStr = toIsoDateUtc(new Date());
    const todayMs = parseIsoDate(todayStr).getTime();
    const targetMs = parseIsoDate(data.date).getTime();
    const maxMs = todayMs + MAX_BOOKING_DAYS_AHEAD * 24 * 60 * 60 * 1000;

    if (targetMs < todayMs) {
      return { ok: false, error: "Please choose today or a future date." };
    }
    if (targetMs > maxMs) {
      return { ok: false, error: "Appointments can be booked up to 60 days ahead." };
    }
    if (!isShopOpenDate(data.date)) {
      return { ok: false, error: "Vesa Barber Shop is closed on Mondays." };
    }

    const publicClient = createServerPublicClient();
    const [serviceRes, barbersRes, slotsRes] = await Promise.all([
      publicClient
        .from("services")
        .select("id, name, description, duration_minutes, price_cents")
        .eq("id", data.serviceId)
        .eq("is_active", true)
        .maybeSingle(),
      publicClient
        .from("barbers")
        .select("id, name, role")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      publicClient.rpc("get_booked_slots", { p_date: data.date }),
    ]);

    if (serviceRes.error || !serviceRes.data) {
      return { ok: false, error: "That service is no longer available." };
    }
    if (barbersRes.error || !barbersRes.data || barbersRes.data.length === 0) {
      return { ok: false, error: "Could not load barbers. Please try again." };
    }
    if (slotsRes.error) {
      return { ok: false, error: "Could not verify slot availability. Please try again." };
    }

    const service = serviceRes.data;
    const barbers = barbersRes.data;
    const bookedSlots = slotsRes.data ?? [];
    const startMinutes = parseTimeToMinutes(data.startTime);
    const endMinutes = startMinutes + service.duration_minutes;

    if (startMinutes < SHOP_OPEN_MINUTES || endMinutes > SHOP_CLOSE_MINUTES) {
      return { ok: false, error: "Selected time falls outside opening hours (9:00 AM–7:00 PM)." };
    }

    const assignedBarberId = resolveAvailableBarberId(
      data.barberId,
      barbers,
      data.startTime,
      service.duration_minutes,
      bookedSlots,
    );
    if (!assignedBarberId) {
      return { ok: false, error: "That time slot was just taken. Please pick another time." };
    }

    const assignedBarber = barbers.find((b) => b.id === assignedBarberId);
    if (!assignedBarber) {
      return { ok: false, error: "Selected barber is not available." };
    }

    const endTime = formatMinutesToTime(endMinutes);
    const confirmationCode = generateConfirmationCode();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from("appointments")
      .insert({
        confirmation_code: confirmationCode,
        service_id: service.id,
        barber_id: assignedBarber.id,
        appointment_date: data.date,
        start_time: data.startTime,
        end_time: endTime,
        customer_name: data.customerName,
        customer_phone: data.customerPhone,
        customer_email: data.customerEmail.length > 0 ? data.customerEmail : null,
        notes: data.notes.length > 0 ? data.notes : null,
      })
      .select("id, confirmation_code")
      .single();

    if (insertError) {
      if (insertError.code === "23P01") {
        return { ok: false, error: "That time slot was just taken. Please pick another time." };
      }
      console.error("Appointment insert failed:", insertError);
      return { ok: false, error: "We could not complete your booking. Please try again." };
    }

    return {
      ok: true,
      booking: {
        id: inserted.id,
        confirmationCode: inserted.confirmation_code,
        serviceName: service.name,
        barberName: assignedBarber.name,
        date: data.date,
        startTime: data.startTime,
        endTime,
        durationMinutes: service.duration_minutes,
        priceCents: service.price_cents,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
      },
    };
  });