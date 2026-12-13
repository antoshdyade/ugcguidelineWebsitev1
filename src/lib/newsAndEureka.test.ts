import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/seedDatabase';
import { canUserAccessResource, searchCmsContent } from './cmsLogic';
import {
  migrateDatabaseInPlace,
  partitionHeaderMenus,
  filterNewsArticles,
  filterEurekaPosts,
  evaluateEurekaCommentSpam,
  sanitizePublicEurekaComments,
} from './collegeFeaturesLogic';
import { countDatabaseEntities } from './backupLogic';
import { buildMySqlDumpFromCmsDatabase } from './sqlDumpGenerator';
import { buildSitemapXml, resolveRouteSeo, DEFAULT_SEO_SETTINGS } from './securityAndSeoLogic';
import type { CmsDatabase } from '../types/cms';

function cloneSeed(): CmsDatabase {
  return JSON.parse(JSON.stringify(createSeedDatabase())) as CmsDatabase;
}

test('schema v17 migration seeds News Articles & Eureka More Portal menu items safely', () => {
  const seed = cloneSeed();
  const legacy = cloneSeed();
  legacy.schemaVersion = 15;
  legacy.newsArticles = undefined;
  legacy.eureka = undefined;
  legacy.settings.portalMenuItems = (legacy.settings.portalMenuItems || []).filter(
    (m) => m.url !== '/news-articles' && m.url !== '/eureka',
  );

  const { db: migrated, upgraded } = migrateDatabaseInPlace(legacy, seed);
  assert.equal(upgraded, true);
  assert.ok((migrated.schemaVersion ?? 0) >= 17);
  assert.ok(Array.isArray(migrated.newsArticles?.items) && migrated.newsArticles!.items.length >= 2);
  assert.ok(Array.isArray(migrated.eureka?.posts) && migrated.eureka!.posts.length >= 2);
  assert.ok(Array.isArray(migrated.eureka?.comments) && migrated.eureka!.comments.length >= 1);

  const nav = partitionHeaderMenus(migrated.categories, migrated.settings.portalMenuItems);
  const moreUrls = nav.morePortalLinks.map((m) => m.url);
  assert.ok(moreUrls.includes('/news-articles'), 'Expected /news-articles in More menu links');
  assert.ok(moreUrls.includes('/eureka'), 'Expected /eureka in More menu links');
});

test('RBAC scopes department_admin strictly to assigned department for Eureka and grants news_articles appropriately', () => {
  const hodCse = {
    id: 10,
    email: 'hod.cse@svcoer.edu.in',
    role: 'department_admin' as const,
    assignedDepartmentId: 1,
    allowedDepartmentIds: [1],
    allowedModules: [],
    isActive: true,
  };
  assert.equal(canUserAccessResource(hodCse, 'eureka', 1), true);
  assert.equal(canUserAccessResource(hodCse, 'eureka', 2), false);
  assert.equal(canUserAccessResource(hodCse, 'news_articles'), false);

  const contentEditor = {
    id: 2,
    email: 'pro@svcoer.edu.in',
    role: 'content_editor' as const,
    isActive: true,
  };
  assert.equal(canUserAccessResource(contentEditor, 'news_articles'), true);
  assert.equal(canUserAccessResource(contentEditor, 'eureka', 2), true);

  const customNewsUser = {
    id: 99,
    email: 'news@svcoer.edu.in',
    role: 'specific_page_editor' as const,
    allowedModules: ['news_articles' as const],
    isActive: true,
  };
  assert.equal(canUserAccessResource(customNewsUser, 'news_articles'), true);
  assert.equal(canUserAccessResource(customNewsUser, 'eureka', 1), false);
});

