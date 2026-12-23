import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { Article, CategoryId, ScheduledTopic, NewsletterSubscriber, CategoryInfo, AdminStats } from "../src/types";
import { INITIAL_ARTICLES } from "../src/data/initialArticles";
import { CATEGORY_LIST, CATEGORIES } from "../src/data/categories";

const IS_PRODUCTION = process.env.NODE_ENV === "production";

let supabaseClient: SupabaseClient | null = null;
let isInitialized = false;

/**
 * Returns true if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are configured in the environment.
 */
export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(url && url.trim() && key && key.trim());
}

/**
 * Lazily initializes and returns the Supabase client using SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY (for backend administrative DB access; anon key is not used).
 * Throws an Error in production if either variable is missing; returns null in development
 * so callers can fall back to the in-memory store.
 */
export function getSupabase(): SupabaseClient | null {
  if (supabaseClient) {
    return supabaseClient;
  }

  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    if (IS_PRODUCTION) {
      throw new Error(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in production (anon key is not used)."
      );
    }
    return null;
  }

  supabaseClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return supabaseClient;
}

// In-Memory Fallback State (used only when Supabase credentials are not yet configured in dev environment)
let memoryArticles: Article[] = [...INITIAL_ARTICLES];
let memoryCategories: CategoryInfo[] = [...CATEGORY_LIST];
let memoryScheduled: ScheduledTopic[] = [
  {
    id: "sched-1",
    topic: "மகாபலிபுரத்தின் ஏழாவது கோயில் மற்றும் கடலடி மர்மங்கள்",
    category: "unsolved-mysteries",
    status: "queued",
    scheduledTime: "நாளை 08:00 AM",
    createdAt: new Date().toISOString(),
  },
  {
    id: "sched-2",
    topic: "கொடுமணல் அகழ்வாராய்ச்சி: சங்க காலத் தமிழர்களின் இரும்புத் தொழில்நுட்பம்",
    category: "hidden-history",
    status: "queued",
    scheduledTime: "2 நாட்களில் 08:00 AM",
    createdAt: new Date().toISOString(),
  },
  {
    id: "sched-3",
    topic: "வியாழனின் நிலவான யூரோப்பாவில் உள்ள பெருங்கடலும் உயிரின சாத்தியங்களும்",
    category: "space-science",
    status: "queued",
    scheduledTime: "3 நாட்களில் 08:00 AM",
    createdAt: new Date().toISOString(),
  },
];
let memorySubscribers: NewsletterSubscriber[] = [];
let memorySettings: Record<string, string> = {
  siteTitle: "மெய்மை | தமிழ் வரலாறு & அறிவியல் தளம்",
  siteDescription:
    "தீர்க்கப்படாத மர்மங்கள், மறைக்கப்பட்ட வரலாறு, விண்வெளி & அறிவியல், ஆச்சரியமூட்டும் உண்மைகள் நிறைந்த தமிழ் வரலாற்று & அறிவியல் ஆய்விதழ்.",
  defaultAuthorName: "மெய்மை ஆசிரியர் குழு",
  defaultAuthorRole: "ஆராய்ச்சியாளர் & கட்டுரையாளர்",
  defaultAuthorAvatar:
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80",
  articlesPerPage: "12",
  contactEmail: "contact@meimaiblog.com",
  systemPromptInstructions: "உயர்தர தமிழ் நடையில், வரலாற்று உண்மை மற்றும் அறிவியல் தரவுகளுடன் எழுதவும்.",
};

/**
 * Maps a Postgres row from the 'articles' table to the TypeScript Article model.
 */
