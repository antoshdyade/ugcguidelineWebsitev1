import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkTextsForTranslation,
  lookupStaticTranslation,
  normalizeSupportedLang,
  parseClients5BatchResponse,
  parseGoogleGtxSingleResponse,
  shouldTranslateText,
  splitLeadingTrailingWs,
  translateBatchViaUpstream,
} from './translatorLogic';

test('normalizeSupportedLang validates supported codes and defaults safely to en', () => {
  assert.equal(normalizeSupportedLang('hi'), 'hi');
  assert.equal(normalizeSupportedLang(' MR '), 'mr');
  assert.equal(normalizeSupportedLang('kn'), 'kn');
  assert.equal(normalizeSupportedLang('ta'), 'ta');
  assert.equal(normalizeSupportedLang('fr'), 'en');
  assert.equal(normalizeSupportedLang(undefined), 'en');
});

test('lookupStaticTranslation maps institutional nav and UI labels accurately', () => {
  assert.equal(lookupStaticTranslation('hi', 'Home'), 'मुख्य पृष्ठ');
  assert.equal(lookupStaticTranslation('mr', 'Home'), 'मुख्यपृष्ठ');
  assert.equal(lookupStaticTranslation('kn', 'Home'), 'ಮುಖಪುಟ');
  assert.equal(lookupStaticTranslation('ta', 'Home'), 'முகப்பு');
  assert.equal(lookupStaticTranslation('mr', 'admissions & fee'), 'प्रवेश व शुल्क');
  assert.equal(lookupStaticTranslation('hi', 'IQAC / NAAC'), 'आईक्यूएसी / नैक');
});

test('shouldTranslateText skips controls, numbers, emails, URLs, and non-Latin text', () => {
  assert.equal(shouldTranslateText('A+'), false);
  assert.equal(shouldTranslateText('A-'), false);
  assert.equal(shouldTranslateText('06220'), false);
  assert.equal(shouldTranslateText('91.1%'), false);
  assert.equal(shouldTranslateText('info@coe.sveri.ac.in'), false);
  assert.equal(shouldTranslateText('https://coe.sveri.ac.in/naac'), false);
  assert.equal(shouldTranslateText('प्रवेश व शुल्क'), false);
  assert.equal(shouldTranslateText('Computer Science & Engineering'), true);
});

test('splitLeadingTrailingWs preserves outer whitespace', () => {
  assert.deepEqual(splitLeadingTrailingWs('  Latest Notices \n'), {
    lead: '  ',
    core: 'Latest Notices',
    trail: ' \n',
  });
});

test('chunkTextsForTranslation respects maxItems and URL byte budget', () => {
  const items = Array.from({ length: 12 }, (_, i) => `Department Notice Item Number ${i + 1}`);
  const chunks = chunkTextsForTranslation(items, 5, 220);
  assert.ok(chunks.length >= 3);
  assert.deepEqual(chunks.flat(), items);
});

test('parseClients5BatchResponse and parseGoogleGtxSingleResponse handle upstream shapes', () => {
  assert.deepEqual(parseClients5BatchResponse(['प्रवेश खुला'], 1), ['प्रवेश खुला']);
  assert.deepEqual(parseClients5BatchResponse([['प्रवेश खुला', 'en']], 1), ['प्रवेश खुला']);
  assert.deepEqual(parseClients5BatchResponse(['अ', 'ब'], 2), ['अ', 'ब']);
  assert.equal(
    parseGoogleGtxSingleResponse([[['पहला वाक्य। ', 'First sentence. '], ['दूसरा वाक्य।', 'Second sentence.']]]),
    'पहला वाक्य। दूसरा वाक्य।',
  );
});

