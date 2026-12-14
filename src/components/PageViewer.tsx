import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Bell, Briefcase, Calendar, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, FlaskConical, Globe2, HelpCircle, Mail, MapPin, Phone, Search, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { filterVisibleElements, formatCommitteeGroupLabel, sortByOrder } from '../lib/cmsLogic';
import {
  filterResearchPatents,
  filterResearchProjects,
  isEntityShareable,
  isRecordPublished,
} from '../lib/collegeFeaturesLogic';
import { useThemeAccessibility } from '../context/ThemeAccessibilityContext';
import { CmsHtmlContent } from './CmsHtmlContent';
import { SectionDocumentRepository } from './QuickLinksRepository';
import { SocialShareBar } from './SocialMediaWidgets';
import type {
  CampusEvent,
  CmsCategory,
  CmsDocument,
  CmsPage,
  Conference,
  ConferenceSlide,
  Department,
  LeadershipProfile,
  ResearchPortfolioData,
  SiteSettings,
} from '../types/cms';

interface PageViewerProps {
  slug?: string;
  categorySlug?: string;
  categories: CmsCategory[];
  pages: CmsPage[];
  leadership: LeadershipProfile[];
  events: CampusEvent[];
  documents?: CmsDocument[];
  conferences?: Conference[];
  researchSliderSlides?: ConferenceSlide[];
  researchPortfolio?: ResearchPortfolioData;
  departments?: Department[];
  settings?: SiteSettings;
  onNavigate: (path: string) => void;
}

