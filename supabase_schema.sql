-- =============================================================================
-- REPARA APP - SUPABASE / POSTGRESQL SCHEMA SCRIPT (V2.1 - DEDUPLICATED & UUID SAFE)
-- Fully compatible with Supabase Auth (auth.users UUID format) & standard Postgres
-- =============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUMS & TYPES
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('individual', 'business', 'admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE verification_label AS ENUM ('not verified', 'pending', 'verified', 'rejected');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE order_status AS ENUM ('pending', 'ongoing', 'delivered', 'completed', 'cancelled');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. PROFILES TABLE SETUP & EVOLUTION
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY,
    username TEXT,
    email TEXT,
    phone TEXT DEFAULT '',
    role TEXT DEFAULT 'individual' CHECK (role IN ('individual', 'business', 'admin')),
    is_verified BOOLEAN DEFAULT false,
    verification_label TEXT DEFAULT 'not verified' CHECK (verification_label IN ('not verified', 'pending', 'verified', 'rejected')),
    profile_pic TEXT DEFAULT '',
    bio TEXT DEFAULT '',
    skills TEXT[] DEFAULT '{}'::text[],
    id_images JSONB DEFAULT '{"front": "", "back": ""}'::jsonb,
    selfie_video TEXT DEFAULT '',
    is_suspended BOOLEAN DEFAULT false,
    suspension_reason TEXT DEFAULT '',
    preferred_language TEXT DEFAULT 'en' CHECK (preferred_language IN ('en', 'fr')),
    company_name TEXT DEFAULT '',
    company_phone TEXT DEFAULT '',
    hq_location TEXT DEFAULT '',
    registration_number TEXT DEFAULT '',
    document_url TEXT DEFAULT '',
    website_url TEXT DEFAULT '',
    team_members JSONB DEFAULT '[]'::jsonb,
    buyer_data JSONB DEFAULT '{"orders": []}'::jsonb,
    seller_data JSONB DEFAULT '{"gigs": [], "ratings": []}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()),
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW())
);

-- Ensure all columns exist even if public.profiles already existed prior
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'individual';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS verification_label TEXT DEFAULT 'not verified';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_pic TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS skills TEXT[] DEFAULT '{}'::text[];
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS id_images JSONB DEFAULT '{"front": "", "back": ""}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS selfie_video TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspension_reason TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_language TEXT DEFAULT 'en';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS company_phone TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS hq_location TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS registration_number TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS document_url TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS website_url TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS team_members JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS buyer_data JSONB DEFAULT '{"orders": []}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS seller_data JSONB DEFAULT '{"gigs": [], "ratings": []}'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW());
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW());

-- Safely convert skills to TEXT[] if previously JSONB
DO $$ 
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'profiles' 
          AND column_name = 'skills' 
          AND data_type = 'jsonb'
    ) THEN
        ALTER TABLE public.profiles 
        ALTER COLUMN skills TYPE TEXT[] 
        USING CASE 
            WHEN skills IS NULL THEN '{}'::text[]
            WHEN jsonb_typeof(skills) = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(skills))
            ELSE '{}'::text[]
        END;
    END IF;
    -- Always ensure default is an empty text array
    ALTER TABLE public.profiles ALTER COLUMN skills SET DEFAULT '{}'::text[];
END $$;

