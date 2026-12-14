import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
import type { Request, Response, NextFunction } from "express";
import multer from "multer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "../db";

export const ARTICLE_IMAGES_BUCKET = "article-images";
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_LINK_BYTES = 5 * 1024 * 1024; // 5 MB
export const LINK_CHECK_TIMEOUT_MS = 5000; // 5 seconds
const MAX_REDIRECTS = 3;

let bucketEnsured = false;

export interface DetectedImageType {
  mime: "image/webp" | "image/jpeg" | "image/png";
  ext: "webp" | "jpg" | "png";
}

/**
 * Verifies real image format via file header magic bytes (not file extension or MIME header).
 * Accepts ONLY WebP, JPEG, and PNG. Rejects SVG, GIF, HTML, and all other payloads.
 */
export function detectImageMagicBytes(buffer: Buffer): DetectedImageType | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // WebP: "RIFF" (0..3) + 4-byte file size + "WEBP" (8..11)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  return null;
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to a private, loopback, link-local,
 * carrier-grade NAT, multicast, or reserved network range.
 */
function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  const version = net.isIP(normalized);

  if (version === 4) {
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (version === 6) {
    // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIp(mapped);
      }
    }
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // fc00::/7 ULA
    if (
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb")
    ) {
      return true; // fe80::/10 link-local
    }
    if (normalized.startsWith("ff")) return true; // multicast
    return false;
  }

  return true;
}

/**
 * Validates that a URL uses https:// and resolves only to public Internet IP addresses.
 */
