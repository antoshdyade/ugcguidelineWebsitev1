import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Mail,
  Newspaper,
  Pin,
  Printer,
  RotateCcw,
  Search,
  Star,
  UserCheck,
} from 'lucide-react';
import type {
  Department,
  NewsArticleItem,
  NewsArticlesData,
  SiteSettings,
} from '../types/cms';
import {
  DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG,
  filterNewsArticles,
  isEntityShareable,
  isRecordPublished,
} from '../lib/collegeFeaturesLogic';
import { sortByOrder } from '../lib/cmsLogic';
import { CmsHtmlContent } from './CmsHtmlContent';
import { SocialShareBar } from './SocialMediaWidgets';

interface NewsArticlesPortalProps {
  newsArticles: NewsArticlesData;
  departments: Department[];
  settings: SiteSettings;
  initialSlug?: string;
  initialId?: string;
  initialCategory?: string;
  onNavigate?: (path: string) => void;
}

function getSafeHref(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
  return trimmed;
}

export function NewsArticlesPortal({
  newsArticles,
  departments,
  settings,
  initialSlug,
  initialId,
  initialCategory,
  onNavigate,
}: NewsArticlesPortalProps) {
  const cfg = { ...DEFAULT_NEWS_ARTICLES_PORTAL_CONFIG, ...(newsArticles.config || {}) };
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'All');
  const [selectedDepartmentCode, setSelectedDepartmentCode] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'latest' | 'featured' | 'order'>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeArticle, setActiveArticle] = useState<NewsArticleItem | null>(null);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [liveViewCounts, setLiveViewCounts] = useState<Record<number, number>>({});
  const countedViewsRef = useRef<Set<number>>(new Set());

  const deptNameForCode = (code?: string) => {
    const clean = (code || '').trim();
    if (!clean || clean.toUpperCase() === 'ALL') return '';
    return (
      departments.find((d) => d.code.toLowerCase() === clean.toLowerCase())?.name || clean
    );
  };

  const publishedItems = useMemo(
    () =>
      sortByOrder(
        (newsArticles.items || []).filter(
          (item) => item.isPublished && isRecordPublished(item, 'moderationStatus'),
        ),
      ),
    [newsArticles.items],
  );

  useEffect(() => {
    if (initialCategory) setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (initialSlug) {
      const match = publishedItems.find((x) => x.slug === initialSlug);
      if (match) {
        setActiveArticle(match);
        return;
      }
    }
    if (initialId) {
      const num = Number(initialId);
      const match = publishedItems.find((x) => x.id === num);
      if (match) {
        setActiveArticle(match);
        return;
      }
    }
    if (!initialSlug && !initialId) {
      setActiveArticle(null);
    }
  }, [initialSlug, initialId, publishedItems]);

  // Record view count when an article is opened in Reader Mode
  useEffect(() => {
    if (!activeArticle) return;
    if (countedViewsRef.current.has(activeArticle.id)) return;
    countedViewsRef.current.add(activeArticle.id);
    fetch(`/api/public/news-articles/${activeArticle.id}/view`, { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res: { viewCount?: number } | null) => {
        if (res && typeof res.viewCount === 'number') {
          setLiveViewCounts((prev) => ({ ...prev, [activeArticle.id]: res.viewCount! }));
        }
      })
      .catch(() => {});
  }, [activeArticle]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(publishedItems.map((i) => i.category).filter(Boolean)))],
    [publishedItems],
  );

  const breakingArticles = useMemo(
    () => publishedItems.filter((i) => i.isBreaking),
    [publishedItems],
  );

  const visibleItems = useMemo(
    () => filterNewsArticles(publishedItems, selectedCategory, selectedDepartmentCode, searchQuery, sortBy),
    [publishedItems, selectedCategory, selectedDepartmentCode, searchQuery, sortBy],
  );

  const leadArticle = useMemo(() => {
    if (selectedCategory !== 'All' || selectedDepartmentCode !== 'All' || searchQuery.trim()) {
      return null;
    }
    return visibleItems.find((a) => a.isPinned || a.isFeatured) || visibleItems[0] || null;
  }, [visibleItems, selectedCategory, selectedDepartmentCode, searchQuery]);

  const gridItems = useMemo(() => {
    if (!leadArticle) return visibleItems;
    return visibleItems.filter((a) => a.id !== leadArticle.id);
  }, [visibleItems, leadArticle]);

  const featuredCount = useMemo(
    () => publishedItems.filter((i) => i.isFeatured || i.isBreaking).length,
    [publishedItems],
  );

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedDepartmentCode !== 'All' ||
    searchQuery.trim().length > 0 ||
    sortBy !== 'latest';

  const openArticle = (article: NewsArticleItem) => {
    setActiveArticle(article);
    if (onNavigate) {
      onNavigate(`/news-articles?slug=${encodeURIComponent(article.slug)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeArticle = () => {
    setActiveArticle(null);
    if (onNavigate) {
      onNavigate('/news-articles');
    }
  };

  const getDisplayViews = (article: NewsArticleItem) =>
    liveViewCounts[article.id] ?? article.viewCount ?? 0;

  if (activeArticle) {
    const coverHref = getSafeHref(activeArticle.featuredImageUrl);
    const attachmentHref = getSafeHref(activeArticle.attachmentUrl);
    const extRefHref = getSafeHref(activeArticle.externalReferenceUrl);
    const activeDeptLabel = deptNameForCode(activeArticle.authorDepartmentCode);
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/news-articles?slug=${encodeURIComponent(activeArticle.slug)}`
        : `/news-articles?slug=${encodeURIComponent(activeArticle.slug)}`;
    const related = publishedItems
      .filter((x) => x.id !== activeArticle.id && (x.category === activeArticle.category || x.isFeatured))
      .slice(0, 3);

    return (
      <div className="max-w-[1160px] mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeArticle}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All News Dispatches</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Dispatch</span>
            </button>
          </div>
        </div>

        <article className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="p-6 sm:p-10 space-y-5 border-b border-stone-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600 dark:text-slate-300 tabular-nums">
              {activeArticle.isBreaking && (
                <span className="font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Breaking Dispatch
                </span>
              )}
              {activeArticle.isBreaking && <span className="text-stone-400">&middot;</span>}
              <span className="font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                {activeArticle.category}
              </span>
              {activeDeptLabel && (
                <>
                  <span className="text-stone-400">&middot;</span>
                  <span className="font-medium">{activeDeptLabel}</span>
                </>
              )}
              <span className="text-stone-400">&middot;</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {activeArticle.publishedDate}
              </span>
              {activeArticle.readingTimeMinutes > 0 && (
                <>
                  <span className="text-stone-400">&middot;</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {activeArticle.readingTimeMinutes} min read
                  </span>
                </>
              )}
              <span className="text-stone-400">&middot;</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5" />
                {getDisplayViews(activeArticle)} views
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-stone-900 dark:text-white leading-tight">
              {activeArticle.title}
            </h1>

            {activeArticle.subtitle && (
              <p className="text-base sm:text-lg text-stone-600 dark:text-slate-300 leading-relaxed font-medium">
                {activeArticle.subtitle}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-stone-100 dark:border-slate-800 text-xs">
              <div>
                <p className="font-bold text-stone-900 dark:text-white">
                  By {activeArticle.authorName}
                </p>
                {activeArticle.authorDesignation && (
                  <p className="text-stone-500 dark:text-slate-400">{activeArticle.authorDesignation}</p>
                )}
              </div>
              <SocialShareBar
                title={activeArticle.title}
                url={shareUrl}
                summary={activeArticle.summary}
                settings={settings}
                location="portal"
                isShareable={isEntityShareable(activeArticle)}
                compact
              />
            </div>
          </div>

          {coverHref && !failedImages[activeArticle.id] && (
            <figure className="bg-stone-100 dark:bg-slate-950 border-b border-stone-200 dark:border-slate-800">
              <img
                src={coverHref}
                alt={activeArticle.title}
                referrerPolicy="no-referrer"
                onError={() => setFailedImages((prev) => ({ ...prev, [activeArticle.id]: true }))}
                className="w-full max-h-[480px] object-cover"
              />
              {activeArticle.featuredImageCaption && (
                <figcaption className="px-6 py-2.5 text-xs text-stone-600 dark:text-slate-400 italic">
                  {activeArticle.featuredImageCaption}
                </figcaption>
              )}
            </figure>
          )}

          <div className="p-6 sm:p-10 space-y-6">
            <div className="max-w-[75ch]">
              <CmsHtmlContent html={activeArticle.contentHtml} onNavigate={onNavigate} />
            </div>

            {activeArticle.customFields && activeArticle.customFields.length > 0 && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 text-xs">
                {activeArticle.customFields.map((cf, i) => (
                  <div key={i}>
                    <dt className="text-stone-500 dark:text-slate-400 font-semibold">{cf.label}</dt>
                    <dd className="font-bold text-stone-900 dark:text-white mt-0.5">{cf.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {(attachmentHref || extRefHref) && (
              <div className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 dark:text-white truncate">
                      {activeArticle.attachmentLabel || 'Official Circular / Press Release Attachment'}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">{attachmentHref || extRefHref}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {attachmentHref && (
                    <a
                      href={attachmentHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-bold whitespace-nowrap shrink-0"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Open / Download</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {extRefHref && (
                    <a
                      href={extRefHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      <span>External Reference</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {activeArticle.tags && activeArticle.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-100 dark:border-slate-800 text-xs">
                <span className="font-bold text-stone-500 uppercase tracking-wider text-[11px]">
                  Topics:
                </span>
                {activeArticle.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSearchQuery(tag);
                      closeArticle();
                    }}
                    className="px-2.5 py-1 rounded border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-stone-700 dark:text-slate-200 hover:bg-stone-100 font-medium"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        </article>

        {related.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
              More Campus Dispatches
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {related.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openArticle(item)}
                  className="text-left p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500 transition-colors space-y-1.5"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    {item.category} &middot; {item.publishedDate}
                  </p>
                  <p className="font-display font-bold text-sm text-stone-900 dark:text-white line-clamp-2">
                    {item.title}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 py-8 space-y-6">
      {/* Masthead */}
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
                onClick={() => onNavigate?.('/press-coverage')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold border border-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Newspaper className="w-3.5 h-3.5" />
                <span>Newspaper Cutouts Archive</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('/eureka')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Eureka Innovative Practices</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0 tabular-nums">
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold">{publishedItems.length}</p>
              <p className="text-[11px] text-white/80">Articles Published</p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold text-amber-300">{categories.length - 1}</p>
              <p className="text-[11px] text-white/80">Editorial Desks</p>
            </div>
            <div className="px-4 py-3 rounded-lg bg-white/10 border border-white/15">
              <p className="text-2xl font-bold">{featuredCount}</p>
              <p className="text-[11px] text-white/80">Lead Highlights</p>
            </div>
          </div>
        </div>
      </header>

      {/* Breaking Dispatch Ticker */}
      {breakingArticles.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0">
            Breaking Bulletin:
          </span>
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            {breakingArticles.map((ba, idx) => (
              <React.Fragment key={ba.id}>
                {idx > 0 && <span className="text-stone-400">&middot;</span>}
                <button
                  type="button"
                  onClick={() => openArticle(ba)}
                  className="font-semibold text-stone-900 dark:text-white hover:underline text-left"
                >
                  {ba.title}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <section
        aria-label="Filter News Articles"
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
              placeholder="Search headline, author, department, topic tag..."
              aria-label="Search institutional news articles"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by department"
              value={selectedDepartmentCode}
              onChange={(e) => setSelectedDepartmentCode(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            >
              <option value="All">All Departments &amp; Campus Desks</option>
              {departments.map((d) => (
                <option key={d.id} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <select
              aria-label="Sort news articles"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'latest' | 'featured' | 'order')}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-950"
            >
              <option value="latest">Newest First</option>
              <option value="featured">Featured First</option>
              <option value="order">Editorial Sequence</option>
            </select>
          </div>

          <div className="sm:col-span-2 flex items-center justify-end gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedDepartmentCode('All');
                  setSearchQuery('');
                  setSortBy('latest');
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Tier 1: Lead Editorial Story */}
      {leadArticle && (
        <article className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-6 bg-stone-100 dark:bg-slate-950 min-h-[260px] flex items-center justify-center overflow-hidden">
            {leadArticle.featuredImageUrl && !failedImages[leadArticle.id] ? (
              <img
                src={leadArticle.featuredImageUrl}
                alt={leadArticle.title}
                referrerPolicy="no-referrer"
                onError={() => setFailedImages((prev) => ({ ...prev, [leadArticle.id]: true }))}
                className="w-full h-full object-cover min-h-[260px] max-h-[380px]"
              />
            ) : (
              <div className="p-8 text-center text-stone-400 space-y-2">
                <Newspaper className="w-10 h-10 mx-auto" />
                <p className="text-xs font-semibold">{leadArticle.category}</p>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                <span className="font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  {leadArticle.isFeatured ? 'Lead Cover Story' : leadArticle.category}
                </span>
                <span className="text-stone-400">&middot;</span>
                <span className="text-stone-600 dark:text-slate-300">{leadArticle.category}</span>
                <span className="text-stone-400">&middot;</span>
                <span className="text-stone-600 dark:text-slate-300">{leadArticle.publishedDate}</span>
                {leadArticle.isPinned && (
                  <>
                    <span className="text-stone-400">&middot;</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white leading-tight">
                {leadArticle.title}
              </h2>

              {leadArticle.subtitle && (
                <p className="text-sm font-medium text-stone-600 dark:text-slate-300">
                  {leadArticle.subtitle}
                </p>
              )}

              <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed line-clamp-4">
                {leadArticle.summary}
              </p>
            </div>

            <div className="pt-3 border-t border-stone-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-stone-500 dark:text-slate-400">
                <span className="font-semibold text-stone-800 dark:text-slate-200">
                  {leadArticle.authorName}
                </span>
                {leadArticle.readingTimeMinutes ? ` · ${leadArticle.readingTimeMinutes} min read` : ''}
                {` · ${getDisplayViews(leadArticle)} views`}
              </div>
              <button
                type="button"
                onClick={() => openArticle(leadArticle)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white font-bold whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Read Full Article</span>
              </button>
            </div>
          </div>
        </article>
      )}

      {/* Tier 2 & 3: Broadsheet Grid */}
      {visibleItems.length === 0 ? (
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <Newspaper className="w-8 h-8 text-stone-400 mx-auto" />
          <p className="font-bold text-sm text-stone-800 dark:text-slate-200">
            No published news articles match your current filters.
          </p>
          <p className="text-xs text-stone-500">
            Clear your search or category filter to view all institutional dispatches.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {gridItems.map((article) => {
            const deptLabel = deptNameForCode(article.authorDepartmentCode);
            return (
              <article
                key={article.id}
                className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => openArticle(article)}
                    className="block w-full text-left bg-stone-100 dark:bg-slate-950 aspect-[16/9] overflow-hidden"
                  >
                    {article.featuredImageUrl && !failedImages[article.id] ? (
                      <img
                        src={article.featuredImageUrl}
                        alt={article.title}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [article.id]: true }))}
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 p-6">
                        <Newspaper className="w-8 h-8 mb-1.5" />
                        <span className="text-[11px] font-semibold">{article.category}</span>
                      </div>
                    )}
                  </button>

                  <div className="p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                      <span className="font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        {article.category}
                      </span>
                      <span className="text-stone-400">&middot;</span>
                      <span className="text-stone-500 dark:text-slate-400">{article.publishedDate}</span>
                      {article.isFeatured && (
                        <>
                          <span className="text-stone-400">&middot;</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700 dark:text-amber-400">
                            <Star className="w-3 h-3" /> Featured
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => openArticle(article)}
                      className="text-left block w-full"
                    >
                      <h3 className="font-display text-lg font-bold text-stone-900 dark:text-white leading-snug hover:underline line-clamp-2">
                        {article.title}
                      </h3>
                    </button>

                    {deptLabel && (
                      <p className="text-[11px] font-semibold text-stone-500 dark:text-slate-400 truncate">
                        {deptLabel}
                      </p>
                    )}

                    <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                      {article.summary}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-slate-400 truncate">
                    {article.authorName}
                    {article.readingTimeMinutes ? ` · ${article.readingTimeMinutes}m` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => openArticle(article)}
                    className="font-bold text-amber-800 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    Read Dispatch &rarr;
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Editorial Desk Info Footer Box */}
      <aside className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-5 flex items-start gap-3">
          <UserCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-sm text-stone-900 dark:text-white">
              {cfg.editorialDeskName}
            </p>
            <p className="text-stone-600 dark:text-slate-300">{cfg.officeAddress}</p>
            <p className="inline-flex items-center gap-1.5 text-stone-600 dark:text-slate-300">
              <Mail className="w-3.5 h-3.5 text-amber-600" />
              <a href={`mailto:${cfg.editorialEmail}`} className="underline">
                {cfg.editorialEmail}
              </a>
              {cfg.editorialPhone ? ` · ${cfg.editorialPhone}` : ''}
            </p>
          </div>
        </div>
        <div className="lg:col-span-7 border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-slate-800 pt-3 lg:pt-0 lg:pl-5 space-y-1">
          <p className="font-bold text-stone-900 dark:text-white uppercase tracking-wider text-[11px]">
            Editorial Moderation &amp; Publishing Policy
          </p>
          <p className="text-stone-600 dark:text-slate-300 leading-relaxed">
            {cfg.submissionGuidelines}
          </p>
        </div>
      </aside>
    </div>
  );
}
