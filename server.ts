import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import session from "express-session";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { getDb, dbAll, dbGet, dbRun, mapRowToArticle, insertArticle, resetDatabase, getSiteSetting, setSiteSetting, getAllSiteSettings } from "./server/db";
import { generateArticleMeta, generateCategoryMeta, generateDefaultMeta, injectTagsIntoHtml } from "./server/seo";
import { CATEGORIES } from "./src/data/categories";
import { Article, CategoryId, ScheduledTopic, NewsletterSubscriber } from "./src/types";

dotenv.config();

/**
 * Validates that all required secrets and configuration keys are present at server startup.
 * Throws a fatal error if any essential key is missing.
 */
function enforceStartupConfiguration() {
  const missing: string[] = [];
  if (!process.env.SESSION_SECRET || !process.env.SESSION_SECRET.trim()) {
    missing.push("SESSION_SECRET");
  }
  if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_PASSWORD.trim()) {
    missing.push("ADMIN_PASSWORD");
  }
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
    missing.push("GEMINI_API_KEY");
  }

  if (missing.length > 0) {
    const errorMsg = `[FATAL STARTUP ERROR] Missing required environment variable(s): ${missing.join(", ")}. Please configure them in your environment secrets or .env file.`;
    console.error(errorMsg);
    throw new Error(errorMsg);
  }
}

// Enforce configuration immediately
enforceStartupConfiguration();

const app = express();
const PORT = 3000;

app.set("trust proxy", 1);

// HTTP Security Headers using Helmet (configured to allow external image CDN and Vite SPA assets)
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use(express.json({ limit: "10mb" }));

const SESSION_SECRET = process.env.SESSION_SECRET!;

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

// Express Session configuration
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    },
  })
);

// Constant-time password comparison to prevent timing attacks
async function verifyAdminPasswordAsync(inputPassword: string): Promise<boolean> {
  try {
    const db = await getDb();
    const customPassword = getSiteSetting(db, "custom_admin_password", "");
    const configuredPassword = customPassword || process.env.ADMIN_PASSWORD!;
    const inputBuffer = Buffer.from(inputPassword);
    const targetBuffer = Buffer.from(configuredPassword);

    if (inputBuffer.length !== targetBuffer.length) {
      crypto.timingSafeEqual(targetBuffer, targetBuffer);
      return false;
    }

    return crypto.timingSafeEqual(inputBuffer, targetBuffer);
  } catch (err) {
    console.error("Password verification error:", err);
    return false;
  }
}

function verifyAdminPassword(inputPassword: string): boolean {
  const configuredPassword = process.env.ADMIN_PASSWORD!;
  const inputBuffer = Buffer.from(inputPassword);
  const targetBuffer = Buffer.from(configuredPassword);

  if (inputBuffer.length !== targetBuffer.length) {
    crypto.timingSafeEqual(targetBuffer, targetBuffer);
    return false;
  }

  return crypto.timingSafeEqual(inputBuffer, targetBuffer);
}

// Generate signed admin authentication token (resilient against iframe cookie blocking)
function createAdminToken(): string {
  const payload = {
    isAdmin: true,
    issuedAt: Date.now(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(payloadB64).digest("base64url");
  return `${payloadB64}.${signature}`;
}

// Verify signed admin authentication token
function verifyAdminToken(token: string): boolean {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, signature] = parts;
  const expectedSignature = crypto.createHmac("sha256", SESSION_SECRET).update(payloadB64).digest("base64url");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSignature);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf-8"));
    return payload?.isAdmin === true;
  } catch {
    return false;
  }
}

// Middleware to protect admin-only routes (supports both session cookies and Bearer/Header tokens)
function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if ((req.session as any)?.isAdmin) {
    return next();
  }

  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;
  const customHeaderToken = (req.headers["x-admin-token"] as string) || bearerToken;

  if (customHeaderToken && verifyAdminToken(customHeaderToken)) {
    return next();
  }

  return res.status(401).json({
    error: "அனுமதி மறுக்கப்பட்டது. தயவுசெய்து நிர்வாகியாக உள்நுழையவும் (Unauthorized. Admin login required)."
  });
}

// Admin Auth Routes with Rate Limiter
app.post("/api/admin/login", loginRateLimiter, async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || typeof password !== "string") {
      return res.status(400).json({ error: "தயவுசெய்து கடவுச்சொல்லை உள்ளிடவும் (Password is required)." });
    }

    const isValid = await verifyAdminPasswordAsync(password);
    if (isValid) {
      (req.session as any).isAdmin = true;
      const token = createAdminToken();
      return res.json({ 
        success: true, 
        token, 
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
    res.clearCookie("connect.sid");
    return res.json({ success: true, message: "வெற்றிகரமாக வெளியேறியுள்ளீர்கள்." });
  });
});

app.get("/api/admin/session", (req, res) => {
  const sessionIsAdmin = !!(req.session as any)?.isAdmin;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : null;
  const customHeaderToken = (req.headers["x-admin-token"] as string) || bearerToken;
  const tokenIsAdmin = !!(customHeaderToken && verifyAdminToken(customHeaderToken));

  const isAdmin = sessionIsAdmin || tokenIsAdmin;
  res.json({ isAdmin });
});

