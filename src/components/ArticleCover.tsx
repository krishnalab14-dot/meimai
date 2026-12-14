import React, { useState, useEffect } from 'react';
import { HelpCircle, Landmark, Compass, Zap, BookOpen } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { optimizeUnsplashUrl } from '../utils/imageUtils';

interface ArticleCoverProps {
  src?: string;
  alt: string;
  category: string;
  variant?: 'card' | 'detail' | 'hero' | 'thumb';
  widthParam?: number;
  qualityParam?: number;
  className?: string;
}

interface CategoryVisual {
  icon: React.FC<{ className?: string }>;
  gradient: string;
  heroGradient: string;
  iconBoxClass: string;
  ringColor: string;
  labelClass: string;
}

const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  'unsolved-mysteries': {
    icon: HelpCircle,
    gradient:
      'bg-gradient-to-br from-stone-200 via-purple-100/60 to-stone-300 dark:from-stone-900 dark:via-purple-950/50 dark:to-stone-950',
    heroGradient: 'bg-gradient-to-br from-stone-900 via-purple-950/70 to-stone-950',
    iconBoxClass:
      'bg-white/80 dark:bg-stone-900/80 text-purple-700 dark:text-purple-400 border-purple-200/80 dark:border-purple-800/60',
    ringColor: 'border-purple-500/15 dark:border-purple-400/15',
    labelClass: 'text-purple-900/70 dark:text-purple-300/70',
  },
  'hidden-history': {
    icon: Landmark,
    gradient:
      'bg-gradient-to-br from-stone-200 via-amber-100/60 to-stone-300 dark:from-stone-900 dark:via-amber-950/50 dark:to-stone-950',
    heroGradient: 'bg-gradient-to-br from-stone-900 via-amber-950/60 to-stone-950',
    iconBoxClass:
      'bg-white/80 dark:bg-stone-900/80 text-amber-700 dark:text-amber-400 border-amber-200/80 dark:border-amber-800/60',
    ringColor: 'border-amber-600/15 dark:border-amber-400/15',
    labelClass: 'text-amber-900/70 dark:text-amber-300/70',
  },
  'space-science': {
    icon: Compass,
    gradient:
      'bg-gradient-to-br from-stone-200 via-sky-100/60 to-stone-300 dark:from-stone-900 dark:via-sky-950/50 dark:to-stone-950',
    heroGradient: 'bg-gradient-to-br from-stone-900 via-sky-950/70 to-stone-950',
    iconBoxClass:
      'bg-white/80 dark:bg-stone-900/80 text-sky-700 dark:text-sky-400 border-sky-200/80 dark:border-sky-800/60',
    ringColor: 'border-sky-500/15 dark:border-sky-400/15',
    labelClass: 'text-sky-900/70 dark:text-sky-300/70',
  },
  'amazing-facts': {
    icon: Zap,
    gradient:
      'bg-gradient-to-br from-stone-200 via-emerald-100/60 to-stone-300 dark:from-stone-900 dark:via-emerald-950/50 dark:to-stone-950',
    heroGradient: 'bg-gradient-to-br from-stone-900 via-emerald-950/60 to-stone-950',
    iconBoxClass:
      'bg-white/80 dark:bg-stone-900/80 text-emerald-700 dark:text-emerald-400 border-emerald-200/80 dark:border-emerald-800/60',
    ringColor: 'border-emerald-500/15 dark:border-emerald-400/15',
    labelClass: 'text-emerald-900/70 dark:text-emerald-300/70',
  },
};

const DEFAULT_VISUAL: CategoryVisual = {
  icon: BookOpen,
  gradient:
    'bg-gradient-to-br from-stone-200 via-stone-100 to-stone-300 dark:from-stone-900 dark:via-stone-800 dark:to-stone-950',
  heroGradient: 'bg-gradient-to-br from-stone-900 via-stone-800 to-stone-950',
  iconBoxClass:
    'bg-white/80 dark:bg-stone-900/80 text-amber-700 dark:text-amber-400 border-stone-300/80 dark:border-stone-700',
  ringColor: 'border-stone-500/15 dark:border-stone-400/15',
  labelClass: 'text-stone-700/70 dark:text-stone-300/70',
};