-- 4. CLEANLY RECREATE DEPENDENT TABLES FIRST (so profile cleanup doesn't hit foreign key locks)
DROP TABLE IF EXISTS public.shared_folders CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.reviews CASCADE;
DROP TABLE IF EXISTS public.messages CASCADE;
DROP TABLE IF EXISTS public.orders CASCADE;
DROP TABLE IF EXISTS public.gigs CASCADE;
DROP TABLE IF EXISTS public.username_index CASCADE;

-- Safe removal of strict FK to auth.users if it exists, so demo seeds & standalone accounts work smoothly
DO $$ 
BEGIN
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_username_key;
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_username_unique;
    ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS idx_profiles_username_unique;
EXCEPTION
    WHEN OTHERS THEN NULL;
END $$;

-- Drop prior index if exists
DROP INDEX IF EXISTS public.idx_profiles_username_unique CASCADE;
DROP INDEX IF EXISTS public.idx_profiles_username CASCADE;

-- CLEAN UP EXISTING DUPLICATE USERNAMES BEFORE CREATING UNIQUE INDEX
-- 1. Remove duplicate OCTOPUS INC admin profiles keeping the canonical UUID
DELETE FROM public.profiles
WHERE LOWER(TRIM(username)) = 'octopus inc'
  AND id != '2fba3f19-0fca-4018-90e9-a51fca179bfc'::uuid;

-- 2. Clean up any duplicate demo artisan usernames
DELETE FROM public.profiles
WHERE LOWER(TRIM(username)) = 'junior mbarga'
  AND id != 'a1111111-1111-4111-8111-111111111101'::uuid;

DELETE FROM public.profiles
WHERE LOWER(TRIM(username)) = 'solange fotso'
  AND id != 'a2222222-2222-4222-8222-222222222202'::uuid;

DELETE FROM public.profiles
WHERE LOWER(TRIM(username)) = 'yannick onana'
  AND id != 'a3333333-3333-4333-8333-333333333303'::uuid;

-- 3. Universal deduplication for all other duplicate usernames (keeps newest row)
WITH duplicate_profiles AS (
    SELECT id,
           ROW_NUMBER() OVER (
               PARTITION BY LOWER(TRIM(username))
               ORDER BY 
                   CASE 
                       WHEN id = '2fba3f19-0fca-4018-90e9-a51fca179bfc'::uuid THEN 0
                       WHEN id = 'a1111111-1111-4111-8111-111111111101'::uuid THEN 0
                       WHEN id = 'a2222222-2222-4222-8222-222222222202'::uuid THEN 0
                       WHEN id = 'a3333333-3333-4333-8333-333333333303'::uuid THEN 0
                       ELSE 1
                   END,
                   created_at DESC NULLS LAST,
                   id
           ) AS row_num
    FROM public.profiles
    WHERE username IS NOT NULL AND TRIM(username) != ''
)
DELETE FROM public.profiles
WHERE id IN (
    SELECT id FROM duplicate_profiles WHERE row_num > 1
);

-- Safely create case-insensitive partial unique index on non-empty usernames
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_unique 
ON public.profiles (LOWER(TRIM(username))) 
WHERE username IS NOT NULL AND TRIM(username) != '';

-- Table: username_index
CREATE TABLE public.username_index (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    uid TEXT NOT NULL
);

-- Table: gigs (artisan listings)
CREATE TABLE public.gigs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    gig_type TEXT DEFAULT 'local' CHECK (gig_type IN ('local', 'digital')),
    title_en TEXT NOT NULL,
    title_fr TEXT NOT NULL,
    category_en TEXT NOT NULL,
    category_fr TEXT NOT NULL,
    description_en TEXT DEFAULT '',
    description_fr TEXT DEFAULT '',
    packages JSONB DEFAULT '[]'::jsonb,
    media JSONB DEFAULT '[]'::jsonb,
    media_url TEXT DEFAULT '',
    media_type TEXT DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
    price NUMERIC DEFAULT 5000,
    service_radius NUMERIC DEFAULT 10,
    reviews JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()),
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW())
);

-- Table: orders (bookings & work requests)
CREATE TABLE public.orders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    buyer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    seller_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    gig_id TEXT REFERENCES public.gigs(id) ON DELETE SET NULL,
    status TEXT DEFAULT 'ongoing' CHECK (status IN ('pending', 'ongoing', 'delivered', 'completed', 'cancelled')),
    is_buyer_confirmed BOOLEAN DEFAULT false,
    expected_delivery_time TEXT DEFAULT '',
    price NUMERIC DEFAULT 5000,
    package_tier TEXT DEFAULT 'basic',
    package_name_en TEXT DEFAULT 'Standard Service',
    package_name_fr TEXT DEFAULT 'Service Standard',
    delivery_days INTEGER DEFAULT 3,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()),
    completed_at TIMESTAMPTZ
);