export function mapRowToArticle(row: any): Article {
  let tags: string[] = [];
  if (Array.isArray(row.tags)) {
    tags = row.tags;
  } else if (typeof row.tags === "string") {
    try {
      tags = JSON.parse(row.tags);
    } catch {
      tags = row.tags ? [row.tags] : [];
    }
  }

  return {
    id: String(row.id),
    slug: row.slug ? String(row.slug) : String(row.id),
    title: String(row.title || ""),
    category: row.category as CategoryId,
    categoryName: String(row.category_name || row.category || ""),
    excerpt: String(row.excerpt || ""),
    content_markdown: String(row.content_markdown || ""),
    tags: Array.isArray(tags) ? tags : [],
    thumbnail: String(row.thumbnail || ""),
    thumbnail_credit:
      typeof row.thumbnail_credit === "string" && row.thumbnail_credit.trim()
        ? row.thumbnail_credit.trim()
        : null,
    published_date: String(row.published_date || ""),
    reading_time: Number(row.reading_time) || 5,
    views: Number(row.views) || 0,
    likes: Number(row.likes) || 0,
    featured: Boolean(row.featured === true || row.featured === 1 || row.featured === "true"),
    status: row.status === "draft" ? "draft" : "published",
    author: {
      name: String(row.author_name || "மெய்மை ஆசிரியர் குழு"),
      role: String(row.author_role || "ஆராய்ச்சியாளர்"),
      avatar:
        String(row.author_name || "மெய்மை ஆசிரியர் குழு").trim() === "மெய்மை ஆசிரியர் குழு"
          ? ""
          : String(row.author_avatar || ""),
    },
  };
}

/**
 * Maps a TypeScript Article model to a database row for Supabase PostgreSQL insertion.
 */
export function mapArticleToRow(art: Article): any {
  const authorName = art.author?.name || "மெய்மை ஆசிரியர் குழு";
  return {
    id: art.id,
    slug: art.slug || art.id,
    title: art.title,
    category: art.category,
    category_name: art.categoryName || art.category,
    excerpt: art.excerpt,
    content_markdown: art.content_markdown,
    tags: art.tags || [],
    thumbnail: art.thumbnail || "",
    thumbnail_credit:
      typeof art.thumbnail_credit === "string" && art.thumbnail_credit.trim()
        ? art.thumbnail_credit.trim().slice(0, 300)
        : null,
    published_date: art.published_date || new Date().toISOString().split("T")[0],
    reading_time: Number(art.reading_time) || 5,
    views: Number(art.views) || 0,
    likes: Number(art.likes) || 0,
    featured: Boolean(art.featured),
    status: art.status === "draft" ? "draft" : "published",
    author_name: authorName,
    author_role: art.author?.role || "ஆராய்ச்சியாளர்",
    author_avatar: authorName.trim() === "மெய்மை ஆசிரியர் குழு" ? "" : art.author?.avatar || "",
    updated_at: new Date().toISOString(),
  };
}

/**
 * Initializes and auto-seeds the Supabase PostgreSQL database if empty.
 */
export async function initSupabaseSchema(): Promise<void> {
  if (isInitialized) return;
  const supabase = getSupabase();
  if (!supabase) {
    console.log("[Database] Supabase credentials not set in environment. Operating in memory fallback mode.");
    isInitialized = true;
    return;
  }

  try {
    // 1. Seed categories if empty
    const { count: catCount, error: catErr } = await supabase
      .from("categories")
      .select("*", { count: "exact", head: true });

    if (!catErr && (catCount === null || catCount === 0)) {
      const categoryRows = CATEGORY_LIST.map((cat) => ({
        id: cat.id,
        name: cat.name,
        english_name: cat.englishName,
        description: cat.description,
        badge_class: cat.badgeClass || "",
        theme_color: cat.themeColor || "",
        accent_color: cat.accentColor || "",
        icon_name: cat.iconName || "BookOpen",
      }));
      await supabase.from("categories").upsert(categoryRows, { onConflict: "id" });
      console.log(`[Supabase] Seeded ${categoryRows.length} initial categories.`);
    }

    // 2. Seed articles if empty
    const { count: artCount, error: artErr } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true });

    if (!artErr && (artCount === null || artCount === 0)) {
      const articleRows = INITIAL_ARTICLES.map(mapArticleToRow);
      await supabase.from("articles").upsert(articleRows, { onConflict: "id" });
      console.log(`[Supabase] Seeded ${articleRows.length} initial articles into PostgreSQL.`);
    }

    // 3. Seed default site settings if empty
    const { count: settingsCount, error: setErr } = await supabase
      .from("site_settings")
      .select("*", { count: "exact", head: true });

    if (!setErr && (settingsCount === null || settingsCount === 0)) {
      const defaultSettingsRows = Object.entries(memorySettings).map(([key, value]) => ({
        key,
        value,
      }));
      await supabase.from("site_settings").upsert(defaultSettingsRows, { onConflict: "key" });
    }

    // 4. Seed scheduled topics if empty
    const { count: schedCount, error: schedErr } = await supabase
      .from("scheduled_topics")
      .select("*", { count: "exact", head: true });

    if (!schedErr && (schedCount === null || schedCount === 0)) {
      const defaultSchedRows = memoryScheduled.map((st) => ({
        id: st.id,
        topic: st.topic,
        category: st.category,
        status: st.status,
        scheduled_time: st.scheduledTime,
        created_at: st.createdAt,
      }));
      await supabase.from("scheduled_topics").upsert(defaultSchedRows, { onConflict: "id" });
    }

    console.log("[Supabase] Database connected and verified successfully.");
    isInitialized = true;
  } catch (err) {
    console.error("[Supabase] Initialization check error:", err);
    isInitialized = true;
  }
}

