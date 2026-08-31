import initSqlJs, { Database } from "sql.js";
import fs from "fs";
import path from "path";
import { Article, CategoryId, ScheduledTopic, NewsletterSubscriber } from "../src/types";
import { INITIAL_ARTICLES } from "../src/data/initialArticles";
import { CATEGORY_LIST } from "../src/data/categories";

let dbInstance: Database | null = null;
const dbFilePath = path.join(process.cwd(), "meimai_blog.sqlite");

// Auto-save SQLite file to disk
export function persistDb() {
  if (!dbInstance) return;
  try {
    const data = dbInstance.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbFilePath, buffer);
  } catch (err) {
    console.error("[SQLite WASM] Failed to persist database to disk:", err);
  }
}

export async function getDb(): Promise<Database> {
  if (dbInstance) {
    return dbInstance;
  }

  const SQL = await initSqlJs();

  if (fs.existsSync(dbFilePath)) {
    try {
      const fileBuffer = fs.readFileSync(dbFilePath);
      dbInstance = new SQL.Database(fileBuffer);
    } catch (e) {
      console.warn("[SQLite WASM] Corrupted DB file, creating fresh DB:", e);
      dbInstance = new SQL.Database();
    }
  } else {
    dbInstance = new SQL.Database();
  }

  await initSchema(dbInstance);
  persistDb();
  return dbInstance;
}

// Helper for running queries with parameters and returning objects
export function dbAll<T = any>(db: Database, sql: string, params: any[] = []): T[] {
  const stmt = db.prepare(sql);
  if (params && params.length > 0) {
    stmt.bind(params);
  }
  const results: T[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject() as unknown as T);
  }
  stmt.free();
  return results;
}

