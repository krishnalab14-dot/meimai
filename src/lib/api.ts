import { Article, CategoryId, ScheduledTopic, NewsletterSubscriber, CategoryInfo, AdminStats, SiteSettings } from '../types';

export interface FetchArticlesParams {
  category?: string;
  search?: string;
  page?: number;
  limit?: number;
  featured?: boolean;
  status?: 'all' | 'published' | 'draft' | string;
}

export interface FetchArticlesResponse {
  articles: Article[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GenerateArticleParams {
  topic: string;
  category: CategoryId;
  customInstructions?: string;
  saveAsDraft?: boolean;
  force?: boolean;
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
  status: 'draft' | 'published';
}

export interface GeneratedArticleSource {
  title: string;
  url: string;
}

export interface GeneratedArticleResult {
  title: string;
  content?: string;
  excerpt: string;
  content_markdown: string;
  tags: string[];
  reading_time: number;
  category?: string;
  categoryName?: string;
  suggestedThumbnail: string;
  suggestedImageKeyword: string;
  sources?: GeneratedArticleSource[];
  uncertain_claims?: string[];
  metadata?: GeneratedArticleMetadata;
  draft?: Article;
  article?: Article;
}

export interface AdminLoginResponse {
  success: boolean;
  token?: string;
  message: string;
}

export interface AdminSessionResponse {
  isAdmin: boolean;
}

export class ApiError extends Error {
  status: number;
  data?: any;

  constructor(message: string, status: number = 500, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

const ADMIN_TOKEN_KEY = 'meimai_admin_token_v1';

export function getStoredAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveStoredAdminToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch (err) {
    console.error('Failed to save admin token:', err);
  }
}

/**
 * Core API Client with unified error interception and parsing
 */
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredAdminToken();
  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}`, 'x-admin-token': token } : {}),
    ...(options.headers as Record<string, string>),
  };

  const config: RequestInit = {
    ...options,
    credentials: options.credentials || 'include',
    headers: defaultHeaders,
  };

  try {
    const response = await fetch(endpoint, config);

    // Handle 204 No Content
    if (response.status === 204) {
      return {} as T;
    }

    let responseData: any = null;
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      responseData = await response.json().catch(() => null);
    } else {
      responseData = await response.text().catch(() => null);
    }

    if (!response.ok) {
      let errorMessage = 'கோரிக்கையை நிறைவேற்ற முடியவில்லை (Request failed).';
      
      if (typeof responseData === 'object' && responseData !== null && responseData.error) {
        errorMessage = responseData.error;
      } else if (response.status === 401) {
        errorMessage = 'அனுமதி மறுக்கப்பட்டது. தயவுசெய்து நிர்வாகியாக உள்நுழையவும் (Unauthorized).';
      } else if (response.status === 404) {
        errorMessage = 'கோரப்பட்ட தகவல் கிடைக்கவில்லை (Resource not found).';
      } else if (response.status === 500) {
        errorMessage = 'சேவையகத்தில் பிழை ஏற்பட்டுள்ளது (Internal server error).';
      } else if (response.statusText) {
        errorMessage = response.statusText;
      }

      throw new ApiError(errorMessage, response.status, responseData);
    }

    return responseData as T;
  } catch (error: any) {
    if (error instanceof ApiError) {
      throw error;
    }
    // Network or connection errors
    throw new ApiError(
      error.message || 'இணைப்பில் பிழை ஏற்பட்டது. இணைய இணைப்பை சரிபார்க்கவும் (Network error).',
      0,
      error
    );
  }
}

// ----------------------------------------------------
// Article API Endpoints
// ----------------------------------------------------

export async function fetchArticles(params: FetchArticlesParams = {}): Promise<FetchArticlesResponse> {
  const query = new URLSearchParams();
  if (params.category && params.category !== 'all') {
    query.set('category', params.category);
  }
  if (params.search && params.search.trim()) {
    query.set('search', params.search.trim());
  }
  if (params.page) {
    query.set('page', String(params.page));
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }
  if (params.featured) {
    query.set('featured', 'true');
  }
  if (params.status) {
    query.set('status', params.status);
  }

  const queryString = query.toString() ? `?${query.toString()}` : '';
  return request<FetchArticlesResponse>(`/api/articles${queryString}`, { method: 'GET' });
}

export async function fetchArticleByIdOrSlug(idOrSlug: string): Promise<Article> {
  return request<Article>(`/api/articles/${encodeURIComponent(idOrSlug)}`, { method: 'GET' });
}

export async function createArticleApi(article: Partial<Article>): Promise<Article> {
  const res = await request<{ success: boolean; article: Article }>('/api/articles', {
    method: 'POST',
    body: JSON.stringify(article),
  });
  return res.article;
}

export async function updateArticleApi(id: string, updates: Partial<Article>): Promise<Article> {
  const res = await request<{ success: boolean; article: Article }>(`/api/articles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  return res.article;
}

export async function deleteArticleApi(id: string): Promise<{ success: boolean; id: string }> {
  return request<{ success: boolean; id: string }>(`/api/articles/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function likeArticle(id: string, action: 'increment' | 'decrement' = 'increment'): Promise<{ success: boolean; likes: number }> {
  return request<{ success: boolean; likes: number }>(`/api/articles/${encodeURIComponent(id)}/like`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

// Alias for compatibility
export const likeArticleApi = likeArticle;

export async function viewArticle(id: string): Promise<{ success: boolean; views: number }> {
  return request<{ success: boolean; views: number }>(`/api/articles/${encodeURIComponent(id)}/view`, {
    method: 'POST',
  });
}

// Alias for compatibility
export const viewArticleApi = viewArticle;

export async function resetArticlesApi(): Promise<{ success: boolean; articles: Article[] }> {
  return request<{ success: boolean; articles: Article[] }>('/api/articles/reset', {
    method: 'POST',
  });
}

// ----------------------------------------------------
// AI Generation API Endpoints
// ----------------------------------------------------

function normalizeGeneratedResult(raw: any): GeneratedArticleResult {
  const contentMarkdown = String(raw?.content_markdown || raw?.content || '').trim();
  const title = String(raw?.title || '').trim();
  const meta = raw?.metadata || {};
  const tags = Array.isArray(raw?.tags)
    ? raw.tags
    : Array.isArray(meta.tags)
    ? meta.tags
    : [];

  const sources: GeneratedArticleSource[] = Array.isArray(raw?.sources)
    ? raw.sources
        .filter((s: any) => s && (typeof s.title === 'string' || typeof s.url === 'string' || typeof s.uri === 'string'))
        .map((s: any) => ({
          title: String(s.title || s.url || s.uri || '').trim(),
          url: String(s.url || s.uri || '').trim(),
        }))
        .filter((s: GeneratedArticleSource) => Boolean(s.title || s.url))
    : [];

  const uncertainClaims: string[] = Array.isArray(raw?.uncertain_claims)
    ? raw.uncertain_claims
        .map((claim: any) => String(claim || '').trim())
        .filter(Boolean)
    : [];

  return {
    title,
    content: contentMarkdown,
    content_markdown: contentMarkdown,
    excerpt: String(raw?.excerpt || meta.excerpt || '').trim(),
    tags,
    reading_time: Number(raw?.reading_time || meta.reading_time) || 5,
    category: raw?.category || meta.category,
    categoryName: raw?.categoryName || meta.categoryName,
    suggestedThumbnail: raw?.suggestedThumbnail || meta.suggestedThumbnail || '',
    suggestedImageKeyword: raw?.suggestedImageKeyword || meta.suggestedImageKeyword || 'history',
    sources,
    uncertain_claims: uncertainClaims,
    metadata: raw?.metadata,
    draft: raw?.draft,
    article: raw?.article,
  };
}

export async function generateArticleWithAI(params: GenerateArticleParams): Promise<GeneratedArticleResult> {
  const raw = await request<GeneratedArticleResult>('/api/generate-article', {
    method: 'POST',
    body: JSON.stringify({
      topic: params.topic.trim(),
      category: params.category,
      customInstructions: params.customInstructions?.trim() || '',
      saveAsDraft: Boolean(params.saveAsDraft),
      force: Boolean(params.force),
    }),
  });
  return normalizeGeneratedResult(raw);
}

// Alias
export const generateArticleApi = generateArticleWithAI;

export interface GenerateStreamCallbacks {
  onStart?: (message: string) => void;
  onChunk?: (chunkText: string, accumulatedLength: number) => void;
  onComplete?: (article: GeneratedArticleResult) => void;
  onError?: (error: Error) => void;
}

export async function generateArticleStreamApi(
  params: GenerateArticleParams,
  callbacks: GenerateStreamCallbacks = {}
): Promise<GeneratedArticleResult> {
  const token = getStoredAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}`, 'x-admin-token': token } : {}),
  };

  const response = await fetch('/api/generate-article-stream', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      topic: params.topic.trim(),
      category: params.category,
      customInstructions: params.customInstructions?.trim() || '',
      saveAsDraft: Boolean(params.saveAsDraft),
      force: Boolean(params.force),
    }),
  });

  if (!response.ok) {
    let errorText = 'கட்டுரை உருவாக்கம் தோல்வியடைந்தது.';
    try {
      const errJson = await response.json();
      errorText = errJson.error || errorText;
    } catch {
      errorText = response.statusText || errorText;
    }
    const err = new ApiError(errorText, response.status);
    callbacks.onError?.(err);
    throw err;
  }

  if (!response.body) {
    const err = new ApiError('No response body available for stream', response.status);
    callbacks.onError?.(err);
    throw err;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let completedArticle: GeneratedArticleResult | null = null;
  let errorEmitted = false;

  const processSseLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed || !trimmed.startsWith('data:')) return;
    const jsonStr = trimmed.slice(5).trim();
    if (!jsonStr) return;

    let event: any;
    try {
      event = JSON.parse(jsonStr);
    } catch (parseErr) {
      console.warn('Failed to parse SSE line:', jsonStr, parseErr);
      return;
    }

    if (event.type === 'start') {
      callbacks.onStart?.(event.message || '');
    } else if (event.type === 'chunk') {
      callbacks.onChunk?.(event.text || '', event.accumulatedLength || 0);
    } else if (event.type === 'complete' && event.data) {
      completedArticle = normalizeGeneratedResult(event.data);
      callbacks.onComplete?.(completedArticle);
    } else if (event.type === 'error') {
      const err = new ApiError(event.error || 'Unknown streaming error', Number(event.status) || 500);
      errorEmitted = true;
      callbacks.onError?.(err);
      throw err;
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        processSseLine(line);
      }
    }

    // Flush any remaining UTF-8 bytes and trailing SSE lines without a final newline
    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        processSseLine(line);
      }
    }

    if (!completedArticle) {
      throw new ApiError('AI உருவாக்கம் முழுமையடையாமல் முடிந்தது.');
    }
    return completedArticle;
  } catch (err: any) {
    if (!errorEmitted) {
      callbacks.onError?.(err);
    }
    throw err;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader already released
    }
  }
}