// Admin change password
app.post("/api/admin/change-password", requireAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 4) {
      return res.status(400).json({ error: "புதிய கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்." });
    }
    const isValid = await verifyAdminPasswordAsync(currentPassword);
    if (!isValid) {
      return res.status(401).json({ error: "தற்போதைய கடவுச்சொல் தவறானது." });
    }
    const db = await getDb();
    setSiteSetting(db, "custom_admin_password", newPassword);
    res.json({ success: true, message: "நிர்வாகி கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது." });
  } catch (err: any) {
    console.error("Change password error:", err);
    res.status(500).json({ error: "கடவுச்சொல்லை மாற்றுவதில் பிழை ஏற்பட்டது." });
  }
});

// Admin dashboard statistics
app.get("/api/admin/stats", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const totalArticlesRow = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM articles");
    const publishedArticlesRow = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM articles WHERE status != 'draft'");
    const draftArticlesRow = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM articles WHERE status = 'draft'");
    const totalViewsRow = dbGet<{ total: number }>(db, "SELECT COALESCE(SUM(views), 0) as total FROM articles");
    const totalLikesRow = dbGet<{ total: number }>(db, "SELECT COALESCE(SUM(likes), 0) as total FROM articles");
    const totalSubscribersRow = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM newsletter_subscribers");
    const totalScheduledRow = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM scheduled_topics WHERE status = 'queued'");

    // Category breakdown
    const catCountsRows = dbAll<{ category: string; count: number }>(
      db,
      "SELECT category, COUNT(*) as count FROM articles GROUP BY category"
    );
    const categoryCounts: Record<string, number> = {};
    for (const r of catCountsRows) {
      categoryCounts[r.category] = r.count;
    }

    const recentArticlesRows = dbAll(db, "SELECT * FROM articles ORDER BY published_date DESC, created_at DESC LIMIT 5");
    const recentSubscribersRows = dbAll(db, "SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC LIMIT 5");

    res.json({
      totalArticles: totalArticlesRow?.count || 0,
      publishedArticles: publishedArticlesRow?.count || 0,
      draftArticles: draftArticlesRow?.count || 0,
      totalViews: totalViewsRow?.total || 0,
      totalLikes: totalLikesRow?.total || 0,
      totalSubscribers: totalSubscribersRow?.count || 0,
      totalScheduled: totalScheduledRow?.count || 0,
      categoryCounts,
      recentArticles: recentArticlesRows.map(mapRowToArticle),
      recentSubscribers: recentSubscribersRows.map((r: any) => ({ email: r.email, subscribedAt: r.subscribed_at })),
    });
  } catch (err: any) {
    console.error("Stats error:", err);
    res.status(500).json({ error: "புள்ளிவிவரங்களை பெறுவதில் பிழை ஏற்பட்டது." });
  }
});

// Admin site settings
app.get("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const settings = getAllSiteSettings(db);
    res.json({ settings });
  } catch (err: any) {
    res.status(500).json({ error: "அமைப்புகளைப் பெறுவதில் பிழை ஏற்பட்டது." });
  }
});

app.put("/api/admin/settings", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const settings = req.body;
    for (const [key, value] of Object.entries(settings)) {
      if (typeof value === "string" || typeof value === "number") {
        setSiteSetting(db, key, String(value));
      }
    }
    const updated = getAllSiteSettings(db);
    res.json({ success: true, settings: updated, message: "அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன." });
  } catch (err: any) {
    res.status(500).json({ error: "அமைப்புகளை சேமிப்பதில் பிழை ஏற்பட்டது." });
  }
});

// Lazy Gemini client getter
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please add it to your environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Map categories to curated thematic high-resolution images
const CATEGORY_IMAGE_SETS: Record<string, string[]> = {
  "unsolved-mysteries": [
    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80"
  ],
  "hidden-history": [
    "https://images.unsplash.com/photo-1599839575945-a9e5af0c3fa5?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1590059390047-9488316130b9?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"
  ],
  "space-science": [
    "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1614728894747-a83421e2b9c9?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1200&q=80"
  ],
  "amazing-facts": [
    "https://images.unsplash.com/photo-1530497610245-94d3c16cda28?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80"
  ]
};

function pickRandomImage(category: string): string {
  const list = CATEGORY_IMAGE_SETS[category] || CATEGORY_IMAGE_SETS["hidden-history"];
  const randomIndex = Math.floor(Math.random() * list.length);
  return list[randomIndex];
}

// System instruction exactly as requested
const TAMIL_SYSTEM_INSTRUCTION = `நீ ஒரு தமிழ் வரலாறு மற்றும் அறிவியல் தளத்திற்கான தொழில்முறை content writer. உண்மையான வரலாற்று தரவு, தேதிகள், நபர்கள் மட்டுமே பயன்படுத்து. உறுதியாக தெரியாத தகவல்களை 'சில ஆய்வாளர்களின் கருத்துப்படி' என குறிப்பிடு. கட்டுரையை தெளிவான H2 தலைப்புகளுடன் பிரி. தொழில்முறையான, எளிதில் புரியும் தமிழ் நடையில் எழுது. குறைவாக அறியப்பட்ட உண்மைகளுக்கு முன்னுரிமை கொடு. இறுதியில் 'முடிவுரை' பகுதி கட்டாயம் இருக்க வேண்டும். 800-1200 வார்த்தைகள். Markdown format, H2 (##) headings மட்டும்.`;

