import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Send, 
  Clock, 
  Calendar, 
  Layers, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Trash2, 
  Eye, 
  Edit3, 
  FileText, 
  Play, 
  Plus, 
  Image as ImageIcon,
  Tag,
  BookOpen,
  ArrowRight,
  Sliders,
  Save,
  Check,
  AlertTriangle,
  ExternalLink
} from 'lucide-react';
import confetti from 'canvas-confetti';
import Markdown from 'react-markdown';
import { Article, CategoryId, ScheduledTopic } from '../../types';
import { CATEGORIES, CATEGORY_LIST } from '../../data/categories';
import { useArticleStore } from '../../store/useArticleStore';
import { 
  generateArticleWithAI, 
  generateArticleStreamApi,
  createArticleApi, 
  fetchScheduledTopicsApi, 
  saveScheduledTopicApi, 
  deleteScheduledTopicApi,
  ApiError,
  GeneratedArticleSource
} from '../../lib/api';
import { OptimizedImage } from '../OptimizedImage';
import { CoverImagePicker } from './CoverImagePicker';

interface AIStudioTabProps {
  onArticleCreated?: (article: Article) => void;
}

export const AIStudioTab: React.FC<AIStudioTabProps> = ({ onArticleCreated }) => {
  const { addArticle, fetchArticles, fetchAdminArticles } = useArticleStore();

  // Generation Form State
  const [category, setCategory] = useState<CategoryId>('hidden-history');
  const [topic, setTopic] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [forceRewriteDraft, setForceRewriteDraft] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string>('');
  const [streamCharCount, setStreamCharCount] = useState<number>(0);
  const [generationError, setGenerationError] = useState<string | null>(null);

  // Generated article editable fields
  const [generatedTitle, setGeneratedTitle] = useState('');
  const [generatedExcerpt, setGeneratedExcerpt] = useState('');
  const [generatedMarkdown, setGeneratedMarkdown] = useState('');
  const [generatedTags, setGeneratedTags] = useState<string[]>([]);
  const [generatedThumbnail, setGeneratedThumbnail] = useState('');
  const [generatedThumbnailCredit, setGeneratedThumbnailCredit] = useState('');
  const [isCoverBusy, setIsCoverBusy] = useState(false);
  const [generatedSources, setGeneratedSources] = useState<GeneratedArticleSource[]>([]);
  const [generatedUncertainClaims, setGeneratedUncertainClaims] = useState<string[]>([]);
  const [readingTime, setReadingTime] = useState<number>(5);
  const [hasGeneratedContent, setHasGeneratedContent] = useState(false);
  const [activePreviewMode, setActivePreviewMode] = useState<'editor' | 'preview' | 'split'>('split');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Scheduling State
  const [scheduledTopics, setScheduledTopics] = useState<ScheduledTopic[]>([]);
  const [newScheduleTopic, setNewScheduleTopic] = useState('');
  const [newScheduleCategory, setNewScheduleCategory] = useState<CategoryId>('unsolved-mysteries');
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchProgressMsg, setBatchProgressMsg] = useState('');
  const [batchSummaryMsg, setBatchSummaryMsg] = useState<string | null>(null);
  const [batchQuotaMsg, setBatchQuotaMsg] = useState<string | null>(null);

  // Load scheduled topics from DB on mount
  useEffect(() => {
    loadScheduledTopics();
  }, []);

  const loadScheduledTopics = async () => {
    try {
      const topics = await fetchScheduledTopicsApi();
      setScheduledTopics(topics);
    } catch (err) {
      console.error('Failed to load scheduled topics:', err);
    }
  };

  // Quick topics per category
  const QUICK_TOPICS: Record<CategoryId, string[]> = {
    'unsolved-mysteries': [
      'பெர்முடா முக்கோணத்தில் மாயமான கப்பல்கள் மற்றும் அறிவியல் உண்மைகள்',
      'செங்குன்றம் பொய்கை (Roopkund Lake) 500 எலும்புக்கூடுகளின் மர்மம்',
      'வோய்னிச் கையெழுத்துப் பிரதி: 600 ஆண்டுகளாக யாராலும் படிக்க முடியாத நூல்',
      'சிந்து சமவெளி குறியீடுகள் இன்னும் வாசிக்கப்படாத மர்மம்',
      'எகிப்திய பிரமிடுகளின் கட்டுமானம் மற்றும் விடைதெரியாத மர்மங்கள்'
    ],
    'hidden-history': [
      'கீழடி அகழ்வாராய்ச்சி: 2600 ஆண்டுகளுக்கு முந்தைய தமிழர் நகர நாகரிகம்',
      'முதலாம் இராஜேந்திர சோழனின் தென்கிழக்கு ஆசிய கடற்படை வெற்றி',
      'தஞ்சைப் பெருவுடையார் கோயில் கட்டடக் கலை ரகசியங்கள்',
      'கொற்கை மற்றும் அழகன்குளம்: சங்க காலத்து சர்வதேச துறைமுகங்கள்',
      'வேலு நாச்சியார்: கிழக்கிந்திய கம்பெனியை வீழ்த்திய முதல் வீரமங்கை'
    ],
    'space-science': [
      'ஜேம்ஸ் வெப் தொலைநோக்கி: பிரபஞ்சத்தின் ஆதி நட்சத்திரங்களின் வெளிச்சம்',
      'கருந்துளைகள் (Black Holes): காலமும் இடமும் வளையும் பிரபஞ்ச விசித்திரம்',
      'வியாழனின் நிலவான யூரோப்பாவில் உறைபனிக்குக் கீழ் பெருங்கடல்',
      'குவாண்டம் இயற்பியலின் இரட்டைப் பிளவு சோதனை',
      'செவ்வாய் கிரகத்தில் மனிதக் குடியேற்றத்திற்கான அறிவியல் முயற்சிகள்'
    ],
    'amazing-facts': [
      'மனித உடலின் 10 நம்பமுடியாத மர்ம உண்மைகள் மற்றும் அறிவியல்',
      'சூரிய ஒளியே படாத ஆழ்கடல் உயிரினங்களின் விசித்திர உலகம்',
      'மரங்கள் பூஞ்சைகள் மூலம் பேசிக்கொள்ளும் Wood Wide Web',
      'ஆக்டோபஸின் 3 இதயங்கள் மற்றும் நீல நிற இரத்தம் பற்றிய உண்மைகள்',
      'பூமியின் 70% ஆக்சிஜனை உற்பத்தி செய்யும் கடல் நுண்ணுயிரிகள்'
    ]
  };

  // Trigger streaming article generation
  const handleGenerate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!topic.trim() || isGenerating || isStreaming) return;

    setIsGenerating(true);
    setIsStreaming(true);
    setGenerationError(null);
    setStreamStatus('ஆய்வுத் தலைப்பை பகுப்பாய்வு செய்கிறது...');
    setStreamCharCount(0);
    setGeneratedTitle('');
    setGeneratedExcerpt('');
    setGeneratedMarkdown('');
    setGeneratedTags([]);
    setGeneratedThumbnail('');
    setGeneratedThumbnailCredit('');
    setGeneratedSources([]);
    setGeneratedUncertainClaims([]);
    setHasGeneratedContent(false);
    setSaveSuccess(null);

    try {
      await generateArticleStreamApi(
        {
          topic: topic.trim(),
          category,
          customInstructions: customInstructions.trim() || undefined,
          force: forceRewriteDraft,
        },
        {
          onStart: (msg) => {
            if (msg) setStreamStatus(msg);
          },
          onChunk: (_chunk, accumulatedLength) => {
            setStreamCharCount(accumulatedLength);
            setStreamStatus(`ஆய்வுக் கட்டுரை எழுதப்படுகிறது (${accumulatedLength} எழுத்துக்கள்)...`);
          },
          onComplete: (finalArticle) => {
            setGeneratedTitle(finalArticle.title);
            setGeneratedExcerpt(finalArticle.excerpt);
            setGeneratedMarkdown(finalArticle.content_markdown || finalArticle.content || '');
            setGeneratedTags(Array.isArray(finalArticle.tags) ? finalArticle.tags : []);
            setGeneratedThumbnail('');
            setGeneratedThumbnailCredit('');
            setGeneratedSources(Array.isArray(finalArticle.sources) ? finalArticle.sources : []);
            setGeneratedUncertainClaims(
              Array.isArray(finalArticle.uncertain_claims) ? finalArticle.uncertain_claims : []
            );
            setReadingTime(finalArticle.reading_time || 5);
            setHasGeneratedContent(true);
            setIsStreaming(false);
            setIsGenerating(false);
            setStreamStatus('ஆய்வுக் கட்டுரை வெற்றிகரமாக உருவாக்கப்பட்டது!');

            try {
              confetti({
                particleCount: 50,
                spread: 60,
                origin: { y: 0.6 }
              });
            } catch {}
          },
          onError: (err) => {
            console.error('Stream error:', err);
            setIsStreaming(false);
            setIsGenerating(false);
            setGenerationError(err.message || 'கட்டுரை உருவாக்கத்தில் பிழை ஏற்பட்டது.');
          }
        }
      );
    } catch (err: any) {
      console.error('Generation error:', err);
      setIsStreaming(false);
      setIsGenerating(false);
      setGenerationError(err?.message || 'கட்டுரை உருவாக்கத்தில் பிழை ஏற்பட்டது.');
    }
  };

  // Publish / Save Article
  const handlePublish = async (asDraft = false) => {
    if (!generatedTitle.trim() || !generatedMarkdown.trim()) {
      setGenerationError('கட்டுரையின் தலைப்பு மற்றும் உள்ளடக்கம் கட்டாயம் தேவை.');
      return;
    }
    setIsSaving(true);
    setGenerationError(null);

    const categoryInfo = CATEGORIES[category];
    const newArticlePayload: Partial<Article> = {
      title: generatedTitle.trim(),
      category,
      categoryName: categoryInfo?.name || category,
      excerpt: generatedExcerpt.trim(),
      content_markdown: generatedMarkdown,
      tags: generatedTags.length > 0 ? generatedTags : ['தமிழ்', 'ஆராய்ச்சி'],
      thumbnail: generatedThumbnail.trim(),
      thumbnail_credit: generatedThumbnailCredit.trim() || null,
      published_date: new Date().toISOString().split('T')[0],
      reading_time: readingTime,
      views: asDraft ? 0 : 1,
      likes: 0,
      featured: false,
      status: asDraft ? 'draft' : 'published',
      author: {
        name: 'மெய்மை ஆசிரியர் குழு',
        role: 'ஆராய்ச்சியாளர் & கட்டுரையாளர்',
        avatar: '',
      },
    };

    try {
      const created = await createArticleApi(newArticlePayload);
      addArticle(created);
      await Promise.all([fetchAdminArticles(false), fetchArticles(false)]);
      setSaveSuccess(
        asDraft
          ? 'கட்டுரை வரைவாக (Draft) சேமிக்கப்பட்டது! கட்டுரை மேலாளரில் பரிசீலிக்கலாம்.'
          : 'கட்டுரை வெற்றிகரமாக வெளியிடப்பட்டு தளத்தில் சேர்க்கப்பட்டது!'
      );
      setIsSaving(false);

      if (onArticleCreated) {
        onArticleCreated(created);
      }
    } catch (err: any) {
      console.error('Failed to save article:', err);
      setGenerationError(err?.message || 'கட்டுரையை சேமிப்பதில் பிழை ஏற்பட்டது.');
      setIsSaving(false);
    }
  };

  // Schedule Topic handler
  const handleAddScheduleTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newScheduleTopic.trim()) return;

    const topicItem: Partial<ScheduledTopic> = {
      id: `sched-${Date.now()}`,
      topic: newScheduleTopic.trim(),
      category: newScheduleCategory,
      status: 'queued',
      scheduledTime: 'விரைவில் (தானியங்கி வரிசை)',
      createdAt: new Date().toISOString(),
    };

    try {
      await saveScheduledTopicApi(topicItem);
      setNewScheduleTopic('');
      await loadScheduledTopics();
    } catch (err) {
      console.error('Failed to save scheduled topic:', err);
    }
  };

  // Delete scheduled topic
  const handleDeleteScheduledTopic = async (id: string) => {
    try {
      await deleteScheduledTopicApi(id);
      await loadScheduledTopics();
    } catch (err) {
      console.error('Failed to delete scheduled topic:', err);
    }
  };

  // Batch Generation Run (saves as drafts for editorial review, 15s pacing, re-queues on 429 quota)
  const handleRunBatch = async () => {
    const queued = scheduledTopics.filter(t => t.status === 'queued');
    if (queued.length === 0 || isBatchRunning) return;

    setIsBatchRunning(true);
    setBatchSummaryMsg(null);
    setBatchQuotaMsg(null);
    let savedDraftsCount = 0;
    let failedCount = 0;
    let stoppedByQuota = false;

    const isQuotaError = (err: any): boolean => {
      if (err instanceof ApiError && err.status === 429) return true;
      if (Number(err?.status) === 429) return true;
      const msg = String(err?.message || '').toLowerCase();
      return (
        msg.includes('429') ||
        msg.includes('quota') ||
        msg.includes('resource_exhausted') ||
        msg.includes('பயன்பாட்டு வரம்பு')
      );
    };

    for (let i = 0; i < queued.length; i++) {
      const item = queued[i];
      setBatchProgressMsg(`பரிசீலனைக்கான வரைவாக உருவாக்குகிறது (${i + 1}/${queued.length}): ${item.topic}`);

      try {
        await saveScheduledTopicApi({ ...item, status: 'generating' });
        await loadScheduledTopics();

        const result = await generateArticleWithAI({
          topic: item.topic,
          category: item.category,
        });

        const created = await createArticleApi({
          title: result.title,
          category: item.category,
          categoryName: CATEGORIES[item.category]?.name || item.category,
          excerpt: result.excerpt,
          content_markdown: result.content_markdown,
          tags: result.tags,
          thumbnail: result.suggestedThumbnail || '',
          published_date: new Date().toISOString().split('T')[0],
          reading_time: result.reading_time || 5,
          status: 'draft',
        });

        addArticle(created);
        savedDraftsCount++;
        await saveScheduledTopicApi({ ...item, status: 'completed', articleId: created.id });
      } catch (err: any) {
        console.error('Batch error on item:', item.topic, err);
        if (isQuotaError(err)) {
          stoppedByQuota = true;
          // Revert current item and all remaining items back to 'queued' (not 'failed')
          for (let j = i; j < queued.length; j++) {
            await saveScheduledTopicApi({ ...queued[j], status: 'queued', error: undefined });
          }
          await loadScheduledTopics();
          setBatchQuotaMsg(
            'Gemini AI பயன்பாட்டு வரம்பு (Quota) நிறைவடைந்துவிட்டது. தற்போதைய மற்றும் மீதமுள்ள தலைப்புகள் மீண்டும் வரிசையில் (Queued) வைக்கப்பட்டுள்ளன. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.'
          );
          break;
        }
        failedCount++;
        await saveScheduledTopicApi({ ...item, status: 'failed', error: err?.message || 'பிழை' });
      }
      await loadScheduledTopics();

      // Wait 15 seconds between items to respect free-tier rate limits
      if (i < queued.length - 1) {
        setBatchProgressMsg(
          `அடுத்த தலைப்புக்கு முன் 15 வினாடிகள் காத்திருக்கிறது (${i + 1}/${queued.length})...`
        );
        await new Promise((resolve) => setTimeout(resolve, 15000));
      }
    }

    await Promise.all([fetchAdminArticles(false), fetchArticles(false)]);
    setIsBatchRunning(false);
    setBatchProgressMsg('');

    if (savedDraftsCount > 0 && failedCount > 0) {
      setBatchSummaryMsg(
        `${savedDraftsCount} கட்டுரைகள் பரிசீலனைக்காக வரைவுகளாக (Drafts) சேமிக்கப்பட்டன. ${failedCount} தலைப்புகள் தோல்வியடைந்தன.`
      );
    } else if (savedDraftsCount > 0) {
      setBatchSummaryMsg(
        `${savedDraftsCount} கட்டுரைகள் பரிசீலனைக்காக வரைவுகளாக (Drafts) சேமிக்கப்பட்டன. கட்டுரை மேலாளரில் சரிபார்த்து வெளியிடலாம்.`
      );
    } else if (failedCount > 0 && !stoppedByQuota) {
      setBatchSummaryMsg(`${failedCount} தலைப்புகளுக்கான வரைவு உருவாக்கம் தோல்வியடைந்தது.`);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 dark:text-stone-100 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-600" />
          <span>AI ஆய்வுக் கட்டுரை ஸ்டுடியோ (AI Studio)</span>
        </h2>
        <p className="text-xs text-stone-500 mt-0.5">
          Gemini AI மூலம் வரலாற்று மற்றும் அறிவியல் ஆய்வுக் கட்டுரைகளை நொடிகளில் உருவாக்கி வரைவாகவோ நேரடியாகவோ வெளியிடுங்கள்.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: Topic Generator Form & Prompt Controls */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-sm space-y-5">
            <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-600" />
              <span>புதிய கட்டுரை உருவாக்கம்</span>
            </h3>

            <form onSubmit={handleGenerate} className="space-y-4">
              {/* Category Select */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  ஆராய்ச்சிப் பிரிவு (Category)
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryId)}
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                >
                  {CATEGORY_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.englishName})
                    </option>
                  ))}
                </select>
              </div>

              {/* Topic Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  கட்டுரையின் தலைப்பு அல்லது மையக்கருத்து *
                </label>
                <textarea
                  rows={3}
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="எ.கா: கீழடி அகழ்வாராய்ச்சியில் கண்டுபிடிக்கப்பட்ட 2600 ஆண்டுகளுக்கு முந்தைய நெசவுத் தொழில் மற்றும் எழுத்தறிவு சான்றுகள்..."
                  className="w-full px-3 py-2.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed"
                />
              </div>

              {/* Custom Instructions */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center justify-between">
                  <span>கூடுதல் வழிமுறைகள் (Custom Instructions)</span>
                  <span className="text-[10px] text-stone-400 font-normal">விருப்பத்தேர்வு</span>
                </label>
                <input
                  type="text"
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="எ.கா: கார்பன் டேட்டிங் காலக்கணக்கீட்டு விவரங்களை கட்டாயம் சேர்க்கவும்..."
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* Quick Topics Pills */}
              <div className="space-y-2 pt-1">
                <label className="text-[11px] font-bold text-stone-500 block">
                  பரிந்துரைக்கப்படும் விரைவு தலைப்புகள்:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOPICS[category]?.map((t, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setTopic(t)}
                      className="text-left text-[11px] px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-amber-100 dark:bg-stone-800 dark:hover:bg-amber-950/60 text-stone-700 hover:text-amber-900 dark:text-stone-300 dark:hover:text-amber-200 border border-stone-200 dark:border-stone-700 transition"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Force rewrite existing draft checkbox */}
              <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={forceRewriteDraft}
                  onChange={(e) => setForceRewriteDraft(e.target.checked)}
                  className="rounded border-stone-300 dark:border-stone-600 text-amber-600 focus:ring-amber-500"
                />
                <span>ஏற்கனவே உள்ள வரைவை மீண்டும் எழுது</span>
              </label>

              {/* Generate Button */}
              <button
                type="submit"
                disabled={isGenerating || isStreaming || !topic.trim()}
                className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isStreaming ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{streamStatus || 'எழுதப்படுகிறது...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>ஆய்வுக் கட்டுரை உருவாக்குக</span>
                  </>
                )}
              </button>
            </form>

            {/* Error Message */}
            {generationError && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{generationError}</span>
              </div>
            )}
          </div>

          {/* AUTO-SCHEDULER QUEUE CARD */}
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-600" />
                <span>தானியங்கி திட்டமிடல் வரிசை (Queue)</span>
              </h3>
              {scheduledTopics.filter(t => t.status === 'queued').length > 0 && (
                <button
                  type="button"
                  disabled={isBatchRunning}
                  onClick={handleRunBatch}
                  className="flex items-center gap-1.5 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg transition cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>அனைத்தையும் இயக்கு</span>
                </button>
              )}
            </div>

            {batchProgressMsg && (
              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 rounded-xl text-xs flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{batchProgressMsg}</span>
              </div>
            )}

            {batchSummaryMsg && !isBatchRunning && (
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{batchSummaryMsg}</span>
              </div>
            )}

            {batchQuotaMsg && !isBatchRunning && (
              <div className="p-2.5 bg-yellow-50 dark:bg-yellow-950/40 border border-yellow-300 dark:border-yellow-700 text-yellow-900 dark:text-yellow-200 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-yellow-700 dark:text-yellow-400" />
                <span>{batchQuotaMsg}</span>
              </div>
            )}

            {/* Add to queue form */}
            <form onSubmit={handleAddScheduleTopic} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newScheduleTopic}
                  onChange={(e) => setNewScheduleTopic(e.target.value)}
                  placeholder="வரிசையில் சேர்க்க தலைப்பு..."
                  className="flex-1 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <select
                  value={newScheduleCategory}
                  onChange={(e) => setNewScheduleCategory(e.target.value as CategoryId)}
                  className="px-2.5 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                >
                  {CATEGORY_LIST.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!newScheduleTopic.trim()}
                  className="px-3 py-2 bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 rounded-xl text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Queue items list */}
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {scheduledTopics.length === 0 ? (
                <p className="text-xs text-stone-400 py-3 text-center">
                  வரிசையில் தலைப்புகள் எதுவும் இல்லை.
                </p>
              ) : (
                scheduledTopics.map(t => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-stone-800 dark:text-stone-200 truncate">{t.topic}</p>
                      <span className="text-[10px] text-stone-400">{CATEGORIES[t.category]?.name || t.category}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        t.status === 'completed' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' :
                        t.status === 'generating' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 animate-pulse' :
                        t.status === 'failed' ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' :
                        'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}>
                        {t.status === 'completed' ? 'வரைவு சேமிக்கப்பட்டது' : t.status === 'generating' ? 'உருவாகிறது' : t.status === 'failed' ? 'தோல்வி' : 'காத்திருப்பில்'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteScheduledTopic(t.id)}
                        className="text-stone-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Stream & Editor / Markdown Preview */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 p-5 sm:p-6 shadow-sm flex flex-col min-h-[580px]">
            {/* Header with Mode Switches & Actions */}
            <div className="pb-4 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                  உருவாக்கப்பட்ட கட்டுரை
                </span>
                {streamCharCount > 0 && (
                  <span className="text-[11px] text-stone-400">
                    ({streamCharCount} எழுத்துக்கள்)
                  </span>
                )}
              </div>

              {/* View mode toggle */}
              <div className="flex items-center gap-2">
                <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-xl text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setActivePreviewMode('editor')}
                    className={`px-3 py-1 rounded-lg transition ${activePreviewMode === 'editor' ? 'bg-white dark:bg-stone-900 shadow-sm font-bold text-stone-900 dark:text-stone-100' : 'text-stone-500'}`}
                  >
                    எடிட்டர்
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePreviewMode('split')}
                    className={`hidden sm:block px-3 py-1 rounded-lg transition ${activePreviewMode === 'split' ? 'bg-white dark:bg-stone-900 shadow-sm font-bold text-stone-900 dark:text-stone-100' : 'text-stone-500'}`}
                  >
                    இருபக்கம்
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePreviewMode('preview')}
                    className={`px-3 py-1 rounded-lg transition ${activePreviewMode === 'preview' ? 'bg-white dark:bg-stone-900 shadow-sm font-bold text-stone-900 dark:text-stone-100' : 'text-stone-500'}`}
                  >
                    முன்னோட்டம்
                  </button>
                </div>
              </div>
            </div>

            {/* Notification */}
            {saveSuccess && (
              <div className="my-3 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveSuccess}</span>
                </div>
              </div>
            )}

            {/* Main Content Area */}
            {isStreaming ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4">
                <div className="p-4 bg-amber-50 dark:bg-amber-950/40 rounded-2xl text-amber-600 dark:text-amber-400">
                  <RefreshCw className="w-8 h-8 animate-spin" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-stone-800 dark:text-stone-200">
                    {streamStatus || 'Gemini AI கட்டுரை உருவாக்குகிறது...'}
                  </h4>
                  <p className="text-xs text-stone-500 max-w-sm">
                    தலைப்பு, சுருக்கம், H2 பிரிவுகள், குறிச்சொற்கள் மற்றும் படிக்கும் நேரம் உள்ளிட்ட முழுமையான JSON உள்ளடக்கம் தயாராகிறது.
                  </p>
                </div>
              </div>
            ) : !generatedMarkdown ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-stone-400">
                <div className="p-4 bg-stone-50 dark:bg-stone-800 rounded-2xl mb-3 text-stone-300 dark:text-stone-600">
                  <Sparkles className="w-10 h-10" />
                </div>
                <h4 className="text-sm font-bold text-stone-700 dark:text-stone-300">
                  கட்டுரை இன்னும் உருவாக்கப்படவில்லை
                </h4>
                <p className="text-xs text-stone-500 max-w-sm mt-1">
                  இடதுபுறத்தில் உள்ள தலைப்பை உள்ளிட்டு "ஆய்வுக் கட்டுரை உருவாக்குக" பொத்தானை அழுத்தவும்.
                </p>
              </div>
            ) : (
              <div className="flex-1 space-y-4 pt-4">
                {/* Title & Metadata inputs when content exists */}
                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-bold text-stone-500 block mb-1">தலைப்பு</label>
                    <input
                      type="text"
                      value={generatedTitle}
                      onChange={(e) => setGeneratedTitle(e.target.value)}
                      placeholder="கட்டுரை தலைப்பு..."
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-bold text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-stone-500 block mb-1">சுருக்கம்</label>
                    <textarea
                      rows={2}
                      value={generatedExcerpt}
                      onChange={(e) => setGeneratedExcerpt(e.target.value)}
                      className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-bold text-stone-500 block mb-1">குறிச்சொற்கள் (Tags)</label>
                      <input
                        type="text"
                        value={generatedTags.join(', ')}
                        onChange={(e) =>
                          setGeneratedTags(
                            e.target.value
                              .split(',')
                              .map((t) => t.trim())
                              .filter(Boolean)
                          )
                        }
                        placeholder="வரலாறு, அறிவியல், மர்மம்..."
                        className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-stone-500 block mb-1">படிக்கும் நேரம் (நிமிடம்)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={readingTime}
                        onChange={(e) => setReadingTime(Number(e.target.value) || 5)}
                        className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs text-stone-900 dark:text-stone-100"
                      />
                    </div>
                  </div>
                </div>

                {/* Markdown Editor / Preview split */}
                <div className={`grid gap-4 ${activePreviewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
                  {(activePreviewMode === 'editor' || activePreviewMode === 'split') && (
                    <div>
                      <textarea
                        rows={14}
                        value={generatedMarkdown}
                        onChange={(e) => setGeneratedMarkdown(e.target.value)}
                        placeholder="Markdown உள்ளடக்கம்..."
                        className="w-full p-4 bg-stone-50 dark:bg-stone-850 font-mono text-xs text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed resize-y"
                      />
                    </div>
                  )}

                  {(activePreviewMode === 'preview' || activePreviewMode === 'split') && (
                    <div className="p-4 bg-stone-50/50 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl max-h-[400px] overflow-y-auto prose dark:prose-invert prose-stone max-w-none text-xs">
                      <Markdown
                        components={{
                          a: ({ node, href, children, ...props }) => {
                            const safeHref =
                              href && /^(https?:\/\/|mailto:|\/|#)/i.test(href) ? href : undefined;
                            const isExternal = Boolean(safeHref && /^https?:\/\//i.test(safeHref));
                            return (
                              <a
                                href={safeHref}
                                target={isExternal ? '_blank' : undefined}
                                rel={isExternal ? 'noopener noreferrer' : undefined}
                                className="text-amber-700 dark:text-amber-400 underline decoration-amber-600/70 dark:decoration-amber-400/70 underline-offset-2 hover:text-amber-800 dark:hover:text-amber-300 font-medium break-words"
                                {...props}
                              >
                                {children}
                              </a>
                            );
                          },
                        }}
                      >
                        {generatedMarkdown}
                      </Markdown>
                    </div>
                  )}
                </div>

                {/* Review Box: Uncertain Claims & Grounding Sources */}
                {(generatedUncertainClaims.length > 0 || generatedSources.length > 0) && (
                  <div className="p-4 bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-300 dark:border-yellow-700/70 rounded-xl space-y-3 text-xs">
                    <div className="flex items-center gap-2 font-bold text-yellow-900 dark:text-yellow-200">
                      <AlertTriangle className="w-4 h-4 text-yellow-700 dark:text-yellow-400 shrink-0" />
                      <span>சரிபார்க்க வேண்டியவை</span>
                    </div>

                    {generatedUncertainClaims.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-yellow-900 dark:text-yellow-300">
                          உறுதிப்படுத்த வேண்டிய / மாறுபட்ட குறிப்புகள்:
                        </p>
                        <ul className="list-disc pl-5 space-y-1 text-yellow-900/90 dark:text-yellow-100/90">
                          {generatedUncertainClaims.map((claim, idx) => (
                            <li key={idx}>{claim}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {generatedSources.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-yellow-900 dark:text-yellow-300">
                          ஆய்வு மூலங்கள் ({generatedSources.length}):
                        </p>
                        <ul className="space-y-1 text-yellow-900/90 dark:text-yellow-100/90">
                          {generatedSources.map((src, idx) => {
                            const hasSafeUrl = /^https?:\/\//i.test(src.url || '');
                            return (
                              <li key={idx} className="flex items-start gap-1.5">
                                <span className="text-yellow-700 dark:text-yellow-400">•</span>
                                {hasSafeUrl ? (
                                  <a
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 underline decoration-yellow-600/60 hover:text-yellow-700 dark:hover:text-yellow-200 break-all"
                                  >
                                    <span>{src.title || src.url}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span>{src.title || src.url}</span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Cover Image Selection (before Save Draft) */}
                <CoverImagePicker
                  value={generatedThumbnail}
                  credit={generatedThumbnailCredit}
                  category={category}
                  onChange={setGeneratedThumbnail}
                  onCreditChange={setGeneratedThumbnailCredit}
                  onBusyChange={setIsCoverBusy}
                />

                {/* Publish and Save Action Buttons */}
                <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-stone-400">
                    {hasGeneratedContent ? 'கட்டுரை தயார்' : isStreaming ? 'எழுதப்படுகிறது...' : ''}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isSaving || isCoverBusy || !generatedMarkdown}
                      onClick={() => handlePublish(false)}
                      className="px-4 py-2 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-50"
                    >
                      உடனே வெளியிடு (Publish)
                    </button>
                    <button
                      type="button"
                      disabled={isSaving || isCoverBusy || !generatedMarkdown}
                      onClick={() => handlePublish(true)}
                      className="flex items-center gap-2 px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4" />
                      <span>{isSaving ? 'சேமிக்கப்படுகிறது...' : 'வரைவாக சேமி (Draft)'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
