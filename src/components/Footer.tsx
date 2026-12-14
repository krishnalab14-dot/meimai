import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Send, ArrowUp, Mail, CheckCircle2, RefreshCw, Users, AlertCircle } from 'lucide-react';
import { CategoryId } from '../types';
import { CATEGORY_LIST } from '../data/categories';
import { fetchNewsletterCountApi, subscribeNewsletterApi } from '../lib/api';
import { useArticleStore } from '../store/useArticleStore';
import { MeimaiLogo } from './MeimaiLogo';

interface FooterProps {
  onNavigate?: (path: string) => void;
  onSelectCategory?: (cat: CategoryId | 'all') => void;
  onOpenAdmin?: () => void;
}

export const Footer: React.FC<FooterProps> = ({ 
  onNavigate, 
  onSelectCategory
}) => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subscribedEmail, setSubscribedEmail] = useState<string | null>(null);
  const [alreadyExisted, setAlreadyExisted] = useState(false);
  const [subscriberCount, setSubscriberCount] = useState<number>(0);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Hidden Easter Egg click tracker (5 clicks within 3 seconds navigates to /admin)
  const secretClicksRef = useRef<number[]>([]);

  const handleGoToAdmin = () => {
    if (onNavigate) {
      onNavigate('/admin');
    } else {
      navigate('/admin');
    }
  };

  const handleSecretClick = () => {
    const now = Date.now();
    const recent = [...secretClicksRef.current.filter((time) => now - time < 3000), now];
    secretClicksRef.current = recent;

    if (recent.length >= 5) {
      secretClicksRef.current = [];
      handleGoToAdmin();
    }
  };

  const { setCurrentCategory, setSelectedArticle, setShowAdminPanel } = useArticleStore();

  useEffect(() => {
    fetchNewsletterCountApi()
      .then(res => setSubscriberCount(res.total || 0))
      .catch(err => console.error('Failed to load subscriber count:', err));
  }, []);

  const handleCategoryClick = (catId: CategoryId) => {
    if (onSelectCategory) {
      onSelectCategory(catId);
    } else {
      setCurrentCategory(catId);
      setSelectedArticle(null);
      setShowAdminPanel(false);
      const targetPath = `/category/${catId}`;
      if (onNavigate) onNavigate(targetPath);
      else if (typeof window !== 'undefined') window.history.pushState(null, '', targetPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    const trimmed = email.trim();
    if (!trimmed) {
      setValidationError('மின்னஞ்சல் முகவரியை உள்ளிடவும்.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setValidationError('சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.');
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await subscribeNewsletterApi(trimmed);
      setSubscriberCount(prev => (result.alreadySubscribed ? prev : prev + 1));
      setSubscribedEmail(trimmed);
      setAlreadyExisted(result.alreadySubscribed);
      setEmail('');
    } catch (err: any) {
      setValidationError(err.message || 'சந்தா பதிவில் பிழை ஏற்பட்டது. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubscribedEmail(null);
    setAlreadyExisted(false);
    setEmail('');
    setValidationError(null);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer id="main-site-footer" className="border-t border-stone-200 dark:border-stone-800 bg-[#F4EFEA] dark:bg-[#121110] text-stone-700 dark:text-stone-300 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-12 mb-12">
          {/* Col 1 & 2: About */}
          <div className="lg:col-span-2 space-y-4">
            <div 
              onClick={handleSecretClick}
              onContextMenu={(e) => e.preventDefault()}
              className="flex items-center gap-3 cursor-pointer select-none [user-select:none] [-webkit-user-select:none] [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent] touch-manipulation"
            >
              <MeimaiLogo className="w-9 h-9 shadow-xs shrink-0" />
              <span className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
                மெய்மை
              </span>
            </div>
            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-sm">
              தீர்க்கப்படாத மர்மங்கள், மறைக்கப்பட்ட தமிழ் வரலாறு, பேரண்ட அறிவியல் மற்றும் விசித்திர உண்மைகளை ஆவணப்படுத்தும் தமிழ் வரலாற்று & அறிவியல் ஆய்விதழ்.
            </p>
          </div>

          {/* Col 3: Categories */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100 mb-4">
              பிரிவுகள் (Categories)
            </h4>
            <ul className="space-y-2 text-sm">
              {CATEGORY_LIST.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => handleCategoryClick(c.id)}
                    className="hover:text-amber-700 dark:hover:text-amber-400 transition cursor-pointer"
                  >
                    {c.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: Topics of Interest */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100 mb-4">
              முக்கிய தலைப்புகள்
            </h4>
            <ul className="space-y-2 text-sm text-stone-600 dark:text-stone-400">
              <li>கீழடி அகழ்வாராய்ச்சி & சங்ககாலம்</li>
              <li>இராஜேந்திர சோழனின் கடற்படைப் பயணம்</li>
              <li>பெர்முடா முக்கோண அறிவியல் ஆய்வுகள்</li>
              <li>ஜேம்ஸ் வெப் விண்வெளிப் புகைப்படங்கள்</li>
              <li>ரூப்குண்ட் எலும்புக்கூடு ஏரி ரகசியங்கள்</li>
            </ul>
          </div>

          {/* Col 5: Newsletter Subscription */}
          <div id="footer-newsletter-section" className="space-y-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100">
                மின்னஞ்சல் சந்தா (Newsletter)
              </h4>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              புதிய வரலாற்றுக் கட்டுரைகள், அறிவியல் மர்மங்கள் மற்றும் ஆய்வுக் குறிப்புகளை மின்னஞ்சலில் உடனுக்குடன் பெறப் பதிவு செய்யுங்கள்.
            </p>

            {subscribedEmail ? (
              <div 
                id="newsletter-confirmation-box"
                className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs space-y-2.5 animate-in fade-in zoom-in-95 duration-200"
              >
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-emerald-950 dark:text-emerald-100">
                      {alreadyExisted ? 'முன்பே பதிவு செய்யப்பட்டுள்ளது!' : 'சந்தா உறுதியானது! (Subscribed)'}
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 leading-normal break-all">
                      <span className="font-semibold text-stone-800 dark:text-stone-200">{subscribedEmail}</span> முகவரிக்கு புதிய கட்டுரைகள் வெளியாகும் போது அறிவிக்கப்படும்.
                    </p>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between border-t border-emerald-200/60 dark:border-emerald-800/40">
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400">
                    வாராந்திர சுருக்கம் • கட்டணம் இல்லை
                  </span>
                  <button
                    onClick={handleReset}
                    className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    மற்றொரு மின்னஞ்சல்
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-2">
                <div className="relative">
                  <input
                    id="newsletter-email-input"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (validationError) setValidationError(null);
                    }}
                    placeholder="உங்கள் மின்னஞ்சல் முகவரி..."
                    className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1.5 focus:ring-amber-600 dark:focus:ring-amber-500 placeholder-stone-400"
                  />
                </div>

                {validationError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    <span>{validationError}</span>
                  </p>
                )}

                <button
                  id="newsletter-submit-btn"
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2 px-3 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-stone-200 text-white dark:text-stone-900 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-75 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>பதிவாகிறது...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>சந்தா பெறுக (Subscribe)</span>
                    </>
                  )}
                </button>

                {subscriberCount > 0 && (
                  <p className="text-[10px] text-stone-500 dark:text-stone-400 flex items-center justify-center gap-1 pt-1">
                    <Users className="w-3 h-3 text-stone-400" />
                    <span>{subscriberCount} வாசகர்கள் இணைந்துள்ளனர்</span>
                  </p>
                )}
              </form>
            )}
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500 dark:text-stone-400">
          <p 
            id="footer-copyright-text" 
            onClick={handleSecretClick}
            onContextMenu={(e) => e.preventDefault()}
            className="select-none [user-select:none] [-webkit-user-select:none] [-webkit-touch-callout:none] [-webkit-tap-highlight-color:transparent] touch-manipulation cursor-default"
          >
            © {new Date().getFullYear()} மெய்மை (Meimai) • அனைத்து உரிமைகளும் பாதுகாக்கப்பட்டவை.
          </p>
          <div className="flex items-center gap-4">
            <span>ஆராய்ச்சி & தமிழ் ஆவணக் களம்</span>
            <a href="/privacy-policy" className="hover:text-stone-700 dark:hover:text-stone-200 transition-colors">தனியுரிமை</a>
            <a href="/terms-of-service" className="hover:text-stone-700 dark:hover:text-stone-200 transition-colors">விதிமுறைகள்</a>
            <a
              href="/admin"
              id="footer-admin-link"
              onClick={(e) => {
                e.preventDefault();
                handleGoToAdmin();
              }}
              className="text-[11px] text-stone-400/80 dark:text-stone-600 hover:text-stone-600 dark:hover:text-stone-400 transition-colors cursor-pointer"
            >
              நிர்வாகி
            </a>
            <button
              onClick={scrollToTop}
              id="scroll-to-top-btn"
              className="p-1.5 rounded-full bg-stone-200 dark:bg-stone-800 hover:bg-stone-300 dark:hover:bg-stone-700 transition text-stone-700 dark:text-stone-300 cursor-pointer"
              title="மேலே செல்ல"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