// ---------------------------------------------------------------------------
// ARTICLES CRUD
// ---------------------------------------------------------------------------

export interface FetchArticlesParams {
  category?: string;
  search?: string;
  featured?: boolean | string;
  status?: string;
  page?: number;
  limit?: number;
}

function fetchFromMemoryArticles(
  params: FetchArticlesParams,
  offset: number,
  limit: number,
  page: number
): { articles: Article[]; total: number; totalPages: number; page: number; limit: number } {
  let list = [...memoryArticles];
  if (params.category && params.category !== "all") {
    list = list.filter((a) => a.category === params.category);
  }
  if (params.featured === true || params.featured === "true" || params.featured === "1") {
    list = list.filter((a) => a.featured);
  }
  if (params.status === "draft") {
    list = list.filter((a) => a.status === "draft");
  } else if (params.status === "published") {
    list = list.filter((a) => a.status !== "draft");
  } else if (params.status !== "all") {
    list = list.filter((a) => a.status !== "draft");
  }
  if (params.search && params.search.trim()) {
    const q = params.search.toLowerCase().trim();
    list = list.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.content_markdown.toLowerCase().includes(q) ||
        (a.tags && a.tags.some((t) => t.toLowerCase().includes(q)))
    );
  }
  const total = list.length;
  const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;
  const articles = list.slice(offset, offset + limit);
  return { articles, total, totalPages, page, limit };
}

