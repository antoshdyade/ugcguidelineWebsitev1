import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/seedDatabase';
import {
  buildRevisionDiffRows,
  canPublishDirectly,
  CURRENT_SCHEMA_VERSION,
  DEFAULT_PORTAL_MENU_ITEMS,
  filterTenderNotices,
  isEntityShareable,
  isRecordPublished,
  migrateDatabaseInPlace,
  normalizeCreditsPageConfig,
  normalizeFooterConfig,
  normalizeHeaderConfig,
  queuePendingRevision,
} from './collegeFeaturesLogic';
import { canUserAccessResource, searchCmsContent } from './cmsLogic';
import { buildSitemapXml, DEFAULT_SEO_SETTINGS, resolveRouteSeo } from './securityAndSeoLogic';
import {
  hasLockedCreatorText,
  LOCKED_CREATOR_FULL_TEXT,
  LOCKED_CREATOR_NAME,
  LOCKED_CREATOR_PREFIX,
  verifyCreatorCreditConstants,
} from './creatorCreditLock';

test('canPublishDirectly allows only super_admin to bypass content moderation queue', () => {
  assert.equal(canPublishDirectly('super_admin'), true);
  assert.equal(canPublishDirectly('content_editor'), false);
  assert.equal(canPublishDirectly('department_admin'), false);
  assert.equal(canPublishDirectly('iqac_officer'), false);
  assert.equal(canPublishDirectly('exam_controller'), false);
  assert.equal(canPublishDirectly('specific_page_editor'), false);
  assert.equal(canPublishDirectly(null), false);
});

test('isRecordPublished validates both status and moderationStatus fields', () => {
  assert.equal(isRecordPublished({ status: 'published' }), true);
  assert.equal(isRecordPublished({}), true);
  assert.equal(isRecordPublished({ status: 'pending_approval' }), false);
  assert.equal(isRecordPublished({ status: 'rejected' }), false);
  assert.equal(isRecordPublished(null), false);

  assert.equal(isRecordPublished({ moderationStatus: 'published' }, 'moderationStatus'), true);
  assert.equal(isRecordPublished({ moderationStatus: 'pending_approval' }, 'moderationStatus'), false);
  assert.equal(isRecordPublished({ moderationStatus: 'rejected' }, 'moderationStatus'), false);
});

test('isEntityShareable respects isShareable and legacy showShareBar flags', () => {
  assert.equal(isEntityShareable(undefined), true);
  assert.equal(isEntityShareable({}), true);
  assert.equal(isEntityShareable({ isShareable: true }), true);
  assert.equal(isEntityShareable({ isShareable: false }), false);
  assert.equal(isEntityShareable({ showShareBar: false }), false);
  assert.equal(isEntityShareable({ isShareable: true, showShareBar: false }), false);
});