/**
 * Robust JSON Parser for Gemini AI responses with markdown code-fence cleanup
 */
function parseGeminiJsonResponse(rawText: string | undefined): any {
  if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
    throw new Error("AI சேவையகத்திலிருந்து வெற்று உள்ளடக்கம் பெறப்பட்டது (Empty response from AI).");
  }

  let cleaned = rawText.trim();

  // Strip markdown code fences (```json ... ``` or ``` ...)
  cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, "").replace(/\n?```\s*$/i, "").trim();

  // Locate the outermost JSON object if surrounded by extra text
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(cleaned);
  } catch (err: any) {
    console.error("Standard JSON parse failed. Attempting cleanup on raw string preview:", cleaned.substring(0, 200));
    try {
      // Sanitize unescaped control characters
      const sanitized = cleaned.replace(/[\u0000-\u001F]+/g, (match) => 
        match === "\n" || match === "\r" || match === "\t" ? match : ""
      );
      return JSON.parse(sanitized);
    } catch (secondErr: any) {
      throw new Error(`AI வழங்கிய JSON உள்ளடக்கத்தை பகுப்பாய்வு செய்ய இயலவில்லை (Malformed JSON): ${err.message}`);
    }
  }
}

/**
 * Generic exponential backoff retry executor for transient API & rate-limit errors
 */
async function executeWithRetry<T>(
  operation: () => Promise<T>,
  options: {
    maxRetries?: number;
    initialDelayMs?: number;
    backoffFactor?: number;
    maxDelayMs?: number;
  } = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelayMs = 1200,
    backoffFactor = 2,
    maxDelayMs = 8000,
  } = options;

  let attempt = 0;
  let currentDelay = initialDelayMs;

  while (true) {
    try {
      return await operation();
    } catch (error: any) {
      attempt++;
      const errorMessage = String(error?.message || "");
      const statusCode = error?.status || error?.statusCode;
      
      const isRateLimit = statusCode === 429 || 
        errorMessage.includes("429") || 
        errorMessage.includes("quota") || 
        errorMessage.includes("RESOURCE_EXHAUSTED") ||
        errorMessage.includes("Too Many Requests");

      const isTransient = isRateLimit || 
        statusCode === 503 || 
        statusCode === 500 || 
        error?.code === "ECONNRESET" || 
        error?.code === "ETIMEDOUT";

      if (attempt > maxRetries || !isTransient) {
        throw error;
      }

      console.warn(
        `[Gemini AI Retry] Attempt ${attempt}/${maxRetries} encountered transient error (${errorMessage}). Retrying in ${currentDelay}ms...`
      );

      await new Promise((resolve) => setTimeout(resolve, currentDelay));
      currentDelay = Math.min(currentDelay * backoffFactor, maxDelayMs);
    }
  }
}

// API route to generate an article (protected by requireAdmin and generateArticleRateLimiter)
app.post("/api/generate-article", requireAdmin, generateArticleRateLimiter, async (req, res) => {
  try {
    const { topic, category, customInstructions } = req.body;

    if (!topic || typeof topic !== "string" || !topic.trim()) {
      return res.status(400).json({ error: "தலைப்பு (Topic) அவசியமானது." });
    }
    if (!category || typeof category !== "string" || !category.trim()) {
      return res.status(400).json({ error: "பிரிவு (Category) அவசியமானது." });
    }

    const categoryNames: Record<string, string> = {
      "unsolved-mysteries": "தீர்க்கப்படாத மர்மங்கள்",
      "hidden-history": "மறைக்கப்பட்ட வரலாறு",
      "space-science": "விண்வெளி & அறிவியல்",
      "amazing-facts": "ஆச்சரியமூட்டும் உண்மைகள்"
    };

    const catName = categoryNames[category] || "பொது அறிவியல் மற்றும் வரலாறு";

    const prompt = `தலைப்பு: "${topic.trim()}"
பிரிவு: ${catName}
${customInstructions ? `கூடுதல் வழிகாட்டுதல்: ${customInstructions}` : ""}

கீழ்கண்ட அமைப்பில் ஒரு முழுமையான, ஆழமான, சுவாரஸ்யமான தமிழ் கட்டுரையை JSON வடிவில் உருவாக்கு:
1. title: கவர்ச்சிகரமான, தொழில்முறை தமிழ் தலைப்பு
2. excerpt: வாசகரை ஈர்க்கும் 2-3 வரிகள் கொண்ட தமிழ் அறிமுகச் சுருக்கம்
3. content_markdown: 
   - கவர்ச்சிகரமான தொடக்க பத்தி (2-3 வரிகள்)
   - தலைப்பை பல கோணங்களில் ஆராயும் 4 முதல் 6 தெளிவான H2 (##) பிரிவுகள்
   - வரலாற்று அல்லது அறிவியல் தாக்கத்தை விளக்கும் "## முடிவுரை" பகுதி (கட்டாயம்)
   - 800 முதல் 1200 வார்த்தைகள்
4. tags: இந்த கட்டுரைக்கான 5 மிகச்சரியான தமிழ் SEO குறிச்சொற்கள் (Tags)
5. reading_time: படிக்கும் நேரம் (நிமிடங்களில், உதாரணம்: 5)
6. suggestedImageKeyword: Unsplash தேடலுக்கு உதவும் ஆங்கில சொல் (உதாரணம்: ancient temple, deep space, ocean abyss, pyramid)`;

    const ai = getGeminiClient();

    // Execute generation with exponential backoff retry and official stable gemini-3.6-flash model
    const response = await executeWithRetry(async () => {
      return await ai.models.generateContent({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
          systemInstruction: TAMIL_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "Engaging Tamil title" },
              excerpt: { type: Type.STRING, description: "2-3 line Tamil excerpt" },
              content_markdown: { type: Type.STRING, description: "Full article markdown with H2 sections and முடிவுரை" },
              tags: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING },
                description: "5 Tamil SEO tags"
              },
              reading_time: { type: Type.INTEGER, description: "Reading time in minutes" },
              suggestedImageKeyword: { type: Type.STRING, description: "English keyword for thumbnail" }
            },
            required: ["title", "excerpt", "content_markdown", "tags", "reading_time"]
          }
        }
      });
    });

    const responseText = response.text;
    const data = parseGeminiJsonResponse(responseText);

    // Validate required fields
    if (!data.title || !data.content_markdown) {
      throw new Error("AI வழங்கிய பதிலில் கட்டுரைக்கான தலைப்பு அல்லது உள்ளடக்கம் விடுபட்டுள்ளது.");
    }

    // Assign a thematic thumbnail
    const thumbnail = pickRandomImage(category);

    return res.json({
      title: data.title,
      excerpt: data.excerpt || `${data.title} குறித்த விரிவான ஆய்வுக்கட்டுரை.`,
      content_markdown: data.content_markdown,
      tags: Array.isArray(data.tags) && data.tags.length > 0 
        ? data.tags 
        : ["வரலாறு", "அறிவியல்", "மர்மம்", "தமிழ்", "உண்மைகள்"],
      reading_time: Number(data.reading_time) || 5,
      suggestedThumbnail: thumbnail,
      suggestedImageKeyword: data.suggestedImageKeyword || "history"
    });
  } catch (error: any) {
    console.error("Article generation error:", error);
    
    let userFriendlyError = "கட்டுரை உருவாக்கத்தில் பிழை ஏற்பட்டது. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.";
    const errMsg = String(error?.message || "");
    const status = error?.status || error?.statusCode;

    if (status === 429 || errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("RESOURCE_EXHAUSTED")) {
      userFriendlyError = "Gemini AI API பயன்பாட்டு வரம்பு தற்காலிகமாக நிறைவடைந்துள்ளது (Rate limit/Quota exceeded). தயவுசெய்து 1-2 நிமிடங்கள் கழித்து மீண்டும் முயற்சிக்கவும்.";
    } else if (status === 401 || status === 403 || errMsg.includes("API_KEY_INVALID") || errMsg.includes("API key not valid")) {
      userFriendlyError = "Gemini API Key தவறானது அல்லது செல்லுபடியாகவில்லை. Settings > Secrets பக்கத்தில் சரியான GEMINI_API_KEY உள்ளதா என சரிபார்க்கவும்.";
    } else if (errMsg.includes("JSON") || errMsg.includes("பகுப்பாய்வு")) {
      userFriendlyError = `AI வழங்கிய உள்ளடக்கத்தை செயலாக்குவதில் பிழை ஏற்பட்டது: ${errMsg}`;
    } else if (errMsg) {
      userFriendlyError = errMsg;
    }

    return res.status(500).json({ 
      error: userFriendlyError 
    });
  }
});

// Streaming API route to generate an article with Server-Sent Events (SSE) (protected by requireAdmin)
app.post("/api/generate-article-stream", requireAdmin, generateArticleRateLimiter, async (req, res) => {
  // Set SSE Headers
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const sendEvent = (payload: object) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const { topic, category, customInstructions } = req.body;

    if (!topic || typeof topic !== "string" || !topic.trim()) {
      sendEvent({ type: "error", error: "தலைப்பு (Topic) அவசியமானது." });
      return res.end();
    }
    if (!category || typeof category !== "string" || !category.trim()) {
      sendEvent({ type: "error", error: "பிரிவு (Category) அவசியமானது." });
      return res.end();
    }

    const categoryNames: Record<string, string> = {
      "unsolved-mysteries": "தீர்க்கப்படாத மர்மங்கள்",
      "hidden-history": "மறைக்கப்பட்ட வரலாறு",
      "space-science": "விண்வெளி & அறிவியல்",
      "amazing-facts": "ஆச்சரியமூட்டும் உண்மைகள்"
    };

    const catName = categoryNames[category] || "பொது அறிவியல் மற்றும் வரலாறு";

    const prompt = `தலைப்பு: "${topic.trim()}"
பிரிவு: ${catName}
${customInstructions ? `கூடுதல் வழிகாட்டுதல்: ${customInstructions}` : ""}

கீழ்கண்ட அமைப்பில் ஒரு முழுமையான, ஆழமான, சுவாரஸ்யமான தமிழ் கட்டுரையை JSON வடிவில் உருவாக்கு:
1. title: கவர்ச்சிகரமான, தொழில்முறை தமிழ் தலைப்பு
2. excerpt: வாசகரை ஈர்க்கும் 2-3 வரிகள் கொண்ட தமிழ் அறிமுகச் சுருக்கம்
3. content_markdown: 
   - கவர்ச்சிகரமான தொடக்க பத்தி (2-3 வரிகள்)
   - தலைப்பை பல கோணங்களில் ஆராயும் 4 முதல் 6 தெளிவான H2 (##) பிரிவுகள்
   - வரலாற்று அல்லது அறிவியல் தாக்கத்தை விளக்கும் "## முடிவுரை" பகுதி (கட்டாயம்)
   - 800 முதல் 1200 வார்த்தைகள்
4. tags: இந்த கட்டுரைக்கான 5 மிகச்சரியான தமிழ் SEO குறிச்சொற்கள் (Tags)
5. reading_time: படிக்கும் நேரம் (நிமிடங்களில், உதாரணம்: 5)
6. suggestedImageKeyword: Unsplash தேடலுக்கு உதவும் ஆங்கில சொல் (உதாரணம்: ancient temple, deep space, ocean abyss, pyramid)`;

    const ai = getGeminiClient();

    // Initial stream start notification
    sendEvent({ type: "start", message: "Gemini AI கட்டுரை உருவாக்கம் தொடங்குகிறது..." });

    const responseStream = await ai.models.generateContentStream({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        systemInstruction: TAMIL_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Engaging Tamil title" },
            excerpt: { type: Type.STRING, description: "2-3 line Tamil excerpt" },
            content_markdown: { type: Type.STRING, description: "Full article markdown with H2 sections and முடிவுரை" },
            tags: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: "5 Tamil SEO tags"
            },
            reading_time: { type: Type.INTEGER, description: "Reading time in minutes" },
            suggestedImageKeyword: { type: Type.STRING, description: "English keyword for thumbnail" }
          },
          required: ["title", "excerpt", "content_markdown", "tags", "reading_time"]
        }
      }
    });

    let fullAccumulatedText = "";

    for await (const chunk of responseStream) {
      const chunkText = chunk.text;
      if (chunkText) {
        fullAccumulatedText += chunkText;
        sendEvent({
          type: "chunk",
          text: chunkText,
          accumulatedLength: fullAccumulatedText.length
        });
      }
    }

    // Parse final JSON from accumulated text
    const data = parseGeminiJsonResponse(fullAccumulatedText);

    if (!data.title || !data.content_markdown) {
      throw new Error("AI வழங்கிய பதிலில் கட்டுரைக்கான தலைப்பு அல்லது உள்ளடக்கம் விடுபட்டுள்ளது.");
    }

    const thumbnail = pickRandomImage(category);

    // Send complete event with formatted article data
    sendEvent({
      type: "complete",
      data: {
        title: data.title,
        excerpt: data.excerpt || `${data.title} குறித்த விரிவான ஆய்வுக்கட்டுரை.`,
        content_markdown: data.content_markdown,
        tags: Array.isArray(data.tags) && data.tags.length > 0
          ? data.tags
          : ["வரலாறு", "அறிவியல்", "மர்மம்", "தமிழ்", "உண்மைகள்"],
        reading_time: Number(data.reading_time) || 5,
        suggestedThumbnail: thumbnail,
        suggestedImageKeyword: data.suggestedImageKeyword || "history"
      }
    });

    return res.end();
  } catch (error: any) {
    console.error("Streaming article generation error:", error);

    let userFriendlyError = "கட்டுரை உருவாக்கத்தில் பிழை ஏற்பட்டது. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.";
    const errMsg = String(error?.message || "");
    const status = error?.status || error?.statusCode;

    if (status === 429 || errMsg.includes("429") || errMsg.includes("quota") || errMsg.includes("RESOURCE_EXHAUSTED")) {
      userFriendlyError = "Gemini AI API பயன்பாட்டு வரம்பு தற்காலிகமாக நிறைவடைந்துள்ளது (Rate limit/Quota exceeded). தயவுசெய்து 1-2 நிமிடங்கள் கழித்து மீண்டும் முயற்சிக்கவும்.";
    } else if (status === 401 || status === 403 || errMsg.includes("API_KEY_INVALID") || errMsg.includes("API key not valid")) {
      userFriendlyError = "Gemini API Key தவறானது அல்லது செல்லுபடியாகவில்லை. Settings > Secrets பக்கத்தில் சரியான GEMINI_API_KEY உள்ளதா என சரிபார்க்கவும்.";
    } else if (errMsg.includes("JSON") || errMsg.includes("பகுப்பாய்வு")) {
      userFriendlyError = `AI வழங்கிய உள்ளடக்கத்தை செயலாக்குவதில் பிழை ஏற்பட்டது: ${errMsg}`;
    } else if (errMsg) {
      userFriendlyError = errMsg;
    }

    sendEvent({ type: "error", error: userFriendlyError });
    return res.end();
  }
});

// REST Endpoints for Articles (SQLite Database)

// GET /api/articles (supports category, search, page, limit, featured, status)
app.get("/api/articles", async (req, res) => {
  try {
    const db = await getDb();
    const category = req.query.category as string | undefined;
    const search = req.query.search as string | undefined;
    const featured = req.query.featured as string | undefined;
    const statusParam = req.query.status as string | undefined;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limitParam = req.query.limit !== undefined ? parseInt(req.query.limit as string) : 100;
    const limit = limitParam > 0 ? limitParam : 1000;
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: any[] = [];

    if (category && category !== "all") {
      conditions.push("category = ?");
      params.push(category);
    }

    if (featured === "true" || featured === "1") {
      conditions.push("featured = 1");
    }

    if (statusParam === "draft") {
      conditions.push("status = 'draft'");
    } else if (statusParam === "published") {
      conditions.push("(status = 'published' OR status IS NULL OR status = '')");
    } else if (statusParam !== "all") {
      // Default: show only published articles
      conditions.push("(status = 'published' OR status IS NULL OR status = '')");
    }

    if (search && search.trim()) {
      const searchTerm = `%${search.trim().toLowerCase()}%`;
      conditions.push("(LOWER(title) LIKE ? OR LOWER(excerpt) LIKE ? OR LOWER(content_markdown) LIKE ? OR LOWER(tags) LIKE ?)");
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    // Get total count matching criteria
    const countRow = dbGet<{ total: number }>(
      db,
      `SELECT COUNT(*) as total FROM articles ${whereClause}`,
      params
    );
    const total = countRow?.total || 0;
    const totalPages = limit > 0 ? Math.ceil(total / limit) : 1;

    // Fetch articles
    const rows = dbAll(
      db,
      `SELECT * FROM articles ${whereClause} ORDER BY published_date DESC, created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const articles: Article[] = rows.map(mapRowToArticle);

    res.json({
      articles,
      total,
      page,
      limit,
      totalPages,
    });
  } catch (err: any) {
    console.error("Error fetching articles:", err);
    res.status(500).json({ error: "Failed to fetch articles from database." });
  }
});

