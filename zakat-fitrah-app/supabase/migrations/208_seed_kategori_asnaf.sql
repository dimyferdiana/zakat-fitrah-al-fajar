INSERT INTO public.kategori_mustahik (nama, deskripsi) VALUES
 ('Fakir', 'Orang yang tidak memiliki kecukupan untuk memenuhi kebutuhan pokok.'),
 ('Miskin', 'Orang yang memiliki penghasilan tetapi belum mencukupi kebutuhan pokok.'),
 ('Amil', 'Petugas yang mengelola zakat.'),
 ('Mualaf', 'Orang yang sedang dikuatkan hatinya dalam Islam.'),
 ('Riqab', 'Orang yang memerlukan pembebasan dari perbudakan.'),
 ('Gharim', 'Orang yang memiliki utang dan memenuhi ketentuan penerima zakat.'),
 ('Fisabilillah', 'Penerima yang memenuhi ketentuan penyaluran di jalan Allah.'),
 ('Ibnu Sabil', 'Musafir yang kehabisan bekal dalam perjalanan.')
ON CONFLICT (nama) DO NOTHING;
