import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import session from "express-session";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import dotenv from "dotenv";
import {
  handleGenerateArticle,
  handleGenerateArticleStream,
} from "./server/api/generate";
import {
  uploadImageMiddleware,
  handleUploadImage,
  handleValidateImageUrl,
  validateImageUrl,
  isOwnArticleImageUrl,
  isStockUnsplashUrl,
  deleteArticleImageFromBucket,
} from "./server/api/images";
import {
  fetchArticlesFromDb,
  fetchArticleByIdOrSlug,
  insertArticle,
  updateArticleInDb,
  deleteArticleFromDb,
  incrementArticleViewsInDb,
  updateArticleLikesInDb,
  resetDatabaseInDb,
  getSiteSetting,
  setSiteSetting,
  getAllSiteSettings,
  fetchCategoriesFromDb,
  upsertCategoryInDb,
  updateCategoryInDb,
  deleteCategoryFromDb,
  countArticlesInCategory,
  fetchScheduledTopicsFromDb,
  upsertScheduledTopicInDb,
  deleteScheduledTopicFromDb,
  fetchNewsletterSubscribersFromDb,
  countNewsletterSubscribersFromDb,
  addNewsletterSubscriberInDb,
  deleteNewsletterSubscriberFromDb,
  fetchAdminStats,
  initSupabaseSchema,
  isSupabaseConfigured,
} from "./server/db";
import { generateArticleMeta, generateCategoryMeta, generateDefaultMeta, injectTagsIntoHtml, getBaseUrl } from "./server/seo";
import { CATEGORIES } from "./src/data/categories";
import { Article, CategoryId, ScheduledTopic, NewsletterSubscriber } from "./src/types";

dotenv.config();

const IS_PRODUCTION = process.env.NODE_ENV === "production";
const ENV_SESSION_SECRET = process.env.SESSION_SECRET?.trim() || "";
const ENV_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD?.trim() || "";
const ADMIN_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Never use a hardcoded fallback secret.
// In development, generate a random per-startup secret when SESSION_SECRET is unset.
// In production, require SESSION_SECRET from the environment; the ephemeral value only keeps express-session from crashing while /api/admin/login returns 503.
const SESSION_SECRET = ENV_SESSION_SECRET || crypto.randomBytes(32).toString("hex");

function getAdminAuthConfigError(): string | null {
  if (IS_PRODUCTION && (!ENV_SESSION_SECRET || !ENV_ADMIN_PASSWORD)) {
    return "நிர்வாக உள்நுழைவு சேவை தற்போது கிடைக்கவில்லை. சேவையக பாதுகாப்பு அமைப்புகள் (SESSION_SECRET, ADMIN_PASSWORD) கட்டமைக்கப்படவில்லை.";
  }
  if (!IS_PRODUCTION && !ENV_ADMIN_PASSWORD) {
    return "நிர்வாக உள்நுழைவு முடக்கப்பட்டுள்ளது. ADMIN_PASSWORD சூழல் மாறி அமைக்கப்படவில்லை.";
  }
  return null;
}

/**
 * Validates configuration keys and logs helpful diagnostics at startup.
 * Does not throw fatal errors to prevent crashing the server during container boots.
 */
function checkStartupConfiguration() {
  if (IS_PRODUCTION) {
    if (!ENV_SESSION_SECRET || !ENV_ADMIN_PASSWORD) {
      console.error(
        "[Security Error] Production environment requires both SESSION_SECRET and ADMIN_PASSWORD to be set. /api/admin/login will return 503."
      );
    }
  } else {
    if (!ENV_SESSION_SECRET) {
      console.warn("[Notice] SESSION_SECRET is not set. Generated a random secret for this development server run.");
    }
    if (!ENV_ADMIN_PASSWORD) {
      console.error("[Security Notice] ADMIN_PASSWORD is not set. Admin login is disabled until ADMIN_PASSWORD is configured.");
    }
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.warn("[Notice] GEMINI_API_KEY is not configured. AI auto-writing endpoints will require GEMINI_API_KEY in Secrets.");
  }
}

checkStartupConfiguration();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set("trust proxy", 1);

// HTTP Security Headers using Helmet (configured to allow external image CDN and Vite SPA assets)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        styleSrc: ["'self'", "'unsafe-inline'", "https:"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https:"],
        connectSrc: ["'self'", "https:", "wss:"],
        fontSrc: ["'self'", "data:", "https:"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(express.json({ limit: "10mb" }));

// Rate limiters for brute-force and abuse protection
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // Max 15 attempts per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "அதிக உள்நுழைவு முயற்சிகள் மேற்கொள்ளப்பட்டுள்ளன. தயவுசெய்து 15 நிமிடங்கள் கழித்து மீண்டும் முயற்சிக்கவும் (Too many login attempts. Please try again after 15 minutes)."
  }
});

const generateArticleRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // Max 10 generation requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "AI கட்டுரை உருவாக்கும் வரம்பு தாண்டப்பட்டது. தயவுசெய்து சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும் (Generation rate limit exceeded. Please wait a moment before trying again)."
  }
});

const newsletterRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Max 5 newsletter subscriptions per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "அதிக முறை சந்தா கோரிக்கைகள் வந்துள்ளன. தயவுசெய்து சிறிது நேரம் கழித்து முயற்சிக்கவும் (Too many newsletter requests)."
  }
});

const interactionRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // Max 60 likes/views per IP per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "அதிக முறை முயற்சிக்கப்பட்டது. சிறிது நேரம் கழித்து முயற்சிக்கவும் (Rate limit exceeded)."
  }
});

const uploadImageRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Max 20 image uploads per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "அதிக படப் பதிவேற்ற முயற்சிகள் மேற்கொள்ளப்பட்டுள்ளன. சிறிது நேரம் கழித்து முயற்சிக்கவும்."
  }
});

const validateImageRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60, // Max 60 URL checks per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "அதிக முறை பட இணைப்பு சரிபார்க்கப்பட்டது. சிறிது நேரம் கழித்து முயற்சிக்கவும்."
  }
});

// Express Session configuration
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: IS_PRODUCTION,
      maxAge: ADMIN_TOKEN_TTL_MS, // 7 days
    },
  })
);

// Salted scrypt password hashing & constant-time verification
const SCRYPT_KEYLEN = 64;
const SCRYPT_PREFIX = "scrypt$";

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

async function hashAdminPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = await scryptAsync(password, salt);
  return `${SCRYPT_PREFIX}${salt}$${derivedKey.toString("hex")}`;
}

async function verifyScryptPassword(inputPassword: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, keyHex] = parts;
  if (!salt || !keyHex || keyHex.length !== SCRYPT_KEYLEN * 2 || !/^[0-9a-f]+$/i.test(keyHex)) {
    return false;
  }
  const storedKeyBuf = Buffer.from(keyHex, "hex");
  const derivedKeyBuf = await scryptAsync(inputPassword, salt);
  if (storedKeyBuf.length !== derivedKeyBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedKeyBuf, storedKeyBuf);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a).digest();
  const digestB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

async function verifyAdminPasswordAsync(inputPassword: string): Promise<boolean> {
  if (getAdminAuthConfigError()) {
    return false;
  }
  try {
    const customPassword = (await getSiteSetting("custom_admin_password", "")).trim();
    if (customPassword) {
      if (customPassword.startsWith(SCRYPT_PREFIX)) {
        return await verifyScryptPassword(inputPassword, customPassword);
      }
      // Migrate any legacy plain-text custom password to a salted scrypt hash upon successful verification
      if (timingSafeStringEqual(inputPassword, customPassword)) {
        const migratedHash = await hashAdminPassword(inputPassword);
        await setSiteSetting("custom_admin_password", migratedHash);
        return true;
      }
      return false;
    }

    if (!ENV_ADMIN_PASSWORD) {
      return false;
    }
    return timingSafeStringEqual(inputPassword, ENV_ADMIN_PASSWORD);
  } catch (err) {
    console.error("Password verification error:", err);
    return false;
  }
}

// Helper to check if the current request belongs to an authenticated admin
function isAdminRequest(req: express.Request): boolean {
  if (getAdminAuthConfigError()) {
    return false;
  }

  if ((req.session as any)?.isAdmin) {
    return true;
  }

  return false;
}

