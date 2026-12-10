import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildZipBuffer,
  parseZipBuffer,
  sanitizeZipEntryPath,
} from './zipArchive';
import {
  makeSelfHostedAssetUrlsRelative,
  rewriteDomainUrlsInString,
  rewriteDomainUrlsInValue,
  validateSafeRestoreAssetPath,
} from './backupLogic';
import {
  buildMySqlDumpFromCmsDatabase,
  sqlEscapeValue,
} from './sqlDumpGenerator';
import { createSeedDatabase } from '../data/seedDatabase';
import {
  filterAlumniJobs,
  filterAlumniProfiles,
  validateAlumniJobInput,
  validateAlumniRegistrationInput,
} from './alumniLogic';
import { canUserAccessResource } from './cmsLogic';
import type { AlumniJob, AlumniProfile } from '../types/cms';

test('zipArchive buildZipBuffer and parseZipBuffer round-trip text and binary entries', () => {
  const binary = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0x00, 0x42]);
  const text = Buffer.from(JSON.stringify({ ok: true, portal: 'SVCOER Alumni & CMS' }), 'utf8');

  const zipBuf = buildZipBuffer([
    { name: 'migration-manifest.json', data: text },
    { name: 'media/uploads/photo.png', data: binary },
  ]);

  const parsed = parseZipBuffer(zipBuf);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'migration-manifest.json');
  assert.equal(parsed[0].data.toString('utf8'), text.toString('utf8'));
  assert.equal(parsed[1].name, 'media/uploads/photo.png');
  assert.deepEqual(parsed[1].data, binary);
});

test('zipArchive sanitizeZipEntryPath rejects path traversal and null bytes', () => {
  assert.equal(sanitizeZipEntryPath('../../etc/passwd'), null);
  assert.equal(sanitizeZipEntryPath('uploads/../secret.php'), null);
  assert.equal(sanitizeZipEntryPath('bad\0file.txt'), null);
  assert.equal(sanitizeZipEntryPath('/media/uploads/ok.jpg'), 'media/uploads/ok.jpg');
});

test('rewriteDomainUrlsInValue updates domain origins across nested HTML and JSON without corrupting relative paths', () => {
  const input = {
    heroHtml: '<p>Visit <a href="https://old.college.edu/svcoer/alumni">Alumni</a></p>',
    logoUrl: '/uploads/logo.png',
    externalMirror: 'https://old.college.edu/svcoer/uploads/prospectus.pdf',
  };
  const rewritten = rewriteDomainUrlsInValue(
    input,
    'https://old.college.edu/svcoer/',
    'https://new.sveri.ac.in',
  );
  assert.equal(
    rewritten.heroHtml,
    '<p>Visit <a href="https://new.sveri.ac.in/alumni">Alumni</a></p>',
  );
  assert.equal(rewritten.logoUrl, '/uploads/logo.png');
  assert.equal(rewritten.externalMirror, 'https://new.sveri.ac.in/uploads/prospectus.pdf');
});

test('validateSafeRestoreAssetPath blocks executable uploads and traversal', () => {
  assert.equal(validateSafeRestoreAssetPath('media/uploads/shell.php').safe, false);
  assert.equal(validateSafeRestoreAssetPath('media/uploads/shell.php.jpg').safe, false);
  assert.equal(validateSafeRestoreAssetPath('media/uploads/../etc/passwd').safe, false);
  assert.equal(validateSafeRestoreAssetPath('src/App.tsx').safe, false);

  const validImg = validateSafeRestoreAssetPath('media/uploads/campus-2026.webp');
  assert.equal(validImg.safe, true);
  assert.equal(validImg.targetSubdir, 'uploads');
  assert.equal(validImg.relativeName, 'campus-2026.webp');
});

