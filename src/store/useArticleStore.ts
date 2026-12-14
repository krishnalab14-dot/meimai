import { create } from 'zustand';
import { Article, CategoryId } from '../types';
import { CATEGORIES } from '../data/categories';
import { 
  fetchArticles, 
  fetchArticleByIdOrSlug, 
  likeArticle as likeArticleApi, 
  viewArticle as viewArticleApi, 
  deleteArticleApi, 
  resetArticlesApi,
  getStoredBookmarks,
  saveStoredBookmarks,
  getStoredLikes,
  saveStoredLikes
} from '../lib/api';

interface ArticleState {
  articles: Article[];
  adminArticles: Article[];
  isAdminArticlesLoading: boolean;
  selectedArticle: Article | null;
  currentCategory: CategoryId | 'all';
  searchQuery: string;
  activeTag: string | null;
  currentPage: number;
  totalPages: number;
  totalArticles: number;
  itemsPerPage: number;
  isLoading: boolean;
  error: string | null;
  errorMessage: string | null;

  // User interactions
  bookmarkedIds: string[];
  likedIds: string[];

  // UI state
  isBookmarksModalOpen: boolean;
  showAdminPanel: boolean;

  // Actions
  fetchArticles: (showLoading?: boolean) => Promise<void>;
  fetchAdminArticles: (showLoading?: boolean) => Promise<void>;
  fetchArticlesList: (showLoading?: boolean) => Promise<void>;
  loadArticleByIdOrSlug: (idOrSlug: string) => Promise<Article | null>;
  setSelectedArticle: (article: Article | null) => void;
  setCurrentCategory: (category: CategoryId | 'all') => void;
  setSearchQuery: (query: string) => void;
  setActiveTag: (tag: string | null) => void;
  setCurrentPage: (page: number) => void;
  
  toggleBookmark: (articleId: string) => void;
  toggleLike: (articleId: string) => Promise<void>;
  recordView: (articleId: string) => Promise<void>;

  addArticle: (article: Article) => void;
  updateArticleInList: (article: Article) => void;
  removeArticle: (articleId: string) => Promise<boolean>;
  resetToDefaultArticles: () => Promise<boolean>;

  openBookmarksModal: () => void;
  closeBookmarksModal: () => void;
  setShowAdminPanel: (show: boolean) => void;
  handleRouteFromUrl: (pathOverride?: string) => Promise<void>;
}