// Middleware to protect admin-only routes using server-side session cookies only
function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (isAdminRequest(req)) {
    return next();
  }

  return res.status(401).json({
    error: "அனுமதி மறுக்கப்பட்டது. தயவுசெய்து நிர்வாகியாக உள்நுழையவும் (Unauthorized. Admin login required)."
  });
}

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/robots.txt", (req, res) => {
  const baseUrl = getBaseUrl(req);
  res.type("text/plain").send(`User-agent: *\nAllow: /\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get("/sitemap.xml", async (req, res) => {
  try {
    const baseUrl = getBaseUrl(req);
    const result = await fetchArticlesFromDb({
      status: "published",
      page: 1,
      limit: 5000,
    });

    const escapeXml = (value: string) =>
      value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const staticUrls = [
      { loc: `${baseUrl}/`, changefreq: "daily", priority: "1.0" },
      ...Object.keys(CATEGORIES).map((categoryId) => ({
        loc: `${baseUrl}/category/${categoryId}`,
        changefreq: "weekly",
        priority: "0.7",
      })),
      { loc: `${baseUrl}/privacy-policy`, changefreq: "yearly", priority: "0.3" },
      { loc: `${baseUrl}/terms-of-service`, changefreq: "yearly", priority: "0.3" },
    ];

    const articleUrls = result.articles.map((article) => ({
      loc: `${baseUrl}/article/${encodeURIComponent(article.slug || article.id)}`,
      lastmod: article.published_date ? article.published_date.slice(0, 10) : undefined,
      changefreq: "weekly",
      priority: "0.8",
    }));

    const urls = [...staticUrls, ...articleUrls].map((entry: {
      loc: string;
      lastmod?: string;
      changefreq: string;
      priority: string;
    }) => {
      const lastmod = "lastmod" in entry && entry.lastmod
        ? `\n    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`
        : "";
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>${lastmod}\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    }).join("\n");

    res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
  } catch (err) {
    console.error("Sitemap generation error:", err);
    res.status(500).type("text/plain").send("Unable to generate sitemap");
  }
});

// Admin Auth Routes with Rate Limiter
app.post("/api/admin/login", loginRateLimiter, async (req, res) => {
  try {
    const configError = getAdminAuthConfigError();
    if (configError) {
      console.error("[Security Error] Rejected /api/admin/login because required admin authentication environment variables are missing.");
      return res.status(503).json({ error: configError });
    }

    const { password } = req.body;
    if (!password || typeof password !== "string") {
      return res.status(400).json({ error: "தயவுசெய்து கடவுச்சொல்லை உள்ளிடவும் (Password is required)." });
    }

    const isValid = await verifyAdminPasswordAsync(password);
    if (isValid) {
      (req.session as any).isAdmin = true;
      return res.json({ 
        success: true, 
        message: "வெற்றிகரமாக உள்நுழைந்துள்ளீர்கள் (Login successful)." 
      });
    } else {
      return res.status(401).json({ error: "தவறான நிர்வாகி கடவுச்சொல் (Invalid admin password)." });
    }
  } catch (err: any) {
    console.error("Login error:", err);
    return res.status(500).json({ error: "உள்நுழைவில் பிழை ஏற்பட்டது." });
  }
});

app.post("/api/admin/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).json({ error: "வெளியேறுவதில் பிழை ஏற்பட்டது." });
    }
    res.clearCookie("connect.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: IS_PRODUCTION,
    });
    return res.json({ success: true, message: "வெற்றிகரமாக வெளியேறியுள்ளீர்கள்." });
  });
});

app.get("/api/admin/session", (req, res) => {
  const isAdmin = isAdminRequest(req);
  res.json({ isAdmin });
});

// Admin change password
app.post("/api/admin/change-password", requireAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || typeof currentPassword !== "string") {
      return res.status(400).json({ error: "தற்போதைய கடவுச்சொல்லை உள்ளிடவும்." });
    }
    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 12) {
      return res.status(400).json({ error: "புதிய கடவுச்சொல் குறைந்தது 12 எழுத்துக்கள் இருக்க வேண்டும்." });
    }
    const isValid = await verifyAdminPasswordAsync(currentPassword);
    if (!isValid) {
      return res.status(401).json({ error: "தற்போதைய கடவுச்சொல் தவறானது." });
    }
    const hashedPassword = await hashAdminPassword(newPassword);
    await setSiteSetting("custom_admin_password", hashedPassword);
    req.session.destroy((destroyErr) => {
      if (destroyErr) return res.status(500).json({ error: "பழைய session-ஐ முடிப்பதில் பிழை ஏற்பட்டது. மீண்டும் உள்நுழையவும்." });
      res.clearCookie("connect.sid", { httpOnly: true, sameSite: "lax", secure: IS_PRODUCTION });
      return res.json({ success: true, message: "கடவுச்சொல் மாற்றப்பட்டது. பாதுகாப்புக்காக மீண்டும் உள்நுழையவும்." });
    });
  } catch (err: any) {
    console.error("Change password error:", err);
    res.status(500).json({ error: "கடவுச்சொல்லை மாற்றுவதில் பிழை ஏற்பட்டது." });
  }
});

// Admin dashboard statistics
app.get("/api/admin/stats", requireAdmin, async (req, res) => {
  try {
    const stats = await fetchAdminStats();
    res.json(stats);
  } catch (err: any) {
    console.error("Stats error:", err);
    res.status(500).json({ error: "புள்ளிவிவரங்களை பெறுவதில் பிழை ஏற்பட்டது." });
  }
});

// Admin site settings
app.get("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const settings = await getAllSiteSettings();
    res.json({ settings });
  } catch (err: any) {
    res.status(500).json({ error: "அமைப்புகளைப் பெறுவதில் பிழை ஏற்பட்டது." });
  }
});

app.put("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const settings = req.body;
    for (const [key, value] of Object.entries(settings)) {
      if (key === "custom_admin_password") {
        continue;
      }
      if (typeof value === "string" || typeof value === "number") {
        await setSiteSetting(key, String(value));
      }
    }
    const updated = await getAllSiteSettings();
    res.json({ success: true, settings: updated, message: "அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன." });
  } catch (err: any) {
    res.status(500).json({ error: "அமைப்புகளை சேமிப்பதில் பிழை ஏற்பட்டது." });
  }
});

// AI Article Generation Endpoints (implemented in server/api/generate.ts)
app.post("/api/generate-article", requireAdmin, generateArticleRateLimiter, handleGenerateArticle);
app.post("/api/generate", requireAdmin, generateArticleRateLimiter, handleGenerateArticle);
app.post("/api/generate-article-stream", requireAdmin, generateArticleRateLimiter, handleGenerateArticleStream);

// Admin Cover Image Upload & URL Validation Endpoints (implemented in server/api/images.ts)
app.post("/api/admin/upload-image", requireAdmin, uploadImageRateLimiter, uploadImageMiddleware, handleUploadImage);
app.post("/api/admin/validate-image-url", requireAdmin, validateImageRateLimiter, handleValidateImageUrl);

// REST Endpoints for Articles (Supabase / Memory Database)

// GET /api/articles (supports category, search, page, limit, featured, status)
app.get("/api/articles", async (req, res) => {
  try {
    const category = req.query.category as string | undefined;
    const search = req.query.search as string | undefined;
    const featured = req.query.featured as string | undefined;
    const requestedStatus = req.query.status as string | undefined;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limitParam = req.query.limit !== undefined ? parseInt(req.query.limit as string) : 100;
    const limit = limitParam > 0 ? limitParam : 1000;

    // Only authenticated admins may query drafts or all statuses; public callers receive published articles only
    const statusParam =
      (requestedStatus === "all" || requestedStatus === "draft") && isAdminRequest(req)
        ? requestedStatus
        : "published";

    const result = await fetchArticlesFromDb({
      category,
      search,
      featured,
      status: statusParam,
      page,
      limit,
    });

    res.json(result);
  } catch (err: any) {
    console.error("Error fetching articles:", err);
    res.status(500).json({ error: "Failed to fetch articles from database." });
  }
});

// GET /api/articles/:id or :slug
app.get("/api/articles/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const article = await fetchArticleByIdOrSlug(id);

    if (!article || (article.status === "draft" && !isAdminRequest(req))) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    res.json(article);
  } catch (err: any) {
    console.error("Error fetching article by id:", err);
    res.status(500).json({ error: "Failed to fetch article details." });
  }
});

// POST /api/articles (protected by requireAdmin)
app.post("/api/articles", requireAdmin, async (req, res) => {
  try {
    const body = req.body;

    if (!body.title || !body.category || !body.content_markdown) {
      return res.status(400).json({ error: "Title, category, and content are required." });
    }

    const rawThumbnail = typeof body.thumbnail === "string" ? body.thumbnail.trim() : "";
    if (rawThumbnail && !isOwnArticleImageUrl(rawThumbnail) && !isStockUnsplashUrl(rawThumbnail)) {
      const check = await validateImageUrl(rawThumbnail);
      if (!check.ok) {
        return res.status(400).json({ error: check.error || "பட இணைப்பு செல்லுபடியாகவில்லை." });
      }
    }

    const rawCredit =
      typeof body.thumbnail_credit === "string" && body.thumbnail_credit.trim()
        ? body.thumbnail_credit.trim().slice(0, 300)
        : null;

    const id = body.id || `art-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const slug = body.slug || id;

    const categoryNames: Record<string, string> = {
      "unsolved-mysteries": "தீர்க்கப்படாத மர்மங்கள்",
      "hidden-history": "மறைக்கப்பட்ட வரலாறு",
      "space-science": "விண்வெளி & அறிவியல்",
      "amazing-facts": "ஆச்சரியமூட்டும் உண்மைகள்",
    };

    const newArticle: Article = {
      id,
      slug,
      title: body.title,
      category: body.category as CategoryId,
      categoryName: body.categoryName || categoryNames[body.category] || body.category,
      excerpt: body.excerpt || body.content_markdown.substring(0, 160).replace(/[#*`]/g, "") + "...",
      content_markdown: body.content_markdown,
      tags: Array.isArray(body.tags) ? body.tags : ["தமிழ்", "ஆராய்ச்சி"],
      thumbnail: rawThumbnail,
      thumbnail_credit: rawCredit,
      published_date: body.published_date || new Date().toISOString().split("T")[0],
      reading_time: Number(body.reading_time) || 5,
      views: Number(body.views) || 0,
      likes: Number(body.likes) || 0,
      featured: Boolean(body.featured),
      status: body.status === "draft" ? "draft" : "published",
      author: body.author || {
        name: "மெய்மை ஆசிரியர் குழு",
        role: "ஆராய்ச்சியாளர் & கட்டுரையாளர்",
        avatar: "",
      },
    };

    const created = await insertArticle(newArticle);
    res.status(201).json({ success: true, article: created });
  } catch (err: any) {
    console.error("Error creating article:", err);
    res.status(500).json({ error: "Failed to create article in database." });
  }
});

