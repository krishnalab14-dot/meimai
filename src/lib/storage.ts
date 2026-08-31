import { Article } from '../types';
import { 
  fetchArticles, 
  createArticleApi, 
  deleteArticleApi, 
  likeArticleApi, 
  viewArticleApi, 
  resetArticlesApi 
} from './api';

const BOOKMARKS_KEY = 'meimai_bookmarked_ids_v1';
const LIKES_KEY = 'meimai_liked_ids_v1';

// Bookmarks (Client-side user preferences)
export function getBookmarks(): string[] {
  try {
    const data = localStorage.getItem(BOOKMARKS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function toggleBookmark(articleId: string): string[] {
  const current = getBookmarks();
  const updated = current.includes(articleId)
    ? current.filter(id => id !== articleId)
    : [...current, articleId];
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
  return updated;
}

// User-specific liked tracking (Client-side tracking of whether THIS user liked an article)
export function getLikes(): string[] {
  try {
    const data = localStorage.getItem(LIKES_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function recordLocalLike(articleId: string): { isLiked: boolean; updatedLikedList: string[] } {
  const likedList = getLikes();
  const alreadyLiked = likedList.includes(articleId);
  const updatedLikedList = alreadyLiked 
    ? likedList.filter(id => id !== articleId) 
    : [...likedList, articleId];
  
  localStorage.setItem(LIKES_KEY, JSON.stringify(updatedLikedList));
  return { isLiked: !alreadyLiked, updatedLikedList };
}

// Re-export asynchronous API wrappers for direct usage
export {
  fetchArticles,
  createArticleApi,
  deleteArticleApi,
  likeArticleApi,
  viewArticleApi,
  resetArticlesApi
};
