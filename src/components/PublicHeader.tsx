import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Contrast,
  Eye,
  Globe,
  GraduationCap,
  Menu,
  Moon,
  Palette,
  Pause,
  Play,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sun,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { sortByOrder, THEME_PALETTES } from '../lib/cmsLogic';
import { isRecordPublished, normalizeHeaderConfig, partitionHeaderMenus } from '../lib/collegeFeaturesLogic';
import { normalizeLanguages } from '../lib/translatorLogic';
import { useThemeAccessibility, type SupportedLang } from '../context/ThemeAccessibilityContext';
import { SocialIconLinks } from './SocialMediaWidgets';
import type { CmsCategory, CmsPage, Department, SearchResultItem, SiteSettings } from '../types/cms';

interface PublicHeaderProps {
  settings: SiteSettings;
  categories: CmsCategory[];
  pages: CmsPage[];
  departments: Department[];
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function PublicHeader({
  settings,
  categories,
  pages,
  departments,
  currentPath,
  onNavigate,
}: PublicHeaderProps) {
  const {
    paletteId,
    primaryColor,
    secondaryColor,
    darkMode,
    highContrast,
    dyslexiaFont,
    highlightLinks,
    isSpeaking,
    speechStatus,
    speechStatusMessage,
    speechProgress,
    speechRate,
    ttsConfig,
    isTranslating,
    language,
    t,
    setPalette,
    setCustomColors,
    adjustFontScale,
    toggleDarkMode,
    toggleHighContrast,
    toggleDyslexiaFont,
    toggleHighlightLinks,
    setSpeechRate,
    toggleSpeech,
    pauseSpeech,
    resumeSpeech,
    stopSpeech,
    nextSpeechChunk,
    prevSpeechChunk,
    setLanguage,
  } = useThemeAccessibility();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const resp = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (resp.ok) {
          const data = await resp.json();
          setSearchResults(data.results || []);
          setSearchOpen(true);
        }
      } catch {
        // Ignore transient search fetch error
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const publishedDepartments = sortByOrder(
    departments.filter((d) => d.isPublished !== false && isRecordPublished(d)),
  );
  const getCategoryPages = (slug: string) =>
    pages
      .filter((p) => p.categorySlug === slug && p.isPublished !== false && isRecordPublished(p))
      .sort((a, b) => a.sortOrder - b.sortOrder);

  const visibleMenuCategories = [...categories]
    .filter((c) => c.showInMenu !== false && c.menuLocation !== 'hidden')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const {
    mainCategories: primaryMenuCategories,
    moreCategories: overflowMenuCategories,
    mainPortalLinks,
    morePortalLinks,
  } = partitionHeaderMenus(categories, settings.portalMenuItems);

  const hasMoreDropdown = overflowMenuCategories.length > 0 || morePortalLinks.length > 0;

  const dteDisplay = (settings.dteCode || 'EN-6220').replace(/^EN-/i, '');
  const headerCfg = normalizeHeaderConfig(settings.headerConfig);

  return (
    <header className="relative z-40 border-b border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-950">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-amber-600 focus:text-white focus:rounded"
      >
        {t('skipToContent')}
      </a>

      {/* Accessibility, Theme Switcher & Language Utility Ribbon */}
      {headerCfg.showTopUtilityBar && (
        <div
          className="text-white text-xs py-1.5 px-4 border-b border-white/15"
          style={{ backgroundColor: 'var(--primary-color)' }}
        >
          <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 overflow-x-auto">
              {headerCfg.showRegulatoryCodes && (
                <span className="font-medium text-white/90 whitespace-nowrap">
                  DTE: {settings.dteCode} · AICTE: {settings.aicteCode}
                </span>
              )}
              {headerCfg.showRegulatoryCodes && headerCfg.utilityTagline && (
                <span className="hidden md:inline text-white/40">|</span>
              )}
              {headerCfg.utilityTagline && (
                <span className="hidden md:inline text-white/85 whitespace-nowrap">
                  {settings.shortCode || 'SVERI'} · {headerCfg.utilityTagline}
                </span>
              )}
            </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Font Sizing */}
            <div className="flex items-center border border-white/25 rounded overflow-hidden" role="group" aria-label="Font size controls">
              <button
                type="button"
                onClick={() => adjustFontScale(-0.08)}
                aria-label="Decrease font size"
                className="px-2 py-1 hover:bg-white/15 font-medium"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => adjustFontScale('reset')}
                aria-label="Reset font size"
                className="px-2 py-1 hover:bg-white/15 border-x border-white/20 font-medium"
              >
                A
              </button>
              <button
                type="button"
                onClick={() => adjustFontScale(0.08)}
                aria-label="Increase font size"
                className="px-2 py-1 hover:bg-white/15 font-medium"
              >
                A+
              </button>
            </div>

            {/* High Contrast */}
            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={highContrast}
              title="High Contrast Mode"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-xs whitespace-nowrap ${
                highContrast ? 'bg-amber-400 text-black border-amber-300 font-semibold' : 'border-white/25 hover:bg-white/15'
              }`}
            >
              <Contrast className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Contrast</span>
            </button>

            {/* Dark / Light Mode */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-pressed={darkMode}
              aria-label="Toggle dark mode"
              title="Dark / Light Mode"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-white/25 hover:bg-white/15"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Dyslexia Font */}
            <button
              type="button"
              onClick={toggleDyslexiaFont}
              aria-pressed={dyslexiaFont}
              title="Dyslexia-Friendly Font"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap ${
                dyslexiaFont ? 'bg-white text-slate-900 border-white font-semibold' : 'border-white/25 hover:bg-white/15'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Dyslexia Font</span>
            </button>

            {/* Link Highlighter */}
            <button
              type="button"
              onClick={toggleHighlightLinks}
              aria-pressed={highlightLinks}
              title="Highlight Links & Headings"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border whitespace-nowrap ${
                highlightLinks ? 'bg-white text-slate-900 border-white font-semibold' : 'border-white/25 hover:bg-white/15'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Highlight</span>
            </button>

            {/* Text-to-Speech Screen Reader */}
            {ttsConfig.enabled !== false && (
              <button
                type="button"
                data-no-listen="1"
                onClick={() => toggleSpeech()}
                aria-pressed={isSpeaking}
                title={`Read main content aloud (${language.toUpperCase()})`}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border whitespace-nowrap ${
                  isSpeaking ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold' : 'border-white/25 hover:bg-white/15'
                }`}
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>
                  {isSpeaking
                    ? t('stopListening')
                    : language === 'en'
                      ? ttsConfig.buttonLabel || t('listenPage')
                      : t('listenPage')}
                </span>
              </button>
            )}

            {/* Theme Palette & Hex Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((v) => !v)}
                aria-expanded={themeMenuOpen}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-white/25 hover:bg-white/15 whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Theme</span>
              </button>
              {themeMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg bg-white dark:bg-slate-900 text-stone-900 dark:text-slate-100 shadow-xl border border-stone-200 dark:border-slate-700 p-3 z-50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-stone-700 dark:text-slate-200">
                      Institutional Palette
                    </span>
                    <button
                      type="button"
                      onClick={() => setThemeMenuOpen(false)}
                      aria-label="Close theme menu"
                      className="p-0.5 text-stone-500 hover:text-stone-900 dark:hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5 mb-3">
                    {THEME_PALETTES.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => setPalette(pal.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs border transition-colors ${
                          paletteId === pal.id
                            ? 'border-stone-900 dark:border-white bg-stone-100 dark:bg-slate-800 font-semibold'
                            : 'border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{pal.name}</span>
                        <span className="flex items-center gap-1">
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pal.primary }} />
                          <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pal.secondary }} />
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-stone-200 dark:border-slate-700 pt-2.5 flex items-center justify-between gap-2">
                    <label className="text-xs flex items-center gap-1.5">
                      <span>Primary</span>
                      <input
                        type="color"
                        aria-label="Custom primary color"
                        value={primaryColor}
                        onChange={(e) => setCustomColors(e.target.value, secondaryColor)}
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </label>
                    <label className="text-xs flex items-center gap-1.5">
                      <span>Accent</span>
                      <input
                        type="color"
                        aria-label="Custom secondary color"
                        value={secondaryColor}
                        onChange={(e) => setCustomColors(primaryColor, e.target.value)}
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Multi-Language Translator */}
            <label
              data-no-translate="1"
              aria-busy={isTranslating}
              title={isTranslating ? 'Translating page...' : 'Language Translator'}
              className="inline-flex items-center gap-1 border border-white/25 rounded px-2 py-0.5 bg-white/10"
            >
              <Globe className={`w-3.5 h-3.5 ${isTranslating ? 'animate-spin' : ''}`} aria-hidden="true" />
              <select
                aria-label="Language selector"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLang)}
                className="bg-transparent text-white text-xs focus:outline-none cursor-pointer"
              >
                {normalizeLanguages(settings.languages)
                  .filter((item) => item.isActive)
                  .map((item) => (
                    <option key={item.code} value={item.code} className="text-slate-900">
                      {item.label}
                    </option>
                  ))}
              </select>
            </label>

            {/* Social Media Links */}
            <SocialIconLinks settings={settings} variant="header" />

            {/* Admin Portal Button */}
            {headerCfg.showAdminButton && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white text-slate-900 font-semibold hover:bg-amber-100 whitespace-nowrap shrink-0 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>CMS Admin</span>
              </button>
            )}
          </div>
        </div>
        </div>
      )}

      {/* Institutional Crest / Uploaded Logo, Trust Banner, Institute Code Pill & Global Search */}
      <div
        className={`max-w-[1380px] mx-auto px-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
          settings.headerStyle === 'compact' ? 'py-2' : 'py-3.5'
        }`}
      >
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="flex items-center gap-3.5 text-left group min-w-0"
        >
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={`${settings.shortCode} crest`}
              className="w-14 h-14 rounded-lg object-contain bg-white border border-stone-200 dark:border-slate-700 p-1 shrink-0 shadow-sm"
            />
          ) : (
            <div
              className="w-14 h-14 rounded-lg flex items-center justify-center text-white shrink-0 font-display font-bold text-xl tracking-tight shadow-sm"
              style={{ backgroundColor: 'var(--primary-color)' }}
              aria-hidden="true"
            >
              {settings.shortCode.slice(0, 2) || 'SV'}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-slate-400 truncate">
              {settings.trustName || "Shri Vithal Education & Research Trust's"}
            </p>
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-stone-900 dark:text-white leading-tight group-hover:underline">
              {settings.institutionName}
            </h1>
            <p className="text-xs text-stone-500 dark:text-slate-400 line-clamp-1">
              {settings.affiliation}
            </p>
          </div>
        </button>

        {/* Right Side: Institute Code Emblem (ftccoe-style) + Global Live Search + Mobile Menu */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto shrink-0">
          {/* Institute Code Box */}
          {headerCfg.showInstituteCodeBadge && (
            <div
              className="hidden xl:flex items-center gap-2.5 px-3.5 py-2 rounded-full border-2 text-white shrink-0 shadow-xs"
              style={{
                backgroundColor: 'var(--primary-color)',
                borderColor: 'var(--secondary-color)',
              }}
            >
              <GraduationCap className="w-5 h-5 text-amber-300 shrink-0" />
              <div className="leading-tight">
                <p className="text-[10px] uppercase tracking-widest text-white/80 font-semibold">
                  Institute Code
                </p>
                <p className="text-sm font-bold font-mono-tabular tracking-wide">
                  {dteDisplay}
                </p>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2.5 flex-1 lg:w-80 xl:w-72">
            {headerCfg.showSearchBar && (
              <div ref={searchBoxRef} className="relative flex-1">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => searchQuery.trim().length >= 2 && setSearchOpen(true)}
                    placeholder={t('searchPlaceholder')}
                    aria-label="Global search across pages, faculty, notices, and documents"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-stone-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>

              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-lg shadow-xl max-h-96 overflow-y-auto z-50">
                  <div className="px-3 py-2 border-b border-stone-100 dark:border-slate-800 flex items-center justify-between text-xs text-stone-500 dark:text-slate-400">
                    <span>Search results for &ldquo;{searchQuery}&rdquo;</span>
                    <span className="tabular-nums">{searchResults.length} found</span>
                  </div>
                  {searchResults.length === 0 ? (
                    <p className="p-4 text-sm text-stone-500 dark:text-slate-400">
                      No matching UGC pages, faculty, notices, or documents found.
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 dark:divide-slate-800">
                      {searchResults.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onNavigate(item.url);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-stone-50 dark:hover:bg-slate-800 transition-colors"
                          >
                            <div className="text-sm font-semibold text-stone-900 dark:text-white">
                              {item.title}
                            </div>
                            <div className="text-xs text-stone-500 dark:text-slate-400 mt-0.5">
                              {item.subtitle} · {item.meta}
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 rounded-lg border border-stone-300 dark:border-slate-700 text-stone-700 dark:text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Institutional Navigation Bar (Solid Primary Bar inspired by ftccoe.ac.in) */}
      <nav
        aria-label="Primary Institutional Navigation"
        className="text-white border-t border-white/10"
        style={{ backgroundColor: 'var(--primary-color)' }}
      >
        <div className="max-w-[1380px] mx-auto px-4">
          {/* Desktop Single-Row Nav */}
          <ul className="hidden lg:flex flex-wrap items-center gap-0 py-1">
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  onNavigate('/');
                }}
                className={`px-2 py-2 text-xs xl:text-[13px] font-semibold uppercase tracking-wide whitespace-nowrap shrink-0 rounded transition-colors ${
                  currentPath === '/'
                    ? 'bg-white/20 text-amber-300'
                    : 'text-white/95 hover:bg-white/10'
                }`}
              >
                {t('home')}
              </button>
            </li>

            {primaryMenuCategories.map((cat) => {
              const isOpen = openDropdown === cat.slug;
              const catPages = getCategoryPages(cat.slug);
              const isActiveCat = currentPath === `/category/${cat.slug}`;
              return (
                <li
                  key={cat.id}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(cat.slug)}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenDropdown(isOpen ? null : cat.slug)}
                    className={`inline-flex items-center gap-0.5 px-1.5 xl:px-2 py-2 text-xs xl:text-[13px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                      isActiveCat ? 'bg-white/20 text-amber-300' : 'text-white/95 hover:bg-white/10'
                    }`}
                  >
                    <span>{cat.shortLabel || cat.name}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full pt-1 w-80 z-50">
                      <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-lg shadow-xl p-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenDropdown(null);
                            onNavigate(`/category/${cat.slug}`);
                          }}
                          className="w-full text-left px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 hover:bg-stone-50 dark:hover:bg-slate-800 rounded border-b border-stone-100 dark:border-slate-800 mb-1 flex items-center justify-between"
                        >
                          <span>{cat.name}</span>
                          <span>Portal &rarr;</span>
                        </button>
                        {cat.slug === 'alumni' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdown(null);
                              onNavigate('/alumni');
                            }}
                            className="w-full text-left px-2.5 py-2 text-xs font-bold rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 mb-1"
                          >
                            Interactive Alumni Network, Jobs &amp; Registration &rarr;
                          </button>
                        )}
                        {cat.slug === 'research' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdown(null);
                              onNavigate('/conferences');
                            }}
                            className="w-full text-left px-2.5 py-2 text-xs font-bold rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 mb-1"
                          >
                            Conferences, Workshops, FDPs &amp; Events Portal &rarr;
                          </button>
                        )}
                        {(cat.slug === 'information-corner' || cat.slug === 'administration') && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenDropdown(null);
                              onNavigate('/tenders');
                            }}
                            className="w-full text-left px-2.5 py-2 text-xs font-bold rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 mb-1"
                          >
                            Tenders, Quotations &amp; Purchase Notices &rarr;
                          </button>
                        )}
                        {cat.slug === 'student-life' && (
                          <div className="space-y-1 mb-1">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenDropdown(null);
                                onNavigate('/sports');
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs font-bold rounded bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/40"
                            >
                              Sports, Athletics &amp; Recreation &rarr;
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenDropdown(null);
                                onNavigate('/placements');
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs font-bold rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                            >
                              Training &amp; Placement (T&amp;P) Hub &rarr;
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenDropdown(null);
                                onNavigate('/grievance');
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs font-bold rounded bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                            >
                              Online Grievance &amp; Anti-Ragging Helpdesk &rarr;
                            </button>
                          </div>
                        )}
                        <ul className="space-y-0.5 max-h-80 overflow-y-auto">
                          {catPages.map((pg) => (
                            <li key={pg.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenDropdown(null);
                                  onNavigate(`/page/${pg.slug}`);
                                }}
                                className="w-full text-left px-2.5 py-1.5 text-sm rounded text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                {pg.title}
                              </button>
                            </li>
                          ))}
                          {catPages.length === 0 && (
                            <li className="px-2.5 py-1.5 text-xs text-stone-500">
                              View {cat.name} overview
                            </li>
                          )}
                          {cat.slug === 'academics' && publishedDepartments.length > 0 && (
                            <>
                              <li className="pt-2 pb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 border-t border-stone-100 dark:border-slate-800 mt-1">
                                Department Microsites ({publishedDepartments.length})
                              </li>
                              {publishedDepartments.map((dept) => (
                                <li key={dept.id}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenDropdown(null);
                                      onNavigate(`/department/${dept.slug}`);
                                    }}
                                    className="w-full text-left px-2.5 py-1.5 text-sm rounded font-medium text-stone-800 dark:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
                                  >
                                    {dept.name} ({dept.code})
                                  </button>
                                </li>
                              ))}
                            </>
                          )}
                        </ul>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}

            {mainPortalLinks.map((portalItem) => {
              const isActivePortal =
                portalItem.url === '/'
                  ? currentPath === '/'
                  : currentPath === portalItem.url ||
                    (portalItem.url === '/conferences' && currentPath.startsWith('/conference/')) ||
                    (portalItem.url !== '/' && currentPath.startsWith(`${portalItem.url}/`));
              return (
                <li key={`portal-${portalItem.id}-${portalItem.url}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenDropdown(null);
                      onNavigate(portalItem.url);
                    }}
                    className={`px-1.5 xl:px-2 py-2 text-xs xl:text-[13px] font-medium whitespace-nowrap shrink-0 rounded transition-colors ${
                      isActivePortal ? 'bg-white/20 text-amber-300' : 'text-white/95 hover:bg-white/10'
                    }`}
                  >
                    {portalItem.label}
                  </button>
                </li>
              );
            })}

            {hasMoreDropdown && (
              <li
                className="relative"
                onMouseEnter={() => setOpenDropdown('__more__')}
                onMouseLeave={() => setOpenDropdown(null)}
              >
                <button
                  type="button"
                  aria-expanded={openDropdown === '__more__'}
                  onClick={() => setOpenDropdown(openDropdown === '__more__' ? null : '__more__')}
                  className="inline-flex items-center gap-0.5 px-1.5 xl:px-2 py-2 text-xs xl:text-[13px] font-medium text-white/95 hover:bg-white/10 rounded whitespace-nowrap shrink-0 transition-colors"
                >
                  <span>More Portals</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                </button>
                {openDropdown === '__more__' && (
                  <div className="absolute right-0 top-full pt-1 w-80 z-50">
                    <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 rounded-lg shadow-xl p-2 max-h-96 overflow-y-auto space-y-2">
                      {morePortalLinks.length > 0 && (
                        <div className="pb-1.5 border-b border-stone-100 dark:border-slate-800 space-y-0.5">
                          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            Institutional Portals &amp; Links
                          </p>
                          {morePortalLinks.map((portalItem) => (
                            <button
                              key={`more-portal-${portalItem.id}-${portalItem.url}`}
                              type="button"
                              onClick={() => {
                                setOpenDropdown(null);
                                onNavigate(portalItem.url);
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs font-semibold rounded text-stone-800 dark:text-slate-100 hover:bg-amber-50 dark:hover:bg-slate-800 flex items-center justify-between"
                            >
                              <span>{portalItem.label}</span>
                              <span className="text-amber-700 dark:text-amber-400">&rarr;</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {overflowMenuCategories.map((cat) => {
                        const catPages = getCategoryPages(cat.slug);
                        return (
                          <div key={cat.id} className="pb-1.5 border-b last:border-b-0 border-stone-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenDropdown(null);
                                onNavigate(`/category/${cat.slug}`);
                              }}
                              className="w-full text-left px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 hover:bg-stone-50 dark:hover:bg-slate-800 rounded flex items-center justify-between"
                            >
                              <span>{cat.name}</span>
                              <span>Portal &rarr;</span>
                            </button>
                            {cat.slug === 'research' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenDropdown(null);
                                  onNavigate('/conferences');
                                }}
                                className="w-full text-left px-3 py-1.5 text-xs font-bold rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 my-1"
                              >
                                Conferences, Workshops &amp; Events Portal &rarr;
                              </button>
                            )}
                            {(cat.slug === 'information-corner' || cat.slug === 'administration') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenDropdown(null);
                                  onNavigate('/tenders');
                                }}
                                className="w-full text-left px-3 py-1.5 text-xs font-bold rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 my-1"
                              >
                                Tenders &amp; Purchase Notices &rarr;
                              </button>
                            )}
                            {cat.slug === 'student-life' && (
                              <div className="space-y-1 my-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenDropdown(null);
                                    onNavigate('/sports');
                                  }}
                                  className="w-full text-left px-3 py-1 text-xs font-bold rounded bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300"
                                >
                                  Sports, Athletics &amp; Recreation &rarr;
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenDropdown(null);
                                    onNavigate('/placements');
                                  }}
                                  className="w-full text-left px-3 py-1 text-xs font-bold rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                                >
                                  Training &amp; Placement Hub &rarr;
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenDropdown(null);
                                    onNavigate('/grievance');
                                  }}
                                  className="w-full text-left px-3 py-1 text-xs font-bold rounded bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300"
                                >
                                  Grievance Redressal Portal &rarr;
                                </button>
                              </div>
                            )}
                            {catPages.map((pg) => (
                              <button
                                key={pg.id}
                                type="button"
                                onClick={() => {
                                  setOpenDropdown(null);
                                  onNavigate(`/page/${pg.slug}`);
                                }}
                                className="w-full text-left px-3 py-1 text-xs rounded text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                {pg.title}
                              </button>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </li>
            )}
          </ul>

          {/* Mobile Drawer Nav */}
          {mobileMenuOpen && (
            <div className="lg:hidden py-3 space-y-2 border-t border-white/15">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('/');
                  }}
                  className="px-3 py-2 text-left text-sm font-medium rounded bg-white text-slate-900"
                >
                  {t('home')}
                </button>
                {[...mainPortalLinks, ...morePortalLinks].map((portalItem) => (
                  <button
                    key={`mobile-portal-${portalItem.id}-${portalItem.url}`}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onNavigate(portalItem.url);
                    }}
                    className={`px-3 py-2 text-left text-sm font-medium rounded ${
                      portalItem.menuLocation === 'main'
                        ? 'bg-amber-100 text-slate-950 font-semibold'
                        : 'bg-white text-slate-900'
                    }`}
                  >
                    {portalItem.label}
                  </button>
                ))}
              </div>
              {visibleMenuCategories.map((cat) => (
                <details key={cat.id} className="bg-white text-slate-900 rounded px-3 py-2">
                  <summary className="text-sm font-semibold cursor-pointer">
                    {cat.name}
                  </summary>
                  <div className="mt-2 space-y-1 pl-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onNavigate(`/category/${cat.slug}`);
                      }}
                      className="block w-full text-left py-1 text-xs font-semibold text-amber-700"
                    >
                      Open {cat.name} Portal &rarr;
                    </button>
                    {cat.slug === 'research' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onNavigate('/conferences');
                        }}
                        className="block w-full text-left py-1 text-xs font-bold text-amber-800"
                      >
                        Conferences, Workshops &amp; Events Portal &rarr;
                      </button>
                    )}
                    {(cat.slug === 'information-corner' || cat.slug === 'administration') && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onNavigate('/tenders');
                        }}
                        className="block w-full text-left py-1 text-xs font-bold text-amber-800"
                      >
                        Tenders &amp; Purchase Notices &rarr;
                      </button>
                    )}
                    {cat.slug === 'student-life' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onNavigate('/sports');
                          }}
                          className="block w-full text-left py-1 text-xs font-bold text-sky-800"
                        >
                          Sports, Athletics &amp; Recreation &rarr;
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onNavigate('/placements');
                          }}
                          className="block w-full text-left py-1 text-xs font-bold text-emerald-800"
                        >
                          Training &amp; Placement Hub &rarr;
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onNavigate('/grievance');
                          }}
                          className="block w-full text-left py-1 text-xs font-bold text-rose-800"
                        >
                          Grievance Redressal Portal &rarr;
                        </button>
                      </>
                    )}
                    {getCategoryPages(cat.slug).map((pg) => (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          onNavigate(`/page/${pg.slug}`);
                        }}
                        className="block w-full text-left py-1 text-xs text-stone-600"
                      >
                        {pg.title}
                      </button>
                    ))}
                    {cat.slug === 'academics' &&
                      publishedDepartments.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setMobileMenuOpen(false);
                            onNavigate(`/department/${d.slug}`);
                          }}
                          className="block w-full text-left py-1 text-xs font-semibold text-amber-700"
                        >
                          Dept: {d.name}
                        </button>
                      ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </div>
      </nav>

      {/* Secondary Quick-Access Utility Strip (CMS-Managed Top Bar Links, ftccoe-style sub-nav) */}
      {headerCfg.showStatutoryBar && settings.topBarLinks.length > 0 && (
        <div className="bg-slate-900 dark:bg-slate-950 text-white border-t border-white/10">
          <div className="max-w-[1380px] mx-auto px-4 py-1.5 flex items-center gap-4 overflow-x-auto text-xs">
            {headerCfg.statutoryBarLabel && (
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400 whitespace-nowrap shrink-0">
                {headerCfg.statutoryBarLabel}
              </span>
            )}
            {settings.topBarLinks.map((link, idx) => (
              <React.Fragment key={`${link.url}-${idx}`}>
                {idx > 0 && <span className="text-white/25 select-none">|</span>}
                <button
                  type="button"
                  onClick={() => onNavigate(link.url)}
                  className="text-slate-200 hover:text-amber-300 whitespace-nowrap shrink-0 transition-colors"
                >
                  {link.label}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Floating Multi-Language Read-Aloud Controller */}
      {speechStatus !== 'idle' && ttsConfig.showFloatingBar !== false && (
        <aside
          aria-label="Audio Read-Aloud Controller"
          data-no-listen="1"
          data-no-translate="1"
          translate="no"
          className="notranslate fixed bottom-4 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700 bg-slate-950/95 text-white shadow-2xl backdrop-blur p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-bold text-amber-300 truncate">
                {speechStatusMessage || `${speechProgress.langLabel} Audio`}
              </span>
            </div>
            <button
              type="button"
              onClick={stopSpeech}
              aria-label="Stop and close audio reader"
              className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {speechProgress.currentText && (
            <p className="text-[11px] text-slate-200 line-clamp-2 leading-snug bg-slate-900/90 border border-slate-800 rounded px-2 py-1.5">
              {speechProgress.currentText}
            </p>
          )}

          {speechProgress.total > 0 && (
            <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-200"
                style={{ width: `${Math.min(100, Math.round((speechProgress.current / speechProgress.total) * 100))}%` }}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-1.5 pt-0.5 text-xs">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={prevSpeechChunk}
                disabled={speechStatus === 'preparing' || speechProgress.current <= 1}
                aria-label="Previous sentence"
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              {speechStatus === 'paused' ? (
                <button
                  type="button"
                  onClick={resumeSpeech}
                  aria-label="Resume audio"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={pauseSpeech}
                  disabled={speechStatus === 'preparing' || speechStatus === 'error'}
                  aria-label="Pause audio"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 disabled:opacity-40"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              )}
              <button
                type="button"
                onClick={nextSpeechChunk}
                disabled={speechStatus === 'preparing' || speechProgress.current >= speechProgress.total}
                aria-label="Next sentence"
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <select
                aria-label="Reading speed"
                value={String(speechRate)}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="px-1.5 py-1 rounded bg-slate-800 border border-slate-700 text-[11px] font-semibold text-white"
              >
                <option value="0.75">0.75x</option>
                <option value="0.9">0.9x</option>
                <option value="1">1.0x</option>
                <option value="1.15">1.15x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x</option>
              </select>
              <button
                type="button"
                onClick={stopSpeech}
                className="px-2 py-1 rounded bg-rose-600/90 hover:bg-rose-500 text-[11px] font-semibold"
              >
                Stop
              </button>
            </div>
          </div>
        </aside>
      )}
    </header>
  );
}