// PUT /api/articles/:id (protected by requireAdmin)
app.put("/api/articles/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const body = { ...req.body };

    const existing = await fetchArticleByIdOrSlug(id);
    if (!existing) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    if (body.thumbnail !== undefined) {
      const nextThumbnail = typeof body.thumbnail === "string" ? body.thumbnail.trim() : "";
      body.thumbnail = nextThumbnail;

      if (
        nextThumbnail &&
        nextThumbnail !== (existing.thumbnail || "").trim() &&
        !isOwnArticleImageUrl(nextThumbnail) &&
        !isStockUnsplashUrl(nextThumbnail)
      ) {
        const check = await validateImageUrl(nextThumbnail);
        if (!check.ok) {
          return res.status(400).json({ error: check.error || "பட இணைப்பு செல்லுபடியாகவில்லை." });
        }
      }
    }

    if (body.thumbnail_credit !== undefined) {
      body.thumbnail_credit =
        typeof body.thumbnail_credit === "string" && body.thumbnail_credit.trim()
          ? body.thumbnail_credit.trim().slice(0, 300)
          : null;
    }

    const updatedArticle = await updateArticleInDb(id, body);
    if (!updatedArticle) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    res.json({ success: true, article: updatedArticle });
  } catch (err: any) {
    console.error("Error updating article:", err);
    res.status(500).json({ error: "Failed to update article in database." });
  }
});

