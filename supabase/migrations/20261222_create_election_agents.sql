-- Election / Party Agents table for Edo South Senatorial District
-- Enforces unique PVC/VIN, unique bank account number, and strictly 1 active agent per LGA / per Ward.

CREATE TABLE IF NOT EXISTS public.election_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_code text UNIQUE NOT NULL,
  full_name text NOT NULL,
  phone text NOT NULL,
  email text,
  gender text,
  agent_level text NOT NULL CHECK (agent_level IN ('lga', 'ward')),
  lga text NOT NULL CHECK (
    lga IN (
      'Egor',
      'Ikpoba-Okha',
      'Oredo',
      'Orhionmwon',
      'Ovia North-East',
      'Ovia South-West',
      'Uhunmwonde'
    )
  ),
  ward text,
  polling_unit text,
  pvc_vin text NOT NULL UNIQUE,
  pvc_image_url text,
  photo_url text,
  bank_name text NOT NULL,
  account_number text NOT NULL UNIQUE,
  account_name text NOT NULL,
  verification_status text NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_at timestamptz,
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
  paid_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT election_agents_level_ward_check CHECK (
    (agent_level = 'lga' AND ward IS NULL) OR
    (agent_level = 'ward' AND ward IS NOT NULL AND length(trim(ward)) > 0)
  )
);

-- Strictly 1 active (pending or verified) LGA Collation Agent per LGA
CREATE UNIQUE INDEX IF NOT EXISTS idx_election_agents_unique_active_lga
  ON public.election_agents (lga)
  WHERE agent_level = 'lga' AND verification_status <> 'rejected';

-- Strictly 1 active (pending or verified) Ward Collation Agent per (LGA, Ward)
CREATE UNIQUE INDEX IF NOT EXISTS idx_election_agents_unique_active_ward
  ON public.election_agents (lga, ward)
  WHERE agent_level = 'ward' AND verification_status <> 'rejected';

-- Helpful lookup indexes
CREATE INDEX IF NOT EXISTS idx_election_agents_lga_ward
  ON public.election_agents (lga, ward);

CREATE INDEX IF NOT EXISTS idx_election_agents_verification_status
  ON public.election_agents (verification_status);

CREATE INDEX IF NOT EXISTS idx_election_agents_payment_status
  ON public.election_agents (payment_status);

-- Keep updated_at current on updates
CREATE OR REPLACE FUNCTION public.set_election_agents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_election_agents_updated_at ON public.election_agents;
CREATE TRIGGER trg_election_agents_updated_at
  BEFORE UPDATE ON public.election_agents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_election_agents_updated_at();

-- Enable RLS (API routes use Supabase service role key with admin session verification)
ALTER TABLE public.election_agents ENABLE ROW LEVEL SECURITY;
