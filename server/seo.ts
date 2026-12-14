import express from "express";
import { Article, CategoryInfo } from "../src/types";

const DEFAULT_TITLE = "மெய்மை | தமிழ் வரலாறு, மர்மங்கள் & அறிவியல் தளம்";
const DEFAULT_DESCRIPTION = "தீர்க்கப்படாத மர்மங்கள், மறைக்கப்பட்ட வரலாறு, விண்வெளி & அறிவியல், ஆச்சரியமூட்டும் உண்மைகள் நிறைந்த தமிழ் தானியங்கி ஆய்விதழ்.";
const DEFAULT_IMAGE_PATH = "/og-image.png";
const SITE_NAME = "மெய்மை (Meimai)";

function isRealArticleThumbnail(url?: string | null): boolean {
  const trimmed = (url || "").trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    return parsed.hostname.toLowerCase() !== "images.unsplash.com";
  } catch {
    return false;
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function getBaseUrl(req: express.Request): string {
  const configuredUrl = process.env.APP_URL?.trim();
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }
  const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000";
  return `${protocol}://${host}`;
}

export function generateArticleMeta(article: Article, req: express.Request) {
  const baseUrl = getBaseUrl(req);
  const defaultOgImage = `${baseUrl}${DEFAULT_IMAGE_PATH}`;
  const publisherLogoUrl = `${baseUrl}/apple-touch-icon.png`;
  const articleUrl = `${baseUrl}/article/${article.slug || article.id}`;
  const title = escapeHtml(`${article.title} - மெய்மை`);
  const description = escapeHtml(article.excerpt || DEFAULT_DESCRIPTION);
  const resolvedImage = isRealArticleThumbnail(article.thumbnail) ? article.thumbnail : defaultOgImage;
  const imageUrl = escapeHtml(resolvedImage);
  const authorName = escapeHtml(article.author?.name || "மெய்மை ஆசிரியர் குழு");
  const authorRole = escapeHtml(article.author?.role || "ஆராய்ச்சியாளர்");
  const categoryName = escapeHtml(article.categoryName || "பொது");

  const tagsHtml = (article.tags || [])
    .map(t => `<meta property="article:tag" content="${escapeHtml(t)}">`)
    .join("\n    ");

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": article.title,
    "description": article.excerpt,
    "image": [resolvedImage],
    "datePublished": article.published_date,
    "dateModified": article.published_date,
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": articleUrl
    },
    "author": {
      "@type": "Person",
      "name": article.author?.name || "மெய்மை ஆசிரியர் குழு",
      "jobTitle": article.author?.role || "ஆராய்ச்சியாளர்"
    },
    "publisher": {
      "@type": "Organization",
      "name": SITE_NAME,
      "logo": {
        "@type": "ImageObject",
        "url": publisherLogoUrl
      }
    },
    "inLanguage": "ta",
    "articleSection": article.categoryName,
    "keywords": (article.tags || []).join(", "),
    "wordCount": article.content_markdown ? article.content_markdown.split(/\s+/).length : 500,
    "timeRequired": `PT${article.reading_time || 5}M`
  };

  const metaTagsHtml = `
    <!-- Primary Meta Tags -->
    <title>${title}</title>
    <meta name="description" content="${description}">
    <link rel="canonical" href="${articleUrl}">

    <!-- Open Graph / Facebook / WhatsApp -->
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:type" content="article">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${articleUrl}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:image:secure_url" content="${imageUrl}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${title}">
    <meta property="og:locale" content="ta_IN">
    <meta property="article:published_time" content="${escapeHtml(article.published_date)}">
    <meta property="article:section" content="${categoryName}">
    <meta property="article:author" content="${authorName}">
    ${tagsHtml}

    <!-- Twitter Cards -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@meimaiblog">
    <meta name="twitter:creator" content="@meimaiblog">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${imageUrl}">
    <meta name="twitter:image:alt" content="${title}">

    <!-- JSON-LD Structured Data -->
    <script type="application/ld+json">
      ${JSON.stringify(structuredData)}
    </script>
  `.trim();

  // Accessible semantic fallback HTML for search engine bots / crawlers
  const crawlerFallbackHtml = `
    <article style="max-width: 800px; margin: 0 auto; padding: 24px; font-family: sans-serif; line-height: 1.8;">
      <header>
        <span style="display:inline-block; padding: 4px 10px; background: #FEF3C7; color: #92400E; border-radius: 4px; font-size: 12px; font-weight: bold;">
          ${categoryName}
        </span>
        <h1 style="font-size: 28px; margin: 12px 0; color: #1C1917;">${escapeHtml(article.title)}</h1>
        <p style="color: #78716C; font-size: 14px;">
          எழுதியவர்: <strong>${authorName}</strong> (${authorRole}) | வெளியீடு: ${escapeHtml(article.published_date)} | வாசிக்கும் நேரம்: ${article.reading_time} நிமிடங்கள்
        </p>
      </header>
      <div style="margin: 20px 0;">
        <img src="${imageUrl}" alt="${title}" style="width: 100%; max-height: 420px; object-fit: cover; border-radius: 12px;" />
      </div>
      <p style="font-size: 18px; font-weight: 500; color: #44403C; border-left: 4px solid #D97706; padding-left: 12px; margin: 16px 0;">
        ${description}
      </p>
      <section style="color: #292524; font-size: 16px;">
        ${escapeHtml(article.content_markdown)}
      </section>
      <footer style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #E7E5E4; font-size: 13px; color: #78716C;">
        குறிச்சொற்கள்: ${(article.tags || []).map(t => escapeHtml(t)).join(", ")}
      </footer>
    </article>
  `.trim();

  return { metaTagsHtml, crawlerFallbackHtml, title, description, imageUrl, structuredData };
}

