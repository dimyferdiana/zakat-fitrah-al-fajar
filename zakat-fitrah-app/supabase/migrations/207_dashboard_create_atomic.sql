BEGIN;

-- Preserve the legacy rice widget type already present in production.
ALTER TABLE public.dashboard_widgets DROP CONSTRAINT IF EXISTS dashboard_widgets_widget_type_check;
ALTER TABLE public.dashboard_widgets ADD CONSTRAINT dashboard_widgets_widget_type_check
  CHECK (widget_type IN ('stat_card', 'chart', 'distribusi_progress', 'hak_amil', 'hak_amil_beras', 'hak_amil_trend', 'section_title', 'text_note'));

CREATE OR REPLACE FUNCTION public.dashboard_create_v1(p_dashboard jsonb, p_widgets jsonb)
RETURNS public.dashboard_configs LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE result public.dashboard_configs;
BEGIN
  INSERT INTO public.dashboard_configs (title, description, visibility, stat_card_columns, sort_order, created_by)
  VALUES (p_dashboard->>'title', p_dashboard->>'description', p_dashboard->>'visibility', (p_dashboard->>'stat_card_columns')::integer, (p_dashboard->>'sort_order')::integer, auth.uid())
  RETURNING * INTO result;
  INSERT INTO public.dashboard_widgets (dashboard_id, widget_type, sort_order, width, config)
  SELECT result.id, w.widget_type, w.sort_order, w.width, w.config
  FROM jsonb_to_recordset(p_widgets) AS w(widget_type text, sort_order integer, width text, config jsonb);
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.dashboard_create_v1(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_create_v1(jsonb, jsonb) TO authenticated;

COMMIT;
