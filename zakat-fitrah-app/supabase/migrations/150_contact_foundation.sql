BEGIN;

-- New contacts contain individuals only. Legacy rows remain untouched until reviewed.
CREATE TABLE public.contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 1 AND 200),
 address text, phone text, rt text, rw text,
 nik text CHECK (nik IS NULL OR nik ~ '^[0-9]{16}$'),
 gender text, birth_date date, notes text,
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK(version > 0),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX contacts_nik_unique ON public.contacts(nik) WHERE nik IS NOT NULL;
CREATE INDEX contacts_name_search ON public.contacts(lower(full_name),id);
CREATE TABLE public.contact_family_relationships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 related_contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 relationship text NOT NULL CHECK(length(btrim(relationship)) BETWEEN 1 AND 80),
 responsible_contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
 active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(contact_id <> related_contact_id),
 CHECK(responsible_contact_id IS NULL OR responsible_contact_id IN (contact_id,related_contact_id))
);
CREATE UNIQUE INDEX contact_family_unique ON public.contact_family_relationships
 (LEAST(contact_id,related_contact_id),GREATEST(contact_id,related_contact_id),lower(relationship)) WHERE active;
CREATE TABLE public.contact_source_mappings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_system text NOT NULL, source_table text NOT NULL, source_id text NOT NULL,
 source_version text NOT NULL, source_kind text NOT NULL CHECK(source_kind IN('individual','household','unknown')),
 status text NOT NULL CHECK(status IN('unreviewed','needs_decision','linked')),
 contact_id uuid REFERENCES public.contacts(id) ON DELETE RESTRICT,
 decision text, reason text, actor_id uuid REFERENCES auth.users(id), decided_at timestamptz,
 UNIQUE(source_system,source_table,source_id),
 CHECK((status='linked' AND source_kind='individual' AND contact_id IS NOT NULL) OR (status<>'linked' AND contact_id IS NULL))
);
CREATE TABLE public.contact_source_members (
 source_mapping_id uuid NOT NULL REFERENCES public.contact_source_mappings(id) ON DELETE RESTRICT,
 contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE RESTRICT,
 reason text NOT NULL CHECK(length(btrim(reason))>0), actor_id uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(source_mapping_id,contact_id)
);
CREATE TABLE public.contact_review_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_mapping_id uuid REFERENCES public.contact_source_mappings(id),
 kind text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN('open','needs_decision','resolved')),
 details jsonb NOT NULL DEFAULT '{}', decision text, actor_id uuid REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE TABLE public.contact_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid NOT NULL REFERENCES auth.users(id),
 action text NOT NULL, contact_id uuid REFERENCES public.contacts(id), source text NOT NULL,
 reason text, before_value jsonb, after_value jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.contact_operations (
 actor_id uuid NOT NULL REFERENCES auth.users(id), operation text NOT NULL, request_id uuid NOT NULL,
 input_hash text NOT NULL, result jsonb, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,operation,request_id)
);
CREATE TABLE public.contact_migration_batches (
 id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES auth.users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.contact_migration_results (
 batch_id uuid NOT NULL REFERENCES public.contact_migration_batches(id), source_id uuid NOT NULL,
 source_version text NOT NULL, status text NOT NULL CHECK(status IN('linked','needs_decision','failed')),
 contact_id uuid REFERENCES public.contacts(id), detail text, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(batch_id,source_id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['contacts','contact_family_relationships','contact_source_mappings','contact_source_members','contact_review_items','contact_audit','contact_operations','contact_migration_batches','contact_migration_results'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',t);
 END LOOP;
END $$;

-- Only server functions can write, so permissions and audit cannot be bypassed.
CREATE FUNCTION public.contact_require_staff() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.loan_is_staff() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF; END $$;
CREATE FUNCTION public.contact_operation_begin(p_operation text,p_request uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.contact_operations%ROWTYPE; h text;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_request IS NULL THEN RAISE EXCEPTION 'VALIDATION_ERROR: request_id'; END IF;
 h:=md5(p_input::text);
 PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_operation||':'||p_request::text,0));
 SELECT * INTO o FROM public.contact_operations WHERE actor_id=auth.uid() AND operation=p_operation AND request_id=p_request;
 IF FOUND THEN
  IF o.input_hash<>h THEN RAISE EXCEPTION 'REQUEST_MISMATCH'; END IF;
  RETURN o.result;
 END IF;
 INSERT INTO public.contact_operations(actor_id,operation,request_id,input_hash) VALUES(auth.uid(),p_operation,p_request,h);
 RETURN NULL;
END $$;
CREATE FUNCTION public.contact_operation_finish(p_operation text,p_request uuid,p_result jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE public.contact_operations SET result=p_result WHERE actor_id=auth.uid() AND operation=p_operation AND request_id=p_request; RETURN p_result; END $$;

CREATE FUNCTION public.contact_list_v1(p_search text DEFAULT NULL,p_active boolean DEFAULT NULL,p_page integer DEFAULT 1,p_page_size integer DEFAULT 25) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; q text:=NULLIF(btrim(p_search),'');
BEGIN
 PERFORM public.contact_require_staff();
 IF p_page IS NULL OR p_page<1 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 OR length(COALESCE(q,''))>200 THEN RAISE EXCEPTION 'VALIDATION_ERROR: pagination'; END IF;
 SELECT jsonb_build_object('total',(SELECT count(*) FROM public.contacts c WHERE (p_active IS NULL OR c.active=p_active) AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%' OR c.id::text=q)),
 'data',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY lower(t.full_name),t.id) FROM (SELECT id,full_name,address,phone,active,version FROM public.contacts c WHERE (p_active IS NULL OR c.active=p_active) AND (q IS NULL OR c.full_name ILIKE '%'||q||'%' OR c.phone ILIKE '%'||q||'%' OR c.id::text=q) ORDER BY lower(full_name),id LIMIT p_page_size OFFSET (p_page-1)*p_page_size) t),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.contact_get_v1(p_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; BEGIN PERFORM public.contact_require_staff(); SELECT to_jsonb(c) INTO result FROM public.contacts c WHERE id=p_id; IF result IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF; RETURN result; END $$;
CREATE FUNCTION public.contact_candidates_v1(p_name text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; BEGIN PERFORM public.contact_require_staff(); IF p_name IS NULL OR length(btrim(p_name))=0 OR length(p_name)>200 THEN RAISE EXCEPTION 'VALIDATION_ERROR: name'; END IF;
 SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.id),'[]'::jsonb) INTO result FROM (SELECT id,full_name,address,phone,active FROM public.contacts WHERE lower(btrim(full_name))=lower(btrim(p_name)) LIMIT 50) t; RETURN result; END $$;

CREATE FUNCTION public.contact_create_v1(p_request uuid,p_data jsonb,p_distinct_reason text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; c public.contacts%ROWTYPE; nm text:=btrim(p_data->>'full_name'); n text:=NULLIF(btrim(p_data->>'nik'),'');
BEGIN
 r:=public.contact_operation_begin('create',p_request,jsonb_build_object('data',p_data,'reason',p_distinct_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF nm IS NULL OR length(nm) NOT BETWEEN 1 AND 200 OR (n IS NOT NULL AND n !~ '^[0-9]{16}$') THEN RAISE EXCEPTION 'VALIDATION_ERROR: identity'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('contact-name:'||lower(nm),0));
 IF EXISTS(SELECT 1 FROM public.contacts WHERE lower(btrim(full_name))=lower(nm)) AND COALESCE(length(btrim(p_distinct_reason)),0)=0 THEN RAISE EXCEPTION 'DUPLICATE_CANDIDATE'; END IF;
 IF n IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('contact-nik:'||n,0));
  IF EXISTS(SELECT 1 FROM public.contacts WHERE nik=n) OR EXISTS(SELECT 1 FROM public.muzakki WHERE nik=n) THEN RAISE EXCEPTION 'DUPLICATE_NIK'; END IF;
 END IF;
 INSERT INTO public.contacts(full_name,address,phone,rt,rw,nik,gender,birth_date,notes) VALUES(nm,NULLIF(btrim(p_data->>'address'),''),NULLIF(btrim(p_data->>'phone'),''),NULLIF(btrim(p_data->>'rt'),''),NULLIF(btrim(p_data->>'rw'),''),n,NULLIF(btrim(p_data->>'gender'),''),NULLIF(p_data->>'birth_date','')::date,NULLIF(btrim(p_data->>'notes'),'')) RETURNING * INTO c;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,after_value) VALUES(auth.uid(),'create',c.id,'contact_v1',p_distinct_reason,to_jsonb(c));
 RETURN public.contact_operation_finish('create',p_request,to_jsonb(c));
END $$;
CREATE FUNCTION public.contact_update_v1(p_request uuid,p_id uuid,p_expected_version bigint,p_data jsonb,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; oldrow public.contacts%ROWTYPE; newrow public.contacts%ROWTYPE; nm text; n text;
BEGIN
 r:=public.contact_operation_begin('update',p_request,jsonb_build_object('id',p_id,'version',p_expected_version,'data',p_data,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF COALESCE(length(btrim(p_reason)),0)=0 OR jsonb_typeof(p_data)<>'object' THEN RAISE EXCEPTION 'VALIDATION_ERROR: reason or data'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_data) k WHERE k NOT IN ('full_name','address','phone','rt','rw','nik','gender','birth_date','notes')) THEN RAISE EXCEPTION 'VALIDATION_ERROR: field'; END IF;
 SELECT * INTO oldrow FROM public.contacts WHERE id=p_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF p_expected_version IS NULL OR oldrow.version<>p_expected_version THEN RAISE EXCEPTION 'VERSION_CONFLICT'; END IF;
 nm:=CASE WHEN p_data ? 'full_name' THEN btrim(p_data->>'full_name') ELSE oldrow.full_name END;
 n:=CASE WHEN p_data ? 'nik' THEN NULLIF(btrim(p_data->>'nik'),'') ELSE oldrow.nik END;
 IF nm IS NULL OR length(nm) NOT BETWEEN 1 AND 200 OR (n IS NOT NULL AND n !~ '^[0-9]{16}$') THEN RAISE EXCEPTION 'VALIDATION_ERROR: identity'; END IF;
 IF n IS NOT NULL AND n IS DISTINCT FROM oldrow.nik THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('contact-nik:'||n,0));
  IF EXISTS(SELECT 1 FROM public.contacts WHERE nik=n AND id<>p_id) OR EXISTS(SELECT 1 FROM public.muzakki m WHERE m.nik=n AND NOT EXISTS(SELECT 1 FROM public.contact_source_mappings s WHERE s.source_system='legacy' AND s.source_table='muzakki' AND s.source_id=m.id::text AND s.contact_id=p_id AND s.status='linked')) THEN RAISE EXCEPTION 'DUPLICATE_NIK'; END IF;
 END IF;
 UPDATE public.contacts SET full_name=nm,nik=n,address=CASE WHEN p_data ? 'address' THEN NULLIF(btrim(p_data->>'address'),'') ELSE address END,phone=CASE WHEN p_data ? 'phone' THEN NULLIF(btrim(p_data->>'phone'),'') ELSE phone END,rt=CASE WHEN p_data ? 'rt' THEN NULLIF(btrim(p_data->>'rt'),'') ELSE rt END,rw=CASE WHEN p_data ? 'rw' THEN NULLIF(btrim(p_data->>'rw'),'') ELSE rw END,gender=CASE WHEN p_data ? 'gender' THEN NULLIF(btrim(p_data->>'gender'),'') ELSE gender END,birth_date=CASE WHEN p_data ? 'birth_date' THEN NULLIF(p_data->>'birth_date','')::date ELSE birth_date END,notes=CASE WHEN p_data ? 'notes' THEN NULLIF(btrim(p_data->>'notes'),'') ELSE notes END,version=version+1,updated_at=now() WHERE id=p_id RETURNING * INTO newrow;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'update',p_id,'contact_v1',p_reason,to_jsonb(oldrow),to_jsonb(newrow));
 RETURN public.contact_operation_finish('update',p_request,to_jsonb(newrow));
END $$;
CREATE FUNCTION public.contact_set_active_v1(p_request uuid,p_id uuid,p_expected_version bigint,p_active boolean,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; oldrow public.contacts%ROWTYPE; newrow public.contacts%ROWTYPE;
BEGIN
 r:=public.contact_operation_begin('status',p_request,jsonb_build_object('id',p_id,'version',p_expected_version,'active',p_active,'reason',p_reason)); IF r IS NOT NULL THEN RETURN r; END IF;
 IF p_active IS NULL OR COALESCE(length(btrim(p_reason)),0)=0 THEN RAISE EXCEPTION 'VALIDATION_ERROR: status'; END IF;
 SELECT * INTO oldrow FROM public.contacts WHERE id=p_id FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF p_expected_version IS NULL OR oldrow.version<>p_expected_version THEN RAISE EXCEPTION 'VERSION_CONFLICT'; END IF;
 UPDATE public.contacts SET active=p_active,version=version+1,updated_at=now() WHERE id=p_id RETURNING * INTO newrow;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,reason,before_value,after_value) VALUES(auth.uid(),'status',p_id,'contact_v1',p_reason,to_jsonb(oldrow),to_jsonb(newrow));
 RETURN public.contact_operation_finish('status',p_request,to_jsonb(newrow));
END $$;

REVOKE ALL ON FUNCTION public.contact_require_staff(),public.contact_operation_begin(text,uuid,jsonb),public.contact_operation_finish(text,uuid,jsonb),public.contact_list_v1(text,boolean,integer,integer),public.contact_get_v1(uuid),public.contact_candidates_v1(text),public.contact_create_v1(uuid,jsonb,text),public.contact_update_v1(uuid,uuid,bigint,jsonb,text),public.contact_set_active_v1(uuid,uuid,bigint,boolean,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.contact_require_staff(),public.contact_operation_begin(text,uuid,jsonb),public.contact_operation_finish(text,uuid,jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.contact_list_v1(text,boolean,integer,integer), public.contact_get_v1(uuid),public.contact_candidates_v1(text),public.contact_create_v1(uuid,jsonb,text),public.contact_update_v1(uuid,uuid,bigint,jsonb,text),public.contact_set_active_v1(uuid,uuid,bigint,boolean,text) TO authenticated;
COMMIT;
