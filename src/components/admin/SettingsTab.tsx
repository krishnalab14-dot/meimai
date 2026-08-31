import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  KeyRound, 
  ShieldCheck, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  Lock, 
  Globe, 
  User, 
  Mail, 
  RotateCcw,
  Sliders
} from 'lucide-react';
import { SiteSettings } from '../../types';
import { fetchAdminSettingsApi, updateAdminSettingsApi, changeAdminPasswordApi, resetArticlesApi } from '../../lib/api';
import { useArticleStore } from '../../store/useArticleStore';

export const SettingsTab: React.FC = () => {
  const { fetchArticles } = useArticleStore();

  // Site Settings Form
  const [siteTitle, setSiteTitle] = useState('மெய்மை (Meymai)');
  const [siteTagline, setSiteTagline] = useState('மறைக்கப்பட்ட உண்மைகளும் ஆச்சரியமூட்டும் அறிவியலும்');
  const [siteDescription, setSiteDescription] = useState('வரலாற்று மர்மங்கள், அறிவியல் அதிசயங்கள், பிரபஞ்ச ரகசியங்கள் குறித்த நம்பகமான தமிழ் ஆராய்ச்சிக் கட்டுரைகள்.');
  const [defaultAuthor, setDefaultAuthor] = useState('மெய்மை ஆசிரியர் குழு');
  const [defaultAuthorRole, setDefaultAuthorRole] = useState('ஆராய்ச்சியாளர் & கட்டுரையாளர்');
  const [contactEmail, setContactEmail] = useState('contact@meymai.org');
  const [articlesPerPage, setArticlesPerPage] = useState('6');

  // Password Change Form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Status & Feedback
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [isResettingDb, setIsResettingDb] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const res = await fetchAdminSettingsApi();
      const s = res.settings;
      if (s) {
        if (s.site_title) setSiteTitle(s.site_title);
        if (s.site_tagline) setSiteTagline(s.site_tagline);
        if (s.site_description) setSiteDescription(s.site_description);
        if (s.default_author_name) setDefaultAuthor(s.default_author_name);
        if (s.default_author_role) setDefaultAuthorRole(s.default_author_role);
        if (s.contact_email) setContactEmail(s.contact_email);
        if (s.articles_per_page) setArticlesPerPage(String(s.articles_per_page));
      }
    } catch (err: any) {
      console.error('Failed to load settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsSuccess(null);
    setSettingsError(null);

    try {
      const updates: Partial<SiteSettings> = {
        site_title: siteTitle.trim(),
        site_tagline: siteTagline.trim(),
        site_description: siteDescription.trim(),
        default_author_name: defaultAuthor.trim(),
        default_author_role: defaultAuthorRole.trim(),
        contact_email: contactEmail.trim(),
        articles_per_page: articlesPerPage.trim(),
      };

      await updateAdminSettingsApi(updates);
      setSettingsSuccess('தள அமைப்புகள் வெற்றிகரமாக சேமிக்கப்பட்டன.');
      setTimeout(() => setSettingsSuccess(null), 3500);
    } catch (err: any) {
      console.error('Failed to save settings:', err);
      setSettingsError(err?.message || 'அமைப்புகளைச் சேமிப்பதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSuccess(null);
    setPasswordError(null);

    if (!currentPassword) {
      setPasswordError('தற்போதைய கடவுச்சொல்லை உள்ளிடவும்.');
      return;
    }
    if (newPassword.length < 4) {
      setPasswordError('புதிய கடவுச்சொல் குறைந்தது 4 எழுத்துக்கள் இருக்க வேண்டும்.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('புதிய கடவுச்சொற்கள் பொருந்தவில்லை.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await changeAdminPasswordApi(currentPassword, newPassword);
      setPasswordSuccess('நிர்வாக கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(null), 3500);
    } catch (err: any) {
      console.error('Failed to change password:', err);
      setPasswordError(err?.message || 'கடவுச்சொல்லை மாற்றுவதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleResetDatabase = async () => {
    if (!window.confirm('எச்சரிக்கை: தரவுத்தளத்தை ஆரம்ப நிலைக்கு மீட்டமைக்க வேண்டுமா? இது ஏற்கனவே உள்ள கட்டுரைகளை ஆரம்ப மாதிரி கட்டுரைகளாக மாற்றும்.')) {
      return;
    }

    setIsResettingDb(true);
    setResetSuccess(null);
    try {
      await resetArticlesApi();
      await fetchArticles(true);
      setResetSuccess('தரவுத்தளம் வெற்றிகரமாக மீட்டமைக்கப்பட்டது.');
      setTimeout(() => setResetSuccess(null), 3500);
    } catch (err: any) {
      console.error('Failed to reset database:', err);
      alert('மீட்டமைப்பில் பிழை ஏற்பட்டது.');
    } finally {
      setIsResettingDb(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
          தள அமைப்புகள் & பாதுகாப்பு (Settings)
        </h2>
        <p className="text-xs text-stone-500 mt-0.5">
          தளத்தின் மெட்டாடேட்டா, ஆசிரியர் பெயர்கள் மற்றும் நிர்வாகி கடவுச்சொல்லை உள்ளமைக்கவும்.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* SITE METADATA & CONFIGURATION */}
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-sm space-y-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100 dark:border-stone-800">
            <Globe className="w-5 h-5 text-amber-600" />
            <div>
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">தளத்தின் பொது அமைப்புகள்</h3>
              <p className="text-xs text-stone-500">தலைப்பு, அடைமொழி மற்றும் ஆசிரியர் தகவல்கள்</p>
            </div>
          </div>

          {settingsSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{settingsSuccess}</span>
            </div>
          )}
          {settingsError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{settingsError}</span>
            </div>
          )}

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">தளப் பெயர் (Site Title)</label>
              <input
                type="text"
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">அடைமொழி (Tagline)</label>
              <input
                type="text"
                value={siteTagline}
                onChange={(e) => setSiteTagline(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">தள விளக்கம் (SEO Description)</label>
              <textarea
                rows={2}
                value={siteDescription}
                onChange={(e) => setSiteDescription(e.target.value)}
                className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">இயல்புநிலை ஆசிரியர்</label>
                <input
                  type="text"
                  value={defaultAuthor}
                  onChange={(e) => setDefaultAuthor(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">ஆசிரியர் பதவி/பொறுப்பு</label>
                <input
                  type="text"
                  value={defaultAuthorRole}
                  onChange={(e) => setDefaultAuthorRole(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">தொடர்பு மின்னஞ்சல்</label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">பக்கத்திற்கு கட்டுரைகள்</label>
                <input
                  type="number"
                  min={3}
                  max={24}
                  value={articlesPerPage}
                  onChange={(e) => setArticlesPerPage(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSavingSettings}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingSettings ? 'சேமிக்கப்படுகிறது...' : 'அமைப்புகளைச் சேமி'}</span>
            </button>
          </form>
        </div>

        {/* SECURITY & ADMIN PASSWORD CHANGE */}
        <div className="space-y-6">
          {/* Change Password Card */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-sm space-y-6">
            <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100 dark:border-stone-800">
              <KeyRound className="w-5 h-5 text-amber-600" />
              <div>
                <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">நிர்வாகி கடவுச்சொல் மாற்றம்</h3>
                <p className="text-xs text-stone-500">நிர்வாக பலகைக்கான அணுகல் கடவுச்சொல்லைப் புதுப்பிக்கவும்</p>
              </div>
            </div>

            {passwordSuccess && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}
            {passwordError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  தற்போதைய கடவுச்சொல் (Current Password) *
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="தற்போதைய கடவுச்சொல்..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  புதிய கடவுச்சொல் (New Password) *
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="குறைந்தது 4 எழுத்துக்கள்..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  புதிய கடவுச்சொல்லை உறுதிப்படுத்துக (Confirm New Password) *
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="மீண்டும் புதிய கடவுச்சொல்..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={isChangingPassword}
                className="flex items-center justify-center gap-2 w-full py-2.5 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-stone-200 text-white dark:text-stone-900 text-xs font-bold rounded-xl transition shadow-sm cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isChangingPassword ? 'மாற்றப்படுகிறது...' : 'கடவுச்சொல்லை மாற்று'}</span>
              </button>
            </form>
          </div>

          {/* Database Reset Helper */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-6 shadow-sm space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-stone-100 dark:border-stone-800">
              <RotateCcw className="w-5 h-5 text-rose-600" />
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">மாதிரித் தரவுகளை மீட்டமை</h3>
                <p className="text-xs text-stone-500">துவக்க மாதிரி கட்டுரைகளை தரவுத்தளத்தில் மீண்டும் நிறுவுகிறது</p>
              </div>
            </div>

            {resetSuccess && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs">
                {resetSuccess}
              </div>
            )}

            <p className="text-xs text-stone-500 leading-relaxed">
              மாதிரி கட்டுரைகளை மீட்டமைத்தால் ஆரம்ப 8 முதன்மை ஆய்வுக் கட்டுரைகள் தரவுத்தளத்தில் மீண்டும் நிறுவப்படும்.
            </p>

            <button
              onClick={handleResetDatabase}
              disabled={isResettingDb}
              className="flex items-center justify-center gap-2 w-full py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isResettingDb ? 'animate-spin' : ''}`} />
              <span>{isResettingDb ? 'மீட்டமைக்கப்படுகிறது...' : 'துவக்கத் தரவை மீட்டமை'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