export const isStockUnsplashThumbnail = (url: string): boolean => {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname.toLowerCase() === 'images.unsplash.com';
  } catch {
    return /(?:^|\/\/)images\.unsplash\.com(?:\/|\?|$)/i.test(url);
  }
};

export const hasRealCoverImage = (url?: string | null): boolean => {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (isStockUnsplashThumbnail(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const ArticleCover: React.FC<ArticleCoverProps> = ({
  src,
  alt,
  category,
  variant = 'card',
  widthParam = 800,
  qualityParam = 75,
  className = '',
}) => {
  const trimmedSrc = (src || '').trim();
  const [imgError, setImgError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    setImgError(false);
    setIsLoaded(false);
  }, [trimmedSrc]);

  const visual = CATEGORY_VISUALS[category] || DEFAULT_VISUAL;
  const Icon = visual.icon;
  const categoryInfo = CATEGORIES[category];

  const showPlaceholder = !hasRealCoverImage(trimmedSrc) || imgError;

  if (showPlaceholder) {
    if (variant === 'thumb') {
      return (
        <div
          aria-label={categoryInfo?.name || alt}
          className={`flex items-center justify-center rounded-lg border border-stone-200/80 dark:border-stone-700/80 ${visual.gradient} ${className}`}
        >
          <Icon className="w-5 h-5 text-stone-700 dark:text-stone-300 opacity-85" />
        </div>
      );
    }

    if (variant === 'hero') {
      return (
        <div className={`relative w-full h-full overflow-hidden ${visual.heroGradient} ${className}`}>
          <div className="absolute -right-16 -top-16 w-80 h-80 rounded-full border border-white/10 pointer-events-none" />
          <div className="absolute -right-6 -top-6 w-56 h-56 rounded-full border border-white/10 pointer-events-none" />
          <div className="absolute right-8 top-1/2 -translate-y-1/2 opacity-10 pointer-events-none hidden sm:block">
            <Icon className="w-40 h-40 text-amber-300" />
          </div>
        </div>
      );
    }

    const detailHeight = variant === 'detail' ? 'h-60 sm:h-72' : 'h-full';

    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative w-full ${detailHeight} overflow-hidden flex flex-col items-center justify-center gap-3 select-none ${visual.gradient}`}
      >
        {/* Subtle geometric illustration rings & archival grid */}
        <div
          className={`absolute w-56 h-56 rounded-full border-2 ${visual.ringColor} pointer-events-none`}
        />
        <div
          className={`absolute w-80 h-80 rounded-full border ${visual.ringColor} pointer-events-none`}
        />
        <div
          className="absolute inset-0 opacity-[0.06] dark:opacity-[0.08] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
            backgroundSize: '20px 20px',
          }}
        />

        {/* Centered category icon medallion */}
        <div
          className={`relative z-10 flex items-center justify-center rounded-2xl border shadow-sm backdrop-blur-sm ${
            variant === 'detail' ? 'w-16 h-16' : 'w-14 h-14'
          } ${visual.iconBoxClass}`}
        >
          <Icon className={variant === 'detail' ? 'w-8 h-8' : 'w-7 h-7'} />
        </div>

        {categoryInfo && (
          <span
            className={`relative z-10 text-xs font-serif font-semibold tracking-wide px-3 text-center ${visual.labelClass}`}
          >
            {categoryInfo.name}
          </span>
        )}
      </div>
    );
  }

  const optimizedSrc = optimizeUnsplashUrl(trimmedSrc, widthParam, qualityParam);

  if (variant === 'hero' || variant === 'thumb') {
    return (
      <img
        src={optimizedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={className}
      />
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-stone-100 dark:bg-stone-800">
      {!isLoaded && (
        <div className={`absolute inset-0 z-0 animate-pulse ${visual.gradient}`} />
      )}
      <img
        src={optimizedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={() => setIsLoaded(true)}
        onError={() => setImgError(true)}
        className={`transition-opacity duration-500 ease-out ${
          isLoaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
};
