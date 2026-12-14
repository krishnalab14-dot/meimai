import React, { useState, useEffect, useRef } from 'react';
import {
  Link2,
  Upload,
  ImageOff,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Trash2,
  Camera,
} from 'lucide-react';
import { CategoryId } from '../../types';
import { ArticleCover, hasRealCoverImage, isStockUnsplashThumbnail } from '../ArticleCover';
import { validateImageUrlApi, uploadAdminImageApi } from '../../lib/api';

export type CoverImageMode = 'none' | 'link' | 'upload';

interface CoverImagePickerProps {
  value: string;
  credit: string;
  category: CategoryId;
  onChange: (thumbnail: string) => void;
  onCreditChange: (credit: string) => void;
  onBusyChange?: (busy: boolean) => void;
}

const MAX_WIDTH_PX = 1600;
const MAX_COMPRESSED_BYTES = 2 * 1024 * 1024; // 2 MB
const WEBP_QUALITY = 0.8;
const ALLOWED_INPUT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const BLOCKED_EXTENSIONS = /\.(svg|svgz|gif)$/i;

function isUploadedBucketUrl(url: string): boolean {
  return /\/storage\/v1\/object\/public\/article-images\//i.test(url);
}

function inferInitialMode(url: string): CoverImageMode {
  const trimmed = (url || '').trim();
  if (!trimmed || !hasRealCoverImage(trimmed)) return 'none';
  if (isUploadedBucketUrl(trimmed)) return 'upload';
  return 'link';
}

function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function hasAllowedMagicBytes(file: File): Promise<boolean> {
  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (header.length < 12) return false;
    // WebP: RIFF....WEBP
    const isWebp =
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50;
    // JPEG: FF D8 FF
    const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    const isPng =
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a;
    return isWebp || isJpeg || isPng;
  } catch {
    return false;
  }
}

async function resizeAndConvertToWebP(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let cleanup: () => void = () => {};

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    cleanup = () => bitmap.close();
  } else {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('படத்தைத் திறக்க முடியவில்லை.'));
      el.src = objectUrl;
    });
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    drawSource = img;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    if (!width || !height) {
      throw new Error('படத்தின் அளவைக் கணக்கிட முடியவில்லை.');
    }

    const scale = width > MAX_WIDTH_PX ? MAX_WIDTH_PX / width : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('படத்தைச் செயலாக்க முடியவில்லை.');
    }
    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', WEBP_QUALITY);
    });

    if (!blob) {
      throw new Error('படத்தை WebP வடிவத்திற்கு மாற்ற முடியவில்லை.');
    }

    return { blob, width: targetWidth, height: targetHeight };
  } finally {
    cleanup();
  }
}