export async function fetchArticlesFromDb(params: FetchArticlesParams): Promise<{
  articles: Article[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
}> {
  await initSupabaseSchema();
  const supabase = getSupabase();
  const page = Math.max(1, params.page || 1);
  const limit = params.limit !== undefined && params.limit > 0 ? params.limit : 100;
  const offset = (page - 1) * limit;

  if (!supabase) {
    return fetchFromMemoryArticles(params, offset, limit, page);
  }

  try {
    let query = supabase.from("articles").select("*", { count: "exact" });

    if (params.category && params.category !== "all") {
      query = query.eq("category", params.category);
    }

    if (params.featured === true || params.featured === "true" || params.featured === "1") {
      query = query.eq("featured", true);
    }

    if (params.status === "draft") {
      query = query.eq("status", "draft");
    } else if (params.status === "published") {
      query = query.or("status.eq.published,status.is.null");
    } else if (params.status !== "all") {
      query = query.or("status.eq.published,status.is.null");
    }

    if (params.search && params.search.trim()) {
      // Sanitize input to prevent PostgREST syntax manipulation (.or() uses commas and parentheses)
      const sanitized = params.search.trim().replace(/[,()"\\]/g, " ").trim();
      if (sanitized) {
        query = query.or(
          `title.ilike.%${sanitized}%,excerpt.ilike.%${sanitized}%,content_markdown.ilike.%${sanitized}%`
        );
      }
    }

    query = query
      .order("published_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);

    const { data, error, count } = await query;

    if (error) {
      console.warn("[Supabase] Query warning in fetchArticlesFromDb (tables may not exist yet, using memory data):", error.message);
      return fetchFromMemoryArticles(params, offset, limit, page);
    }

    const total = count ?? (data?.length || 0);
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;
    const articles: Article[] = (data || []).map(mapRowToArticle);

    return { articles, total, totalPages, page, limit };
  } catch (err: any) {
    console.warn("[Supabase] Unexpected error in fetchArticlesFromDb, falling back to memory:", err?.message);
    return fetchFromMemoryArticles(params, offset, limit, page);
  }
}

export async function fetchArticleByIdOrSlug(idOrSlug: string): Promise<Article | null> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    const found = memoryArticles.find((a) => a.id === idOrSlug || a.slug === idOrSlug);
    return found || null;
  }

  try {
    const { data, error } = await supabase
      .from("articles")
      .select("*")
      .or(`id.eq.${idOrSlug},slug.eq.${idOrSlug}`)
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      const found = memoryArticles.find((a) => a.id === idOrSlug || a.slug === idOrSlug);
      return found || null;
    }

    return mapRowToArticle(data);
  } catch {
    const found = memoryArticles.find((a) => a.id === idOrSlug || a.slug === idOrSlug);
    return found || null;
  }
}

export async function insertArticle(art: Article): Promise<Article> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    const index = memoryArticles.findIndex((a) => a.id === art.id);
    if (index >= 0) {
      memoryArticles[index] = { ...art };
    } else {
      memoryArticles.unshift({ ...art });
    }
    return art;
  }

  const row = mapArticleToRow(art);
  const { data, error } = await supabase
    .from("articles")
    .upsert(row, { onConflict: "id" })
    .select()
    .single();

  if (error) {
    console.error("[Supabase] Error inserting/upserting article:", error);
    throw new Error(error.message);
  }

  return mapRowToArticle(data);
}

export async function updateArticleInDb(id: string, updates: Partial<Article>): Promise<Article | null> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  const existing = await fetchArticleByIdOrSlug(id);
  if (!existing) {
    return null;
  }

  const merged: Article = {
    ...existing,
    ...updates,
    id: existing.id,
    featured: updates.featured !== undefined ? Boolean(updates.featured) : existing.featured,
    status: updates.status !== undefined ? (updates.status === "draft" ? "draft" : "published") : existing.status,
  };

  return await insertArticle(merged);
}

export async function deleteArticleFromDb(id: string): Promise<boolean> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    const initLen = memoryArticles.length;
    memoryArticles = memoryArticles.filter((a) => a.id !== id && a.slug !== id);
    return memoryArticles.length < initLen;
  }

  const { error } = await supabase
    .from("articles")
    .delete()
    .or(`id.eq.${id},slug.eq.${id}`);

  if (error) {
    console.error("[Supabase] Error deleting article:", error);
    return false;
  }

  return true;
}

export async function incrementArticleViewsInDb(idOrSlug: string): Promise<number | null> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    const art = memoryArticles.find((a) => a.id === idOrSlug || a.slug === idOrSlug);
    if (art) {
      art.views = (art.views || 0) + 1;
      return art.views;
    }
    return null;
  }

  // 1. Try atomic PostgreSQL RPC if configured
  try {
    const { data: rpcViews, error: rpcErr } = await supabase.rpc("increment_article_views", {
      article_identifier: idOrSlug,
    });
    if (!rpcErr && typeof rpcViews === "number") {
      return rpcViews;
    }
  } catch {
    // Fallback to standard Supabase select & update below
  }

  // Standard fallback
  const existing = await fetchArticleByIdOrSlug(idOrSlug);
  if (!existing) return null;

  const newViews = (existing.views || 0) + 1;
  const { error } = await supabase
    .from("articles")
    .update({ views: newViews, updated_at: new Date().toISOString() })
    .eq("id", existing.id);

  if (error) {
    console.error("[Supabase] Error incrementing views:", error);
    return null;
  }

  return newViews;
}