async function assertSafeHttpsPublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("சரியான HTTPS பட இணைப்பை உள்ளிடவும்.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("HTTPS பட இணைப்புகள் மட்டுமே அனுமதிக்கப்படும்.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("பட இணைப்பில் பயனர் தகவல்கள் இருக்கக் கூடாது.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal"
  ) {
    throw new Error("இந்த பட இணைப்பு அனுமதிக்கப்படவில்லை.");
  }

  const strippedHost = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  if (net.isIP(strippedHost)) {
    if (isPrivateOrReservedIp(strippedHost)) {
      throw new Error("இந்த பட இணைப்பு அனுமதிக்கப்படவில்லை.");
    }
    return parsed;
  }

  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(strippedHost, { all: true });
  } catch {
    throw new Error("பட இணைப்பின் தளத்தைத் தொடர்புகொள்ள முடியவில்லை.");
  }

  if (!addresses || addresses.length === 0) {
    throw new Error("பட இணைப்பின் தளத்தைத் தொடர்புகொள்ள முடியவில்லை.");
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error("இந்த பட இணைப்பு அனுமதிக்கப்படவில்லை.");
    }
  }

  return parsed;
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  method: "HEAD" | "GET",
  signal: AbortSignal
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeHttpsPublicUrl(currentUrl);
    const res = await fetch(currentUrl, {
      method,
      redirect: "manual",
      signal,
      headers: {
        "User-Agent": "MeimaiBlog/1.0 (ImageValidator)",
        Accept: "image/*,*/*;q=0.8",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) {
        throw new Error("பட இணைப்பு தவறான திசைதிருப்பலைக் கொண்டுள்ளது.");
      }
      if (hop === MAX_REDIRECTS) {
        throw new Error("பட இணைப்பில் அதிக திசைதிருப்பல்கள் உள்ளன.");
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    return res;
  }

  throw new Error("பட இணைப்பை சரிபார்க்க முடியவில்லை.");
}

export interface ValidateImageUrlResult {
  ok: boolean;
  url?: string;
  contentType?: string;
  size?: number;
  error?: string;
}

/**
 * Validates an external https:// image URL within a 5-second timeout:
 * - Must use https:// and resolve to public IPs only
 * - Content-Type must start with image/
 * - Size must be <= 5 MB
 */
export async function validateImageUrl(rawUrl: string): Promise<ValidateImageUrlResult> {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    return { ok: false, error: "பட இணைப்பை உள்ளிடவும்." };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), LINK_CHECK_TIMEOUT_MS);

  try {
    await assertSafeHttpsPublicUrl(trimmed);

    let res = await fetchWithSafeRedirects(trimmed, "HEAD", controller.signal);

    // Some CDNs block HEAD (405/403/501) or omit Content-Type/Content-Length on HEAD
    const headContentType = (res.headers.get("content-type") || "").trim().toLowerCase();
    const headContentLengthRaw = res.headers.get("content-length");
    const needsGetFallback =
      res.status === 405 ||
      res.status === 403 ||
      res.status === 501 ||
      (res.ok && (!headContentType || !headContentLengthRaw));

    if (needsGetFallback) {
      res = await fetchWithSafeRedirects(trimmed, "GET", controller.signal);
    }

    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        // Ignore stream cancel errors
      }
      return {
        ok: false,
        error: `பட இணைப்பை அணுக முடியவில்லை (HTTP ${res.status}).`,
      };
    }

    const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!contentType.startsWith("image/")) {
      try {
        await res.body?.cancel();
      } catch {
        // Ignore
      }
      return {
        ok: false,
        error: "இந்த இணைப்பு ஒரு படமாக இல்லை (Content-Type image/ ஆக இருக்க வேண்டும்).",
      };
    }

    const contentLengthHeader = res.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredSize = Number(contentLengthHeader);
      if (Number.isFinite(declaredSize) && declaredSize > MAX_LINK_BYTES) {
        try {
          await res.body?.cancel();
        } catch {
          // Ignore
        }
        return {
          ok: false,
          error: "படத்தின் அளவு 5 MB-க்கு மேல் உள்ளது. 5 MB அல்லது அதற்குக் குறைவான படத்தைப் பயன்படுத்தவும்.",
        };
      }
      try {
        await res.body?.cancel();
      } catch {
        // Ignore
      }
      return {
        ok: true,
        url: trimmed,
        contentType,
        size: Number.isFinite(declaredSize) ? declaredSize : undefined,
      };
    }

    // If Content-Length was omitted on a GET response, stream-count bytes up to 5 MB limit
    if (res.body) {
      const reader = res.body.getReader();
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_LINK_BYTES) {
            await reader.cancel();
            return {
              ok: false,
              error: "படத்தின் அளவு 5 MB-க்கு மேல் உள்ளது. 5 MB அல்லது அதற்குக் குறைவான படத்தைப் பயன்படுத்தவும்.",
            };
          }
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // Ignore
        }
      }
      return {
        ok: true,
        url: trimmed,
        contentType,
        size: totalBytes,
      };
    }

    return {
      ok: true,
      url: trimmed,
      contentType,
    };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      return {
        ok: false,
        error: "பட இணைப்பை சரிபார்க்க 5 வினாடிகளுக்கு மேல் ஆனது (Timeout). வேறு இணைப்பை முயற்சிக்கவும்.",
      };
    }
    return {
      ok: false,
      error: err?.message || "பட இணைப்பை சரிபார்க்க முடியவில்லை.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Ensures the public Supabase Storage bucket "article-images" exists (created with service role if missing).
 */
async function ensureArticleImagesBucket(supabase: SupabaseClient): Promise<void> {
  if (bucketEnsured) return;

  const { data: existing, error: getErr } = await supabase.storage.getBucket(ARTICLE_IMAGES_BUCKET);
  if (existing && !getErr) {
    bucketEnsured = true;
    return;
  }

  const { error: createErr } = await supabase.storage.createBucket(ARTICLE_IMAGES_BUCKET, {
    public: true,
    fileSizeLimit: MAX_UPLOAD_BYTES,
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
  });

  if (createErr && !/already\s*exists|duplicate/i.test(createErr.message || "")) {
    throw new Error(`Storage bucket creation failed: ${createErr.message}`);
  }

  bucketEnsured = true;
}

/**
 * Checks if a URL points to an object inside our Supabase Storage "article-images" bucket
 * and returns its safe relative storage path (e.g. "articles/2026/171234-abc.webp").
 */
export function extractArticleImageBucketPath(url?: string | null): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    if (supabaseUrl) {
      const expectedHost = new URL(supabaseUrl).hostname.toLowerCase();
      if (parsed.hostname.toLowerCase() !== expectedHost) {
        return null;
      }
    }

    const marker = `/storage/v1/object/public/${ARTICLE_IMAGES_BUCKET}/`;
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;

    const rawObjectPath = decodeURIComponent(parsed.pathname.slice(idx + marker.length));
    if (!rawObjectPath || rawObjectPath.includes("..") || rawObjectPath.startsWith("/")) {
      return null;
    }
    if (!rawObjectPath.startsWith("articles/")) {
      return null;
    }
    return rawObjectPath;
  } catch {
    return null;
  }
}

export function isOwnArticleImageUrl(url?: string | null): boolean {
  return extractArticleImageBucketPath(url) !== null;
}

export function isStockUnsplashUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    return new URL(url.trim()).hostname.toLowerCase() === "images.unsplash.com";
  } catch {
    return false;
  }
}

/**
 * Deletes an uploaded article cover image from the Supabase "article-images" bucket.
 * Safely ignores any failures (e.g., external URLs, missing files, or storage outages).
 */
