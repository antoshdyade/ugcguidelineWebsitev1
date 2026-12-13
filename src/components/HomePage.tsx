import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Mail,
  Pause,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { formatBytes, formatCommitteeGroupLabel, sortByOrder } from '../lib/cmsLogic';
import { isEntityShareable, isRecordPublished } from '../lib/collegeFeaturesLogic';
import { useThemeAccessibility } from '../context/ThemeAccessibilityContext';
import { CmsHtmlContent } from './CmsHtmlContent';
import { SocialShareBar } from './SocialMediaWidgets';
import type {
  CampusEvent,
  CmsCategory,
  CmsDocument,
  CmsPage,
  Department,
  HeroSlide,
  HomeComponentPlacement,
  HomeSectionsConfig,
  LeadershipProfile,
  SiteSettings,
  TickerItem,
} from '../types/cms';

interface HomePageProps {
  settings: SiteSettings;
  sliders: HeroSlide[];
  ticker: TickerItem[];
  categories: CmsCategory[];
  pages: CmsPage[];
  departments: Department[];
  events: CampusEvent[];
  documents: CmsDocument[];
  leadership: LeadershipProfile[];
  onNavigate: (path: string) => void;
}

export function HomePage({
  settings,
  sliders,
  ticker,
  categories,
  pages,
  departments,
  events,
  documents,
  leadership,
  onNavigate,
}: HomePageProps) {
  const { t } = useThemeAccessibility();
  const [slideIdx, setSlideIdx] = useState(0);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [activeTickerIdx, setActiveTickerIdx] = useState(0);

  const liveSliders = sliders.filter((s) => s.isActive !== false && isRecordPublished(s));
  const liveTicker = ticker.filter((tk) => tk.isActive !== false && isRecordPublished(tk));
  const livePages = pages.filter((p) => p.isPublished !== false && isRecordPublished(p));
  const liveDepartments = sortByOrder(
    departments.filter((d) => d.isPublished !== false && isRecordPublished(d)),
  );
  const liveEvents = events.filter((e) => isRecordPublished(e));
  const liveDocuments = documents.filter((d) => isRecordPublished(d));
  const liveLeadership = leadership.filter((l) => isRecordPublished(l));

  useEffect(() => {
    if (liveSliders.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % liveSliders.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [liveSliders.length]);

  useEffect(() => {
    if (liveTicker.length <= 1 || tickerPaused) return;
    const timer = setInterval(() => {
      setActiveTickerIdx((prev) => (prev + 1) % liveTicker.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [liveTicker.length, tickerPaused]);

  const activeSlide = liveSliders[slideIdx % Math.max(1, liveSliders.length)];
  const activeTicker = liveTicker[activeTickerIdx % Math.max(1, liveTicker.length)];

  const hs: HomeSectionsConfig = {
    showTicker: true,
    showSlider: true,
    showStatsAndRecognitions: true,
    showAboutAndDownloads: true,
    showApprovedAndVision: true,
    showLeadershipDesk: true,
    showExaminationSpotlight: true,
    showDepartments: true,
    showCategoriesDirectory: true,
    showEventsAndRecruiters: true,
    ...(settings.homeSections || {}),
  };

  const examPages = livePages
    .filter((p) => p.categorySlug === 'examination')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const visibleHomeCategories = [...categories]
    .filter((c) => c.showOnHome !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const highlightsStats = settings.highlightsStats || [
    { label: 'Placement Rate', value: '91.1%' },
    { label: 'Highest Package', value: '18.5 LPA' },
    { label: 'NAAC Grade', value: 'A+ (3.42)' },
    { label: 'NBA Accredited', value: '4 Depts' },
    { label: 'Global Alumni', value: '11,500+' },
  ];

  const approvedBodies = settings.approvedBodies || [
    { name: 'AICTE New Delhi', url: '/page/recognition-approvals' },
    { name: 'UGC 2(f) & 12(B)', url: '/page/recognition-approvals' },
    { name: 'NAAC A+ Accredited', url: '/page/accreditation-ranking' },
    { name: 'PAHSUS Solapur', url: '/page/affiliating-university' },
    { name: 'DTE Maharashtra', url: '/page/admission-process' },
  ];

  const missionItems = settings.missionItems || [
    'Deliver outcome-based engineering education with multidisciplinary minors and barrier-free access.',
    'Foster funded R&D, industrial consultancy, and entrepreneurship incubation.',
    'Maintain 100% institutional governance transparency aligned with UGC Public Self-Disclosure norms.',
  ];

  const recruiters = settings.recruiters || ['TCS', 'Infosys', 'Persistent Systems', 'Bosch India', 'Tata Technologies', 'Bharat Forge'];

  const customComponents = (settings.customHomeComponents || [])
    .filter((c) => c.isActive && isRecordPublished(c))
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const renderCustomHomeSlot = (placement: HomeComponentPlacement) => {
    const slotItems = customComponents.filter((c) => c.placement === placement);
    if (slotItems.length === 0) return null;
    return (
      <section aria-label={`Custom section ${placement}`} className="max-w-[1380px] mx-auto px-4 space-y-6">
        {slotItems.map((comp) => (
          <div
            key={comp.id}
            className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8"
          >
            <CmsHtmlContent
              html={comp.contentHtml}
              className="text-stone-700 dark:text-slate-200"
              onNavigate={onNavigate}
            />
          </div>
        ))}
      </section>
    );
  };

  return (
    <div className="space-y-12 pb-10">
      {/* News Ticker Bar with Prev / Play-Pause / Next Controls */}
      {hs.showTicker && liveTicker.length > 0 && (
        <div className="border-b border-stone-200 dark:border-slate-800 bg-amber-50/95 dark:bg-slate-900">
          <div className="max-w-[1380px] mx-auto px-4 flex items-center justify-between gap-2">
            <div className="flex items-center flex-1 min-w-0">
              <div
                className="relative z-10 py-2 px-3 text-xs font-bold uppercase tracking-wider text-white shrink-0"
                style={{ backgroundColor: 'var(--secondary-color)' }}
              >
                {t('latestUpdates')}
              </div>

              {tickerPaused && activeTicker ? (
                <button
                  type="button"
                  onClick={() => onNavigate(activeTicker.linkUrl)}
                  className="flex-1 min-w-0 text-left px-4 py-2 text-sm text-stone-800 dark:text-slate-100 hover:underline truncate"
                >
                  <span className="font-semibold mr-2" style={{ color: 'var(--secondary-color)' }}>
                    [{activeTicker.badgeText || 'Notice'}]
                  </span>
                  {activeTicker.text}
                </button>
              ) : (
                <div className="flex-1 min-w-0 overflow-hidden py-2 ml-3 relative">
                  <div className="ticker-track gap-10">
                    {[...liveTicker, ...liveTicker].map((item, idx) => (
                      <button
                        key={`${item.id}-${idx}`}
                        type="button"
                        onClick={() => onNavigate(item.linkUrl)}
                        className="inline-flex items-center gap-2 text-sm text-stone-800 dark:text-slate-200 hover:underline whitespace-nowrap"
                      >
                        <span className="font-semibold" style={{ color: 'var(--secondary-color)' }}>
                          {item.badgeText || 'Notice'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.text}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0 py-1">
              <button
                type="button"
                aria-label="Previous announcement"
                onClick={() => {
                  setTickerPaused(true);
                  setActiveTickerIdx((prev) => (prev - 1 + liveTicker.length) % liveTicker.length);
                }}
                className="p-1.5 rounded bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={tickerPaused ? 'Resume news ticker' : 'Pause news ticker'}
                onClick={() => setTickerPaused((p) => !p)}
                className="p-1.5 rounded bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100"
              >
                {tickerPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                aria-label="Next announcement"
                onClick={() => {
                  setTickerPaused(true);
                  setActiveTickerIdx((prev) => (prev + 1) % liveTicker.length);
                }}
                className="p-1.5 rounded bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-200 hover:bg-stone-100"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Image Slider */}
      {hs.showSlider && activeSlide && (
        <section aria-label="Featured Campus Highlights" className="max-w-[1380px] mx-auto px-4 pt-1">
          <div className="relative rounded-xl overflow-hidden border border-stone-200 dark:border-slate-800 bg-slate-900 min-h-[380px] lg:min-h-[460px] flex flex-col justify-end">
            <img
              src={activeSlide.imageUrl}
              alt={activeSlide.title}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />

            <div className="relative z-10 p-6 pb-4 sm:p-10 lg:p-12 md:pr-44 max-w-3xl text-white">
              <p className="text-xs font-medium uppercase tracking-widest text-amber-300 mb-2">
                {settings.shortCode} · Autonomous Engineering Campus
              </p>
              <h2 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-bold leading-tight mb-3 text-balance">
                {activeSlide.title}
              </h2>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed mb-6 max-w-2xl">
                {activeSlide.caption}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(activeSlide.ctaLink)}
                  className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg text-sm font-semibold text-white whitespace-nowrap transition-colors"
                  style={{ backgroundColor: 'var(--secondary-color)' }}
                >
                  <span>{activeSlide.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/quick-links')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-xs whitespace-nowrap transition-colors"
                >
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Document Repository</span>
                </button>
              </div>
            </div>

            {liveSliders.length > 1 && (
              <div className="relative z-10 px-6 pb-5 pt-1 flex items-center justify-end gap-2 md:p-0 md:absolute md:bottom-6 md:right-6">
                <button
                  type="button"
                  aria-label="Previous slide"
                  onClick={() => setSlideIdx((prev) => (prev - 1 + liveSliders.length) % liveSliders.length)}
                  className="p-2 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white border border-white/20"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs text-white/95 font-mono-tabular px-2 bg-slate-950/60 py-1 rounded">
                  {(slideIdx % liveSliders.length) + 1} / {liveSliders.length}
                </span>
                <button
                  type="button"
                  aria-label="Next slide"
                  onClick={() => setSlideIdx((prev) => (prev + 1) % liveSliders.length)}
                  className="p-2 rounded-lg bg-slate-950/75 hover:bg-slate-950 text-white border border-white/20"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {renderCustomHomeSlot('after-hero')}

      {/* Institutional Highlights & Key Metrics Bar */}
      {hs.showStatsAndRecognitions && (
        <section aria-label="Institutional Highlights" className="max-w-[1380px] mx-auto px-4 space-y-4">
          <div
            className="rounded-xl text-white grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-white/15 shadow-sm overflow-hidden"
            style={{ backgroundColor: 'var(--primary-color)' }}
          >
            {highlightsStats.map((stat, idx) => (
              <div key={idx} className="px-5 py-5 text-center">
                <p className="font-display text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums">
                  {stat.value}
                </p>
                <p className="text-xs uppercase tracking-wider text-white/85 mt-1 font-medium">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 dark:divide-slate-800 border border-stone-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            {settings.accreditationHighlights.map((item, idx) => (
              <div key={idx} className="px-4 py-3 text-center">
                <p className="text-[11px] uppercase tracking-wider text-stone-500 dark:text-slate-400">
                  Recognition {String(idx + 1).padStart(2, '0')}
                </p>
                <p className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-white mt-0.5">
                  {item}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* About Us + Statutory Downloads Split */}
      {hs.showAboutAndDownloads && (
        <section className="max-w-[1380px] mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <article className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-start">
            <img
              src={settings.aboutImageUrl || '/src/assets/images/hero_campus_aerial_1794512596442.jpg'}
              alt={`${settings.shortCode} campus`}
              referrerPolicy="no-referrer"
              className="w-full sm:w-52 h-48 sm:h-full max-h-64 rounded-xl object-cover border border-stone-200 dark:border-slate-700 shrink-0"
            />
            <div className="flex-1 flex flex-col justify-between h-full space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--secondary-color)' }}>
                  About Our Campus
                </p>
                <h2 className="font-display text-2xl font-bold text-stone-900 dark:text-white pb-2 border-b-2 inline-block mb-3" style={{ borderColor: 'var(--primary-color)' }}>
                  {hs.aboutHeading || 'ABOUT US'}
                </h2>
              <p className="text-sm text-stone-600 dark:text-slate-300 leading-relaxed">
                {settings.aboutSummary ||
                  'Established in 1998, our Autonomous Engineering Campus delivers NAAC A+ accredited technical education, industry-partnered laboratories, and 100% transparent UGC NEP 2020 public disclosures.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/page/about-overview')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                <span>Know More</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="/assets/aistudio/7822003_GUIDELINES-ON-PUBLIC-SELF-DISCLOSURE-BY-HIGHER-EDUCATION-INSTITUTIONS_1ee4b0ce.pdf"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-stone-300 dark:border-slate-700 text-stone-800 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
              >
                <ShieldCheck className="w-4 h-4 text-amber-600" />
                <span>UGC Disclosure Guidelines (PDF)</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </article>

        {/* Statutory Downloads Panel */}
        <aside className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary-color)' }}>
                  Open Public Access
                </p>
                <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
                  {hs.downloadsHeading || 'DOWNLOADS'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/quick-links')}
                className="px-3 py-1.5 rounded text-xs font-semibold text-white transition-colors"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                View All
              </button>
            </div>

            <ul className="space-y-2.5">
              {liveDocuments.slice(0, 5).map((doc) => {
                const isExternal = doc.sourceType === 'external' || /^https?:\/\//i.test(doc.fileUrl);
                return (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/60 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-stone-900 dark:text-white truncate">
                        {doc.title}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-slate-400 tabular-nums">
                        {doc.category} · {isExternal ? 'External Link' : formatBytes(doc.fileSizeBytes)}
                      </p>
                    </div>
                    {isExternal ? (
                      <a
                        href={doc.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${doc.title}`}
                        className="p-2 rounded-lg text-white shrink-0 transition-opacity hover:opacity-90"
                        style={{ backgroundColor: 'var(--primary-color)' }}
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : (
                      <a
                        href={doc.fileUrl}
                        download={doc.fileName}
                        aria-label={`Download ${doc.title}`}
                        className="p-2 rounded-lg text-white shrink-0 transition-opacity hover:opacity-90"
                        style={{ backgroundColor: 'var(--primary-color)' }}
                      >
                        <Download className="w-4 h-4" />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </section>
      )}

      {renderCustomHomeSlot('after-about')}

      {/* Approved & Affiliated By + Vision & Mission Split */}
      {hs.showApprovedAndVision && (
      <section className="max-w-[1380px] mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--secondary-color)' }}>
              Statutory Recognitions
            </p>
            <h2 className="font-display text-2xl font-bold text-stone-900 dark:text-white mb-4">
              APPROVED &amp; AFFILIATED BY
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {approvedBodies.map((body, idx) => (
                <button
                  key={`${body.name}-${idx}`}
                  type="button"
                  onClick={() => onNavigate(body.url)}
                  className="p-3.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/70 hover:border-amber-600 text-left transition-colors group"
                >
                  <Award className="w-5 h-5 mb-1.5 text-amber-600" />
                  <p className="text-sm font-bold text-stone-900 dark:text-white group-hover:underline">
                    {body.name}
                  </p>
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-stone-500 dark:text-slate-400 border-t border-stone-200 dark:border-slate-800 pt-3">
            All statutory approvals (UGC 2(f)/12(B), AICTE EoA, NAAC SSR, FRA Fee &amp; University Affiliation) are accessible without login.
          </p>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--secondary-color)' }}>
              Institutional Charter · NEP 2020
            </p>
            <h2 className="font-display text-2xl font-bold text-stone-900 dark:text-white">
              VISION &amp; MISSION
            </h2>
          </div>

          <div className="rounded-lg p-4 border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/40 dark:bg-slate-800/70">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 mb-1">
              Our Vision
            </h3>
            <p className="text-sm sm:text-base font-medium text-stone-900 dark:text-slate-100 leading-relaxed">
              {settings.visionText}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 mb-2.5">
              Our Mission
            </h3>
            <ul className="space-y-2.5">
              {missionItems.map((item, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-stone-700 dark:text-slate-300">
                  <span
                    className="w-6 h-6 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: 'var(--primary-color)' }}
                  >
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      )}

      {/* Our Desk — Leadership Showcase */}
      {hs.showLeadershipDesk && liveLeadership.length > 0 && (
        <section className="max-w-[1380px] mx-auto px-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 pb-3 border-b border-stone-200 dark:border-slate-800">
            <div>
              <p className="text-xs uppercase tracking-widest text-stone-500 dark:text-slate-400">
                Governance, Committees &amp; Statutory Officers
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mt-1">
                {hs.leadershipHeading || 'OUR DESK & LEADERSHIP'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/page/statutory-officers')}
              className="text-sm font-semibold hover:underline inline-flex items-center gap-1"
              style={{ color: 'var(--primary-color)' }}
            >
              <span>All Statutory Officers &amp; Committees</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {sortByOrder(liveLeadership).slice(0, 4).map((leader) => (
              <article
                key={leader.id}
                className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="p-5 pb-4 flex items-center gap-4 border-b border-stone-100 dark:border-slate-800">
                    <img
                      src={leader.photoUrl}
                      alt={leader.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover border-2 border-amber-500/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 mb-1 truncate max-w-full">
                        {formatCommitteeGroupLabel(leader.committeeGroup)}
                      </span>
                      <p className="text-xs font-bold uppercase tracking-wider truncate" style={{ color: 'var(--secondary-color)' }}>
                        {leader.roleTitle}
                      </p>
                      <h3 className="font-display text-base font-bold text-stone-900 dark:text-white truncate">
                        {leader.name}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-slate-400 truncate">
                        {leader.qualification}
                      </p>
                    </div>
                  </div>
                  <p className="p-4 text-xs text-stone-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                    {leader.bio}
                  </p>
                </div>
                <div className="px-4 py-2.5 bg-stone-50 dark:bg-slate-800/60 border-t border-stone-100 dark:border-slate-800 flex items-center gap-2 text-xs text-stone-600 dark:text-slate-300 truncate">
                  <Mail className="w-3.5 h-3.5 shrink-0 text-stone-400" />
                  <span className="truncate">{leader.email}</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Autonomous Examination Portal Spotlight */}
      {hs.showExaminationSpotlight && examPages.length > 0 && (
        <section aria-label="Autonomous Examination Cell Portal" className="max-w-[1380px] mx-auto px-4">
          <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-stone-200 dark:border-slate-800">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--secondary-color)' }}>
                  Controller of Examinations (CoE) · NEP 2020 Credit &amp; Grading
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mt-1">
                  {hs.examinationHeading || 'AUTONOMOUS EXAMINATION PORTAL'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/category/examination')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white shrink-0"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                <span>Open Examination Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {examPages.map((pg, idx) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => onNavigate(`/page/${pg.slug}`)}
                  className="text-left p-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-800/60 hover:border-amber-600 transition-colors group flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-stone-500 dark:text-slate-400 mb-1.5">
                      <span className="font-semibold" style={{ color: 'var(--secondary-color)' }}>
                        EXAM {String(idx + 1).padStart(2, '0')}
                      </span>
                      <FileText className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100" />
                    </div>
                    <h3 className="text-sm font-bold text-stone-900 dark:text-white group-hover:underline mb-1">
                      {pg.title}
                    </h3>
                    <p className="text-xs text-stone-600 dark:text-slate-300 line-clamp-2">
                      {pg.subtitle}
                    </p>
                  </div>
                  <span className="text-xs font-semibold mt-3 inline-flex items-center gap-1" style={{ color: 'var(--primary-color)' }}>
                    View Details <ArrowRight className="w-3 h-3" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Academic Departments Microsites Showcase */}
      {hs.showDepartments && (
      <section className="max-w-[1380px] mx-auto px-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 pb-3 border-b border-stone-200 dark:border-slate-800">
          <div>
            <p className="text-xs uppercase tracking-widest text-stone-500 dark:text-slate-400">
              Engineering &amp; Research · Dedicated Departmental Microsites
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mt-1">
              {hs.departmentsHeading || t('exploreDepts')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/page/academic-programs')}
            className="text-sm font-semibold hover:underline inline-flex items-center gap-1"
            style={{ color: 'var(--primary-color)' }}
          >
            <span>All Academic Programs &amp; Intake</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {liveDepartments.map((dept) => (
            <article
              key={dept.id}
              className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="h-40 bg-stone-200 dark:bg-slate-800 relative overflow-hidden">
                  <img
                    src={dept.heroImageUrl}
                    alt={`${dept.name} laboratory`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="text-xs text-stone-500 dark:text-slate-400 tabular-nums mb-1.5">
                    <span>{dept.code}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Est. {dept.establishedYear}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Intake {dept.intakeCapacity}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-stone-900 dark:text-white mb-2">
                    {dept.name}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                    {dept.overview}
                  </p>
                </div>
              </div>
              <div className="px-5 py-3.5 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs text-stone-500 dark:text-slate-400 truncate max-w-[150px]">
                  {dept.hodName}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(`/department/${dept.slug}`)}
                  className="text-xs font-semibold inline-flex items-center gap-1 hover:underline shrink-0"
                  style={{ color: 'var(--secondary-color)' }}
                >
                  <span>Open Microsite</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
      )}

      {renderCustomHomeSlot('after-depts')}

      {/* Dynamic UGC & Autonomous Portal Directory */}
      {hs.showCategoriesDirectory && (
      <section className="max-w-[1380px] mx-auto px-4">
        <div className="mb-6 pb-3 border-b border-stone-200 dark:border-slate-800">
          <p className="text-xs uppercase tracking-widest text-stone-500 dark:text-slate-400">
            Campus Directory &amp; Autonomous Structure
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 dark:text-white mt-1">
            {hs.categoriesHeading || 'Institutional Sections & Autonomous Portals'}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleHomeCategories.map((cat) => {
            const catPages = livePages
              .filter((p) => p.categorySlug === cat.slug)
              .sort((a, b) => a.sortOrder - b.sortOrder);
            return (
              <div
                key={cat.id}
                className="p-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400 mb-1.5">
                    <span className="font-semibold uppercase tracking-wider" style={{ color: 'var(--secondary-color)' }}>
                      {cat.shortLabel || cat.name}
                    </span>
                    <span className="text-[11px] font-mono-tabular text-stone-400">
                      {catPages.length} {catPages.length === 1 ? 'Micro-Page' : 'Micro-Pages'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/category/${cat.slug}`)}
                    className="text-left text-base font-bold text-stone-900 dark:text-white mb-1.5 hover:underline block"
                  >
                    {cat.name}
                  </button>
                  <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed line-clamp-2 mb-3">
                    {cat.description}
                  </p>
                  {catPages.length > 0 && (
                    <ul className="space-y-1 border-t border-stone-100 dark:border-slate-800 pt-2.5">
                      {catPages.slice(0, 3).map((pg) => (
                        <li key={pg.id}>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/page/${pg.slug}`)}
                            className="text-xs text-stone-700 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 hover:underline text-left truncate block w-full"
                          >
                            &bull; {pg.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(`/category/${cat.slug}`)}
                  className="text-xs font-semibold inline-flex items-center gap-1 hover:underline self-start pt-1"
                  style={{ color: 'var(--primary-color)' }}
                >
                  <span>Explore {cat.shortLabel || cat.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {/* Campus Activities, Achievements & Top Recruiters Strip */}
      {hs.showEventsAndRecruiters && (
      <section className="max-w-[1380px] mx-auto px-4 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-stone-200 dark:border-slate-800">
            <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
              Recent Events, Circulars &amp; Achievements
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/page/circulars-notices')}
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--primary-color)' }}
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-stone-100 dark:divide-slate-800">
            {liveEvents.slice(0, 5).map((ev) => (
              <div key={ev.id} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-4">
                {ev.imageUrl && (
                  <img
                    src={ev.imageUrl}
                    alt={ev.title}
                    className="w-20 h-16 rounded-lg object-cover border border-stone-200 dark:border-slate-700 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-stone-500 dark:text-slate-400 tabular-nums mb-1">
                    <span className="font-semibold" style={{ color: 'var(--secondary-color)' }}>
                      {ev.category}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{ev.eventDate}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-white mb-1">
                    {ev.title}
                  </h3>
                  <p className="text-xs text-stone-600 dark:text-slate-300 leading-relaxed">
                    {ev.summary}
                  </p>
                  <SocialShareBar
                    compact
                    isShareable={isEntityShareable(ev)}
                    title={ev.title}
                    summary={ev.summary}
                    settings={settings}
                    location="portal"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Recruiters & Placement Snapshot (ftccoe-style) */}
        <aside className="lg:col-span-4 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-5">
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-stone-200 dark:border-slate-800">
              <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
                Top Recruiters
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/page/placement-cell')}
                className="text-xs font-semibold hover:underline"
                style={{ color: 'var(--primary-color)' }}
              >
                T&amp;P Cell
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {recruiters.map((company, idx) => (
                <div
                  key={`${company}-${idx}`}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/70 text-xs font-semibold text-stone-800 dark:text-slate-200"
                >
                  <Building2 className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">{company}</span>
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/gallery')}
            className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold text-white text-center transition-colors"
            style={{ backgroundColor: 'var(--primary-color)' }}
          >
            Explore Campus Picture &amp; Video Gallery &rarr;
          </button>
        </aside>
      </section>
      )}

      {renderCustomHomeSlot('before-footer')}
    </div>
  );
}