export async function updateArticleLikesInDb(idOrSlug: string, delta: number): Promise<number | null> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    const art = memoryArticles.find((a) => a.id === idOrSlug || a.slug === idOrSlug);
    if (art) {
      art.likes = Math.max(0, (art.likes || 0) + delta);
      return art.likes;
    }
    return null;
  }

  // 1. Try atomic PostgreSQL RPC if configured
  try {
    const { data: rpcLikes, error: rpcErr } = await supabase.rpc("increment_article_likes", {
      article_identifier: idOrSlug,
      delta,
    });
    if (!rpcErr && typeof rpcLikes === "number") {
      return rpcLikes;
    }
  } catch {
    // Fallback to standard Supabase select & update
  }

  const existing = await fetchArticleByIdOrSlug(idOrSlug);
  if (!existing) return null;

  const newLikes = Math.max(0, (existing.likes || 0) + delta);
  const { error } = await supabase
    .from("articles")
    .update({ likes: newLikes, updated_at: new Date().toISOString() })
    .eq("id", existing.id);

  if (error) {
    console.error("[Supabase] Error updating likes:", error);
    return null;
  }

  return newLikes;
}

export async function resetDatabaseInDb(): Promise<void> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    memoryArticles = [...INITIAL_ARTICLES];
    return;
  }

  // Delete all articles and reseed with initial articles
  await supabase.from("articles").delete().neq("id", "___NEVER_MATCH___");
  const rows = INITIAL_ARTICLES.map(mapArticleToRow);
  await supabase.from("articles").upsert(rows, { onConflict: "id" });
}

// ---------------------------------------------------------------------------
// SITE SETTINGS
// ---------------------------------------------------------------------------

export async function getSiteSetting(key: string, defaultValue: string = ""): Promise<string> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    return memorySettings[key] !== undefined ? memorySettings[key] : defaultValue;
  }

  const { data, error } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();

  if (error || !data) {
    return defaultValue;
  }

  return data.value;
}

export async function setSiteSetting(key: string, value: string): Promise<void> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    memorySettings[key] = value;
    return;
  }

  const { error } = await supabase
    .from("site_settings")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });

  if (error) {
    console.error("[Supabase] Error setting site setting:", error);
  }
}

export async function getAllSiteSettings(): Promise<Record<string, string>> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  const settings: Record<string, string> = {
    siteTitle: "மெய்மை | தமிழ் வரலாறு & அறிவியல் தளம்",
    siteDescription:
      "தீர்க்கப்படாத மர்மங்கள், மறைக்கப்பட்ட வரலாறு, விண்வெளி & அறிவியல், ஆச்சரியமூட்டும் உண்மைகள் நிறைந்த தமிழ் வரலாற்று & அறிவியல் ஆய்விதழ்.",
    defaultAuthorName: "மெய்மை ஆசிரியர் குழு",
    defaultAuthorRole: "ஆராய்ச்சியாளர் & கட்டுரையாளர்",
    defaultAuthorAvatar:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80",
    articlesPerPage: "12",
    contactEmail: "contact@meimaiblog.com",
    systemPromptInstructions: "உயர்தர தமிழ் நடையில், வரலாற்று உண்மை மற்றும் அறிவியல் தரவுகளுடன் எழுதவும்.",
  };

  if (!supabase) {
    for (const [k, v] of Object.entries(memorySettings)) {
      if (k !== "custom_admin_password") {
        settings[k] = v;
      }
    }
    return settings;
  }

  const { data, error } = await supabase.from("site_settings").select("key, value");
  if (!error && data) {
    for (const r of data) {
      if (r.key !== "custom_admin_password") {
        settings[r.key] = r.value;
      }
    }
  }

  return settings;
}

// ---------------------------------------------------------------------------
// CATEGORIES
// ---------------------------------------------------------------------------