-- Table: messages (chat between buyers and artisans)
CREATE TABLE public.messages (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    gig_id TEXT,
    text TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    timestamp TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW())
);

-- Table: reviews (ratings and feedback)
CREATE TABLE public.reviews (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    order_id TEXT,
    reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    rating NUMERIC NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT DEFAULT '',
    is_anonymous BOOLEAN DEFAULT false,
    timestamp TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW()),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW())
);

-- Table: notifications (in-app alerts)
CREATE TABLE public.notifications (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL DEFAULT 'system',
    text_en TEXT NOT NULL,
    text_fr TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    link TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    timestamp TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW())
);

-- Table: shared_folders (saved specialist collections for businesses)
CREATE TABLE public.shared_folders (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    business_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    saved_specialists JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc', NOW())
);

-- 5. PERFORMANCE INDEXES (Composite, Case-Insensitive & Covering Sort Indexes)
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_is_verified ON public.profiles(is_verified);
CREATE INDEX IF NOT EXISTS idx_profiles_role_verified_created ON public.profiles(role, is_verified, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles(LOWER(TRIM(email))) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_company_lower ON public.profiles(LOWER(TRIM(company_name))) WHERE company_name IS NOT NULL AND company_name != '';
CREATE INDEX IF NOT EXISTS idx_gigs_seller_id ON public.gigs(seller_id);
CREATE INDEX IF NOT EXISTS idx_gigs_created_at ON public.gigs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gigs_seller_created ON public.gigs(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gigs_type_price ON public.gigs(gig_type, price);
CREATE INDEX IF NOT EXISTS idx_gigs_category_en ON public.gigs(category_en);
CREATE INDEX IF NOT EXISTS idx_gigs_category_fr ON public.gigs(category_fr);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_id ON public.orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_orders_seller_id ON public.orders(seller_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_buyer_created ON public.orders(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_seller_created ON public.orders(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON public.orders(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_id ON public.messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON public.messages(timestamp);
CREATE INDEX IF NOT EXISTS idx_messages_receiver_read_ts ON public.messages(receiver_id, is_read, timestamp ASC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_ts ON public.messages(sender_id, timestamp ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON public.notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read_ts ON public.notifications(user_id, is_read, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_id ON public.reviews(reviewee_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_ts ON public.reviews(reviewee_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_shared_folders_business_id ON public.shared_folders(business_id);

-- 6. ROW LEVEL SECURITY (RLS) POLICIES (Hardened)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.username_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gigs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_folders ENABLE ROW LEVEL SECURITY;

-- Profiles policies (column-level GRANTS below restrict anon/authenticated SELECT to public directory columns only)
DROP POLICY IF EXISTS "Public profiles are readable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are readable by everyone" 
    ON public.profiles FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" 
    ON public.profiles FOR INSERT 
    WITH CHECK (
        auth.role() = 'service_role'
        OR (
            auth.uid() = id
            AND role IN ('individual', 'business')
            AND is_verified = false
            AND is_suspended = false
        )
    );

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile" 
    ON public.profiles FOR UPDATE 
    USING (auth.uid() = id OR auth.role() = 'service_role')
    WITH CHECK (
        auth.role() = 'service_role'
        OR (
            auth.uid() = id
            AND role IN ('individual', 'business')
            AND is_verified = (SELECT p.is_verified FROM public.profiles p WHERE p.id = auth.uid())
            AND is_suspended = (SELECT p.is_suspended FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

-- Username index policies (prevent public email scraping via anon key)
DROP POLICY IF EXISTS "Public can view username index" ON public.username_index;
CREATE POLICY "Owner or service views username index" 
    ON public.username_index FOR SELECT 
    USING (auth.uid()::text = uid OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Allow username insertion" ON public.username_index;
CREATE POLICY "Allow username insertion" 
    ON public.username_index FOR ALL 
    USING (auth.uid()::text = uid OR auth.role() = 'service_role')
    WITH CHECK (auth.uid()::text = uid OR auth.role() = 'service_role');

-- Gigs policies
DROP POLICY IF EXISTS "Public gigs are viewable by all" ON public.gigs;
CREATE POLICY "Public gigs are viewable by all" 
    ON public.gigs FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Sellers can manage their own gigs" ON public.gigs;
CREATE POLICY "Sellers can manage their own gigs" 
    ON public.gigs FOR ALL 
    USING (auth.uid() = seller_id OR auth.role() = 'service_role')
    WITH CHECK (auth.uid() = seller_id OR auth.role() = 'service_role');

-- Orders policies
DROP POLICY IF EXISTS "Users can view their own orders" ON public.orders;
CREATE POLICY "Users can view their own orders" 
    ON public.orders FOR SELECT 
    USING (auth.uid() = buyer_id OR auth.uid() = seller_id OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Users can create and update orders" ON public.orders;
DROP POLICY IF EXISTS "Buyers can create orders" ON public.orders;
CREATE POLICY "Buyers can create orders"
    ON public.orders FOR INSERT
    WITH CHECK (auth.uid() = buyer_id OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Order parties can update orders" ON public.orders;
CREATE POLICY "Order parties can update orders"
    ON public.orders FOR UPDATE
    USING (auth.uid() = buyer_id OR auth.uid() = seller_id OR auth.role() = 'service_role')
    WITH CHECK (auth.uid() = buyer_id OR auth.uid() = seller_id OR auth.role() = 'service_role');

-- Messages policies
DROP POLICY IF EXISTS "Users can view their own messages" ON public.messages;
CREATE POLICY "Users can view their own messages" 
    ON public.messages FOR SELECT 
    USING (auth.uid() = sender_id OR auth.uid() = receiver_id OR auth.role() = 'service_role');

DROP POLICY IF EXISTS "Users can send messages" ON public.messages;
CREATE POLICY "Users can send messages" 
    ON public.messages FOR INSERT 
    WITH CHECK ((auth.uid() = sender_id AND sender_id != receiver_id) OR auth.role() = 'service_role');

-- Reviews policies
DROP POLICY IF EXISTS "Reviews are publicly viewable" ON public.reviews;
CREATE POLICY "Reviews are publicly viewable" 
    ON public.reviews FOR SELECT 
    USING (true);

DROP POLICY IF EXISTS "Reviewers can write reviews" ON public.reviews;
CREATE POLICY "Reviewers can write reviews" 
    ON public.reviews FOR INSERT 
    WITH CHECK ((auth.uid() = reviewer_id AND reviewer_id != reviewee_id) OR auth.role() = 'service_role');

-- Notifications policies
DROP POLICY IF EXISTS "Users view their own notifications" ON public.notifications;
CREATE POLICY "Users view their own notifications" 
    ON public.notifications FOR ALL 
    USING (auth.uid() = user_id OR auth.role() = 'service_role')
    WITH CHECK (auth.uid() = user_id OR auth.role() = 'service_role');

-- Shared folders policies
DROP POLICY IF EXISTS "Business manages own shared folders" ON public.shared_folders;
CREATE POLICY "Business manages own shared folders" 
    ON public.shared_folders FOR ALL 
    USING (auth.uid() = business_id OR auth.role() = 'service_role')
    WITH CHECK (auth.uid() = business_id OR auth.role() = 'service_role');

-- 7. TABLE PERMISSIONS & LEAST-PRIVILEGE COLUMN GRANTS
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Prevent direct anon/authenticated reads of PII & KYC columns (email, phone, company_phone, registration_number, document_url, id_images, selfie_video, suspension_reason, team_members)
REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
GRANT SELECT (
    id, username, company_name, role, is_verified, verification_label,
    profile_pic, bio, skills, is_suspended, preferred_language,
    hq_location, website_url, buyer_data, seller_data, created_at, updated_at
) ON TABLE public.profiles TO anon, authenticated;

REVOKE ALL ON TABLE public.username_index FROM anon;
GRANT SELECT ON TABLE public.username_index TO authenticated, service_role;
GRANT SELECT ON TABLE public.gigs TO anon, authenticated;
GRANT SELECT ON TABLE public.reviews TO anon, authenticated;

GRANT INSERT, UPDATE ON TABLE public.profiles TO authenticated, service_role;
GRANT INSERT, UPDATE ON TABLE public.username_index TO authenticated, service_role;
GRANT INSERT, UPDATE, DELETE ON TABLE public.gigs TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.orders TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.messages TO authenticated, service_role;
GRANT INSERT ON TABLE public.reviews TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notifications TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.shared_folders TO authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO authenticated, service_role;

-- 8. AUTOMATIC AUTH USER TRIGGER
-- Safe trigger that handles all cases and never aborts auth creation
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    raw_uname TEXT;
    clean_uname TEXT;
    candidate_uname TEXT;
    counter INT := 0;
BEGIN
    raw_uname := COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1), 'User');
    clean_uname := TRIM(raw_uname);
    candidate_uname := clean_uname;

    -- Avoid username unique conflict by appending a suffix if needed
    WHILE EXISTS (
        SELECT 1 FROM public.profiles 
        WHERE LOWER(TRIM(username)) = LOWER(candidate_uname) 
          AND id != NEW.id
    ) LOOP
        counter := counter + 1;
        candidate_uname := clean_uname || counter::text;
    END LOOP;

    BEGIN
        INSERT INTO public.profiles (
            id,
            email,
            username,
            role,
            is_verified,
            verification_label,
            profile_pic,
            bio,
            skills,
            preferred_language
        )
        VALUES (
            NEW.id,
            NEW.email,
            candidate_uname,
            COALESCE(NEW.raw_user_meta_data->>'role', 'individual'),
            false,
            'not verified',
            'https://ui-avatars.com/api/?name=' || replace(candidate_uname, ' ', '+') || '&background=5C3A24&color=FAF3E7',
            '',
            '{}'::text[],
            'en'
        )
        ON CONFLICT (id) DO UPDATE SET
            email = EXCLUDED.email;
    EXCEPTION
        WHEN OTHERS THEN
            -- Never let profile insert failure abort the auth.users signup transaction!
            RAISE WARNING 'handle_new_user notice: %', SQLERRM;
    END;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 8. INITIAL PLATFORM SEED DATA
-- Admin Account: OCTOPUS INC
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, hq_location, company_name, registration_number, website_url
) VALUES (
    '2fba3f19-0fca-4018-90e9-a51fca179bfc'::uuid,
    'OCTOPUS INC',
    'octopus@repara.app',
    '+237690000000',
    'admin',
    true,
    'verified',
    'https://ui-avatars.com/api/?name=Admin&background=5C3A24&color=FAF3E7',
    'Platform administration and safety compliance.',
    'Douala, Cameroon',
    'OCTOPUS INC',
    'RC/DLA/2026/B/001',
    'https://repara.app'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    role = 'admin',
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.username_index (id, email, uid)
VALUES ('octopus inc', 'octopus@repara.app', '2fba3f19-0fca-4018-90e9-a51fca179bfc')
ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    uid = EXCLUDED.uid;

-- Seed Artisan 1: Junior Mbarga (Plumber - Douala)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a1111111-1111-4111-8111-111111111101'::uuid,
    'Junior Mbarga',
    'junior.mbarga@repara.demo',
    '+237671112233',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1540569014015-19a7be504e3a?w=400&auto=format&fit=crop&q=80',
    'Master Plumber with 8+ years experience solving leaks, pipe fittings, and water heater installs across Douala.',
    ARRAY['Plumber', 'Pipe Fitting', 'Water Heaters', 'Leak Repair']::text[],
    'Akwa, Douala',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    skills = EXCLUDED.skills,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.username_index (id, email, uid)
VALUES ('junior mbarga', 'junior.mbarga@repara.demo', 'a1111111-1111-4111-8111-111111111101')
ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    uid = EXCLUDED.uid;

-- Seed Gig 1: Plumbing Repair
INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type, packages
) VALUES (
    'seed_gig_plumber',
    'a1111111-1111-4111-8111-111111111101'::uuid,
    'local',
    'Emergency Plumbing & Pipe Fitting',
    'Dépannage Plomberie & Tuyauterie d''Urgence',
    'Home Repair & Maintenance',
    'Réparation & Entretien Domicile',
    'Rapid diagnostic and repair for all household water leaks, blocked drains, and water heater issues in Douala.',
    'Diagnostic et réparation rapides pour toutes les fuites d''eau, canalisations bouchées et chauffe-eau à Douala.',
    5000,
    15,
    'https://images.unsplash.com/photo-1581092335397-9583fe92d232?w=800&auto=format&fit=crop&q=80',
    'image',
    '[{"tier":"basic","price":5000,"name_en":"Call-out & Diagnosis","name_fr":"Déplacement & Diagnostic","deliveryDays":1,"revisions":0}]'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 2: Solange Fotso (Electrician - Yaoundé)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a2222222-2222-4222-8222-222222222202'::uuid,
    'Solange Fotso',
    'solange.fotso@repara.demo',
    '+237672223344',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=400&auto=format&fit=crop&q=80',
    'Certified electrical engineer and residential technician. Specializing in circuit breakers, solar installations, and wiring.',
    ARRAY['Electrician', 'Solar Panels', 'Wiring', 'Circuit Breakers']::text[],
    'Bastos, Yaoundé',
    'en'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    skills = EXCLUDED.skills,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.username_index (id, email, uid)
VALUES ('solange fotso', 'solange.fotso@repara.demo', 'a2222222-2222-4222-8222-222222222202')
ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    uid = EXCLUDED.uid;

-- Seed Gig 2: Electrical Services
INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type, packages
) VALUES (
    'seed_gig_electrician',
    'a2222222-2222-4222-8222-222222222202'::uuid,
    'local',
    'Electrical Installation & Troubleshooting',
    'Installation & Dépannage Électrique',
    'Home Repair & Maintenance',
    'Réparation & Entretien Domicile',
    'Professional home and commercial electrical diagnostics, power backup setups, and wiring repairs in Yaoundé.',
    'Diagnostic électrique résidentiel et commercial, configuration d''onduleurs/groupes et réparations à Yaoundé.',
    7500,
    20,
    'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?w=800&auto=format&fit=crop&q=80',
    'image',
    '[{"tier":"basic","price":7500,"name_en":"Inspection & Minor Fix","name_fr":"Inspection & Réparation Légère","deliveryDays":1,"revisions":0}]'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 3: Yannick Onana (AC Technician - Douala)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a3333333-3333-4333-8333-333333333303'::uuid,
    'Yannick Onana',
    'yannick.onana@repara.demo',
    '+237673334455',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80',
    'Cooling systems and generator specialist. Fast recharge, compressor repair, and regular maintenance.',
    ARRAY['AC Technician', 'Generator Repair', 'Refrigeration']::text[],
    'Bonapriso, Douala',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    skills = EXCLUDED.skills,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.username_index (id, email, uid)
VALUES ('yannick onana', 'yannick.onana@repara.demo', 'a3333333-3333-4333-8333-333333333303')
ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    uid = EXCLUDED.uid;

-- Seed Gig 3: Air Conditioner Repair
INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type, packages
) VALUES (
    'seed_gig_ac_tech',
    'a3333333-3333-4333-8333-333333333303'::uuid,
    'local',
    'Air Conditioner Cleaning & Gas Refill',
    'Entretien Climatiseur & Recharge Gaz',
    'Home Repair & Maintenance',
    'Réparation & Entretien Domicile',
    'Complete AC servicing: antibacterial cleaning, freon gas top-up, and cooling performance checks.',
    'Service complet de climatisation : nettoyage antibactérien, recharge de gaz fréon et optimisation du refroidissement.',
    10000,
    15,
    'https://images.unsplash.com/photo-1621905252507-b35492cc74b4?w=800&auto=format&fit=crop&q=80',
    'image',
    '[{"tier":"basic","price":10000,"name_en":"AC Full Service","name_fr":"Entretien Complet Climatiseur","deliveryDays":1,"revisions":0}]'::jsonb
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 4: Paulina Nkwenti (Painter - Bamenda, Northwest)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a4444444-4444-4444-8444-444444444404'::uuid,
    'Paulina Nkwenti',
    'paulina.nkwenti@repara.demo',
    '+237674445566',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
    'Professional interior and exterior painting contractor with 7 years of work in Bamenda. Clean lines, waterproofing, and modern palettes.',
    ARRAY['Painting', 'Waterproofing', 'Wall Finishing']::text[],
    'Commercial Avenue, Bamenda (Northwest)',
    'en'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_painter_nw',
    'a4444444-4444-4444-8444-444444444404'::uuid,
    'local',
    'Professional Interior & Exterior Painting',
    'Peinture Bâtiment Intérieure & Extérieure',
    'Painting & Finishing',
    'Peinture & Finition',
    'High-grade wall preparation, anti-damp coatings, and precision spray and brush painting in Bamenda.',
    'Préparation soignée des murs, traitements anti-humidité et peinture de finition haute qualité à Bamenda.',
    15000,
    25,
    'https://images.unsplash.com/photo-1589939705384-5185137a7f0f?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 5: Fabrice Tcheutchoua (Carpenter - Bafoussam, West)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a5555555-5555-4555-8555-555555555505'::uuid,
    'Fabrice Tcheutchoua',
    'fabrice.t@repara.demo',
    '+237675556677',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&auto=format&fit=crop&q=80',
    'Master carpenter and cabinet maker in Bafoussam. Custom hardwood doors, roof framing, and modern kitchen cabinetry.',
    ARRAY['Carpentry', 'Cabinet Making', 'Roof Framing']::text[],
    'Bafoussam (West Region)',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_carpenter_west',
    'a5555555-5555-4555-8555-555555555505'::uuid,
    'local',
    'Custom Woodwork & Hardwood Furniture',
    'Menuiserie Bois Massif & Meubles sur Mesure',
    'Carpentry & Woodwork',
    'Menuiserie & Bois',
    'Custom teak and iroko woodwork, wardrobe construction, and roof truss repairs across West Region.',
    'Menuiserie en bois massif (iroko, teck), placards sur mesure et charpentes dans toute la région de l''Ouest.',
    20000,
    30,
    'https://images.unsplash.com/photo-1544816155-12df9643f363?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 6: Divine Enow (Welder - Buea, Southwest)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a6666666-6666-4666-8666-666666666606'::uuid,
    'Divine Enow',
    'divine.enow@repara.demo',
    '+237676667788',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=400&auto=format&fit=crop&q=80',
    'Certified arc and MIG welder serving Buea and Limbe. High security burglary gates, railings, and metal structures.',
    ARRAY['Welder', 'Metal Fabrication', 'Burglar Proofing']::text[],
    'Molyko, Buea (Southwest)',
    'en'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_welder_sw',
    'a6666666-6666-4666-8666-666666666606'::uuid,
    'local',
    'Metal Gate Welding & Security Grills',
    'Soudure Portail Métallique & Grilles Antivol',
    'Welding & Metalwork',
    'Soudure & Métallerie',
    'Heavy duty steel sliding gates, window security bars, and metal railings in Buea and Limbe.',
    'Portails coulissants blindés, antivols fenêtres et garde-corps en fer forgé à Buéa et Limbé.',
    25000,
    20,
    'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 7: Oumarou Bouba (Generator Specialist - Garoua, North)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a7777777-7777-4777-8777-777777777707'::uuid,
    'Oumarou Bouba',
    'oumarou.bouba@repara.demo',
    '+237677778899',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&auto=format&fit=crop&q=80',
    'Diesel generator and electric pump mechanic serving businesses and residences in Garoua and the Grand North.',
    ARRAY['Generator Repair', 'Industrial Motors', 'Water Pumps']::text[],
    'Garoua (North Region)',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_generator_north',
    'a7777777-7777-4777-8777-777777777707'::uuid,
    'local',
    'Generator Overhaul & Industrial Maintenance',
    'Dépannage Groupe Électrogène & Moteurs',
    'Generator Repair',
    'Groupes Électrogènes',
    'Diesel generator maintenance, oil change, injector servicing, and automatic transfer switch (ATS) setups in Garoua.',
    'Entretien complet de groupes diesel, révision injecteurs et inverseurs de source automatiques à Garoua.',
    30000,
    40,
    'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 8: Ibrahim Bello (Solar Tech - Maroua, Far North)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a8888888-8888-4888-8888-888888888808'::uuid,
    'Ibrahim Bello',
    'ibrahim.bello@repara.demo',
    '+237678889900',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=400&auto=format&fit=crop&q=80',
    'Solar technician and renewable energy specialist in Maroua. High-efficiency solar panels, hybrid inverters, and battery storage.',
    ARRAY['Solar Panels', 'Inverters', 'Backup Power']::text[],
    'Maroua (Far North Region)',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_solar_fn',
    'a8888888-8888-4888-8888-888888888808'::uuid,
    'local',
    'Solar System Installation & Battery Backup',
    'Installation Solaire & Onduleurs Hybrides',
    'Solar Panels & Inverters',
    'Panneaux Solaires & Onduleurs',
    'High-yield photovoltaic setups tailored for hot Sahelian climate, solar boreholes, and lithium storage in Maroua.',
    'Installations solaires adaptées au climat sahélien, pompage solaire et stockage lithium à Maroua.',
    35000,
    50,
    'https://images.unsplash.com/photo-1509391365360-2e959784a276?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 9: Jean-Pierre Mvondo (Plumber - Kribi, South)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'a9999999-9999-4999-8999-999999999909'::uuid,
    'Jean-Pierre Mvondo',
    'jp.mvondo@repara.demo',
    '+237679990011',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&auto=format&fit=crop&q=80',
    'Experienced plumbing and maritime pipeline technician in Kribi. Residential installations, pool pumping, and drainage.',
    ARRAY['Plumber', 'Pool Maintenance', 'Drainage Systems']::text[],
    'Kribi (South Region)',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_plumber_south',
    'a9999999-9999-4999-8999-999999999909'::uuid,
    'local',
    'Sanitary Plumbing & Water Pump Setup',
    'Plomberie Sanitaire & Surpresseur d''Eau',
    'Home Repair & Maintenance',
    'Réparation & Entretien Domicile',
    'Booster pump installations, domestic water towers, and emergency pipe repair in Kribi and Ebolowa.',
    'Installation de surpresseurs, châteaux d''eau domestiques et tuyauterie sous pression à Kribi et Ebolowa.',
    12000,
    25,
    'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

-- Seed Artisan 10: Samuel Ndongo (Electrician - Bertoua, East)
INSERT INTO public.profiles (
    id, username, email, phone, role, is_verified, verification_label,
    profile_pic, bio, skills, hq_location, preferred_language
) VALUES (
    'b1010101-1010-4010-8010-101010101010'::uuid,
    'Samuel Ndongo',
    'samuel.ndongo@repara.demo',
    '+237670001122',
    'individual',
    true,
    'verified',
    'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&auto=format&fit=crop&q=80',
    'Certified building electrician in Bertoua. Electrical installations, high load meters, and sawmill equipment wiring.',
    ARRAY['Electrician', 'Industrial Wiring', 'Panel Upgrades']::text[],
    'Bertoua (East Region)',
    'fr'
) ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    is_verified = true,
    verification_label = 'verified';

INSERT INTO public.gigs (
    id, seller_id, gig_type, title_en, title_fr, category_en, category_fr,
    description_en, description_fr, price, service_radius, media_url, media_type
) VALUES (
    'seed_gig_electrician_east',
    'b1010101-1010-4010-8010-101010101010'::uuid,
    'local',
    'Industrial & Residential Electrical Wiring',
    'Câblage Électrique Résidentiel & Industriel',
    'Home Repair & Maintenance',
    'Réparation & Entretien Domicile',
    'Three-phase electrical installations, circuit breaker boxes, and workshop cabling in Bertoua.',
    'Installations électriques triphasées, coffrets de protection et câblage d''ateliers à Bertoua.',
    15000,
    30,
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=800&auto=format&fit=crop&q=80',
    'image'
) ON CONFLICT (id) DO NOTHING;

