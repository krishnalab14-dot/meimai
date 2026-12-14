export interface WikipediaNote {
  title: string;
  lang: "en" | "ta";
  url: string;
  text: string;
}

const WIKIPEDIA_USER_AGENT = "MeimaiBlog/1.0 (Tamil history & science blog)";
const REQUEST_TIMEOUT_MS = 10000;
const MAX_CHARS_PER_PAGE = 12000;
const MAX_TOTAL_CHARS = 30000;
const RELEVANCE_SNIPPET_CHARS = 800;

const TOPIC_STOPWORDS = new Set([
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
  "ரகசியங்கள்",
  "கண்டுபிடிக்கப்பட்ட",
  "the",
  "and",
  "for",
  "with",
  "about",
  "from",
  "that",
  "this",
  "what",
  "why",
  "how",
  "lake",
  "river",
  "sea",
  "ocean",
  "facts",
  "fact",
  "mystery",
  "mysteries",
  "history",
  "science",
  "secret",
  "secrets",
  "hidden",
  "unsolved",
  "amazing",
  "story",
  "tamil",
  "india",
  "indian",
  "world",
  "ancient",
  "article",
]);

function buildWikipediaUrl(lang: "en" | "ta", title: string): string {
  const encodedTitle = encodeURIComponent(title.trim().replace(/\s+/g, "_"))
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");
  return `https://${lang}.wikipedia.org/wiki/${encodedTitle}`;
}

/**
 * Builds an ordered list of progressively shorter search queries:
 * 1. Full topic
 * 2. Part before the first ":" or "-"
 * 3. First 3 words
 * 4. First 2 words
 */
function buildSearchQueries(topic: string): string[] {
  const clean = topic.trim().replace(/\s+/g, " ");
  if (!clean) return [];

  const queries: string[] = [];
  const seen = new Set<string>();

  const addQuery = (raw: string) => {
    const trimmed = raw.trim().replace(/^[:\-]+|[:\-]+$/g, "").trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      queries.push(trimmed);
    }
  };

  // 1. Full topic
  addQuery(clean);

  // 2. Part before the first ":" or "-"
  const sepIndex = clean.search(/[:\-]/);
  if (sepIndex > 0) {
    addQuery(clean.slice(0, sepIndex));
  }

  // 3. First 3 words
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length > 3) {
    addQuery(words.slice(0, 3).join(" "));
  }

  // 4. First 2 words
  if (words.length > 2) {
    addQuery(words.slice(0, 2).join(" "));
  }

  return queries;
}

function extractMeaningfulTopicTokens(topic: string): string[] {
  const normalized = topic
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) return [];

  const tokens = normalized.split(" ").filter((token) => {
    if (token.length < 3) return false;
    // Skip pure numbers (e.g., 500, 2600, 10) which can match unrelated pages
    if (/^\d+$/.test(token)) return false;
    if (TOPIC_STOPWORDS.has(token)) return false;
    return true;
  });

  return Array.from(new Set(tokens));
}

function pageMatchesTopicTokens(title: string, text: string, tokens: string[]): boolean {
  if (tokens.length === 0) return false;
  const haystack = `${title} ${text.slice(0, RELEVANCE_SNIPPET_CHARS)}`.toLowerCase();

  for (const token of tokens) {
    if (/^[a-z0-9]+$/i.test(token)) {
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(haystack)) {
        return true;
      }
    } else if (haystack.includes(token)) {
      return true;
    }
  }

  return false;
}

