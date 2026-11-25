-- 1. Services table
CREATE TABLE public.services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 240),
  price_cents integer NOT NULL CHECK (price_cents >= 0),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.services TO anon, authenticated;
GRANT ALL ON public.services TO service_role;

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active services"
  ON public.services
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- 2. Barbers table
CREATE TABLE public.barbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.barbers TO anon, authenticated;
GRANT ALL ON public.barbers TO service_role;

ALTER TABLE public.barbers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active barbers"
  ON public.barbers
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- 3. Appointments table (private PII; written via server function, availability exposed via RPC)
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  confirmation_code text NOT NULL UNIQUE,
  service_id uuid NOT NULL REFERENCES public.services(id),
  barber_id uuid NOT NULL REFERENCES public.barbers(id),
  appointment_date date NOT NULL,
  start_time text NOT NULL CHECK (start_time ~ '^\d{2}:\d{2}$'),
  end_time text NOT NULL CHECK (end_time ~ '^\d{2}:\d{2}$' AND end_time > start_time),
  customer_name text NOT NULL CHECK (length(trim(customer_name)) > 0),
  customer_phone text NOT NULL CHECK (length(trim(customer_phone)) > 0),
  customer_email text,
  notes text,
  status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.appointments TO service_role;

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_appointments_barber_date_active
  ON public.appointments (barber_id, appointment_date)
  WHERE status = 'confirmed';

-- 4. Overlap prevention trigger with per-barber-date advisory lock
CREATE OR REPLACE FUNCTION public.prevent_appointment_overlap()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status <> 'confirmed' THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.barber_id::text || ':' || NEW.appointment_date::text)
  );

  IF EXISTS (
    SELECT 1
    FROM public.appointments a
    WHERE a.barber_id = NEW.barber_id
      AND a.appointment_date = NEW.appointment_date
      AND a.status = 'confirmed'
      AND a.id <> NEW.id
      AND a.start_time < NEW.end_time
      AND a.end_time > NEW.start_time
  ) THEN
    RAISE EXCEPTION 'Selected time slot is no longer available'
      USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_appointment_overlap
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_appointment_overlap();

-- 5. Privacy-safe availability RPC (returns only taken intervals, never customer PII)
CREATE OR REPLACE FUNCTION public.get_booked_slots(p_date date)
RETURNS TABLE (
  barber_id uuid,
  start_time text,
  end_time text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT a.barber_id, a.start_time, a.end_time
  FROM public.appointments a
  WHERE a.appointment_date = p_date
    AND a.status = 'confirmed'
  ORDER BY a.start_time ASC;
$$;

REVOKE ALL ON FUNCTION public.get_booked_slots(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_booked_slots(date) TO anon, authenticated, service_role;

-- 6. Standard starter services and barbers for Vesa Barber Shop
INSERT INTO public.services (name, description, duration_minutes, price_cents, sort_order) VALUES
  ('Classic Haircut', 'Scissor cut, clipper taper, neck shave, and styled finish.', 30, 3500, 1),
  ('Skin Fade', 'Zero-to-blend precision fade finished with a hot towel.', 40, 4200, 2),
  ('Beard Trim & Shape', 'Straight-razor line-up, sculpt, and conditioning oil.', 20, 2200, 3),
  ('Cut & Beard Combo', 'Tailored haircut paired with full beard sculpt and hot towel.', 60, 5800, 4);

INSERT INTO public.barbers (name, role, sort_order) VALUES
  ('Vesa', 'Master Barber & Founder', 1),
  ('Arben', 'Senior Barber', 2),
  ('Leo', 'Fade & Beard Specialist', 3);