// DELETE /api/articles/:id (protected by requireAdmin)
app.delete("/api/articles/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await fetchArticleByIdOrSlug(id);
    const success = await deleteArticleFromDb(id);
    if (!success) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    // Best-effort cleanup of uploaded cover image in Supabase Storage (ignores failures)
    if (existing?.thumbnail) {
      await deleteArticleImageFromBucket(existing.thumbnail);
    }

    res.json({ success: true, id, message: "கட்டுரை வெற்றிகரமாக நீக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error deleting article:", err);
    res.status(500).json({ error: "Failed to delete article from database." });
  }
});

// POST /api/articles/:id/like (increments like count)
app.post("/api/articles/:id/like", interactionRateLimiter, async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body || {};
    const modifier = action === "decrement" ? -1 : 1;

    const newLikes = await updateArticleLikesInDb(id, modifier);
    if (newLikes === null) {
      return res.status(404).json({ error: "Article not found." });
    }

    res.json({ success: true, likes: newLikes });
  } catch (err: any) {
    console.error("Error updating article like:", err);
    res.status(500).json({ error: "Failed to update like count." });
  }
});

// POST /api/articles/:id/view (increments view count)
app.post("/api/articles/:id/view", interactionRateLimiter, async (req, res) => {
  try {
    const { id } = req.params;
    const newViews = await incrementArticleViewsInDb(id);
    if (newViews === null) {
      return res.status(404).json({ error: "Article not found." });
    }

    res.json({ success: true, views: newViews });
  } catch (err: any) {
    console.error("Error updating article view:", err);
    res.status(500).json({ error: "Failed to increment view count." });
  }
});

// POST /api/articles/reset (protected by requireAdmin)
app.post("/api/articles/reset", requireAdmin, async (req, res) => {
  try {
    await resetDatabaseInDb();
    const result = await fetchArticlesFromDb({ limit: 1000 });
    res.json({ success: true, message: "Database reset to initial articles", articles: result.articles });
  } catch (err: any) {
    console.error("Error resetting articles:", err);
    res.status(500).json({ error: "Failed to reset articles in database." });
  }
});

// GET /api/categories
app.get("/api/categories", async (req, res) => {
  try {
    const categories = await fetchCategoriesFromDb();
    res.json({ categories });
  } catch (err: any) {
    console.error("Error fetching categories:", err);
    res.status(500).json({ error: "Failed to fetch categories." });
  }
});

// POST /api/categories (protected by requireAdmin)
app.post("/api/categories", requireAdmin, async (req, res) => {
  try {
    const { id, name, englishName, description, badgeClass, themeColor, accentColor, iconName } = req.body;
    if (!id || !name) {
      return res.status(400).json({ error: "பிரிவு அடையாளக் குறியீடு (ID) மற்றும் பெயர் கட்டாயம் தேவை." });
    }
    const cleanId = String(id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    await upsertCategoryInDb({
      id: cleanId,
      name,
      englishName: englishName || name,
      description: description || "",
      badgeClass: badgeClass || "bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
      themeColor: themeColor || "amber",
      accentColor: accentColor || "#b45309",
      iconName: iconName || "BookOpen",
    });
    res.status(201).json({ success: true, message: "பிரிவு வெற்றிகரமாக உருவாக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error creating category:", err);
    res.status(500).json({ error: "பிரிவை உருவாக்குவதில் பிழை ஏற்பட்டது." });
  }
});

// PUT /api/categories/:id (protected by requireAdmin)
app.put("/api/categories/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, englishName, description, badgeClass, themeColor, accentColor, iconName } = req.body;
    await updateCategoryInDb(id, {
      name,
      englishName: englishName || name,
      description: description || "",
      badgeClass: badgeClass || "",
      themeColor: themeColor || "",
      accentColor: accentColor || "",
      iconName: iconName || "",
    });
    res.json({ success: true, message: "பிரிவு வெற்றிகரமாக புதுப்பிக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error updating category:", err);
    res.status(500).json({ error: "பிரிவை புதுப்பிப்பதில் பிழை ஏற்பட்டது." });
  }
});

// DELETE /api/categories/:id (protected by requireAdmin)
app.delete("/api/categories/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const count = await countArticlesInCategory(id);
    if (count > 0) {
      return res.status(400).json({ error: `இந்த பிரிவில் ${count} கட்டுரைகள் உள்ளன. அவற்றை நீக்குவதற்கு முன் வேறு பிரிவிற்கு மாற்றவும்.` });
    }
    await deleteCategoryFromDb(id);
    res.json({ success: true, message: "பிரிவு வெற்றிகரமாக நீக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error deleting category:", err);
    res.status(500).json({ error: "பிரிவை நீக்குவதில் பிழை ஏற்பட்டது." });
  }
});