export function PageViewer({
  slug,
  categorySlug,
  categories,
  pages,
  leadership,
  events,
  documents = [],
  conferences = [],
  researchSliderSlides = [],
  researchPortfolio,
  departments = [],
  settings,
  onNavigate,
}: PageViewerProps) {
  const { toggleSpeech, isSpeaking, ttsConfig } = useThemeAccessibility();
  const articleRef = useRef<HTMLElement | null>(null);
  const [researchSlideIdx, setResearchSlideIdx] = useState(0);
  const [projectStatusFilter, setProjectStatusFilter] = useState('All');
  const [projectAgencyFilter, setProjectAgencyFilter] = useState('All');
  const [projectSearch, setProjectSearch] = useState('');
  const [patentTypeFilter, setPatentTypeFilter] = useState('All');
  const [patentYearFilter, setPatentYearFilter] = useState('All');
  const [patentSearch, setPatentSearch] = useState('');

  useEffect(() => {
    if (researchSliderSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setResearchSlideIdx((prev) => (prev + 1) % researchSliderSlides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [researchSliderSlides.length]);

  const publishedPages = useMemo(
    () => pages.filter((p) => p.isPublished !== false && isRecordPublished(p)),
    [pages],
  );
  const publishedProjects = useMemo(
    () =>
      (researchPortfolio?.projects || []).filter(
        (p) => p.isPublished !== false && isRecordPublished(p, 'moderationStatus'),
      ),
    [researchPortfolio],
  );
  const publishedPatents = useMemo(
    () =>
      (researchPortfolio?.patents || []).filter(
        (p) => p.isPublished !== false && isRecordPublished(p, 'moderationStatus'),
      ),
    [researchPortfolio],
  );
  const projectAgencies = useMemo(
    () => ['All', ...Array.from(new Set(publishedProjects.map((p) => p.fundingAgency).filter(Boolean)))],
    [publishedProjects],
  );
  const patentTypes = useMemo(
    () => ['All', ...Array.from(new Set(publishedPatents.map((p) => p.itemType).filter(Boolean)))],
    [publishedPatents],
  );
  const patentYears = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set(
          publishedPatents
            .map((p) => (p.filingOrGrantDate || '').slice(0, 4))
            .filter((y) => /^\d{4}$/.test(y)),
        ),
      ).sort((a, b) => b.localeCompare(a)),
    ],
    [publishedPatents],
  );
  const visibleProjects = useMemo(
    () => filterResearchProjects(publishedProjects, projectStatusFilter, projectAgencyFilter, projectSearch),
    [publishedProjects, projectStatusFilter, projectAgencyFilter, projectSearch],
  );
  const visiblePatents = useMemo(
    () => filterResearchPatents(publishedPatents, patentTypeFilter, patentSearch, patentYearFilter),
    [publishedPatents, patentTypeFilter, patentSearch, patentYearFilter],
  );

  const resolvedCategory = categorySlug ? categories.find((c) => c.slug === categorySlug) : undefined;
  const categoryPages = resolvedCategory
    ? publishedPages.filter((p) => p.categorySlug === resolvedCategory.slug).sort((a, b) => a.sortOrder - b.sortOrder)
    : [];

  const page = slug
    ? publishedPages.find((p) => p.slug === slug)
    : resolvedCategory
      ? categoryPages[0]
      : publishedPages[0];

  if (!page && resolvedCategory) {
    return (
      <div className="max-w-[1380px] mx-auto px-4 py-8">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-slate-400 mb-6">
          <button type="button" onClick={() => onNavigate('/')} className="hover:underline">
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="font-semibold text-stone-800 dark:text-slate-200">{resolvedCategory.name}</span>
        </nav>
        <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
            Institutional Portal
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mb-3">
            {resolvedCategory.name}
          </h1>
          <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed mb-6">
            {resolvedCategory.description}
          </p>
          <p className="text-xs text-stone-500 dark:text-slate-400">
            No micro-pages have been published under this category yet. Staff can add pages inside Admin Dashboard &rarr; Pages &amp; UGC Content.
          </p>
        </div>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="max-w-[1380px] mx-auto px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-bold mb-2">Disclosure Page Not Found</h2>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="px-4 py-2 rounded bg-slate-900 text-white text-sm"
        >
          Return Home
        </button>
      </div>
    );
  }

  const category = categories.find((c) => c.slug === page.categorySlug);
  const siblingPages = publishedPages
    .filter((p) => p.categorySlug === page.categorySlug)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="max-w-[1380px] mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-slate-400 mb-6">
        <button type="button" onClick={() => onNavigate('/')} className="hover:underline">
          Home
        </button>
        <ChevronRight className="w-3.5 h-3.5" />
        <button
          type="button"
          onClick={() => onNavigate(`/category/${category?.slug || page.categorySlug}`)}
          className="hover:underline"
        >
          {category?.name || page.categorySlug}
        </button>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-semibold text-stone-800 dark:text-slate-200">{page.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Category Left Sidebar */}
        <aside className="lg:col-span-3 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400 px-2 mb-3">
            {category?.name}
          </p>
          <ul className="space-y-1">
            {siblingPages.map((sib) => {
              const active = sib.slug === page.slug;
              return (
                <li key={sib.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/page/${sib.slug}`)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                      active
                        ? 'text-white font-semibold'
                        : 'text-stone-700 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800'
                    }`}
                    style={active ? { backgroundColor: 'var(--primary-color)' } : undefined}
                  >
                    {sib.title}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Main Disclosure Content */}
        <article ref={articleRef} className="lg:col-span-9 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 mb-6 border-b border-stone-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-medium text-stone-500 dark:text-slate-400 mb-1">
                {page.subtitle || `${category?.name || 'Institutional'} · Official Information`}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white">
                {page.title}
              </h1>
              <p data-no-listen="1" className="text-xs text-stone-500 dark:text-slate-400 mt-2 tabular-nums">
                Last Verified: {page.updatedAt} · Updated by {page.updatedBy}
              </p>
            </div>
            {ttsConfig.enabled !== false && (
              <button
                type="button"
                data-no-listen="1"
                onClick={() => toggleSpeech(articleRef.current)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 shrink-0"
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isSpeaking ? 'Stop Audio' : 'Read Aloud'}</span>
              </button>
            )}
          </div>

          <CmsHtmlContent
            html={page.contentHtml}
            className="text-stone-700 dark:text-slate-200"
            onNavigate={onNavigate}
          />

          {/* Structured Dynamic Micro-Page Elements (Admin-Manageable: Add, Edit, Swap, Show/Hide, Delete) */}
          {(() => {
            const visibleEls = filterVisibleElements(page.elements);
            if (visibleEls.length === 0) return null;
            const metricEls = visibleEls.filter((el) => el.elementType === 'metric_row');
            const cardEls = visibleEls.filter((el) => el.elementType !== 'metric_row');
            return (
              <div className="mt-7 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-5">
                {metricEls.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {metricEls.map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/50"
                      >
                        <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                          {m.badge || 'Highlight'}
                        </p>
                        <p className="text-base font-bold text-stone-900 dark:text-white mt-0.5 tabular-nums">
                          {m.title}
                        </p>
                        {m.description && (
                          <p className="text-xs text-stone-600 dark:text-slate-300 mt-1">{m.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {cardEls.length > 0 && (
                  <div className="space-y-3">
                    {cardEls.map((el) => {
                      const isExt = el.url ? /^https?:\/\//i.test(el.url) : false;
                      const isNotice = el.elementType === 'notice_card';
                      const isDownload = el.elementType === 'download_link';
                      const isFaq = el.elementType === 'faq_item';
                      return (
                        <div
                          key={el.id}
                          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                            isNotice
                              ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20'
                              : 'border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40'
                          }`}
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-slate-400 tabular-nums">
                              <span
                                className="inline-flex items-center gap-1 font-bold uppercase tracking-wider"
                                style={{ color: 'var(--secondary-color)' }}
                              >
                                {isNotice ? (
                                  <Bell className="w-3.5 h-3.5" />
                                ) : isDownload ? (
                                  <FileText className="w-3.5 h-3.5" />
                                ) : isFaq ? (
                                  <HelpCircle className="w-3.5 h-3.5" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {el.badge ||
                                    (isNotice
                                      ? 'Notice'
                                      : isDownload
                                        ? 'Document'
                                        : isFaq
                                          ? 'FAQ'
                                          : 'Highlight')}
                                </span>
                              </span>
                              {el.date && <span>· {el.date}</span>}
                            </div>
                            <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-white">
                              {el.title}
                            </h3>
                            {el.description && (
                              <p className="text-xs sm:text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                                {el.description}
                              </p>
                            )}
                          </div>
                          {el.url && (
                            <a
                              href={el.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white shrink-0 self-start sm:self-center"
                              style={{ backgroundColor: 'var(--primary-color)' }}
                            >
                              {isExt ? <ExternalLink className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                              <span>{el.linkLabel || (isExt ? 'Open Link' : 'Download PDF')}</span>
                            </a>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Research Category Dedicated Slider & Live Conferences / Events / Workshops */}
          {page.categorySlug === 'research' && (
            <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-5">
              {researchSliderSlides.length > 0 && (() => {
                const activeSlide = researchSliderSlides[researchSlideIdx % researchSliderSlides.length];
                return (
                  <div className="relative rounded-xl overflow-hidden border border-stone-200 dark:border-slate-700 bg-slate-900 min-h-[260px] flex items-end">
                    <img
                      src={activeSlide.imageUrl}
                      alt={activeSlide.title}
                      className="absolute inset-0 w-full h-full object-cover opacity-75"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
                    <div className="relative z-10 p-6 text-white w-full pr-24">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                        Research Highlights &amp; Symposia Slider
                      </p>
                      <h2 className="font-display text-xl sm:text-2xl font-bold mb-1">{activeSlide.title}</h2>
                      {activeSlide.caption && (
                        <p className="text-xs sm:text-sm text-slate-200 max-w-2xl mb-3">{activeSlide.caption}</p>
                      )}
                      {activeSlide.ctaLabel && activeSlide.ctaLink && (
                        <button
                          type="button"
                          onClick={() => onNavigate(activeSlide.ctaLink!)}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                        >
                          {activeSlide.ctaLabel} &rarr;
                        </button>
                      )}
                    </div>
                    {researchSliderSlides.length > 1 && (
                      <>
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Previous research slide"
                            onClick={() =>
                              setResearchSlideIdx((prev) => (prev - 1 + researchSliderSlides.length) % researchSliderSlides.length)
                            }
                            className="p-1.5 rounded-full bg-slate-950/65 text-white border border-white/20 hover:bg-slate-950"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Next research slide"
                            onClick={() => setResearchSlideIdx((prev) => (prev + 1) % researchSliderSlides.length)}
                            className="p-1.5 rounded-full bg-slate-950/65 text-white border border-white/20 hover:bg-slate-950"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="absolute bottom-3 right-4 z-10 flex gap-1.5">
                          {researchSliderSlides.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              aria-label={`Research slide ${idx + 1}`}
                              onClick={() => setResearchSlideIdx(idx)}
                              className={`h-2 rounded-full transition-all ${
                                idx === researchSlideIdx % researchSliderSlides.length ? 'w-5 bg-amber-400' : 'w-2 bg-white/50'
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
                    <Globe2 className="w-5 h-5 text-amber-600" />
                    National / International Conferences, Workshops &amp; Research Events
                  </h2>
                  <p className="text-xs text-stone-500 dark:text-slate-400">
                    Admin-managed conferences, workshops, FDPs, and symposia with dedicated microsites &amp; submission portals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/conferences')}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                >
                  Open Full Research Conferences &amp; Events Portal &rarr;
                </button>
              </div>

              {conferences.filter((c) => c.isPublished && isRecordPublished(c)).length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sortByOrder(conferences.filter((c) => c.isPublished && isRecordPublished(c))).map((conf) => (
                    <div
                      key={conf.id}
                      className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40 overflow-hidden flex flex-col justify-between"
                    >
                      <div className="p-4 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase">
                          <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950">{conf.scope}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-stone-800 dark:text-slate-200">
                            {conf.mode}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-stone-900 dark:text-white">
                          {conf.shortName}: {conf.title}
                        </h3>
                        <p className="text-xs text-stone-600 dark:text-slate-300 line-clamp-2">{conf.theme}</p>
                        <div className="flex flex-wrap gap-3 text-[11px] text-stone-500 dark:text-slate-400 pt-1">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-amber-600" /> {conf.startDate}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-amber-600" /> {conf.venue}
                          </span>
                        </div>
                      </div>
                      <div className="px-4 py-2.5 border-t border-stone-200/70 dark:border-slate-700 flex items-center justify-between">
                        <span className="text-[11px] text-stone-500">{conf.tracks.length} Tracks</span>
                        <button
                          type="button"
                          onClick={() => onNavigate(`/conference/${conf.slug}`)}
                          className="text-xs font-bold hover:underline"
                          style={{ color: 'var(--primary-color)' }}
                        >
                          Open Microsite &amp; Submit Paper &rarr;
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Funded Research Projects, Patents/IPR, Start-ups & R&D Cell Summary */}
              {researchPortfolio && (
                <div className="pt-4 border-t border-stone-200 dark:border-slate-800 space-y-6">
                  {/* R&D Cell Dean Contact & KPI Strip */}
                  <div className="rounded-xl p-5 bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-7 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        {researchPortfolio.config.heroBadge}
                      </p>
                      <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
                        {researchPortfolio.config.heroTitle}
                      </h2>
                      <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
                        {researchPortfolio.config.heroSubtitle}
                      </p>
                      <div className="flex flex-wrap gap-4 pt-1.5 text-xs text-stone-700 dark:text-slate-200">
                        <span>
                          <strong>{researchPortfolio.config.deanName}</strong> · {researchPortfolio.config.deanTitle}
                        </span>
                        {researchPortfolio.config.deanEmail && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-amber-600" /> {researchPortfolio.config.deanEmail}
                          </span>
                        )}
                        {researchPortfolio.config.deanPhone && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Phone className="w-3.5 h-3.5 text-amber-600" /> {researchPortfolio.config.deanPhone}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center">
                      <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700">
                        <p className="text-sm font-bold text-stone-900 dark:text-white tabular-nums">
                          {researchPortfolio.config.totalGrantsHighlight}
                        </p>
                        <p className="text-[11px] text-stone-500">Funded R&amp;D</p>
                      </div>
                      <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700">
                        <p className="text-sm font-bold text-stone-900 dark:text-white tabular-nums">
                          {publishedProjects.length} Projects
                        </p>
                        <p className="text-[11px] text-stone-500">Extramural Grants</p>
                      </div>
                      <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 col-span-2 sm:col-span-1">
                        <p className="text-sm font-bold text-stone-900 dark:text-white tabular-nums">
                          {publishedPatents.length} IPR / Start-ups
                        </p>
                        <p className="text-[11px] text-stone-500">Patents &amp; Spinouts</p>
                      </div>
                    </div>
                  </div>

                  {/* Funded Research Projects & Grants */}
                  {publishedProjects.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
                            <FlaskConical className="w-5 h-5 text-amber-600" />
                            Sponsored Research Projects &amp; Grants ({visibleProjects.length})
                          </h3>
                          <p className="text-xs text-stone-500 dark:text-slate-400">
                            Government &amp; industry funded grants (DST-SERB, AICTE-MODROBS, DRDO, RGSTC, MSME) managed via Admin Dashboard.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                            <input
                              type="text"
                              value={projectSearch}
                              onChange={(e) => setProjectSearch(e.target.value)}
                              placeholder="Search PI, project, dept..."
                              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                          </div>
                          <select
                            aria-label="Filter projects by funding agency"
                            value={projectAgencyFilter}
                            onChange={(e) => setProjectAgencyFilter(e.target.value)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {projectAgencies.map((ag) => (
                              <option key={ag} value={ag}>
                                {ag === 'All' ? 'All Agencies' : ag}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Filter projects by status"
                            value={projectStatusFilter}
                            onChange={(e) => setProjectStatusFilter(e.target.value)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="All">All Statuses</option>
                            <option value="Ongoing">Ongoing</option>
                            <option value="Completed">Completed</option>
                            <option value="Sanctioned">Sanctioned</option>
                          </select>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-slate-800">
                        <table className="cms-table cms-table-navy w-full text-xs">
                          <thead>
                            <tr>
                              <th>Project Title &amp; Sanction Ref</th>
                              <th>Funding Agency</th>
                              <th>Principal Investigator</th>
                              <th>Dept</th>
                              <th>Grant</th>
                              <th>Year / Duration</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleProjects.map((proj) => (
                              <tr key={proj.id}>
                                <td className="min-w-[230px]">
                                  <p className="font-semibold text-stone-900 dark:text-white">{proj.title}</p>
                                  {proj.projectCode && (
                                    <p className="text-[11px] font-mono text-stone-500 mt-0.5">{proj.projectCode}</p>
                                  )}
                                  {proj.summary && (
                                    <p className="text-[11px] text-stone-600 dark:text-slate-300 mt-1">{proj.summary}</p>
                                  )}
                                  <SocialShareBar
                                    compact
                                    isShareable={isEntityShareable(proj)}
                                    title={proj.title}
                                    summary={`${proj.fundingAgency} · ${proj.grantAmountLakhs} · PI: ${proj.principalInvestigator}`}
                                    settings={settings}
                                    location="research"
                                    className="!mt-2 !pt-2"
                                  />
                                </td>
                                <td>{proj.fundingAgency}</td>
                                <td>
                                  <span className="font-medium">{proj.principalInvestigator}</span>
                                  {proj.coInvestigator && (
                                    <span className="block text-[11px] text-stone-500">Co-PI: {proj.coInvestigator}</span>
                                  )}
                                </td>
                                <td className="font-mono font-semibold">{proj.departmentCode}</td>
                                <td className="font-bold tabular-nums whitespace-nowrap">{proj.grantAmountLakhs}</td>
                                <td className="tabular-nums">
                                  <span>{proj.sanctionYear}</span>
                                  {proj.duration && (
                                    <span className="block text-[11px] text-stone-500">{proj.duration}</span>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                                      proj.status === 'Ongoing'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : proj.status === 'Sanctioned'
                                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                    }`}
                                  >
                                    {proj.status}
                                  </span>
                                  {proj.documentUrl && (
                                    <a
                                      href={proj.documentUrl}
                                      onClick={(e) => {
                                        if (proj.documentUrl!.startsWith('/')) {
                                          e.preventDefault();
                                          onNavigate(proj.documentUrl!);
                                        }
                                      }}
                                      target={proj.documentUrl.startsWith('http') ? '_blank' : undefined}
                                      rel="noopener noreferrer"
                                      className="block mt-1 text-[11px] font-semibold text-amber-700 hover:underline"
                                    >
                                      Sanction Order &rarr;
                                    </a>
                                  )}
                                </td>
                              </tr>
                            ))}
                            {visibleProjects.length === 0 && (
                              <tr>
                                <td colSpan={7} className="text-center py-6 text-stone-500">
                                  No research projects match your current filter.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Patents, IPR, Start-ups & Industry Consultancy */}
                  {publishedPatents.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-bold text-stone-900 dark:text-white flex items-center gap-2">
                            <Award className="w-5 h-5 text-amber-600" />
                            Publications, Patents, MoUs, Start-ups &amp; Consultancy ({visiblePatents.length})
                          </h3>
                          <p className="text-xs text-stone-500 dark:text-slate-400">
                            Journal &amp; conference papers, granted/published patents, industry MoUs, AICTE IDEA Lab start-ups, and consultancy records.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={patentSearch}
                            onChange={(e) => setPatentSearch(e.target.value)}
                            placeholder="Search title, author, ID..."
                            className="px-3 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <select
                            aria-label="Filter IPR by category"
                            value={patentTypeFilter}
                            onChange={(e) => setPatentTypeFilter(e.target.value)}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {patentTypes.map((pt) => (
                              <option key={pt} value={pt}>
                                {pt === 'All' ? 'All Research Categories' : pt}
                              </option>
                            ))}
                          </select>
                          {patentYears.length > 1 && (
                            <select
                              aria-label="Filter Research by year"
                              value={patentYearFilter}
                              onChange={(e) => setPatentYearFilter(e.target.value)}
                              className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              {patentYears.map((yr) => (
                                <option key={yr} value={yr}>
                                  {yr === 'All' ? 'All Years' : yr}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {visiblePatents.map((item) => (
                          <article
                            key={item.id}
                            className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40 space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1">
                                <Briefcase className="w-3.5 h-3.5" />
                                {item.itemType}
                              </span>
                              <span className="font-mono text-[11px] font-semibold text-stone-500">
                                {item.referenceNumber} · {item.departmentCode}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-stone-900 dark:text-white">{item.title}</h4>
                            <p className="text-stone-700 dark:text-slate-200">
                              <strong>Inventors / Lead:</strong> {item.inventorsOrLead}
                            </p>
                            {item.summary && (
                              <p className="text-stone-600 dark:text-slate-300 leading-relaxed">{item.summary}</p>
                            )}
                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-slate-400 border-t border-stone-200/70 dark:border-slate-700">
                              <span>
                                {item.status} {item.filingOrGrantDate ? `· ${item.filingOrGrantDate}` : ''}
                              </span>
                              {item.externalUrl && (
                                <a
                                  href={item.externalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-bold text-amber-700 hover:underline inline-flex items-center gap-1"
                                >
                                  Verify Record <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                            <SocialShareBar
                              compact
                              isShareable={isEntityShareable(item)}
                              title={item.title}
                              summary={`${item.itemType} · ${item.inventorsOrLead} (${item.referenceNumber})`}
                              settings={settings}
                              location="research"
                            />
                          </article>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Attached Statutory PDF or External Link */}
          {page.attachedPdfUrl && (() => {
            const isExternal = /^https?:\/\//i.test(page.attachedPdfUrl);
            return (
              <div className="mt-8 p-4 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-stone-500 dark:text-slate-400">
                    {isExternal ? 'Attached External Document Link (Google Drive / Portal)' : 'Attached Statutory Document'}
                  </p>
                  <p className="text-sm font-semibold text-stone-900 dark:text-white">
                    {page.attachedPdfLabel || (isExternal ? 'Open Linked Document' : 'Download Official Document (PDF)')}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={page.attachedPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white"
                    style={{ backgroundColor: 'var(--primary-color)' }}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isExternal ? 'Open Document Link' : 'View PDF'}</span>
                  </a>
                  {!isExternal && (
                    <a
                      href={page.attachedPdfUrl}
                      download
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-600 text-stone-800 dark:text-slate-200"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Dynamic Department & UG / PG / Ph.D. Microsite Directory on Academic Programs & Courses Pages */}
          {(page.slug === 'academic-programs' ||
            page.slug === 'postgraduate-programs' ||
            page.slug === 'phd-research-programs' ||
            page.slug === 'courses-offered-intake-codes') && (() => {
            const visibleDepts = sortByOrder(
              departments.filter((d) => d.isPublished !== false && isRecordPublished(d)),
            );
            if (visibleDepts.length === 0) return null;
            return (
              <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Live Department Microsites · Managed From Admin Portal
                  </p>
                  <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
                    {page.slug === 'postgraduate-programs'
                      ? 'Explore Department-Wise Postgraduate (M.Tech, MBA & MCA) Portals'
                      : page.slug === 'phd-research-programs'
                      ? 'Explore Recognized Ph.D. & Doctoral Research Centres'
                      : 'UG, PG (M.Tech / MBA / MCA) & Ph.D. Department Microsites'}
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleDepts.map((dept) => {
                    const pubSubs = sortByOrder(
                      (dept.subPages || []).filter((sp) => sp.isPublished !== false && isRecordPublished(sp)),
                    );
                    const pgSub = pubSubs.find((sp) => sp.pageType === 'pg_programme' || /^(mtech-|mba-|mca-|pg-)/.test(sp.slug));
                    const phdSub = pubSubs.find((sp) => sp.pageType === 'phd_programme' || sp.slug.startsWith('phd-'));
                    return (
                      <div
                        key={dept.id}
                        className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--secondary-color)' }}>
                              {dept.code} · {dept.nbaStatus}
                            </span>
                            <span className="font-semibold text-stone-600 dark:text-slate-300 tabular-nums">
                              Intake: {dept.intakeCapacity}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-stone-900 dark:text-white">{dept.name}</h3>
                          <p className="text-xs text-stone-600 dark:text-slate-300 line-clamp-2">{dept.overview}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200/70 dark:border-slate-700">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/department/${dept.slug}`)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                            style={{ backgroundColor: 'var(--primary-color)' }}
                          >
                            {dept.shortName} Home
                          </button>
                          {pgSub && (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/department/${dept.slug}/${pgSub.slug}`)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 hover:bg-amber-100"
                            >
                              {pgSub.title.split('(')[0].trim()}
                            </button>
                          )}
                          {phdSub && (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/department/${dept.slug}/${phdSub.slug}`)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100"
                            >
                              Ph.D. / Research
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(`/department/${dept.slug}/faculty`)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800"
                          >
                            Faculty ({dept.faculty.length})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Leadership & Committee Profiles with Photographs & Contact Particulars */}
          {(() => {
            const matchedLeadership = sortByOrder(
              leadership.filter((officer) => isRecordPublished(officer)),
            ).filter((officer) => {
              if (page.slug === 'statutory-officers') return true;
              const label = formatCommitteeGroupLabel(officer.committeeGroup).toLowerCase();
              const slugWords = page.slug.toLowerCase();
              const titleWords = page.title.toLowerCase();
              if (slugWords.includes('governing') || titleWords.includes('governing')) {
                return label.includes('governing') || label.includes('statutory');
              }
              if (slugWords.includes('academic-council') || titleWords.includes('academic council')) {
                return label.includes('academic council') || label.includes('academic leadership');
              }
              if (slugWords.includes('board-of-studies') || slugWords.includes('bos') || titleWords.includes('board of studies')) {
                return label.includes('board of studies') || label.includes('bos');
              }
              if (slugWords.includes('finance') || titleWords.includes('finance committee')) {
                return label.includes('finance');
              }
              if (slugWords.includes('internal-complaint') || slugWords.includes('icc') || titleWords.includes('icc')) {
                return label.includes('internal complaint') || label.includes('icc');
              }
              if (slugWords.includes('anti-ragging') || titleWords.includes('anti-ragging')) {
                return label.includes('anti-ragging');
              }
              if (slugWords.includes('grievance') || titleWords.includes('grievance')) {
                return label.includes('grievance') || label.includes('sgrc');
              }
              return false;
            });
            if (matchedLeadership.length === 0) return null;
            return (
              <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800">
                <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white mb-4">
                  Profiles with Photographs &amp; Contact Particulars
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {matchedLeadership.map((officer) => (
                    <div
                      key={officer.id}
                      className="p-4 rounded-xl border border-stone-200 dark:border-slate-800 flex items-start gap-4"
                    >
                      <img
                        src={officer.photoUrl}
                        alt={officer.name}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 rounded-lg object-cover border border-stone-200 dark:border-slate-700 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-stone-700 dark:text-slate-300">
                          {formatCommitteeGroupLabel(officer.committeeGroup)}
                        </span>
                        <p className="text-xs font-semibold" style={{ color: 'var(--secondary-color)' }}>
                          {officer.roleTitle}
                        </p>
                        <h3 className="text-base font-bold text-stone-900 dark:text-white">
                          {officer.name}
                        </h3>
                        <p className="text-xs text-stone-500 dark:text-slate-400">
                          {officer.qualification}
                        </p>
                        <p className="text-xs text-stone-600 dark:text-slate-300">{officer.bio}</p>
                        <div className="pt-1 flex flex-wrap gap-3 text-xs text-stone-700 dark:text-slate-300 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" /> {officer.email}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {officer.phone}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Admissions Live Portal Feed: Student Quick Actions, Admission News/Notices & Brochures */}
          {page.categorySlug === 'admissions-fee' && (() => {
            const admissionEvents = events.filter(
              (ev) =>
                isRecordPublished(ev) &&
                /admission|cap|cet|merit|scholarship|intake|dte|tfws|prospectus/i.test(
                  `${ev.category} ${ev.title} ${ev.summary}`,
                ),
            );
            const admissionDocs = documents.filter((d) =>
              /admission|fee|prospectus|scholarship|tfws|cutoff/i.test(`${d.category} ${d.title}`),
            );
            return (
              <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-5">
                <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Student Admissions Hub · DTE Code {settings?.dteCode || '06220'}
                    </p>
                    <p className="text-xs text-stone-700 dark:text-slate-300">
                      Explore sanctioned courses, CAP cut-off history, fee waivers, and live notices managed by the Admin Portal.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('/page/courses-offered-intake-codes')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                    >
                      Courses &amp; DTE Codes
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/page/admission-history-trends')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      Cut-Off History
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/page/scholarships-financial-aid')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      Scholarships &amp; TFWS
                    </button>
                  </div>
                </div>

                {admissionEvents.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
                      Latest Admission News, CAP Rounds &amp; Merit Notices
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {admissionEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40"
                        >
                          <div className="text-xs text-stone-500 dark:text-slate-400 tabular-nums mb-1">
                            <span className="font-semibold" style={{ color: 'var(--secondary-color)' }}>
                              {ev.category}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{ev.eventDate}</span>
                          </div>
                          <h3 className="text-sm font-bold text-stone-900 dark:text-white mb-1">{ev.title}</h3>
                          <p className="text-xs text-stone-600 dark:text-slate-300">{ev.summary}</p>
                          <SocialShareBar
                            compact
                            isShareable={isEntityShareable(ev)}
                            title={ev.title}
                            summary={ev.summary}
                            settings={settings}
                            location="portal"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {admissionDocs.length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
                      Downloadable Admission Brochures, Fee Orders &amp; Forms
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {admissionDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                              {doc.category} · {doc.uploadedAt}
                            </p>
                            <p className="text-xs font-bold text-stone-900 dark:text-white truncate">{doc.title}</p>
                          </div>
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0"
                            style={{ backgroundColor: 'var(--primary-color)' }}
                          >
                            Open
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* IQAC / NAAC Live Quality Assurance Documents & Notifications Hub */}
          {page.categorySlug === 'iqac-naac' && (() => {
            const iqacDocs = documents.filter((d) =>
              /naac|iqac|aqar|nirf|nba|audit|annual report/i.test(`${d.category} ${d.title}`),
            );
            const iqacEvents = events.filter(
              (ev) =>
                isRecordPublished(ev) &&
                /iqac|naac|aqar|audit|survey|quality|sss|feedback/i.test(
                  `${ev.category} ${ev.title} ${ev.summary}`,
                ),
            );
            return (
              <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-5">
                <div className="p-4 rounded-xl border border-stone-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--secondary-color)' }}>
                      NAAC A+ (CGPA 3.46) · Internal Quality Assurance Cell
                    </p>
                    <p className="text-xs text-stone-600 dark:text-slate-300">
                      Direct access to IIQA, SSR, Criteria I–VII Supporting Files, AQAR Reports, Minutes/ATRs &amp; Audits (managed via Admin Portal).
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('/page/naac-criteria-documents')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: 'var(--primary-color)' }}
                    >
                      Criteria I–VII
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/page/aqar-reports')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      AQAR Reports
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/page/iqac-minutes-atr')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      Minutes &amp; ATR
                    </button>
                  </div>
                </div>

                {iqacDocs.length > 0 && (
                  <div className="space-y-2.5">
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
                      NAAC, SSR, AQAR &amp; Quality Audit Documents (Repository)
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {iqacDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary-color)' }}>
                              {doc.category} · {doc.uploadedAt}
                            </p>
                            <p className="text-xs font-bold text-stone-900 dark:text-white truncate">{doc.title}</p>
                          </div>
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0"
                            style={{ backgroundColor: 'var(--primary-color)' }}
                          >
                            View PDF
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {iqacEvents.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white">
                      Recent IQAC / NAAC Quality Notifications &amp; SSS Updates
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {iqacEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40"
                        >
                          <div className="text-xs text-stone-500 dark:text-slate-400 tabular-nums mb-1">
                            <span className="font-semibold" style={{ color: 'var(--secondary-color)' }}>
                              {ev.category}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span>{ev.eventDate}</span>
                          </div>
                          <h3 className="text-sm font-bold text-stone-900 dark:text-white mb-1">{ev.title}</h3>
                          <p className="text-xs text-stone-600 dark:text-slate-300">{ev.summary}</p>
                          <SocialShareBar
                            compact
                            isShareable={isEntityShareable(ev)}
                            title={ev.title}
                            summary={ev.summary}
                            settings={settings}
                            location="portal"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Examination Portal Quick Navigation + Question Papers & Results Repositories */}
          {page.categorySlug === 'examination' && (
            <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-5">
              <div className="p-4 rounded-xl border border-stone-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--secondary-color)' }}>
                    Controller of Examinations · Autonomous Examination Cell
                  </p>
                  <p className="text-xs text-stone-600 dark:text-slate-300">
                    Access previous-year question papers, end-semester results, grade cards, and examination schedules published by the Examination Coordinator.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/page/question-papers-download')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      page.slug === 'question-papers-download'
                        ? 'text-white'
                        : 'border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                    style={page.slug === 'question-papers-download' ? { backgroundColor: 'var(--primary-color)' } : undefined}
                  >
                    Question Papers Download
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/page/examination-results')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      page.slug === 'examination-results'
                        ? 'text-white'
                        : 'border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                    style={page.slug === 'examination-results' ? { backgroundColor: 'var(--primary-color)' } : undefined}
                  >
                    Examination Results
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/page/results-revaluation')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    Results &amp; Revaluation Rules
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/page/exam-schedules')}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    Exam Timetables
                  </button>
                </div>
              </div>

              {(page.slug === 'question-papers-download' || page.slug === 'examination-results') && (
                <SectionDocumentRepository
                  embedded
                  section={page.slug === 'question-papers-download' ? 'question_papers' : 'results'}
                  eyebrow={
                    page.slug === 'question-papers-download'
                      ? 'Examination Cell · Previous Year & Model Question Papers'
                      : 'Examination Cell · End-Semester Results, Toppers & Merit Lists'
                  }
                  heading={
                    page.slug === 'question-papers-download'
                      ? 'Question Papers Download Repository'
                      : 'Published Examination Results & Gazette Repository'
                  }
                  description={
                    page.slug === 'question-papers-download'
                      ? 'Filter by programme or search by subject code to preview PDFs or open Examination Coordinator Google Drive paper banks.'
                      : 'Filter by programme or search by semester/branch to preview official result gazettes or open published Google Drive result links.'
                  }
                  documents={documents}
                  documentCategories={settings?.documentCategories}
                />
              )}
            </div>
          )}

          {/* Live Circulars & Events Feed (for Section 5(h)) */}
          {page.slug === 'circulars-notices' && (
            <div className="mt-8 pt-6 border-t border-stone-200 dark:border-slate-800 space-y-3">
              <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white mb-2">
                Active Institutional Circulars, Notices &amp; Events
              </h2>
              {events.filter((ev) => isRecordPublished(ev)).map((ev) => (
                <div
                  key={ev.id}
                  className="p-4 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/40"
                >
                  <div className="text-xs text-stone-500 dark:text-slate-400 tabular-nums mb-1">
                    <span className="font-semibold" style={{ color: 'var(--secondary-color)' }}>
                      {ev.category}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{ev.eventDate}</span>
                  </div>
                  <h3 className="text-base font-bold text-stone-900 dark:text-white mb-1">
                    {ev.title}
                  </h3>
                  <p className="text-sm text-stone-600 dark:text-slate-300">{ev.summary}</p>
                  <SocialShareBar
                    compact
                    isShareable={isEntityShareable(ev)}
                    title={ev.title}
                    summary={ev.summary}
                    settings={settings}
                    location="portal"
                  />
                </div>
              ))}
            </div>
          )}

          <SocialShareBar
            title={page.title}
            summary={page.subtitle}
            settings={settings}
            location={page.categorySlug === 'research' ? 'research' : 'page'}
            isShareable={isEntityShareable(page)}
          />
        </article>
      </div>
    </div>
  );
}