export async function fetchCategoriesFromDb(): Promise<CategoryInfo[]> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    return memoryCategories;
  }

  const { data, error } = await supabase.from("categories").select("*");
  if (error || !data || data.length === 0) {
    return CATEGORY_LIST;
  }

  return data.map((r: any) => ({
    id: r.id,
    name: r.name,
    englishName: r.english_name || r.name,
    description: r.description || "",
    badgeClass: r.badge_class || "",
    themeColor: r.theme_color || "",
    accentColor: r.accent_color || "",
    iconName: r.icon_name || "BookOpen",
  }));
}

export async function upsertCategoryInDb(cat: {
  id: string;
  name: string;
  englishName?: string;
  description?: string;
  badgeClass?: string;
  themeColor?: string;
  accentColor?: string;
  iconName?: string;
}): Promise<void> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  const cleanId = String(cat.id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  const row = {
    id: cleanId,
    name: cat.name,
    english_name: cat.englishName || cat.name,
    description: cat.description || "",
    badge_class:
      cat.badgeClass ||
      "bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
    theme_color: cat.themeColor || "amber",
    accent_color: cat.accentColor || "#b45309",
    icon_name: cat.iconName || "BookOpen",
  };

  if (!supabase) {
    const idx = memoryCategories.findIndex((c) => c.id === cleanId);
    const item: CategoryInfo = {
      id: cleanId,
      name: row.name,
      englishName: row.english_name,
      description: row.description,
      badgeClass: row.badge_class,
      themeColor: row.theme_color,
      accentColor: row.accent_color,
      iconName: row.icon_name,
    };
    if (idx >= 0) memoryCategories[idx] = item;
    else memoryCategories.push(item);
    return;
  }

  const { error } = await supabase.from("categories").upsert(row, { onConflict: "id" });
  if (error) {
    console.error("[Supabase] Error upserting category:", error);
    throw new Error(error.message);
  }
}

export async function updateCategoryInDb(
  id: string,
  cat: {
    name?: string;
    englishName?: string;
    description?: string;
    badgeClass?: string;
    themeColor?: string;
    accentColor?: string;
    iconName?: string;
  }
): Promise<void> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  const updates: any = {};
  if (cat.name !== undefined) updates.name = cat.name;
  if (cat.englishName !== undefined) updates.english_name = cat.englishName;
  if (cat.description !== undefined) updates.description = cat.description;
  if (cat.badgeClass !== undefined) updates.badge_class = cat.badgeClass;
  if (cat.themeColor !== undefined) updates.theme_color = cat.themeColor;
  if (cat.accentColor !== undefined) updates.accent_color = cat.accentColor;
  if (cat.iconName !== undefined) updates.icon_name = cat.iconName;

  if (!supabase) {
    const idx = memoryCategories.findIndex((c) => c.id === id);
    if (idx >= 0) {
      memoryCategories[idx] = {
        ...memoryCategories[idx],
        ...cat,
        englishName: cat.englishName || memoryCategories[idx].englishName,
      };
    }
    return;
  }

  const { error } = await supabase.from("categories").update(updates).eq("id", id);
  if (error) {
    console.error("[Supabase] Error updating category:", error);
    throw new Error(error.message);
  }
}

export async function deleteCategoryFromDb(id: string): Promise<boolean> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    memoryCategories = memoryCategories.filter((c) => c.id !== id);
    return true;
  }

  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    console.error("[Supabase] Error deleting category:", error);
    return false;
  }
  return true;
}

export async function countArticlesInCategory(categoryId: string): Promise<number> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    return memoryArticles.filter((a) => a.category === categoryId).length;
  }

  const { count, error } = await supabase
    .from("articles")
    .select("*", { count: "exact", head: true })
    .eq("category", categoryId);

  if (error) return 0;
  return count || 0;
}

// ---------------------------------------------------------------------------
// SCHEDULED TOPICS
// ---------------------------------------------------------------------------

export async function fetchScheduledTopicsFromDb(): Promise<ScheduledTopic[]> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    return memoryScheduled;
  }

  const { data, error } = await supabase
    .from("scheduled_topics")
    .select("*")
    .order("created_at", { ascending: false });

  if (error || !data || data.length === 0) {
    return memoryScheduled;
  }

  return data.map((r: any) => ({
    id: r.id,
    topic: r.topic,
    category: r.category as CategoryId,
    status: r.status,
    scheduledTime: r.scheduled_time,
    createdAt: r.created_at,
    error: r.error,
    articleId: r.article_id,
  }));
}

