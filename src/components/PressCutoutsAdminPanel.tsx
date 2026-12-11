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
  NewspaperCutoutCustomField,
  NewspaperCutoutItem,
  PressCoverageData,
  PressCutoutSourceType,
  SiteSettings,
} from '../types/cms';
import {
  DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG,
  PRESS_CUTOUT_CATEGORY_PRESETS,
  PRESS_PUBLICATION_PRESETS,
} from '../lib/collegeFeaturesLogic';
import { getUploadSizeLimitMb } from '../lib/imageCrop';
import { CustomSelectInput } from './CustomSelectInput';
import { ImageUploader } from './ImageUploader';

interface PressCutoutsAdminPanelProps {
  pressCoverage: PressCoverageData;
  settings: SiteSettings;
  userRole: string;
  adminFetch: <T = unknown>(url: string, method?: string, body?: unknown) => Promise<T>;
  uploadBinary: (file: File) => Promise<string>;
  notify: (type: 'ok' | 'err', text: string) => void;
}

export function PressCutoutsAdminPanel({
  pressCoverage,
  settings,
  userRole,
  adminFetch,
  uploadBinary,
  notify,
}: PressCutoutsAdminPanelProps) {
  const [subTab, setSubTab] = useState<'items' | 'config'>('items');
  const maxPhotoMb = getUploadSizeLimitMb(settings, 'photo');
  const autoCrop = settings.autoCropImages !== false;
  const isSuperAdmin = userRole === 'super_admin';

  const [cfgDraft, setCfgDraft] = useState({
    ...DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG,
    ...(pressCoverage.config || {}),
  });
  const [presetText, setPresetText] = useState(
    (
      pressCoverage.config?.customFieldPresets ||
      DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG.customFieldPresets
    ).join(', '),
  );

  useEffect(() => {
    setCfgDraft({
      ...DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG,
      ...(pressCoverage.config || {}),
    });
    setPresetText(
      (
        pressCoverage.config?.customFieldPresets ||
        DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG.customFieldPresets
      ).join(', '),
    );
  }, [pressCoverage.config]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [publicationName, setPublicationName] = useState<string>(PRESS_PUBLICATION_PRESETS[0]);
  const [editionOrLocation, setEditionOrLocation] = useState('Solapur / Pandharpur Edition');
  const [publicationDate, setPublicationDate] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<string>(PRESS_CUTOUT_CATEGORY_PRESETS[0]);
  const [pageOrColumn, setPageOrColumn] = useState('');
  const [journalistOrByline, setJournalistOrByline] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [cutoutSourceType, setCutoutSourceType] = useState<PressCutoutSourceType>('upload');
  const [cutoutUrl, setCutoutUrl] = useState('');
  const [cutoutFileName, setCutoutFileName] = useState('');
  const [externalArticleUrl, setExternalArticleUrl] = useState('');
  const [customFields, setCustomFields] = useState<NewspaperCutoutCustomField[]>([]);
  const [cfLabel, setCfLabel] = useState('');
  const [cfValue, setCfValue] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [isShareable, setIsShareable] = useState(true);
  const [uploadingCutout, setUploadingCutout] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setPublicationName(PRESS_PUBLICATION_PRESETS[0]);
    setEditionOrLocation('Solapur / Pandharpur Edition');
    setPublicationDate(new Date().toISOString().slice(0, 10));
    setCategory(PRESS_CUTOUT_CATEGORY_PRESETS[0]);
    setPageOrColumn('');
    setJournalistOrByline('');
    setDescription('');
    setThumbnailUrl('');
    setCutoutSourceType('upload');
    setCutoutUrl('');
    setCutoutFileName('');
    setExternalArticleUrl('');
    setCustomFields([]);
    setCfLabel('');
    setCfValue('');
    setIsPinned(false);
    setIsFeatured(false);
    setIsPublished(true);
    setIsShareable(true);
  };

  const handleCutoutUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingCutout(true);
    try {
      const url = await uploadBinary(file);
      setCutoutSourceType('upload');
      setCutoutUrl(url);
      setCutoutFileName(file.name);
      if (!thumbnailUrl.trim() && /^image\/(jpeg|png|webp)$/i.test(file.type)) {
        setThumbnailUrl(url);
      }
      notify('ok', `Uploaded cutout "${file.name}".`);
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setUploadingCutout(false);
    }
  };

  const reorderCutout = async (index: number, dir: -1 | 1) => {
    const items = [...pressCoverage.items];
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        '/api/admin/press-coverage/items/reorder',
        'PUT',
        {
          orderedIds: items.map((i) => i.id),
        },
      );
      notify('ok', res?.queuedForApproval && res.message ? res.message : 'Reordered newspaper cutout display sequence.');
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const toggleCutoutVisibility = async (item: NewspaperCutoutItem) => {
    try {
      const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
        `/api/admin/press-coverage/items/${item.id}`,
        'PUT',
        {
          ...item,
          isPublished: !item.isPublished,
        },
      );
      notify(
        'ok',
        res?.queuedForApproval && res.message
          ? res.message
          : `${!item.isPublished ? 'Published' : 'Hidden'} cutout "${item.title}".`,
      );
    } catch (err) {
      notify('err', (err as Error).message);
    }
  };

  const presetLabels =
    cfgDraft.customFieldPresets && cfgDraft.customFieldPresets.length > 0
      ? cfgDraft.customFieldPresets
      : DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG.customFieldPresets;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Newspaper className="w-5 h-5 text-amber-600" />
          <span className="text-sm font-bold">
            Newspaper Cutouts &amp; Media Coverage (/press-coverage)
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
            Newspaper Cutouts ({pressCoverage.items.length})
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
            Media Cell Config
          </button>
        </div>
      </div>

      {!isSuperAdmin && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
          <strong>Approval Gate Enforced:</strong> Newspaper cutouts uploaded, edited, or deleted by
          assigned users are queued in the <em>Pending Approvals</em> workflow and go live only after
          Super Admin verification.
        </div>
      )}

      {subTab === 'config' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await adminFetch<{ queuedForApproval?: boolean; message?: string }>(
                '/api/admin/press-coverage/config',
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
                  : 'Saved Press Coverage & Media Cell configuration.',
              );
            } catch (err) {
              notify('err', (err as Error).message);
            }
          }}
          className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs max-w-4xl"
        >
          <h2 className="text-base font-bold">
            Media Desk Header, PRO Coordinator &amp; Archival Guidelines
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={cfgDraft.heroBadge}
              onChange={(e) => setCfgDraft({ ...cfgDraft, heroBadge: e.target.value })}
              placeholder="Portal Eyebrow Badge"
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              required
              value={cfgDraft.heroTitle}
              onChange={(e) => setCfgDraft({ ...cfgDraft, heroTitle: e.target.value })}
              placeholder="Portal Title *"
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <textarea
              rows={2}
              value={cfgDraft.heroSubtitle}
              onChange={(e) => setCfgDraft({ ...cfgDraft, heroSubtitle: e.target.value })}
              placeholder="Portal Subtitle"
              className="md:col-span-2 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={cfgDraft.coordinatorName}
              onChange={(e) => setCfgDraft({ ...cfgDraft, coordinatorName: e.target.value })}
              placeholder="Media Coordinator / PRO Name"
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={cfgDraft.coordinatorTitle}
              onChange={(e) => setCfgDraft({ ...cfgDraft, coordinatorTitle: e.target.value })}
              placeholder="Coordinator Designation"
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="email"
              value={cfgDraft.coordinatorEmail}
              onChange={(e) => setCfgDraft({ ...cfgDraft, coordinatorEmail: e.target.value })}
              placeholder="Coordinator Email"
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={cfgDraft.coordinatorPhone}
              onChange={(e) => setCfgDraft({ ...cfgDraft, coordinatorPhone: e.target.value })}
              placeholder="Coordinator Phone"
              className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              value={cfgDraft.officeAddress}
              onChange={(e) => setCfgDraft({ ...cfgDraft, officeAddress: e.target.value })}
              placeholder="PRO Office Address"
              className="md:col-span-2 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <textarea
              rows={3}
              value={cfgDraft.submissionGuidelines}
              onChange={(e) =>
                setCfgDraft({ ...cfgDraft, submissionGuidelines: e.target.value })
              }
              placeholder="Submission & Approval Guidelines"
              className="md:col-span-2 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">
              Suggested Custom Field Labels (comma-separated)
            </label>
            <input
              type="text"
              value={presetText}
              onChange={(e) => setPresetText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg text-white font-bold"
            style={{ backgroundColor: 'var(--primary-color)' }}
          >
            Save Media Desk Settings
          </button>
        </form>
      )}

      {subTab === 'items' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left Form: Add / Edit Newspaper Cutout */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cutoutUrl.trim()) {
                notify(
                  'err',
                  'Please upload a newspaper cutout file or paste a Google Drive / download link.',
                );
                return;
              }
              const payload = {
                title: title.trim(),
                publicationName: publicationName.trim(),
                editionOrLocation: editionOrLocation.trim(),
                publicationDate,
                category: category.trim(),
                pageOrColumn: pageOrColumn.trim(),
                journalistOrByline: journalistOrByline.trim(),
                description: description.trim(),
                thumbnailUrl: thumbnailUrl.trim(),
                cutoutSourceType,
                cutoutUrl: cutoutUrl.trim(),
                cutoutFileName: cutoutFileName.trim(),
                externalArticleUrl: externalArticleUrl.trim(),
                customFields,
                isPinned,
                isFeatured,
                isPublished,
                isShareable,
              };
              try {
                if (editingId) {
                  const res = await adminFetch<{
                    queuedForApproval?: boolean;
                    message?: string;
                    item?: NewspaperCutoutItem;
                  }>(`/api/admin/press-coverage/items/${editingId}`, 'PUT', payload);
                  notify(
                    'ok',
                    res?.queuedForApproval && res.message
                      ? res.message
                      : `Updated newspaper cutout "${title}".`,
                  );
                } else {
                  const res = await adminFetch<{
                    queuedForApproval?: boolean;
                    message?: string;
                    item?: NewspaperCutoutItem;
                  }>('/api/admin/press-coverage/items', 'POST', payload);
                  notify(
                    'ok',
                    res?.queuedForApproval && res.message
                      ? res.message
                      : `Added newspaper cutout "${title}".`,
                  );
                }
                resetForm();
              } catch (err) {
                notify('err', (err as Error).message);
              }
            }}
            className="xl:col-span-6 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingId ? `Edit Newspaper Cutout (#${editingId})` : 'Upload / Add Newspaper Cutout'}
              </h3>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-2.5 py-1 rounded border border-stone-300 dark:border-slate-700 text-[11px] font-semibold"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block font-semibold mb-1">Cutout Headline / Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. NAAC A+ Accreditation Conferred Upon SVCOER"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <CustomSelectInput
                label="Newspaper / Publication Name *"
                required
                value={publicationName}
                onChange={setPublicationName}
                options={[...PRESS_PUBLICATION_PRESETS]}
                customPlaceholder="Enter other newspaper name..."
              />

              <CustomSelectInput
                label="Coverage Category *"
                required
                value={category}
                onChange={setCategory}
                options={[...PRESS_CUTOUT_CATEGORY_PRESETS]}
                customPlaceholder="Custom coverage category..."
              />

              <div>
                <label className="block font-semibold mb-1">Edition / City</label>
                <input
                  type="text"
                  value={editionOrLocation}
                  onChange={(e) => setEditionOrLocation(e.target.value)}
                  placeholder="e.g. Solapur / Pandharpur Edition"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Publication Date *</label>
                <input
                  type="date"
                  required
                  value={publicationDate}
                  onChange={(e) => setPublicationDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Page / Column Reference</label>
                <input
                  type="text"
                  value={pageOrColumn}
                  onChange={(e) => setPageOrColumn(e.target.value)}
                  placeholder="e.g. Page 03 · Education Desk"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Journalist / Bureau Byline</label>
                <input
                  type="text"
                  value={journalistOrByline}
                  onChange={(e) => setJournalistOrByline(e.target.value)}
                  placeholder="e.g. Staff Correspondent"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-semibold mb-1">Cutout Description / Summary *</label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the press story, key achievements highlighted, dates, or quotes..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Cutout File Upload OR Google Drive / External Link */}
            <div className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-stone-800 dark:text-slate-100">
                  Newspaper Cutout Source (Upload File OR Google Drive / Download Link) *
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCutoutSourceType('upload')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold ${
                      cutoutSourceType === 'upload'
                        ? 'text-white border-transparent'
                        : 'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700'
                    }`}
                    style={
                      cutoutSourceType === 'upload'
                        ? { backgroundColor: 'var(--primary-color)' }
                        : undefined
                    }
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload Cutout</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCutoutSourceType('external')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-semibold ${
                      cutoutSourceType === 'external'
                        ? 'text-white border-transparent'
                        : 'bg-white dark:bg-slate-900 border-stone-300 dark:border-slate-700'
                    }`}
                    style={
                      cutoutSourceType === 'external'
                        ? { backgroundColor: 'var(--primary-color)' }
                        : undefined
                    }
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Google Drive / External Link</span>
                  </button>
                </div>
              </div>

              {cutoutSourceType === 'upload' && (
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--primary-color)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingCutout ? 'Uploading...' : 'Select Cutout File (JPG, PNG, WEBP, PDF)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={uploadingCutout}
                      onChange={(e) => handleCutoutUpload(e.target.files?.[0])}
                      className="sr-only"
                    />
                  </label>
                  <span className="text-[11px] text-stone-500">
                    Uploading an image automatically fills the thumbnail if blank.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={cutoutUrl}
                  onChange={(e) => setCutoutUrl(e.target.value)}
                  placeholder={
                    cutoutSourceType === 'external'
                      ? 'https://drive.google.com/file/d/... or direct download URL *'
                      : '/uploads/... or cutout file URL *'
                  }
                  className="md:col-span-2 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <input
                  type="text"
                  value={cutoutFileName}
                  onChange={(e) => setCutoutFileName(e.target.value)}
                  placeholder="Display File Name / Drive Label"
                  className="px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>

            {/* Thumbnail Showing the Newspaper Cutout */}
            <div className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/40 space-y-2">
              <ImageUploader
                label="Thumbnail Showing the Newspaper Cutout"
                value={thumbnailUrl}
                onChange={setThumbnailUrl}
                uploadBinary={uploadBinary}
                aspectRatio="4:3"
                maxPhotoMb={maxPhotoMb}
                autoCropEnabled={autoCrop}
                placeholder="/uploads/... or cutout thumbnail URL"
              />
              {thumbnailUrl.trim() && (
                <div className="pt-1 flex items-center gap-3">
                  <img
                    src={thumbnailUrl}
                    alt="Newspaper cutout preview"
                    referrerPolicy="no-referrer"
                    className="w-24 h-18 rounded border border-stone-300 dark:border-slate-700 object-cover bg-white"
                  />
                  <span className="text-[11px] text-stone-500">
                    Live card thumbnail preview shown in /press-coverage gallery.
                  </span>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Optional E-Paper / Online News Article URL
              </label>
              <input
                type="text"
                value={externalArticleUrl}
                onChange={(e) => setExternalArticleUrl(e.target.value)}
                placeholder="https://epaper.esakal.com/... (optional)"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            {/* Dynamic Custom Fields Builder */}
            <div className="p-3 rounded-lg border border-stone-200 dark:border-slate-700 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-stone-700 dark:text-slate-200">
                  Additional Metadata Fields ({customFields.length})
                </span>
                <div className="flex flex-wrap gap-1">
                  {presetLabels.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setCfLabel(lbl)}
                      className="px-2 py-0.5 rounded bg-stone-100 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-[10px] hover:bg-stone-200"
                    >
                      + {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cfLabel}
                  onChange={(e) => setCfLabel(e.target.value)}
                  placeholder="Field label (e.g. Circulation Edition)"
                  className="flex-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  value={cfValue}
                  onChange={(e) => setCfValue(e.target.value)}
                  placeholder="Value"
                  className="flex-1 px-2.5 py-1.5 rounded border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!cfLabel.trim() || !cfValue.trim()) return;
                    setCustomFields((prev) => [
                      ...prev,
                      { label: cfLabel.trim(), value: cfValue.trim() },
                    ]);
                    setCfLabel('');
                    setCfValue('');
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-stone-900 dark:bg-slate-700 text-white font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              {customFields.length > 0 && (
                <ul className="space-y-1">
                  {customFields.map((cf, i) => (
                    <li
                      key={`${cf.label}-${i}`}
                      className="flex items-center justify-between px-2.5 py-1 rounded bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700"
                    >
                      <span>
                        <strong>{cf.label}:</strong> {cf.value}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomFields((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Standard Options */}
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                />
                <span>Published (Visible)</span>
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
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                <span>Featured Story</span>
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isShareable}
                  onChange={(e) => setIsShareable(e.target.checked)}
                />
                <span>Allow Social Sharing</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-white font-bold"
              style={{ backgroundColor: 'var(--primary-color)' }}
            >
              {editingId
                ? isSuperAdmin
                  ? 'Save Cutout Updates'
                  : 'Submit Cutout Update for Super Admin Approval'
                : isSuperAdmin
                  ? 'Publish Newspaper Cutout'
                  : 'Upload Cutout for Super Admin Approval'}
            </button>
          </form>

          {/* Right List: Managed Newspaper Cutouts */}
          <div className="xl:col-span-6 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold">
              Managed Newspaper Cutouts ({pressCoverage.items.length})
            </h3>
            <div className="space-y-2.5 max-h-[880px] overflow-y-auto pr-1">
              {pressCoverage.items.length === 0 ? (
                <p className="text-stone-500 py-6 text-center">
                  No newspaper cutouts added yet.
                </p>
              ) : (
                pressCoverage.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg border border-stone-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-16 h-12 rounded border border-stone-200 dark:border-slate-700 bg-stone-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <FileText className="w-4 h-4 text-stone-400" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {item.publicationName}
                          </span>
                          <span className="text-stone-400">&middot;</span>
                          <span>{item.publicationDate}</span>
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
                          {item.category} &middot;{' '}
                          {item.cutoutSourceType === 'external'
                            ? 'External / Google Drive Link'
                            : item.cutoutFileName || 'Uploaded File'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => reorderCutout(idx, -1)}
                        className="p-1 rounded border disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pressCoverage.items.length - 1}
                        onClick={() => reorderCutout(idx, 1)}
                        className="p-1 rounded border disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCutoutVisibility(item)}
                        className="p-1 rounded border"
                        title={item.isPublished ? 'Hide cutout' : 'Publish cutout'}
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
                          setPublicationName(item.publicationName);
                          setEditionOrLocation(item.editionOrLocation || '');
                          setPublicationDate(item.publicationDate);
                          setCategory(item.category);
                          setPageOrColumn(item.pageOrColumn || '');
                          setJournalistOrByline(item.journalistOrByline || '');
                          setDescription(item.description);
                          setThumbnailUrl(item.thumbnailUrl || '');
                          setCutoutSourceType(item.cutoutSourceType || 'upload');
                          setCutoutUrl(item.cutoutUrl || '');
                          setCutoutFileName(item.cutoutFileName || '');
                          setExternalArticleUrl(item.externalArticleUrl || '');
                          setCustomFields(item.customFields || []);
                          setIsPinned(Boolean(item.isPinned));
                          setIsFeatured(Boolean(item.isFeatured));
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
                            `/api/admin/press-coverage/items/${item.id}`,
                            'DELETE',
                          )
                            .then((res) =>
                              notify(
                                'ok',
                                res?.queuedForApproval && res.message
                                  ? res.message
                                  : `Deleted cutout "${item.title}".`,
                              ),
                            )
                            .catch((err) => notify('err', (err as Error).message))
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                        title="Delete cutout"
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