// GET /api/articles/:id or :slug
app.get("/api/articles/:id", async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;

    const row = dbGet(db, "SELECT * FROM articles WHERE id = ? OR slug = ? LIMIT 1", [id, id]);

    if (!row) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    const article = mapRowToArticle(row);
    res.json(article);
  } catch (err: any) {
    console.error("Error fetching article by id:", err);
    res.status(500).json({ error: "Failed to fetch article details." });
  }
});

// POST /api/articles (protected by requireAdmin)
app.post("/api/articles", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const body = req.body;

    if (!body.title || !body.category || !body.content_markdown) {
      return res.status(400).json({ error: "Title, category, and content are required." });
    }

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
      thumbnail: body.thumbnail || pickRandomImage(body.category),
      published_date: body.published_date || new Date().toISOString().split("T")[0],
      reading_time: Number(body.reading_time) || 5,
      views: Number(body.views) || 0,
      likes: Number(body.likes) || 0,
      featured: Boolean(body.featured),
      status: body.status === "draft" ? "draft" : "published",
      author: body.author || {
        name: "மெய்மை ஆசிரியர் குழு",
        role: "ஆராய்ச்சியாளர் & கட்டுரையாளர்",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80",
      },
    };

    insertArticle(db, newArticle);
    res.status(201).json({ success: true, article: newArticle });
  } catch (err: any) {
    console.error("Error creating article:", err);
    res.status(500).json({ error: "Failed to create article in database." });
  }
});

