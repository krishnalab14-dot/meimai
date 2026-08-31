import React, { useState } from 'react';
import { Lock, KeyRound, Eye, EyeOff, AlertCircle, RefreshCw, X, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useArticleStore } from '../store/useArticleStore';

interface AdminLoginModalProps {
  onSuccess?: () => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({ onSuccess }) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const { isLoginModalOpen, closeLoginModal, login, isLoading, error, setError } = useAuthStore();
  const { setShowAdminPanel, setSelectedArticle } = useArticleStore();

  if (!isLoginModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('தயவுசெய்து நிர்வாகி கடவுச்சொல்லை உள்ளிடவும்.');
      return;
    }

    const success = await login(password.trim());
    if (success) {
      setPassword('');
      setShowAdminPanel(true);
      setSelectedArticle(null);
      if (typeof window !== 'undefined') {
        window.history.pushState(null, '', '/admin');
      }
      if (onSuccess) onSuccess();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#1E1C1A] w-full max-w-md rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Top Header */}
        <div className="p-6 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between bg-stone-50/70 dark:bg-[#161514]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                நிர்வாகி உள்நுழைவு
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Admin Authentication
              </p>
            </div>
          </div>
          <button
            onClick={closeLoginModal}
            id="admin-login-close-btn"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body & Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
            AI மூலம் கட்டுரை உருவாக்குதல், வரிசை மேலாண்மை மற்றும் கட்டுரைகளை நீக்குதல் போன்ற நிர்வாகப் பணிகளுக்கு கடவுச்சொல் அவசியமாகும்.
          </p>

          {/* Password Input */}
          <div className="space-y-1.5">
            <label 
              htmlFor="admin-password-input" 
              className="block text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300"
            >
              நிர்வாகி கடவுச்சொல் (Admin Password)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <input
                id="admin-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="கடவுச்சொல்லை உள்ளிடவும்..."
                autoFocus
                disabled={isLoading}
                className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-stone-50 dark:bg-stone-900/80 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 text-sm focus:outline-none focus:ring-2 focus:ring-amber-600/40 focus:border-amber-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Error display */}
          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
              <p className="flex-1">{error}</p>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading || !password.trim()}
            id="admin-login-submit-btn"
            className="w-full py-2.5 px-4 rounded-xl bg-amber-700 hover:bg-amber-800 active:bg-amber-900 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm flex items-center justify-center gap-2 shadow-xs transition"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>சரிபார்க்கிறது...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>நிர்வாகியாக உள்நுழைய</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
