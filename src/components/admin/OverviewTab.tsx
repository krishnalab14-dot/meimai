import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Eye, 
  Heart, 
  Users, 
  Clock, 
  Sparkles, 
  TrendingUp, 
  Plus, 
  CheckCircle2, 
  AlertCircle,
  ExternalLink,
  Layers,
  ArrowUpRight,
  BookOpen
} from 'lucide-react';
import { AdminStats, Article } from '../../types';
import { fetchAdminStatsApi } from '../../lib/api';
import { CATEGORIES } from '../../data/categories';

interface OverviewTabProps {
  onNavigateTab: (tab: 'overview' | 'articles' | 'categories' | 'aistudio' | 'subscribers' | 'settings') => void;
  onEditArticle?: (article: Article) => void;
  onCreateArticle?: () => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ onNavigateTab, onEditArticle, onCreateArticle }) => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAdminStatsApi();
      setStats(data);
    } catch (err: any) {
      console.error('Failed to load admin stats:', err);
      setError(err?.message || 'புள்ளிவிவரங்களை ஏற்றுவதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-32 bg-stone-100 dark:bg-stone-800 rounded-2xl" />
          ))}
        </div>
        <div className="h-64 bg-stone-100 dark:bg-stone-800 rounded-2xl" />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="p-8 text-center bg-stone-50 dark:bg-stone-800/50 rounded-2xl border border-stone-200 dark:border-stone-700">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
        <h3 className="text-base font-bold text-stone-800 dark:text-stone-200">புள்ளிவிவரங்களை ஏற்றுவதில் தோல்வி</h3>
        <p className="text-xs text-stone-500 mt-1 mb-4">{error}</p>
        <button
          onClick={loadStats}
          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition"
        >
          மீண்டும் முயற்சி
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Banner with Quick Actions */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-stone-900 via-stone-850 to-stone-950 text-white border border-stone-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-amber-500/20 text-amber-300 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>நிர்வாக மேலாண்மை தளம் (Admin Panel)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold font-serif">
            வரவேற்கிறோம், மெய்மை ஆசிரியர் குழு
          </h2>
          <p className="text-stone-300 text-xs sm:text-sm max-w-xl leading-relaxed">
            மெய்மை இதழின் கட்டுரைகள், வாசகர் சந்தாக்கள் மற்றும் பகுப்பாய்வுகளை இங்கிருந்து நிர்வகிக்கலாம்.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => onNavigateTab('aistudio')}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI கட்டுரை உருவாக்கு</span>
          </button>
          <button
            onClick={() => {
              if (onCreateArticle) onCreateArticle();
              else onNavigateTab('articles');
            }}
            className="flex items-center gap-2 px-4 py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-200 hover:text-white border border-stone-700 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>புதிய கட்டுரை எழுது</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Published Articles */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm transition hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500 dark:text-stone-400">வெளியிடப்பட்டவை</span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-serif text-stone-900 dark:text-stone-100">{stats.publishedArticles}</span>
            <span className="text-xs text-stone-500">கட்டுரைகள்</span>
          </div>
          <p className="mt-2 text-[11px] text-stone-400">மொத்தம்: {stats.totalArticles} பதிவுகள்</p>
        </div>

        {/* Drafts */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm transition hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500 dark:text-stone-400">வரைவுகள் (Drafts)</span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-serif text-stone-900 dark:text-stone-100">{stats.draftArticles}</span>
            <span className="text-xs text-stone-500">காத்திருப்பில்</span>
          </div>
          <p className="mt-2 text-[11px] text-stone-400">திட்டமிடப்பட்டவை: {stats.totalScheduled}</p>
        </div>

        {/* Total Views */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm transition hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500 dark:text-stone-400">மொத்த பார்வைகள்</span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <Eye className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-serif text-stone-900 dark:text-stone-100">
              {stats.totalViews.toLocaleString()}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
            <TrendingUp className="w-3 h-3" /> வாசகர் ஈடுபாடு
          </p>
        </div>

        {/* Total Likes */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm transition hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500 dark:text-stone-400">விருப்பங்கள் (Likes)</span>
            <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
              <Heart className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-serif text-stone-900 dark:text-stone-100">
              {stats.totalLikes.toLocaleString()}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-stone-400">வாசகர்களின் ஆதரவு</p>
        </div>

        {/* Newsletter Subscribers */}
        <div className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm transition hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500 dark:text-stone-400">சந்தாதாரர்கள்</span>
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-bold font-serif text-stone-900 dark:text-stone-100">
              {stats.totalSubscribers.toLocaleString()}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-purple-600 dark:text-purple-400 font-medium">மின்னஞ்சல் வாசகர்கள்</p>
        </div>
      </div>

      {/* Category Breakdown & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Categories Distribution */}
        <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm lg:col-span-1 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-600" />
                <span>பிரிவு வாரியாக கட்டுரைகள்</span>
              </h3>
              <button
                onClick={() => onNavigateTab('categories')}
                className="text-xs text-amber-600 hover:text-amber-700 font-medium flex items-center gap-1"
              >
                <span>நிர்வகி</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
            
            <div className="space-y-3 mt-4">
              {Object.entries(CATEGORIES).map(([catId, cat]) => {
                const count = stats.categoryCounts[catId] || 0;
                const pct = stats.totalArticles > 0 ? Math.round((count / stats.totalArticles) * 100) : 0;
                return (
                  <div key={catId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700 dark:text-stone-300">{cat.name}</span>
                      <span className="text-stone-500 font-bold">{count} ({pct}%)</span>
                    </div>
                    <div className="w-full bg-stone-100 dark:bg-stone-800 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-amber-600 h-full rounded-full transition-all duration-500" 
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-stone-100 dark:border-stone-800 text-xs text-stone-500">
            மொத்தம் {Object.keys(CATEGORIES).length} முக்கிய ஆராய்ச்சித் துறைகள் செயல்படுகின்றன.
          </div>
        </div>

        {/* Recent Articles Table */}
        <div className="p-6 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-600" />
              <span>சமீபத்திய கட்டுரைகள்</span>
            </h3>
            <button
              onClick={() => onNavigateTab('articles')}
              className="text-xs text-amber-600 hover:text-amber-700 font-medium flex items-center gap-1"
            >
              <span>அனைத்தையும் காண்க</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-100 dark:border-stone-800 text-stone-400 uppercase tracking-wider">
                  <th className="pb-3 font-semibold">தலைப்பு</th>
                  <th className="pb-3 font-semibold">பிரிவு</th>
                  <th className="pb-3 font-semibold">நிலை</th>
                  <th className="pb-3 font-semibold text-right">பார்வைகள்</th>
                  <th className="pb-3 font-semibold text-right">செயல்கள்</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {stats.recentArticles.map(article => (
                  <tr key={article.id} className="hover:bg-stone-50/50 dark:hover:bg-stone-800/30 transition">
                    <td className="py-3 pr-4 font-medium text-stone-800 dark:text-stone-200 max-w-xs truncate">
                      {article.title}
                    </td>
                    <td className="py-3 pr-4 text-stone-500 whitespace-nowrap">
                      {article.categoryName}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {article.status === 'draft' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          வரைவு
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          வெளியானது
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right font-medium text-stone-600 dark:text-stone-400 whitespace-nowrap">
                      {article.views}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => {
                          if (onEditArticle) onEditArticle(article);
                          else onNavigateTab('articles');
                        }}
                        className="text-amber-600 hover:text-amber-700 font-bold hover:underline"
                      >
                        திருத்து
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