// PUT /api/articles/:id (protected by requireAdmin)
app.put("/api/articles/:id", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;
    const body = req.body;

    const existingRow = dbGet(db, "SELECT * FROM articles WHERE id = ? OR slug = ? LIMIT 1", [id, id]);
    if (!existingRow) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    const existing = mapRowToArticle(existingRow);
    const updatedArticle: Article = {
      ...existing,
      ...body,
      id: existing.id, // preserve primary ID
      featured: body.featured !== undefined ? Boolean(body.featured) : existing.featured,
      status: body.status !== undefined ? (body.status === "draft" ? "draft" : "published") : existing.status,
    };

    insertArticle(db, updatedArticle);
    res.json({ success: true, article: updatedArticle });
  } catch (err: any) {
    console.error("Error updating article:", err);
    res.status(500).json({ error: "Failed to update article in database." });
  }
});

// DELETE /api/articles/:id (protected by requireAdmin)
app.delete("/api/articles/:id", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;

    const result = dbRun(db, "DELETE FROM articles WHERE id = ? OR slug = ?", [id, id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: "கட்டுரை கிடைக்கவில்லை (Article not found)." });
    }

    res.json({ success: true, id, message: "கட்டுரை வெற்றிகரமாக நீக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error deleting article:", err);
    res.status(500).json({ error: "Failed to delete article from database." });
  }
});