// Scheduled Topics Endpoints (protected by requireAdmin)
app.get("/api/scheduled", requireAdmin, async (req, res) => {
  try {
    const topics = await fetchScheduledTopicsFromDb();
    res.json({ topics });
  } catch (err: any) {
    console.error("Error fetching scheduled topics:", err);
    res.status(500).json({ error: "Failed to fetch scheduled topics." });
  }
});

app.post("/api/scheduled", requireAdmin, async (req, res) => {
  try {
    const { id, topic, category, status, scheduledTime, error, articleId } = req.body;
    const schedId = id || `sched-${Date.now()}`;
    const createdAt = new Date().toISOString();

    await upsertScheduledTopicInDb({
      id: schedId,
      topic,
      category,
      status: status || "queued",
      scheduledTime: scheduledTime || "விரைவில்",
      createdAt,
      error: error || null,
      articleId: articleId || null,
    });

    res.json({ success: true, id: schedId });
  } catch (err: any) {
    console.error("Error saving scheduled topic:", err);
    res.status(500).json({ error: "Failed to save scheduled topic." });
  }
});

app.delete("/api/scheduled/:id", requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await deleteScheduledTopicFromDb(id);
    res.json({ success: true, id });
  } catch (err: any) {
    console.error("Error deleting scheduled topic:", err);
    res.status(500).json({ error: "Failed to delete scheduled topic." });
  }
});

// Newsletter Endpoints
// GET /api/newsletter/count (public endpoint returning only subscriber count without PII)
app.get("/api/newsletter/count", async (req, res) => {
  try {
    const total = await countNewsletterSubscribersFromDb();
    res.json({ total });
  } catch (err: any) {
    console.error("Error fetching newsletter subscriber count:", err);
    res.status(500).json({ error: "Failed to fetch subscriber count." });
  }
});

// GET /api/newsletter (protected by requireAdmin to prevent PII leaks)
app.get("/api/newsletter", requireAdmin, async (req, res) => {
  try {
    const subscribers = await fetchNewsletterSubscribersFromDb();
    res.json({ subscribers, total: subscribers.length });
  } catch (err: any) {
    console.error("Error fetching subscribers:", err);
    res.status(500).json({ error: "Failed to fetch newsletter subscribers." });
  }
});

app.post("/api/newsletter", newsletterRateLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ error: "சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const result = await addNewsletterSubscriberInDb(cleanEmail);
    if (result.alreadySubscribed) {
      return res.json({ success: true, alreadySubscribed: true, message: "முன்பே பதிவு செய்யப்பட்டுள்ளது." });
    }
    res.status(201).json({ success: true, alreadySubscribed: false, message: "சந்தா வெற்றிகரமாகப் பதிவு செய்யப்பட்டது." });
  } catch (err: any) {
    console.error("Error adding newsletter subscriber:", err);
    res.status(500).json({ error: "Failed to register newsletter subscription." });
  }
});

// DELETE /api/newsletter/:email (protected by requireAdmin)
app.delete("/api/newsletter/:email", requireAdmin, async (req, res) => {
  try {
    const { email } = req.params;
    await deleteNewsletterSubscriberFromDb(decodeURIComponent(email));
    res.json({ success: true, message: "சந்தாதாரர் வெற்றிகரமாக நீக்கப்பட்டார்." });
  } catch (err: any) {
    console.error("Error deleting newsletter subscriber:", err);
    res.status(500).json({ error: "Failed to delete newsletter subscriber." });
  }
});

