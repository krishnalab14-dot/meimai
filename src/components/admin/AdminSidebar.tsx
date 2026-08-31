import React from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  Layers, 
  Sparkles, 
  Users, 
  Settings, 
  LogOut, 
  ExternalLink,
  BookOpen,
  ChevronRight,
  ShieldCheck,
  Menu,
  X
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useArticleStore } from '../../store/useArticleStore';

export type AdminTab = 'overview' | 'articles' | 'categories' | 'aistudio' | 'subscribers' | 'settings';

interface AdminSidebarProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  isMobileOpen: boolean;
  onToggleMobile: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  activeTab,
  onSelectTab,
  isMobileOpen,
  onToggleMobile
}) => {
  const { logout } = useAuthStore();
  const { setShowAdminPanel, setSelectedArticle } = useArticleStore();

  const NAV_ITEMS: { id: AdminTab; label: string; englishLabel: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'overview', label: 'முகப்பு & புள்ளிவிவரம்', englishLabel: 'Dashboard Overview', icon: LayoutDashboard },
    { id: 'articles', label: 'கட்டுரை மேலாளர்', englishLabel: 'Article Manager', icon: FileText },
    { id: 'categories', label: 'பிரிவு மேலாளர்', englishLabel: 'Category Manager', icon: Layers },
    { id: 'aistudio', label: 'AI ஸ்டுடியோ', englishLabel: 'AI Studio & Queue', icon: Sparkles },
    { id: 'subscribers', label: 'சந்தாதாரர்கள் பட்டியல்', englishLabel: 'Subscribers List', icon: Users },
    { id: 'settings', label: 'தள அமைப்புகள்', englishLabel: 'Settings & Security', icon: Settings },
  ];

  const handleGoToSite = () => {
    setShowAdminPanel(false);
    setSelectedArticle(null);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/');
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      handleGoToSite();
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  return (
    <>
      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div 
          onClick={onToggleMobile} 
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Sidebar Container */}
      <aside className={`
        fixed top-0 bottom-0 left-0 z-40 w-64 bg-stone-900 text-stone-200 border-r border-stone-800 flex flex-col justify-between transition-transform duration-300 ease-in-out
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Top Header & Brand */}
        <div>
          <div className="p-5 border-b border-stone-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 flex items-center justify-center text-white shadow-sm font-serif font-bold text-lg">
                மெ
              </div>
              <div>
                <h1 className="text-sm font-bold font-serif text-white tracking-wide">
                  மெய்மை நிர்வாகம்
                </h1>
                <p className="text-[10px] text-amber-400 font-mono flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Admin Dashboard</span>
                </p>
              </div>
            </div>

            {/* Mobile close button */}
            <button
              onClick={onToggleMobile}
              className="lg:hidden p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectTab(item.id);
                    if (isMobileOpen) onToggleMobile();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                    isActive
                      ? 'bg-amber-600 text-white font-bold shadow-sm'
                      : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-stone-400'}`} />
                    <div className="text-left">
                      <p>{item.label}</p>
                      <p className={`text-[10px] ${isActive ? 'text-amber-200' : 'text-stone-400'}`}>
                        {item.englishLabel}
                      </p>
                    </div>
                  </div>
                  {isActive && <ChevronRight className="w-3.5 h-3.5 text-amber-200" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Actions */}
        <div className="p-3 border-t border-stone-800 space-y-1">
          <button
            onClick={handleGoToSite}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-stone-300 hover:text-white hover:bg-stone-800 rounded-xl transition cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-stone-400" />
            <div className="text-left">
              <p>தளத்தைப் பார்வையிடு</p>
              <p className="text-[10px] text-stone-400">View Public Journal</p>
            </div>
          </button>

          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-xl transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <div className="text-left">
              <p>வெளியேறு (Logout)</p>
              <p className="text-[10px] text-rose-500/80">End Admin Session</p>
            </div>
          </button>
        </div>
      </aside>
    </>
  );
};
