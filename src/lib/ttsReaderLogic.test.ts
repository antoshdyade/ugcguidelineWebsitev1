import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_TTS_CONFIG,
  normalizeTtsConfig,
  pickBestSpeechSynthesisVoice,
  resolveSpeechLocale,
  resolveTtsUpstreamLang,
  splitTextIntoSpeechChunks,
} from './ttsReaderLogic';
import { createSeedDatabase } from '../data/seedDatabase';
import { buildMySqlDumpFromCmsDatabase } from './sqlDumpGenerator';

test('normalizeTtsConfig applies defaults, validates engineMode, and clamps bounds safely', () => {
  assert.deepEqual(normalizeTtsConfig(undefined), DEFAULT_TTS_CONFIG);

  const normalized = normalizeTtsConfig({
    enabled: false,
    showFloatingBar: false,
    engineMode: 'invalid_mode' as unknown as 'hybrid',
    defaultRate: 4.5,
    defaultPitch: 0.1,
    defaultVolume: 2.5,
    maxChars: 999999,
    autoTranslateBeforeSpeak: false,
    buttonLabel: '  Read Page  ',
    excludeSelectors: '  .ads, .ticker  ',
  });

  assert.equal(normalized.enabled, false);
  assert.equal(normalized.showFloatingBar, false);
  assert.equal(normalized.engineMode, 'hybrid');
  assert.equal(normalized.defaultRate, 2.0);
  assert.equal(normalized.defaultPitch, 0.5);
  assert.equal(normalized.defaultVolume, 1.0);
  assert.equal(normalized.maxChars, 25000);
  assert.equal(normalized.autoTranslateBeforeSpeak, false);
  assert.equal(normalized.buttonLabel, 'Read Page');
  assert.equal(normalized.excludeSelectors, '.ads, .ticker');
});

test('resolveTtsUpstreamLang maps regional, CJK, and Sanskrit codes properly', () => {
  assert.equal(resolveTtsUpstreamLang('en'), 'en');
  assert.equal(resolveTtsUpstreamLang('mr'), 'mr');
  assert.equal(resolveTtsUpstreamLang('kn'), 'kn');
  assert.equal(resolveTtsUpstreamLang('hi'), 'hi');
  assert.equal(resolveTtsUpstreamLang('ta'), 'ta');
  assert.equal(resolveTtsUpstreamLang('sa'), 'hi');
  assert.equal(resolveTtsUpstreamLang('sa-in'), 'hi');
  assert.equal(resolveTtsUpstreamLang('zh-cn'), 'zh-CN');
  assert.equal(resolveTtsUpstreamLang('zh-tw'), 'zh-TW');
  assert.equal(resolveTtsUpstreamLang(''), 'en');
});

test('resolveSpeechLocale resolves canonical locales from configured languages', () => {
  assert.equal(resolveSpeechLocale('en'), 'en-IN');
  assert.equal(resolveSpeechLocale('mr'), 'mr-IN');
  assert.equal(resolveSpeechLocale('kn'), 'kn-IN');
  assert.equal(resolveSpeechLocale('hi'), 'hi-IN');
  assert.equal(resolveSpeechLocale('ta'), 'ta-IN');
  assert.equal(resolveSpeechLocale('sa'), 'sa-IN');
});

test('splitTextIntoSpeechChunks splits English, Devanagari danda, and long paragraphs cleanly', () => {
  const devanagariText =
    'श्री विठ्ठल एज्युकेशन अँड रिसर्च इन्स्टिट्यूट अभियांत्रिकी महाविद्यालय पंढरपूर येथे स्वागत आहे। सर्व विभागांमध्ये संशोधन आणि नवोपक्रम उपक्रम सुरू आहेत॥ प्रवेश प्रक्रिया सुरू आहे.';
  const devChunks = splitTextIntoSpeechChunks(devanagariText, 120);
  assert.ok(devChunks.length >= 2);
  for (const chunk of devChunks) {
    assert.ok(chunk.length <= 120, `Chunk exceeded 120 chars: ${chunk.length}`);
  }

  const longParagraph =
    'Artificial Intelligence, Data Science, Renewable Energy Systems, Sustainable Civil Engineering, ' +
    'VLSI Embedded Microelectronics, Autonomous Robotics, Smart Agriculture Sensors, Cloud Native Infrastructure, ' +
    'and Rural Water Conservation Projects are actively developed by undergraduate and postgraduate engineering scholars.';
  const chunks = splitTextIntoSpeechChunks(longParagraph, 140);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 140, `Chunk exceeded 140 chars: ${chunk.length}`);
  }

  assert.deepEqual(splitTextIntoSpeechChunks('   \n  '), []);
});

