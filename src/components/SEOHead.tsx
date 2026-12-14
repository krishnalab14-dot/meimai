import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Article, CategoryInfo } from '../types';
import { hasRealCoverImage } from './ArticleCover';

interface SEOHeadProps {
  article?: Article | null;
  category?: CategoryInfo | null;
  title?: string;
  description?: string;
  image?: string;
  pathname?: string;
  type?: 'website' | 'article';
}

const DEFAULT_TITLE = 'மெய்மை | தமிழ் வரலாறு, மர்மங்கள் & அறிவியல் தளம்';
const DEFAULT_DESCRIPTION = 'தீர்க்கப்படாத மர்மங்கள், மறைக்கப்பட்ட வரலாறு, விண்வெளி & அறிவியல், ஆச்சரியமூட்டும் உண்மைகள் நிறைந்த தமிழ் வரலாற்று & அறிவியல் ஆய்விதழ்.';
const DEFAULT_IMAGE_PATH = '/og-image.png';
const SITE_NAME = 'மெய்மை (Meimai)';

export const SEOHead: React.FC<SEOHeadProps> = ({
  article,
  category,
  title: customTitle,
  description: customDescription,
  image: customImage,
  pathname,
  type: customType,
}) => {
  // Determine site URL from window if available
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://meimai.app';
  const defaultOgImage = `${origin}${DEFAULT_IMAGE_PATH}`;
  const publisherLogoUrl = `${origin}/apple-touch-icon.png`;

  let pageTitle = customTitle || DEFAULT_TITLE;
  let pageDescription = customDescription || DEFAULT_DESCRIPTION;
  let pageImage = customImage && hasRealCoverImage(customImage) ? customImage : defaultOgImage;
  let pageUrl = origin;
  let pageType: 'website' | 'article' = customType || 'website';

  if (article) {
    pageTitle = `${article.title} - மெய்மை`;
    pageDescription = article.excerpt || DEFAULT_DESCRIPTION;
    pageImage = hasRealCoverImage(article.thumbnail) ? article.thumbnail : defaultOgImage;
    pageUrl = `${origin}/article/${article.slug || article.id}`;
    pageType = 'article';
  } else if (category) {
    pageTitle = `${category.name} (${category.englishName}) - கட்டுரைகள் | மெய்மை`;
    pageDescription = category.description || DEFAULT_DESCRIPTION;
    pageUrl = `${origin}/category/${category.id}`;
    pageType = 'website';
  } else if (pathname) {
    pageUrl = `${origin}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
  }

  // Schema generation
  const structuredData = article
    ? {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: article.title,
        description: article.excerpt,
        image: [pageImage],
        datePublished: article.published_date,
        dateModified: article.published_date,
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': pageUrl,
        },
        author: {
          '@type': 'Person',
          name: article.author?.name || 'மெய்மை ஆசிரியர் குழு',
          jobTitle: article.author?.role || 'ஆராய்ச்சியாளர்',
        },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          logo: {
            '@type': 'ImageObject',
            url: publisherLogoUrl,
          },
        },
        inLanguage: 'ta',
        articleSection: article.categoryName || category?.name,
        keywords: (article.tags || []).join(', '),
        wordCount: article.content_markdown ? article.content_markdown.split(/\s+/).length : 500,
        timeRequired: `PT${article.reading_time || 5}M`,
      }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'மெய்மை',
        alternateName: 'Meimai Tamil Blog',
        url: origin,
        description: DEFAULT_DESCRIPTION,
        inLanguage: 'ta',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${origin}/?search={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      };

  return (
    <Helmet>
      {/* Basic Meta */}
      <html lang="ta" />
      <title>{pageTitle}</title>
      <meta name="description" content={pageDescription} />
      <link rel="canonical" href={pageUrl} />

      {/* OpenGraph / Facebook / WhatsApp */}
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:type" content={pageType} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDescription} />
      <meta property="og:url" content={pageUrl} />
      <meta property="og:image" content={pageImage} />
      <meta property="og:image:secure_url" content={pageImage} />
      <meta property="og:image:alt" content={pageTitle} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:locale" content="ta_IN" />

      {/* Article specific OG tags */}
      {article && (
        <>
          <meta property="article:published_time" content={article.published_date} />
          <meta property="article:section" content={article.categoryName} />
          <meta property="article:author" content={article.author?.name || 'மெய்மை ஆசிரியர் குழு'} />
          {article.tags?.map((tag) => (
            <meta property="article:tag" content={tag} key={`tag-${tag}`} />
          ))}
        </>
      )}

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content="@meimaiblog" />
      <meta name="twitter:creator" content="@meimaiblog" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDescription} />
      <meta name="twitter:image" content={pageImage} />
      <meta name="twitter:image:alt" content={pageTitle} />

      {/* Structured Data (JSON-LD) */}
      <script type="application/ld+json">
        {JSON.stringify(structuredData)}
      </script>
    </Helmet>
  );
};