test('translateBatchViaUpstream resolves glossary hits, batches upstream, and falls back gracefully', async () => {
  const mockFetch: typeof fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('clients5.google.com')) {
      return new Response(JSON.stringify(['संगणक विज्ञान विभाग']), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error('Unexpected fetch');
  }) as typeof fetch;

  const res = await translateBatchViaUpstream(
    'hi',
    ['Home', 'Department of Computer Science'],
    mockFetch,
  );
  assert.equal(res.translations['Home'], 'मुख्य पृष्ठ');
  assert.equal(res.translations['Department of Computer Science'], 'संगणक विज्ञान विभाग');
  assert.equal(res.liveTranslatedCount, 1);

  const offlineFetch: typeof fetch = (async () => {
    throw new Error('Network offline');
  }) as typeof fetch;

  const offlineRes = await translateBatchViaUpstream(
    'mr',
    ['Home', 'Unseen Institutional Paragraph'],
    offlineFetch,
  );
  assert.equal(offlineRes.translations['Home'], 'मुख्यपृष्ठ');
  assert.equal(offlineRes.translations['Unseen Institutional Paragraph'], 'Unseen Institutional Paragraph');
  assert.equal(offlineRes.fallbackCount, 1);
});

import {
  DEFAULT_LANGUAGES,
  getSpeechLangForCode,
  isValidLanguageCode,
  normalizeLanguages,
  resolveLanguageInput,
} from './translatorLogic';

test('normalizeLanguages protects en as immutable active base and validates custom language entries', () => {
  assert.equal(isValidLanguageCode('gu'), true);
  assert.equal(isValidLanguageCode('zh-cn'), true);
  assert.equal(isValidLanguageCode('bad code!'), false);

  const normalized = normalizeLanguages([
    { code: 'gu', label: 'ગુજરાતી', englishName: 'Gujarati', speechLang: 'gu-IN', isActive: true, sortOrder: 2 },
    { code: 'en', label: 'English', englishName: 'English', speechLang: 'en-IN', isActive: false, sortOrder: 99 },
    { code: 'fr', label: 'Français', englishName: 'French', speechLang: 'fr-FR', isActive: false, sortOrder: 3 },
    { code: 'gu', label: 'Duplicate Gujarati', speechLang: 'gu-IN', isActive: true, sortOrder: 4 },
  ]);

  assert.equal(normalized[0].code, 'en');
  assert.equal(normalized[0].isActive, true);
  assert.equal(normalized.filter((l) => l.code === 'gu').length, 1);
  assert.equal(normalized.find((l) => l.code === 'fr')?.isActive, false);
  assert.equal(normalizeLanguages(undefined).length, DEFAULT_LANGUAGES.length);
});

test('normalizeSupportedLang and getSpeechLangForCode respect active admin-configured languages', () => {
  const configured = normalizeLanguages([
    ...DEFAULT_LANGUAGES,
    { code: 'gu', label: 'ગુજરાતી', englishName: 'Gujarati', speechLang: 'gu-IN', isActive: true, sortOrder: 6 },
    { code: 'fr', label: 'Français', englishName: 'French', speechLang: 'fr-FR', isActive: false, sortOrder: 7 },
  ]);

  assert.equal(normalizeSupportedLang('gu', configured), 'gu');
  assert.equal(normalizeSupportedLang('fr', configured), 'en');
  assert.equal(getSpeechLangForCode('gu', configured), 'gu-IN');
  assert.equal(getSpeechLangForCode('zh-cn'), 'zh-CN');
});

test('resolveLanguageInput resolves language names and codes including Sanskrit (sa)', () => {
  const byName = resolveLanguageInput('Sanskrit');
  assert.ok(byName);
  assert.equal(byName.code, 'sa');
  assert.equal(byName.label, 'संस्कृतम्');
  assert.equal(byName.englishName, 'Sanskrit');
  assert.equal(byName.speechLang, 'sa-IN');

  const byNative = resolveLanguageInput('संस्कृतम्');
  assert.ok(byNative);
  assert.equal(byNative.code, 'sa');

  const byCode = resolveLanguageInput(' SA ');
  assert.ok(byCode);
  assert.equal(byCode.code, 'sa');
  assert.equal(byCode.label, 'संस्कृतम्');

  const configured = normalizeLanguages([
    ...DEFAULT_LANGUAGES,
    { code: 'Sanskrit', label: '', speechLang: '', isActive: true, sortOrder: 6 },
  ]);
  assert.equal(normalizeSupportedLang('sa', configured), 'sa');
  assert.equal(normalizeSupportedLang('Sanskrit', configured), 'sa');
  assert.equal(lookupStaticTranslation('sa', 'Home'), 'मुख्यपृष्ठम्');
  assert.equal(lookupStaticTranslation('sa', 'Academics'), 'शैक्षणिकम्');
});

