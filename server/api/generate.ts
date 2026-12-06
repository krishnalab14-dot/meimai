import express from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { Article, CategoryId } from "../../src/types";
import { getSiteSetting, insertArticle } from "../db";

// Active Gemini text model for article generation
export const GEMINI_ARTICLE_MODEL = "gemini-4-hydrogen";

// Curated thematic high-resolution images per category
export const CATEGORY_IMAGE_SETS: Record<string, string[]> = {
  "unsolved-mysteries": [
    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=80",
  ],
  "hidden-history": [
    "https://images.unsplash.com/photo-1599839575945-a9e5af0c3fa5?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1590059390047-9488316130b9?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
  ],
  "space-science": [
    "https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1614728894747-a83421e2b9c9?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1200&q=80",
  ],
  "amazing-facts": [
    "https://images.unsplash.com/photo-1530497610245-94d3c16cda28?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80",
  ],
};

export const CATEGORY_NAMES: Record<string, string> = {
  "unsolved-mysteries": "தீர்க்கப்படாத மர்மங்கள்",
  "hidden-history": "மறைக்கப்பட்ட வரலாறு",
  "space-science": "விண்வெளி & அறிவியல்",
  "amazing-facts": "ஆச்சரியமூட்டும் உண்மைகள்",
};

export const TAMIL_SYSTEM_INSTRUCTION = `நீ ஒரு தமிழ் வரலாறு மற்றும் அறிவியல் தளத்திற்கான தொழில்முறை content writer. உண்மையான வரலாற்று தரவு, தேதிகள், நபர்கள் மட்டுமே பயன்படுத்து. உறுதியாக தெரியாத தகவல்களை 'சில ஆய்வாளர்களின் கருத்துப்படி' என குறிப்பிடு. கட்டுரையை தெளிவான H2 தலைப்புகளுடன் பிரி. தொழில்முறையான, எளிதில் புரியும் தமிழ் நடையில் எழுது. குறைவாக அறியப்பட்ட உண்மைகளுக்கு முன்னுரிமை கொடு. இறுதியில் 'முடிவுரை' பகுதி கட்டாயம் இருக்க வேண்டும். 800-1200 வார்த்தைகள். Markdown format, H2 (##) headings மட்டும். எப்போதும் செல்லுபடியாகும் JSON வடிவில் மட்டுமே பதில் அளிக்கவும்.`;

export interface GeneratedArticleMetadata {
  slug: string;
  excerpt: string;
  category: string;
  categoryName: string;
  tags: string[];
  reading_time: number;
  suggestedThumbnail: string;
  suggestedImageKeyword: string;
  status: "draft" | "published";
}

export interface GeneratedArticlePayload {
  title: string;
  content: string;
  content_markdown: string;
  excerpt: string;
  tags: string[];
  reading_time: number;
  category: string;
  categoryName: string;
  suggestedThumbnail: string;
  suggestedImageKeyword: string;
  metadata: GeneratedArticleMetadata;
  draft?: Article;
  article?: Article;
}

export function pickRandomImage(category: string): string {
  const list = CATEGORY_IMAGE_SETS[category] || CATEGORY_IMAGE_SETS["hidden-history"];
  const randomIndex = Math.floor(Math.random() * list.length);
  return list[randomIndex];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.");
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

/**
 * Escapes raw unescaped control characters (newlines, tabs) inside JSON string literals
 * while leaving structural JSON whitespace untouched.
 */
function repairJsonString(input: string): string {
  let result = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = input.charCodeAt(i);

    if (inString) {
      if (escaped) {
        result += ch;
        escaped = false;
      } else if (ch === "\\") {
        result += ch;
        escaped = true;
      } else if (ch === '"') {
        result += ch;
        inString = false;
      } else if (ch === "\n") {
        result += "\\n";
      } else if (ch === "\r") {
        result += "\\r";
      } else if (ch === "\t") {
        result += "\\t";
      } else if (code < 0x20) {
        // Strip remaining invalid ASCII control characters inside string values
        continue;
      } else {
        result += ch;
      }
    } else {
      if (ch === '"') {
        inString = true;
      }
      result += ch;
    }
  }

  // Remove trailing commas before closing object/array braces
  return result.replace(/,\s*([}\]])/g, "$1");
}

/**
 * Robust JSON parser for Gemini AI responses.
 * Strips markdown fences, extracts the outermost JSON object, and repairs unescaped newlines/control chars.
 */
