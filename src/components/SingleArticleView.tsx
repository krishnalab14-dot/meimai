import React, { useState, useEffect, useMemo } from 'react';
import Markdown from 'react-markdown';
import { 
  ArrowLeft, 
  Clock, 
  Eye, 
  Heart, 
  Bookmark, 
  Share2, 
  Volume2, 
  VolumeX, 
  Check, 
  Copy, 
  MessageCircle, 
  Twitter, 
  Facebook, 
  Send,
  Calendar,
  Tag,
  BookOpen,
  Sparkles,
  ChevronRight,
  ChevronDown,
  ListOrdered,
  AlignLeft,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { Article } from '../types';
import { CATEGORIES } from '../data/categories';
import { ArticleCard } from './ArticleCard';
import { SEOHead } from './SEOHead';
import { ArticleCover, hasRealCoverImage } from './ArticleCover';
import { AuthorAvatar } from './AuthorAvatar';
import { useArticleStore } from '../store/useArticleStore';

interface SingleArticleViewProps {
  article?: Article;
  allArticles?: Article[];
  onNavigate?: (path: string) => void;
  onBack?: () => void;
  onSelectArticle?: (article: Article) => void;
  onBookmark?: (id: string) => void;
  isBookmarked?: boolean;
  onLike?: (id: string) => void;
  isLiked?: boolean;
}

interface TocItem {
  id: string;
  text: string;
}

const generateHeadingId = (text: string): string => {
  const clean = text.replace(/[*_~`#]/g, '').trim();
  const slug = clean
    .toLowerCase()
    .replace(/[^\w\u0B80-\u0BFF]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `section-${slug || 'heading'}`;
};

const ensureClickableSourceLinks = (markdown: string): string => {
  if (!markdown) return '';
  const sourcesHeadingRegex = /(^##\s*மூலங்கள்\s*$)/m;
  const match = markdown.match(sourcesHeadingRegex);
  if (!match || match.index === undefined) {
    return markdown;
  }

  const splitIdx = match.index;
  const bodyPart = markdown.slice(0, splitIdx);
  const sourcesPart = markdown.slice(splitIdx);

  // Convert any bare http(s) URLs in the மூலங்கள் section into Markdown links without touching existing [text](url) links
  const linkedSources = sourcesPart.replace(
    /(^|[\s(>])((https?:\/\/[^\s)<>]+))/gm,
    (fullMatch, prefix, url) => {
      if (prefix === '(') return fullMatch;
      const cleanUrl = url.replace(/[.,;]+$/, '');
      const trailing = url.slice(cleanUrl.length);
      return `${prefix}[${cleanUrl}](${cleanUrl})${trailing}`;
    }
  );

  return bodyPart + linkedSources;
};

export const SingleArticleView: React.FC<SingleArticleViewProps> = ({
  article: propArticle,
  allArticles: propAllArticles,
  onNavigate,
  onBack,
  onSelectArticle,
  onBookmark,
  isBookmarked: propIsBookmarked,
  onLike,
  isLiked: propIsLiked,
}) => {
  const [copied, setCopied] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [fontSizeLevel, setFontSizeLevel] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  // Zustand Store
  const { 
    selectedArticle, 
    articles, 
    bookmarkedIds, 
    likedIds, 
    toggleBookmark, 
    toggleLike, 
    recordView,
    setSelectedArticle 
  } = useArticleStore();

  const article = propArticle || selectedArticle;
  const allArticles = propAllArticles || articles;

  // Extract Table of Contents (TOC) H2 headings
  const tocItems: TocItem[] = useMemo(() => {
    if (!article?.content_markdown) return [];
    const lines = article.content_markdown.split('\n');
    const items: TocItem[] = [];
    const seenIds = new Set<string>();

    for (const line of lines) {
      const match = line.match(/^##\s+(.+)$/);
      if (match) {
        const rawText = match[1].trim();
        const cleanText = rawText.replace(/[*_~`]/g, '').trim();
        let baseId = generateHeadingId(cleanText);
        let id = baseId;
        let count = 1;
        while (seenIds.has(id)) {
          id = `${baseId}-${count++}`;
        }
        seenIds.add(id);
        items.push({ id, text: cleanText });
      }
    }
    return items;
  }, [article?.content_markdown]);

  // Active section tracking on scroll
  useEffect(() => {
    if (tocItems.length === 0) return;

    const handleScrollTracking = () => {
      const scrollY = window.scrollY;
      let currentActive = '';

      for (const item of tocItems) {
        const el = document.getElementById(item.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= 200) {
            currentActive = item.id;
          }
        }
      }

      if (currentActive) {
        setActiveSectionId(currentActive);
      } else if (tocItems.length > 0 && scrollY < 300) {
        setActiveSectionId(tocItems[0].id);
      }
    };

    window.addEventListener('scroll', handleScrollTracking, { passive: true });
    handleScrollTracking();
    return () => window.removeEventListener('scroll', handleScrollTracking);
  }, [tocItems]);

  // Record view on mount
  useEffect(() => {
    if (article) {
      recordView(article.id);
    }
  }, [article?.id]);

  // Scroll Progress listener
  useEffect(() => {
    const handleScroll = () => {
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const totalScrollable = documentHeight - windowHeight;

      if (totalScrollable > 0) {
        const currentProgress = (scrollTop / totalScrollable) * 100;
        setScrollProgress(Math.min(100, Math.max(0, currentProgress)));
      } else {
        setScrollProgress(0);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Web Speech API check
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setSpeechSupported(true);
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!article) return null;

  const categoryConfig = CATEGORIES[article.category] || CATEGORIES['hidden-history'];
  const isBookmarked = propIsBookmarked !== undefined ? propIsBookmarked : bookmarkedIds.includes(article.id);
  const isLiked = propIsLiked !== undefined ? propIsLiked : likedIds.includes(article.id);

  // Calculate related articles from same category or other popular
  const relatedArticles = allArticles
    .filter(a => a.id !== article.id)
    .filter(a => a.category === article.category)
    .slice(0, 3);

  const finalRelated = relatedArticles.length >= 3 
    ? relatedArticles 
    : [...relatedArticles, ...allArticles.filter(a => a.id !== article.id && a.category !== article.category)].slice(0, 3);

  const handleGoBack = () => {
    if (onBack) {
      onBack();
    } else {
      setSelectedArticle(null);
      if (onNavigate) onNavigate('/');
      else if (typeof window !== 'undefined') window.history.pushState(null, '', '/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectRelated = (selected: Article) => {
    if (onSelectArticle) {
      onSelectArticle(selected);
    } else {
      setSelectedArticle(selected);
      const targetPath = `/article/${selected.slug || selected.id}`;
      if (onNavigate) onNavigate(targetPath);
      else if (typeof window !== 'undefined') window.history.pushState(null, '', targetPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBookmarkToggle = () => {
    if (onBookmark) {
      onBookmark(article.id);
    } else {
      toggleBookmark(article.id);
    }
  };

  const handleLikeToggle = () => {
    if (onLike) {
      onLike(article.id);
    } else {
      toggleLike(article.id);
    }
  };

  const handleScrollToSection = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById(id);
    if (element) {
      const yOffset = -140;
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
      setActiveSectionId(id);
      setMobileTocOpen(false);
    }
  };

  const toggleSpeech = () => {
    if (!speechSupported) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      window.speechSynthesis.cancel();
      const cleanText = `${article.title}. ${article.excerpt}. ${article.content_markdown.replace(/[#*_`]/g, '')}`;
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'ta-IN';
      utterance.rate = 0.95;

      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
      setIsSpeaking(true);
    }
  };

  const triggerToast = (msg: string) => {
    setShareToast(msg);
    setTimeout(() => setShareToast(null), 3000);
  };

  const handleCopyLink = async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        triggerToast('கட்டுரை இணைப்பு நகலெடுக்கப்பட்டது!');
        setTimeout(() => setCopied(false), 2500);
      } catch (err) {
        console.error('Failed to copy to clipboard:', err);
      }
    }
  };

  const handleShare = async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
    const shareData = {
      title: article.title,
      text: `${article.title} - மெய்மை (Meimai) தமிழ் ஆய்வுக் களம்`,
      url: shareUrl
    };

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(shareData);
        triggerToast('வெற்றிகரமாக பகிரப்பட்டது!');
        return;
      } catch (err: any) {
        if (err && err.name === 'AbortError') return;
      }
    }

    await handleCopyLink();
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://meimai.app';
  const articleCanonicalUrl = `${origin}/article/${article.slug || article.id}`;
  const shareTitle = encodeURIComponent(article.title);
  const currentUrl = encodeURIComponent(articleCanonicalUrl);

  const shareLinks = {
    whatsapp: `https://api.whatsapp.com/send?text=${shareTitle}%0A${currentUrl}`,
    twitter: `https://twitter.com/intent/tweet?text=${shareTitle}&url=${currentUrl}&via=meimaiblog`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${currentUrl}`,
    telegram: `https://t.me/share/url?url=${currentUrl}&text=${shareTitle}`
  };

  const fontClasses = {
    normal: 'text-base sm:text-lg leading-[1.9]',
    large: 'text-lg sm:text-xl leading-[2.1]',
    xlarge: 'text-xl sm:text-2xl leading-[2.2]'
  };

  return (
    <div className="min-h-screen pb-20">
      {/* Dynamic SEO Meta Tags, OpenGraph & Structured JSON-LD Data */}
      <SEOHead article={article} />

      {/* Reading Progress Bar */}
      <div 
        id="article-reading-progress-track"
        className="fixed top-0 left-0 w-full h-[3px] z-[60] bg-stone-200/50 dark:bg-stone-800/60 pointer-events-none"
        role="progressbar"
        aria-valuenow={Math.round(scrollProgress)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Reading progress"
      >
        <div 
          id="article-reading-progress-bar"
          className="h-full bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 transition-[width] duration-150 ease-out shadow-[0_0_8px_rgba(217,119,6,0.5)]"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Navigation and Back Bar */}
      <div className="sticky top-[89px] z-30 bg-[#FAF8F5]/90 dark:bg-[#181615]/90 backdrop-blur-md border-b border-stone-200 dark:border-stone-800 py-3 mb-8">
        <div className="max-w-4xl mx-auto px-4 flex items-center justify-between">
          <button
            onClick={handleGoBack}
            id="article-back-btn"
            className="flex items-center gap-2 text-sm font-medium text-stone-700 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-400 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>முகப்புக்குத் திரும்பு</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Font size control */}
            <div className="flex items-center bg-stone-200/60 dark:bg-stone-800 rounded-lg p-0.5">
              <button
                onClick={() => setFontSizeLevel('normal')}
                className={`px-2 py-1 text-xs font-semibold rounded ${
                  fontSizeLevel === 'normal' ? 'bg-white dark:bg-stone-700 shadow-xs' : 'text-stone-500'
                }`}
                title="இயல்பான அளவு"
              >
                A
              </button>
              <button
                onClick={() => setFontSizeLevel('large')}
                className={`px-2 py-1 text-sm font-semibold rounded ${
                  fontSizeLevel === 'large' ? 'bg-white dark:bg-stone-700 shadow-xs' : 'text-stone-500'
                }`}
                title="பெரிய அளவு"
              >
                A+
              </button>
              <button
                onClick={() => setFontSizeLevel('xlarge')}
                className={`px-2 py-1 text-base font-semibold rounded ${
                  fontSizeLevel === 'xlarge' ? 'bg-white dark:bg-stone-700 shadow-xs' : 'text-stone-500'
                }`}
                title="மிகப் பெரிய அளவு"
              >
                A++
              </button>
            </div>

            {/* Read Aloud TTS */}
            {speechSupported && (
              <button
                onClick={toggleSpeech}
                id="article-audio-tts-btn"
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition ${
                  isSpeaking
                    ? 'bg-amber-600 border-amber-600 text-white animate-pulse'
                    : 'bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-200'
                }`}
                title="தமிழில் வாசிக்கக் கேள் (Text-to-Speech)"
              >
                {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                <span className="hidden sm:inline">{isSpeaking ? 'நிறுத்து' : 'கேட்க'}</span>
              </button>
            )}

            {/* Share button in Sticky Bar */}
            <button
              onClick={handleShare}
              id="article-sticky-share-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition text-xs font-semibold bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-amber-50 dark:hover:bg-stone-700 hover:text-amber-700 dark:hover:text-amber-400"
              title="கட்டுரையைப் பகிர்க"
            >
              <Share2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">பகிர்</span>
            </button>

            {/* Bookmark */}
            <button
              onClick={handleBookmarkToggle}
              id="article-view-bookmark-btn"
              className={`p-2 rounded-lg border transition ${
                isBookmarked
                  ? 'bg-amber-500 border-amber-500 text-stone-950'
                  : 'bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200'
              }`}
              title={isBookmarked ? 'சேமித்தவை நீக்கு' : 'சேமிக்க'}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>

            {/* Like */}
            <button
              onClick={handleLikeToggle}
              id="article-view-like-btn"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition text-xs font-semibold ${
                isLiked
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-300 text-red-600'
                  : 'bg-stone-100 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current text-red-500' : ''}`} />
              <span>{article.likes || 0}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Article Container */}
      <article className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Header Metadata */}
        <div className="mb-6 max-w-4xl mx-auto">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className={`px-3 py-1 text-xs font-semibold rounded-full ${categoryConfig.badgeClass}`}>
              {categoryConfig.name}
            </span>
            <span className="text-stone-400">•</span>
            <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
              <Calendar className="w-3.5 h-3.5" />
              <span>{article.published_date}</span>
            </div>
            <span className="text-stone-400">•</span>
            <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
              <Clock className="w-3.5 h-3.5" />
              <span>{article.reading_time} நிமிட வாசிப்பு</span>
            </div>
            <span className="text-stone-400">•</span>
            <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
              <Eye className="w-3.5 h-3.5" />
              <span>{article.views.toLocaleString('ta-IN')} பார்வைகள்</span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-4xl font-bold font-serif leading-tight text-stone-900 dark:text-stone-50 mb-4">
            {article.title}
          </h1>

          {/* Lead intro paragraph */}
          <div className="p-4 sm:p-5 rounded-xl bg-amber-500/10 border-l-4 border-amber-600 text-stone-800 dark:text-stone-200 text-base sm:text-lg font-medium leading-relaxed mb-6">
            {article.excerpt}
          </div>

          {/* Author info */}
          <div className="flex items-center justify-between pb-6 border-b border-stone-200 dark:border-stone-800">
            <div className="flex items-center gap-3">
              <AuthorAvatar
                name={article.author.name}
                avatar={article.author.avatar}
                size="lg"
                className="border-2 border-amber-500/30"
              />
              <div>
                <p className="text-sm font-bold text-stone-900 dark:text-stone-100">{article.author.name}</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">{article.author.role}</p>
              </div>
            </div>

            {/* Social Share Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleShare}
                id="article-header-share-btn"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition shadow-xs"
                title="கட்டுரையைப் பகிர்க"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? 'நகலெடுக்கப்பட்டது' : 'பகிர் (Share)'}</span>
              </button>
              <a
                href={shareLinks.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition"
                title="WhatsApp-ல் பகிர்க"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
              <a
                href={shareLinks.twitter}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg bg-sky-500 text-white hover:bg-sky-600 transition"
                title="X (Twitter)-ல் பகிர்க"
              >
                <Twitter className="w-4 h-4" />
              </a>
              <a
                href={shareLinks.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition"
                title="Facebook-ல் பகிர்க"
              >
                <Facebook className="w-4 h-4" />
              </a>
              <button
                onClick={handleCopyLink}
                id="article-header-copy-btn"
                className="p-2 rounded-lg bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-300 dark:hover:bg-stone-600 transition relative"
                title="இணைப்பை நகலெடுக்க"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* Featured Image or Neutral Category Placeholder */}
        <figure className="mb-8 max-w-4xl mx-auto">
          <div className="rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-800 shadow-md">
            <ArticleCover
              src={article.thumbnail}
              alt={article.title}
              category={article.category}
              variant="detail"
              widthParam={1200}
              className="w-full max-h-[500px] object-cover"
            />
          </div>
          {hasRealCoverImage(article.thumbnail) && article.thumbnail_credit?.trim() && (
            <figcaption className="mt-2 px-1 text-xs text-stone-500 dark:text-stone-400 text-right">
              {article.thumbnail_credit.trim()}
            </figcaption>
          )}
        </figure>

        {/* Mobile Table of Contents Accordion */}
        {tocItems.length > 0 && (
          <div className="lg:hidden mb-8 max-w-4xl mx-auto bg-stone-100 dark:bg-stone-900/90 rounded-2xl border border-stone-200 dark:border-stone-800 overflow-hidden">
            <button
              onClick={() => setMobileTocOpen(!mobileTocOpen)}
              id="mobile-toc-toggle-btn"
              className="w-full p-4 flex items-center justify-between text-left font-bold font-serif text-stone-900 dark:text-stone-100"
            >
              <span className="flex items-center gap-2 text-sm">
                <ListOrdered className="w-4 h-4 text-amber-600" />
                <span>பொருளடக்கம் (Table of Contents - {tocItems.length} பிரிவுகள்)</span>
              </span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${mobileTocOpen ? 'rotate-180' : ''}`} />
            </button>

            {mobileTocOpen && (
              <div className="px-4 pb-4 pt-1 border-t border-stone-200/60 dark:border-stone-800/60 space-y-1 text-xs">
                {tocItems.map((item, idx) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    onClick={(e) => handleScrollToSection(item.id, e)}
                    className={`block py-2 px-3 rounded-lg transition ${
                      activeSectionId === item.id
                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold'
                        : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/50 dark:hover:bg-stone-800'
                    }`}
                  >
                    <span className="text-amber-600 mr-2 font-mono">{idx + 1}.</span>
                    <span>{item.text}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Grid Layout: Content + Sticky Desktop TOC Sidebar */}
        <div className={`grid grid-cols-1 ${tocItems.length > 0 ? 'lg:grid-cols-12 lg:gap-10' : ''}`}>
          {/* Main Markdown Article Column */}
          <div className={tocItems.length > 0 ? 'lg:col-span-8' : 'max-w-4xl mx-auto'}>
            <div className={`tamil-prose text-stone-800 dark:text-stone-200 ${fontClasses[fontSizeLevel]}`}>
              <div className="markdown-body">
                <Markdown
                  components={{
                    h2: ({ node, children, ...props }) => {
                      const text = React.Children.toArray(children)
                        .map((child) => (typeof child === 'string' ? child : ''))
                        .join('');
                      const id = generateHeadingId(text);
                      return (
                        <h2
                          id={id}
                          className="scroll-mt-32 font-serif text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 mt-8 mb-4 pt-4 border-t border-stone-200/60 dark:border-stone-800/60 flex items-center gap-2 group"
                          {...props}
                        >
                          <span className="text-amber-600 dark:text-amber-500 opacity-80 select-none">#</span>
                          <span>{children}</span>
                        </h2>
                      );
                    },
                    a: ({ node, href, children, ...props }) => {
                      const safeHref =
                        href && /^(https?:\/\/|mailto:|\/|#)/i.test(href) ? href : undefined;
                      const isExternal = Boolean(safeHref && /^https?:\/\//i.test(safeHref));
                      return (
                        <a
                          href={safeHref}
                          target={isExternal ? '_blank' : undefined}
                          rel={isExternal ? 'noopener noreferrer' : undefined}
                          className="text-amber-700 dark:text-amber-400 underline decoration-amber-600/70 dark:decoration-amber-400/70 underline-offset-2 hover:text-amber-800 dark:hover:text-amber-300 font-medium break-words transition-colors"
                          {...props}
                        >
                          {children}
                        </a>
                      );
                    }
                  }}
                >
                  {ensureClickableSourceLinks(article.content_markdown)}
                </Markdown>
              </div>
            </div>

            {/* SEO Tags */}
            <div className="mt-10 pt-6 border-t border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider text-stone-500">
                <Tag className="w-3.5 h-3.5" />
                <span>குறிச்சொற்கள் (Tags)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {article.tags.map((tag, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-sm font-medium border border-stone-200 dark:border-stone-700"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Social Share & Feedback Box */}
            <div className="my-10 p-6 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-600/5 to-transparent border border-amber-500/20 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="font-bold text-stone-900 dark:text-stone-100 font-serif text-lg">
                  இந்தக் கட்டுரை உங்களுக்குப் பிடித்திருந்ததா?
                </h4>
                <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
                  தமிழ் வரலாற்றையும் அறிவியலையும் உலகறியச் செய்ய உங்கள் நண்பர்களுடன் பகிருங்கள்!
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleLikeToggle}
                  id="article-bottom-like-btn"
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold shadow-xs transition ${
                    isLiked
                      ? 'bg-red-500 text-white'
                      : 'bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-700'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                  <span>விருப்பம் ({article.likes || 0})</span>
                </button>

                <button
                  onClick={handleShare}
                  id="article-bottom-share-btn"
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-xs transition"
                  title="கட்டுரையைப் பகிர்க"
                >
                  <Share2 className="w-4 h-4" />
                  <span>பகிர் (Share)</span>
                </button>

                <a
                  href={shareLinks.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition"
                  title="WhatsApp-ல் பகிர்க"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </div>

          {/* Desktop Sticky Table of Contents Sidebar */}
          {tocItems.length > 0 && (
            <div className="hidden lg:block lg:col-span-4">
              <aside className="sticky top-36 space-y-5">
                <div className="bg-white dark:bg-stone-900/90 rounded-2xl p-5 border border-stone-200 dark:border-stone-800 shadow-sm backdrop-blur-md">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-stone-200/80 dark:border-stone-800/80">
                    <h3 className="text-sm font-bold font-serif text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <ListOrdered className="w-4 h-4 text-amber-600" />
                      <span>பொருளடக்கம் (TOC)</span>
                    </h3>
                    <span className="text-[11px] font-semibold text-stone-500 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-full">
                      {tocItems.length} பிரிவுகள்
                    </span>
                  </div>

                  {/* TOC List */}
                  <nav className="space-y-1 max-h-[calc(100vh-280px)] overflow-y-auto pr-1">
                    {tocItems.map((item, idx) => {
                      const isActive = activeSectionId === item.id;
                      return (
                        <a
                          key={item.id}
                          href={`#${item.id}`}
                          onClick={(e) => handleScrollToSection(item.id, e)}
                          className={`group flex items-start gap-2 py-2 px-2.5 rounded-lg text-xs transition-all duration-150 ${
                            isActive
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold shadow-xs'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800/60'
                          }`}
                        >
                          <span className={`font-mono text-[11px] shrink-0 mt-0.5 ${isActive ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-stone-400 group-hover:text-amber-600'}`}>
                            {(idx + 1).toString().padStart(2, '0')}
                          </span>
                          <span className="line-clamp-2 leading-snug">
                            {item.text}
                          </span>
                        </a>
                      );
                    })}
                  </nav>

                  {/* Reading Progress Percentage */}
                  <div className="mt-4 pt-3 border-t border-stone-200/80 dark:border-stone-800/80 flex items-center justify-between text-[11px] text-stone-500">
                    <span>வாசிப்பு முன்னேற்றம்</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">{Math.round(scrollProgress)}%</span>
                  </div>
                </div>

                {/* Quick Share Widget in Sidebar */}
                <div className="bg-stone-100 dark:bg-stone-900/60 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 text-xs flex items-center justify-between">
                  <span className="font-semibold text-stone-700 dark:text-stone-300">பகிரவும்:</span>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={shareLinks.whatsapp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-md bg-emerald-500 text-white hover:bg-emerald-600 transition"
                      title="WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                    <a
                      href={shareLinks.twitter}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-md bg-sky-500 text-white hover:bg-sky-600 transition"
                      title="Twitter"
                    >
                      <Twitter className="w-3.5 h-3.5" />
                    </a>
                    <button
                      onClick={handleCopyLink}
                      className="p-1.5 rounded-md bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-300 transition"
                      title="Copy"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          )}
        </div>

        {/* Floating Share Toast */}
        {shareToast && (
          <div 
            id="article-share-toast"
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 rounded-xl shadow-2xl border border-stone-700 dark:border-stone-300 text-xs font-bold animate-in fade-in slide-in-from-bottom-4 duration-200"
          >
            <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            <span>{shareToast}</span>
          </div>
        )}

        {/* Related Articles Section */}
        <div className="mt-14 pt-8 border-t border-stone-200 dark:border-stone-800">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-600" />
              <span>தொடர்புடைய பிற கட்டுரைகள்</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {finalRelated.map((rel) => (
              <ArticleCard
                key={rel.id}
                article={rel}
                onReadArticle={handleSelectRelated}
              />
            ))}
          </div>
        </div>
      </article>
    </div>
  );
};
