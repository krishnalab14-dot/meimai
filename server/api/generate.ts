import express from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { Article, CategoryId } from "../../src/types";
import { fetchArticlesFromDb, getSiteSetting, insertArticle } from "../db";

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

export const TAMIL_SYSTEM_INSTRUCTION = `You are a fact-grounded editor and writer for a Tamil history and science publication.
Write ALL article output fields (title, excerpt, content_markdown, tags, uncertain_claims) in clear, natural, journalistic Tamil. Only suggestedImageKeyword should be in English.

STRICT FACTUALITY RULES:
1. Write ONLY facts explicitly supported by the provided research notes. Never add details, names, dates, numbers, or explanations from memory.
2. Never invent names, places, dates, numbers, statistics, quotes, books, studies, or titles. Never coin or fabricate names for real places.
3. Use "about" (e.g., "சுமார்") or ranges unless the research notes give an exact figure. Never include made-up percentages.
4. Avoid "first", "only", "oldest", "proven", or "confirmed" unless widely accepted and clearly established in the research notes. For contested topics, state who makes the claim and that others disagree.
5. Present theories as hypotheses, never as settled facts. Do not repeat popular myths as truth. Always give the year for time-sensitive numbers.
6. Do NOT use phrases like "சில ஆய்வாளர்களின் கருத்துப்படி" to hide a claim you are unsure about. If you are unsure or lack solid support in the research notes, leave the claim out entirely.
7. No clickbait or sensationalism. The title must be accurate and strictly match the content (for example, if the title promises "10 facts", write exactly 10 facts).
8. Target length: 600-1000 words in Tamil. Fewer sections is completely fine if verified facts are limited. Never pad or repeat content to increase length.
9. Use clean Markdown with H2 (##) headings only, and ALWAYS keep a "## முடிவுரை" conclusion section. Do not write a "## மூலங்கள்" section yourself (it will be appended automatically from verified sources).
10. Record any disputed, uncertain, approximate, or verification-worthy claims mentioned in the article inside the "uncertain_claims" JSON array in Tamil (or [] if none).
11. Always respond strictly in valid JSON matching the requested schema.`;

export interface ResearchSource {
  title: string;
  uri: string;
}

export interface ResearchResult {
  notes: string;
  facts: string[];
  sources: ResearchSource[];
}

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
  sources: ResearchSource[];
  uncertain_claims: string[];
  metadata: GeneratedArticleMetadata;
  draft?: Article;
  article?: Article;
}

class GenerationHttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "GenerationHttpError";
    this.status = status;
  }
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

// ---------------------------------------------------------------------------
// Duplicate Topic Detection
// ---------------------------------------------------------------------------

const DUPLICATE_STOPWORDS = new Set([
  "மற்றும்",
  "பற்றிய",
  "பற்றி",
  "உண்மைகள்",
  "மர்மம்",
  "மர்மங்கள்",
  "வரலாறு",
  "அறிவியல்",
  "கட்டுரை",
  "உள்ள",
  "என்ன",
  "ஒரு",
  "இந்த",
  "அந்த",
  "எப்படி",
  "ஏன்",
  "ஆண்டுகளுக்கு",
  "முந்தைய",
  "முழு",
  "விளக்கம்",
  "the",
  "and",
  "for",
  "with",
  "about",
  "from",
  "that",
  "this",
  "facts",
  "mystery",
  "mysteries",
  "history",
  "science",
  "tamil",
  "article",
]);

function normalizeTextForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMeaningfulTokens(text: string): string[] {
  const normalized = normalizeTextForComparison(text);
  if (!normalized) return [];
  const rawTokens = normalized.split(" ").filter((token) => token.length >= 2);
  const filtered = rawTokens.filter((token) => !DUPLICATE_STOPWORDS.has(token));
  return Array.from(new Set(filtered.length > 0 ? filtered : rawTokens));
}

function tokensMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 5 && b.length >= 5) {
    const minLen = Math.min(a.length, b.length);
    const maxLen = Math.max(a.length, b.length);
    if (minLen / maxLen >= 0.65 && (a.startsWith(b.slice(0, minLen)) || b.startsWith(a.slice(0, minLen)))) {
      return true;
    }
  }
  return false;
}