// ----------------------------------------------------
// Admin Auth API Endpoints
// ----------------------------------------------------

export async function adminLogin(password: string): Promise<AdminLoginResponse> {
  const res = await request<AdminLoginResponse>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  if (res?.success && res?.token) {
    saveStoredAdminToken(res.token);
  }
  return res;
}

export async function adminLogout(): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>('/api/admin/logout', {
    method: 'POST',
  });
}

export async function checkAdminSession(): Promise<AdminSessionResponse> {
  return request<AdminSessionResponse>('/api/admin/session', {
    method: 'GET',
  });
}

// ----------------------------------------------------
// Bookmarks Storage & Helpers
// ----------------------------------------------------

const BOOKMARKS_STORAGE_KEY = 'meimai_bookmarked_ids_v1';
const LIKES_STORAGE_KEY = 'meimai_liked_ids_v1';

export function getStoredBookmarks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveStoredBookmarks(bookmarks: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarks));
  } catch (err) {
    console.error('Failed to save bookmarks:', err);
  }
}

export function saveBookmark(articleId: string): string[] {
  const current = getStoredBookmarks();
  const updated = current.includes(articleId)
    ? current.filter(id => id !== articleId)
    : [...current, articleId];
  saveStoredBookmarks(updated);
  return updated;
}