test('alumniLogic filters approved directory profiles, jobs, and validates public forms', () => {
  const profiles: AlumniProfile[] = [
    {
      id: 1,
      fullName: 'Aarav Deshmukh',
      email: 'aarav@example.com',
      graduationYear: 2019,
      departmentCode: 'CSE',
      departmentName: 'Computer Science & Engineering',
      degree: 'B.Tech',
      currentCompany: 'TCS Research',
      designation: 'Senior Engineer',
      location: 'Pune',
      chapter: 'Pune Chapter',
      photoUrl: '/uploads/a.jpg',
      bio: 'Cloud systems architect',
      openToMentorship: true,
      isFeatured: true,
      status: 'approved',
      sortOrder: 1,
      registeredAt: '2026-01-10',
    },
    {
      id: 2,
      fullName: 'Pending User',
      email: 'pending@example.com',
      graduationYear: 2021,
      departmentCode: 'MECH',
      departmentName: 'Mechanical Engineering',
      degree: 'B.Tech',
      currentCompany: 'Bharat Forge',
      designation: 'Engineer',
      location: 'Solapur',
      chapter: 'Pandharpur Home Chapter',
      photoUrl: '/uploads/b.jpg',
      bio: 'Pending moderation',
      openToMentorship: false,
      isFeatured: false,
      status: 'pending',
      sortOrder: 2,
      registeredAt: '2026-02-01',
    },
  ];

  const publicList = filterAlumniProfiles(profiles, {});
  assert.equal(publicList.length, 1);
  assert.equal(publicList[0].fullName, 'Aarav Deshmukh');

  const adminList = filterAlumniProfiles(profiles, { includeUnapproved: true, departmentCode: 'MECH' });
  assert.equal(adminList.length, 1);
  assert.equal(adminList[0].status, 'pending');

  const jobs: AlumniJob[] = [
    {
      id: 1,
      title: 'Backend Developer Intern',
      company: 'Infosys',
      location: 'Pune',
      jobType: 'Internship',
      departmentFocus: 'CSE',
      experienceRange: '0-1 yrs',
      compensation: '25,000/mo',
      description: 'Summer internship',
      applyUrlOrEmail: 'https://careers.infosys.com',
      postedByAlumniName: 'Aarav Deshmukh',
      postedByBatch: '2019',
      deadlineDate: '2026-12-01',
      status: 'open',
      postedAt: '2026-10-01',
      sortOrder: 1,
    },
    {
      id: 2,
      title: 'Closed Role',
      company: 'ABC',
      location: 'Mumbai',
      jobType: 'Full-Time',
      departmentFocus: 'MECH',
      experienceRange: '2 yrs',
      compensation: '8 LPA',
      description: 'Closed',
      applyUrlOrEmail: 'hr@abc.com',
      postedByAlumniName: 'Aarav',
      postedByBatch: '2019',
      deadlineDate: '2026-09-01',
      status: 'closed',
      postedAt: '2026-08-01',
      sortOrder: 2,
    },
  ];
  assert.equal(filterAlumniJobs(jobs, { jobType: 'Internship' }).length, 1);
  assert.equal(filterAlumniJobs(jobs, { includeNonOpen: true }).length, 2);

  assert.equal(
    validateAlumniRegistrationInput({
      fullName: 'Sneha Kulkarni',
      email: 'sneha@example.com',
      graduationYear: 2020,
      departmentCode: 'ENTC',
      currentCompany: 'Qualcomm',
      designation: 'SoC Engineer',
    }).valid,
    true,
  );
  assert.equal(
    validateAlumniRegistrationInput({ fullName: 'X', email: 'bad', graduationYear: 1900 }).valid,
    false,
  );
  assert.equal(
    validateAlumniJobInput({
      title: 'GET Engineer',
      company: 'Atlas Copco',
      applyUrlOrEmail: 'javascript:alert(1)',
      postedByAlumniName: 'Rohit',
    }).valid,
    false,
  );

  assert.equal(canUserAccessResource({ role: 'content_editor', isActive: true }, 'alumni'), true);
  assert.equal(canUserAccessResource({ role: 'iqac_officer', isActive: true }, 'alumni'), true);
  assert.equal(canUserAccessResource({ role: 'exam_controller', isActive: true }, 'alumni'), false);
});

import {
  createCaptchaChallenge,
  renderCaptchaSvg,
  verifyCaptchaChallenge,
} from './captchaLogic';
import {
  filterAlumniDiscussions,
  stripAlumniCredentials,
  validateDiscussionCommentInput,
  validateDiscussionPostInput,
} from './alumniLogic';

test('rewriteDomainUrlsInValue preserves passwordHash and password_hash fields untouched', () => {
  const input = {
    url: 'https://old.edu/uploads/pic.jpg',
    passwordHash: 'salt:https://old.edu/secret',
    password_hash: '$2y$10$https://old.edu/hash',
  };
  const out = rewriteDomainUrlsInValue(input, 'https://old.edu', 'https://new.edu');
  assert.equal(out.url, 'https://new.edu/uploads/pic.jpg');
  assert.equal(out.passwordHash, input.passwordHash);
  assert.equal(out.password_hash, input.password_hash);
});