export function parseGeminiJsonResponse(rawText: string | undefined): Record<string, any> {
  if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
    throw new Error("AI சேவையகத்திலிருந்து வெற்று உள்ளடக்கம் பெறப்பட்டது (Empty response from AI).");
  }

  let cleaned = rawText.trim();

  // Strip markdown code fences (```json ... ``` or ``` ...)
  cleaned = cleaned.replace(/^```(?:json)?\s*\r?\n?/i, "").replace(/\r?\n?```\s*$/i, "").trim();

  // Extract outermost JSON object boundaries if surrounded by extra text
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }

  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
    throw new Error("Expected a JSON object from AI response.");
  } catch (firstErr: any) {
    console.warn("[Gemini JSON Repair] Standard JSON.parse failed, attempting structural repair:", firstErr?.message);
    try {
      const repaired = repairJsonString(cleaned);
      const parsed = JSON.parse(repaired);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
      throw new Error("Repaired JSON is not an object.");
    } catch (secondErr: any) {
      throw new Error(
        `AI வழங்கிய JSON உள்ளடக்கத்தை பகுப்பாய்வு செய்ய இயலவில்லை (Malformed JSON): ${firstErr?.message || secondErr?.message}`
      );
    }
  }
}

/**
 * Exponential backoff retry wrapper for transient API & rate-limit errors.
 */
export async function executeWithRetry<T>(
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

      const isRateLimit =
        statusCode === 429 ||
        errorMessage.includes("429") ||
        errorMessage.includes("quota") ||
        errorMessage.includes("RESOURCE_EXHAUSTED") ||
        errorMessage.includes("Too Many Requests");

      const isTransient =
        isRateLimit ||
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

function buildArticlePrompt(topic: string, categoryName: string, customInstructions?: string): string {
  return `தலைப்பு: "${topic.trim()}"
பிரிவு: ${categoryName}
${customInstructions?.trim() ? `கூடுதல் வழிகாட்டுதல்: ${customInstructions.trim()}` : ""}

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
}

const ARTICLE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "Engaging Tamil title" },
    excerpt: { type: Type.STRING, description: "2-3 line Tamil excerpt" },
    content_markdown: {
      type: Type.STRING,
      description: "Full article markdown with H2 sections and முடிவுரை",
    },
    tags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "5 Tamil SEO tags",
    },
    reading_time: { type: Type.INTEGER, description: "Reading time in minutes" },
    suggestedImageKeyword: {
      type: Type.STRING,
      description: "English keyword for thumbnail image",
    },
  },
  required: ["title", "excerpt", "content_markdown", "tags", "reading_time"],
};

function buildSlug(keyword: string): string {
  const base = keyword
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = Date.now().toString(36);
  return base ? `${base}-${suffix}` : `article-${suffix}`;
}

function estimateReadingTime(markdown: string, provided?: any): number {
  const numeric = Number(provided);
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 60) {
    return Math.round(numeric);
  }
  const wordCount = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2, Math.ceil(wordCount / 180));
}

function normalizeTags(rawTags: any): string[] {
  if (Array.isArray(rawTags)) {
    const cleaned = rawTags
      .map((t) => String(t || "").trim())
      .filter(Boolean)
      .slice(0, 8);
    if (cleaned.length > 0) return cleaned;
  } else if (typeof rawTags === "string" && rawTags.trim()) {
    const split = rawTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8);
    if (split.length > 0) return split;
  }
  return ["வரலாறு", "அறிவியல்", "மர்மம்", "தமிழ்", "உண்மைகள்"];
}

/**
 * Validates and constructs a consistent JSON payload with title, content, and metadata.
 */
export function buildGeneratedArticlePayload(
  rawData: Record<string, any>,
  category: string,
  status: "draft" | "published" = "draft"
): GeneratedArticlePayload {
  const title = String(rawData.title || "").trim();
  const contentMarkdown = String(rawData.content_markdown || rawData.content || "").trim();

  if (!title || !contentMarkdown) {
    throw new Error("AI வழங்கிய பதிலில் கட்டுரைக்கான தலைப்பு அல்லது உள்ளடக்கம் விடுபட்டுள்ளது.");
  }

  const categoryName = CATEGORY_NAMES[category] || category;
  const excerpt =
    String(rawData.excerpt || "").trim() ||
    contentMarkdown.replace(/[#*`>\-_]/g, "").trim().slice(0, 180) + "...";
  const tags = normalizeTags(rawData.tags);
  const readingTime = estimateReadingTime(contentMarkdown, rawData.reading_time);
  const suggestedImageKeyword = String(rawData.suggestedImageKeyword || "history").trim() || "history";
  const suggestedThumbnail = pickRandomImage(category);
  const slug = buildSlug(suggestedImageKeyword);

  return {
    title,
    content: contentMarkdown,
    content_markdown: contentMarkdown,
    excerpt,
    tags,
    reading_time: readingTime,
    category,
    categoryName,
    suggestedThumbnail,
    suggestedImageKeyword,
    metadata: {
      slug,
      excerpt,
      category,
      categoryName,
      tags,
      reading_time: readingTime,
      suggestedThumbnail,
      suggestedImageKeyword,
      status,
    },
  };
}