export function getStoredLikes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const data = localStorage.getItem(LIKES_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveStoredLikes(likes: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(likes));
  } catch (err) {
    console.error('Failed to save likes:', err);
  }
}

// ----------------------------------------------------
// Scheduled Topics API Endpoints
// ----------------------------------------------------

export async function fetchScheduledTopicsApi(): Promise<ScheduledTopic[]> {
  const data = await request<{ topics: ScheduledTopic[] }>('/api/scheduled', { method: 'GET' });
  return data.topics || [];
}

export async function saveScheduledTopicApi(topic: Partial<ScheduledTopic>): Promise<void> {
  await request<void>('/api/scheduled', {
    method: 'POST',
    body: JSON.stringify(topic),
  });
}

export async function deleteScheduledTopicApi(id: string): Promise<void> {
  await request<void>(`/api/scheduled/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ----------------------------------------------------
// Newsletter API Endpoints
// ----------------------------------------------------

export async function fetchNewsletterCountApi(): Promise<{ total: number }> {
  return request<{ total: number }>('/api/newsletter/count', { method: 'GET' });
}

export async function fetchNewsletterSubscribersApi(): Promise<{ subscribers: NewsletterSubscriber[]; total: number }> {
  return request<{ subscribers: NewsletterSubscriber[]; total: number }>('/api/newsletter', { method: 'GET' });
}

export async function subscribeNewsletterApi(email: string): Promise<{ success: boolean; alreadySubscribed: boolean; message: string }> {
  return request<{ success: boolean; alreadySubscribed: boolean; message: string }>('/api/newsletter', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function deleteSubscriberApi(email: string): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>(`/api/newsletter/${encodeURIComponent(email)}`, {
    method: 'DELETE',
  });
}

// ----------------------------------------------------
// Categories API Endpoints
// ----------------------------------------------------

export async function fetchCategoriesApi(): Promise<CategoryInfo[]> {
  const res = await request<{ categories: CategoryInfo[] }>('/api/categories', { method: 'GET' });
  return res.categories || [];
}

export async function createCategoryApi(category: Partial<CategoryInfo>): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>('/api/categories', {
    method: 'POST',
    body: JSON.stringify(category),
  });
}

export async function updateCategoryApi(id: string, updates: Partial<CategoryInfo>): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>(`/api/categories/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

export async function deleteCategoryApi(id: string): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>(`/api/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ----------------------------------------------------
// Admin Stats & Settings API Endpoints
// ----------------------------------------------------

export async function fetchAdminStatsApi(): Promise<AdminStats> {
  return request<AdminStats>('/api/admin/stats', { method: 'GET' });
}

export async function fetchAdminSettingsApi(): Promise<{ settings: SiteSettings }> {
  return request<{ settings: SiteSettings }>('/api/admin/settings', { method: 'GET' });
}

export async function updateAdminSettingsApi(settings: Partial<SiteSettings>): Promise<{ success: boolean; settings: SiteSettings; message: string }> {
  return request<{ success: boolean; settings: SiteSettings; message: string }>('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function changeAdminPasswordApi(currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> {
  return request<{ success: boolean; message: string }>('/api/admin/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

// ----------------------------------------------------
// Admin Cover Image Upload & Link Validation Endpoints
// ----------------------------------------------------

export interface ValidateImageUrlResponse {
  success: boolean;
  url: string;
  contentType?: string;
  size?: number;
}

export async function validateImageUrlApi(url: string): Promise<ValidateImageUrlResponse> {
  return request<ValidateImageUrlResponse>('/api/admin/validate-image-url', {
    method: 'POST',
    body: JSON.stringify({ url }),
  });
}

export interface UploadAdminImageResponse {
  success: boolean;
  url: string;
  path: string;
  mime: string;
  size: number;
}

export async function uploadAdminImageApi(
  blob: Blob,
  filename: string = 'cover.webp'
): Promise<UploadAdminImageResponse> {
  const token = getStoredAdminToken();
  const formData = new FormData();
  formData.append('file', blob, filename);

  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-admin-token'] = token;
  }

  let response: Response;
  try {
    response = await fetch('/api/admin/upload-image', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });
  } catch (err: any) {
    throw new ApiError(
      'சேவையகத்துடன் இணைக்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்க்கவும்.',
      0,
      err
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => '');

  if (!response.ok) {
    const errorMsg =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      `படப் பதிவேற்றத்தில் பிழை ஏற்பட்டது (${response.status}).`;
    throw new ApiError(errorMsg, response.status, data);
  }

  return data as UploadAdminImageResponse;
}