test('evaluateEurekaCommentSpam blocks bots, XSS, link floods, spam keywords, rapid submits, and duplicates while allowing clean peer feedback', () => {
  // 1. Honeypot
  const hp = evaluateEurekaCommentSpam({
    authorName: 'Bot User',
    authorEmail: 'bot@example.com',
    commentBody: 'This is a normal looking message trying to bypass validation.',
    honeypot: 'http://spam.example.com',
    elapsedMs: 5000,
  });
  assert.equal(hp.isSpam, true);
  assert.equal(hp.allowed, false);

  // 2. Rapid dwell (<2000ms)
  const fast = evaluateEurekaCommentSpam({
    authorName: 'Fast Bot',
    authorEmail: 'fast@example.com',
    commentBody: 'Quick automated comment posting test message here.',
    elapsedMs: 900,
  });
  assert.equal(fast.isSpam, true);
  assert.equal(fast.allowed, false);

  // 3. Script/HTML XSS
  const xss = evaluateEurekaCommentSpam({
    authorName: 'Attacker',
    authorEmail: 'attacker@example.com',
    commentBody: 'Great initiative <script>alert(1)</script> from your lab.',
    elapsedMs: 5000,
  });
  assert.equal(xss.isSpam, true);
  assert.equal(xss.allowed, false);

  // 4. Multi-URL flood
  const links = evaluateEurekaCommentSpam({
    authorName: 'Linker',
    authorEmail: 'linker@example.com',
    commentBody: 'Check https://a.example.com and also visit https://b.example.com for deals.',
    elapsedMs: 5000,
  });
  assert.equal(links.isSpam, true);
  assert.equal(links.allowed, false);

  // 5. Promotional keyword
  const promo = evaluateEurekaCommentSpam({
    authorName: 'Promo',
    authorEmail: 'promo@example.com',
    commentBody: 'Join our best crypto giveaway and win big rewards right now!',
    elapsedMs: 5000,
  });
  assert.equal(promo.isSpam, true);
  assert.equal(promo.allowed, false);

  // 6. Repetition flood
  const rep = evaluateEurekaCommentSpam({
    authorName: 'Flooder',
    authorEmail: 'flooder@example.com',
    commentBody: 'Awesomeaaaaaaaaaaaa project by your engineering department!',
    elapsedMs: 5000,
  });
  assert.equal(rep.isSpam, true);
  assert.equal(rep.allowed, false);

  // 7. Duplicate body
  const dup = evaluateEurekaCommentSpam({
    authorName: 'Student Two',
    authorEmail: 'student2@svcoer.edu.in',
    commentBody: 'Very useful flipped classroom rubric for second-year labs.',
    elapsedMs: 5000,
    recentBodies: ['  very useful   flipped classroom rubric for second-year labs. '],
  });
  assert.equal(dup.isSpam, true);
  assert.equal(dup.allowed, false);

  // 8. Valid constructive comment
  const ok = evaluateEurekaCommentSpam({
    authorName: 'Prof. Anjali Kulkarni',
    authorEmail: 'anjali@svcoer.edu.in',
    commentBody: 'The three-tier lab rubric significantly improved our outcome attainment scores this semester.',
    honeypot: '',
    elapsedMs: 8500,
    recentBodies: ['Another completely different comment.'],
  });
  assert.equal(ok.isSpam, false);
  assert.equal(ok.allowed, true);
});

test('sanitizePublicEurekaComments strips authorEmail and submittedIp and only leaks safe public fields', () => {
  const db = cloneSeed();
  const sanitized = sanitizePublicEurekaComments(db.eureka?.comments);
  assert.ok(sanitized.length >= 1);
  for (const row of sanitized) {
    assert.equal('authorEmail' in row, false, 'authorEmail must not be exposed publicly');
    assert.equal('submittedIp' in row, false, 'submittedIp must not be exposed publicly');
    assert.equal(row.status, 'approved');
  }
});

test('filterNewsArticles, filterEurekaPosts, searchCmsContent, SEO, and MySQL dump include News Articles & Eureka', () => {
  const db = cloneSeed();

  const allArticles = filterNewsArticles(db.newsArticles?.items || [], 'All', 'All', '');
  assert.ok(allArticles.length >= 2);

  const csePosts = filterEurekaPosts(db.eureka?.posts || [], 'CSE', 'All', '');
  assert.ok(csePosts.length >= 1);
  assert.ok(csePosts.every((p) => p.departmentCode === 'CSE'));

  const newsTitleQuery = allArticles[0]?.title || 'Curriculum Conclave';
  const newsSearch = searchCmsContent(newsTitleQuery, db);
  assert.ok(newsSearch.some((r) => r.type === 'news' && r.url.startsWith('/news-articles')));

  const eurekaQuery = csePosts[0]?.title || 'Pedagogy';
  const eurekaSearch = searchCmsContent(eurekaQuery, db);
  assert.ok(eurekaSearch.some((r) => r.type === 'eureka' && r.url.startsWith('/eureka')));

  const newsSeo = resolveRouteSeo(
    '/news-articles',
    'https://coe.sveri.ac.in',
    db.settings,
    db.seo || DEFAULT_SEO_SETTINGS,
    db.categories,
    db.pages,
    db.departments,
    db.conferences || [],
  );
  assert.ok(newsSeo.title.length > 5);
  const eurekaSeo = resolveRouteSeo(
    '/eureka',
    'https://coe.sveri.ac.in',
    db.settings,
    db.seo || DEFAULT_SEO_SETTINGS,
    db.categories,
    db.pages,
    db.departments,
    db.conferences || [],
  );
  assert.ok(eurekaSeo.title.length > 5);

  const sitemap = buildSitemapXml('https://coe.sveri.ac.in', db);
  assert.ok(sitemap.includes('https://coe.sveri.ac.in/news-articles'));
  assert.ok(sitemap.includes('https://coe.sveri.ac.in/eureka'));

  const counts = countDatabaseEntities(db);
  assert.ok(counts.newsArticles >= 2);
  assert.ok(counts.eureka >= 3);

  const sql = buildMySqlDumpFromCmsDatabase(db, {
    targetDomainUrl: 'https://coe.sveri.ac.in',
    sourceBaseUrl: 'http://localhost:3000',
  });
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS news_articles'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS eureka_posts'));
  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS eureka_comments'));
  assert.ok(sql.includes('news_articles_portal_config'));
  assert.ok(sql.includes('eureka_portal_config'));
});
