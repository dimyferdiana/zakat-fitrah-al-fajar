BEGIN;

-- All status and redemption metadata changes must use the guarded RPCs.
CREATE OR REPLACE FUNCTION public.qurban_coupon_update_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('authenticated','anon') AND
    (to_jsonb(NEW)-ARRAY['expires_at','updated_at']) IS DISTINCT FROM
    (to_jsonb(OLD)-ARRAY['expires_at','updated_at']) THEN
  RAISE EXCEPTION 'QURBAN_COUPON_RPC_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;

CREATE FUNCTION public.qurban_redeem_coupon_v1(p_event uuid,p_token text DEFAULT NULL,p_coupon uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.qurban_coupons%ROWTYPE; token_id uuid; result jsonb; redeemed_time timestamptz;
BEGIN
 PERFORM public.contact_require_staff();
 IF p_event IS NULL OR ((p_token IS NULL) = (p_coupon IS NULL)) THEN RAISE EXCEPTION 'VALIDATION_ERROR: penebusan'; END IF;
 IF p_token IS NOT NULL THEN
  BEGIN token_id:=btrim(p_token)::uuid;
  EXCEPTION WHEN invalid_text_representation THEN RAISE EXCEPTION 'NOT_FOUND'; END;
  SELECT * INTO c FROM public.qurban_coupons WHERE token=token_id FOR UPDATE;
 ELSE
  SELECT * INTO c FROM public.qurban_coupons WHERE id=p_coupon FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 IF c.event_id<>p_event THEN RAISE EXCEPTION 'WRONG_EVENT'; END IF;
 IF c.status='redeemed' THEN RAISE EXCEPTION 'ALREADY_REDEEMED'; END IF;
 IF c.status='cancelled' THEN RAISE EXCEPTION 'CANCELLED'; END IF;
 IF c.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'EXPIRED'; END IF;
 IF c.qurban_share_id IS NOT NULL THEN RAISE EXCEPTION 'SHARE_COUPON_REVIEW_REQUIRED'; END IF;
 redeemed_time:=clock_timestamp();
 UPDATE public.qurban_coupons SET status='redeemed',redeemed_at=redeemed_time,redeemed_by=auth.uid()
  WHERE id=c.id RETURNING to_jsonb(qurban_coupons.*) INTO result;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,before_value,after_value)
  VALUES(auth.uid(),'qurban_coupon_redeemed',c.contact_id,'qurban_distribution_v1',to_jsonb(c),result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.qurban_redeem_coupon_v1(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.qurban_redeem_coupon_v1(uuid,text,uuid) TO authenticated;
COMMIT;