export async function upsertScheduledTopicInDb(topic: {
  id?: string;
  topic: string;
  category: string;
  status?: string;
  scheduledTime?: string;
  createdAt?: string;
  error?: string | null;
  articleId?: string | null;
}): Promise<string> {
  await initSupabaseSchema();
  const supabase = getSupabase();
  const schedId = topic.id || `sched-${Date.now()}`;
  const row = {
    id: schedId,
    topic: topic.topic,
    category: topic.category,
    status: topic.status || "queued",
    scheduled_time: topic.scheduledTime || "விரைவில்",
    error: topic.error || null,
    article_id: topic.articleId || null,
    created_at: topic.createdAt || new Date().toISOString(),
  };

  if (!supabase) {
    const idx = memoryScheduled.findIndex((s) => s.id === schedId);
    const item: ScheduledTopic = {
      id: schedId,
      topic: row.topic,
      category: row.category as CategoryId,
      status: row.status as any,
      scheduledTime: row.scheduled_time,
      createdAt: row.created_at,
      error: row.error || undefined,
      articleId: row.article_id || undefined,
    };
    if (idx >= 0) memoryScheduled[idx] = item;
    else memoryScheduled.unshift(item);
    return schedId;
  }

  const { error } = await supabase.from("scheduled_topics").upsert(row, { onConflict: "id" });
  if (error) {
    console.error("[Supabase] Error saving scheduled topic:", error);
    throw new Error(error.message);
  }

  return schedId;
}

export async function deleteScheduledTopicFromDb(id: string): Promise<boolean> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    memoryScheduled = memoryScheduled.filter((s) => s.id !== id);
    return true;
  }

  const { error } = await supabase.from("scheduled_topics").delete().eq("id", id);
  return !error;
}

// ---------------------------------------------------------------------------
// NEWSLETTER SUBSCRIBERS
// ---------------------------------------------------------------------------

export async function fetchNewsletterSubscribersFromDb(): Promise<NewsletterSubscriber[]> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    return memorySubscribers;
  }

  const { data, error } = await supabase
    .from("newsletter_subscribers")
    .select("*")
    .order("subscribed_at", { ascending: false });

  if (error || !data) {
    return [];
  }

  return data.map((r: any) => ({
    email: r.email,
    subscribedAt: r.subscribed_at,
  }));
}

export async function countNewsletterSubscribersFromDb(): Promise<number> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  if (!supabase) {
    return memorySubscribers.length;
  }

  const { count, error } = await supabase
    .from("newsletter_subscribers")
    .select("*", { count: "exact", head: true });

  if (error) {
    console.error("[Supabase] Error counting newsletter subscribers:", error);
    return 0;
  }

  return count || 0;
}

export async function addNewsletterSubscriberInDb(
  email: string
): Promise<{ success: boolean; alreadySubscribed: boolean }> {
  await initSupabaseSchema();
  const supabase = getSupabase();
  const cleanEmail = email.trim().toLowerCase();

  if (!supabase) {
    const exists = memorySubscribers.some((s) => s.email === cleanEmail);
    if (exists) {
      return { success: true, alreadySubscribed: true };
    }
    memorySubscribers.unshift({ email: cleanEmail, subscribedAt: new Date().toISOString() });
    return { success: true, alreadySubscribed: false };
  }

  // Check if existing
  const { data: existing } = await supabase
    .from("newsletter_subscribers")
    .select("email")
    .eq("email", cleanEmail)
    .maybeSingle();

  if (existing) {
    return { success: true, alreadySubscribed: true };
  }

  const { error } = await supabase.from("newsletter_subscribers").insert({
    email: cleanEmail,
    subscribed_at: new Date().toISOString(),
  });

  if (error) {
    console.error("[Supabase] Error adding newsletter subscriber:", error);
    throw new Error(error.message);
  }

  return { success: true, alreadySubscribed: false };
}

