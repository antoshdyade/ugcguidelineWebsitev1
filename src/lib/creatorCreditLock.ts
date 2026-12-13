// Immutable Developer Attribution & Anti-Tamper Verification Guard
// Any attempt to alter, remove, or hide the required footer attribution disables site execution.

const PREFIX_CODES = Object.freeze([
  68, 101, 115, 105, 103, 110, 101, 100, 32, 38, 32, 68, 101, 118, 101, 108, 111, 112, 101, 100, 32, 98, 121,
]);

const NAME_CODES = Object.freeze([
  65, 110, 116, 111, 115, 104, 32, 77, 97, 100, 97, 112, 112, 97, 32, 68, 121, 97, 100, 101,
]);

export const LOCKED_CREATOR_PREFIX = 'Designed & Developed by';
export const LOCKED_CREATOR_NAME = 'Antosh Madappa Dyade';
export const LOCKED_CREATOR_FULL_TEXT = `${LOCKED_CREATOR_PREFIX} ${LOCKED_CREATOR_NAME}`;
export const LOCKED_CREATOR_DOM_ATTR = 'data-svcoer-creator-lock';
export const LOCKED_CREATOR_DOM_ID = 'svcoer-creator-credit-lock';

function expectedCodeSum(codes: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < codes.length; i += 1) {
    sum += codes[i];
  }
  return sum;
}

export function verifyCreatorCreditConstants(): boolean {
  try {
    const decodedPrefix = String.fromCharCode(...PREFIX_CODES);
    const decodedName = String.fromCharCode(...NAME_CODES);
    if (decodedPrefix !== LOCKED_CREATOR_PREFIX) return false;
    if (decodedName !== LOCKED_CREATOR_NAME) return false;
    if (LOCKED_CREATOR_PREFIX.length !== 23 || expectedCodeSum(PREFIX_CODES) !== 2076) return false;
    if (LOCKED_CREATOR_NAME.length !== 20 || expectedCodeSum(NAME_CODES) !== 1864) return false;
    if (LOCKED_CREATOR_FULL_TEXT !== `${decodedPrefix} ${decodedName}`) return false;
    return true;
  } catch {
    return false;
  }
}

export function normalizeWhitespaceText(input: string | null | undefined): string {
  return String(input || '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasLockedCreatorText(text: string | null | undefined): boolean {
  const norm = normalizeWhitespaceText(text);
  const idxPrefix = norm.indexOf(LOCKED_CREATOR_PREFIX);
  if (idxPrefix === -1) return false;
  const idxName = norm.indexOf(LOCKED_CREATOR_NAME, idxPrefix + LOCKED_CREATOR_PREFIX.length);
  return idxName !== -1;
}

function parseRgbaColor(raw: string): { r: number; g: number; b: number; a: number } | null {
  const m = raw.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] === undefined ? 1 : Number(m[4]),
  };
}

export interface DomAttributionVerification {
  ok: boolean;
  reason?: string;
}

export function verifyDomAttributionElement(el: HTMLElement | null): DomAttributionVerification {
  if (!verifyCreatorCreditConstants()) {
    return { ok: false, reason: 'Attribution constant integrity check failed.' };
  }
  if (!el || !el.isConnected) {
    return { ok: false, reason: 'Required developer attribution element is missing from DOM.' };
  }
  if (el.getAttribute(LOCKED_CREATOR_DOM_ATTR) !== '1') {
    return { ok: false, reason: 'Developer attribution lock attribute was removed or altered.' };
  }

  const labelEl = el.querySelector('[data-svcoer-creator-text="1"]') as HTMLElement | null;
  const targetForText = labelEl || el;
  if (!hasLockedCreatorText(targetForText.textContent)) {
    return { ok: false, reason: 'Developer attribution text was altered.' };
  }

  if (typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return { ok: true };
  }

  // Walk element and all ancestors up to body to detect any CSS/attribute hiding
  let cur: HTMLElement | null = targetForText;
  let nearestOpaqueBg: { r: number; g: number; b: number; a: number } | null = null;
  while (cur) {
    if (cur.hasAttribute('hidden') || cur.getAttribute('aria-hidden') === 'true') {
      return { ok: false, reason: 'Developer attribution is hidden via HTML attributes.' };
    }
    const cs = window.getComputedStyle(cur);
    if (cs.display === 'none') {
      return { ok: false, reason: 'Developer attribution is hidden via display:none.' };
    }
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') {
      return { ok: false, reason: 'Developer attribution is hidden via visibility rules.' };
    }
    if (Number.parseFloat(cs.opacity || '1') < 0.5) {
      return { ok: false, reason: 'Developer attribution opacity was lowered below visibility threshold.' };
    }
    if (
      cs.clip === 'rect(0px, 0px, 0px, 0px)' ||
      cs.clipPath === 'inset(100%)' ||
      cs.clipPath === 'polygon(0px 0px, 0px 0px, 0px 0px)'
    ) {
      return { ok: false, reason: 'Developer attribution is clipped out of view.' };
    }
    if (!nearestOpaqueBg) {
      const bg = parseRgbaColor(cs.backgroundColor);
      if (bg && bg.a >= 0.75) {
        nearestOpaqueBg = bg;
      }
    }
    if (cur === document.body) break;
    cur = cur.parentElement;
  }

  const textStyle = window.getComputedStyle(targetForText);
  const fontSize = Number.parseFloat(textStyle.fontSize || '12');
  if (!Number.isFinite(fontSize) || fontSize < 8) {
    return { ok: false, reason: 'Developer attribution font size was collapsed.' };
  }

  const fg = parseRgbaColor(textStyle.color);
  if (fg && fg.a < 0.4) {
    return { ok: false, reason: 'Developer attribution text color is transparent.' };
  }
  if (fg && nearestOpaqueBg) {
    const colorDiff =
      Math.abs(fg.r - nearestOpaqueBg.r) +
      Math.abs(fg.g - nearestOpaqueBg.g) +
      Math.abs(fg.b - nearestOpaqueBg.b);
    if (colorDiff < 30) {
      return { ok: false, reason: 'Developer attribution text blends into background.' };
    }
  }

  const rect = targetForText.getBoundingClientRect();
  if (rect.width < 60 || rect.height < 8) {
    return { ok: false, reason: 'Developer attribution bounding box was collapsed or hidden.' };
  }

  return { ok: true };
}
