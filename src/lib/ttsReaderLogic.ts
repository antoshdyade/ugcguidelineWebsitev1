import {
  DEFAULT_LANGUAGES,
  getSpeechLangForCode,
  isValidLanguageCode,
  normalizeLanguages,
} from './translatorLogic';
import type { LanguageOption, TtsEngineMode, TtsReaderConfig } from '../types/cms';

export const DEFAULT_TTS_CONFIG: TtsReaderConfig = {
  enabled: true,
  showFloatingBar: true,
  engineMode: 'hybrid',
  defaultRate: 1.0,
  defaultPitch: 1.0,
  defaultVolume: 1.0,
  maxChars: 8000,
  autoTranslateBeforeSpeak: true,
  buttonLabel: 'Listen',
  excludeSelectors: '',
};

const VALID_ENGINE_MODES: TtsEngineMode[] = ['hybrid', 'cloud_audio', 'browser_only'];

function clampNum(val: unknown, fallback: number, min: number, max: number, decimals = 2): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  const factor = Math.pow(10, decimals);
  return Math.round(clamped * factor) / factor;
}

export function normalizeTtsConfig(raw?: Partial<TtsReaderConfig> | null): TtsReaderConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawEngine = String(src.engineMode || DEFAULT_TTS_CONFIG.engineMode).trim() as TtsEngineMode;
  const engineMode: TtsEngineMode = VALID_ENGINE_MODES.includes(rawEngine) ? rawEngine : 'hybrid';
  const rawLabel = typeof src.buttonLabel === 'string' ? src.buttonLabel.trim().slice(0, 32) : '';
  const rawExclude = typeof src.excludeSelectors === 'string' ? src.excludeSelectors.trim().slice(0, 400) : '';

  return {
    enabled: src.enabled !== false,
    showFloatingBar: src.showFloatingBar !== false,
    engineMode,
    defaultRate: clampNum(src.defaultRate, DEFAULT_TTS_CONFIG.defaultRate, 0.5, 2.0, 2),
    defaultPitch: clampNum(src.defaultPitch, DEFAULT_TTS_CONFIG.defaultPitch, 0.5, 2.0, 2),
    defaultVolume: clampNum(src.defaultVolume, DEFAULT_TTS_CONFIG.defaultVolume, 0.1, 1.0, 2),
    maxChars: Math.round(clampNum(src.maxChars, DEFAULT_TTS_CONFIG.maxChars, 500, 25000, 0)),
    autoTranslateBeforeSpeak: src.autoTranslateBeforeSpeak !== false,
    buttonLabel: rawLabel || DEFAULT_TTS_CONFIG.buttonLabel,
    excludeSelectors: rawExclude,
  };
}

/**
 * Resolves portal language code into a code accepted by upstream Google Translate TTS (`tl` param).
 * Note: Sanskrit (`sa`) returns HTTP 400 on Google Translate TTS, so it maps cleanly to Devanagari `hi`.
 */
export function resolveTtsUpstreamLang(langCode: string): string {
  const clean = String(langCode || 'en').trim().toLowerCase();
  if (!clean) return 'en';
  if (clean === 'zh-cn' || clean === 'zh') return 'zh-CN';
  if (clean === 'zh-tw') return 'zh-TW';
  if (clean === 'sa' || clean === 'sa-in') return 'hi';

  const base = clean.split('-')[0];
  if (base === 'sa') return 'hi';
  if (base && isValidLanguageCode(base)) return base;
  return 'en';
}

export function resolveSpeechLocale(
  langCode: string,
  configuredLanguages?: LanguageOption[],
): string {
  const clean = String(langCode || 'en').trim().toLowerCase();
  if (!clean) return 'en-IN';
  const langs = configuredLanguages && configuredLanguages.length > 0
    ? normalizeLanguages(configuredLanguages)
    : DEFAULT_LANGUAGES;
  return getSpeechLangForCode(clean, langs);
}

/**
 * Splits long multi-language text cleanly into <= maxChunkLen chunks at sentence/clause boundaries,
 * supporting English punctuation, Devanagari Danda (। / ॥), CJK punctuation, and newlines.
 */