test('captchaLogic generates SVG challenge and enforces case-insensitive single-use verification', () => {
  const challenge = createCaptchaChallenge();
  assert.ok(challenge.challengeId.length >= 16);
  assert.ok(challenge.svgDataUrl.startsWith('data:image/svg+xml;base64,'));
  const svgXml = Buffer.from(challenge.svgDataUrl.split(',')[1], 'base64').toString('utf8');
  const code = Array.from(svgXml.matchAll(/<text[^>]*>([^<]+)<\/text>/g))
    .map((m) => m[1])
    .join('');
  assert.equal(code.length, 5);

  const ok = verifyCaptchaChallenge(challenge.challengeId, code.toLowerCase());
  assert.equal(ok.valid, true);

  // Replay attempt with same challengeId must be rejected
  const replay = verifyCaptchaChallenge(challenge.challengeId, code);
  assert.equal(replay.valid, false);

  // Wrong answer consumes challenge immediately
  const second = createCaptchaChallenge();
  assert.equal(verifyCaptchaChallenge(second.challengeId, 'WRONG').valid, false);
  assert.ok(renderCaptchaSvg('AB12C').includes('data:image/svg+xml;base64,'));
});

test('alumni discussions validation, filtering, and credential stripping work cleanly', () => {
  assert.equal(
    validateAlumniRegistrationInput({
      fullName: 'Sneha Kulkarni',
      email: 'sneha@example.com',
      password: '123',
      graduationYear: 2020,
      departmentCode: 'ENTC',
      currentCompany: 'Qualcomm',
      designation: 'Engineer',
      requirePassword: true,
    }).valid,
    false,
  );
  assert.equal(
    validateDiscussionPostInput({ topicId: 1, title: 'Career Roadmap', content: 'Detailed insights for juniors.' }).valid,
    true,
  );
  assert.equal(validateDiscussionCommentInput({ content: '' }).valid, false);

  const filtered = filterAlumniDiscussions(
    [
      {
        id: 1,
        topicId: 2,
        title: 'Pinned Post',
        content: 'Important discussion thread',
        authorName: 'Rohan',
        authorBatch: '2016',
        isPinned: true,
        status: 'approved',
        createdAt: '2026-01-01',
        comments: [],
      },
      {
        id: 2,
        topicId: 2,
        title: 'Pending Post',
        content: 'Awaiting moderation',
        authorName: 'Priya',
        authorBatch: '2018',
        isPinned: false,
        status: 'pending',
        createdAt: '2026-02-01',
        comments: [],
      },
    ],
    { topicId: 2 },
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].title, 'Pinned Post');

  const safeProfiles = stripAlumniCredentials([
    {
      id: 1,
      fullName: 'Test',
      email: 't@example.com',
      passwordHash: 'secret-hash',
      graduationYear: 2020,
      departmentCode: 'CSE',
      departmentName: 'CSE',
      degree: 'B.Tech',
      currentCompany: 'Co',
      designation: 'Dev',
      location: 'Pune',
      chapter: 'Pune Chapter',
      photoUrl: '',
      bio: '',
      openToMentorship: true,
      isFeatured: false,
      status: 'approved',
      sortOrder: 1,
      registeredAt: '2026-01-01',
    },
  ]);
  assert.equal('passwordHash' in safeProfiles[0], false);
});

test('rewriteDomainUrlsInString and rewriteDomainUrlsInValue handle http, https, protocol-relative, JSON-escaped URLs while preserving emails and external links', () => {
  const raw = [
    '{"httpLink":"http://temp.staging.edu/uploads/brochure.pdf",',
    '"httpsLink":"https://temp.staging.edu/page/admissions",',
    '"protoRel":"//temp.staging.edu/assets/logo.png",',
    '"escaped":"https:\\/\\/temp.staging.edu\\/uploads\\/notice.pdf",',
    '"contactEmail":"admissions@temp.staging.edu",',
    '"driveLink":"https://drive.google.com/file/d/abc123/view",',
    '"relLink":"/uploads/local.pdf"}',
  ].join('');
  const rewritten = rewriteDomainUrlsInString(
    raw,
    'https://temp.staging.edu',
    'https://portal.maincollege.ac.in',
  );
  assert.ok(rewritten.includes('https://portal.maincollege.ac.in/uploads/brochure.pdf'));
  assert.ok(rewritten.includes('https://portal.maincollege.ac.in/page/admissions'));
  assert.ok(rewritten.includes('//portal.maincollege.ac.in/assets/logo.png'));
  assert.ok(rewritten.includes('https:\\/\\/portal.maincollege.ac.in\\/uploads\\/notice.pdf'));
  assert.ok(rewritten.includes('admissions@temp.staging.edu'));
  assert.ok(rewritten.includes('https://drive.google.com/file/d/abc123/view'));
  assert.ok(rewritten.includes('/uploads/local.pdf'));
});