test('pickBestSpeechSynthesisVoice matches exact locale or returns null when language voice is absent', () => {
  const englishOnlyVoices = [
    { lang: 'en-US', name: 'Samantha' },
    { lang: 'en-GB', name: 'Daniel' },
  ];
  assert.equal(pickBestSpeechSynthesisVoice(englishOnlyVoices, 'mr-IN', 'mr'), null);
  assert.equal(pickBestSpeechSynthesisVoice(englishOnlyVoices, 'kn-IN', 'kn'), null);
  assert.ok(pickBestSpeechSynthesisVoice(englishOnlyVoices, 'en-IN', 'en'));

  const multiVoices = [
    { lang: 'en-US', name: 'English US' },
    { lang: 'hi-IN', name: 'Microsoft Hemant' },
    { lang: 'hi-IN', name: 'Google हिन्दी' },
    { lang: 'mr-IN', name: 'Google मराठी' },
  ];
  const hiPick = pickBestSpeechSynthesisVoice(multiVoices, 'hi-IN', 'hi');
  assert.equal(hiPick?.lang, 'hi-IN');
  const mrPick = pickBestSpeechSynthesisVoice(multiVoices, 'mr-IN', 'mr');
  assert.equal(mrPick?.name, 'Google मराठी');
});

test('SQL dump generator and PHP CMS files maintain full Listen TTS parity and valid structure', () => {
  const seed = createSeedDatabase();
  assert.ok(seed.settings.ttsConfig);
  const dump = buildMySqlDumpFromCmsDatabase(seed);
  assert.ok(dump.includes("'tts_config'"));
  assert.ok(dump.includes("'tts_config_v20_seeded'"));

  const root = process.cwd();
  const phpSqlPath = path.join(root, 'php-cms', 'database.sql');
  const phpSql = fs.readFileSync(phpSqlPath, 'utf8');
  assert.ok(phpSql.includes("'tts_config'"));
  assert.ok(phpSql.includes("'tts_config_v20_seeded'"));

  const phpTtsPath = path.join(root, 'php-cms', 'tts.php');
  const phpTts = fs.readFileSync(phpTtsPath, 'utf8');
  assert.ok(phpTts.includes('svcoerResolvePhpTtsUpstreamLang'));
  assert.ok(phpTts.includes("if ($clean === 'sa' || str_starts_with($clean, 'sa-')) return 'hi';"));

  const phpFilesToCheck = [
    path.join(root, 'php-cms', 'tts.php'),
    path.join(root, 'php-cms', 'includes', 'auth.php'),
    path.join(root, 'php-cms', 'includes', 'moderation_helper.php'),
    path.join(root, 'php-cms', 'includes', 'header.php'),
    path.join(root, 'php-cms', 'admin', 'site_settings.php'),
  ];
  for (const file of phpFilesToCheck) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(content.includes('<?php'), `Missing PHP open tag in ${file}`);
    // Verify JS/PHP files have valid TTS hook identifiers present
    if (file.endsWith('header.php')) {
      assert.ok(content.includes('SVCOER_TTS_CONFIG'));
      assert.ok(content.includes('a11y-listen-btn'));
    }
    if (file.endsWith('site_settings.php')) {
      assert.ok(content.includes('save_tts_config'));
      assert.ok(content.includes('tts_engine_mode'));
    }
  }
});