test('queuePendingRevision and buildRevisionDiffRows track create, update, and delete diffs cleanly', () => {
  const step1 = queuePendingRevision(undefined, {
    entityTable: 'pages',
    entityId: 101,
    actionType: 'create',
    entityTitle: 'New Autonomous Disclosure',
    currentSnapshot: null,
    proposedPayload: { title: 'New Autonomous Disclosure', slug: 'new-disclosure', isShareable: true },
    submittedByUserId: 2,
    submittedByName: 'Campus Editor',
    submittedByEmail: 'editor@campus.edu.in',
    submittedByRole: 'content_editor',
  });
  assert.equal(step1.revisions.length, 1);
  assert.equal(step1.created.id, 1);
  assert.equal(step1.created.status, 'pending_approval');

  const createDiffs = buildRevisionDiffRows(step1.created);
  assert.ok(createDiffs.every((d) => d.before === '— (New)' && d.changed));

  const step2 = queuePendingRevision(step1.revisions, {
    entityTable: 'conferences',
    entityId: 5,
    actionType: 'update',
    entityTitle: 'ICAEST 2026',
    currentSnapshot: { title: 'ICAEST 2026', venue: 'Old Hall', isShareable: true },
    proposedPayload: { title: 'ICAEST 2026', venue: 'Main Auditorium', isShareable: false },
    submittedByUserId: 3,
    submittedByName: 'CSE HoD',
    submittedByEmail: 'hod.cse@campus.edu.in',
    submittedByRole: 'department_admin',
  });
  assert.equal(step2.created.id, 2);
  const updateDiffs = buildRevisionDiffRows(step2.created);
  const titleRow = updateDiffs.find((r) => r.field === 'title');
  const venueRow = updateDiffs.find((r) => r.field === 'venue');
  const shareRow = updateDiffs.find((r) => r.field === 'isShareable');
  assert.equal(titleRow?.changed, false);
  assert.equal(venueRow?.changed, true);
  assert.equal(venueRow?.before, 'Old Hall');
  assert.equal(venueRow?.after, 'Main Auditorium');
  assert.equal(shareRow?.before, 'Yes');
  assert.equal(shareRow?.after, 'No');

  const deleteDiffs = buildRevisionDiffRows({
    actionType: 'delete',
    currentSnapshot: { title: 'Obsolete Notice' },
    proposedPayload: null,
  });
  assert.equal(deleteDiffs[0].after, '— (Delete)');
  assert.equal(deleteDiffs[0].changed, true);
});