async function resolveSystemInstruction(): Promise<string> {
  try {
    const extra = await getSiteSetting("systemPromptInstructions", "");
    if (extra && extra.trim()) {
      return `${TAMIL_SYSTEM_INSTRUCTION}\n\nகூடுதல் தளம் சார்ந்த வழிகாட்டுதல்: ${extra.trim()}`;
    }
  } catch {
    // Ignore settings lookup errors and use base system instruction
  }
  return TAMIL_SYSTEM_INSTRUCTION;
}

async function persistDraftArticle(payload: GeneratedArticlePayload): Promise<Article> {
  const defaultAuthorName =
    (await getSiteSetting("defaultAuthorName", "மெய்மை ஆசிரியர் குழு")) || "மெய்மை ஆசிரியர் குழு";
  const defaultAuthorRole =
    (await getSiteSetting("defaultAuthorRole", "ஆராய்ச்சியாளர் & கட்டுரையாளர்")) ||
    "ஆராய்ச்சியாளர் & கட்டுரையாளர்";
  const defaultAuthorAvatar =
    (await getSiteSetting(
      "defaultAuthorAvatar",
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
    )) || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80";

  const id = `art-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const draftArticle: Article = {
    id,
    slug: payload.metadata.slug || id,
    title: payload.title,
    category: payload.category as CategoryId,
    categoryName: payload.categoryName,
    excerpt: payload.excerpt,
    content_markdown: payload.content_markdown,
    tags: payload.tags,
    thumbnail: payload.suggestedThumbnail,
    published_date: new Date().toISOString().split("T")[0],
    reading_time: payload.reading_time,
    views: 0,
    likes: 0,
    featured: false,
    status: "draft",
    author: {
      name: defaultAuthorName,
      role: defaultAuthorRole,
      avatar: defaultAuthorAvatar,
    },
  };

  return await insertArticle(draftArticle);
}

function formatGenerationError(error: any): { status: number; message: string } {
  const errMsg = String(error?.message || "");
  const status = Number(error?.status || error?.statusCode) || 500;

  if (
    status === 429 ||
    errMsg.includes("429") ||
    errMsg.includes("quota") ||
    errMsg.includes("RESOURCE_EXHAUSTED")
  ) {
    return {
      status: 429,
      message:
        "Gemini AI API பயன்பாட்டு வரம்பு தற்காலிகமாக நிறைவடைந்துள்ளது (Rate limit/Quota exceeded). தயவுசெய்து 1-2 நிமிடங்கள் கழித்து மீண்டும் முயற்சிக்கவும்.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    errMsg.includes("API_KEY_INVALID") ||
    errMsg.includes("API key not valid") ||
    errMsg.includes("PERMISSION_DENIED")
  ) {
    return {
      status: 403,
      message:
        "Gemini API Key தவறானது அல்லது செல்லுபடியாகவில்லை. Settings > Secrets பக்கத்தில் சரியான GEMINI_API_KEY உள்ளதா என சரிபார்க்கவும்.",
    };
  }

  if (status === 404 || errMsg.includes("NOT_FOUND")) {
    return {
      status: 502,
      message: "தேர்ந்தெடுக்கப்பட்ட Gemini AI மாதிரி கிடைக்கவில்லை. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.",
    };
  }

  if (errMsg.includes("JSON") || errMsg.includes("பகுப்பாய்வு")) {
    return {
      status: 502,
      message: `AI வழங்கிய உள்ளடக்கத்தை செயலாக்குவதில் பிழை ஏற்பட்டது: ${errMsg}`,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: errMsg || "கட்டுரை உருவாக்கத்தில் பிழை ஏற்பட்டது. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.",
  };
}

/**
 * POST /api/generate-article (and /api/generate)
 * Generates a structured Tamil article in JSON format (title, content, and metadata)
 * and optionally saves it directly as a draft when `saveAsDraft: true`.
 */
export async function handleGenerateArticle(req: express.Request, res: express.Response) {
  try {
    const { topic, category, customInstructions, saveAsDraft } = req.body || {};

    if (!topic || typeof topic !== "string" || !topic.trim()) {
      return res.status(400).json({ error: "தலைப்பு (Topic) அவசியமானது." });
    }
    if (!category || typeof category !== "string" || !category.trim()) {
      return res.status(400).json({ error: "பிரிவு (Category) அவசியமானது." });
    }

    const catName = CATEGORY_NAMES[category] || "பொது அறிவியல் மற்றும் வரலாறு";
    const prompt = buildArticlePrompt(topic, catName, customInstructions);
    const systemInstruction = await resolveSystemInstruction();
    const ai = getGeminiClient();

    const response = await executeWithRetry(async () => {
      return await ai.models.generateContent({
        model: GEMINI_ARTICLE_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: ARTICLE_RESPONSE_SCHEMA,
        },
      });
    });

    const parsed = parseGeminiJsonResponse(response.text);
    const payload = buildGeneratedArticlePayload(parsed, category, "draft");

    if (saveAsDraft === true) {
      const savedDraft = await persistDraftArticle(payload);
      payload.draft = savedDraft;
      payload.article = savedDraft;
    }

    return res.json(payload);
  } catch (error: any) {
    console.error("Article generation error:", error);
    const { status, message } = formatGenerationError(error);
    return res.status(status).json({ error: message });
  }
}

/**
 * POST /api/generate-article-stream
 * Streams Gemini article generation progress via Server-Sent Events (SSE)
 * and emits a final validated JSON payload (`title`, `content`, `content_markdown`, `metadata`).
 */
export async function handleGenerateArticleStream(req: express.Request, res: express.Response) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  let clientClosed = false;
  req.on("close", () => {
    clientClosed = true;
  });

  const sendEvent = (payload: object) => {
    if (!clientClosed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const { topic, category, customInstructions, saveAsDraft } = req.body || {};

    if (!topic || typeof topic !== "string" || !topic.trim()) {
      sendEvent({ type: "error", error: "தலைப்பு (Topic) அவசியமானது." });
      return res.end();
    }
    if (!category || typeof category !== "string" || !category.trim()) {
      sendEvent({ type: "error", error: "பிரிவு (Category) அவசியமானது." });
      return res.end();
    }

    const catName = CATEGORY_NAMES[category] || "பொது அறிவியல் மற்றும் வரலாறு";
    const prompt = buildArticlePrompt(topic, catName, customInstructions);
    const systemInstruction = await resolveSystemInstruction();
    const ai = getGeminiClient();

    sendEvent({ type: "start", message: "Gemini AI கட்டுரை உருவாக்கம் தொடங்குகிறது..." });

    const responseStream = await executeWithRetry(async () => {
      return await ai.models.generateContentStream({
        model: GEMINI_ARTICLE_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: ARTICLE_RESPONSE_SCHEMA,
        },
      });
    });

    let fullAccumulatedText = "";

    for await (const chunk of responseStream) {
      if (clientClosed) break;
      const chunkText = chunk.text;
      if (chunkText) {
        fullAccumulatedText += chunkText;
        sendEvent({
          type: "chunk",
          text: chunkText,
          accumulatedLength: fullAccumulatedText.length,
        });
      }
    }

    if (clientClosed) {
      return res.end();
    }

    const parsed = parseGeminiJsonResponse(fullAccumulatedText);
    const payload = buildGeneratedArticlePayload(parsed, category, "draft");

    if (saveAsDraft === true) {
      const savedDraft = await persistDraftArticle(payload);
      payload.draft = savedDraft;
      payload.article = savedDraft;
    }

    sendEvent({
      type: "complete",
      data: payload,
    });

    return res.end();
  } catch (error: any) {
    console.error("Streaming article generation error:", error);
    const { message } = formatGenerationError(error);
    sendEvent({ type: "error", error: message });
    return res.end();
  }
}