export async function deleteNewsletterSubscriberFromDb(email: string): Promise<boolean> {
  await initSupabaseSchema();
  const supabase = getSupabase();
  const cleanEmail = decodeURIComponent(email).trim().toLowerCase();

  if (!supabase) {
    memorySubscribers = memorySubscribers.filter((s) => s.email !== cleanEmail);
    return true;
  }

  const { error } = await supabase.from("newsletter_subscribers").delete().eq("email", cleanEmail);
  return !error;
}

// ---------------------------------------------------------------------------
// ADMIN STATS
// ---------------------------------------------------------------------------

export async function fetchAdminStats(): Promise<AdminStats> {
  await initSupabaseSchema();
  const supabase = getSupabase();

  const getMemoryStats = (): AdminStats => {
    const totalArticles = memoryArticles.length;
    const publishedArticles = memoryArticles.filter((a) => a.status !== "draft").length;
    const draftArticles = memoryArticles.filter((a) => a.status === "draft").length;
    const totalViews = memoryArticles.reduce((acc, a) => acc + (a.views || 0), 0);
    const totalLikes = memoryArticles.reduce((acc, a) => acc + (a.likes || 0), 0);
    const totalSubscribers = memorySubscribers.length;
    const totalScheduled = memoryScheduled.filter((s) => s.status === "queued").length;

    const categoryCounts: Record<string, number> = {};
    for (const a of memoryArticles) {
      categoryCounts[a.category] = (categoryCounts[a.category] || 0) + 1;
    }

    const recentArticles = memoryArticles.slice(0, 5);
    const recentSubscribers = memorySubscribers.slice(0, 5);

    return {
      totalArticles,
      publishedArticles,
      draftArticles,
      totalViews,
      totalLikes,
      totalSubscribers,
      totalScheduled,
      categoryCounts,
      recentArticles,
      recentSubscribers,
    };
  };

  if (!supabase) {
    return getMemoryStats();
  }

  try {
    // 1. Total & status counts
    const { count: totalArticles, error: artCountErr } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true });

    if (artCountErr) {
      return getMemoryStats();
    }

    const { count: publishedArticles } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true })
      .neq("status", "draft");

    const { count: draftArticles } = await supabase
      .from("articles")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft");

    const { count: totalSubscribers } = await supabase
      .from("newsletter_subscribers")
      .select("*", { count: "exact", head: true });

    const { count: totalScheduled } = await supabase
      .from("scheduled_topics")
      .select("*", { count: "exact", head: true })
      .eq("status", "queued");

    // Sum views and likes
    const { data: allArticlesData } = await supabase
      .from("articles")
      .select("views, likes, category");

    let totalViews = 0;
    let totalLikes = 0;
    const categoryCounts: Record<string, number> = {};

    if (allArticlesData) {
      for (const item of allArticlesData) {
        totalViews += Number(item.views) || 0;
        totalLikes += Number(item.likes) || 0;
        if (item.category) {
          categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
        }
      }
    }

    // Recent 5 articles
    const { data: recentArtData } = await supabase
      .from("articles")
      .select("*")
      .order("published_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5);

    // Recent 5 subscribers
    const { data: recentSubData } = await supabase
      .from("newsletter_subscribers")
      .select("*")
      .order("subscribed_at", { ascending: false })
      .limit(5);

    return {
      totalArticles: totalArticles || 0,
      publishedArticles: publishedArticles || 0,
      draftArticles: draftArticles || 0,
      totalViews,
      totalLikes,
      totalSubscribers: totalSubscribers || 0,
      totalScheduled: totalScheduled || 0,
      categoryCounts,
      recentArticles: (recentArtData || []).map(mapRowToArticle),
      recentSubscribers: (recentSubData || []).map((r: any) => ({
        email: r.email,
        subscribedAt: r.subscribed_at,
      })),
    };
  } catch (err) {
    console.warn("[Supabase] Error fetching admin stats, using memory fallback:", err);
    return getMemoryStats();
  }
}
