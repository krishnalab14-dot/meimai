import React, { useState, useEffect } from 'react';
import { 
  Layers, 
  Plus, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  BookOpen, 
  X, 
  Save, 
  Sparkles,
  HelpCircle,
  Compass,
  Flame,
  Globe,
  Star
} from 'lucide-react';
import { CategoryInfo } from '../../types';
import { fetchCategoriesApi, createCategoryApi, updateCategoryApi, deleteCategoryApi } from '../../lib/api';
import { CATEGORIES } from '../../data/categories';

export const CategoryManagerTab: React.FC = () => {
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form Fields
  const [formId, setFormId] = useState('');
  const [formName, setFormName] = useState('');
  const [formEnglishName, setFormEnglishName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formBadgeClass, setFormBadgeClass] = useState('bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800');
  const [formThemeColor, setFormThemeColor] = useState('amber');
  const [formAccentColor, setFormAccentColor] = useState('#b45309');
  const [formIconName, setFormIconName] = useState('BookOpen');

  // Saving / Delete states
  const [isSaving, setIsSaving] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<CategoryInfo | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchCategoriesApi();
      if (data && data.length > 0) {
        setCategories(data);
      } else {
        // Fallback to static CATEGORIES
        const staticList: CategoryInfo[] = Object.values(CATEGORIES);
        setCategories(staticList);
      }
    } catch (err: any) {
      console.error('Failed to load categories:', err);
      const staticList: CategoryInfo[] = Object.values(CATEGORIES);
      setCategories(staticList);
    } finally {
      setIsLoading(false);
    }
  };

  const openCreateModal = () => {
    setIsEditing(false);
    setEditingId(null);
    setFormId('');
    setFormName('');
    setFormEnglishName('');
    setFormDescription('');
    setFormBadgeClass('bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800');
    setFormThemeColor('amber');
    setFormAccentColor('#b45309');
    setFormIconName('BookOpen');
    setError(null);
    setActionSuccess(null);
    setIsModalOpen(true);
  };

  const openEditModal = (cat: CategoryInfo) => {
    setIsEditing(true);
    setEditingId(cat.id);
    setFormId(cat.id);
    setFormName(cat.name);
    setFormEnglishName(cat.englishName);
    setFormDescription(cat.description || '');
    setFormBadgeClass(cat.badgeClass || '');
    setFormThemeColor(cat.themeColor || 'amber');
    setFormAccentColor(cat.accentColor || '#b45309');
    setFormIconName(cat.iconName || 'BookOpen');
    setError(null);
    setActionSuccess(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || (!isEditing && !formId.trim())) {
      setError('பிரிவு பெயர் மற்றும் அடையாளக் குறியீடு (ID) கட்டாயம் தேவை.');
      return;
    }

    setIsSaving(true);
    setError(null);

    const payload: Partial<CategoryInfo> = {
      id: formId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
      name: formName.trim(),
      englishName: formEnglishName.trim() || formName.trim(),
      description: formDescription.trim(),
      badgeClass: formBadgeClass.trim(),
      themeColor: formThemeColor.trim(),
      accentColor: formAccentColor.trim(),
      iconName: formIconName.trim(),
    };

    try {
      if (isEditing && editingId) {
        await updateCategoryApi(editingId, payload);
        setActionSuccess('பிரிவு வெற்றிகரமாக புதுப்பிக்கப்பட்டது.');
      } else {
        await createCategoryApi(payload);
        setActionSuccess('புதிய பிரிவு வெற்றிகரமாக உருவாக்கப்பட்டது.');
      }
      await loadCategories();
      setTimeout(() => {
        setIsModalOpen(false);
      }, 1000);
    } catch (err: any) {
      console.error('Failed to save category:', err);
      setError(err?.message || 'பிரிவை சேமிப்பதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingCategory) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteCategoryApi(deletingCategory.id);
      await loadCategories();
      setDeletingCategory(null);
    } catch (err: any) {
      console.error('Failed to delete category:', err);
      setError(err?.message || 'பிரிவை நீக்குவதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
            பிரிவு மேலாளர் (Category Manager)
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            கட்டுரைகளின் துறைகள், வர்ண அடையாளங்கள் மற்றும் சின்னங்களை நிர்வகிக்கவும்.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>புதிய பிரிவு சேர்க்க</span>
        </button>
      </div>

      {/* Global Error/Notice */}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Categories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="p-5 rounded-2xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shadow-sm flex flex-col justify-between transition hover:border-amber-500/50"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">{cat.name}</h3>
                    <p className="text-[11px] text-stone-400 font-mono">ID: {cat.id} • {cat.englishName}</p>
                  </div>
                </div>

                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${cat.badgeClass}`}>
                  {cat.themeColor || 'Tag'}
                </span>
              </div>

              <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2 leading-relaxed">
                {cat.description || 'விளக்கம் எதுவும் சேர்க்கப்படவில்லை.'}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                <span>Icon: {cat.iconName || 'BookOpen'}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => openEditModal(cat)}
                  className="flex items-center gap-1 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>திருத்து</span>
                </button>
                <button
                  onClick={() => setDeletingCategory(cat)}
                  className="flex items-center gap-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>நீக்கு</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* CREATE / EDIT CATEGORY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="p-4 sm:px-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between bg-stone-50 dark:bg-stone-850">
              <div className="flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-amber-600" />
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                  {isEditing ? 'பிரிவைத் திருத்துதல்' : 'புதிய பிரிவு உருவாக்குதல்'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-4">
              {actionSuccess && (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    குறியீடு (ID / Slug) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isEditing}
                    value={formId}
                    onChange={(e) => setFormId(e.target.value)}
                    placeholder="e.g. archaeology"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    ஆங்கிலப் பெயர் (English Name)
                  </label>
                  <input
                    type="text"
                    value={formEnglishName}
                    onChange={(e) => setFormEnglishName(e.target.value)}
                    placeholder="Archaeology & Discoveries"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  தமிழ்ப் பெயர் (Tamil Display Name) *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="தொல்லியல் & அகழ்வாய்வு"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  விளக்க உரை (Description)
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="இந்த பிரிவின் கட்டுரைகள் பற்றிய சிறு விளக்கம்..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    வண்ணப் பெயர் (Theme Color)
                  </label>
                  <input
                    type="text"
                    value={formThemeColor}
                    onChange={(e) => setFormThemeColor(e.target.value)}
                    placeholder="amber, emerald, blue, purple"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                    சின்னம் (Icon Name)
                  </label>
                  <input
                    type="text"
                    value={formIconName}
                    onChange={(e) => setFormIconName(e.target.value)}
                    placeholder="BookOpen, Sparkles, Compass"
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl"
                >
                  ரத்து செய்
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'சேமிக்கப்படுகிறது...' : isEditing ? 'புதுப்பி' : 'உருவாக்கு'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      {deletingCategory && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-red-600">
              <div className="p-2.5 bg-red-100 dark:bg-red-950 rounded-xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">பிரிவை நீக்க வேண்டுமா?</h3>
                <p className="text-xs text-stone-500">பிரிவு: {deletingCategory.name} ({deletingCategory.id})</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingCategory(null)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl"
              >
                ரத்து செய்
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-sm transition disabled:opacity-50"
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
