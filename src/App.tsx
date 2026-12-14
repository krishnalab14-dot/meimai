import React, { useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { CATEGORIES } from './data/categories';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ArticleCard } from './components/ArticleCard';
import { SingleArticleView } from './components/SingleArticleView';
import { SEOHead } from './components/SEOHead';
import { AdminGeneratePanel } from './components/AdminGeneratePanel';
import { AdminLoginModal } from './components/AdminLoginModal';
import { BookmarksModal } from './components/BookmarksModal';
import { Footer } from './components/Footer';
import { LegalPage } from './components/LegalPage';
import { useArticleStore } from './store/useArticleStore';
import { useAuthStore } from './store/useAuthStore';
import { useThemeStore } from './store/useThemeStore';
import { 
  ChevronLeft, 
  ChevronRight, 
  Sparkles, 
  Search, 
  BookOpen,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';

const ITEMS_PER_PAGE = 6;

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  // Global Stores
  const {
    articles,
    isLoading,
    errorMessage,
    selectedArticle,
    currentCategory,
    searchQuery,
    currentPage,
    showAdminPanel,
    fetchArticles,
    setCurrentCategory,
    setSearchQuery,
    setCurrentPage,
    setSelectedArticle,
    setShowAdminPanel,
    handleRouteFromUrl
  } = useArticleStore();

  const { checkSession, openLoginModal } = useAuthStore();
  const { theme } = useThemeStore();

  // Initialize data and check admin session on mount
  useEffect(() => {
    fetchArticles();
    checkSession();
  }, []);

  // Synchronize route when location pathname changes
  useEffect(() => {
    handleRouteFromUrl(location.pathname);
  }, [location.pathname]);

  // Global Keyboard Shortcut: Ctrl + Shift + A (or Cmd + Shift + A on Mac) -> Navigate to /admin
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a' || e.code === 'KeyA')) {
        e.preventDefault();
        navigate('/admin');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // Filtered Articles calculation
  const filteredArticles = useMemo(() => {
    let list = articles;

    if (currentCategory !== 'all') {
      list = list.filter((a) => a.category === currentCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((a) => {
        const inTitle = a.title.toLowerCase().includes(q);
        const inExcerpt = a.excerpt.toLowerCase().includes(q);
        const inCategory = a.categoryName.toLowerCase().includes(q);
        const inTags = a.tags.some((t) => t.toLowerCase().includes(q));
        const inContent = a.content_markdown.toLowerCase().includes(q);
        return inTitle || inExcerpt || inCategory || inTags || inContent;
      });
    }

    return list;
  }, [articles, currentCategory, searchQuery]);

  // Featured Hero Article
  const heroArticle = useMemo(() => {
    if (articles.length === 0) return null;
    const featured = articles.find((a) => a.featured);
    return featured || articles[0];
  }, [articles]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredArticles.length / ITEMS_PER_PAGE) || 1;
  const paginatedArticles = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredArticles.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredArticles, currentPage]);

  const currentCategoryConfig = currentCategory !== 'all' ? CATEGORIES[currentCategory] : null;
  const isPrivacyPage = location.pathname === '/privacy-policy';
  const isTermsPage = location.pathname === '/terms-of-service';
  const isLegalPage = isPrivacyPage || isTermsPage;

  useEffect(() => {
    if (isLegalPage) {
      setSelectedArticle(null);
      setShowAdminPanel(false);
    }
  }, [isLegalPage, setSelectedArticle, setShowAdminPanel]);

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${
      theme === 'dark' ? 'bg-[#181615] text-[#E7E5E4]' : theme === 'sepia' ? 'bg-[#F4EAD4] text-[#3D2D1D]' : 'bg-[#FAF8F5] text-stone-900'
    }`}>
      {/* Dynamic SEO Meta Tags for Homepage / Category View */}
      {!selectedArticle && !showAdminPanel && !isLegalPage && <SEOHead category={currentCategoryConfig} />}

      {/* Global Header (Public Only) */}
      {!showAdminPanel && <Header />}

      {/* Main Content Area */}
      <main className="flex-1">
        {/* VIEW 1: ADMIN & AI GENERATE PANEL */}
        {isLegalPage ? (
          <LegalPage type={isPrivacyPage ? 'privacy' : 'terms'} />
        ) : showAdminPanel ? (
          <AdminGeneratePanel />
        ) : selectedArticle ? (
          /* VIEW 2: SINGLE ARTICLE VIEW */
          <SingleArticleView />
        ) : (
          /* VIEW 3: HOMEPAGE / CATEGORY LISTING */
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {/* Category Page Banner (if a category is active and no active search) */}
            {currentCategoryConfig && !searchQuery && (
              <div className="mb-8 p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-stone-900 to-stone-950 text-white border border-stone-800 shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-2">
                    <span className={`px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${currentCategoryConfig.badgeClass}`}>
                      {currentCategoryConfig.englishName}
                    </span>
                    <h1 className="text-2xl sm:text-4xl font-bold font-serif">
                      {currentCategoryConfig.name}
                    </h1>
                    <p className="text-stone-300 text-sm max-w-2xl leading-relaxed">
                      {currentCategoryConfig.description}
                    </p>
                  </div>
                  <div className="p-3 bg-white/10 rounded-xl text-amber-400">
                    <BookOpen className="w-8 h-8" />
                  </div>
                </div>
              </div>
            )}

            {/* Error Banner if any */}
            {errorMessage && (
              <div className="mb-8 p-5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-2xl flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold text-red-900 dark:text-red-200">சேவையகப் பிழை (Server Error)</h4>
                    <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">{errorMessage}</p>
                  </div>
                </div>
                <button
                  onClick={() => fetchArticles(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg transition shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>மீண்டும் முயற்சி</span>
                </button>
              </div>
            )}

            {/* Featured Hero Story */}
            {!isLoading && currentCategory === 'all' && !searchQuery && heroArticle && currentPage === 1 && (
              <HeroSection article={heroArticle} />
            )}

            {/* Section Heading & Filter Status */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200 dark:border-stone-800 mb-8">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <span>
                    {searchQuery
                      ? `"${searchQuery}" குறித்த தேடல் முடிவுகள்`
                      : currentCategory === 'all'
                      ? 'அனைத்து புதிய கட்டுரைகள்'
                      : currentCategoryConfig?.name}
                  </span>
                  {!isLoading && (
                    <span className="text-xs font-normal px-2.5 py-0.5 rounded-full bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400">
                      {filteredArticles.length} கட்டுரைகள்
                    </span>
                  )}
                </h2>
                {searchQuery && (
                  <p className="text-xs text-stone-500 mt-1">
                    தேடலை அழிக்க Search பார் அருகே உள்ள 'X' பட்டனை அழுத்தவும்.
                  </p>
                )}
              </div>

              {/* Quick Jump Category pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs font-medium">
                <button
                  onClick={() => {
                    setCurrentCategory('all');
                    setCurrentPage(1);
                    if (typeof window !== 'undefined') window.history.pushState(null, '', '/');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                    currentCategory === 'all'
                      ? 'bg-amber-600 text-white font-bold'
                      : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200'
                  }`}
                >
                  அனைத்தும்
                </button>
                {Object.values(CATEGORIES).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setCurrentCategory(c.id);
                      setCurrentPage(1);
                      if (typeof window !== 'undefined') window.history.pushState(null, '', `/category/${c.id}`);
                    }}
                    className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap cursor-pointer ${
                      currentCategory === c.id
                        ? 'bg-amber-600 text-white font-bold'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 hover:bg-stone-200'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Articles Loading Skeleton */}
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="animate-pulse bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden"
                  >
                    <div className="h-48 bg-stone-200 dark:bg-stone-800" />
                    <div className="p-5 space-y-3">
                      <div className="h-4 bg-stone-200 dark:bg-stone-800 rounded-md w-1/3" />
                      <div className="h-6 bg-stone-200 dark:bg-stone-800 rounded-md w-4/5" />
                      <div className="h-4 bg-stone-200 dark:bg-stone-800 rounded-md w-full" />
                      <div className="h-4 bg-stone-200 dark:bg-stone-800 rounded-md w-2/3" />
                      <div className="pt-4 flex items-center justify-between border-t border-stone-100 dark:border-stone-800">
                        <div className="h-4 bg-stone-200 dark:bg-stone-800 rounded-md w-24" />
                        <div className="h-4 bg-stone-200 dark:bg-stone-800 rounded-md w-16" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : paginatedArticles.length === 0 ? (
              <div className="py-16 text-center bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-8 my-6">
                <Search className="w-12 h-12 text-stone-400 mx-auto mb-3" />
                <h3 className="text-base font-bold font-serif text-stone-800 dark:text-stone-200 mb-1">
                  கட்டுரைகள் எதுவும் கிடைக்கவில்லை
                </h3>
                <p className="text-xs text-stone-500 mb-4">
                  வேறு தேடல் சொல்லைப் பயன்படுத்தவும் அல்லது அனைத்துப் பிரிவுகளையும் உலாவவும்.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setCurrentCategory('all');
                      if (typeof window !== 'undefined') window.history.pushState(null, '', '/');
                    }}
                    className="px-4 py-2 text-xs font-bold rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-stone-200 text-white dark:text-stone-900 transition cursor-pointer"
                  >
                    அனைத்து கட்டுரைகளையும் காட்டு
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {paginatedArticles.map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                  />
                ))}
              </div>
            )}

            {/* Pagination Controls */}
            {!isLoading && totalPages > 1 && (
              <div className="mt-12 flex items-center justify-center gap-2">
                <button
                  onClick={() => {
                    setCurrentPage(Math.max(1, currentPage - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  disabled={currentPage === 1}
                  id="pagination-prev-btn"
                  className="p-2 rounded-lg border border-stone-300 dark:border-stone-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => {
                      setCurrentPage(pageNum);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-9 h-9 rounded-lg text-xs font-bold transition cursor-pointer ${
                      currentPage === pageNum
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  onClick={() => {
                    setCurrentPage(Math.min(totalPages, currentPage + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  disabled={currentPage === totalPages}
                  id="pagination-next-btn"
                  className="p-2 rounded-lg border border-stone-300 dark:border-stone-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Global Modals */}
      <BookmarksModal />
      <AdminLoginModal />

      {/* Global Footer (Public Only) */}
      {!showAdminPanel && <Footer />}
    </div>
  );
}