// POST /api/articles/:id/like (increments like count)
app.post("/api/articles/:id/like", async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;
    const { action } = req.body || {};

    const modifier = action === "decrement" ? -1 : 1;

    dbRun(
      db,
      "UPDATE articles SET likes = MAX(0, likes + ?) WHERE id = ? OR slug = ?",
      [modifier, id, id]
    );

    const updatedRow = dbGet<{ likes: number }>(
      db,
      "SELECT likes FROM articles WHERE id = ? OR slug = ? LIMIT 1",
      [id, id]
    );

    if (!updatedRow) {
      return res.status(404).json({ error: "Article not found." });
    }

    res.json({ success: true, likes: updatedRow.likes });
  } catch (err: any) {
    console.error("Error updating article like:", err);
    res.status(500).json({ error: "Failed to update like count." });
  }
});

// POST /api/articles/:id/view (increments view count)
app.post("/api/articles/:id/view", async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;

    dbRun(
      db,
      "UPDATE articles SET views = views + 1 WHERE id = ? OR slug = ?",
      [id, id]
    );

    const updatedRow = dbGet<{ views: number }>(
      db,
      "SELECT views FROM articles WHERE id = ? OR slug = ? LIMIT 1",
      [id, id]
    );

    if (!updatedRow) {
      return res.status(404).json({ error: "Article not found." });
    }

    res.json({ success: true, views: updatedRow.views });
  } catch (err: any) {
    console.error("Error updating article view:", err);
    res.status(500).json({ error: "Failed to increment view count." });
  }
});

