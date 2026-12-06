CREATE TABLE public.table_column_preferences (user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, page text NOT NULL CHECK (page IN ('muzakki','mustahik')), columns text[] NOT NULL, PRIMARY KEY(user_id,page));
ALTER TABLE public.table_column_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_table_preferences ON public.table_column_preferences FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.table_column_preferences TO authenticated;
