import React, { useState, useEffect, useMemo } from 'react';
import { 
  FileText, 
  Search, 
  Plus, 
  Edit3, 
  Trash2, 
  Eye, 
  CheckCircle2, 
  Clock, 
  Star, 
  Filter, 
  ExternalLink,
  ChevronLeft, 
  ChevronRight,
  AlertTriangle,
  X,
  Save,
  Image as ImageIcon,
  Tag,
  BookOpen,
  User,
  Sliders,
  Sparkles
} from 'lucide-react';
import Markdown from 'react-markdown';
import { Article, CategoryId } from '../../types';
import { CATEGORIES } from '../../data/categories';
import { useArticleStore } from '../../store/useArticleStore';
import { updateArticleApi, deleteArticleApi, createArticleApi } from '../../lib/api';
import { ArticleCover } from '../ArticleCover';
import { CoverImagePicker } from './CoverImagePicker';

interface ArticleManagerTabProps {
  initialEditingArticle?: Article | null;
  onClearInitialEditingArticle?: () => void;
  onOpenAIStudio?: () => void;
}

export const ArticleManagerTab: React.FC<ArticleManagerTabProps> = ({
  initialEditingArticle,
  onClearInitialEditingArticle,
  onOpenAIStudio,
}) => {
  const {
    articles,
    adminArticles,
    isAdminArticlesLoading,
    fetchArticles,
    fetchAdminArticles,
    setSelectedArticle,
    setShowAdminPanel,
  } = useArticleStore();

  // Load full admin article list (including drafts) when Article Manager mounts
  useEffect(() => {
    fetchAdminArticles(adminArticles.length === 0);
  }, []);

  const allAdminArticles = adminArticles.length > 0 || !isAdminArticlesLoading ? adminArticles : articles;
  const draftCount = useMemo(
    () => allAdminArticles.filter((a) => a.status === 'draft').length,
    [allAdminArticles]
  );

  // Search & Filter State
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'featured'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  // Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);

  // Form Fields
  const [formTitle, setFormTitle] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formCategory, setFormCategory] = useState<CategoryId>('hidden-history');
  const [formExcerpt, setFormExcerpt] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formThumbnail, setFormThumbnail] = useState('');
  const [formThumbnailCredit, setFormThumbnailCredit] = useState('');
  const [isCoverBusy, setIsCoverBusy] = useState(false);
  const [formReadingTime, setFormReadingTime] = useState(5);
  const [formFeatured, setFormFeatured] = useState(false);
  const [formStatus, setFormStatus] = useState<'published' | 'draft'>('published');
  const [formAuthorName, setFormAuthorName] = useState('மெய்மை ஆசிரியர் குழு');
  const [formAuthorRole, setFormAuthorRole] = useState('ஆராய்ச்சியாளர் & கட்டுரையாளர்');
  const [formAuthorAvatar, setFormAuthorAvatar] = useState('');

  // Preview Mode in Editor
  const [editorMode, setEditorMode] = useState<'edit' | 'preview' | 'split'>('edit');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Delete Confirmation Modal
  const [deletingArticle, setDeletingArticle] = useState<Article | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // If opened with initialEditingArticle
  useEffect(() => {
    if (initialEditingArticle) {
      openEditModal(initialEditingArticle);
      if (onClearInitialEditingArticle) onClearInitialEditingArticle();
    }
  }, [initialEditingArticle]);

  // Open Edit Modal
  const openEditModal = (article: Article) => {
    setIsCreatingNew(false);
    setEditingArticleId(article.id);
    setFormTitle(article.title);
    setFormSlug(article.slug || article.id);
    setFormCategory(article.category);
    setFormExcerpt(article.excerpt);
    setFormContent(article.content_markdown);
    setFormTags(article.tags.join(', '));
    setFormThumbnail(article.thumbnail);
    setFormThumbnailCredit(article.thumbnail_credit || '');
    setFormReadingTime(article.reading_time || 5);
    setFormFeatured(Boolean(article.featured));
    setFormStatus(article.status === 'draft' ? 'draft' : 'published');
    setFormAuthorName(article.author?.name || 'மெய்மை ஆசிரியர் குழு');
    setFormAuthorRole(article.author?.role || 'ஆராய்ச்சியாளர் & கட்டுரையாளர்');
    setFormAuthorAvatar(article.author?.avatar || '');
    setSaveError(null);
    setSaveSuccess(false);
    setIsEditorOpen(true);
  };

  // Open Create Modal
  const openCreateModal = () => {
    setIsCreatingNew(true);
    setEditingArticleId(null);
    setFormTitle('');
    setFormSlug('');
    setFormCategory('hidden-history');
    setFormExcerpt('');
    setFormContent('# புதிய கட்டுரையின் தலைப்பு\n\nஇங்கு உங்கள் கட்டுரையின் உள்ளடக்கத்தை Markdown வடிவில் எழுதவும்...\n\n## துணைத் தலைப்பு\n- முக்கிய புள்ளி 1\n- முக்கிய புள்ளி 2');
    setFormTags('தமிழ், ஆராய்ச்சி, வரலாறு');
    setFormThumbnail('');
    setFormThumbnailCredit('');
    setFormReadingTime(5);
    setFormFeatured(false);
    setFormStatus('published');
    setFormAuthorName('மெய்மை ஆசிரியர் குழு');
    setFormAuthorRole('ஆராய்ச்சியாளர் & கட்டுரையாளர்');
    setFormAuthorAvatar('');
    setSaveError(null);
    setSaveSuccess(false);
    setIsEditorOpen(true);
  };

  // Save Article (Create or Update)
  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formContent.trim()) {
      setSaveError('தலைப்பு மற்றும் உள்ளடக்கம் கட்டாயம் தேவை.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    const tagsArray = formTags.split(',').map(t => t.trim()).filter(Boolean);
    const categoryInfo = CATEGORIES[formCategory];

    const payload: Partial<Article> = {
      title: formTitle.trim(),
      slug: formSlug.trim() || undefined,
      category: formCategory,
      categoryName: categoryInfo?.name || formCategory,
      excerpt: formExcerpt.trim() || formContent.substring(0, 160).replace(/[#*`]/g, '') + '...',
      content_markdown: formContent,
      tags: tagsArray.length > 0 ? tagsArray : ['தமிழ்', 'ஆராய்ச்சி'],
      thumbnail: formThumbnail.trim(),
      thumbnail_credit: formThumbnailCredit.trim() || null,
      reading_time: Number(formReadingTime) || 5,
      featured: formFeatured,
      status: formStatus,
      author: {
        name: formAuthorName.trim() || 'மெய்மை ஆசிரியர் குழு',
        role: formAuthorRole.trim() || 'ஆராய்ச்சியாளர்',
        avatar:
          (formAuthorName.trim() || 'மெய்மை ஆசிரியர் குழு') === 'மெய்மை ஆசிரியர் குழு'
            ? ''
            : formAuthorAvatar.trim(),
      }
    };

    try {
      if (isCreatingNew) {
        await createArticleApi(payload);
      } else if (editingArticleId) {
        await updateArticleApi(editingArticleId, payload);
      }
      await Promise.all([fetchAdminArticles(false), fetchArticles(false)]);
      setSaveSuccess(true);
      setTimeout(() => {
        setIsEditorOpen(false);
      }, 1000);
    } catch (err: any) {
      console.error('Failed to save article:', err);
      setSaveError(err?.message || 'கட்டுரையை சேமிப்பதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle Status directly from table
  const handleToggleStatus = async (article: Article) => {
    const newStatus = article.status === 'draft' ? 'published' : 'draft';
    try {
      await updateArticleApi(article.id, { status: newStatus });
      await Promise.all([fetchAdminArticles(false), fetchArticles(false)]);
    } catch (err) {
      console.error('Failed to toggle status:', err);
    }
  };

  // Toggle Featured directly from table
  const handleToggleFeatured = async (article: Article) => {
    try {
      await updateArticleApi(article.id, { featured: !article.featured });
      await Promise.all([fetchAdminArticles(false), fetchArticles(false)]);
    } catch (err) {
      console.error('Failed to toggle featured:', err);
    }
  };

  // Delete Article
  const handleConfirmDelete = async () => {
    if (!deletingArticle) return;
    setIsDeleting(true);
    try {
      await deleteArticleApi(deletingArticle.id);
      await Promise.all([fetchAdminArticles(false), fetchArticles(false)]);
      setDeletingArticle(null);
    } catch (err) {
      console.error('Failed to delete article:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filter Articles
  const filteredList = useMemo(() => {
    return allAdminArticles.filter(a => {
      // Category filter
      if (selectedCategory !== 'all' && a.category !== selectedCategory) {
        return false;
      }
      // Status filter
      if (statusFilter === 'published' && a.status === 'draft') return false;
      if (statusFilter === 'draft' && a.status !== 'draft') return false;
      if (statusFilter === 'featured' && !a.featured) return false;
      // Search
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const inTitle = a.title.toLowerCase().includes(q);
        const inCategory = a.categoryName.toLowerCase().includes(q);
        const inTags = a.tags.some(t => t.toLowerCase().includes(q));
        if (!inTitle && !inCategory && !inTags) return false;
      }
      return true;
    });
  }, [allAdminArticles, selectedCategory, statusFilter, search]);

  const totalPages = Math.ceil(filteredList.length / itemsPerPage) || 1;
  const paginatedArticles = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredList.slice(start, start + itemsPerPage);
  }, [filteredList, currentPage]);

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
            கட்டுரை மேலாளர் (Article Manager)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            மொத்தம் {allAdminArticles.length} கட்டுரைகள் உள்ளன ({draftCount} வரைவுகள்). திருத்தங்கள், வரைவுகள் மற்றும் முக்கிய கட்டுரைகளை நிர்வகிக்கவும்.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onOpenAIStudio && (
            <button
              onClick={onOpenAIStudio}
              className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 text-xs font-bold rounded-xl transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>AI மூலம் உருவாக்கு</span>
            </button>
          )}
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>புதிய கட்டுரை எழுது</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Search input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="தலைப்பு, குறிச்சொல் அல்லது பிரிவு மூலம் தேடுக..."
            className="w-full pl-9 pr-4 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {/* Filter controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Category dropdown */}
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-700 dark:text-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="all">அனைத்துப் பிரிவுகள்</option>
            {Object.entries(CATEGORIES).map(([id, cat]) => (
              <option key={id} value={id}>{cat.name}</option>
            ))}
          </select>

          {/* Status filter pills */}
          <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-xl text-xs font-medium">
            <button
              onClick={() => { setStatusFilter('all'); setCurrentPage(1); }}
              className={`px-3 py-1 rounded-lg transition ${statusFilter === 'all' ? 'bg-white dark:bg-stone-900 shadow-sm text-stone-900 dark:text-stone-100 font-bold' : 'text-stone-500'}`}
            >
              அனைத்தும்
            </button>
            <button
              onClick={() => { setStatusFilter('published'); setCurrentPage(1); }}
              className={`px-3 py-1 rounded-lg transition ${statusFilter === 'published' ? 'bg-white dark:bg-stone-900 shadow-sm text-emerald-600 font-bold' : 'text-stone-500'}`}
            >
              வெளியானவை
            </button>
            <button
              onClick={() => { setStatusFilter('draft'); setCurrentPage(1); }}
              className={`px-3 py-1 rounded-lg transition ${statusFilter === 'draft' ? 'bg-white dark:bg-stone-900 shadow-sm text-amber-600 font-bold' : 'text-stone-500'}`}
            >
              வரைவுகள் {draftCount > 0 ? `(${draftCount})` : ''}
            </button>
            <button
              onClick={() => { setStatusFilter('featured'); setCurrentPage(1); }}
              className={`px-3 py-1 rounded-lg transition ${statusFilter === 'featured' ? 'bg-white dark:bg-stone-900 shadow-sm text-amber-500 font-bold' : 'text-stone-500'}`}
            >
              முக்கிய கட்டுரை
            </button>
          </div>
        </div>
      </div>

      {/* Articles Table */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-850 text-stone-500 dark:text-stone-400 uppercase tracking-wider font-semibold">
                <th className="py-3 px-4">கட்டுரை விவரம்</th>
                <th className="py-3 px-4">பிரிவு</th>
                <th className="py-3 px-4 text-center">முக்கியத்துவம்</th>
                <th className="py-3 px-4 text-center">நிலை</th>
                <th className="py-3 px-4 text-center">ஈடுபாடு</th>
                <th className="py-3 px-4 text-right">செயல்கள்</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
              {paginatedArticles.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-stone-400">
                    பொருத்தமான கட்டுரைகள் எதுவும் காணப்படவில்லை.
                  </td>
                </tr>
              ) : (
                paginatedArticles.map(article => (
                  <tr key={article.id} className="hover:bg-stone-50/60 dark:hover:bg-stone-800/40 transition">
                    {/* Article Details */}
                    <td className="py-3 px-4 max-w-sm">
                      <div className="flex items-center gap-3">
                        <ArticleCover
                          src={article.thumbnail}
                          alt=""
                          category={article.category}
                          variant="thumb"
                          widthParam={120}
                          className="w-12 h-12 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 dark:text-stone-100 truncate">{article.title}</p>
                          <p className="text-[11px] text-stone-400 truncate mt-0.5">{article.excerpt}</p>
                          <div className="flex items-center gap-2 mt-1 text-[10px] text-stone-500">
                            <span>{article.published_date}</span>
                            <span>•</span>
                            <span>{article.reading_time || 5} நிமிடம்</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="px-2 py-1 rounded-md text-[11px] font-medium bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                        {article.categoryName}
                      </span>
                    </td>

                    {/* Featured toggle */}
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <button
                        onClick={() => handleToggleFeatured(article)}
                        title={article.featured ? 'முக்கிய கட்டுரையிலிருந்து நீக்கு' : 'முக்கிய கட்டுரையாக மாற்று'}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          article.featured 
                            ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400' 
                            : 'text-stone-300 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${article.featured ? 'fill-amber-500' : ''}`} />
                      </button>
                    </td>

                    {/* Status toggle */}
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <button
                        onClick={() => handleToggleStatus(article)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                          article.status === 'draft'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 hover:bg-amber-200'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 hover:bg-emerald-200'
                        }`}
                      >
                        {article.status === 'draft' ? 'வரைவு' : 'வெளியானது'}
                      </button>
                    </td>

                    {/* Engagement */}
                    <td className="py-3 px-4 text-center whitespace-nowrap text-stone-500">
                      <div className="text-[11px]">
                        <div>👁️ {article.views}</div>
                        <div>❤️ {article.likes}</div>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedArticle(article);
                            setShowAdminPanel(false);
                            if (typeof window !== 'undefined') {
                              window.history.pushState(null, '', `/article/${article.slug || article.id}`);
                            }
                          }}
                          title="தளத்தில் காண்க"
                          className="p-1.5 text-stone-500 hover:text-blue-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => openEditModal(article)}
                          title="திருத்து"
                          className="p-1.5 text-stone-500 hover:text-amber-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeletingArticle(article)}
                          title="நீக்கு"
                          className="p-1.5 text-stone-500 hover:text-red-600 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between">
            <span className="text-xs text-stone-500">
              பக்கம் {currentPage} / {totalPages} (மொத்தம் {filteredList.length} கட்டுரைகள்)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="p-1.5 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-600 dark:text-stone-400 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="p-1.5 border border-stone-200 dark:border-stone-700 rounded-lg text-stone-600 dark:text-stone-400 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* FULL-SCREEN RICH-TEXT / MARKDOWN EDITOR MODAL */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:px-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between bg-stone-50 dark:bg-stone-850">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400 rounded-xl">
                  {isCreatingNew ? <Plus className="w-5 h-5" /> : <Edit3 className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                    {isCreatingNew ? 'புதிய கட்டுரை எழுதுதல்' : 'கட்டுரையைத் திருத்துதல்'}
                  </h3>
                  <p className="text-xs text-stone-500">
                    {isCreatingNew ? 'முழுமையான Markdown ஆதரவுடன் புதிய கட்டுரை வெளியிடுக' : `ID: ${editingArticleId}`}
                  </p>
                </div>
              </div>

              {/* Mode switch & Close */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-stone-200 dark:bg-stone-800 p-1 rounded-xl text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setEditorMode('edit')}
                    className={`px-3 py-1 rounded-lg transition ${editorMode === 'edit' ? 'bg-white dark:bg-stone-900 shadow-sm font-bold text-stone-900 dark:text-stone-100' : 'text-stone-500'}`}
                  >
                    எடிட்டர்
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('split')}
                    className={`hidden sm:block px-3 py-1 rounded-lg transition ${editorMode === 'split' ? 'bg-white dark:bg-stone-900 shadow-sm font-bold text-stone-900 dark:text-stone-100' : 'text-stone-500'}`}
                  >
                    இருபக்கம்
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorMode('preview')}
                    className={`px-3 py-1 rounded-lg transition ${editorMode === 'preview' ? 'bg-white dark:bg-stone-900 shadow-sm font-bold text-stone-900 dark:text-stone-100' : 'text-stone-500'}`}
                  >
                    முன்னோட்டம்
                  </button>
                </div>
                <button
                  onClick={() => setIsEditorOpen(false)}
                  className="p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-xl hover:bg-stone-200 dark:hover:bg-stone-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleSaveArticle} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {/* Notifications */}
              {saveError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}
              {saveSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>கட்டுரை வெற்றிகரமாக சேமிக்கப்பட்டது!</span>
                </div>
              )}

              {/* Basic Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Title */}
                <div className="lg:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    கட்டுரைத் தலைப்பு *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="கவர்ச்சிகரமான தமிழ் தலைப்பு..."
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Category */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    பிரிவு *
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as CategoryId)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {Object.entries(CATEGORIES).map(([id, cat]) => (
                      <option key={id} value={id}>{cat.name} ({cat.englishName})</option>
                    ))}
                  </select>
                </div>

                {/* Excerpt */}
                <div className="lg:col-span-3 space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    சுருக்கக் குறிப்பு (Excerpt)
                  </label>
                  <textarea
                    rows={2}
                    value={formExcerpt}
                    onChange={(e) => setFormExcerpt(e.target.value)}
                    placeholder="கட்டுரையின் முக்கிய சுருக்கம் (1-2 வரிகள்)..."
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Cover Image Picker (Link / Upload / No image + Credit) */}
                <div className="sm:col-span-2 lg:col-span-3">
                  <CoverImagePicker
                    value={formThumbnail}
                    credit={formThumbnailCredit}
                    category={formCategory}
                    onChange={setFormThumbnail}
                    onCreditChange={setFormThumbnailCredit}
                    onBusyChange={setIsCoverBusy}
                  />
                </div>

                {/* Tags */}
                <div className="lg:col-span-1 space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    குறிச்சொற்கள் (Tags - கமாவால் பிரிக்கவும்)
                  </label>
                  <input
                    type="text"
                    value={formTags}
                    onChange={(e) => setFormTags(e.target.value)}
                    placeholder="தமிழ், வரலாறு, அறிவியல்"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                {/* Status & Featured controls */}
                <div className="lg:col-span-2 flex flex-wrap items-center gap-4 pt-4">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formStatus === 'published'}
                      onChange={(e) => setFormStatus(e.target.checked ? 'published' : 'draft')}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>உடனே வெளியிடவும் (Publish)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formFeatured}
                      onChange={(e) => setFormFeatured(e.target.checked)}
                      className="rounded text-amber-600 focus:ring-amber-500"
                    />
                    <span>முகப்பு முக்கிய கட்டுரை (Featured)</span>
                  </label>
                </div>
              </div>

              {/* Content Editor & Markdown Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    கட்டுரை உள்ளடக்கம் (Markdown Content) *
                  </label>
                  <span className="text-[11px] text-stone-400">
                    {formContent.length} எழுத்துக்கள்
                  </span>
                </div>

                <div className={`grid gap-4 ${editorMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                  {/* Editor textarea */}
                  {(editorMode === 'edit' || editorMode === 'split') && (
                    <div>
                      <textarea
                        rows={16}
                        required
                        value={formContent}
                        onChange={(e) => setFormContent(e.target.value)}
                        placeholder="Markdown வடிவில் உள்ளடக்கத்தை எழுதவும்..."
                        className="w-full p-4 bg-stone-50 dark:bg-stone-850 font-mono text-xs text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed resize-y"
                      />
                    </div>
                  )}

                  {/* Markdown preview */}
                  {(editorMode === 'preview' || editorMode === 'split') && (
                    <div className="p-4 bg-stone-50/50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl max-h-[420px] overflow-y-auto prose dark:prose-invert prose-stone max-w-none text-xs">
                      <Markdown
                        components={{
                          a: ({ node, href, children, ...props }) => {
                            const safeHref =
                              href && /^(https?:\/\/|mailto:|\/|#)/i.test(href) ? href : undefined;
                            const isExternal = Boolean(safeHref && /^https?:\/\//i.test(safeHref));
                            return (
                              <a
                                href={safeHref}
                                target={isExternal ? '_blank' : undefined}
                                rel={isExternal ? 'noopener noreferrer' : undefined}
                                className="text-amber-700 dark:text-amber-400 underline decoration-amber-600/70 dark:decoration-amber-400/70 underline-offset-2 hover:text-amber-800 dark:hover:text-amber-300 font-medium break-words"
                                {...props}
                              >
                                {children}
                              </a>
                            );
                          },
                        }}
                      >
                        {formContent || '*எந்த உள்ளடக்கமும் எழுதப்படவில்லை.*'}
                      </Markdown>
                    </div>
                  )}
                </div>
              </div>

              {/* Author Customization Accordion/Section */}
              <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700/60 space-y-3">
                <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-amber-600" />
                  <span>ஆசிரியர் விவரங்கள் (Author Metadata)</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">ஆசிரியர் பெயர்</label>
                    <input
                      type="text"
                      value={formAuthorName}
                      onChange={(e) => setFormAuthorName(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">பொறுப்பு / பதவி</label>
                    <input
                      type="text"
                      value={formAuthorRole}
                      onChange={(e) => setFormAuthorRole(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-stone-500 block mb-1">படம் URL</label>
                    <input
                      type="url"
                      value={formAuthorAvatar}
                      onChange={(e) => setFormAuthorAvatar(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Form Actions Footer */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  ரத்து செய்
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isCoverBusy}
                  className="flex items-center gap-2 px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'சேமிக்கப்படுகிறது...' : isCreatingNew ? 'கட்டுரை வெளியிடு' : 'மாற்றங்களைச் சேமி'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingArticle && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-2.5 bg-red-100 dark:bg-red-950 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">கட்டுரையை நீக்க வேண்டுமா?</h3>
                <p className="text-xs text-stone-500">இந்த செயலை மீண்டும் மாற்ற முடியாது.</p>
              </div>
            </div>

            <div className="p-3 bg-stone-50 dark:bg-stone-800 rounded-xl text-xs text-stone-700 dark:text-stone-300 font-medium">
              "{deletingArticle.title}"
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingArticle(null)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                ரத்து செய்
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? 'நீக்கப்படுகிறது...' : 'உறுதியாக நீக்கு'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
