import React from 'react';
import { X, Bookmark, ArrowRight, Trash2 } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { useArticleStore } from '../store/useArticleStore';

interface BookmarksModalProps {
  onNavigate?: (path: string) => void;
}

export const BookmarksModal: React.FC<BookmarksModalProps> = ({ onNavigate }) => {
  const { 
    isBookmarksModalOpen, 
    closeBookmarksModal, 
    articles, 
    bookmarkedIds, 
    setSelectedArticle, 
    toggleBookmark 
  } = useArticleStore();

  if (!isBookmarksModalOpen) return null;

  const bookmarkedArticles = articles.filter(a => bookmarkedIds.includes(a.id));

  const handleSelectArticle = (art: typeof articles[0]) => {
    setSelectedArticle(art);
    closeBookmarksModal();
    const targetPath = `/article/${art.slug || art.id}`;
    if (onNavigate) onNavigate(targetPath);
    else if (typeof window !== 'undefined') window.history.pushState(null, '', targetPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-stone-900 w-full max-w-lg rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-amber-600 dark:text-amber-400 fill-current" />
            <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
              சேமித்த கட்டுரைகள் ({bookmarkedArticles.length})
            </h3>
          </div>
          <button
            onClick={closeBookmarksModal}
            className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List */}
        <div className="p-4 sm:p-5 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800 flex-1">
          {bookmarkedArticles.length === 0 ? (
            <div className="py-12 text-center">
              <Bookmark className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-3" />
              <p className="text-sm font-semibold text-stone-600 dark:text-stone-400 mb-1">
                சேமித்த கட்டுரைகள் எதுவும் இல்லை
              </p>
              <p className="text-xs text-stone-400">
                கட்டுரைகளில் உள்ள Bookmark ஐகானைக் கிளிக் செய்து இங்கே சேமித்து பின்னர் வாசிக்கலாம்.
              </p>
            </div>
          ) : (
            bookmarkedArticles.map((art) => {
              const catConfig = CATEGORIES[art.category] || CATEGORIES['hidden-history'];
              return (
                <div key={art.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 group">
                  <div 
                    onClick={() => handleSelectArticle(art)}
                    className="flex-1 cursor-pointer min-w-0"
                  >
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded mb-1 ${catConfig.badgeClass}`}>
                      {catConfig.name}
                    </span>
                    <h4 className="text-sm font-bold font-serif text-stone-900 dark:text-stone-100 group-hover:text-amber-700 dark:group-hover:text-amber-400 truncate">
                      {art.title}
                    </h4>
                    <p className="text-xs text-stone-500">
                      {art.published_date} • {art.reading_time} நிமிட வாசிப்பு
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => toggleBookmark(art.id)}
                      className="p-1.5 rounded text-stone-400 hover:text-red-600 transition"
                      title="சேமிப்பிலிருந்து நீக்கு"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleSelectArticle(art)}
                      className="p-1.5 rounded text-amber-700 dark:text-amber-400 hover:bg-amber-100 transition"
                      title="வாசிக்க"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 sm:p-4 bg-stone-50 dark:bg-stone-950 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-500 flex justify-between items-center">
          <span>உலாவியின் உள்ளமை நினைவகத்தில் சேமிக்கப்படுகிறது.</span>
          <button
            onClick={closeBookmarksModal}
            className="px-3 py-1 bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 rounded-md font-medium"
          >
            மூடுக
          </button>
        </div>
      </div>
    </div>
  );
};