export function splitTextIntoSpeechChunks(text: string, maxChunkLen = 175): string[] {
  const cap = Math.max(40, Math.min(350, Math.floor(maxChunkLen)));
  const normalized = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();

  if (!normalized) return [];

  // Split into coarse sentences/lines keeping punctuation attached
  const roughUnits: string[] = [];
  const lines = normalized.split('\n');
  const sentenceSplitter = /(?<=[.!?।॥。！？;])\s+/u;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(sentenceSplitter);
    for (const part of parts) {
      const cleanPart = part.trim();
      if (cleanPart) roughUnits.push(cleanPart);
    }
  }

  const boundedUnits: string[] = [];
  const pushWithSubsplit = (segment: string) => {
    const clean = segment.trim();
    if (!clean) return;
    if (clean.length <= cap) {
      boundedUnits.push(clean);
      return;
    }

    // Try secondary clause splitters first (comma / colon / dash)
    const clauses = clean.split(/(?<=[,:—–-])\s+/).map((c) => c.trim()).filter(Boolean);
    if (clauses.length > 1) {
      let buf = '';
      for (const clause of clauses) {
        if (clause.length > cap) {
          if (buf) {
            boundedUnits.push(buf);
            buf = '';
          }
          pushWordChunks(clause);
        } else if (!buf) {
          buf = clause;
        } else if (buf.length + 1 + clause.length <= cap) {
          buf += ' ' + clause;
        } else {
          boundedUnits.push(buf);
          buf = clause;
        }
      }
      if (buf) boundedUnits.push(buf);
      return;
    }

    pushWordChunks(clean);
  };

  const pushWordChunks = (segment: string) => {
    const words = segment.split(/\s+/).filter(Boolean);
    let buf = '';
    for (const word of words) {
      if (word.length > cap) {
        if (buf) {
          boundedUnits.push(buf);
          buf = '';
        }
        for (let i = 0; i < word.length; i += cap) {
          boundedUnits.push(word.slice(i, i + cap));
        }
      } else if (!buf) {
        buf = word;
      } else if (buf.length + 1 + word.length <= cap) {
        buf += ' ' + word;
      } else {
        boundedUnits.push(buf);
        buf = word;
      }
    }
    if (buf) boundedUnits.push(buf);
  };

  for (const u of roughUnits) {
    pushWithSubsplit(u);
  }

  // Merge consecutive tiny fragments into smoother natural sentences up to `cap`
  const merged: string[] = [];
  for (const unit of boundedUnits) {
    if (merged.length === 0) {
      merged.push(unit);
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev.length < 85 && prev.length + 1 + unit.length <= cap) {
      const needsPunct = !/[.!?।॥。！？,:;]$/.test(prev);
      merged[merged.length - 1] = `${prev}${needsPunct ? '.' : ''} ${unit}`;
    } else {
      merged.push(unit);
    }
  }

  return merged;
}

/**
 * Finds a real SpeechSynthesisVoice matching `targetLocale` or `langCode`.
 * Returns null if the browser/OS has no voice installed for that language
 * (preventing silent or English-accented fallback when Hybrid Cloud Audio should handle it).
 */
export function pickBestSpeechSynthesisVoice<
  T extends { lang?: string; name?: string; localService?: boolean },
>(voices: readonly T[], targetLocale: string, langCode: string): T | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const normLocale = String(targetLocale || '').trim().toLowerCase().replace('_', '-');
  const normCode = String(langCode || '').trim().toLowerCase().replace('_', '-');
  const baseCode = normCode.split('-')[0];
  if (!baseCode) return null;

  const matching = voices.filter((v) => {
    const vLang = String(v?.lang || '').trim().toLowerCase().replace('_', '-');
    if (!vLang) return false;
    if (normLocale && vLang === normLocale) return true;
    if (normCode && (vLang === normCode || vLang.startsWith(`${normCode}-`))) return true;
    return vLang === baseCode || vLang.startsWith(`${baseCode}-`);
  });

  if (matching.length === 0) return null;

  // Prefer exact locale match, then non-Microsoft fallback / Google voice / local service
  const exactLocale = matching.find(
    (v) => String(v.lang || '').trim().toLowerCase().replace('_', '-') === normLocale,
  );
  if (exactLocale) return exactLocale;

  const googleVoice = matching.find((v) => /google/i.test(String(v.name || '')));
  if (googleVoice) return googleVoice;

  return matching[0];
}