export function generateCategoryMeta(category: CategoryInfo, req: express.Request) {
  const baseUrl = getBaseUrl(req);
  const categoryUrl = `${baseUrl}/category/${category.id}`;
  const title = escapeHtml(`${category.name} (${category.englishName}) - கட்டுரைகள் | மெய்மை`);
  const description = escapeHtml(category.description || DEFAULT_DESCRIPTION);
  const imageUrl = escapeHtml(`${baseUrl}${DEFAULT_IMAGE_PATH}`);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": category.name,
    "description": category.description,
    "url": categoryUrl,
    "inLanguage": "ta",
    "isPartOf": {
      "@type": "WebSite",
      "name": SITE_NAME,
      "url": baseUrl
    }
  };

  const metaTagsHtml = `
    <!-- Primary Meta Tags -->
    <title>${title}</title>
    <meta name="description" content="${description}">
    <link rel="canonical" href="${categoryUrl}">

    <!-- Open Graph / Facebook / WhatsApp -->
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${categoryUrl}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:image:secure_url" content="${imageUrl}">
    <meta property="og:locale" content="ta_IN">

    <!-- Twitter Cards -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@meimaiblog">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${imageUrl}">

    <!-- JSON-LD Structured Data -->
    <script type="application/ld+json">
      ${JSON.stringify(structuredData)}
    </script>
  `.trim();

  return { metaTagsHtml, title, description, imageUrl, structuredData };
}

export function generateDefaultMeta(req: express.Request) {
  const baseUrl = getBaseUrl(req);
  const title = escapeHtml(DEFAULT_TITLE);
  const description = escapeHtml(DEFAULT_DESCRIPTION);
  const imageUrl = escapeHtml(`${baseUrl}${DEFAULT_IMAGE_PATH}`);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "மெய்மை",
    "alternateName": "Meimai Tamil Blog",
    "url": baseUrl,
    "description": DEFAULT_DESCRIPTION,
    "inLanguage": "ta",
    "potentialAction": {
      "@type": "SearchAction",
      "target": `${baseUrl}/?search={search_term_string}`,
      "query-input": "required name=search_term_string"
    }
  };

  const metaTagsHtml = `
    <!-- Primary Meta Tags -->
    <title>${title}</title>
    <meta name="description" content="${description}">
    <link rel="canonical" href="${baseUrl}">

    <!-- Open Graph / Facebook / WhatsApp -->
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${baseUrl}">
    <meta property="og:image" content="${imageUrl}">
    <meta property="og:image:secure_url" content="${imageUrl}">
    <meta property="og:locale" content="ta_IN">

    <!-- Twitter Cards -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@meimaiblog">
    <meta name="twitter:title" content="${title}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${imageUrl}">

    <!-- JSON-LD Structured Data -->
    <script type="application/ld+json">
      ${JSON.stringify(structuredData)}
    </script>
  `.trim();

  return { metaTagsHtml, title, description, imageUrl, structuredData };
}

export function injectTagsIntoHtml(
  templateHtml: string, 
  metaTagsHtml: string, 
  bodyFallbackHtml: string = ""
): string {
  let html = templateHtml;

  // Remove existing static title, description, canonical, OpenGraph, and Twitter tags to avoid duplicates
  html = html.replace(/<title>.*?<\/title>/gi, "");
  html = html.replace(/<meta\s+name=["']description["'][^>]*>/gi, "");
  html = html.replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, "");
  html = html.replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, "");
  html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");

  // Insert our rich meta tags inside <head>
  if (html.includes("</head>")) {
    html = html.replace("</head>", `  ${metaTagsHtml}\n  </head>`);
  } else {
    html = `${metaTagsHtml}\n${html}`;
  }

  // Inject crawler body fallback inside <div id="root"> if provided
  if (bodyFallbackHtml && html.includes('<div id="root"></div>')) {
    html = html.replace(
      '<div id="root"></div>',
      `<div id="root">${bodyFallbackHtml}</div>`
    );
  }

  return html;
}
