import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { THEME_PALETTES } from '../lib/cmsLogic';
import {
  UI_TRANSLATION_KEYS,
  chunkTextsForTranslation,
  getSpeechLangForCode,
  isValidLanguageCode,
  lookupStaticTranslation,
  normalizeLanguages,
  normalizeSupportedLang,
  shouldTranslateText,
  splitLeadingTrailingWs,
  type SupportedLang,
} from '../lib/translatorLogic';
import type { LanguageOption } from '../types/cms';

export type { SupportedLang };

interface ThemeAccessibilityContextValue {
  paletteId: string;
  primaryColor: string;
  secondaryColor: string;
  fontScale: number;
  darkMode: boolean;
  highContrast: boolean;
  dyslexiaFont: boolean;
  highlightLinks: boolean;
  isSpeaking: boolean;
  isTranslating: boolean;
  language: SupportedLang;
  t: (key: string) => string;
  setPalette: (id: string) => void;
  setCustomColors: (primary: string, secondary: string) => void;
  adjustFontScale: (delta: number | 'reset') => void;
  toggleDarkMode: () => void;
  toggleHighContrast: () => void;
  toggleDyslexiaFont: () => void;
  toggleHighlightLinks: () => void;
  toggleSpeech: (customText?: string) => void;
  setLanguage: (lang: SupportedLang) => void;
  resetAccessibility: () => void;
}

const ThemeAccessibilityContext = createContext<ThemeAccessibilityContextValue | null>(null);

const STORAGE_KEY = 'svcoer_a11y_prefs_v1';
const TRANSLATION_CACHE_KEY = 'svcoer_i18n_cache_v1';
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'SVG', 'SELECT', 'OPTION']);
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

type CachedLangMap = Record<string, Record<string, string>>;

function loadClientTranslationCache(): CachedLangMap {
  const base: CachedLangMap = {};
  try {
    const raw = localStorage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      Object.keys(parsed).forEach((code) => {
        const cleanCode = code.trim().toLowerCase();
        if (!isValidLanguageCode(cleanCode) || cleanCode === 'en') return;
        const bucket = parsed[code];
        if (bucket && typeof bucket === 'object' && !Array.isArray(bucket)) {
          base[cleanCode] = { ...(bucket as Record<string, string>) };
        }
      });
    }
  } catch {
    // Ignore storage errors
  }
  return base;
}

function saveClientTranslationCache(cache: CachedLangMap) {
  try {
    const pruned: CachedLangMap = {};
    Object.keys(cache).forEach((code) => {
      if (!isValidLanguageCode(code) || code === 'en') return;
      const entries = Object.entries(cache[code] || {});
      if (entries.length === 0) return;
      const sliced = entries.length > 900 ? entries.slice(entries.length - 900) : entries;
      pruned[code] = Object.fromEntries(sliced);
    });
    localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(pruned));
  } catch {
    // Ignore storage quota errors
  }
}

function isSkippedElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (
    el.closest(
      'script, style, noscript, textarea, code, pre, svg, select, option, [data-no-translate], .notranslate, [contenteditable="true"], .admin-shell',
    )
  ) {
    return true;
  }
  return false;
}

