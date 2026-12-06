ALTER TABLE public.table_column_preferences DROP CONSTRAINT table_column_preferences_page_check;
ALTER TABLE public.table_column_preferences ADD CONSTRAINT table_column_preferences_page_check CHECK (page IN ('muzakki', 'mustahik', 'penerimaan-uang', 'penerimaan-beras', 'sedekah-receipt', 'laporan-pemasukan', 'laporan-distribusi', 'laporan-hak-amil', 'laporan-perbandingan'));