test('makeSelfHostedAssetUrlsRelative converts self-hosted upload/asset URLs to relative paths while keeping external URLs and canonicalBaseUrl', () => {
  const input = {
    pdfUrl: 'https://temp.staging.edu/uploads/2026/syllabus.pdf',
    imgUrl: 'http://temp.staging.edu/assets/hero.webp',
    externalUrl: 'https://drive.google.com/file/d/xyz/view',
    canonicalBaseUrl: 'https://temp.staging.edu',
    passwordHash: 'scrypt:https://temp.staging.edu/uploads/keep',
  };
  const out = makeSelfHostedAssetUrlsRelative(input, 'https://temp.staging.edu');
  assert.equal(out.pdfUrl, '/uploads/2026/syllabus.pdf');
  assert.equal(out.imgUrl, '/assets/hero.webp');
  assert.equal(out.externalUrl, input.externalUrl);
  assert.equal(out.canonicalBaseUrl, input.canonicalBaseUrl);
  assert.equal(out.passwordHash, input.passwordHash);
});

test('validateSafeRestoreAssetPath supports nested upload directories and rejects dotfiles, traversal, and double extensions', () => {
  const nestedPdf = validateSafeRestoreAssetPath('media/uploads/2026/tenders/nit-01.pdf');
  assert.equal(nestedPdf.safe, true);
  assert.equal(nestedPdf.targetSubdir, 'uploads');
  assert.equal(nestedPdf.relativeName, '2026/tenders/nit-01.pdf');

  const phpDoc = validateSafeRestoreAssetPath('code/php-cms/uploads/exam/paper.docx');
  assert.equal(phpDoc.safe, true);
  assert.equal(phpDoc.targetSubdir, 'uploads');
  assert.equal(phpDoc.relativeName, 'exam/paper.docx');

  const pubAsset = validateSafeRestoreAssetPath('media/public-assets/aistudio/guide.pdf');
  assert.equal(pubAsset.safe, true);
  assert.equal(pubAsset.targetSubdir, 'public-assets');
  assert.equal(pubAsset.relativeName, 'aistudio/guide.pdf');

  assert.equal(validateSafeRestoreAssetPath('media/uploads/.htaccess').safe, false);
  assert.equal(validateSafeRestoreAssetPath('media/uploads/.hidden/file.pdf').safe, false);
  assert.equal(validateSafeRestoreAssetPath('media/uploads/2026/../../etc/passwd.pdf').safe, false);
  assert.equal(validateSafeRestoreAssetPath('media/uploads/bad.phtml.png').safe, false);
  assert.equal(validateSafeRestoreAssetPath('media/uploads/vector.svg').safe, false);
});

test('buildMySqlDumpFromCmsDatabase emits CREATE TABLE DDL, escaped values, elements_json, site_languages, and target domain rewrite', () => {
  assert.equal(sqlEscapeValue("O'Reilly\\path\nline\0end"), "'O\\'Reilly\\\\path\\nline\\0end'");

  const db = createSeedDatabase();
  db.pages[0].contentHtml =
    '<p>O\'Brien <a href="http://temp.staging.local/uploads/docs/info.pdf">Info</a> <a href="https://drive.google.com/file/d/keep/view">Drive</a></p>';

  const sql = buildMySqlDumpFromCmsDatabase(db, {
    sourceBaseUrl: 'http://temp.staging.local',
    targetDomainUrl: 'https://www.prodcollege.ac.in',
    portableRelativeUploads: false,
    generatedAt: '2026-12-04T10:00:00.000Z',
    createdBy: 'admin@svcoer.edu.in',
  });

  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS'));
  assert.ok(sql.includes('INSERT INTO `pages`'));
  assert.ok(sql.includes('`elements_json`'));
  assert.ok(sql.includes('INSERT INTO `cms_kv_store`'));
  assert.ok(sql.includes('site_languages'));
  assert.ok(sql.includes("O\\'Brien"));
  assert.ok(sql.includes('https://www.prodcollege.ac.in/uploads/docs/info.pdf'));
  assert.ok(sql.includes('https://drive.google.com/file/d/keep/view'));
  assert.ok(sql.includes('SET FOREIGN_KEY_CHECKS = 1;'));
});

test('parseZipBuffer enforces maxEntries and maxTotalUncompressedBytes zip-bomb limits', () => {
  const zipBuf = buildZipBuffer([
    { name: 'a.txt', data: Buffer.from('A'.repeat(1024), 'utf8') },
    { name: 'b.txt', data: Buffer.from('B'.repeat(1024), 'utf8') },
    { name: 'c.txt', data: Buffer.from('C'.repeat(1024), 'utf8') },
  ]);

  assert.throws(() => parseZipBuffer(zipBuf, { maxEntries: 2 }), /entries|limit/i);
  assert.throws(() => parseZipBuffer(zipBuf, { maxTotalUncompressedBytes: 1500 }), /size|limit|exceed/i);
  assert.equal(parseZipBuffer(zipBuf, { maxEntries: 10, maxTotalUncompressedBytes: 10000 }).length, 3);
});

