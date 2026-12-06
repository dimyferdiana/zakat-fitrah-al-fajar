BEGIN;

-- A link describes an identity association, not an account's login status or role.
-- Existing accounts remain usable while administrators review the inventory.
CREATE TABLE public.contact_account_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 active boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 ended_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
 ended_at timestamptz,
 reason text NOT NULL CHECK(length(btrim(reason))>0),
 CHECK ((active AND ended_by IS NULL AND ended_at IS NULL) OR
        (NOT active AND ended_by IS NOT NULL AND ended_at IS NOT NULL))
);
CREATE UNIQUE INDEX contact_account_one_current_per_auth ON public.contact_account_links(auth_user_id) WHERE active;
-- Conservative staging rule: a current association reserves the identity even
-- when an account is disabled. An administrator must review it before reuse.
CREATE UNIQUE INDEX contact_account_one_current_per_contact ON public.contact_account_links(contact_id) WHERE active;
ALTER TABLE public.contact_account_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_account_links FROM PUBLIC, anon, authenticated;

-- The inventory is calculated from current sources, so a later customer link or
-- mapping change cannot leave a previously stored conflict flag stale.
CREATE FUNCTION public.contact_account_inventory_v1(p_page integer DEFAULT 1,p_page_size integer DEFAULT 25)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE result jsonb;
BEGIN
 IF NOT public.loan_is_admin() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 WITH customer AS (
  SELECT c.id,c.auth_user_id,c.person_id,c.is_active,c.access_paused,s.contact_id AS mapped_contact_id
  FROM public.loan_customers c LEFT JOIN public.contact_source_mappings s
   ON s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=c.person_id::text AND s.status='linked'
  WHERE c.auth_user_id IS NOT NULL
 ), evidence AS (
  SELECT l.auth_user_id,l.contact_id FROM public.contact_account_links l WHERE l.active
  UNION SELECT c.auth_user_id,c.mapped_contact_id FROM customer c WHERE c.mapped_contact_id IS NOT NULL
 ), conflicts AS (
  SELECT contact_id FROM evidence GROUP BY contact_id HAVING count(DISTINCT auth_user_id)>1
 ), inventory AS (
  SELECT a.id AS auth_user_id,a.email,u.role::text AS staff_role,u.is_active AS staff_active,
   c.id AS customer_id,c.is_active AS customer_active,c.access_paused AS customer_access_paused,
   c.person_id AS legacy_person_id,c.mapped_contact_id AS customer_contact_id,
   l.contact_id AS linked_contact_id,
   array_remove(ARRAY[
    CASE WHEN l.id IS NULL THEN 'account_unlinked' END,
    CASE WHEN u.id IS NULL AND c.id IS NULL THEN 'profile_missing' END,
    CASE WHEN c.id IS NOT NULL AND c.mapped_contact_id IS NULL THEN 'customer_identity_unreviewed' END,
    CASE WHEN l.id IS NOT NULL AND c.mapped_contact_id IS NOT NULL AND l.contact_id<>c.mapped_contact_id THEN 'customer_contact_mismatch' END,
    CASE WHEN EXISTS(SELECT 1 FROM evidence e JOIN conflicts f ON f.contact_id=e.contact_id WHERE e.auth_user_id=a.id) THEN 'multiple_accounts' END
   ],NULL) AS flags
  FROM auth.users a LEFT JOIN public.users u ON u.id=a.id
  LEFT JOIN customer c ON c.auth_user_id=a.id
  LEFT JOIN public.contact_account_links l ON l.auth_user_id=a.id AND l.active
 ), page AS (
  SELECT * FROM inventory ORDER BY auth_user_id LIMIT p_page_size OFFSET (p_page-1)*p_page_size
 )
 SELECT jsonb_build_object('total',(SELECT count(*) FROM inventory),
  'data',COALESCE((SELECT jsonb_agg(to_jsonb(page) ORDER BY auth_user_id) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.contact_account_inventory_v1(integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.contact_account_inventory_v1(integer,integer) TO authenticated;
COMMIT;