export function dbGet<T = any>(db: Database, sql: string, params: any[] = []): T | null {
  const rows = dbAll<T>(db, sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export function dbRun(db: Database, sql: string, params: any[] = []): { changes: number } {
  db.run(sql, params);
  persistDb();
  return { changes: db.getRowsModified() };
}

async function initSchema(db: Database) {
  // Categories Table
  db.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      english_name TEXT NOT NULL,
      description TEXT NOT NULL,
      badge_class TEXT,
      theme_color TEXT,
      accent_color TEXT,
      icon_name TEXT
    );
  `);

  // Articles Table
  db.run(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      category_name TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      content_markdown TEXT NOT NULL,
      tags TEXT NOT NULL, -- JSON array of strings
      thumbnail TEXT NOT NULL,
      published_date TEXT NOT NULL,
      reading_time INTEGER NOT NULL DEFAULT 5,
      views INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      featured INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'published',
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      author_avatar TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Try adding status column if upgrading existing DB
  try {
    db.run("ALTER TABLE articles ADD COLUMN status TEXT DEFAULT 'published';");
  } catch {
    // Column already exists
  }

  // Site Settings Table
  db.run(`
    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Scheduled Topics Table
  db.run(`
    CREATE TABLE IF NOT EXISTS scheduled_topics (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      scheduled_time TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      error TEXT,
      article_id TEXT
    );
  `);

  // Newsletter Subscribers Table
  db.run(`
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      email TEXT PRIMARY KEY,
      subscribed_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Indexes
  db.run(`
    CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category);
  `);

  // Seed Categories if empty
  const categoryCount = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM categories");
  if (!categoryCount || categoryCount.count === 0) {
    for (const cat of CATEGORY_LIST) {
      dbRun(
        db,
        `INSERT OR REPLACE INTO categories (id, name, english_name, description, badge_class, theme_color, accent_color, icon_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cat.id,
          cat.name,
          cat.englishName,
          cat.description,
          cat.badgeClass,
          cat.themeColor,
          cat.accentColor,
          cat.iconName,
        ]
      );
    }
  }

  // Seed Articles if empty
  const articleCount = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM articles");
  if (!articleCount || articleCount.count === 0) {
    for (const art of INITIAL_ARTICLES) {
      insertArticle(db, art);
    }
    console.log(`[SQLite WASM] Seeded ${INITIAL_ARTICLES.length} initial articles.`);
  }

  // Seed Scheduled Topics if empty
  const scheduledCount = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM scheduled_topics");
  if (!scheduledCount || scheduledCount.count === 0) {
    const defaultTopics = [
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

    for (const st of defaultTopics) {
      dbRun(
        db,
        `INSERT OR REPLACE INTO scheduled_topics (id, topic, category, status, scheduled_time, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [st.id, st.topic, st.category, st.status, st.scheduledTime, st.createdAt]
      );
    }
  }
}

export function mapRowToArticle(row: any): Article {
  let tags: string[] = [];
  try {
    tags = typeof row.tags === "string" ? JSON.parse(row.tags) : row.tags || [];
  } catch {
    tags = [];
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
    published_date: String(row.published_date || ""),
    reading_time: Number(row.reading_time) || 5,
    views: Number(row.views) || 0,
    likes: Number(row.likes) || 0,
    featured: Boolean(Number(row.featured) === 1 || row.featured === true),
    status: row.status === "draft" ? "draft" : "published",
    author: {
      name: String(row.author_name || "மெய்மை ஆசிரியர் குழு"),
      role: String(row.author_role || "ஆராய்ச்சியாளர்"),
      avatar: String(
        row.author_avatar ||
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
      ),
    },
  };
}

export function insertArticle(db: Database, art: Article): void {
  const tagsJson = JSON.stringify(art.tags || []);
  const featuredInt = art.featured ? 1 : 0;
  const statusStr = art.status === "draft" ? "draft" : "published";
  const authorName = art.author?.name || "மெய்மை ஆசிரியர் குழு";
  const authorRole = art.author?.role || "ஆராய்ச்சியாளர்";
  const authorAvatar =
    art.author?.avatar ||
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80";

  dbRun(
    db,
    `INSERT OR REPLACE INTO articles (
      id, slug, title, category, category_name, excerpt, content_markdown,
      tags, thumbnail, published_date, reading_time, views, likes, featured, status,
      author_name, author_role, author_avatar, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [
      art.id,
      art.slug || art.id,
      art.title,
      art.category,
      art.categoryName || art.category,
      art.excerpt,
      art.content_markdown,
      tagsJson,
      art.thumbnail,
      art.published_date || new Date().toISOString().split("T")[0],
      art.reading_time || 5,
      art.views || 0,
      art.likes || 0,
      featuredInt,
      statusStr,
      authorName,
      authorRole,
      authorAvatar,
    ]
  );
}

export function getSiteSetting(db: Database, key: string, defaultValue: string = ""): string {
  const row = dbGet<{ value: string }>(db, "SELECT value FROM site_settings WHERE key = ? LIMIT 1", [key]);
  return row ? row.value : defaultValue;
}

export function setSiteSetting(db: Database, key: string, value: string): void {
  dbRun(db, "INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)", [key, value]);
}

export function getAllSiteSettings(db: Database): Record<string, string> {
  const rows = dbAll<{ key: string; value: string }>(db, "SELECT key, value FROM site_settings");
  const settings: Record<string, string> = {
    siteTitle: "மெய்மை | தமிழ் வரலாறு & அறிவியல் தளம்",
    siteDescription: "தீர்க்கப்படாத மர்மங்கள், மறைக்கப்பட்ட வரலாறு, விண்வெளி & அறிவியல், ஆச்சரியமூட்டும் உண்மைகள் நிறைந்த தமிழ் வரலாற்று & அறிவியல் ஆய்விதழ்.",
    defaultAuthorName: "மெய்மை ஆசிரியர் குழு",
    defaultAuthorRole: "ஆராய்ச்சியாளர் & கட்டுரையாளர்",
    defaultAuthorAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80",
    articlesPerPage: "12",
    contactEmail: "contact@meimaiblog.com",
    systemPromptInstructions: "உயர்தர தமிழ் நடையில், வரலாற்று உண்மை மற்றும் அறிவியல் தரவுகளுடன் எழுதவும்.",
  };
  for (const r of rows) {
    if (r.key !== "custom_admin_password") {
      settings[r.key] = r.value;
    }
  }
  return settings;
}

export function resetDatabase(db: Database): void {
  dbRun(db, "DELETE FROM articles;");
  for (const art of INITIAL_ARTICLES) {
    insertArticle(db, art);
  }
}

