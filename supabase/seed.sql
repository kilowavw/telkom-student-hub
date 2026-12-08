-- ========================================================
-- TELKOM STUDENT HUB - SEED DATA (MASTER CATEGORIES ONLY)
-- ========================================================

-- Insert Initial Service Categories
INSERT INTO public.service_categories (id, slug, name, description, active)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'ride', 'Ride Sharing', 'Tumpangan sesama mahasiswa Telkom', TRUE),
    ('22222222-2222-2222-2222-222222222222', 'titip_barang', 'Titip Barang', 'Penitipan & pengiriman barang antar mahasiswa', FALSE),
    ('33333333-3333-3333-3333-333333333333', 'titip_makanan', 'Titip Makanan', 'Titip belikan makanan di sekitar kampus', FALSE)
ON CONFLICT (slug) DO UPDATE 
SET name = EXCLUDED.name, description = EXCLUDED.description, active = EXCLUDED.active;

-- All dummy profiles, fake vehicles, and mock listings removed
