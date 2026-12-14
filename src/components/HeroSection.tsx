import React, { useState, useEffect } from 'react';
import { Article } from '../types';
import { CATEGORIES } from '../data/categories';
import { Clock, Eye, Sparkles, ChevronRight, Bookmark } from 'lucide-react';
import { useArticleStore } from '../store/useArticleStore';
import { ArticleCover, hasRealCoverImage } from './ArticleCover';
import { AuthorAvatar } from './AuthorAvatar';

interface HeroSectionProps {
  article?: Article;
  onNavigate?: (path: string) => void;
  onReadArticle?: (article: Article) => void;
  onBookmark?: (id: string) => void;
  isBookmarked?: boolean;
}

const DID_YOU_KNOW_FACTS = [
  'கீழடி அகழாய்வில் கிடைத்த ஒரு கரிமத் தேதி சுமார் கி.மு. 580-ஐச் சுட்டுகிறது. இதன் முக்கியத்துவம் குறித்து ஆய்வாளர்களிடையே விவாதம் உள்ளது.',
  'ஜேம்ஸ் வெப் தொலைநோக்கியின் முதன்மைக் கண்ணாடி, தங்க முலாம் பூசப்பட்ட 18 அறுகோணப் பாகங்களால் ஆனது.',
  'முதலாம் இராஜேந்திர சோழன் 1025-ஆம் ஆண்டு கடல் கடந்து கடாரம் உள்ளிட்ட பகுதிகளைத் தாக்கியதாகக் கல்வெட்டுகள் கூறுகின்றன.',
  'பெர்முடா முக்கோணத்தில் கப்பல்கள் காணாமல் போவது மற்ற பரபரப்பான கடல் பகுதிகளை விட அதிகம் என்பதற்கு ஆதாரம் இல்லை என்று பல ஆய்வுகள் கூறுகின்றன.',
  'மனித மூளை ஓய்வில் சுமார் 20 வாட் ஆற்றலைப் பயன்படுத்துகிறது; இது உடலின் மொத்த ஆற்றலில் சுமார் ஐந்தில் ஒரு பங்கு.'
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  article: propArticle,
  onNavigate,
  onReadArticle,
  onBookmark,
  isBookmarked: propIsBookmarked
}) => {
  const [factIndex, setFactIndex] = useState(0);
  const { articles, bookmarkedIds, toggleBookmark, setSelectedArticle } = useArticleStore();

  const article = propArticle || articles[0];

  useEffect(() => {
    const timer = setInterval(() => {
      setFactIndex((prev) => (prev + 1) % DID_YOU_KNOW_FACTS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  if (!article) return null;

  const categoryConfig = CATEGORIES[article.category] || CATEGORIES['hidden-history'];
  const isBookmarked = propIsBookmarked !== undefined ? propIsBookmarked : bookmarkedIds.includes(article.id);

  const handleRead = () => {
    if (onReadArticle) {
      onReadArticle(article);
    } else {
      setSelectedArticle(article);
      const targetPath = `/article/${article.slug || article.id}`;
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

  return (
    <section className="mb-12">
      {/* "Did You Know" Ticker */}
      <div className="mb-6 p-2.5 px-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-300 flex items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2 font-semibold shrink-0">
          <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin" style={{ animationDuration: '8s' }} />
          <span>உங்களுக்குத் தெரியுமா?</span>
        </div>
        <p className="truncate text-stone-700 dark:text-stone-300 font-normal">
          {DID_YOU_KNOW_FACTS[factIndex]}
        </p>
        <div className="flex gap-1 shrink-0">
          {DID_YOU_KNOW_FACTS.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setFactIndex(idx)}
              className={`w-2 h-2 rounded-full transition-all ${
                idx === factIndex ? 'bg-amber-600 w-4' : 'bg-amber-300 dark:bg-stone-700'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Main Hero Card */}
      <div className="relative rounded-2xl overflow-hidden border border-stone-200 dark:border-stone-800 bg-stone-900 text-white shadow-xl">
        {/* Background Image with Gradient Overlay */}
        <div className="absolute inset-0 z-0">
          <ArticleCover
            src={article.thumbnail}
            alt={article.title}
            category={article.category}
            variant="hero"
            widthParam={1400}
            className="w-full h-full object-cover opacity-35 scale-105 transition-transform duration-700 hover:scale-100"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/80 to-transparent" />
        </div>

        {/* Content Box */}
        <div className="relative z-10 p-6 sm:p-8 lg:p-12 max-w-4xl">
          {/* Category & Badge */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="px-3 py-1 text-xs font-bold uppercase tracking-wider rounded-full bg-amber-500 text-stone-950">
              சிறப்புக் கட்டுரை (Featured)
            </span>
            <span className={`px-3 py-1 text-xs font-semibold rounded-full ${categoryConfig.badgeClass}`}>
              {categoryConfig.name}
            </span>
            <div className="flex items-center gap-1.5 text-xs text-stone-300">
              <Clock className="w-3.5 h-3.5" />
              <span>{article.reading_time} நிமிட வாசிப்பு</span>
            </div>
          </div>

          {/* Title */}
          <h1 
            onClick={handleRead}
            className="text-2xl sm:text-3xl lg:text-4xl font-bold font-serif leading-snug sm:leading-tight mb-4 hover:text-amber-300 cursor-pointer transition-colors duration-200"
          >
            {article.title}
          </h1>

          {/* Excerpt */}
          <p className="text-stone-300 text-sm sm:text-base leading-relaxed mb-6 line-clamp-2 sm:line-clamp-3">
            {article.excerpt}
          </p>

          {/* Author, Date, Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/10">
            <div className="flex items-center gap-3">
              <AuthorAvatar
                name={article.author.name}
                avatar={article.author.avatar}
                size="md"
                className="border-2 border-amber-500/60"
              />
              <div>
                <p className="text-sm font-semibold text-white">{article.author.name}</p>
                <p className="text-xs text-stone-400">{article.published_date} • {article.author.role}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={handleBookmarkToggle}
                id="hero-bookmark-btn"
                className={`p-2.5 rounded-lg border backdrop-blur-sm transition ${
                  isBookmarked
                    ? 'bg-amber-500 border-amber-400 text-stone-950'
                    : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                }`}
                title={isBookmarked ? 'சேமிப்பிலிருந்து நீக்கு' : 'கட்டுரையைச் சேமி'}
              >
                <Bookmark className="w-4 h-4" />
              </button>

              <button
                onClick={handleRead}
                id="hero-read-btn"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-sm shadow-md hover:shadow-lg transition-all"
              >
                <span>முழுமையாக வாசிக்க</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {hasRealCoverImage(article.thumbnail) && article.thumbnail_credit?.trim() && (
        <p className="mt-2 px-1 text-xs text-stone-500 dark:text-stone-400 text-right">
          {article.thumbnail_credit.trim()}
        </p>
      )}
    </section>
  );
};
