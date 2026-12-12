import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FileText,
  Link2,
  Newspaper,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Department,
  NewsArticleCustomField,
  NewsArticleItem,
  NewsArticlesData,
  SiteSettings,
} from '../types/cms';
import {
  DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG,
  NEWS_ARTICLE_CATEGORY_PRESETS,
} from '../lib/collegeFeaturesLogic';
import { getUploadSizeLimitMb } from '../lib/imageCrop';
import { CustomSelectInput } from './CustomSelectInput';
import { ImageUploader } from './ImageUploader';
import { RichTextEditor } from './RichTextEditor';

interface NewsArticlesAdminPanelProps {
  newsArticles: NewsArticlesData;
  departments: Department[];
  settings: SiteSettings;
  userRole: string;
  adminFetch: <T = unknown>(url: string, method?: string, body?: unknown) => Promise<T>;
  uploadBinary: (file: File) => Promise<string>;
  notify: (type: 'ok' | 'err', text: string) => void;
}

export function NewsArticlesAdminPanel({
  newsArticles,
  departments,
  settings,
  userRole,
  adminFetch,
  uploadBinary,
  notify,
}: NewsArticlesAdminPanelProps) {
  const [subTab, setSubTab] = useState<'items' | 'config'>('items');
  const maxPhotoMb = getUploadSizeLimitMb(settings, 'photo');
  const autoCrop = settings.autoCropImages !== false;
  const isSuperAdmin = userRole === 'super_admin';

  const [cfgDraft, setCfgDraft] = useState({
    ...DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG,
    ...(newsArticles.config || {}),
  });
  const [presetText, setPresetText] = useState(
    (
      newsArticles.config?.customFieldPresets ||
      DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG.customFieldPresets
    ).join(', '),
  );

  useEffect(() => {
    setCfgDraft({
      ...DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG,
      ...(newsArticles.config || {}),
    });
    setPresetText(
      (
        newsArticles.config?.customFieldPresets ||
        DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG.customFieldPresets
      ).join(', '),
    );
  }, [newsArticles.config]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<string>(NEWS_ARTICLE_CATEGORY_PRESETS[0]);
  const [authorDepartmentCode, setAuthorDepartmentCode] = useState<string>('ALL');
  const [authorName, setAuthorName] = useState('Campus Editorial Desk');
  const [authorDesignation, setAuthorDesignation] = useState('Public Relations & Institutional Communications');
  const [publishedDate, setPublishedDate] = useState(new Date().toISOString().slice(0, 10));
  const [readingTimeMinutes, setReadingTimeMinutes] = useState(4);
  const [featuredImageUrl, setFeaturedImageUrl] = useState('');
  const [featuredImageCaption, setFeaturedImageCaption] = useState('');
  const [summary, setSummary] = useState('');
  const [contentHtml, setContentHtml] = useState('<p>Write the complete institutional news article here...</p>');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentLabel, setAttachmentLabel] = useState('');
  const [externalReferenceUrl, setExternalReferenceUrl] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [customFields, setCustomFields] = useState<NewsArticleCustomField[]>([]);
  const [cfLabel, setCfLabel] = useState('');
  const [cfValue, setCfValue] = useState('');
  const [isBreaking, setIsBreaking] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [isShareable, setIsShareable] = useState(true);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [filterText, setFilterText] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSubtitle('');
    setCategory(NEWS_ARTICLE_CATEGORY_PRESETS[0]);
    setAuthorDepartmentCode('ALL');
    setAuthorName('Campus Editorial Desk');
    setAuthorDesignation('Public Relations & Institutional Communications');
    setPublishedDate(new Date().toISOString().slice(0, 10));
    setReadingTimeMinutes(4);
    setFeaturedImageUrl('');
    setFeaturedImageCaption('');
    setSummary('');
    setContentHtml('<p>Write the complete institutional news article here...</p>');
    setAttachmentUrl('');
    setAttachmentLabel('');
    setExternalReferenceUrl('');
    setTagsText('');
    setCustomFields([]);
    setCfLabel('');
    setCfValue('');
    setIsBreaking(false);
    setIsFeatured(false);
    setIsPinned(false);
    setIsPublished(true);
    setIsShareable(true);
  };

  const handleAttachmentUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAttachment(true);
    try {
      const url = await uploadBinary(file);
      setAttachmentUrl(url);
      if (!attachmentLabel.trim()) setAttachmentLabel(file.name);
      notify('ok', `Uploaded attachment "${file.name}".`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setUploadingAttachment(false);
    }
  };

  const reorderArticle = async (index: number, dir: -1 | 1) => {
    const items = [...newsArticles.items];
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        '/api/admin/news-articles/items/reorder',
        'PUT',
        { orderedIds: items.map((i) => i.id) },
      );
      notify('ok', res?.queuedForApproval && res.message ? res.message : 'Reordered news articles.');
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const toggleVisibility = async (item: NewsArticleItem) => {
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        `/api/admin/news-articles/items/${item.id}`,
        'PUT',
        { ...item, isPublished: !item.isPublished },
      );
      notify(
        'ok',
        res?.queuedForApproval && res.message
          ? res.message
          : `${!item.isPublished ? 'Published' : 'Hidden'} article "${item.title}".`,
      );
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const presetLabels =
    cfgDraft.customFieldPresets && cfgDraft.customFieldPresets.length > 0
      ? cfgDraft.customFieldPresets
      : DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG.customFieldPresets;

  const filteredList = newsArticles.items.filter((x) => {
    const q = filterText.trim().toLowerCase();
    if (!q) return true;
    return `${x.title} ${x.category} ${x.authorName} ${x.authorDepartmentCode || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Newspaper className="w-5 h-5 text-amber-600" />
          <span className="text-sm font-bold">
            News Articles &amp; Institutional Chronicles (/news-articles)
          </span>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('items')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
              subTab === 'items'
                ? 'text-white border-transparent'
                : 'bg-stone-50 dark:bg-slate-800 border-stone-300 dark:border-slate-700'
            }`}
            style={subTab === 'items' ? { backgroundColor: 'var(--primary-color)' } : undefined}
          >
            News Articles ({newsArticles.items.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('config')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 ${
              subTab === 'config'
                ? 'text-white border-transparent'
                : 'bg-stone-50 dark:bg-slate-800 border-stone-300 dark:border-slate-700'
            }`}
            style={subTab === 'config' ? { backgroundColor: 'var(--primary-color)' } : undefined}
          >
            Editorial Desk Config
          </button>
        </div>
      </div>

      {!isSuperAdmin && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <strong>Approval Gate Active:</strong> Any news articles created, edited, reordered, or deleted
          are queued in <em>Pending Approvals</em> and publish live only after Super Admin approval.
        </div>
      )}

      {subTab === 'config' ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                '/api/admin/news-articles/config',
                'PUT',
                {
                  ...cfgDraft,
                  customFieldPresets: presetText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                },
              );
              notify(
                'ok',
                res?.queuedForApproval && res.message
                  ? res.message
                  : 'News Articles editorial configuration saved.',
              );
            } catch (err) {
              notify('err', (err as Error).message);
            }
          }}
          className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
        >
          <h3 className="text-sm font-bold">Newsroom Banner &amp; Editorial Desk Settings</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Hero Badge</label>
              <input
                type="text"
                value={cfgDraft.heroBadge}
                onChange={(e) => setCfgDraft({ ...cfgDraft, heroBadge: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Hero Title</label>
              <input
                type="text"
                value={cfgDraft.heroTitle}
                onChange={(e) => setCfgDraft({ ...cfgDraft, heroTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Hero Subtitle</label>
              <textarea
                rows={2}
                value={cfgDraft.heroSubtitle}
                onChange={(e) => setCfgDraft({ ...cfgDraft, heroSubtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Editorial Desk Name</label>
              <input
                type="text"
                value={cfgDraft.editorialDeskName}
                onChange={(e) => setCfgDraft({ ...cfgDraft, editorialDeskName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Editorial Contact Email</label>
              <input
                type="email"
                value={cfgDraft.editorialEmail}
                onChange={(e) => setCfgDraft({ ...cfgDraft, editorialEmail: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Editorial Contact Phone</label>
              <input
                type="text"
                value={cfgDraft.editorialPhone}
                onChange={(e) => setCfgDraft({ ...cfgDraft, editorialPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Office Address</label>
              <input
                type="text"
                value={cfgDraft.officeAddress}
                onChange={(e) => setCfgDraft({ ...cfgDraft, officeAddress: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Metadata Field Presets (comma-separated)</label>
              <input
                type="text"
                value={presetText}
                onChange={(e) => setPresetText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Editorial Policy &amp; Moderation Statement</label>
              <textarea
                rows={2}
                value={cfgDraft.submissionGuidelines}
                onChange={(e) => setCfgDraft({ ...cfgDraft, submissionGuidelines: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-white font-bold"
            style={{ backgroundColor: 'var(--primary-color)' }}
          >
            {isSuperAdmin ? 'Save Editorial Config' : 'Submit Config for Super Admin Approval'}
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Form: Compose / Edit News Article */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const payload = {
                  title: title.trim(),
                  slug: slug.trim() || undefined,
                  subtitle: subtitle.trim(),
                  category: category.trim(),
                  authorDepartmentCode: authorDepartmentCode.trim() || 'ALL',
                  authorName: authorName.trim(),
                  authorDesignation: authorDesignation.trim(),
                  publishedDate: publishedDate.trim(),
                  readingTimeMinutes: Number(readingTimeMinutes || 3),
                  featuredImageUrl: featuredImageUrl.trim(),
                  featuredImageCaption: featuredImageCaption.trim(),
                  summary: summary.trim(),
                  contentHtml,
                  attachmentUrl: attachmentUrl.trim(),
                  attachmentLabel: attachmentLabel.trim(),
                  externalReferenceUrl: externalReferenceUrl.trim(),
                  tags: tagsText
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean),
                  customFields,
                  isBreaking,
                  isFeatured,
                  isPinned,
                  isPublished,
                  isShareable,
                };
                const res = editingId
                  ? await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                      `/api/admin/news-articles/items/${editingId}`,
                      'PUT',
                      payload,
                    )
                  : await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                      '/api/admin/news-articles/items',
                      'POST',
                      payload,
                    );
                notify(
                  'ok',
                  res?.queuedForApproval && res.message
                    ? res.message
                    : editingId
                      ? 'News article updated.'
                      : 'News article published.',
                );
                resetForm();
              } catch (err) {
                notify('err', (err as Error).message);
              }
            }}
            className="xl:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">
                {editingId ? 'Edit News Article' : 'Publish New News Article'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-stone-500 hover:underline font-semibold"
                >
                  Cancel Editing
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Article Headline *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Institute Convenes 26th Annual Convocation with 940 Graduating Engineers"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Subtitle / Deck</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Concise editorial sub-headline shown below the masthead title"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <CustomSelectInput
                  label="Editorial Category *"
                  value={category}
                  onChange={setCategory}
                  options={[...NEWS_ARTICLE_CATEGORY_PRESETS]}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Attributed Department (Optional)</label>
                <select
                  value={authorDepartmentCode}
                  onChange={(e) => setAuthorDepartmentCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                >
                  <option value="ALL">Institute-Wide / Editorial Desk</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">Author / Reporter Name</label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Author Designation / Desk</label>
                <input
                  type="text"
                  value={authorDesignation}
                  onChange={(e) => setAuthorDesignation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Published Date *</label>
                <input
                  type="date"
                  required
                  value={publishedDate}
                  onChange={(e) => setPublishedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Read Time (min)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={readingTimeMinutes}
                    onChange={(e) => setReadingTimeMinutes(Math.max(1, Number(e.target.value || 1)))}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Custom URL Slug</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="auto-from-title"
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Summary Excerpt *</label>
              <textarea
                rows={2}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Two-to-three sentence summary displayed on news cards and social previews..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>

            <RichTextEditor
              label="Full News Article Content"
              value={contentHtml}
              onChange={setContentHtml}
              uploadBinary={uploadBinary}
              minHeight={260}
              maxPhotoMb={maxPhotoMb}
              autoCropEnabled={autoCrop}
            />

            <div className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2">
              <ImageUploader
                label="Cover / Hero Photograph (16:9 recommended)"
                value={featuredImageUrl}
                onChange={setFeaturedImageUrl}
                uploadBinary={uploadBinary}
                maxPhotoMb={maxPhotoMb}
                autoCropEnabled={autoCrop}
                aspectRatio="16:9"
              />
              <div>
                <label className="block font-semibold mb-1">Cover Photo Caption</label>
                <input
                  type="text"
                  value={featuredImageCaption}
                  onChange={(e) => setFeaturedImageCaption(e.target.value)}
                  placeholder="Optional photo credit or caption displayed under the article hero image"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2.5">
              <p className="font-bold text-stone-800 dark:text-slate-200">
                Supporting Press Release / Circular Attachment (Optional)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 cursor-pointer font-semibold">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAttachment ? 'Uploading...' : 'Upload PDF / Image'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => handleAttachmentUpload(e.target.files?.[0])}
                  />
                </label>
                <span className="text-stone-400">or paste Google Drive / Official URL:</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={attachmentUrl}
                    onChange={(e) => setAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/... or /uploads/..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  value={attachmentLabel}
                  onChange={(e) => setAttachmentLabel(e.target.value)}
                  placeholder="Button label (e.g. Official Press Release PDF)"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">External Reference / Source Link (Optional)</label>
                <div className="relative">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={externalReferenceUrl}
                    onChange={(e) => setExternalReferenceUrl(e.target.value)}
                    placeholder="https://... external news, accreditation, or official notification URL"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Topic Tags (comma-separated)</label>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="e.g. Convocation, NAAC A+, Research, Placement"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
              />
            </div>

            {/* Custom Metadata Fields */}
            <div className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-bold">Custom Editorial Metadata Fields</span>
                <div className="flex flex-wrap gap-1">
                  {presetLabels.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setCfLabel(lbl)}
                      className="px-2 py-0.5 rounded border border-stone-300 dark:border-slate-700 text-[10px] hover:bg-stone-100 dark:hover:bg-slate-800"
                    >
                      +{lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cfLabel}
                  onChange={(e) => setCfLabel(e.target.value)}
                  placeholder="Field label"
                  className="flex-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
                <input
                  type="text"
                  value={cfValue}
                  onChange={(e) => setCfValue(e.target.value)}
                  placeholder="Value"
                  className="flex-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!cfLabel.trim()) return;
                    setCustomFields((prev) => [...prev, { label: cfLabel.trim(), value: cfValue.trim() }]);
                    setCfLabel('');
                    setCfValue('');
                  }}
                  className="px-2.5 py-1.5 rounded border font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
              {customFields.length > 0 && (
                <ul className="space-y-1">
                  {customFields.map((cf, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between px-2 py-1 rounded bg-stone-50 dark:bg-slate-950"
                    >
                      <span>
                        <strong>{cf.label}:</strong> {cf.value}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomFields((prev) => prev.filter((_, idx) => idx !== i))}
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                <span>Published</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBreaking}
                  onChange={(e) => setIsBreaking(e.target.checked)}
                />
                <span>Breaking Bulletin</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                <span>Lead / Featured</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                />
                <span>Pin to Top</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isShareable}
                  onChange={(e) => setIsShareable(e.target.checked)}
                />
                <span>Allow Social Share</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-white font-bold"
              style={{ backgroundColor: 'var(--primary-color)' }}
            >
              {editingId
                ? isSuperAdmin
                  ? 'Save News Article Updates'
                  : 'Submit Updates for Super Admin Approval'
                : isSuperAdmin
                  ? 'Publish News Article'
                  : 'Submit Article for Super Admin Approval'}
            </button>
          </form>

          {/* Right List: Managed Articles */}
          <div className="xl:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">Published &amp; Queued Articles ({filteredList.length})</h3>
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Filter list..."
                className="px-2.5 py-1 rounded border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950 w-40"
              />
            </div>

            <div className="space-y-2.5 max-h-[960px] overflow-y-auto pr-1">
              {filteredList.length === 0 ? (
                <p className="text-stone-500 py-6 text-center">No news articles found.</p>
              ) : (
                filteredList.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 flex flex-col gap-2"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-16 h-12 rounded border border-stone-200 dark:border-slate-700 bg-stone-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {item.featuredImageUrl ? (
                          <img
                            src={item.featuredImageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <FileText className="w-4 h-4 text-stone-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {item.category}
                          </span>
                          <span className="text-stone-400">&middot;</span>
                          <span>{item.publishedDate}</span>
                          {!item.isPublished && (
                            <>
                              <span className="text-stone-400">&middot;</span>
                              <span className="font-semibold text-stone-500">Hidden</span>
                            </>
                          )}
                          {item.moderationStatus === 'pending_approval' && (
                            <>
                              <span className="text-stone-400">&middot;</span>
                              <span className="font-bold text-amber-700 dark:text-amber-400">
                                Pending Super Admin Approval
                              </span>
                            </>
                          )}
                          {item.moderationStatus === 'rejected' && (
                            <>
                              <span className="text-stone-400">&middot;</span>
                              <span className="font-bold text-rose-600">Rejected</span>
                            </>
                          )}
                        </div>
                        <p className="font-bold text-sm text-stone-900 dark:text-white leading-snug line-clamp-1">
                          {item.title}
                        </p>
                        <p className="text-stone-500 dark:text-slate-400 truncate">
                          {item.authorName}
                          {item.authorDepartmentCode && item.authorDepartmentCode !== 'ALL' ? ` · ${item.authorDepartmentCode}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={idx === 0 || Boolean(filterText.trim())}
                        onClick={() => reorderArticle(idx, -1)}
                        className="p-1 rounded border disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === newsArticles.items.length - 1 || Boolean(filterText.trim())}
                        onClick={() => reorderArticle(idx, 1)}
                        className="p-1 rounded border disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleVisibility(item)}
                        className="p-1 rounded border"
                        title={item.isPublished ? 'Hide article' : 'Publish article'}
                      >
                        {item.isPublished ? (
                          <Eye className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5 text-stone-500" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setTitle(item.title);
                          setSlug(item.slug);
                          setSubtitle(item.subtitle || '');
                          setCategory(item.category);
                          setAuthorDepartmentCode(item.authorDepartmentCode || 'ALL');
                          setAuthorName(item.authorName);
                          setAuthorDesignation(item.authorDesignation || '');
                          setPublishedDate(item.publishedDate);
                          setReadingTimeMinutes(item.readingTimeMinutes || 3);
                          setFeaturedImageUrl(item.featuredImageUrl || '');
                          setFeaturedImageCaption(item.featuredImageCaption || '');
                          setSummary(item.summary);
                          setContentHtml(item.contentHtml || '');
                          setAttachmentUrl(item.attachmentUrl || '');
                          setAttachmentLabel(item.attachmentLabel || '');
                          setExternalReferenceUrl(item.externalReferenceUrl || '');
                          setTagsText((item.tags || []).join(', '));
                          setCustomFields(item.customFields || []);
                          setIsBreaking(Boolean(item.isBreaking));
                          setIsFeatured(Boolean(item.isFeatured));
                          setIsPinned(Boolean(item.isPinned));
                          setIsPublished(item.isPublished !== false);
                          setIsShareable(item.isShareable !== false);
                        }}
                        className="px-2.5 py-1 rounded border font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                            `/api/admin/news-articles/items/${item.id}`,
                            'DELETE',
                          )
                            .then((res) =>
                              notify(
                                'ok',
                                res?.queuedForApproval && res.message
                                  ? res.message
                                  : `Deleted news article "${item.title}".`,
                              ),
                            )
                            .catch((err) => notify('err', (err as Error).message))
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                        title="Delete article"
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
      )}
    </div>
  );
}