const DEFAULT_EXCLUDE_SELECTORS = [
  'nav',
  'footer',
  'script',
  'style',
  'noscript',
  'svg',
  'button',
  'select',
  'input',
  'textarea',
  'label',
  '[role="navigation"]',
  '[aria-hidden="true"]',
  '[hidden]',
  '.sr-only',
  '.sr-only-focus',
  '[data-no-listen="1"]',
  '[data-no-listen="true"]',
  '[data-svcoer-creator-lock="1"]',
  '.cms-share-bar',
];

function isElementVisibleForReading(el: Element): boolean {
  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') return true;
  let cur: Element | null = el;
  while (cur) {
    if (cur.hasAttribute('hidden') || cur.getAttribute('aria-hidden') === 'true') return false;
    const cs = window.getComputedStyle(cur);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') {
      return false;
    }
    cur = cur.parentElement;
  }
  return true;
}

export function extractMainMatterSegments(
  rootElement: Element | null,
  options?: { maxChars?: number; excludeSelectors?: string },
): string[] {
  if (!rootElement) return [];
  const maxChars = Math.max(500, Math.min(25000, Number(options?.maxChars || DEFAULT_TTS_CONFIG.maxChars)));

  const customExcludes = String(options?.excludeSelectors || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const combinedExcludes = [...DEFAULT_EXCLUDE_SELECTORS, ...customExcludes];

  const isExcluded = (el: Element): boolean => {
    for (const sel of combinedExcludes) {
      try {
        if (el.matches(sel) || el.closest(sel)) return true;
      } catch {
        // Ignore malformed custom CSS selector from settings
      }
    }
    return false;
  };

  // Prefer focused main article/disclosure container when a single <article> is present inside #main-content
  const singleArticle = rootElement.querySelectorAll('article');
  const primaryCandidate =
    rootElement.tagName === 'ARTICLE'
      ? rootElement
      : singleArticle.length === 1
        ? singleArticle[0]
        : rootElement;

  const blockSelector = 'h1, h2, h3, h4, h5, p, li, blockquote, figcaption, tr';
  const nodes = Array.from(primaryCandidate.querySelectorAll(blockSelector));
  const rawSegments: string[] = [];
  let totalChars = 0;

  for (const el of nodes) {
    if (totalChars >= maxChars) break;
    if (isExcluded(el)) continue;
    if (!isElementVisibleForReading(el)) continue;

    // Avoid duplicating nested block elements (e.g. <p> inside <li>, or <p> inside <td>)
    if (el.tagName === 'LI' && el.querySelector('p, h1, h2, h3, h4, ul, ol')) {
      continue;
    }
    if (el.tagName === 'TR') {
      const cells = Array.from(el.querySelectorAll('th, td'))
        .filter((cell) => !isExcluded(cell))
        .map((cell) => String(cell.textContent || '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
      const rowText = cells.join(', ');
      if (rowText.length < 2) continue;
      if (rawSegments[rawSegments.length - 1] === rowText) continue;
      rawSegments.push(rowText);
      totalChars += rowText.length;
      continue;
    }
    if (el.closest('td, th')) {
      // Already handled cleanly by its parent <tr>
      continue;
    }

    // Read visible text nodes inside `el`, skipping embedded controls (buttons, svgs, badges inside buttons)
    let buf = '';
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const parent = n.parentElement;
      if (!parent || isExcluded(parent)) continue;
      buf += (n.nodeValue || '') + ' ';
    }
    const clean = buf.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 2) continue;
    // Skip duplicate consecutive slides or ticker clones
    if (rawSegments[rawSegments.length - 1] === clean) continue;
    if (rawSegments.length > 0 && rawSegments.includes(clean) && clean.length < 60) continue;

    const remaining = maxChars - totalChars;
    const clipped = clean.length > remaining ? clean.slice(0, remaining) : clean;
    rawSegments.push(clipped);
    totalChars += clipped.length;
  }

  if (rawSegments.length === 0) {
    const fallbackText = String((primaryCandidate as HTMLElement).innerText || primaryCandidate.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxChars);
    if (fallbackText) rawSegments.push(fallbackText);
  }

  return rawSegments;
}