export const CoverImagePicker: React.FC<CoverImagePickerProps> = ({
  value,
  credit,
  category,
  onChange,
  onCreditChange,
  onBusyChange,
}) => {
  const [mode, setMode] = useState<CoverImageMode>(() => inferInitialMode(value));
  const [linkInput, setLinkInput] = useState<string>(() =>
    inferInitialMode(value) === 'link' ? value.trim() : ''
  );
  const [validatedLinkInfo, setValidatedLinkInfo] = useState<{
    url: string;
    contentType?: string;
    size?: number;
  } | null>(() => (inferInitialMode(value) === 'link' ? { url: value.trim() } : null));
  const [uploadedInfo, setUploadedInfo] = useState<{
    url: string;
    size?: number;
    dimensions?: string;
  } | null>(() => (inferInitialMode(value) === 'upload' ? { url: value.trim() } : null));

  const [isValidatingLink, setIsValidatingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkImgBroken, setLinkImgBroken] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastExternalValueRef = useRef<string>(value);

  useEffect(() => {
    onBusyChange?.(isValidatingLink || isUploading);
  }, [isValidatingLink, isUploading, onBusyChange]);

  // Sync when parent resets value (e.g., switching edited article or starting new generation)
  useEffect(() => {
    if (value === lastExternalValueRef.current) return;
    lastExternalValueRef.current = value;

    const inferred = inferInitialMode(value);
    setMode(inferred);
    setLinkError(null);
    setUploadError(null);
    setLinkImgBroken(false);

    if (inferred === 'link') {
      setLinkInput(value.trim());
      setValidatedLinkInfo({ url: value.trim() });
      setUploadedInfo(null);
    } else if (inferred === 'upload') {
      setUploadedInfo({ url: value.trim() });
      setLinkInput('');
      setValidatedLinkInfo(null);
    } else {
      setLinkInput('');
      setValidatedLinkInfo(null);
      setUploadedInfo(null);
    }
  }, [value]);

  const emitChange = (nextUrl: string) => {
    lastExternalValueRef.current = nextUrl;
    onChange(nextUrl);
  };

  const handleSelectMode = (nextMode: CoverImageMode) => {
    setMode(nextMode);
    setLinkError(null);
    setUploadError(null);

    if (nextMode === 'none') {
      emitChange('');
    } else if (nextMode === 'link') {
      emitChange(validatedLinkInfo?.url || '');
    } else if (nextMode === 'upload') {
      emitChange(uploadedInfo?.url || '');
    }
  };

  const handleValidateLink = async (rawToCheck?: string) => {
    const candidate = (rawToCheck ?? linkInput).trim();
    setLinkError(null);
    setLinkImgBroken(false);

    if (!candidate) {
      setValidatedLinkInfo(null);
      emitChange('');
      return;
    }

    if (!/^https:\/\//i.test(candidate)) {
      setValidatedLinkInfo(null);
      emitChange('');
      setLinkError('HTTPS பட இணைப்புகள் மட்டுமே அனுமதிக்கப்படும் (https://...).');
      return;
    }

    if (isStockUnsplashThumbnail(candidate)) {
      setValidatedLinkInfo(null);
      emitChange('');
      setLinkError('Unsplash பட இணைப்புகள் தானியங்கி படமாகக் கருதப்படும். வேறு பட இணைப்பைப் பயன்படுத்தவும்.');
      return;
    }

    setIsValidatingLink(true);
    try {
      const res = await validateImageUrlApi(candidate);
      setValidatedLinkInfo({
        url: res.url,
        contentType: res.contentType,
        size: res.size,
      });
      emitChange(res.url);
    } catch (err: any) {
      setValidatedLinkInfo(null);
      emitChange('');
      setLinkError(err?.message || 'பட இணைப்பை சரிபார்க்க முடியவில்லை.');
    } finally {
      setIsValidatingLink(false);
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so choosing the same file again triggers onChange
    e.target.value = '';
    if (!file) return;

    setUploadError(null);

    // Block SVG and GIF explicitly, allow JPG/PNG/WebP only
    const lowerType = (file.type || '').toLowerCase();
    if (
      BLOCKED_EXTENSIONS.test(file.name) ||
      lowerType === 'image/svg+xml' ||
      lowerType === 'image/gif' ||
      (lowerType && !ALLOWED_INPUT_MIMES.has(lowerType))
    ) {
      setUploadError('JPG, PNG அல்லது WebP படங்கள் மட்டுமே அனுமதிக்கப்படும் (SVG மற்றும் GIF அனுமதிக்கப்படாது).');
      return;
    }

    const magicOk = await hasAllowedMagicBytes(file);
    if (!magicOk) {
      setUploadError('இந்தக் கோப்பு செல்லுபடியான JPG, PNG அல்லது WebP படம் அல்ல.');
      return;
    }

    setIsUploading(true);
    try {
      const { blob, width, height } = await resizeAndConvertToWebP(file);

      if (blob.size > MAX_COMPRESSED_BYTES) {
        setUploadError(
          `சுருக்கிய பிறகும் படத்தின் அளவு ${formatBytes(blob.size)} உள்ளது (அதிகபட்சம் 2 MB). சிறிய படத்தைத் தேர்ந்தெடுக்கவும்.`
        );
        return;
      }

      const uploaded = await uploadAdminImageApi(blob, 'cover.webp');
      setUploadedInfo({
        url: uploaded.url,
        size: uploaded.size,
        dimensions: `${width}×${height}`,
      });
      emitChange(uploaded.url);
    } catch (err: any) {
      setUploadError(err?.message || 'படத்தைப் பதிவேற்றுவதில் பிழை ஏற்பட்டது.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700/70 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Camera className="w-4 h-4 text-amber-600" />
          <span className="text-xs font-bold text-stone-800 dark:text-stone-100">
            முகப்புப் படம் (Cover Image)
          </span>
        </div>

        {/* 3-choice segmented selector */}
        <div className="inline-flex items-center bg-stone-200/80 dark:bg-stone-900 p-1 rounded-xl text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => handleSelectMode('none')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
              mode === 'none'
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs font-bold'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <ImageOff className="w-3.5 h-3.5" />
            <span>படம் வேண்டாம்</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectMode('link')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
              mode === 'link'
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs font-bold'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>பட இணைப்பு</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectMode('upload')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
              mode === 'upload'
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs font-bold'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>படம் பதிவேற்று</span>
          </button>
        </div>
      </div>

      {/* MODE: NO IMAGE (CATEGORY PLACEHOLDER) */}
      {mode === 'none' && (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="w-full sm:w-44 h-28 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 shrink-0">
            <ArticleCover src="" alt="Category placeholder" category={category} variant="card" />
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
            முகப்புப் படம் இல்லாமல் பிரிவுக்கான இயல்புநிலை வடிவமைப்பு (Category placeholder) காட்டப்படும்.
          </p>
        </div>
      )}

      {/* MODE: IMAGE LINK (HTTPS ONLY + SERVER CHECK) */}
      {mode === 'link' && (
        <div className="space-y-3">
          {/* Copyright warning */}
          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>பதிப்புரிமை உள்ள படங்களைப் பயன்படுத்த வேண்டாம்</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={linkInput}
              onChange={(e) => {
                setLinkInput(e.target.value);
                setLinkError(null);
                setLinkImgBroken(false);
                if (validatedLinkInfo && e.target.value.trim() !== validatedLinkInfo.url) {
                  setValidatedLinkInfo(null);
                  emitChange('');
                }
              }}
              onBlur={() => {
                const trimmed = linkInput.trim();
                if (trimmed && trimmed !== validatedLinkInfo?.url) {
                  handleValidateLink(trimmed);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleValidateLink();
                }
              }}
              placeholder="https://upload.wikimedia.org/..."
              className="flex-1 px-3 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="button"
              disabled={isValidatingLink || !linkInput.trim()}
              onClick={() => handleValidateLink()}
              className="px-4 py-2 bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-stone-200 text-white dark:text-stone-900 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0"
            >
              {isValidatingLink ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>சரிபார்க்கிறது...</span>
                </>
              ) : (
                <span>சரிபார் (Verify)</span>
              )}
            </button>
          </div>

          <p className="text-[11px] text-stone-400">
            HTTPS இணைப்பு மட்டும் • image/* வகை • அதிகபட்சம் 5 MB (சேவையகத்தில் சரிபார்க்கப்படும்)
          </p>

          {linkError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{linkError}</span>
            </div>
          )}

          {validatedLinkInfo && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    பட இணைப்பு சரிபார்க்கப்பட்டது
                    {validatedLinkInfo.contentType ? ` (${validatedLinkInfo.contentType}` : ''}
                    {validatedLinkInfo.size ? ` • ${formatBytes(validatedLinkInfo.size)}` : ''}
                    {validatedLinkInfo.contentType ? ')' : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLinkInput('');
                    setValidatedLinkInfo(null);
                    setLinkError(null);
                    emitChange('');
                  }}
                  className="text-stone-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>நீக்கு</span>
                </button>
              </div>

              <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-900">
                {linkImgBroken ? (
                  <div className="p-4 text-center text-xs text-red-600 dark:text-red-400">
                    முன்னோட்டப் படத்தை உலாவியில் ஏற்ற முடியவில்லை.
                  </div>
                ) : (
                  <img
                    src={validatedLinkInfo.url}
                    alt="Cover image preview"
                    referrerPolicy="no-referrer"
                    onError={() => setLinkImgBroken(true)}
                    className="w-full max-h-56 object-cover"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE: UPLOAD IMAGE (CLIENT RESIZE TO <=1600px WEBP + SUPABASE STORAGE) */}
      {mode === 'upload' && (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFilePicked}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-stone-900 border border-dashed border-stone-300 dark:border-stone-700">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                {uploadedInfo ? 'புதிய படத்தைப் பதிவேற்றி மாற்றவும்' : 'கணினி / மொபைலில் இருந்து படத்தைத் தேர்ந்தெடுக்கவும்'}
              </p>
              <p className="text-[11px] text-stone-400">
                JPG, PNG, WebP மட்டும் (SVG, GIF இல்லை) • தானாக 1600px WebP ஆக மாற்றப்படும் • அதிகபட்சம் 2 MB
              </p>
            </div>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
            >
              {isUploading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>பதிவேற்றப்படுகிறது...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadedInfo ? 'படத்தை மாற்று' : 'படத்தைத் தேர்ந்தெடு'}</span>
                </>
              )}
            </button>
          </div>

          {uploadError && (
            <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadedInfo && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    படம் வெற்றிகரமாக பதிவேற்றப்பட்டது
                    {uploadedInfo.dimensions ? ` (${uploadedInfo.dimensions}` : ''}
                    {uploadedInfo.size ? ` • ${formatBytes(uploadedInfo.size)}` : ''}
                    {uploadedInfo.dimensions ? ')' : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedInfo(null);
                    setUploadError(null);
                    emitChange('');
                  }}
                  className="text-stone-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>நீக்கு</span>
                </button>
              </div>

              <div className="rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-900">
                <img
                  src={uploadedInfo.url}
                  alt="Uploaded cover preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-56 object-cover"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Optional Thumbnail Credit Field */}
      <div className="pt-2 border-t border-stone-200/70 dark:border-stone-700/60 space-y-1">
        <label className="text-[11px] font-bold text-stone-600 dark:text-stone-300 flex items-center justify-between">
          <span>படக் குறிப்பு (Credit)</span>
          <span className="text-[10px] text-stone-400 font-normal">விருப்பத்தேர்வு</span>
        </label>
        <input
          type="text"
          maxLength={300}
          value={credit}
          onChange={(e) => onCreditChange(e.target.value)}
          placeholder="எ.கா: படம்: Wikimedia Commons / NASA (CC BY-SA 4.0)"
          className="w-full px-3 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>
    </div>
  );
};
