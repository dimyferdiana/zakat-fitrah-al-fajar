BEGIN;
CREATE FUNCTION public.sedekah_receipt_create_v1(p_request uuid,p_contact uuid,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb; person uuid; receipt public.bukti_sedekah%ROWTYPE; number text;
BEGIN
 result:=public.contact_operation_begin('sedekah_receipt',p_request,jsonb_build_object('contact',p_contact,'data',p_data));
 IF result IS NOT NULL THEN RETURN result; END IF;
 IF p_contact IS NULL OR p_data IS NULL OR NULLIF(btrim(p_data->>'category'),'') IS NULL OR NULLIF(btrim(p_data->>'category_key'),'') IS NULL OR NULLIF(btrim(p_data->>'donor_name'),'') IS NULL OR NULLIF(btrim(p_data->>'donor_address'),'') IS NULL OR COALESCE((p_data->>'amount')::numeric,0)<=0 OR p_data->>'tanggal' IS NULL THEN
  RAISE EXCEPTION 'VALIDATION_ERROR: receipt' USING ERRCODE='22023';
 END IF;
 person:=public.zakat_ensure_legacy_person(p_contact);
 number:=public.next_bukti_sedekah_number(p_data->>'category_key');
 INSERT INTO public.bukti_sedekah(receipt_number,category,category_key,donor_id,donor_name,donor_address,donor_phone,amount,tanggal,notes,created_by)
 VALUES(number,p_data->>'category',p_data->>'category_key',person,p_data->>'donor_name',p_data->>'donor_address',NULLIF(p_data->>'donor_phone',''),(p_data->>'amount')::numeric,(p_data->>'tanggal')::date,NULLIF(p_data->>'notes',''),auth.uid()) RETURNING * INTO receipt;
 INSERT INTO public.contact_audit(actor_id,action,contact_id,source,after_value)
 VALUES(auth.uid(),'sedekah_receipt_created',p_contact,'sedekah_v1',jsonb_build_object('receipt_id',receipt.id,'donor_id',person));
 RETURN public.contact_operation_finish('sedekah_receipt',p_request,jsonb_build_object('id',receipt.id,'receipt_number',receipt.receipt_number));
END $$;
REVOKE ALL ON FUNCTION public.sedekah_receipt_create_v1(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sedekah_receipt_create_v1(uuid,uuid,jsonb) TO authenticated;
-- The only supported new-receipt path is the idempotent, audited RPC.
REVOKE INSERT ON public.bukti_sedekah FROM authenticated;
COMMIT;
