-- ========================================================
-- TELKOM STUDENT HUB - DATABASE SCHEMA MIGRATION
-- ========================================================

-- Enable UUID extension if needed
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    avatar_url TEXT,
    phone TEXT,
    student_verified BOOLEAN DEFAULT FALSE,
    university TEXT DEFAULT 'Telkom University',
    bio TEXT,
    rating_average NUMERIC(3, 2) DEFAULT 5.00,
    rating_count INTEGER DEFAULT 0,
    is_admin BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. VEHICLES TABLE
CREATE TABLE IF NOT EXISTS public.vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    brand TEXT NOT NULL,
    model TEXT NOT NULL,
    color TEXT NOT NULL,
    license_plate TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. SERVICE CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.service_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. SERVICE LISTINGS TABLE
CREATE TABLE IF NOT EXISTS public.service_listings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES public.service_categories(id) ON DELETE CASCADE,
    vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    origin_lat NUMERIC(10, 7),
    origin_lng NUMERIC(10, 7),
    destination_lat NUMERIC(10, 7),
    destination_lng NUMERIC(10, 7),
    scheduled_at TIMESTAMPTZ NOT NULL,
    price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    capacity INTEGER NOT NULL DEFAULT 1,
    available_capacity INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active', -- 'active', 'completed', 'cancelled'
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. SERVICE ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.service_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id UUID NOT NULL REFERENCES public.service_listings(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1,
    total_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'accepted', 'rejected', 'cancelled', 'completed'
    note TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. RATINGS TABLE
CREATE TABLE IF NOT EXISTS public.ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
    from_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    to_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. REPORTS TABLE
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reported_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    listing_id UUID REFERENCES public.service_listings(id) ON DELETE SET NULL,
    order_id UUID REFERENCES public.service_orders(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'reviewed', 'resolved', 'dismissed'
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ========================================================
-- INDEXES FOR PERFORMANCE
-- ========================================================
CREATE INDEX IF NOT EXISTS idx_service_listings_status ON public.service_listings(status);
CREATE INDEX IF NOT EXISTS idx_service_listings_scheduled ON public.service_listings(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_service_listings_provider ON public.service_listings(provider_id);
CREATE INDEX IF NOT EXISTS idx_service_listings_category ON public.service_listings(category_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_customer ON public.service_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_listing ON public.service_orders(listing_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_status ON public.service_orders(status);
CREATE INDEX IF NOT EXISTS idx_profiles_student_verified ON public.profiles(student_verified);

-- ========================================================
-- AUTOMATIC TRIGGER FOR CREATING PROFILE ON AUTH SIGNUP
-- ========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, display_name, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', SPLIT_PART(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', NULL)
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ========================================================
-- AUTOMATIC TRIGGER FOR RATING AVERAGE UPDATE
-- ========================================================
CREATE OR REPLACE FUNCTION public.update_user_rating()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.profiles
    SET 
        rating_average = (
            SELECT COALESCE(ROUND(AVG(rating)::numeric, 2), 5.00)
            FROM public.ratings
            WHERE to_user_id = NEW.to_user_id
        ),
        rating_count = (
            SELECT COUNT(*)
            FROM public.ratings
            WHERE to_user_id = NEW.to_user_id
        )
    WHERE id = NEW.to_user_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_rating_inserted ON public.ratings;
CREATE TRIGGER on_rating_inserted
    AFTER INSERT ON public.ratings
    FOR EACH ROW EXECUTE FUNCTION public.update_user_rating();

-- ========================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ========================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- PROFILES POLICIES
CREATE POLICY "Public profiles are viewable by everyone" 
    ON public.profiles FOR SELECT USING (true);

CREATE POLICY "Users can update their own profile" 
    ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- VEHICLES POLICIES
CREATE POLICY "Vehicles are viewable by everyone" 
    ON public.vehicles FOR SELECT USING (true);

CREATE POLICY "Users can insert their own vehicle" 
    ON public.vehicles FOR INSERT WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Users can update their own vehicle" 
    ON public.vehicles FOR UPDATE USING (auth.uid() = owner_id);

CREATE POLICY "Users can delete their own vehicle" 
    ON public.vehicles FOR DELETE USING (auth.uid() = owner_id);

-- SERVICE CATEGORIES POLICIES
CREATE POLICY "Service categories are viewable by everyone" 
    ON public.service_categories FOR SELECT USING (true);

-- SERVICE LISTINGS POLICIES
CREATE POLICY "Listings are viewable by everyone" 
    ON public.service_listings FOR SELECT USING (true);

CREATE POLICY "Authenticated users can create listings" 
    ON public.service_listings FOR INSERT WITH CHECK (auth.uid() = provider_id);

CREATE POLICY "Providers can update their own listings" 
    ON public.service_listings FOR UPDATE USING (auth.uid() = provider_id);

CREATE POLICY "Providers can delete their own listings" 
    ON public.service_listings FOR DELETE USING (auth.uid() = provider_id);

-- SERVICE ORDERS POLICIES
CREATE POLICY "Customers and providers can view their orders" 
    ON public.service_orders FOR SELECT USING (
        auth.uid() = customer_id OR 
        auth.uid() IN (
            SELECT provider_id FROM public.service_listings WHERE id = listing_id
        )
    );

CREATE POLICY "Authenticated users can create orders" 
    ON public.service_orders FOR INSERT WITH CHECK (auth.uid() = customer_id);

CREATE POLICY "Customers and providers can update relevant orders" 
    ON public.service_orders FOR UPDATE USING (
        auth.uid() = customer_id OR 
        auth.uid() IN (
            SELECT provider_id FROM public.service_listings WHERE id = listing_id
        )
    );

-- RATINGS POLICIES
CREATE POLICY "Ratings are viewable by everyone" 
    ON public.ratings FOR SELECT USING (true);

CREATE POLICY "Users can submit ratings for completed orders" 
    ON public.ratings FOR INSERT WITH CHECK (auth.uid() = from_user_id);

-- REPORTS POLICIES
CREATE POLICY "Users can view their submitted reports" 
    ON public.reports FOR SELECT USING (auth.uid() = reporter_id);

CREATE POLICY "Authenticated users can create reports" 
    ON public.reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