// POST /api/articles/reset (protected by requireAdmin)
app.post("/api/articles/reset", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    resetDatabase(db);
    const rows = dbAll(db, "SELECT * FROM articles ORDER BY published_date DESC");
    const articles = rows.map(mapRowToArticle);
    res.json({ success: true, message: "Database reset to initial articles", articles });
  } catch (err: any) {
    console.error("Error resetting articles:", err);
    res.status(500).json({ error: "Failed to reset articles in database." });
  }
});

// GET /api/categories
app.get("/api/categories", async (req, res) => {
  try {
    const db = await getDb();
    const rows = dbAll(db, "SELECT * FROM categories");
    const categories = rows.map((r: any) => ({
      id: r.id,
      name: r.name,
      englishName: r.english_name,
      description: r.description,
      badgeClass: r.badge_class,
      themeColor: r.theme_color,
      accentColor: r.accent_color,
      iconName: r.icon_name,
    }));
    res.json({ categories });
  } catch (err: any) {
    console.error("Error fetching categories:", err);
    res.status(500).json({ error: "Failed to fetch categories." });
  }
});

// POST /api/categories (protected by requireAdmin)
app.post("/api/categories", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id, name, englishName, description, badgeClass, themeColor, accentColor, iconName } = req.body;
    if (!id || !name) {
      return res.status(400).json({ error: "பிரிவு அடையாளக் குறியீடு (ID) மற்றும் பெயர் கட்டாயம் தேவை." });
    }
    const cleanId = String(id).trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    dbRun(
      db,
      `INSERT OR REPLACE INTO categories (id, name, english_name, description, badge_class, theme_color, accent_color, icon_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cleanId,
        name,
        englishName || name,
        description || "",
        badgeClass || "bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800",
        themeColor || "amber",
        accentColor || "#b45309",
        iconName || "BookOpen",
      ]
    );
    res.status(201).json({ success: true, message: "பிரிவு வெற்றிகரமாக உருவாக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error creating category:", err);
    res.status(500).json({ error: "பிரிவை உருவாக்குவதில் பிழை ஏற்பட்டது." });
  }
});

// PUT /api/categories/:id (protected by requireAdmin)
app.put("/api/categories/:id", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;
    const { name, englishName, description, badgeClass, themeColor, accentColor, iconName } = req.body;
    dbRun(
      db,
      `UPDATE categories SET name = ?, english_name = ?, description = ?, badge_class = ?, theme_color = ?, accent_color = ?, icon_name = ?
       WHERE id = ?`,
      [name, englishName || name, description || "", badgeClass || "", themeColor || "", accentColor || "", iconName || "", id]
    );
    res.json({ success: true, message: "பிரிவு வெற்றிகரமாக புதுப்பிக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error updating category:", err);
    res.status(500).json({ error: "பிரிவை புதுப்பிப்பதில் பிழை ஏற்பட்டது." });
  }
});

// DELETE /api/categories/:id (protected by requireAdmin)
app.delete("/api/categories/:id", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;
    const countRow = dbGet<{ count: number }>(db, "SELECT COUNT(*) as count FROM articles WHERE category = ?", [id]);
    if (countRow && countRow.count > 0) {
      return res.status(400).json({ error: `இந்த பிரிவில் ${countRow.count} கட்டுரைகள் உள்ளன. அவற்றை நீக்குவதற்கு முன் வேறு பிரிவிற்கு மாற்றவும்.` });
    }
    dbRun(db, "DELETE FROM categories WHERE id = ?", [id]);
    res.json({ success: true, message: "பிரிவு வெற்றிகரமாக நீக்கப்பட்டது." });
  } catch (err: any) {
    console.error("Error deleting category:", err);
    res.status(500).json({ error: "பிரிவை நீக்குவதில் பிழை ஏற்பட்டது." });
  }
});

// Scheduled Topics Endpoints
app.get("/api/scheduled", async (req, res) => {
  try {
    const db = await getDb();
    const rows = dbAll(db, "SELECT * FROM scheduled_topics ORDER BY created_at DESC");
    const topics: ScheduledTopic[] = rows.map((r: any) => ({
      id: r.id,
      topic: r.topic,
      category: r.category as CategoryId,
      status: r.status,
      scheduledTime: r.scheduled_time,
      createdAt: r.created_at,
      error: r.error,
      articleId: r.article_id,
    }));
    res.json({ topics });
  } catch (err: any) {
    console.error("Error fetching scheduled topics:", err);
    res.status(500).json({ error: "Failed to fetch scheduled topics." });
  }
});

app.post("/api/scheduled", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id, topic, category, status, scheduledTime, error, articleId } = req.body;
    const schedId = id || `sched-${Date.now()}`;
    const createdAt = new Date().toISOString();

    dbRun(
      db,
      `INSERT OR REPLACE INTO scheduled_topics (id, topic, category, status, scheduled_time, created_at, error, article_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [schedId, topic, category, status || "queued", scheduledTime || "விரைவில்", createdAt, error || null, articleId || null]
    );

    res.json({ success: true, id: schedId });
  } catch (err: any) {
    console.error("Error saving scheduled topic:", err);
    res.status(500).json({ error: "Failed to save scheduled topic." });
  }
});

