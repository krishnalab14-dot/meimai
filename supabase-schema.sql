-- ====================================================================
-- மெய்மை (Meimai) Tamil Blog - Supabase PostgreSQL Database Schema
-- Run this SQL in your Supabase SQL Editor (Dashboard > SQL Editor)
-- ====================================================================

-- 1. Categories Table
CREATE TABLE IF NOT EXISTS public.categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    english_name TEXT NOT NULL,
    description TEXT DEFAULT '',
    badge_class TEXT DEFAULT '',
    theme_color TEXT DEFAULT 'amber',
    accent_color TEXT DEFAULT '#b45309',
    icon_name TEXT DEFAULT 'BookOpen',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Articles Table
CREATE TABLE IF NOT EXISTS public.articles (
    id TEXT PRIMARY KEY,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL REFERENCES public.categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    category_name TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    content_markdown TEXT NOT NULL,
    tags JSONB NOT NULL DEFAULT '[]'::jsonb,
    thumbnail TEXT NOT NULL,
    published_date TEXT NOT NULL,
    reading_time INTEGER NOT NULL DEFAULT 5,
    views INTEGER NOT NULL DEFAULT 0,
    likes INTEGER NOT NULL DEFAULT 0,
    featured BOOLEAN NOT NULL DEFAULT FALSE,
    status TEXT NOT NULL DEFAULT 'published', -- 'published' or 'draft'
    author_name TEXT NOT NULL DEFAULT 'மெய்மை ஆசிரியர் குழு',
    author_role TEXT NOT NULL DEFAULT 'ஆராய்ச்சியாளர் & கட்டுரையாளர்',
    author_avatar TEXT NOT NULL DEFAULT 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Scheduled Topics Table (for AI Auto-Publishing Queue)
CREATE TABLE IF NOT EXISTS public.scheduled_topics (
    id TEXT PRIMARY KEY,
    topic TEXT NOT NULL,
    category TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued', -- 'queued', 'generating', 'published', 'failed'
    scheduled_time TEXT DEFAULT 'விரைவில்',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    error TEXT,
    article_id TEXT REFERENCES public.articles(id) ON DELETE SET NULL
);

-- 4. Newsletter Subscribers Table
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
    email TEXT PRIMARY KEY,
    subscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Site Settings Table (Key-Value configuration storage)
CREATE TABLE IF NOT EXISTS public.site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ====================================================================
-- Performance Indexes
-- ====================================================================
CREATE INDEX IF NOT EXISTS idx_articles_slug ON public.articles(slug);
CREATE INDEX IF NOT EXISTS idx_articles_category ON public.articles(category);
CREATE INDEX IF NOT EXISTS idx_articles_published_date ON public.articles(published_date DESC);
CREATE INDEX IF NOT EXISTS idx_articles_featured ON public.articles(featured);
CREATE INDEX IF NOT EXISTS idx_articles_status ON public.articles(status);
CREATE INDEX IF NOT EXISTS idx_scheduled_topics_status ON public.scheduled_topics(status);

-- ====================================================================
-- Atomic RPC Helper Functions for Views & Likes
-- ====================================================================

-- Atomic Article Views Increment
CREATE OR REPLACE FUNCTION public.increment_article_views(article_id TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    new_views INTEGER;
BEGIN
    UPDATE public.articles
    SET views = views + 1, updated_at = NOW()
    WHERE id = article_id OR slug = article_id
    RETURNING views INTO new_views;
    
    RETURN new_views;
END;
$$;

-- Atomic Article Likes Increment / Decrement
CREATE OR REPLACE FUNCTION public.increment_article_likes(article_id TEXT, amount INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    new_likes INTEGER;
BEGIN
    UPDATE public.articles
    SET likes = GREATEST(0, likes + amount), updated_at = NOW()
    WHERE id = article_id OR slug = article_id
    RETURNING likes INTO new_likes;
    
    RETURN new_likes;
END;
$$;

-- ====================================================================
-- Row Level Security (RLS) Configuration
-- ====================================================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- Categories RLS: Anyone can read categories
CREATE POLICY "Public read categories" 
    ON public.categories FOR SELECT 
    USING (true);

-- Categories RLS: Service role can perform all actions
CREATE POLICY "Service role full access categories" 
    ON public.categories FOR ALL 
    USING (true) WITH CHECK (true);

-- Articles RLS: Anyone can read published articles
CREATE POLICY "Public read published articles" 
    ON public.articles FOR SELECT 
    USING (status = 'published' OR status IS NULL);

-- Articles RLS: Service role can perform all actions (Insert, Update, Delete, View drafts)
CREATE POLICY "Service role full access articles" 
    ON public.articles FOR ALL 
    USING (true) WITH CHECK (true);

-- Newsletter RLS: Anyone can subscribe
CREATE POLICY "Public insert newsletter" 
    ON public.newsletter_subscribers FOR INSERT 
    WITH CHECK (true);

-- Newsletter RLS: Service role full access
CREATE POLICY "Service role full access newsletter" 
    ON public.newsletter_subscribers FOR ALL 
    USING (true) WITH CHECK (true);

-- Scheduled topics RLS: Service role full access
CREATE POLICY "Service role full access scheduled_topics" 
    ON public.scheduled_topics FOR ALL 
    USING (true) WITH CHECK (true);

-- Site settings RLS: Service role full access
CREATE POLICY "Service role full access site_settings" 
    ON public.site_settings FOR ALL 
    USING (true) WITH CHECK (true);

-- ====================================================================
-- Initial Default Categories Seed
-- ====================================================================
INSERT INTO public.categories (id, name, english_name, description, badge_class, theme_color, accent_color, icon_name)
VALUES
    ('unsolved-mysteries', 'தீர்க்கப்படாத மர்மங்கள்', 'Unsolved Mysteries', 'விடை தெரியாத புதிர்கள், மர்ம நிகழ்வுகள் மற்றும் வினோத சம்பவங்கள்', 'bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800', 'amber', '#b45309', 'HelpCircle'),
    ('hidden-history', 'மறைக்கப்பட்ட வரலாறு', 'Hidden History', 'வரலாற்று பக்கங்களில் மறைக்கப்பட்ட உண்மைகள், பண்டைய நாகரிகங்கள்', 'bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800', 'emerald', '#047857', 'History'),
    ('space-science', 'விண்வெளி & அறிவியல்', 'Space & Science', 'பிரபஞ்ச ரகசியங்கள், வானியல் ஆய்வுகள் மற்றும் அறிவியல் அதிசயங்கள்', 'bg-sky-100 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800', 'sky', '#0369a1', 'Compass'),
    ('amazing-facts', 'ஆச்சரியமூட்டும் உண்மைகள்', 'Amazing Facts', 'நீங்கள் அறிந்திராத வியக்கத்தக்க அறிவியல் மற்றும் உலக உண்மைகள்', 'bg-purple-100 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800', 'purple', '#7e22ce', 'Sparkles')
ON CONFLICT (id) DO NOTHING;
