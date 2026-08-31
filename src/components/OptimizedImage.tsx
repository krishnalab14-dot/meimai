import React, { useState, useEffect } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { optimizeUnsplashUrl } from '../utils/imageUtils';

interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  alt: string;
  widthParam?: number;
  qualityParam?: number;
  containerClassName?: string;
  fallbackSrc?: string;
}

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  widthParam = 800,
  qualityParam = 75,
  className = '',
  containerClassName = '',
  fallbackSrc = 'https://images.unsplash.com/photo-1461360370896-922624d12aa1?auto=format&fit=crop&w=800&q=75',
  ...props
}) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(() => optimizeUnsplashUrl(src, widthParam, qualityParam));

  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
    setCurrentSrc(optimizeUnsplashUrl(src, widthParam, qualityParam));
  }, [src, widthParam, qualityParam]);

  const handleLoad = () => {
    setIsLoaded(true);
  };

  const handleError = () => {
    if (!hasError) {
      setHasError(true);
      setCurrentSrc(optimizeUnsplashUrl(fallbackSrc, widthParam, qualityParam));
    }
  };

  return (
    <div className={`relative overflow-hidden bg-stone-100 dark:bg-stone-850 ${containerClassName}`}>
      {/* Shimmer / Skeleton Placeholder */}
      {!isLoaded && (
        <div className="absolute inset-0 z-0 flex items-center justify-center bg-stone-200/80 dark:bg-stone-800 animate-pulse">
          <div className="w-full h-full bg-gradient-to-r from-transparent via-white/20 dark:via-stone-700/30 to-transparent -translate-x-full animate-[shimmer_1.8s_infinite]" />
          <ImageIcon className="w-6 h-6 text-stone-400 dark:text-stone-600 opacity-40 absolute" />
        </div>
      )}

      {/* Actual Image */}
      <img
        src={currentSrc}
        alt={alt}
        onLoad={handleLoad}
        onError={handleError}
        referrerPolicy="no-referrer"
        className={`transition-all duration-500 ease-out ${
          isLoaded ? 'opacity-100 scale-100 blur-0' : 'opacity-0 scale-102 blur-xs'
        } ${className}`}
        {...props}
      />
    </div>
  );
};