export async function deleteArticleImageFromBucket(thumbnailUrl?: string | null): Promise<void> {
  try {
    const objectPath = extractArticleImageBucketPath(thumbnailUrl);
    if (!objectPath) return;

    const supabase = getSupabase();
    if (!supabase) return;

    await supabase.storage.from(ARTICLE_IMAGES_BUCKET).remove([objectPath]);
  } catch (err) {
    console.warn("[Storage] Ignored error while deleting article image:", err);
  }
}

// Multer memory storage middleware (max 2 MB, single file)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

export function uploadImageMiddleware(req: Request, res: Response, next: NextFunction) {
  upload.single("file")(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          error: "படத்தின் அளவு 2 MB-ஐ விட அதிகமாக இருக்கக் கூடாது.",
        });
      }
      return res.status(400).json({
        error: "படத்தைப் பதிவேற்றுவதில் பிழை ஏற்பட்டது.",
      });
    }
    return next();
  });
}

/**
 * POST /api/admin/upload-image
 * Validates image magic bytes (WebP / JPEG / PNG only), ensures Supabase Storage bucket exists,
 * uploads to articles/<yyyy>/<timestamp>-<random>.<ext>, and returns the public URL.
 */
export async function handleUploadImage(req: Request, res: Response) {
  try {
    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file || !file.buffer || file.buffer.length === 0) {
      return res.status(400).json({
        error: "பதிவேற்ற படக் கோப்பைத் தேர்ந்தெடுக்கவும்.",
      });
    }

    if (file.buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(400).json({
        error: "படத்தின் அளவு 2 MB-ஐ விட அதிகமாக இருக்கக் கூடாது.",
      });
    }

    const detected = detectImageMagicBytes(file.buffer);
    if (!detected) {
      return res.status(400).json({
        error: "JPG, PNG அல்லது WebP படங்கள் மட்டுமே அனுமதிக்கப்படும் (SVG மற்றும் GIF அனுமதிக்கப்படாது).",
      });
    }

    const supabase = getSupabase();
    if (!supabase) {
      return res.status(503).json({
        error: "பட சேமிப்பகம் (Supabase Storage) கட்டமைக்கப்படவில்லை.",
      });
    }

    await ensureArticleImagesBucket(supabase);

    const yyyy = new Date().getUTCFullYear();
    const timestamp = Date.now();
    const random = crypto.randomBytes(6).toString("hex");
    const objectPath = `articles/${yyyy}/${timestamp}-${random}.${detected.ext}`;

    const { error: uploadErr } = await supabase.storage
      .from(ARTICLE_IMAGES_BUCKET)
      .upload(objectPath, file.buffer, {
        contentType: detected.mime,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadErr) {
      console.error("[Storage] Upload error:", uploadErr);
      return res.status(500).json({
        error: "படத்தை சேமிப்பகத்தில் பதிவேற்ற முடியவில்லை.",
      });
    }

    const { data: publicUrlData } = supabase.storage
      .from(ARTICLE_IMAGES_BUCKET)
      .getPublicUrl(objectPath);

    return res.status(201).json({
      success: true,
      url: publicUrlData.publicUrl,
      path: objectPath,
      mime: detected.mime,
      size: file.buffer.length,
    });
  } catch (err: any) {
    console.error("[Storage] Unexpected upload error:", err);
    return res.status(500).json({
      error: "படப் பதிவேற்றத்தில் பிழை ஏற்பட்டது.",
    });
  }
}

/**
 * POST /api/admin/validate-image-url
 * Checks that an admin-provided external image URL is https://, public, returns image/* within 5s, and <= 5 MB.
 */
export async function handleValidateImageUrl(req: Request, res: Response) {
  try {
    const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    if (!rawUrl) {
      return res.status(400).json({ error: "பட இணைப்பை உள்ளிடவும்." });
    }

    if (isStockUnsplashUrl(rawUrl)) {
      return res.status(400).json({
        error: "Unsplash பட இணைப்புகள் தானியங்கி படமாகக் கருதப்பட்டு மாற்றப்படும். வேறு பட இணைப்பைப் பயன்படுத்தவும்.",
      });
    }

    const result = await validateImageUrl(rawUrl);
    if (!result.ok) {
      return res.status(400).json({ error: result.error || "பட இணைப்பு செல்லுபடியாகவில்லை." });
    }

    return res.json({
      success: true,
      url: result.url,
      contentType: result.contentType,
      size: result.size,
    });
  } catch (err: any) {
    console.error("[Image] URL validation error:", err);
    return res.status(500).json({ error: "பட இணைப்பை சரிபார்ப்பதில் பிழை ஏற்பட்டது." });
  }
}
