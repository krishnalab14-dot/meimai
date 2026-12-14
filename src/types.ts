export type CategoryId = string;

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  englishName: string;
  description: string;
  badgeClass?: string;
  themeColor?: string;
  accentColor?: string;
  iconName?: string;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  category: CategoryId;
  categoryName: string;
  excerpt: string;
  content_markdown: string;
  tags: string[];
  thumbnail: string;
  thumbnail_credit?: string | null;
  published_date: string;
  reading_time: number;
  views: number;
  likes: number;
  featured?: boolean;
  status?: 'published' | 'draft';
  author: {
    name: string;
    role: string;
    avatar: string;
  };
}

export interface ScheduledTopic {
  id: string;
  topic: string;
  category: CategoryId;
  status: 'queued' | 'generating' | 'published' | 'failed' | 'completed';
  scheduledTime: string;
  createdAt: string;
  error?: string;
  articleId?: string;
}

export interface GenerationRequest {
  topic: string;
  category: CategoryId;
  customInstructions?: string;
  imageKeyword?: string;
}

export interface GenerationResponse {
  title: string;
  excerpt: string;
  content_markdown: string;
  tags: string[];
  suggestedThumbnail: string;
  reading_time: number;
}

export interface NewsletterSubscriber {
  email: string;
  subscribedAt: string;
}

export interface AdminStats {
  totalArticles: number;
  publishedArticles: number;
  draftArticles: number;
  totalViews: number;
  totalLikes: number;
  totalSubscribers: number;
  totalScheduled: number;
  categoryCounts: Record<string, number>;
  recentArticles: Article[];
  recentSubscribers: NewsletterSubscriber[];
}

export interface SiteSettings {
  siteTitle?: string;
  site_title?: string;
  siteTagline?: string;
  site_tagline?: string;
  siteDescription?: string;
  site_description?: string;
  defaultAuthorName?: string;
  default_author_name?: string;
  defaultAuthorRole?: string;
  default_author_role?: string;
  defaultAuthorAvatar?: string;
  default_author_avatar?: string;
  articlesPerPage?: number | string;
  articles_per_page?: number | string;
  systemPromptInstructions?: string;
  system_prompt_instructions?: string;
  contactEmail?: string;
  contact_email?: string;
  [key: string]: any;
}

