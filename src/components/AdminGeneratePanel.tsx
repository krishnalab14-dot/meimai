import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Menu, 
  Lock, 
  KeyRound, 
  ShieldAlert, 
  ShieldCheck, 
  LogOut, 
  Sparkles,
  ExternalLink,
  BookOpen
} from 'lucide-react';
import { AdminSidebar, AdminTab } from './admin/AdminSidebar';
import { OverviewTab } from './admin/OverviewTab';
import { ArticleManagerTab } from './admin/ArticleManagerTab';
import { CategoryManagerTab } from './admin/CategoryManagerTab';
import { AIStudioTab } from './admin/AIStudioTab';
import { SubscribersTab } from './admin/SubscribersTab';
import { SettingsTab } from './admin/SettingsTab';
import { useAuthStore } from '../store/useAuthStore';
import { useArticleStore } from '../store/useArticleStore';
import { Article } from '../types';

interface AdminGeneratePanelProps {
  onNavigate?: (path: string) => void;
}

export const AdminGeneratePanel: React.FC<AdminGeneratePanelProps> = ({ onNavigate }) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [inlinePassword, setInlinePassword] = useState('');
  const [articleToEdit, setArticleToEdit] = useState<Article | null>(null);

  const { isAdmin, login, logout, isLoading: isAuthLoading, error: authError, setError: setAuthError } = useAuthStore();
  const { setShowAdminPanel, setSelectedArticle } = useArticleStore();

  const handleInlineLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlinePassword) return;
    const success = await login(inlinePassword);
    if (success) {
      setInlinePassword('');
    }
  };

  const handleGoToPublicSite = () => {
    setShowAdminPanel(false);
    setSelectedArticle(null);
    if (onNavigate) {
      onNavigate('/');
    } else {
      navigate('/');
    }
  };

  // If user is not admin, show secure login screen
  if (!isAdmin) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-8 shadow-xl text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto shadow-inner">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">
              நிர்வாகிகள் மட்டும் (Admin Login)
            </h2>
            <p className="text-xs text-stone-500 max-w-xs mx-auto leading-relaxed">
              மெய்மை இதழின் கட்டுப்பாட்டு பலகையை அணுக உங்கள் கடவுச்சொல்லை உள்ளிடவும்.
            </p>
          </div>

          {authError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2 text-left">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleInlineLogin} className="space-y-4 text-left">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                நிர்வாகி கடவுச்சொல்
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="password"
                  required
                  value={inlinePassword}
                  onChange={(e) => {
                    setInlinePassword(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="கடவுச்சொல்லை உள்ளிடுக..."
                  className="w-full pl-9 pr-4 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isAuthLoading || !inlinePassword}
              className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-md transition disabled:opacity-50 cursor-pointer"
            >
              {isAuthLoading ? 'சரிபார்க்கிறது...' : 'உள்நுழைக (Enter Dashboard)'}
            </button>
          </form>

          <div className="pt-2 border-t border-stone-100 dark:border-stone-800">
            <button
              onClick={handleGoToPublicSite}
              className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 font-medium"
            >
              ← முகப்புப் பக்கத்திற்குத் திரும்பு
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Full Admin Dashboard Layout
  return (
    <div className="min-h-screen bg-stone-50/50 dark:bg-[#121110] flex">
      {/* Sidebar Component */}
      <AdminSidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setArticleToEdit(null);
        }}
        isMobileOpen={isMobileSidebarOpen}
        onToggleMobile={() => setIsMobileSidebarOpen(prev => !prev)}
      />

      {/* Main Content Pane */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Mobile Bar */}
        <header className="lg:hidden sticky top-0 z-30 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 px-4 py-3 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-bold text-xs text-stone-900 dark:text-stone-100 font-serif">
              மெய்மை நிர்வாகம்
            </span>
          </div>

          <button
            onClick={handleGoToPublicSite}
            className="text-xs text-amber-600 font-bold flex items-center gap-1"
          >
            <span>தளத்தைக் காண்க</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </header>

        {/* Tab Content Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewTab
              onNavigateTab={(tab) => {
                setActiveTab(tab);
                setArticleToEdit(null);
              }}
              onEditArticle={(article) => {
                setArticleToEdit(article);
                setActiveTab('articles');
              }}
              onCreateArticle={() => {
                setArticleToEdit(null);
                setActiveTab('articles');
              }}
            />
          )}

          {activeTab === 'articles' && (
            <ArticleManagerTab
              initialEditingArticle={articleToEdit}
              onClearInitialEditingArticle={() => setArticleToEdit(null)}
              onOpenAIStudio={() => setActiveTab('aistudio')}
            />
          )}

          {activeTab === 'categories' && (
            <CategoryManagerTab />
          )}

          {activeTab === 'aistudio' && (
            <AIStudioTab
              onArticleCreated={(article) => {
                setArticleToEdit(article);
                setActiveTab('articles');
              }}
            />
          )}

          {activeTab === 'subscribers' && (
            <SubscribersTab />
          )}

          {activeTab === 'settings' && (
            <SettingsTab />
          )}
        </main>
      </div>
    </div>
  );
};
