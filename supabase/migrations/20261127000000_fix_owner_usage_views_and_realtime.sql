-- ============================================================================
-- Fix owner_checkin_usage & owner_lead_usage views, add fast real-time admin
-- feature adoption RPC, and enable Supabase Realtime on guest_checkins & leads.
-- ============================================================================

-- 1. Recreate owner_lead_usage attributing leads via current property owner with fallback to lead.owner_id
DROP VIEW IF EXISTS public.owner_lead_usage;
CREATE OR REPLACE VIEW public.owner_lead_usage AS
WITH resolved_leads AS (
  SELECT
    l.id,
    COALESCE(p.owner_id, l.owner_id) AS resolved_owner_id,
    l.created_at
  FROM public.leads l
  LEFT JOIN public.properties p ON p.id = l.property_id
)
SELECT
  o.id AS owner_id,
  o.name AS owner_name,
  o.email AS owner_email,
  COALESCE(COUNT(rl.id), 0)::bigint AS total_leads,
  MAX(rl.created_at) AS last_activity
FROM public.owners o
LEFT JOIN resolved_leads rl ON rl.resolved_owner_id = o.id
GROUP BY o.id, o.name, o.email;

-- 2. Recreate owner_checkin_usage attributing check-ins via current property owner with fallback to guest_checkins.owner_id
DROP VIEW IF EXISTS public.owner_checkin_usage;
CREATE OR REPLACE VIEW public.owner_checkin_usage AS
WITH resolved_checkins AS (
  SELECT
    gc.id,
    COALESCE(p.owner_id, gc.owner_id) AS resolved_owner_id,
    gc.created_at
  FROM public.guest_checkins gc
  LEFT JOIN public.properties p ON p.id = gc.property_id
)
SELECT
  o.id AS owner_id,
  o.name AS owner_name,
  o.email AS owner_email,
  COALESCE(COUNT(rc.id), 0)::bigint AS total_checkins,
  MAX(rc.created_at) AS last_activity
FROM public.owners o
LEFT JOIN resolved_checkins rc ON rc.resolved_owner_id = o.id
GROUP BY o.id, o.name, o.email;

GRANT SELECT ON public.owner_lead_usage TO authenticated, service_role;
GRANT SELECT ON public.owner_checkin_usage TO authenticated, service_role;

-- 3. Fast single-query RPC for Admin Dashboard real-time feature adoption (no row caps, bypasses RLS)
CREATE OR REPLACE FUNCTION public.get_admin_feature_adoption()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead_usage JSONB;
  v_checkin_usage JSONB;
  v_total_checkins BIGINT;
  v_total_leads BIGINT;
BEGIN
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'owner_id', owner_id,
        'owner_name', owner_name,
        'owner_email', owner_email,
        'total_leads', total_leads,
        'last_activity', last_activity
      )
      ORDER BY total_leads DESC, last_activity DESC NULLS LAST, owner_name ASC
    ),
    '[]'::jsonb
  )
  INTO v_lead_usage
  FROM public.owner_lead_usage;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'owner_id', owner_id,
        'owner_name', owner_name,
        'owner_email', owner_email,
        'total_checkins', total_checkins,
        'last_activity', last_activity
      )
      ORDER BY total_checkins DESC, last_activity DESC NULLS LAST, owner_name ASC
    ),
    '[]'::jsonb
  )
  INTO v_checkin_usage
  FROM public.owner_checkin_usage;

  SELECT COUNT(*) INTO v_total_checkins FROM public.guest_checkins;
  SELECT COUNT(*) INTO v_total_leads FROM public.leads;

  RETURN jsonb_build_object(
    'leadUsage', v_lead_usage,
    'checkinUsage', v_checkin_usage,
    'totalCheckins', v_total_checkins,
    'totalLeads', v_total_leads
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_feature_adoption() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_feature_adoption() TO service_role;

-- 4. Enable Supabase Realtime publication for guest_checkins and leads (idempotent)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.guest_checkins;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.leads;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;
