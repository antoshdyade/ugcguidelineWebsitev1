import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { THEME_PALETTES } from '../lib/cmsLogic';
import {
  UI_TRANSLATION_KEYS,
  chunkTextsForTranslation,
  isValidLanguageCode,
  lookupStaticTranslation,
  normalizeLanguages,
  normalizeSupportedLang,
  shouldTranslateText,
  splitLeadingTrailingWs,
  type SupportedLang,
} from '../lib/translatorLogic';
import {
  DEFAULT_TTS_CONFIG,
  extractMainMatterSegments,
  normalizeTtsConfig,
  pickBestSpeechSynthesisVoice,
  resolveSpeechLocale,
  splitTextIntoSpeechChunks,
} from '../lib/ttsReaderLogic';
import type { LanguageOption, TtsEngineMode, TtsReaderConfig } from '../types/cms';

export type { SupportedLang };

export type SpeechStatus = 'idle' | 'preparing' | 'speaking' | 'paused' | 'error';

export interface SpeechProgressState {
  current: number;
  total: number;
  currentText: string;
  engine: 'cloud_audio' | 'browser_voice' | 'idle';
  langCode: string;
  langLabel: string;
}

export interface SpeakPreviewOptions {
  lang?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  engineMode?: TtsEngineMode;
  autoTranslate?: boolean;
}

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
  speechStatus: SpeechStatus;
  speechStatusMessage: string;
  speechProgress: SpeechProgressState;
  speechRate: number;
  ttsConfig: TtsReaderConfig;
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
  setSpeechRate: (rate: number) => void;
  toggleSpeech: (customTextOrTarget?: string | Element | null) => void;
  speakPreviewText: (text: string, opts?: SpeakPreviewOptions) => void;
  pauseSpeech: () => void;
  resumeSpeech: () => void;
  stopSpeech: () => void;
  nextSpeechChunk: () => void;
  prevSpeechChunk: () => void;
  setLanguage: (lang: SupportedLang) => void;
  resetAccessibility: () => void;
}

const ThemeAccessibilityContext = createContext<ThemeAccessibilityContextValue | null>(null);

const STORAGE_KEY = 'svcoer_a11y_prefs_v1';
const TRANSLATION_CACHE_KEY = 'svcoer_i18n_cache_v1';
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'CODE', 'PRE', 'SVG', 'SELECT', 'OPTION']);
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

type CachedLangMap = Record<string, Record<string, string>>;

interface ActivePlaybackSession {
  id: number;
  chunks: string[];
  index: number;
  langCode: string;
  langLabel: string;
  speechLocale: string;
  engineMode: TtsEngineMode;
  forceCloud: boolean;
  rate: number;
  pitch: number;
  volume: number;
  audioEl: HTMLAudioElement | null;
  audioUrl: string | null;
  abortController: AbortController | null;
  blobCache: Map<number, Promise<Blob | null>>;
  keepAliveTimer: number | null;
  isPaused: boolean;
}

const INITIAL_PROGRESS: SpeechProgressState = {
  current: 0,
  total: 0,
  currentText: '',
  engine: 'idle',
  langCode: 'en',
  langLabel: 'English',
};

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

async function waitForSpeechVoices(timeoutMs = 220): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const immediate = window.speechSynthesis.getVoices();
  if (immediate.length > 0) return immediate;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
      resolve(window.speechSynthesis.getVoices());
    };
    const onVoices = () => finish();
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    window.setTimeout(finish, timeoutMs);
  });
}

