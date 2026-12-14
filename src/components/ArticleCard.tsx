import React from 'react';
import { Article } from '../types';
import { CATEGORIES } from '../data/categories';
import { Clock, Eye, Bookmark, Heart, ArrowUpRight } from 'lucide-react';
import { useArticleStore } from '../store/useArticleStore';
import { ArticleCover } from './ArticleCover';
import { AuthorAvatar } from './AuthorAvatar';

interface ArticleCardProps {
  article: Article;
  onNavigate?: (path: string) => void;
  onReadArticle?: (article: Article) => void;
  onBookmark?: (id: string) => void;
  isBookmarked?: boolean;
  onLike?: (id: string) => void;
  isLiked?: boolean;
}

export const ArticleCard: React.FC<ArticleCardProps> = ({
  article,
  onNavigate,
  onReadArticle,
  onBookmark,
  isBookmarked: propIsBookmarked,
  onLike,
  isLiked: propIsLiked,
}) => {
  const categoryConfig = CATEGORIES[article.category] || CATEGORIES['hidden-history'];
  const { bookmarkedIds, likedIds, toggleBookmark, toggleLike, setSelectedArticle } = useArticleStore();

  const isBookmarked = propIsBookmarked !== undefined ? propIsBookmarked : bookmarkedIds.includes(article.id);
  const isLiked = propIsLiked !== undefined ? propIsLiked : likedIds.includes(article.id);

  const handleRead = () => {
    if (onReadArticle) {
      onReadArticle(article);
    } else {
      setSelectedArticle(article);
      const targetPath = `/article/${article.slug || article.id}`;
      if (onNavigate) onNavigate(targetPath);
      else if (typeof window !== 'undefined') window.history.pushState(null, '', targetPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBookmarkToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onBookmark) {
      onBookmark(article.id);
    } else {
      toggleBookmark(article.id);
    }
  };

  const handleLikeToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onLike) {
      onLike(article.id);
    } else {
      toggleLike(article.id);
    }
  };

  return (
    <article className="article-card group flex flex-col bg-white dark:bg-stone-900/80 rounded-xl overflow-hidden border border-stone-200/80 dark:border-stone-800 hover:border-amber-500/50 dark:hover:border-amber-500/50 shadow-xs hover:shadow-md transition-all duration-300">
      {/* Thumbnail Container */}
      <div 
        onClick={handleRead}
        className="relative h-48 w-full overflow-hidden bg-stone-100 dark:bg-stone-800 cursor-pointer"
      >
        <ArticleCover
          src={article.thumbnail}
          alt={article.title}
          category={article.category}
          variant="card"
          widthParam={800}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        
        {/* Category Badge */}
        <div className="absolute top-3 left-3 z-10">
          <span className={`px-2.5 py-1 text-xs font-semibold rounded-md backdrop-blur-md shadow-xs ${categoryConfig.badgeClass}`}>
            {categoryConfig.name}
          </span>
        </div>

        {/* Reading Time */}
        <div className="absolute bottom-3 right-3 z-10 px-2 py-0.5 rounded bg-stone-950/70 text-white text-[11px] font-medium backdrop-blur-xs flex items-center gap-1">
          <Clock className="w-3 h-3" />
          <span>{article.reading_time} நிமிடம்</span>
        </div>
      </div>

      {/* Body */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Published Date & Views */}
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 mb-2">
            <span>{article.published_date}</span>
            <div className="flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              <span>{article.views.toLocaleString('ta-IN')}</span>
            </div>
          </div>

          {/* Title */}
          <h2
            onClick={handleRead}
            className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 cursor-pointer line-clamp-2 leading-snug mb-2.5 transition-colors"
          >
            {article.title}
          </h2>

          {/* 2-line Excerpt */}
          <p className="text-stone-600 dark:text-stone-300 text-sm leading-relaxed line-clamp-2 mb-4">
            {article.excerpt}
          </p>
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {article.tags.slice(0, 3).map((tag, idx) => (
            <span
              key={idx}
              className="text-[11px] px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 border border-stone-200/60 dark:border-stone-700/60"
            >
              #{tag}
            </span>
          ))}
        </div>

        {/* Footer info & Actions */}
        <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AuthorAvatar
              name={article.author.name}
              avatar={article.author.avatar}
              size="sm"
            />
            <span className="text-xs font-medium text-stone-700 dark:text-stone-300 truncate max-w-[110px]">
              {article.author.name}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleLikeToggle}
              className={`p-1.5 rounded hover:bg-stone-100 dark:hover:bg-stone-800 transition text-xs flex items-center gap-1 ${
                isLiked ? 'text-red-500 font-semibold' : 'text-stone-500 dark:text-stone-400'
              }`}
              title="விருப்பம்"
            >
              <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
              <span>{article.likes || 0}</span>
            </button>

            <button
              onClick={handleBookmarkToggle}
              className={`p-1.5 rounded hover:bg-stone-100 dark:hover:bg-stone-800 transition ${
                isBookmarked ? 'text-amber-600 dark:text-amber-400' : 'text-stone-400 hover:text-stone-600'
              }`}
              title={isBookmarked ? 'சேமித்தவை நீக்கு' : 'சேமிக்கவும்'}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>

            <button
              onClick={handleRead}
              className="p-1.5 rounded text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition"
              title="வாசிக்க"
            >
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