async function searchWikipediaOnce(lang: "en" | "ta", query: string): Promise<string[]> {
  try {
    const searchUrl =
      `https://${lang}.wikipedia.org/w/api.php` +
      `?action=query&list=search&srsearch=${encodeURIComponent(query)}` +
      `&srlimit=3&format=json&formatversion=2`;

    const response = await fetch(searchUrl, {
      headers: {
        "User-Agent": WIKIPEDIA_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return [];
    }

    const data: any = await response.json();
    const results = data?.query?.search;
    if (!Array.isArray(results)) {
      return [];
    }

    return results
      .map((item: any) => (typeof item?.title === "string" ? item.title.trim() : ""))
      .filter(Boolean);
  } catch (err: any) {
    console.warn(`[Wikipedia] Search failed (${lang}, query="${query}"):`, err?.message || err);
    return [];
  }
}

async function searchWikipediaTitlesWithFallback(lang: "en" | "ta", queries: string[]): Promise<string[]> {
  for (const query of queries) {
    const results = await searchWikipediaOnce(lang, query);
    if (results.length > 0) {
      return results;
    }
  }
  return [];
}

async function fetchSingleWikipediaPage(
  lang: "en" | "ta",
  title: string
): Promise<{ title: string; text: string } | null> {
  try {
    const extractUrl =
      `https://${lang}.wikipedia.org/w/api.php` +
      `?action=query&prop=extracts&explaintext=1&exsectionformat=plain&redirects=1` +
      `&titles=${encodeURIComponent(title)}&format=json&formatversion=2`;

    const response = await fetch(extractUrl, {
      headers: {
        "User-Agent": WIKIPEDIA_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return null;
    }

    const data: any = await response.json();
    const pages = data?.query?.pages;
    if (!Array.isArray(pages) || pages.length === 0) {
      return null;
    }

    const page = pages[0];
    if (!page || page.missing) {
      return null;
    }

    const resolvedTitle = typeof page.title === "string" && page.title.trim() ? page.title.trim() : title;
    const rawExtract = typeof page.extract === "string" ? page.extract.trim() : "";
    if (!rawExtract) {
      return null;
    }

    return {
      title: resolvedTitle,
      text: rawExtract,
    };
  } catch (err: any) {
    console.warn(`[Wikipedia] Page extract failed (${lang}:${title}):`, err?.message || err);
    return null;
  }
}

/**
 * Searches both en.wikipedia.org and ta.wikipedia.org using fallback queries
 * (full topic, before ":" or "-", first 3 words, first 2 words),
 * picks top 2 results from English and top 1 from Tamil (skipping duplicates),
 * fetches full plain-text extracts one title per request, keeps the top page
 * per language and only keeps a second English page if relevant to the topic,
 * and enforces 12,000 chars per page / 30,000 chars total.
 * Never throws; returns [] on failure.
 */
export async function fetchWikipediaNotes(topic: string): Promise<WikipediaNote[]> {
  try {
    const cleanTopic = (topic || "").trim();
    if (!cleanTopic) return [];

    const queries = buildSearchQueries(cleanTopic);
    const topicTokens = extractMeaningfulTopicTokens(cleanTopic);

    const [enTitles, taTitles] = await Promise.all([
      searchWikipediaTitlesWithFallback("en", queries),
      searchWikipediaTitlesWithFallback("ta", queries),
    ]);

    const candidates: Array<{ lang: "en" | "ta"; title: string }> = [];
    const seenCandidateKeys = new Set<string>();

    const addCandidates = (lang: "en" | "ta", titles: string[], limit: number) => {
      let added = 0;
      for (const title of titles) {
        if (added >= limit) break;
        const normalizedTitle = title.trim().toLowerCase();
        if (!normalizedTitle) continue;
        const key = `${lang}:${normalizedTitle}`;
        if (seenCandidateKeys.has(key) || seenCandidateKeys.has(`any:${normalizedTitle}`)) {
          continue;
        }
        seenCandidateKeys.add(key);
        seenCandidateKeys.add(`any:${normalizedTitle}`);
        candidates.push({ lang, title });
        added++;
      }
    };

    // Take top 2 from en and top 1 from ta
    addCandidates("en", enTitles, 2);
    addCandidates("ta", taTitles, 1);

    if (candidates.length === 0) {
      return [];
    }

    // Fetch one title per request to ensure full plain-text extracts
    const notes: WikipediaNote[] = [];
    const seenResolvedKeys = new Set<string>();
    let enKeptCount = 0;
    let totalChars = 0;

    for (const candidate of candidates) {
      if (totalChars >= MAX_TOTAL_CHARS) break;

      const page = await fetchSingleWikipediaPage(candidate.lang, candidate.title);
      if (!page) continue;

      const resolvedKey = `${candidate.lang}:${page.title.toLowerCase()}`;
      if (seenResolvedKeys.has(resolvedKey)) continue;
      seenResolvedKeys.add(resolvedKey);

      // Always keep the top page per language; only keep a second English page if relevant
      if (candidate.lang === "en" && enKeptCount >= 1) {
        if (!pageMatchesTopicTokens(page.title, page.text, topicTokens)) {
          continue;
        }
      }

      const remainingBudget = MAX_TOTAL_CHARS - totalChars;
      const maxForPage = Math.min(MAX_CHARS_PER_PAGE, remainingBudget);
      const truncatedText = page.text.slice(0, maxForPage).trim();
      if (!truncatedText) continue;

      totalChars += truncatedText.length;
      if (candidate.lang === "en") {
        enKeptCount++;
      }

      notes.push({
        title: page.title,
        lang: candidate.lang,
        url: buildWikipediaUrl(candidate.lang, page.title),
        text: truncatedText,
      });
    }

    return notes;
  } catch (err: any) {
    console.warn("[Wikipedia] Unexpected error in fetchWikipediaNotes:", err?.message || err);
    return [];
  }
}