function findDuplicateArticle(topic: string, existingArticles: Article[]): Article | null {
  const normTopic = normalizeTextForComparison(topic);
  if (!normTopic) return null;

  const topicTokens = extractMeaningfulTokens(topic);

  for (const article of existingArticles) {
    const normTitle = normalizeTextForComparison(article.title || "");
    if (!normTitle) continue;

    // 1. Exact match
    if (normTopic === normTitle) {
      return article;
    }

    // 2. Direct substring containment for substantial phrases
    if (
      (normTopic.length >= 12 && normTitle.includes(normTopic)) ||
      (normTitle.length >= 12 && normTopic.includes(normTitle))
    ) {
      return article;
    }

    // 3. Meaningful token overlap (handles Tamil inflections and reworded titles)
    const titleTokens = extractMeaningfulTokens(article.title || "");
    if (topicTokens.length === 0 || titleTokens.length === 0) continue;

    let matchedCount = 0;
    for (const tToken of topicTokens) {
      if (titleTokens.some((eToken) => tokensMatch(tToken, eToken))) {
        matchedCount++;
      }
    }

    const minTokenCount = Math.min(topicTokens.length, titleTokens.length);
    const unionCount = topicTokens.length + titleTokens.length - matchedCount;
    const overlapRatio = minTokenCount > 0 ? matchedCount / minTokenCount : 0;
    const jaccard = unionCount > 0 ? matchedCount / unionCount : 0;

    if (
      (matchedCount >= 2 && overlapRatio >= 0.65) ||
      (matchedCount >= 2 && jaccard >= 0.5) ||
      (topicTokens.length === 1 && topicTokens[0].length >= 6 && matchedCount === 1 && titleTokens.length <= 3)
    ) {
      return article;
    }
  }

  return null;
}

async function ensureNotDuplicateTopic(topic: string): Promise<void> {
  const { articles } = await fetchArticlesFromDb({
    status: "all",
    limit: 1000,
    page: 1,
  });

  const duplicate = findDuplicateArticle(topic, articles);
  if (duplicate) {
    const statusLabel = duplicate.status === "draft" ? "வரைவு" : "வெளியிடப்பட்டது";
    throw new GenerationHttpError(
      409,
      `இந்த தலைப்பு ஏற்கனவே உள்ள கட்டுரையுடன் ஒத்துப்போகிறது: "${duplicate.title}" (${statusLabel}). வேறு புதிய தலைப்பைத் தேர்ந்தெடுக்கவும்.`
    );
  }
}

// ---------------------------------------------------------------------------
// Google Search Grounded Research Step
// ---------------------------------------------------------------------------

