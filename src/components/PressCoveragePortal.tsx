import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Mail,
  MapPin,
  Newspaper,
  Phone,
  Pin,
  Printer,
  RotateCcw,
  Search,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import type { NewspaperCutoutItem, PressCoverageData, SiteSettings } from '../types/cms';
import {
  DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG,
  filterPressCutouts,
  isEntityShareable,
  isRecordPublished,
} from '../lib/collegeFeaturesLogic';
import { sortByOrder } from '../lib/cmsLogic';
import { SocialShareBar } from './SocialMediaWidgets';

interface PressCoveragePortalProps {
  pressCoverage: PressCoverageData;
  settings: SiteSettings;
  initialCutoutId?: string;
  initialCategory?: string;
  onNavigate?: (path: string) => void;
}

function getSafeHref(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  return trimmed;
}

function isImageUrl(url: string): boolean {
  return /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(url.trim());
}

function isPdfUrl(url: string): boolean {
  return /\.pdf(\?.*)?$/i.test(url.trim());
}

function getGoogleDrivePreviewUrl(url: string): string | null {
  const m = url.match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m && m[1]) {
    return `https://drive.google.com/file/d/${m[1]}/preview`;
  }
  return null;
}

export function PressCoveragePortal({
  pressCoverage,
  settings,
  initialCutoutId,
  initialCategory,
  onNavigate,
}: PressCoveragePortalProps) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'All');
  const [selectedPublication, setSelectedPublication] = useState('All');
  const [sortBy, setSortBy] = useState<'latest' | 'order' | 'publication'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCutout, setActiveCutout] = useState<NewspaperCutoutItem | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<number, boolean>>({});
  const [modalImageFailed, setModalImageFailed] = useState(false);

  const cfg = { ...DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG, ...(pressCoverage.config || {}) };

  const publishedItems = useMemo(
    () =>
      sortByOrder(
        (pressCoverage.items || []).filter(
          (item) => item.isPublished && isRecordPublished(item, 'moderationStatus'),
        ),
      ),
    [pressCoverage.items],
  );

  useEffect(() => {
    if (initialCategory) setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (!initialCutoutId) return;
    const numericId = Number(initialCutoutId);
    const match = publishedItems.find((item) => item.id === numericId);
    if (match) {
      setModalImageFailed(false);
      setActiveCutout(match);
    }
  }, [initialCutoutId, publishedItems]);

  useEffect(() => {
    if (!activeCutout) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCutout(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCutout]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(publishedItems.map((i) => i.category).filter(Boolean)))],
    [publishedItems],
  );

  const publications = useMemo(
    () => [
      'All',
      ...Array.from(new Set(publishedItems.map((i) => i.publicationName).filter(Boolean))),
    ],
    [publishedItems],
  );

  const visibleItems = useMemo(
    () =>
      filterPressCutouts(
        publishedItems,
        selectedCategory,
        selectedPublication,
        searchQuery,
        sortBy,
      ),
    [publishedItems, selectedCategory, selectedPublication, searchQuery, sortBy],
  );

  const distinctNewspaperCount = useMemo(
    () => new Set(publishedItems.map((i) => (i.publicationName || '').trim().toLowerCase()).filter(Boolean)).size,
    [publishedItems],
  );

  const pinnedCount = useMemo(
    () => publishedItems.filter((i) => i.isPinned || i.isFeatured).length,
    [publishedItems],
  );

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedPublication !== 'All' ||
    searchQuery.trim().length > 0 ||
    sortBy !== 'latest';

  const openCutoutHref = (href: string, external: boolean) => {
    if (!external && href.startsWith('/') && onNavigate) {
      onNavigate(href);
    }
  };

  return (
    <div className="max-w-[1380px] mx-auto px-4 py-8 space-y-6">
      {/* Press & Newspaper Cutouts Masthead */}
      <header
        className="rounded-xl p-6 sm:p-8 text-white shadow-sm border border-stone-200 dark:border-slate-800 space-y-4"
        style={{ backgroundColor: 'var(--primary-color)' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
              {cfg.heroBadge}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight">
              {cfg.heroTitle}
            </h1>
            <p className="text-sm text-white/90 leading-relaxed">{cfg.heroSubtitle}</p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Press Dossier</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('/gallery')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Newspaper className="w-3.5 h-3.5" />
                <span>Campus Picture &amp; Video Gallery</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0 tabular-nums">
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold">{publishedItems.length}</p>
              <p className="text-[11px] text-white/80">Press Clippings</p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold text-amber-300">{distinctNewspaperCount}</p>
              <p className="text-[11px] text-white/80">Newspapers</p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold">{pinnedCount}</p>
              <p className="text-[11px] text-white/80">Featured Stories</p>
            </div>
          </div>
        </div>
      </header>

      {/* Filters & Search Toolbar */}
      <section
        aria-label="Filter Newspaper Cutouts"
        className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm"
      >
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'text-white border-transparent'
                  : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-700'
              }`}
              style={selectedCategory === cat ? { backgroundColor: 'var(--primary-color)' } : undefined}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-stone-100 dark:border-slate-800 items-center">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search headline, newspaper, edition, journalist..."
              aria-label="Search newspaper cutouts"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by newspaper publication"
              value={selectedPublication}
              onChange={(e) => setSelectedPublication(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            >
              {publications.map((pub) => (
                <option key={pub} value={pub}>
                  {pub === 'All' ? 'All Newspapers / Media' : pub}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              aria-label="Sort newspaper cutouts"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'latest' | 'order' | 'publication')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            >
              <option value="latest">Latest Date</option>
              <option value="order">Display Order</option>
              <option value="publication">Newspaper A–Z</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex justify-end">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedPublication('All');
                  setSearchQuery('');
                  setSortBy('latest');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Layout: Newspaper Cutouts Grid + PRO Coordinator Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          {visibleItems.length === 0 ? (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <Newspaper className="w-8 h-8 text-stone-400 mx-auto" />
              <p className="text-sm font-semibold text-stone-700 dark:text-slate-200">
                No newspaper cutouts match the current filter criteria.
              </p>
              <p className="text-xs text-stone-500">
                Try clearing the search term or selecting a different newspaper or category.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {visibleItems.map((item) => {
                const safeThumb = getSafeHref(item.thumbnailUrl);
                const safeCutout = getSafeHref(item.cutoutUrl);
                const safeArticle = getSafeHref(item.externalArticleUrl);
                const thumbFailed = Boolean(failedThumbIds[item.id]);
                const showThumbImage = Boolean(safeThumb && !thumbFailed);
                const isExternalDrive =
                  item.cutoutSourceType === 'external' ||
                  Boolean(safeCutout && /^https?:\/\//i.test(safeCutout));

                return (
                  <article
                    key={item.id}
                    id={`cutout-${item.id}`}
                    className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {/* Newspaper Cutout Thumbnail Preview */}
                      <button
                        type="button"
                        onClick={() => {
                          setModalImageFailed(false);
                          setActiveCutout(item);
                        }}
                        aria-label={`Open full cutout preview for ${item.title}`}
                        className="group relative block w-full aspect-[4/3] bg-stone-100 dark:bg-slate-800 border-b border-stone-200 dark:border-slate-800 overflow-hidden text-left"
                      >
                        {showThumbImage ? (
                          <img
                            src={safeThumb!}
                            alt={`${item.publicationName} newspaper cutout: ${item.title}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedThumbIds((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full p-5 flex flex-col justify-between bg-stone-100 dark:bg-slate-800/90 text-stone-700 dark:text-slate-200">
                            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-stone-500 dark:text-slate-400 border-b border-stone-300 dark:border-slate-700 pb-2">
                              <span>{item.publicationName}</span>
                              <span className="tabular-nums">{item.publicationDate}</span>
                            </div>
                            <div className="space-y-1.5 my-auto py-2">
                              <Newspaper className="w-7 h-7 text-amber-700 dark:text-amber-400" />
                              <p className="font-display text-base font-bold leading-snug line-clamp-3">
                                {item.title}
                              </p>
                            </div>
                            <p className="text-[11px] text-stone-500 dark:text-slate-400">
                              Click to inspect newspaper cutout file
                            </p>
                          </div>
                        )}
                      </button>

                      {/* Card Body */}
                      <div className="p-4 sm:p-5 space-y-2.5">
                        {/* Clean Unboxed Metadata Line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-stone-500 dark:text-slate-400 tabular-nums">
                          <span className="font-bold text-amber-800 dark:text-amber-400 uppercase tracking-wide">
                            {item.publicationName}
                          </span>
                          {item.editionOrLocation && (
                            <>
                              <span>&middot;</span>
                              <span>{item.editionOrLocation}</span>
                            </>
                          )}
                          <span>&middot;</span>
                          <span>{item.publicationDate}</span>
                          <span>&middot;</span>
                          <span className="font-medium text-stone-700 dark:text-slate-300">
                            {item.category}
                          </span>
                          {item.isPinned && (
                            <>
                              <span>&middot;</span>
                              <span className="inline-flex items-center gap-0.5 font-bold text-amber-700 dark:text-amber-400">
                                <Pin className="w-3 h-3" /> Pinned
                              </span>
                            </>
                          )}
                          {item.isFeatured && (
                            <>
                              <span>&middot;</span>
                              <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 dark:text-emerald-400">
                                <Star className="w-3 h-3" /> Featured
                              </span>
                            </>
                          )}
                        </div>

                        <h2 className="font-display text-base sm:text-lg font-bold text-stone-900 dark:text-white leading-snug">
                          <button
                            type="button"
                            onClick={() => {
                              setModalImageFailed(false);
                              setActiveCutout(item);
                            }}
                            className="text-left hover:underline"
                          >
                            {item.title}
                          </button>
                        </h2>

                        <p className="text-xs sm:text-sm text-stone-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {item.description}
                        </p>

                        {(item.pageOrColumn || item.journalistOrByline) && (
                          <p className="text-[11px] text-stone-500 dark:text-slate-400 tabular-nums">
                            {[item.pageOrColumn, item.journalistOrByline].filter(Boolean).join(' · ')}
                          </p>
                        )}

                        {item.customFields && item.customFields.length > 0 && (
                          <dl className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-1 text-xs">
                            {item.customFields.slice(0, 3).map((cf, idx) => (
                              <div key={idx} className="flex items-baseline justify-between gap-2">
                                <dt className="text-stone-500 dark:text-slate-400 truncate">{cf.label}</dt>
                                <dd className="font-semibold text-stone-800 dark:text-slate-200 text-right tabular-nums">
                                  {cf.value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div className="px-4 sm:px-5 pb-4 space-y-3">
                      <div className="pt-3 border-t border-stone-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setModalImageFailed(false);
                            setActiveCutout(item);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                          style={{ backgroundColor: 'var(--primary-color)' }}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Cutout</span>
                        </button>

                        {safeCutout && (
                          <a
                            href={safeCutout}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={!isExternalDrive ? item.cutoutFileName || undefined : undefined}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold text-stone-800 dark:text-slate-100 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                          >
                            {isExternalDrive ? (
                              <ExternalLink className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                            ) : (
                              <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                            )}
                            <span>{isExternalDrive ? 'Open Drive / Link' : 'Download Cutout'}</span>
                          </a>
                        )}

                        {safeArticle && (
                          <a
                            href={safeArticle}
                            target={safeArticle.startsWith('/') ? undefined : '_blank'}
                            rel={safeArticle.startsWith('/') ? undefined : 'noopener noreferrer'}
                            onClick={(e) => {
                              if (safeArticle.startsWith('/') && onNavigate) {
                                e.preventDefault();
                                openCutoutHref(safeArticle, false);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-800 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>E-Paper</span>
                          </a>
                        )}
                      </div>

                      <SocialShareBar
                        compact
                        isShareable={isEntityShareable(item)}
                        title={`${item.publicationName}: ${item.title}`}
                        summary={`${item.publicationDate} · ${item.description}`}
                        settings={settings}
                        location="portal"
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: PRO Media Coordinator & Guidelines */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 shadow-sm text-xs">
            <div className="flex items-center gap-2 pb-2 border-b border-stone-100 dark:border-slate-800">
              <UserCheck className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <h2 className="text-sm font-bold text-stone-900 dark:text-white">
                Public Relations &amp; Media Desk
              </h2>
            </div>
            <div>
              <p className="font-bold text-sm text-stone-900 dark:text-white">{cfg.coordinatorName}</p>
              <p className="text-stone-500 dark:text-slate-400">{cfg.coordinatorTitle}</p>
            </div>
            <div className="space-y-1.5 text-stone-700 dark:text-slate-300 tabular-nums">
              {cfg.coordinatorEmail && (
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <a href={`mailto:${cfg.coordinatorEmail}`} className="hover:underline">
                    {cfg.coordinatorEmail}
                  </a>
                </p>
              )}
              {cfg.coordinatorPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  <span>{cfg.coordinatorPhone}</span>
                </p>
              )}
              {cfg.officeAddress && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>{cfg.officeAddress}</span>
                </p>
              )}
              <p className="flex items-center gap-2 pt-1 text-stone-500 dark:text-slate-400">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>Media Desk Hours: Mon – Sat · 09:30 AM – 05:30 PM</span>
              </p>
            </div>
          </div>

          {cfg.submissionGuidelines && (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 shadow-sm text-xs">
              <h2 className="text-sm font-bold text-stone-900 dark:text-white pb-2 border-b border-stone-100 dark:border-slate-800">
                Press Archive &amp; Approval Standards
              </h2>
              <p className="text-stone-600 dark:text-slate-300 leading-relaxed">
                {cfg.submissionGuidelines}
              </p>
            </div>
          )}

          <SocialShareBar
            title={`${settings.shortCode} Newspaper Cutouts & Media Coverage`}
            summary={cfg.heroSubtitle}
            settings={settings}
            location="portal"
          />
        </aside>
      </div>

      {/* Newspaper Cutout Lightbox Modal */}
      {activeCutout && (() => {
        const safeCutout = getSafeHref(activeCutout.cutoutUrl);
        const safeThumb = getSafeHref(activeCutout.thumbnailUrl);
        const safeArticle = getSafeHref(activeCutout.externalArticleUrl);
        const drivePreview = safeCutout ? getGoogleDrivePreviewUrl(safeCutout) : null;
        const cutoutIsImage = safeCutout ? isImageUrl(safeCutout) : false;
        const cutoutIsPdf = safeCutout ? isPdfUrl(safeCutout) : false;
        const displayImg = !modalImageFailed
          ? cutoutIsImage && safeCutout
            ? safeCutout
            : safeThumb
          : null;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cutout-modal-title"
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
            onClick={() => setActiveCutout(null)}
          >
            <div
              className="w-full max-w-4xl rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="px-5 py-3.5 text-white flex items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 truncate tabular-nums">
                    {activeCutout.publicationName}
                    {activeCutout.editionOrLocation ? ` · ${activeCutout.editionOrLocation}` : ''} ·{' '}
                    {activeCutout.publicationDate}
                  </p>
                  <h3 id="cutout-modal-title" className="font-display text-base sm:text-lg font-bold truncate">
                    {activeCutout.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCutout(null)}
                  aria-label="Close newspaper cutout preview"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
                {/* Preview Surface: Image, PDF, Google Drive Embed, or Clean Link Card */}
                {cutoutIsPdf && safeCutout ? (
                  <iframe
                    src={safeCutout}
                    title={activeCutout.title}
                    className="w-full h-[460px] rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50"
                  />
                ) : drivePreview ? (
                  <div className="space-y-3">
                    {displayImg && (
                      <div className="rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-100 dark:bg-slate-950 overflow-hidden max-h-[340px] flex items-center justify-center">
                        <img
                          src={displayImg}
                          alt={activeCutout.title}
                          referrerPolicy="no-referrer"
                          onError={() => setModalImageFailed(true)}
                          className="max-h-[340px] w-auto object-contain"
                        />
                      </div>
                    )}
                    <iframe
                      src={drivePreview}
                      title={`${activeCutout.title} Google Drive preview`}
                      className="w-full h-[380px] rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50"
                    />
                  </div>
                ) : displayImg ? (
                  <div className="rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center max-h-[520px]">
                    <img
                      src={displayImg}
                      alt={activeCutout.title}
                      referrerPolicy="no-referrer"
                      onError={() => setModalImageFailed(true)}
                      className="max-h-[520px] w-auto object-contain"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/50 p-8 text-center space-y-2">
                    <Newspaper className="w-9 h-9 text-amber-700 dark:text-amber-400 mx-auto" />
                    <p className="text-sm font-semibold text-stone-800 dark:text-slate-100">
                      {activeCutout.cutoutFileName || 'External Newspaper Cutout Document'}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-slate-400">
                      Use the download / link action below to open the full clipping in a new tab.
                    </p>
                  </div>
                )}

                {/* Details */}
                <div className="space-y-3 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-500 dark:text-slate-400 tabular-nums">
                    <span className="font-semibold text-stone-800 dark:text-slate-200">
                      {activeCutout.category}
                    </span>
                    {activeCutout.pageOrColumn && (
                      <>
                        <span>&middot;</span>
                        <span>{activeCutout.pageOrColumn}</span>
                      </>
                    )}
                    {activeCutout.journalistOrByline && (
                      <>
                        <span>&middot;</span>
                        <span>{activeCutout.journalistOrByline}</span>
                      </>
                    )}
                  </div>

                  <p className="text-stone-700 dark:text-slate-200 leading-relaxed">
                    {activeCutout.description}
                  </p>

                  {activeCutout.customFields && activeCutout.customFields.length > 0 && (
                    <div className="rounded-lg border border-stone-200 dark:border-slate-700 overflow-hidden text-xs">
                      <div className="px-3 py-1.5 bg-stone-100 dark:bg-slate-800 font-bold uppercase tracking-wider text-stone-600 dark:text-slate-300 text-[11px]">
                        Clipping Reference Metadata
                      </div>
                      <dl className="divide-y divide-stone-100 dark:divide-slate-800">
                        {activeCutout.customFields.map((cf, idx) => (
                          <div key={idx} className="px-3 py-2 flex items-center justify-between gap-3">
                            <dt className="font-semibold text-stone-600 dark:text-slate-400">{cf.label}</dt>
                            <dd className="font-medium text-stone-900 dark:text-white tabular-nums text-right">
                              {cf.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div className="pt-2 border-t border-stone-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {safeCutout && (
                        <a
                          href={safeCutout}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={
                            activeCutout.cutoutSourceType === 'upload'
                              ? activeCutout.cutoutFileName || undefined
                              : undefined
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white whitespace-nowrap shrink-0"
                          style={{ backgroundColor: 'var(--primary-color)' }}
                        >
                          {activeCutout.cutoutSourceType === 'external' ? (
                            <ExternalLink className="w-3.5 h-3.5" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {activeCutout.cutoutSourceType === 'external'
                              ? 'Open External / Google Drive Link'
                              : 'Download Full Cutout File'}
                          </span>
                        </a>
                      )}
                      {safeArticle && (
                        <a
                          href={safeArticle}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Read Digital E-Paper Article</span>
                        </a>
                      )}
                    </div>

                    <SocialShareBar
                      compact
                      isShareable={isEntityShareable(activeCutout)}
                      title={`${activeCutout.publicationName}: ${activeCutout.title}`}
                      summary={activeCutout.description}
                      settings={settings}
                      location="portal"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