export function ThemeAccessibilityProvider({
  children,
  defaultPrimary = '#0F294A',
  defaultSecondary = '#B45309',
  suspendTranslation = false,
  availableLanguages,
  ttsConfig: rawTtsConfig,
  routeKey,
}: {
  children: React.ReactNode;
  defaultPrimary?: string;
  defaultSecondary?: string;
  suspendTranslation?: boolean;
  availableLanguages?: LanguageOption[];
  ttsConfig?: TtsReaderConfig;
  routeKey?: string;
}) {
  const configuredLanguages = useMemo(() => normalizeLanguages(availableLanguages), [availableLanguages]);
  const ttsConfig = useMemo(() => normalizeTtsConfig(rawTtsConfig || DEFAULT_TTS_CONFIG), [rawTtsConfig]);

  const [hydrated, setHydrated] = useState(false);
  const [paletteId, setPaletteId] = useState<string>('royal-navy');
  const [primaryColor, setPrimaryColor] = useState<string>(defaultPrimary);
  const [secondaryColor, setSecondaryColor] = useState<string>(defaultSecondary);
  const [fontScale, setFontScale] = useState<number>(1);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [dyslexiaFont, setDyslexiaFont] = useState<boolean>(false);
  const [highlightLinks, setHighlightLinks] = useState<boolean>(false);
  const [speechStatus, setSpeechStatus] = useState<SpeechStatus>('idle');
  const [speechStatusMessage, setSpeechStatusMessage] = useState<string>('');
  const [speechProgress, setSpeechProgress] = useState<SpeechProgressState>(INITIAL_PROGRESS);
  const [speechRate, setSpeechRateState] = useState<number>(ttsConfig.defaultRate);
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

  const sessionCounterRef = useRef<number>(0);
  const activeSessionRef = useRef<ActivePlaybackSession | null>(null);

  const isSpeaking = speechStatus === 'preparing' || speechStatus === 'speaking' || speechStatus === 'paused';

  const setLanguage = useCallback(
    (lang: SupportedLang) => {
      setLanguageState(normalizeSupportedLang(lang, configuredLanguages));
    },
    [configuredLanguages],
  );

  // Sync default speech rate when admin updates settings while idle
  useEffect(() => {
    if (speechStatus === 'idle') {
      setSpeechRateState(ttsConfig.defaultRate);
    }
  }, [ttsConfig.defaultRate, speechStatus]);

  // Hydrate persisted user preferences strictly once on mount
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

  const stopSpeech = useCallback(() => {
    sessionCounterRef.current += 1;
    const session = activeSessionRef.current;
    if (session) {
      if (session.keepAliveTimer !== null) {
        window.clearInterval(session.keepAliveTimer);
        session.keepAliveTimer = null;
      }
      if (session.abortController) {
        try {
          session.abortController.abort();
        } catch {
          // Ignore abort errors
        }
      }
      if (session.audioEl) {
        try {
          session.audioEl.onended = null;
          session.audioEl.onerror = null;
          session.audioEl.pause();
          session.audioEl.src = '';
        } catch {
          // Ignore audio cleanup errors
        }
      }
      if (session.audioUrl) {
        try {
          URL.revokeObjectURL(session.audioUrl);
        } catch {
          // Ignore URL revoke errors
        }
      }
      session.blobCache.clear();
      activeSessionRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speechSynthesis cancel errors
      }
    }
    setSpeechStatus('idle');
    setSpeechStatusMessage('');
    setSpeechProgress(INITIAL_PROGRESS);
  }, []);

  // Cleanup on unmount
  useEffect(() => () => stopSpeech(), [stopSpeech]);

  // Stop speech when language switches or public route changes
  useEffect(() => {
    if (activeSessionRef.current) {
      stopSpeech();
    }
  }, [language, routeKey, stopSpeech]);

  const fetchCloudTtsBlob = useCallback(
    async (session: ActivePlaybackSession, chunkIndex: number): Promise<Blob | null> => {
      if (chunkIndex < 0 || chunkIndex >= session.chunks.length) return null;
      const existing = session.blobCache.get(chunkIndex);
      if (existing) return existing;

      const chunkText = session.chunks[chunkIndex];
      const promise = (async () => {
        try {
          const resp = await fetch('/api/public/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lang: session.langCode,
              text: chunkText,
            }),
            signal: session.abortController?.signal,
          });
          if (!resp.ok) return null;
          const blob = await resp.blob();
          return blob.size > 64 ? blob : null;
        } catch {
          return null;
        }
      })();
      session.blobCache.set(chunkIndex, promise);
      return promise;
    },
    [],
  );

  const playChunkAt = useCallback(
    async (session: ActivePlaybackSession, idx: number) => {
      if (sessionCounterRef.current !== session.id) return;

      if (session.keepAliveTimer !== null) {
        window.clearInterval(session.keepAliveTimer);
        session.keepAliveTimer = null;
      }
      if (session.audioEl) {
        try {
          session.audioEl.onended = null;
          session.audioEl.onerror = null;
          session.audioEl.pause();
          session.audioEl.src = '';
        } catch {
          // Ignore
        }
        session.audioEl = null;
      }
      if (session.audioUrl) {
        try {
          URL.revokeObjectURL(session.audioUrl);
        } catch {
          // Ignore
        }
        session.audioUrl = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }

      if (idx < 0 || idx >= session.chunks.length) {
        if (sessionCounterRef.current === session.id) {
          stopSpeech();
        }
        return;
      }

      session.index = idx;
      session.isPaused = false;
      const chunkText = session.chunks[idx];

      // Determine engine for this session
      const hasSpeechApi = typeof window !== 'undefined' && 'speechSynthesis' in window;
      const voices = hasSpeechApi ? await waitForSpeechVoices(200) : [];
      if (sessionCounterRef.current !== session.id) return;

      const nativeVoice = hasSpeechApi
        ? pickBestSpeechSynthesisVoice(voices, session.speechLocale, session.langCode)
        : null;

      const shouldUseCloud =
        session.forceCloud ||
        session.engineMode === 'cloud_audio' ||
        (session.engineMode === 'hybrid' && (!hasSpeechApi || !nativeVoice));

      const activeEngine: 'cloud_audio' | 'browser_voice' = shouldUseCloud ? 'cloud_audio' : 'browser_voice';

      setSpeechProgress({
        current: idx + 1,
        total: session.chunks.length,
        currentText: chunkText,
        engine: activeEngine,
        langCode: session.langCode,
        langLabel: session.langLabel,
      });
      setSpeechStatus('speaking');
      setSpeechStatusMessage(
        `${session.langLabel} · ${activeEngine === 'cloud_audio' ? 'Cloud Audio' : 'Device Voice'} (${idx + 1}/${session.chunks.length})`,
      );

      if (shouldUseCloud) {
        // Prefetch next chunk immediately while fetching/playing current chunk
        if (idx + 1 < session.chunks.length) {
          void fetchCloudTtsBlob(session, idx + 1);
        }

        const blob = await fetchCloudTtsBlob(session, idx);
        if (sessionCounterRef.current !== session.id) return;

        if (!blob) {
          // Fallback once to browser SpeechSynthesis if cloud TTS fails offline
          if (hasSpeechApi) {
            const utt = new SpeechSynthesisUtterance(chunkText);
            if (nativeVoice) utt.voice = nativeVoice;
            utt.lang = session.speechLocale;
            utt.rate = session.rate;
            utt.pitch = session.pitch;
            utt.volume = session.volume;
            utt.onend = () => {
              if (sessionCounterRef.current === session.id && !session.isPaused) {
                void playChunkAt(session, idx + 1);
              }
            };
            utt.onerror = () => {
              if (sessionCounterRef.current === session.id) {
                setSpeechStatus('error');
                setSpeechStatusMessage('Audio playback unavailable. Check internet or device audio.');
              }
            };
            window.speechSynthesis.speak(utt);
            return;
          }
          setSpeechStatus('error');
          setSpeechStatusMessage(`Unable to load ${session.langLabel} audio.`);
          return;
        }

        const objUrl = URL.createObjectURL(blob);
        const audio = new Audio(objUrl);
        audio.playbackRate = session.rate;
        audio.volume = session.volume;
        session.audioEl = audio;
        session.audioUrl = objUrl;

        audio.onended = () => {
          if (sessionCounterRef.current !== session.id || session.isPaused) return;
          void playChunkAt(session, idx + 1);
        };
        audio.onerror = () => {
          if (sessionCounterRef.current !== session.id) return;
          void playChunkAt(session, idx + 1);
        };

        try {
          await audio.play();
        } catch {
          if (sessionCounterRef.current !== session.id) return;
          if (hasSpeechApi) {
            const utt = new SpeechSynthesisUtterance(chunkText);
            if (nativeVoice) utt.voice = nativeVoice;
            utt.lang = session.speechLocale;
            utt.rate = session.rate;
            utt.pitch = session.pitch;
            utt.volume = session.volume;
            utt.onend = () => {
              if (sessionCounterRef.current === session.id && !session.isPaused) {
                void playChunkAt(session, idx + 1);
              }
            };
            utt.onerror = () => {
              if (sessionCounterRef.current === session.id) {
                setSpeechStatus('error');
                setSpeechStatusMessage('Browser blocked audio playback. Click Play again.');
              }
            };
            window.speechSynthesis.speak(utt);
          } else {
            setSpeechStatus('error');
            setSpeechStatusMessage('Browser blocked audio playback. Click Play to resume.');
          }
        }
        return;
      }

      // Native browser SpeechSynthesis path (with Chrome 15s keep-alive + hybrid cloud fallback)
      if (!hasSpeechApi) {
        session.forceCloud = true;
        void playChunkAt(session, idx);
        return;
      }

      const utt = new SpeechSynthesisUtterance(chunkText);
      if (nativeVoice) utt.voice = nativeVoice;
      utt.lang = session.speechLocale;
      utt.rate = session.rate;
      utt.pitch = session.pitch;
      utt.volume = session.volume;

      utt.onend = () => {
        if (session.keepAliveTimer !== null) {
          window.clearInterval(session.keepAliveTimer);
          session.keepAliveTimer = null;
        }
        if (sessionCounterRef.current === session.id && !session.isPaused) {
          void playChunkAt(session, idx + 1);
        }
      };

      utt.onerror = (ev) => {
        if (session.keepAliveTimer !== null) {
          window.clearInterval(session.keepAliveTimer);
          session.keepAliveTimer = null;
        }
        if (sessionCounterRef.current !== session.id) return;
        const errCode = (ev as SpeechSynthesisErrorEvent)?.error;
        if (errCode === 'canceled' || errCode === 'interrupted') return;
        if (session.engineMode === 'hybrid' && !session.forceCloud) {
          session.forceCloud = true;
          void playChunkAt(session, idx);
          return;
        }
        setSpeechStatus('error');
        setSpeechStatusMessage(`Speech synthesis failed (${errCode || 'audio error'}).`);
      };

      session.keepAliveTimer = window.setInterval(() => {
        if (
          sessionCounterRef.current === session.id &&
          !session.isPaused &&
          window.speechSynthesis.speaking &&
          !window.speechSynthesis.paused
        ) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 10000);

      window.speechSynthesis.speak(utt);
    },
    [fetchCloudTtsBlob, stopSpeech],
  );

  const ensureSegmentsTranslated = useCallback(
    async (segments: string[], targetLang: string): Promise<string[]> => {
      if (targetLang === 'en' || segments.length === 0) return segments;

      const bucket = clientCacheRef.current[targetLang] || {};
      const translatedValuesSet = new Set<string>(Object.values(bucket));
      const missing: string[] = [];

      const lookupSeg = (s: string): string | null => {
        const staticHit = lookupStaticTranslation(targetLang, s);
        if (staticHit) return staticHit;
        if (bucket[s]) return bucket[s];
        return null;
      };

      for (const seg of segments) {
        if (!shouldTranslateText(seg)) continue;
        // Skip segments that already contain non-Latin target script (Hindi/Marathi/Kannada/Tamil/Arabic/etc.)
        if (/[^\u0000-\u024F]/.test(seg)) continue;
        if (translatedValuesSet.has(seg)) continue;
        if (!lookupSeg(seg)) {
          missing.push(seg);
        }
      }

      if (missing.length > 0) {
        const batches = chunkTextsForTranslation(Array.from(new Set(missing)), 24, 1800);
        for (const batch of batches) {
          try {
            const resp = await fetch('/api/public/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ targetLang, texts: batch }),
            });
            if (!resp.ok) continue;
            const json = (await resp.json()) as { translations?: Record<string, string> };
            if (json.translations) {
              let updated = false;
              for (const [src, dst] of Object.entries(json.translations)) {
                if (dst && dst !== src) {
                  bucket[src] = dst;
                  updated = true;
                }
              }
              clientCacheRef.current[targetLang] = bucket;
              if (updated) saveClientTranslationCache(clientCacheRef.current);
            }
          } catch {
            // Continue smoothly if translation server unreachable
          }
        }
      }

      return segments.map((seg) => {
        if (!shouldTranslateText(seg) || /[^\u0000-\u024F]/.test(seg) || translatedValuesSet.has(seg)) {
          return seg;
        }
        return lookupSeg(seg) || seg;
      });
    },
    [],
  );

  const startPlayback = useCallback(
    async (rawSegments: string[], opts?: SpeakPreviewOptions) => {
      if (typeof window === 'undefined') return;
      stopSpeech();

      const sessionId = ++sessionCounterRef.current;
      const targetLang = String(opts?.lang || language || 'en').trim().toLowerCase() || 'en';
      const matchedLangObj = configuredLanguages.find((l) => l.code === targetLang);
      const langLabel = matchedLangObj?.englishName || matchedLangObj?.label || targetLang.toUpperCase();
      const speechLocale = resolveSpeechLocale(targetLang, configuredLanguages);
      const engineMode = opts?.engineMode || ttsConfig.engineMode;
      const rate = opts?.rate ?? speechRate ?? ttsConfig.defaultRate;
      const pitch = opts?.pitch ?? ttsConfig.defaultPitch;
      const volume = opts?.volume ?? ttsConfig.defaultVolume;
      const autoTranslate = opts?.autoTranslate ?? ttsConfig.autoTranslateBeforeSpeak;

      setSpeechStatus('preparing');
      setSpeechStatusMessage(`Preparing ${langLabel} audio...`);
      setSpeechProgress({
        current: 0,
        total: 0,
        currentText: '',
        engine: 'idle',
        langCode: targetLang,
        langLabel,
      });

      const preparedSegments =
        targetLang !== 'en' && autoTranslate
          ? await ensureSegmentsTranslated(rawSegments, targetLang)
          : rawSegments;

      if (sessionCounterRef.current !== sessionId) return;

      const joinedText = preparedSegments.join('. ').slice(0, ttsConfig.maxChars);
      const chunks = splitTextIntoSpeechChunks(joinedText, 175);
      if (chunks.length === 0) {
        stopSpeech();
        return;
      }

      const session: ActivePlaybackSession = {
        id: sessionId,
        chunks,
        index: 0,
        langCode: targetLang,
        langLabel,
        speechLocale,
        engineMode,
        forceCloud: false,
        rate,
        pitch,
        volume,
        audioEl: null,
        audioUrl: null,
        abortController: new AbortController(),
        blobCache: new Map(),
        keepAliveTimer: null,
        isPaused: false,
      };
      activeSessionRef.current = session;
      void playChunkAt(session, 0);
    },
    [
      configuredLanguages,
      ensureSegmentsTranslated,
      language,
      playChunkAt,
      speechRate,
      stopSpeech,
      ttsConfig,
    ],
  );

  const toggleSpeech = useCallback(
    (customTextOrTarget?: string | Element | null) => {
      if (typeof window === 'undefined') return;
      if (speechStatus !== 'idle') {
        stopSpeech();
        return;
      }
      if (!ttsConfig.enabled) return;

      const selection = window.getSelection()?.toString().trim();
      let segments: string[] = [];

      if (selection) {
        segments = [selection];
      } else if (typeof customTextOrTarget === 'string' && customTextOrTarget.trim()) {
        segments = [customTextOrTarget.trim()];
      } else {
        const targetEl =
          customTextOrTarget && typeof customTextOrTarget === 'object'
            ? customTextOrTarget
            : document.getElementById('main-content');
        segments = extractMainMatterSegments(targetEl, {
          maxChars: ttsConfig.maxChars,
          excludeSelectors: ttsConfig.excludeSelectors,
        });
      }

      if (segments.length === 0 && document.title) {
        segments = [document.title];
      }
      if (segments.length === 0) return;

      void startPlayback(segments);
    },
    [speechStatus, startPlayback, stopSpeech, ttsConfig],
  );

  const speakPreviewText = useCallback(
    (text: string, opts?: SpeakPreviewOptions) => {
      const clean = String(text || '').trim();
      if (!clean) return;
      void startPlayback([clean], opts);
    },
    [startPlayback],
  );

  const pauseSpeech = useCallback(() => {
    const session = activeSessionRef.current;
    if (!session || session.isPaused) return;
    session.isPaused = true;
    if (session.audioEl) {
      try {
        session.audioEl.pause();
      } catch {
        // Ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
    setSpeechStatus('paused');
    setSpeechStatusMessage(`${session.langLabel} · Paused (${session.index + 1}/${session.chunks.length})`);
  }, []);

  const resumeSpeech = useCallback(() => {
    const session = activeSessionRef.current;
    if (!session) return;
    if (!session.isPaused) return;
    session.isPaused = false;

    if (session.audioEl) {
      session.audioEl.playbackRate = session.rate;
      session.audioEl.volume = session.volume;
      session.audioEl.play().catch(() => {
        void playChunkAt(session, session.index);
      });
      setSpeechStatus('speaking');
      setSpeechStatusMessage(
        `${session.langLabel} · Cloud Audio (${session.index + 1}/${session.chunks.length})`,
      );
      return;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setSpeechStatus('speaking');
      setSpeechStatusMessage(
        `${session.langLabel} · Device Voice (${session.index + 1}/${session.chunks.length})`,
      );
      return;
    }

    void playChunkAt(session, session.index);
  }, [playChunkAt]);

  const nextSpeechChunk = useCallback(() => {
    const session = activeSessionRef.current;
    if (!session) return;
    const nextIdx = Math.min(session.chunks.length - 1, session.index + 1);
    if (nextIdx !== session.index || session.isPaused) {
      void playChunkAt(session, nextIdx);
    }
  }, [playChunkAt]);

  const prevSpeechChunk = useCallback(() => {
    const session = activeSessionRef.current;
    if (!session) return;
    const prevIdx = Math.max(0, session.index - 1);
    void playChunkAt(session, prevIdx);
  }, [playChunkAt]);

  const setSpeechRate = useCallback((rate: number) => {
    const clamped = Math.min(2.0, Math.max(0.5, Math.round(rate * 100) / 100));
    setSpeechRateState(clamped);
    const session = activeSessionRef.current;
    if (session) {
      session.rate = clamped;
      if (session.audioEl) {
        session.audioEl.playbackRate = clamped;
      }
    }
  }, []);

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

  const resetAccessibility = () => {
    stopSpeech();
    setFontScale(1);
    setDarkMode(false);
    setHighContrast(false);
    setDyslexiaFont(false);
    setHighlightLinks(false);
    setPalette('royal-navy');
    setLanguage('en');
    setSpeechRateState(ttsConfig.defaultRate);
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
        toggleDarkMode: () => setDarkMode((v) => !v),
        toggleHighContrast: () => setHighContrast((v) => !v),
        toggleDyslexiaFont: () => setDyslexiaFont((v) => !v),
        toggleHighlightLinks: () => setHighlightLinks((v) => !v),
        setSpeechRate,
        toggleSpeech,
        speakPreviewText,
        pauseSpeech,
        resumeSpeech,
        stopSpeech,
        nextSpeechChunk,
        prevSpeechChunk,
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
