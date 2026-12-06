import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Search, 
  Bookmark, 
  Menu, 
  X, 
  Sun, 
  Moon, 
  BookOpen,
  HelpCircle,
  Landmark,
  Compass,
  Zap,
  ShieldCheck
} from 'lucide-react';
import { CategoryId } from '../types';
import { CATEGORIES } from '../data/categories';
import { useArticleStore } from '../store/useArticleStore';
import { useThemeStore } from '../store/useThemeStore';

interface HeaderProps {
  onNavigate?: (path: string) => void;
}

export const Header: React.FC<HeaderProps> = ({ onNavigate }) => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showSearchInput, setShowSearchInput] = useState(false);
  const logoClicksRef = useRef<number[]>([]);

  // Zustand stores
  const { theme, toggleTheme } = useThemeStore();
  const { 
    currentCategory, 
    setCurrentCategory, 
    searchQuery, 
    setSearchQuery, 
    bookmarkedIds, 
    openBookmarksModal,
    setSelectedArticle,
    setShowAdminPanel
  } = useArticleStore();

  const handleGoHome = () => {
    const now = Date.now();
    const recent = [...logoClicksRef.current.filter((time) => now - time < 3000), now];
    logoClicksRef.current = recent;

    // Secret backdoor: 5 clicks within 3 seconds navigates to /admin
    if (recent.length >= 5) {
      logoClicksRef.current = [];
      if (onNavigate) {
        onNavigate('/admin');
      } else {
        navigate('/admin');
      }
      return;
    }

    setCurrentCategory('all');
    setSearchQuery('');
    setSelectedArticle(null);
    setShowAdminPanel(false);
    if (onNavigate) {
      onNavigate('/');
    } else {
      navigate('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (cat: CategoryId | 'all') => {
    setCurrentCategory(cat);
    setSelectedArticle(null);
    setShowAdminPanel(false);
    const targetPath = cat === 'all' ? '/' : `/category/${cat}`;
    if (onNavigate) {
      onNavigate(targetPath);
    } else {
      navigate(targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToAdmin = () => {
    setMobileMenuOpen(false);
    setShowSearchInput(false);
    if (onNavigate) {
      onNavigate('/admin');
    } else {
      navigate('/admin');
    }
  };

  const navItems: { id: CategoryId; name: string; icon: React.ReactNode; color: string }[] = [
    { 
      id: 'unsolved-mysteries', 
      name: 'தீர்க்கப்படாத மர்மங்கள்', 
      icon: <HelpCircle className="w-4 h-4" />,
      color: 'text-purple-700 dark:text-purple-400 hover:border-purple-600'
    },
    { 
      id: 'hidden-history', 
      name: 'மறைக்கப்பட்ட வரலாறு', 
      icon: <Landmark className="w-4 h-4" />,
      color: 'text-amber-700 dark:text-amber-400 hover:border-amber-600'
    },
    { 
      id: 'space-science', 
      name: 'விண்வெளி & அறிவியல்', 
      icon: <Compass className="w-4 h-4" />,
      color: 'text-sky-700 dark:text-sky-400 hover:border-sky-600'
    },
    { 
      id: 'amazing-facts', 
      name: 'ஆச்சரியமூட்டும் உண்மைகள்', 
      icon: <Zap className="w-4 h-4" />,
      color: 'text-emerald-700 dark:text-emerald-400 hover:border-emerald-600'
    },
  ];

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md border-b transition-colors duration-200 border-stone-200/80 bg-[#FAF8F5]/90 dark:bg-[#181615]/90 dark:border-stone-800">
      {/* Top utility bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-b border-stone-200/40 dark:border-stone-800/60 py-1.5 text-xs text-stone-500 dark:text-stone-400 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-400">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse"></span>
            தமிழ் வரலாற்று & அறிவியல் ஆய்விதழ்
          </span>
          <span className="hidden sm:inline text-stone-300 dark:text-stone-700">|</span>
          <span className="hidden sm:inline">ஆராய்ச்சிப் பூர்வமான உண்மைகள், கல்வெட்டுகள் & ஆவணங்கள்</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={toggleTheme}
            id="theme-toggle-btn"
            className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-stone-200/60 dark:hover:bg-stone-800 transition cursor-pointer"
            title="தீம் மாற்றுக"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-stone-600" />}
            <span className="capitalize">{theme === 'warm' ? 'சூரிய ஒளி' : theme === 'sepia' ? 'செபியா' : 'இரவு முறை'}</span>
          </button>
          <button
            onClick={openBookmarksModal}
            id="header-bookmarks-btn"
            className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-stone-200/60 dark:hover:bg-stone-800 transition text-stone-700 dark:text-stone-300 cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>சேமித்தவை</span>
            {bookmarkedIds.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 bg-amber-600 text-white rounded-full text-[10px] font-bold">
                {bookmarkedIds.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <div 
          onClick={handleGoHome}
          id="brand-logo-btn"
          className="flex items-center gap-3 cursor-pointer group select-none"
        >
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-amber-600 via-amber-700 to-stone-900 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform duration-200">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight font-serif text-stone-900 dark:text-stone-100">
                மெய்மை
              </span>
              <span className="text-[11px] uppercase tracking-widest text-amber-700 dark:text-amber-400 font-semibold hidden sm:inline">
                MEIMAI
              </span>
            </div>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 -mt-0.5 leading-tight">
              வரலாறு • மர்மங்கள் • அறிவியல் இதழ்
            </p>
          </div>
        </div>

        {/* Search Bar - Desktop */}
        <div className="hidden md:flex flex-1 max-w-md mx-6">
          <div className="relative w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              id="desktop-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="கட்டுரைகள், வரலாற்றுத் தலைப்புகள் அல்லது குறிச்சொற்களைத் தேடுக..."
              className="w-full pl-9 pr-8 py-2 text-sm rounded-full bg-stone-100 dark:bg-stone-800/80 border border-stone-200 dark:border-stone-700 focus:outline-none focus:ring-2 focus:ring-amber-600/30 focus:border-amber-600 text-stone-800 dark:text-stone-100 transition placeholder:text-stone-400"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Temporary Admin shortcut button */}
          <button
            onClick={handleGoToAdmin}
            id="header-admin-btn"
            aria-label="Admin Dashboard"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition cursor-pointer shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin</span>
          </button>

          {/* Mobile search toggle */}
          <button
            onClick={() => setShowSearchInput(!showSearchInput)}
            id="mobile-search-toggle"
            className="md:hidden p-2 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            id="mobile-menu-toggle-btn"
            className="md:hidden p-2 rounded-lg text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Search input bar */}
      {showSearchInput && (
        <div className="md:hidden px-4 pb-3">
          <div className="relative w-full">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
            <input
              type="text"
              id="mobile-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="தேடுக..."
              className="w-full pl-9 pr-8 py-2 text-sm rounded-lg bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-100"
              autoFocus
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Category Bar - Desktop */}
      <nav className="hidden md:block border-t border-stone-200/60 dark:border-stone-800/80 bg-stone-50/50 dark:bg-stone-900/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <ul className="flex items-center justify-between lg:justify-start lg:gap-8 overflow-x-auto py-2.5 text-sm no-scrollbar">
            <li>
              <button
                onClick={() => handleSelectCategory('all')}
                id="nav-category-all"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium transition duration-150 cursor-pointer ${
                  currentCategory === 'all'
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200/50 dark:hover:bg-stone-800/60'
                }`}
              >
                <span>அனைத்து கட்டுரைகளும்</span>
              </button>
            </li>

            {navItems.map((cat) => {
              const isActive = currentCategory === cat.id;
              const catConfig = CATEGORIES[cat.id];
              return (
                <li key={cat.id}>
                  <button
                    onClick={() => handleSelectCategory(cat.id)}
                    id={`nav-category-${cat.id}`}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full font-medium transition duration-150 whitespace-nowrap cursor-pointer ${
                      isActive
                        ? `${catConfig.badgeClass} border font-semibold shadow-xs`
                        : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200/50 dark:hover:bg-stone-800/60'
                    }`}
                  >
                    {cat.icon}
                    <span>{cat.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-stone-200 dark:border-stone-800 bg-[#FAF8F5] dark:bg-[#181615] px-4 py-4 space-y-2">
          <button
            onClick={() => {
              handleSelectCategory('all');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between p-2.5 rounded-lg text-left text-sm font-medium cursor-pointer ${
              currentCategory === 'all'
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <span>அனைத்து கட்டுரைகளும்</span>
          </button>

          {navItems.map((cat) => {
            const isActive = currentCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  handleSelectCategory(cat.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 p-2.5 rounded-lg text-left text-sm font-medium cursor-pointer ${
                  isActive
                    ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 font-semibold'
                    : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {cat.icon}
                <span>{cat.name}</span>
              </button>
            );
          })}

          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex gap-2">
            <button
              onClick={() => {
                openBookmarksModal();
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 py-2.5 border border-stone-300 dark:border-stone-700 rounded-lg text-stone-700 dark:text-stone-300 text-sm font-medium cursor-pointer"
            >
              <Bookmark className="w-4 h-4 text-amber-600" />
              <span>சேமித்த கட்டுரைகள் ({bookmarkedIds.length})</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