test('migrateDatabaseInPlace initializes pendingContentRevisions and normalizes isShareable + status', () => {
  const seed = createSeedDatabase();
  const legacyDb = {
    ...structuredClone(seed),
    schemaVersion: 7,
    pendingContentRevisions: undefined,
    pages: seed.pages.slice(0, 2).map((p) => {
      const copy = { ...p };
      delete copy.isShareable;
      delete copy.status;
      return copy;
    }),
  };

  const { db, upgraded } = migrateDatabaseInPlace(legacyDb, seed);
  assert.equal(upgraded, true);
  assert.equal(db.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.ok(Array.isArray(db.pendingContentRevisions));
  assert.ok(db.pages.every((p) => typeof p.isShareable === 'boolean' && p.status === 'published'));
  assert.ok(db.departments.every((d) => typeof d.isShareable === 'boolean' && d.status === 'published'));
  assert.ok((db.conferences || []).every((c) => typeof c.isShareable === 'boolean' && c.status === 'published'));
});

test('resolveRouteSeo uses customizable shortCode/institutionName instead of hardcoded SVCOER and buildSitemapXml excludes unapproved records', () => {
  const seed = createSeedDatabase();
  const customSettings = {
    ...structuredClone(seed.settings),
    institutionName: 'Bharat Institute of Technology, Pune',
    shortCode: 'BITP',
  };
  const customSeo = {
    ...structuredClone(DEFAULT_SEO_SETTINGS),
    pageOverrides: [
      {
        id: 'ov-home',
        routePattern: '/',
        title: 'SVCOER — Welcome',
        description: 'Official SVCOER portal.',
        keywords: 'SVCOER, Engineering',
      },
    ],
  };

  const homeSeo = resolveRouteSeo(
    '/',
    'https://bitp.edu.in',
    customSettings,
    customSeo,
    seed.categories,
    seed.pages,
    seed.departments,
    seed.conferences || [],
  );
  assert.equal(homeSeo.title.includes('SVCOER'), false);
  assert.equal(homeSeo.title.includes('BITP'), true);
  assert.equal(homeSeo.description.includes('BITP'), true);
  assert.equal(homeSeo.keywords.includes('BITP'), true);

  const adminSeo = resolveRouteSeo(
    '/admin',
    'https://bitp.edu.in',
    customSettings,
    customSeo,
    seed.categories,
    seed.pages,
    seed.departments,
    seed.conferences || [],
  );
  assert.equal(adminSeo.title, 'BITP Admin Portal | Bharat Institute of Technology, Pune');
  assert.equal(adminSeo.robots, 'noindex, nofollow');

  const moderatedDb = structuredClone(seed);
  moderatedDb.pages[0].status = 'pending_approval';
  moderatedDb.departments[0].status = 'rejected';
  if (moderatedDb.conferences && moderatedDb.conferences[0]) {
    moderatedDb.conferences[0].status = 'pending_approval';
  }
  const xml = buildSitemapXml('https://bitp.edu.in', moderatedDb);
  assert.equal(xml.includes(`/page/${moderatedDb.pages[0].slug}`), false);
  assert.equal(xml.includes(`/department/${moderatedDb.departments[0].slug}`), false);
  if (moderatedDb.conferences && moderatedDb.conferences[0]) {
    assert.equal(xml.includes(`/conference/${moderatedDb.conferences[0].slug}`), false);
  }
});

test('Header, Footer, and Credits normalizers preserve explicit customization and intentionally cleared arrays', () => {
  const hdr = normalizeHeaderConfig({
    showTopUtilityBar: false,
    utilityTagline: 'Research & Innovation Hub',
    showSearchBar: false,
  });
  assert.equal(hdr.showTopUtilityBar, false);
  assert.equal(hdr.utilityTagline, 'Research & Innovation Hub');
  assert.equal(hdr.showSearchBar, false);
  assert.equal(hdr.showStatutoryBar, true);

  const ftr = normalizeFooterConfig({
    copyrightText: '© 2026 Custom Trust',
    bottomBarLinks: [],
    showCreatorCreditBar: false,
    creatorCreditLabel: 'Built by',
    creatorCreditName: 'Campus Tech Guild',
  });
  assert.equal(ftr.copyrightText, '© 2026 Custom Trust');
  assert.equal(ftr.bottomBarLinks.length, 0);
  assert.equal(ftr.showCreatorCreditBar, true);
  assert.equal(ftr.creatorCreditLabel, LOCKED_CREATOR_PREFIX);
  assert.equal(ftr.creatorCreditName, LOCKED_CREATOR_NAME);

  const cp = normalizeCreditsPageConfig({
    pageTitle: 'Engineering Team & Contributors',
    contributors: [],
    techStack: [{ name: 'Apache + PHP 8.2', category: 'Runtime', description: 'Production stack' }],
  });
  assert.equal(cp.pageTitle, 'Engineering Team & Contributors');
  assert.equal(cp.contributors.length, 0);
  assert.equal(cp.techStack.length, 1);
  assert.equal(cp.techStack[0].name, 'Apache + PHP 8.2');
});

test('migrateDatabaseInPlace upgrades pre-v11 databases with Header, Footer & Credits configs and /credits SEO + search work', () => {
  const seed = createSeedDatabase();
  const legacyDb = {
    ...structuredClone(seed),
    schemaVersion: 10,
    settings: {
      ...structuredClone(seed.settings),
      headerConfig: undefined,
      footerConfig: undefined,
      creditsPage: undefined,
    },
  };
  const { db, upgraded } = migrateDatabaseInPlace(legacyDb, seed);
  assert.equal(upgraded, true);
  assert.equal(db.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.ok(db.settings.headerConfig);
  assert.ok(db.settings.footerConfig);
  assert.ok((db.settings.creditsPage?.contributors.length || 0) >= 1);
  assert.ok((db.tenders?.items.length || 0) >= 1);
  assert.ok(DEFAULT_PORTAL_MENU_ITEMS.some((m) => m.url === '/tenders'));

  const devSeo = resolveRouteSeo(
    '/developer',
    'https://portal.example.edu.in',
    db.settings,
    DEFAULT_SEO_SETTINGS,
    db.categories,
    db.pages,
    db.departments,
    db.conferences || [],
  );
  assert.ok(devSeo.title.includes('Creators'));

  const xml = buildSitemapXml('https://portal.example.edu.in', db);
  assert.equal(xml.includes('https://portal.example.edu.in/credits'), true);
  assert.equal(xml.includes('https://portal.example.edu.in/tenders'), true);

  const searchHits = searchCmsContent('developer', db);
  assert.equal(searchHits.some((h) => h.url === '/credits'), true);
});

test('Tenders portal supports filtering, RBAC access control, SEO routing, and global search', () => {
  const seed = createSeedDatabase();
  const notices = seed.tenders?.items || [];
  assert.ok(notices.length >= 3);

  const filteredOpen = filterTenderNotices(notices, 'All', 'Open', '');
  assert.ok(filteredOpen.length >= 1);
  assert.ok(filteredOpen.every((t) => t.lifecycleStatus === 'Open'));

  const filteredRef = filterTenderNotices(notices, 'All', 'All', 'SVCOER/IT/2026-27/011');
  assert.equal(filteredRef.length, 1);
  assert.equal(filteredRef[0].lifecycleStatus, 'Corrigendum Issued');

  assert.equal(canUserAccessResource({ role: 'super_admin', isActive: true }, 'tenders'), true);
  assert.equal(canUserAccessResource({ role: 'content_editor', isActive: true }, 'tenders'), true);
  assert.equal(canUserAccessResource({ role: 'iqac_officer', isActive: true }, 'tenders'), true);
  assert.equal(canUserAccessResource({ role: 'department_admin', isActive: true }, 'tenders'), false);
  assert.equal(
    canUserAccessResource({ role: 'specific_page_editor', isActive: true, allowedModules: ['tenders'] }, 'tenders'),
    true,
  );

  const tenderSeo = resolveRouteSeo(
    '/tenders',
    'https://portal.example.edu.in',
    seed.settings,
    DEFAULT_SEO_SETTINGS,
    seed.categories,
    seed.pages,
    seed.departments,
    seed.conferences || [],
  );
  assert.ok(tenderSeo.title.toLowerCase().includes('tender'));

  const searchHits = searchCmsContent('5-Axis CNC', seed);
  assert.equal(searchHits.some((h) => h.type === 'tender' && h.url.startsWith('/tenders?ref=')), true);
});

test('Schema v13 upgrades legacy DBs with all 8 UG/PG/Ph.D./MBA/MCA departments and respects visibility in search and sitemap', () => {
  const seed = createSeedDatabase();
  assert.equal(seed.departments.length, 8);
  const expectedIntakes: Record<string, number> = {
    CSE: 180,
    ENTC: 120,
    MECH: 120,
    CIVIL: 120,
    ELEC: 60,
    ECS: 60,
    MBA: 60,
    MCA: 60,
  };
  for (const [code, intake] of Object.entries(expectedIntakes)) {
    const dept = seed.departments.find((d) => d.code === code);
    assert.ok(dept, `Expected seeded department ${code}`);
    assert.equal(dept.intakeCapacity, intake);
    assert.equal(dept.subPages.some((sp) => sp.pageType === 'pg_programme'), true);
    assert.equal(dept.subPages.some((sp) => sp.pageType === 'phd_programme'), true);
  }

  // Simulate pre-v13 database missing MBA/MCA, PG/PhD subpages, and postgraduate/phd directory pages
  const legacyDb = {
    ...seed,
    schemaVersion: 12,
    pages: seed.pages.filter((p) => p.slug !== 'postgraduate-programs' && p.slug !== 'phd-research-programs'),
    departments: seed.departments
      .filter((d) => d.code !== 'MBA' && d.code !== 'MCA')
      .map((d) => ({
        ...d,
        subPages: d.subPages.filter((sp) => sp.pageType !== 'pg_programme' && sp.pageType !== 'phd_programme'),
      })),
  };

  const { db: upgradedDb, upgraded } = migrateDatabaseInPlace(legacyDb, seed);
  assert.equal(upgraded, true);
  assert.equal(upgradedDb.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(upgradedDb.departments.length, 8);
  assert.ok(upgradedDb.departments.some((d) => d.code === 'MBA' && d.intakeCapacity === 60));
  assert.ok(upgradedDb.departments.some((d) => d.code === 'MCA' && d.intakeCapacity === 60));
  for (const dept of upgradedDb.departments) {
    assert.equal(dept.subPages.some((sp) => sp.pageType === 'pg_programme'), true);
    assert.equal(dept.subPages.some((sp) => sp.pageType === 'phd_programme'), true);
  }
  assert.ok(upgradedDb.pages.some((p) => p.slug === 'postgraduate-programs'));
  assert.ok(upgradedDb.pages.some((p) => p.slug === 'phd-research-programs'));

  // Hidden department exclusion in searchCmsContent and buildSitemapXml
  const mbaDept = upgradedDb.departments.find((d) => d.code === 'MBA')!;
  const cseDept = upgradedDb.departments.find((d) => d.code === 'CSE')!;
  const visibilityDb = {
    ...upgradedDb,
    departments: upgradedDb.departments.map((d) => (d.id === mbaDept.id ? { ...d, isPublished: false } : d)),
  };

  const xml = buildSitemapXml('https://portal.example.edu.in', visibilityDb);
  assert.equal(xml.includes(`/department/${cseDept.slug}`), true);
  assert.equal(xml.includes(`/department/${cseDept.slug}/mtech-cse`), true);
  assert.equal(xml.includes(`/department/${mbaDept.slug}`), false);

  const visibleHits = searchCmsContent('Computer Science', visibilityDb);
  assert.equal(visibleHits.some((h) => h.url.includes(`/department/${cseDept.slug}`)), true);

  const hiddenHits = searchCmsContent('Business Administration', visibilityDb);
  assert.equal(hiddenHits.some((h) => h.url.includes(`/department/${mbaDept.slug}`)), false);
});

test('Schema v14 backfills iqac-naac menu category, expanded Admissions micro-pages, and NAAC/IQAC portal pages with full visibility & moderation control', async () => {
  const { canUserAccessCategory } = await import('./cmsLogic');
  const seed = createSeedDatabase();

  // Simulate pre-v14 database without iqac-naac category or new Admissions/NAAC pages
  const legacyDb = {
    ...seed,
    schemaVersion: 13,
    categories: seed.categories.filter((c) => c.slug !== 'iqac-naac'),
    pages: seed.pages.filter((p) => p.categorySlug !== 'iqac-naac' && p.id < 404),
    events: seed.events.filter((e) => e.category !== 'Admission Notice' && e.category !== 'IQAC / NAAC'),
    documents: seed.documents.filter((d) => d.category !== 'Admissions & Prospectus' && d.category !== 'NAAC / AQAR / IQAC'),
  };

  const { db, upgraded } = migrateDatabaseInPlace(legacyDb, seed);
  assert.equal(upgraded, true);
  assert.equal(db.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.ok(db.categories.some((c) => c.slug === 'iqac-naac' && c.menuLocation === 'main'));
  assert.ok(db.pages.some((p) => p.slug === 'courses-offered-intake-codes'));
  assert.ok(db.pages.some((p) => p.slug === 'admission-news-notices'));
  assert.ok(db.pages.some((p) => p.slug === 'admission-history-trends'));
  assert.ok(db.pages.some((p) => p.slug === 'scholarships-financial-aid'));
  assert.ok(db.pages.some((p) => p.slug === 'naac-criteria-documents'));
  assert.ok(db.pages.some((p) => p.slug === 'aqar-reports'));
  assert.ok(db.pages.some((p) => p.slug === 'iqac-minutes-atr'));
  assert.ok(db.events.some((e) => e.category === 'Admission Notice'));
  assert.ok(db.events.some((e) => e.category === 'IQAC / NAAC'));
  assert.ok(db.documents.some((d) => d.category === 'Admissions & Prospectus'));
  assert.ok(db.documents.some((d) => d.category === 'NAAC / AQAR / IQAC'));

  // Hidden / pending pages must be excluded from sitemap and public search
  const moderatedDb = {
    ...db,
    pages: db.pages.map((p) =>
      p.slug === 'aqar-reports'
        ? { ...p, isPublished: false }
        : p.slug === 'admission-history-trends'
          ? { ...p, status: 'pending_approval' as const }
          : p,
    ),
  };
  const xml = buildSitemapXml('https://portal.example.edu.in', moderatedDb);
  assert.equal(xml.includes('/page/courses-offered-intake-codes'), true);
  assert.equal(xml.includes('/page/naac-criteria-documents'), true);
  assert.equal(xml.includes('/page/aqar-reports'), false);
  assert.equal(xml.includes('/page/admission-history-trends'), false);

  const hits = searchCmsContent('DTE Choice Codes', moderatedDb);
  assert.equal(hits.some((h) => h.url === '/page/courses-offered-intake-codes'), true);

  assert.equal(canUserAccessCategory({ role: 'iqac_officer', isActive: true, allowedCategories: [] }, 'iqac-naac'), true);
  assert.equal(canUserAccessCategory({ role: 'iqac_officer', isActive: true, allowedCategories: ['about-hei', 'iqac-naac'] }, 'iqac-naac'), true);
  assert.equal(canUserAccessCategory({ role: 'exam_controller', isActive: true }, 'iqac-naac'), false);
});

test('Hardcoded developer attribution constants and tamper checks enforce Antosh Madappa Dyade', () => {
  assert.equal(verifyCreatorCreditConstants(), true);
  assert.equal(LOCKED_CREATOR_PREFIX, 'Designed & Developed by');
  assert.equal(LOCKED_CREATOR_NAME, 'Antosh Madappa Dyade');
  assert.equal(LOCKED_CREATOR_FULL_TEXT, 'Designed & Developed by Antosh Madappa Dyade');
  assert.equal(hasLockedCreatorText('Designed & Developed by Antosh Madappa Dyade'), true);
  assert.equal(hasLockedCreatorText('  Designed   &   Developed   by   Antosh   Madappa   Dyade  '), true);
  assert.equal(hasLockedCreatorText('Designed & Developed by Someone Else'), false);
  assert.equal(hasLockedCreatorText('Antosh Madappa Dyade'), false);

  const seed = createSeedDatabase();
  const tamperedLegacy = structuredClone(seed);
  if (tamperedLegacy.settings.footerConfig) {
    tamperedLegacy.settings.footerConfig.showCreatorCreditBar = false;
    tamperedLegacy.settings.footerConfig.creatorCreditName = 'Campus Web & Software Engineering Team';
  }
  const { db, upgraded } = migrateDatabaseInPlace(tamperedLegacy, seed);
  assert.equal(upgraded, true);
  assert.equal(db.settings.footerConfig?.showCreatorCreditBar, true);
  assert.equal(db.settings.footerConfig?.creatorCreditLabel, 'Designed & Developed by');
  assert.equal(db.settings.footerConfig?.creatorCreditName, 'Antosh Madappa Dyade');
});

test('php-cms/database.sql seed rows satisfy all MySQL ENUM and VARCHAR constraints without truncation', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { buildMySqlDumpFromCmsDatabase } = await import('./sqlDumpGenerator');
  const sqlPath = path.resolve(process.cwd(), 'php-cms', 'database.sql');
  const sql = fs.readFileSync(sqlPath, 'utf-8');

  type ColConstraint = { cname: string; enumVals: string[] | null; varcharLen: number | null };
  const tables = new Map<string, ColConstraint[]>();
  const tblRe = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\)\s*ENGINE\s*=/gi;
  let tm: RegExpExecArray | null;
  while ((tm = tblRe.exec(sql)) !== null) {
    const cols: ColConstraint[] = [];
    for (const rawLine of tm[2].split('\n')) {
      const line = rawLine.trim().replace(/,$/, '');
      if (!line || /^(PRIMARY|UNIQUE|KEY|FULLTEXT|INDEX|CONSTRAINT)\b/i.test(line)) continue;
      const cm = line.match(/^([a-zA-Z0-9_]+)\s+(.+)$/);
      if (!cm) continue;
      const em = cm[2].match(/^ENUM\s*\(([^)]+)\)/i);
      const vm = cm[2].match(/^VARCHAR\s*\((\d+)\)/i);
      cols.push({
        cname: cm[1],
        enumVals: em ? [...em[1].matchAll(/'([^']*)'/g)].map((x) => x[1]) : null,
        varcharLen: vm ? Number(vm[1]) : null,
      });
    }
    tables.set(tm[1], cols);
  }

  const insRe = /INSERT\s+(?:IGNORE\s+)?INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*([\s\S]*?)(?:\s+ON\s+DUPLICATE\s+KEY\s+UPDATE[\s\S]*?)?;\s*(?=(?:--|INSERT|CREATE|UPDATE|ALTER|SET|$))/gi;
  let im: RegExpExecArray | null;
  while ((im = insRe.exec(sql)) !== null) {
    const tname = im[1];
    const colNames = im[2].split(',').map((s) => s.trim());
    const valsText = im[3];
    const tcols = tables.get(tname);
    assert.ok(tcols, `Missing CREATE TABLE definition for ${tname}`);

    let i = 0;
    while (i < valsText.length) {
      if (valsText[i] !== '(') {
        i += 1;
        continue;
      }
      i += 1;
      const fields: Array<{ type: 'str' | 'raw'; val: string }> = [];
      while (i < valsText.length) {
        while (i < valsText.length && /\s/.test(valsText[i])) i += 1;
        if (valsText[i] === "'") {
          i += 1;
          let s = '';
          while (i < valsText.length) {
            if (valsText[i] === '\\' && i + 1 < valsText.length) {
              s += valsText[i + 1];
              i += 2;
              continue;
            }
            if (valsText[i] === "'" && valsText[i + 1] === "'") {
              s += "'";
              i += 2;
              continue;
            }
            if (valsText[i] === "'") {
              i += 1;
              break;
            }
            s += valsText[i];
            i += 1;
          }
          fields.push({ type: 'str', val: s });
        } else {
          let tok = '';
          while (i < valsText.length && valsText[i] !== ',' && valsText[i] !== ')') {
            tok += valsText[i];
            i += 1;
          }
          fields.push({ type: 'raw', val: tok.trim() });
        }
        while (i < valsText.length && /\s/.test(valsText[i])) i += 1;
        if (valsText[i] === ',') {
          i += 1;
          continue;
        }
        if (valsText[i] === ')') {
          i += 1;
          break;
        }
      }
      assert.equal(fields.length, colNames.length, `Column count mismatch in ${tname}`);
      colNames.forEach((cn, idx) => {
        const f = fields[idx];
        const colDef = tcols!.find((c) => c.cname === cn);
        assert.ok(colDef, `Unknown column ${tname}.${cn}`);
        if (f.type === 'str') {
          if (colDef!.enumVals) {
            assert.ok(
              colDef!.enumVals.includes(f.val),
              `ENUM mismatch in ${tname}.${cn}: "${f.val}" not in [${colDef!.enumVals.join(', ')}]`,
            );
          }
          if (colDef!.varcharLen !== null) {
            assert.ok(
              f.val.length <= colDef!.varcharLen,
              `VARCHAR overflow in ${tname}.${cn}: len ${f.val.length} > ${colDef!.varcharLen}`,
            );
          }
        }
      });
    }
  }

  const dump = buildMySqlDumpFromCmsDatabase(createSeedDatabase());
  assert.ok(dump.includes("'Admission Notice'"));
  assert.ok(dump.includes("'IQAC / NAAC'"));
});