export function ThemeAccessibilityProvider({
  children,
  defaultPrimary = '#0F294A',
  defaultSecondary = '#B45309',
  suspendTranslation = false,
  availableLanguages,
}: {
  children: React.ReactNode;
  defaultPrimary?: string;
  defaultSecondary?: string;
  suspendTranslation?: boolean;
  availableLanguages?: LanguageOption[];
}) {
  const configuredLanguages = useMemo(() => normalizeLanguages(availableLanguages), [availableLanguages]);
  const [hydrated, setHydrated] = useState(false);
  const [paletteId, setPaletteId] = useState<string>('royal-navy');
  const [primaryColor, setPrimaryColor] = useState<string>(defaultPrimary);
  const [secondaryColor, setSecondaryColor] = useState<string>(defaultSecondary);
  const [fontScale, setFontScale] = useState<number>(1);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [dyslexiaFont, setDyslexiaFont] = useState<boolean>(false);
  const [highlightLinks, setHighlightLinks] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [language, setLanguageState] = useState<SupportedLang>('en');

  const originalTextMapRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const appliedTextMapRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrMapRef = useRef<WeakMap<Element, Record<string, string>>>(new WeakMap());
  const appliedAttrMapRef = useRef<WeakMap<Element, Record<string, string>>>(new WeakMap());
  const clientCacheRef = useRef<CachedLangMap>(loadClientTranslationCache());
  const attemptedSessionRef = useRef<Record<string, Set<string>>>({});
  const observerRef = useRef<MutationObserver | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const translationGenRef = useRef<number>(0);

  const setLanguage = useCallback(
    (lang: SupportedLang) => {
      setLanguageState(normalizeSupportedLang(lang, configuredLanguages));
    },
    [configuredLanguages],
  );

  // Hydrate persisted user preferences strictly once on mount (never overwrite when configuredLanguages updates)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.paletteId) setPaletteId(parsed.paletteId);
        if (parsed.primaryColor) setPrimaryColor(parsed.primaryColor);
        if (parsed.secondaryColor) setSecondaryColor(parsed.secondaryColor);
        if (typeof parsed.fontScale === 'number') setFontScale(parsed.fontScale);
        if (typeof parsed.darkMode === 'boolean') setDarkMode(parsed.darkMode);
        if (typeof parsed.highContrast === 'boolean') setHighContrast(parsed.highContrast);
        if (typeof parsed.dyslexiaFont === 'boolean') setDyslexiaFont(parsed.dyslexiaFont);
        if (typeof parsed.highlightLinks === 'boolean') setHighlightLinks(parsed.highlightLinks);
        if (parsed.language && isValidLanguageCode(parsed.language)) {
          setLanguageState(String(parsed.language).trim().toLowerCase());
        }
      }
    } catch {
      // Ignore invalid localStorage
    } finally {
      setHydrated(true);
    }
  }, []);

  // Only clamp selected language against server-configured languages once bootstrap has delivered them
  useEffect(() => {
    if (!availableLanguages || availableLanguages.length === 0) return;
    setLanguageState((prev) => normalizeSupportedLang(prev, configuredLanguages));
  }, [availableLanguages, configuredLanguages]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--primary-color', primaryColor);
    root.style.setProperty('--secondary-color', secondaryColor);
    root.style.setProperty('--font-scale', String(fontScale));
    root.classList.toggle('dark', darkMode);
    root.classList.toggle('high-contrast', highContrast);
    root.classList.toggle('dyslexia-font', dyslexiaFont);
    root.classList.toggle('highlight-links', highlightLinks);
    root.lang = suspendTranslation ? 'en' : language;

    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          paletteId,
          primaryColor,
          secondaryColor,
          fontScale,
          darkMode,
          highContrast,
          dyslexiaFont,
          highlightLinks,
          language,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    paletteId,
    primaryColor,
    secondaryColor,
    fontScale,
    darkMode,
    highContrast,
    dyslexiaFont,
    highlightLinks,
    language,
    suspendTranslation,
  ]);

  const restoreOriginalDom = useCallback(() => {
    const root = document.body;
    if (!root) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const textNode = node as Text;
      const orig = originalTextMapRef.current.get(textNode);
      const applied = appliedTextMapRef.current.get(textNode);
      if (orig !== undefined && applied !== undefined && textNode.nodeValue === applied) {
        textNode.nodeValue = orig;
      }
      appliedTextMapRef.current.delete(textNode);
    }

    const elements = root.querySelectorAll('[placeholder], [title], [aria-label]');
    elements.forEach((el) => {
      const origAttrs = originalAttrMapRef.current.get(el);
      const appliedAttrs = appliedAttrMapRef.current.get(el);
      if (!origAttrs || !appliedAttrs) return;
      for (const attr of TRANSLATABLE_ATTRS) {
        if (origAttrs[attr] !== undefined && appliedAttrs[attr] !== undefined) {
          if (el.getAttribute(attr) === appliedAttrs[attr]) {
            el.setAttribute(attr, origAttrs[attr]);
          }
        }
      }
      appliedAttrMapRef.current.delete(el);
    });

    observerRef.current?.takeRecords();
  }, []);

  const translateCurrentDom = useCallback(
    async (targetLang: Exclude<SupportedLang, 'en'>, gen: number) => {
      const root = document.body;
      if (!root) return;

      const lookupTranslation = (core: string): string | null => {
        const staticHit = lookupStaticTranslation(targetLang, core);
        if (staticHit) return staticHit;
        return clientCacheRef.current[targetLang]?.[core] ?? null;
      };

      const attemptedBucket =
        attemptedSessionRef.current[targetLang] ||
        (attemptedSessionRef.current[targetLang] = new Set<string>());
      const missingSet = new Set<string>();

      const applyPass = () => {
        if (translationGenRef.current !== gen) return;
        const textNodesToProcess: Text[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let n: Node | null;
        while ((n = walker.nextNode())) {
          const textNode = n as Text;
          if (!isSkippedElement(textNode.parentElement)) {
            textNodesToProcess.push(textNode);
          }
        }

        for (const textNode of textNodesToProcess) {
          const current = textNode.nodeValue ?? '';
          const prevOrig = originalTextMapRef.current.get(textNode);
          const prevApplied = appliedTextMapRef.current.get(textNode);

          if (prevOrig === undefined || (prevApplied !== undefined && current !== prevApplied)) {
            originalTextMapRef.current.set(textNode, current);
            appliedTextMapRef.current.delete(textNode);
          }

          const orig = originalTextMapRef.current.get(textNode) ?? current;
          const { lead, core, trail } = splitLeadingTrailingWs(orig);
          if (!shouldTranslateText(core)) continue;

          const translated = lookupTranslation(core);
          if (translated) {
            const nextVal = `${lead}${translated}${trail}`;
            if (textNode.nodeValue !== nextVal) {
              textNode.nodeValue = nextVal;
            }
            appliedTextMapRef.current.set(textNode, nextVal);
          } else if (!attemptedBucket.has(core)) {
            missingSet.add(core);
          }
        }

        const attrEls = root.querySelectorAll('[placeholder], [title], [aria-label]');
        attrEls.forEach((el) => {
          if (isSkippedElement(el)) return;
          const origAttrs = originalAttrMapRef.current.get(el) || {};
          const appliedAttrs = appliedAttrMapRef.current.get(el) || {};
          let origChanged = false;
          let appliedChanged = false;

          for (const attr of TRANSLATABLE_ATTRS) {
            const currentAttr = el.getAttribute(attr);
            if (!currentAttr) continue;
            if (
              origAttrs[attr] === undefined ||
              (appliedAttrs[attr] !== undefined && currentAttr !== appliedAttrs[attr])
            ) {
              origAttrs[attr] = currentAttr;
              delete appliedAttrs[attr];
              origChanged = true;
            }
            const sourceVal = origAttrs[attr];
            const { lead, core, trail } = splitLeadingTrailingWs(sourceVal);
            if (!shouldTranslateText(core)) continue;
            const translated = lookupTranslation(core);
            if (translated) {
              const nextVal = `${lead}${translated}${trail}`;
              if (currentAttr !== nextVal) {
                el.setAttribute(attr, nextVal);
              }
              appliedAttrs[attr] = nextVal;
              appliedChanged = true;
            } else if (!attemptedBucket.has(core)) {
              missingSet.add(core);
            }
          }

          if (origChanged) originalAttrMapRef.current.set(el, origAttrs);
          if (appliedChanged) appliedAttrMapRef.current.set(el, appliedAttrs);
        });

        observerRef.current?.takeRecords();
      };

      applyPass();

      if (missingSet.size === 0 || translationGenRef.current !== gen) {
        setIsTranslating(false);
        return;
      }

      setIsTranslating(true);
      try {
        const chunks = chunkTextsForTranslation(Array.from(missingSet), 40, 2200);
        for (const batch of chunks) {
          if (translationGenRef.current !== gen) return;
          batch.forEach((txt) => attemptedBucket.add(txt));
          try {
            const resp = await fetch('/api/public/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ targetLang, texts: batch }),
            });
            if (!resp.ok) continue;
            const json = (await resp.json()) as { translations?: Record<string, string> };
            if (translationGenRef.current !== gen) return;
            if (json.translations) {
              const bucket = clientCacheRef.current[targetLang] || {};
              let cacheUpdated = false;
              for (const [src, dst] of Object.entries(json.translations)) {
                attemptedBucket.add(src);
                if (dst && dst !== src) {
                  bucket[src] = dst;
                  cacheUpdated = true;
                }
              }
              clientCacheRef.current[targetLang] = bucket;
              if (cacheUpdated) {
                saveClientTranslationCache(clientCacheRef.current);
              }
            }
          } catch {
            // Non-blocking fallback if network unavailable
          }
        }
        if (translationGenRef.current === gen) {
          missingSet.clear();
          applyPass();
        }
      } finally {
        if (translationGenRef.current === gen) {
          setIsTranslating(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    translationGenRef.current += 1;
    const gen = translationGenRef.current;

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }

    if (suspendTranslation || language === 'en') {
      restoreOriginalDom();
      setIsTranslating(false);
      return;
    }

    const activeLang = language;
    const observer = new MutationObserver(() => {
      if (translationGenRef.current !== gen) return;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void translateCurrentDom(activeLang, gen);
      }, 120);
    });

    observerRef.current = observer;
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    void translateCurrentDom(activeLang, gen);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      observer.disconnect();
      if (observerRef.current === observer) {
        observerRef.current = null;
      }
    };
  }, [language, suspendTranslation, restoreOriginalDom, translateCurrentDom]);

  const setPalette = (id: string) => {
    const found = THEME_PALETTES.find((p) => p.id === id);
    if (found) {
      setPaletteId(found.id);
      setPrimaryColor(found.primary);
      setSecondaryColor(found.secondary);
    }
  };

  const setCustomColors = (primary: string, secondary: string) => {
    setPaletteId('custom');
    setPrimaryColor(primary);
    setSecondaryColor(secondary);
  };

  const adjustFontScale = (delta: number | 'reset') => {
    if (delta === 'reset') {
      setFontScale(1);
      return;
    }
    setFontScale((prev) => {
      const next = Math.round((prev + delta) * 100) / 100;
      return Math.min(1.25, Math.max(0.85, next));
    });
  };

  const toggleSpeech = (customText?: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const selection = window.getSelection()?.toString().trim();
    const mainEl = document.getElementById('main-content');
    const textToRead =
      customText || selection || mainEl?.innerText?.slice(0, 3500) || document.title;
    if (!textToRead) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = getSpeechLangForCode(language, configuredLanguages);
    utterance.rate = 0.98;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const resetAccessibility = () => {
    setFontScale(1);
    setDarkMode(false);
    setHighContrast(false);
    setDyslexiaFont(false);
    setHighlightLinks(false);
    setPalette('royal-navy');
    setLanguage('en');
  };

  const t = (key: string) => UI_TRANSLATION_KEYS[language]?.[key] || UI_TRANSLATION_KEYS.en[key] || key;

  return (
    <ThemeAccessibilityContext.Provider
      value={{
        paletteId,
        primaryColor,
        secondaryColor,
        fontScale,
        darkMode,
        highContrast,
        dyslexiaFont,
        highlightLinks,
        isSpeaking,
        isTranslating,
        language,
        t,
        setPalette,
        setCustomColors,
        adjustFontScale,
        toggleDarkMode: () => setDarkMode((v) => !v),
        toggleHighContrast: () => setHighContrast((v) => !v),
        toggleDyslexiaFont: () => setDyslexiaFont((v) => !v),
        toggleHighlightLinks: () => setHighlightLinks((v) => !v),
        toggleSpeech,
        setLanguage,
        resetAccessibility,
      }}
    >
      {children}
    </ThemeAccessibilityContext.Provider>
  );
}

export function useThemeAccessibility() {
  const ctx = useContext(ThemeAccessibilityContext);
  if (!ctx) throw new Error('useThemeAccessibility must be used inside ThemeAccessibilityProvider');
  return ctx;
}