// Topic suggestions helper endpoint
app.get("/api/topic-ideas", (req, res) => {
  const category = (req.query.category as string) || "unsolved-mysteries";
  
  const ideas: Record<string, string[]> = {
    "unsolved-mysteries": [
      "பெர்முடா முக்கோணத்தில் மறைந்த விமானங்கள் & அறிவியல் காரணங்கள்",
      "சிந்து சமவெளி எழுத்துக்கள் இன்னும் படிக்க முடியாத மர்மம்",
      "மகாபலிபுரத்தின் ஏழாவது கோயில்: சுனாமிக்குப் பிறகு வெளிவந்த கடலடி மர்மம்",
      "வோய்னிச் கையெழுத்துப் பிரதி: 600 ஆண்டுகளாக அவிழ்க்க முடியாத ரகசிய நூல்",
      "ஈஸ்டர் தீவின் மோவாய் சிலைகளை அமைத்த பண்டைய மக்களின் ரகசியம்",
      "எகிப்து பிரமிடுகளின் அடியில் ஒளிந்திருக்கும் ரகசிய அறைகள்"
    ],
    "hidden-history": [
      "கொற்கை & அழகன்குளம்: சங்க காலத்து சர்வதேச துறைமுகங்கள்",
      "கங்கை கொண்ட சோழபுரத்தின் பிரம்மாண்ட ஏரியும் பாசனத் தொழில்நுட்பமும்",
      "சேர மன்னர்களின் வில் வித்தையும் உரோமானிய தங்கக் காசுகளும்",
      "வேலு நாச்சியார்: கிழக்கிந்திய கம்பெனியை வீழ்த்திய முதல் பெண் விடுதலைப் போராளி",
      "கொடுமணல் அகழ்வாராய்ச்சி: பண்டைய தமிழர்களின் இரும்பு உருக்கும் தொழில்நுட்பம்",
      "நாகைப்பட்டினம் பௌத்த விகாரையும் சோழர் காலத்து சீனா உறவுகளும்"
    ],
    "space-science": [
      "வியாழனின் நிலவான யூரோப்பாவில் உறைபனிக்குக் கீழே பெருங்கடல்",
      "ஜேம்ஸ் வெப் தொலைநோக்கியில் பதிவான பெருவெடிப்புக்கு முந்தைய ஆதி விண்மீன்கள்",
      "டார்க் மேட்டர் (Dark Matter): பிரபஞ்சத்தின் 85% கண்ணுக்குத் தெரியாத நிறை",
      "சூரியனில் ஏற்படும் சூரியப் புயல்கள் பூமியின் இணையத்தை முடக்குமா?",
      "குவாண்டம் என்டாங்கிள்மென்ட்: ஐன்ஸ்டீனை வியப்பில் ஆழ்த்திய தொலைதூர மாய தொடர்பு",
      "செவ்வாய் கிரகத்தில் மனிதக் குடியேற்றம்: ஆக்சிஜன் தயாரிக்கும் மாக்ஸி (MOXIE) சாதனம்"
    ],
    "amazing-facts": [
      "மனித மூளை இரவில் கனவு காணும்போது செலவழிக்கும் அபார ஆற்றல்",
      "ஆக்டோபஸுக்கு மூன்று இதயங்களும் நீல நிற இரத்தமும் இருப்பது ஏன்?",
      "பூமியின் 70% ஆக்சிஜனை உற்பத்தி செய்யும் கடல் நுண்ணுயிரிகள் (Phytoplankton)",
      "மரங்கள் பூஞ்சைகள் வழியாக தங்களுக்குள் பேசிக்கொள்ளும் 'Wood Wide Web'",
      "தேனீக்கள் நடனத்தின் மூலம் பூக்கள் இருக்கும் திசையை சக தேனீக்களுக்கு சொல்வது எப்படி?",
      "அண்டார்டிகாவில் உள்ள 'இரத்த நீர்வீழ்ச்சி' (Blood Falls) மற்றும் அதன் அறிவியல் உண்மை"
    ]
  };

  res.json({ topics: ideas[category] || ideas["unsolved-mysteries"] });
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ 
    status: "ok", 
    timestamp: new Date().toISOString(),
    supabaseConfigured: isSupabaseConfigured()
  });
});

