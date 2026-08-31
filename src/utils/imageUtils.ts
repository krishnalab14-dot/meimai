/**
 * Image URL optimization helper for Unsplash and responsive CDN delivery
 */
export function optimizeUnsplashUrl(url: string, width = 800, quality = 75): string {
  if (!url || typeof url !== 'string') return url;

  // Only transform Unsplash image URLs
  if (url.includes('images.unsplash.com')) {
    try {
      const urlObj = new URL(url);
      urlObj.searchParams.set('w', String(width));
      urlObj.searchParams.set('auto', 'format');
      urlObj.searchParams.set('fit', 'crop');
      urlObj.searchParams.set('q', String(quality));
      return urlObj.toString();
    } catch {
      // Fallback string manipulation if URL parsing fails
      const baseUrl = url.split('?')[0];
      return `${baseUrl}?auto=format&fit=crop&w=${width}&q=${quality}`;
    }
  }

  return url;
}