app.delete("/api/scheduled/:id", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { id } = req.params;
    dbRun(db, "DELETE FROM scheduled_topics WHERE id = ?", [id]);
    res.json({ success: true, id });
  } catch (err: any) {
    console.error("Error deleting scheduled topic:", err);
    res.status(500).json({ error: "Failed to delete scheduled topic." });
  }
});

// Newsletter Endpoints
app.get("/api/newsletter", async (req, res) => {
  try {
    const db = await getDb();
    const rows = dbAll(db, "SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC");
    const subscribers: NewsletterSubscriber[] = rows.map((r: any) => ({
      email: r.email,
      subscribedAt: r.subscribed_at,
    }));
    res.json({ subscribers, total: subscribers.length });
  } catch (err: any) {
    console.error("Error fetching subscribers:", err);
    res.status(500).json({ error: "Failed to fetch newsletter subscribers." });
  }
});

app.post("/api/newsletter", async (req, res) => {
  try {
    const db = await getDb();
    const { email } = req.body;
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ error: "சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்." });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = dbGet(db, "SELECT email FROM newsletter_subscribers WHERE LOWER(email) = ?", [cleanEmail]);

    if (existing) {
      return res.json({ success: true, alreadySubscribed: true, message: "முன்பே பதிவு செய்யப்பட்டுள்ளது." });
    }

    dbRun(db, "INSERT INTO newsletter_subscribers (email, subscribed_at) VALUES (?, ?)", [cleanEmail, new Date().toISOString()]);
    res.status(201).json({ success: true, alreadySubscribed: false, message: "சந்தா வெற்றிகரமாகப் பதிவு செய்யப்பட்டது." });
  } catch (err: any) {
    console.error("Error adding newsletter subscriber:", err);
    res.status(500).json({ error: "Failed to register newsletter subscription." });
  }
});

// DELETE /api/newsletter/:email (protected by requireAdmin)
app.delete("/api/newsletter/:email", requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const { email } = req.params;
    dbRun(db, "DELETE FROM newsletter_subscribers WHERE LOWER(email) = ?", [decodeURIComponent(email).toLowerCase()]);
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
  res.json({ status: "ok", timestamp: new Date().toISOString() });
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
    const db = await getDb();
    const urlPath = req.path;

    let metaTagsHtml = "";
    let crawlerFallbackHtml = "";

    // Match /article/:slug, /articles/:slug, or /article/:id
    const articleMatch = urlPath.match(/^\/(?:article|articles)\/([a-zA-Z0-9_\-\u0B80-\u0BFF]+)/i);
    // Match /category/:id
    const categoryMatch = urlPath.match(/^\/category\/([a-zA-Z0-9_\-]+)/i);

    if (articleMatch) {
      const slugOrId = decodeURIComponent(articleMatch[1]);
      const row = dbGet(
        db,
        "SELECT * FROM articles WHERE slug = ? OR id = ? LIMIT 1",
        [slugOrId, slugOrId]
      );

      if (row) {
        const article = mapRowToArticle(row);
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


startServer();