function extractSolidFacts(notes: string): string[] {
  if (!notes) return [];

  const lines = notes.split(/\r?\n/);
  const items: string[] = [];
  let currentItem = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const numberedMatch = line.match(/^(?:\*{0,2})\d+[.):-]\*{0,2}\s+(.+)$/);
    if (numberedMatch) {
      if (currentItem) items.push(currentItem.trim());
      currentItem = numberedMatch[1].trim();
    } else if (currentItem && !/^#{1,6}\s/.test(line)) {
      currentItem += " " + line;
    }
  }
  if (currentItem) {
    items.push(currentItem.trim());
  }

  const unknownOnlyPattern =
    /^(?:unknown|not found|no verified|unavailable|cannot be verified|unverified|தெரியவில்லை|தகவல் கிடைக்கவில்லை)\b/i;

  return items.filter((item) => {
    const plain = item.replace(/[*_`~]/g, "").trim();
    if (plain.length < 18) return false;
    if (unknownOnlyPattern.test(plain)) return false;
    if (/^[^a-zA-Z0-9\u0B80-\u0BFF]*unknown[^a-zA-Z0-9\u0B80-\u0BFF]*$/i.test(plain)) return false;
    return true;
  });
}

function extractGroundingSources(response: any): ResearchSource[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const sourcesMap = new Map<string, ResearchSource>();
  for (const chunk of chunks) {
    const web = chunk?.web;
    const uri = typeof web?.uri === "string" ? web.uri.trim() : "";
    let title = typeof web?.title === "string" ? web.title.trim() : "";

    if (!uri && !title) continue;
    if (!title && uri) {
      try {
        title = new URL(uri).hostname.replace(/^www\./, "");
      } catch {
        title = uri;
      }
    }

    const dedupKey = uri ? uri.toLowerCase() : title.toLowerCase();
    if (!sourcesMap.has(dedupKey)) {
      sourcesMap.set(dedupKey, { title, uri });
    }
  }

  return Array.from(sourcesMap.values());
}

export async function researchTopic(ai: GoogleGenAI, topic: string): Promise<ResearchResult> {
  const researchPrompt = `Research the following topic carefully using Google Search: "${topic.trim()}"

Provide 8 to 15 numbered verified facts about this topic.
Instructions:
- List each verified fact on its own numbered line: "1. <verified fact> (Source: <publication or site name>)"
- Include exact dates, places, names, and years for time-sensitive numbers ONLY when confirmed by search results.
- Explicitly mark any disputed, debated, or uncertain points (note who claims it and that others disagree).
- If a detail cannot be verified from reliable sources, write "unknown" instead of guessing.
- Never invent names, dates, statistics, quotes, books, or studies.`;

  const response = await executeWithRetry(async () => {
    return await ai.models.generateContent({
      model: GEMINI_ARTICLE_MODEL,
      contents: researchPrompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });
  });

  const notes = (response.text || "").trim();
  const sources = extractGroundingSources(response);
  const facts = extractSolidFacts(notes);

  if (facts.length < 5 || sources.length === 0) {
    throw new GenerationHttpError(
      422,
      "போதுமான நம்பகமான தகவல் கிடைக்கவில்லை. இந்த தலைப்புக்கான ஆதாரப்பூர்வமான தரவுகள் குறைவாக உள்ளதால் கட்டுரை உருவாக்கப்படவில்லை."
    );
  }

  return { notes, facts, sources };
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

function buildArticlePrompt(
  topic: string,
  categoryName: string,
  researchNotes: string,
  customInstructions?: string
): string {
  return `தலைப்பு: "${topic.trim()}"
பிரிவு: ${categoryName}
${customInstructions?.trim() ? `கூடுதல் வழிகாட்டுதல் (கீழே உள்ள ஆய்வுக் குறிப்புகளுக்குள் மட்டுமே இருக்க வேண்டும்): ${customInstructions.trim()}` : ""}

=== VERIFIED RESEARCH NOTES (ONLY ALLOWED SOURCE) ===
${researchNotes.trim()}
=== END OF RESEARCH NOTES ===

மேலே உள்ள ஆய்வுக் குறிப்புகளில் உள்ள உறுதிப்படுத்தப்பட்ட தகவல்களை மட்டுமே பயன்படுத்தி (நினைவிலிருந்து எதையும் சேர்க்காமல்) ஒரு தமிழ் கட்டுரையை JSON வடிவில் உருவாக்கு:
1. title: உள்ளடக்கத்திற்கு துல்லியமாகப் பொருந்தும், மிகைப்படுத்தலில்லாத தமிழ் தலைப்பு
2. excerpt: கட்டுரையின் முக்கிய உண்மைகளைச் சுருக்கமாகக் கூறும் 2-3 வரிகள் கொண்ட தமிழ் அறிமுகம்
3. content_markdown:
   - தெளிவான தொடக்க பத்தி (2-3 வரிகள்)
   - உறுதிப்படுத்தப்பட்ட தகவல்களைப் பகுக்கும் தெளிவான H2 (##) பிரிவுகள் (தகவல்கள் குறைவாக இருந்தால் குறைந்த பிரிவுகளே போதும்; தேவையற்ற நீட்டிப்பு வேண்டாம்)
   - "## முடிவுரை" பகுதி (கட்டாயம்)
   - 600 முதல் 1000 வார்த்தைகள் (தரவுகள் குறைவாக இருந்தால் நிரப்ப வேண்டாம்)
4. tags: இந்த கட்டுரைக்கான 5 துல்லியமான தமிழ் SEO குறிச்சொற்கள் (Tags)
5. reading_time: படிக்கும் நேரம் (நிமிடங்களில், உதாரணம்: 4)
6. suggestedImageKeyword: Unsplash தேடலுக்கு உதவும் ஆங்கில சொல் (உதாரணம்: ancient temple, deep space, ocean abyss, pyramid)
7. uncertain_claims: கட்டுரையில் உள்ள மாறுபட்ட கருத்துகள், தோராயமான தரவுகள் அல்லது ஆசிரியர் சரிபார்க்க வேண்டிய குறிப்புகளின் பட்டியல் (தமிழில்; எதுவும் இல்லையெனில் [])`;
}

const ARTICLE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "Accurate non-clickbait Tamil title matching the content" },
    excerpt: { type: Type.STRING, description: "2-3 line factual Tamil excerpt" },
    content_markdown: {
      type: Type.STRING,
      description: "Fact-grounded Tamil article markdown with H2 sections and முடிவுரை",
    },
    tags: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Up to 5 Tamil SEO tags",
    },
    reading_time: { type: Type.INTEGER, description: "Reading time in minutes" },
    suggestedImageKeyword: {
      type: Type.STRING,
      description: "English keyword for thumbnail image",
    },
    uncertain_claims: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of disputed, uncertain, or review-worthy claims in Tamil (empty array if none)",
    },
  },
  required: ["title", "excerpt", "content_markdown", "tags", "reading_time", "uncertain_claims"],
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

function normalizeUncertainClaims(rawClaims: any): string[] {
  if (Array.isArray(rawClaims)) {
    return rawClaims
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }
  if (typeof rawClaims === "string" && rawClaims.trim()) {
    return [rawClaims.trim()];
  }
  return [];
}

function appendSourcesSection(markdown: string, sources: ResearchSource[]): string {
  if (!sources || sources.length === 0) return markdown;

  const seenTitles = new Set<string>();
  const uniqueTitles: string[] = [];
  for (const src of sources) {
    const label = (src.title || src.uri || "").trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (!seenTitles.has(key)) {
      seenTitles.add(key);
      uniqueTitles.push(label);
    }
  }

  if (uniqueTitles.length === 0) return markdown;

  // Remove any model-generated "## மூலங்கள்" tail so verified grounding sources are authoritative
  const withoutExistingSources = markdown.replace(/\n*##\s*மூலங்கள்[\s\S]*$/i, "").trim();
  const sourceBullets = uniqueTitles.map((title) => `- ${title}`).join("\n");
  return `${withoutExistingSources}\n\n## மூலங்கள்\n\n${sourceBullets}`;
}

/**
 * Validates and constructs a consistent JSON payload with title, content, sources, uncertain_claims, and metadata.
 */
export function buildGeneratedArticlePayload(
  rawData: Record<string, any>,
  category: string,
  status: "draft" | "published" = "draft",
  sources: ResearchSource[] = []
): GeneratedArticlePayload {
  const title = String(rawData.title || "").trim();
  const baseMarkdown = String(rawData.content_markdown || rawData.content || "").trim();

  if (!title || !baseMarkdown) {
    throw new Error("AI வழங்கிய பதிலில் கட்டுரைக்கான தலைப்பு அல்லது உள்ளடக்கம் விடுபட்டுள்ளது.");
  }

  const contentMarkdown = appendSourcesSection(baseMarkdown, sources);
  const categoryName = CATEGORY_NAMES[category] || category;
  const excerpt =
    String(rawData.excerpt || "").trim() ||
    baseMarkdown.replace(/[#*`>\-_]/g, "").trim().slice(0, 180) + "...";
  const tags = normalizeTags(rawData.tags);
  const uncertainClaims = normalizeUncertainClaims(rawData.uncertain_claims);
  const readingTime = estimateReadingTime(baseMarkdown, rawData.reading_time);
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
    sources,
    uncertain_claims: uncertainClaims,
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
      return `${TAMIL_SYSTEM_INSTRUCTION}\n\nAdditional site-specific guidance (never override the strict factuality rules above): ${extra.trim()}`;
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
  if (error instanceof GenerationHttpError) {
    return {
      status: error.status,
      message: error.message,
    };
  }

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
 * Checks for duplicate topics, researches with Google Search grounding, then writes
 * a fact-grounded Tamil article in JSON format and optionally saves it as a draft.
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

    // Step 1: Duplicate check across all statuses (including drafts)
    await ensureNotDuplicateTopic(topic);

    const catName = CATEGORY_NAMES[category] || "பொது அறிவியல் மற்றும் வரலாறு";
    const systemInstruction = await resolveSystemInstruction();
    const ai = getGeminiClient();

    // Step 2: Fact-grounded research using Google Search
    const research = await researchTopic(ai, topic);

    // Step 3: Write structured Tamil article using ONLY the research notes
    const prompt = buildArticlePrompt(topic, catName, research.notes, customInstructions);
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
    const payload = buildGeneratedArticlePayload(parsed, category, "draft", research.sources);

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
 * Validates duplicates, performs Google Search research, then streams Gemini article
 * generation progress via SSE and emits the final validated JSON payload.
 */
export async function handleGenerateArticleStream(req: express.Request, res: express.Response) {
  const { topic, category, customInstructions, saveAsDraft } = req.body || {};

  if (!topic || typeof topic !== "string" || !topic.trim()) {
    return res.status(400).json({ error: "தலைப்பு (Topic) அவசியமானது." });
  }
  if (!category || typeof category !== "string" || !category.trim()) {
    return res.status(400).json({ error: "பிரிவு (Category) அவசியமானது." });
  }

  // Step 1: Duplicate check before starting SSE stream so HTTP 409 is returned cleanly
  try {
    await ensureNotDuplicateTopic(topic);
  } catch (error: any) {
    const { status, message } = formatGenerationError(error);
    return res.status(status).json({ error: message });
  }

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
    const catName = CATEGORY_NAMES[category] || "பொது அறிவியல் மற்றும் வரலாறு";
    const systemInstruction = await resolveSystemInstruction();
    const ai = getGeminiClient();

    // Step 2: Grounded research step
    sendEvent({ type: "start", message: "ஆதாரங்களைத் தேடுகிறது..." });
    const research = await researchTopic(ai, topic);

    if (clientClosed) {
      return res.end();
    }

    // Step 3: Stream article writing step using ONLY the research notes
    const prompt = buildArticlePrompt(topic, catName, research.notes, customInstructions);
    sendEvent({ type: "start", message: "ஆய்வுக் கட்டுரை எழுதப்படுகிறது..." });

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
    const payload = buildGeneratedArticlePayload(parsed, category, "draft", research.sources);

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
    const { status, message } = formatGenerationError(error);
    sendEvent({ type: "error", status, error: message });
    return res.end();
  }
}
