import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/seedDatabase';
import {
  CURRENT_SCHEMA_VERSION,
  DEFAULT_PORTAL_MENU_ITEMS,
  DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG,
  filterPressCutouts,
  migrateDatabaseInPlace,
} from './collegeFeaturesLogic';
import {
  canUserAccessResource,
  searchCmsContent,
  validateExternalDocumentUrl,
} from './cmsLogic';
import {
  buildSitemapXml,
  DEFAULT_SEO_SETTINGS,
  resolveRouteSeo,
} from './securityAndSeoLogic';
import {
  buildMySqlDumpFromCmsDatabase,
  normalizeAssetUrlForPhpSql,
} from './sqlDumpGenerator';

test('Schema v16 upgrades legacy DB with pressCoverage module and More menu link non-destructively', () => {
  const seed = createSeedDatabase();
  assert.ok((seed.pressCoverage?.items.length || 0) >= 4);
  assert.ok(
    DEFAULT_PORTAL_MENU_ITEMS.some(
      (item) => item.url === '/press-coverage' && item.menuLocation === 'more',
    ),
  );

  // Pre-v16 DB without pressCoverage and without /press-coverage portal menu item
  const legacyDb = {
    ...structuredClone(seed),
    schemaVersion: 15,
    pressCoverage: undefined,
    settings: {
      ...structuredClone(seed.settings),
      portalMenuItems: (seed.settings.portalMenuItems || []).filter(
        (m) => m.url !== '/press-coverage',
      ),
    },
  };

  const { db, upgraded } = migrateDatabaseInPlace(legacyDb, seed);
  assert.equal(upgraded, true);
  assert.equal(db.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.ok(db.pressCoverage);
  assert.equal(
    db.pressCoverage?.config.heroTitle,
    DEFAULT_PRESS_COVERAGE_PORTAL_CONFIG.heroTitle,
  );
  assert.ok((db.pressCoverage?.items.length || 0) >= 4);
  assert.ok(
    (db.settings.portalMenuItems || []).some(
      (item) => item.url === '/press-coverage' && item.menuLocation === 'more',
    ),
  );

  // Existing custom pressCoverage items are preserved across re-migration
  const customDb = structuredClone(db);
  customDb.pressCoverage!.items = [
    {
      ...customDb.pressCoverage!.items[0],
      id: 99,
      title: 'Custom Institutional Press Clipping',
    },
  ];
  const { db: remigrated } = migrateDatabaseInPlace(customDb, seed);
  assert.equal(remigrated.pressCoverage?.items.length, 1);
  assert.equal(remigrated.pressCoverage?.items[0].title, 'Custom Institutional Press Clipping');
});

test('canUserAccessResource enforces RBAC on press_cutouts including explicit module assignment', () => {
  assert.equal(canUserAccessResource({ role: 'super_admin', isActive: true }, 'press_cutouts'), true);
  assert.equal(canUserAccessResource({ role: 'content_editor', isActive: true }, 'press_cutouts'), true);
  assert.equal(canUserAccessResource({ role: 'iqac_officer', isActive: true }, 'press_cutouts'), true);
  assert.equal(canUserAccessResource({ role: 'exam_controller', isActive: true }, 'press_cutouts'), false);
  assert.equal(canUserAccessResource({ role: 'department_admin', isActive: true }, 'press_cutouts'), false);
  assert.equal(canUserAccessResource({ role: 'specific_page_editor', isActive: true }, 'press_cutouts'), false);

  // Assigned user with explicit grant
  assert.equal(
    canUserAccessResource(
      { role: 'specific_page_editor', isActive: true, allowedModules: ['press_cutouts'] },
      'press_cutouts',
    ),
    true,
  );
  assert.equal(
    canUserAccessResource(
      { role: 'exam_controller', isActive: true, allowedModules: ['press_cutouts'] },
      'press_cutouts',
    ),
    true,
  );
  // Inactive user always denied even with explicit grant
  assert.equal(
    canUserAccessResource(
      { role: 'content_editor', isActive: false, allowedModules: ['press_cutouts'] },
      'press_cutouts',
    ),
    false,
  );
});

test('validateExternalDocumentUrl validates Google Drive / uploaded cutout paths and blocks unsafe schemes', () => {
  const gdrive = validateExternalDocumentUrl('https://drive.google.com/file/d/1AbCDefGhiJkLmNoPqRsTuVwXyZ/view?usp=sharing');
  assert.equal(gdrive.valid, true);

  const localUpload = validateExternalDocumentUrl('/uploads/newspaper-cutout-123.pdf');
  assert.equal(localUpload.valid, true);

  const localAsset = validateExternalDocumentUrl('/src/assets/images/press_cutout_naac_award_1796910761746.jpg');
  assert.equal(localAsset.valid, true);

  assert.equal(validateExternalDocumentUrl('javascript:alert(1)').valid, false);
  assert.equal(validateExternalDocumentUrl('data:text/html,<script>alert(1)</script>').valid, false);
  assert.equal(validateExternalDocumentUrl('vbscript:msgbox(1)').valid, false);
  assert.equal(validateExternalDocumentUrl('file:///etc/passwd').valid, false);
  assert.equal(validateExternalDocumentUrl('/uploads/../../etc/passwd').valid, false);
});

test('filterPressCutouts, searchCmsContent, SEO metadata, and sitemap handle pressCoverage and moderation state', () => {
  const seed = createSeedDatabase();
  const items = seed.pressCoverage?.items || [];
  assert.ok(items.length >= 4);

  const byPub = filterPressCutouts(items, 'All', 'Sakal', '', 'latest');
  assert.ok(byPub.length >= 1);
  assert.ok(byPub.every((item) => item.publicationName === 'Sakal'));

  const byQuery = filterPressCutouts(items, 'All', 'All', 'NAAC', 'latest');
  assert.ok(byQuery.length >= 1);

  const seo = resolveRouteSeo(
    '/press-coverage',
    'https://portal.example.edu.in',
    seed.settings,
    DEFAULT_SEO_SETTINGS,
    seed.categories,
    seed.pages,
    seed.departments,
    seed.conferences || [],
  );
  assert.ok(seo.title.toLowerCase().includes('newspaper cutouts'));

  // Prepare DB with 1 pending, 1 rejected, 1 hidden, and remaining published cutouts
  const moderatedDb = structuredClone(seed);
  const firstId = moderatedDb.pressCoverage!.items[0].id;
  moderatedDb.pressCoverage!.items[0].moderationStatus = 'pending_approval';
  moderatedDb.pressCoverage!.items[1].moderationStatus = 'rejected';
  moderatedDb.pressCoverage!.items[2].isPublished = false;

  const hits = searchCmsContent(moderatedDb.pressCoverage!.items[3].title.split(' ').slice(0, 2).join(' '), moderatedDb);
  assert.equal(hits.some((h) => h.type === 'press' && h.id === `press-${moderatedDb.pressCoverage!.items[3].id}`), true);

  const pendingHits = searchCmsContent(moderatedDb.pressCoverage!.items[0].title, moderatedDb);
  assert.equal(pendingHits.some((h) => h.id === `press-${firstId}`), false);

  const xml = buildSitemapXml('https://portal.example.edu.in', moderatedDb);
  assert.equal(xml.includes('https://portal.example.edu.in/press-coverage'), true);
});

test('buildMySqlDumpFromCmsDatabase includes press_cutouts schema, data rows, and KV configs cleanly', () => {
  const seed = createSeedDatabase();
  const sql = buildMySqlDumpFromCmsDatabase(seed, {
    sourceBaseUrl: 'https://temp-staging.example.in',
  });

  assert.equal(
    sql.includes('CREATE TABLE IF NOT EXISTS press_cutouts') ||
      sql.includes('CREATE TABLE IF NOT EXISTS `press_cutouts`'),
    true,
  );
  assert.equal(sql.includes('INSERT INTO `press_cutouts`'), true);
  assert.equal(sql.includes('press_coverage_portal_config'), true);
  assert.equal(sql.includes('press_cutouts_seeded_v1'), true);

  assert.equal(
    normalizeAssetUrlForPhpSql('/src/assets/images/press_cutout_naac_award_1796910761746.jpg'),
    'assets/images/press_naac_award.jpg',
  );
  assert.equal(
    normalizeAssetUrlForPhpSql('https://drive.google.com/file/d/1DemoFileId/view'),
    'https://drive.google.com/file/d/1DemoFileId/view',
  );
});