// Page Render Handler with Dynamic Meta & Crawler Fallback
async function handlePageRender(
  req: express.Request,
  res: express.Response,
  templatePath: string,
  viteTransform?: (url: string, html: string) => Promise<string>
) {
  try {
    if (!fs.existsSync(templatePath)) {
      return res.status(404).send("Page template not found");
    }

    const rawTemplate = fs.readFileSync(templatePath, "utf-8");
    const urlPath = req.path;

    let metaTagsHtml = "";
    let crawlerFallbackHtml = "";

    // Match /article/:slug, /articles/:slug, or /article/:id (supports Unicode and percent-encoded slugs)
    const articleMatch = urlPath.match(/^\/(?:article|articles)\/([a-zA-Z0-9_\-%\.\u0B80-\u0BFF]+)/i);
    // Match /category/:id
    const categoryMatch = urlPath.match(/^\/category\/([a-zA-Z0-9_\-]+)/i);

    if (urlPath === "/privacy-policy" || urlPath === "/terms-of-service") {
      const isPrivacy = urlPath === "/privacy-policy";
      const title = isPrivacy ? "தனியுரிமைக் கொள்கை | மெய்மை" : "சேவை விதிமுறைகள் | மெய்மை";
      const description = isPrivacy
        ? "மெய்மை தனியுரிமை, தகவல் சேகரிப்பு மற்றும் தரவு பாதுகாப்பு கொள்கை."
        : "மெய்மை தளத்தைப் பயன்படுத்துவதற்கான விதிகள் மற்றும் பொறுப்புகள்.";
      const baseUrl = getBaseUrl(req);
      const pageUrl = `${baseUrl}${urlPath}`;
      metaTagsHtml = `
        <title>${title}</title>
        <meta name="description" content="${description}">
        <link rel="canonical" href="${pageUrl}">
        <meta property="og:type" content="website">
        <meta property="og:site_name" content="மெய்மை (Meimai)">
        <meta property="og:title" content="${title}">
        <meta property="og:description" content="${description}">
        <meta property="og:url" content="${pageUrl}">
        <meta property="og:image" content="${baseUrl}/og-image.png">
        <meta name="twitter:card" content="summary_large_image">
        <meta name="twitter:title" content="${title}">
        <meta name="twitter:description" content="${description}">
        <meta name="twitter:image" content="${baseUrl}/og-image.png">
      `.trim();
      crawlerFallbackHtml = isPrivacy
        ? "<article><h1>தனியுரிமைக் கொள்கை</h1><p>மெய்மை மின்னஞ்சல் சந்தா மற்றும் தளப் பயன்பாட்டு தகவல்களைச் சேகரித்து தளத்தைப் பாதுகாத்தலுக்கும் அனுபவத்தை மேம்படுத்துவதற்கும் பயன்படுத்துகிறது.</p></article>"
        : "<article><h1>சேவை விதிமுறைகள்</h1><p>மெய்மை தளத்தைப் பயன்படுத்துபவர்கள் சட்டப்பூர்வமாகவும் பொறுப்புடன் தகவல்களைப் பயன்படுத்த வேண்டும்.</p></article>";
    } else if (articleMatch) {
      let slugOrId = articleMatch[1];
      try {
        slugOrId = decodeURIComponent(slugOrId);
      } catch {
        // Fallback to raw slug if decodeURIComponent throws URIError
      }
      const article = await fetchArticleByIdOrSlug(slugOrId);

      if (article) {
        const seoData = generateArticleMeta(article, req);
        metaTagsHtml = seoData.metaTagsHtml;
        crawlerFallbackHtml = seoData.crawlerFallbackHtml;
      } else {
        const defaultSeo = generateDefaultMeta(req);
        metaTagsHtml = defaultSeo.metaTagsHtml;
      }
    } else if (categoryMatch) {
      const catId = categoryMatch[1] as CategoryId;
      const cat = CATEGORIES[catId];
      if (cat) {
        const seoData = generateCategoryMeta(cat, req);
        metaTagsHtml = seoData.metaTagsHtml;
      } else {
        const defaultSeo = generateDefaultMeta(req);
        metaTagsHtml = defaultSeo.metaTagsHtml;
      }
    } else {
      const defaultSeo = generateDefaultMeta(req);
      metaTagsHtml = defaultSeo.metaTagsHtml;
    }

    let finalHtml = injectTagsIntoHtml(rawTemplate, metaTagsHtml, crawlerFallbackHtml);

    if (viteTransform) {
      finalHtml = await viteTransform(req.originalUrl || req.url, finalHtml);
    }

    res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(finalHtml);
  } catch (err) {
    console.error("Error in SSR page render:", err);
    res.status(500).send("Error rendering page");
  }
}

// Vite middleware & Production static serving
async function startServer() {
  // Initialize and check database schema / seed data
  try {
    await initSupabaseSchema();
  } catch (dbInitErr) {
    console.warn("Database initialization warning:", dbInitErr);
  }

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "custom",
    });
    app.use(vite.middlewares);

    // Dynamic HTML rendering with Vite transform
    app.get("*", async (req, res, next) => {
      // Don't intercept API routes or files with extensions
      if (req.path.startsWith("/api/") || req.path.includes(".")) {
        return next();
      }
      const templatePath = path.join(process.cwd(), "index.html");
      await handlePageRender(req, res, templatePath, (url, html) =>
        vite.transformIndexHtml(url, html)
      );
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { index: false }));

    app.get("*", async (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        return next();
      }
      const templatePath = path.join(distPath, "index.html");
      await handlePageRender(req, res, templatePath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Tamil Blog Server running on http://0.0.0.0:${PORT}`);
  });
}

// Global Process Resilience Handlers
process.on("unhandledRejection", (reason) => {
  console.error("[Process Warning] Unhandled Promise Rejection:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[Process Fatal] Uncaught Exception:", error);
});

startServer();