export const useArticleStore = create<ArticleState>((set, get) => ({
  articles: [],
  adminArticles: [],
  isAdminArticlesLoading: false,
  selectedArticle: null,
  currentCategory: 'all',
  searchQuery: '',
  activeTag: null,
  currentPage: 1,
  totalPages: 1,
  totalArticles: 0,
  itemsPerPage: 6,
  isLoading: false,
  error: null,
  errorMessage: null,

  bookmarkedIds: getStoredBookmarks(),
  likedIds: getStoredLikes(),

  isBookmarksModalOpen: false,
  showAdminPanel: false,

  fetchArticles: async (showLoading = true) => {
    if (showLoading) set({ isLoading: true, error: null, errorMessage: null });
    try {
      const response = await fetchArticles();
      const loaded = response.articles || [];
      set({ 
        articles: loaded, 
        totalArticles: response.total || loaded.length,
        isLoading: false,
        error: null,
        errorMessage: null
      });
      await get().handleRouteFromUrl();
    } catch (err: any) {
      console.error('Error fetching articles:', err);
      const errMsg = err.message || 'கட்டுரைகளை ஏற்றுவதில் பிழை ஏற்பட்டது.';
      set({ 
        error: errMsg, 
        errorMessage: errMsg,
        isLoading: false 
      });
    }
  },

  fetchAdminArticles: async (showLoading = true) => {
    if (showLoading) set({ isAdminArticlesLoading: true });
    try {
      const response = await fetchArticles({ status: 'all', limit: 1000 });
      const loaded = response.articles || [];
      set({
        adminArticles: loaded,
        isAdminArticlesLoading: false,
      });
    } catch (err: any) {
      console.error('Error fetching admin articles:', err);
      set({ isAdminArticlesLoading: false });
    }
  },

  fetchArticlesList: async (showLoading = true) => {
    await get().fetchArticles(showLoading);
  },

  handleRouteFromUrl: async (pathOverride?: string) => {
    if (typeof window === 'undefined') return;
    const path = pathOverride || window.location.pathname;
    const articleMatch = path.match(/^\/(?:article|articles)\/([a-zA-Z0-9_\-%\.\u0B80-\u0BFF]+)/i);
    const categoryMatch = path.match(/^\/category\/([a-zA-Z0-9_\-]+)/i);

    if (articleMatch) {
      let slugOrId = articleMatch[1];
      try {
        slugOrId = decodeURIComponent(slugOrId);
      } catch {
        // Fallback to raw match if URI decoding fails
      }
      await get().loadArticleByIdOrSlug(slugOrId);
      set({ showAdminPanel: false });
    } else if (categoryMatch) {
      const catId = categoryMatch[1] as CategoryId;
      if (CATEGORIES[catId]) {
        set({ currentCategory: catId, selectedArticle: null, showAdminPanel: false, currentPage: 1 });
      }
    } else if (path === '/admin' || path.startsWith('/admin')) {
      set({ showAdminPanel: true, selectedArticle: null });
    } else if (path === '/privacy-policy' || path === '/terms-of-service') {
      set({ selectedArticle: null, showAdminPanel: false, currentCategory: 'all' });
    } else if (path === '/') {
      set({ selectedArticle: null, showAdminPanel: false });
    }
  },

  loadArticleByIdOrSlug: async (idOrSlug: string) => {
    const { articles } = get();
    const existing = articles.find(a => a.slug === idOrSlug || a.id === idOrSlug);
    if (existing) {
      set({ selectedArticle: existing });
      return existing;
    }

    try {
      const fetched = await fetchArticleByIdOrSlug(idOrSlug);
      set({ selectedArticle: fetched });
      return fetched;
    } catch (err) {
      console.warn('Could not load article by slug/id:', err);
      return null;
    }
  },

  setSelectedArticle: (article) => {
    set({ selectedArticle: article });
  },

  setCurrentCategory: (category) => {
    set({ currentCategory: category, currentPage: 1, activeTag: null });
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query, currentPage: 1 });
  },

  setActiveTag: (tag) => {
    set({ activeTag: tag, currentPage: 1 });
  },

  setCurrentPage: (page) => {
    set({ currentPage: page });
  },

  toggleBookmark: (articleId: string) => {
    const { bookmarkedIds } = get();
    const exists = bookmarkedIds.includes(articleId);
    const updated = exists 
      ? bookmarkedIds.filter(id => id !== articleId)
      : [...bookmarkedIds, articleId];
    
    saveStoredBookmarks(updated);
    set({ bookmarkedIds: updated });
  },

  toggleLike: async (articleId: string) => {
    const { likedIds, articles, selectedArticle } = get();
    const alreadyLiked = likedIds.includes(articleId);
    const newLiked = alreadyLiked
      ? likedIds.filter(id => id !== articleId)
      : [...likedIds, articleId];
    
    saveStoredLikes(newLiked);
    set({ likedIds: newLiked });

    const delta = alreadyLiked ? -1 : 1;
    const updatedArticles = articles.map(art => {
      if (art.id === articleId) {
        return { ...art, likes: Math.max(0, art.likes + delta) };
      }
      return art;
    });

    const updatedSelected = selectedArticle && selectedArticle.id === articleId
      ? { ...selectedArticle, likes: Math.max(0, selectedArticle.likes + delta) }
      : selectedArticle;

    set({ articles: updatedArticles, selectedArticle: updatedSelected });

    try {
      await likeArticleApi(articleId, alreadyLiked ? 'decrement' : 'increment');
    } catch (err) {
      console.error('Failed to sync like with server:', err);
    }
  },

  recordView: async (articleId: string) => {
    const { articles, selectedArticle } = get();
    
    const updatedArticles = articles.map(art => {
      if (art.id === articleId) {
        return { ...art, views: art.views + 1 };
      }
      return art;
    });

    const updatedSelected = selectedArticle && selectedArticle.id === articleId
      ? { ...selectedArticle, views: selectedArticle.views + 1 }
      : selectedArticle;

    set({ articles: updatedArticles, selectedArticle: updatedSelected });

    try {
      await viewArticleApi(articleId);
    } catch (err) {
      console.warn('Failed to record view on server:', err);
    }
  },

  addArticle: (newArticle: Article) => {
    const { articles, adminArticles } = get();
    const nextAdminArticles = [newArticle, ...adminArticles.filter(a => a.id !== newArticle.id)];
    const nextPublicArticles =
      newArticle.status === 'draft'
        ? articles.filter(a => a.id !== newArticle.id)
        : [newArticle, ...articles.filter(a => a.id !== newArticle.id)];
    set({ articles: nextPublicArticles, adminArticles: nextAdminArticles });
  },

  updateArticleInList: (updatedArticle: Article) => {
    const { articles, adminArticles, selectedArticle } = get();
    const updatedAdminArticles = adminArticles.some(a => a.id === updatedArticle.id)
      ? adminArticles.map(a => a.id === updatedArticle.id ? updatedArticle : a)
      : [updatedArticle, ...adminArticles];

    let updatedArticles: Article[];
    if (updatedArticle.status === 'draft') {
      updatedArticles = articles.filter(a => a.id !== updatedArticle.id);
    } else if (articles.some(a => a.id === updatedArticle.id)) {
      updatedArticles = articles.map(a => a.id === updatedArticle.id ? updatedArticle : a);
    } else {
      updatedArticles = [updatedArticle, ...articles];
    }

    const updatedSelected = selectedArticle && selectedArticle.id === updatedArticle.id ? updatedArticle : selectedArticle;
    set({ articles: updatedArticles, adminArticles: updatedAdminArticles, selectedArticle: updatedSelected });
  },

  removeArticle: async (articleId: string) => {
    try {
      await deleteArticleApi(articleId);
      const { articles, adminArticles, selectedArticle } = get();
      set({
        articles: articles.filter(a => a.id !== articleId),
        adminArticles: adminArticles.filter(a => a.id !== articleId),
        selectedArticle: selectedArticle?.id === articleId ? null : selectedArticle,
      });
      return true;
    } catch (err) {
      console.error('Failed to delete article:', err);
      return false;
    }
  },

  resetToDefaultArticles: async () => {
    try {
      const res = await resetArticlesApi();
      if (res.success && res.articles) {
        set({ articles: res.articles, adminArticles: res.articles, selectedArticle: null });
        return true;
      }
      return false;
    } catch (err) {
      console.error('Failed to reset articles:', err);
      return false;
    }
  },

  openBookmarksModal: () => set({ isBookmarksModalOpen: true }),
  closeBookmarksModal: () => set({ isBookmarksModalOpen: false }),
  setShowAdminPanel: (show: boolean) => set({ showAdminPanel: show }),
}));
