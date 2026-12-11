import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canPublishDirectly,
  buildRevisionDiffRows,
  queuePendingRevision,
} from './collegeFeaturesLogic';

const ROOT_DIR = path.resolve(process.cwd());

test('canPublishDirectly allows only super_admin to bypass the approval queue', () => {
  assert.equal(canPublishDirectly('super_admin'), true);

  const nonSuperRoles = [
    'content_editor',
    'hod_department',
    'placement_officer',
    'grievance_officer',
    'iqac_coordinator',
    'exam_coordinator',
    'sports_director',
    'hostel_warden',
    'faculty_reviewer',
    '',
    null,
    undefined,
  ];
  for (const role of nonSuperRoles) {
    assert.equal(canPublishDirectly(role), false, `Expected role "${String(role)}" to require Super Admin approval`);
  }
});

test('buildRevisionDiffRows strips internal metadata & secret hashes while formatting diffs', () => {
  const rows = buildRevisionDiffRows({
    actionType: 'update',
    currentSnapshot: {
      id: 42,
      sortOrder: 1,
      updatedAt: '2026-01-01',
      updatedBy: 'Editor',
      _configKey: 'seo',
      _target: 'pages',
      _oldName: 'Circulars',
      _starterPage: { title: 'x' },
      passwordHash: '$2b$10$secret',
      title: 'Old Title',
      isPublished: false,
    },
    proposedPayload: {
      id: 42,
      sortOrder: 2,
      _configKey: 'seo',
      _target: 'pages',
      _oldName: 'Notices',
      _starterPage: { title: 'y' },
      passwordHash: '$2b$10$secret2',
      title: 'New Title',
      isPublished: true,
    },
  });

  const fields = rows.map((r) => r.field);
  assert.deepEqual(fields, ['title', 'isPublished']);
  assert.deepEqual(rows[0], { field: 'title', before: 'Old Title', after: 'New Title', changed: true });
  assert.deepEqual(rows[1], { field: 'isPublished', before: 'No', after: 'Yes', changed: true });
});

test('queuePendingRevision produces pending_approval entry without mutating input array', () => {
  const original: ReturnType<typeof queuePendingRevision>['revisions'] = [];
  const res = queuePendingRevision(original, {
    entityTable: 'singleton_config',
    entityId: 1,
    actionType: 'update',
    entityTitle: 'Global SEO Configuration',
    currentSnapshot: { _configKey: 'seo', defaultDescription: 'Old' },
    proposedPayload: { _configKey: 'seo', defaultDescription: 'New' },
    submittedByUserId: 2,
    submittedByName: 'Campus Editor',
    submittedByEmail: 'pro@svcoer.edu.in',
    submittedByRole: 'content_editor',
  });

  assert.equal(original.length, 0);
  assert.equal(res.created.id, 1);
  assert.equal(res.created.status, 'pending_approval');
  assert.equal(res.revisions.length, 1);
});

test('server.ts gates every public-content & configuration /api/admin mutation behind Super Admin approval', () => {
  const serverSrc = fs.readFileSync(path.join(ROOT_DIR, 'server.ts'), 'utf8');
  const lines = serverSrc.split('\n');

  const routeRegex = /^\s*app\.(post|put|patch|delete)\(\s*['"](\/api\/admin\/[^'"]+)['"]/;
  const operationalPrefixes = [
    '/api/admin/analytics/',
    '/api/admin/security/',
    '/api/admin/users',
    '/api/admin/backups',
    '/api/admin/email-push/',
  ];
  const operationalAllowlist = new Set<string>([
    '/api/admin/upload',
    '/api/admin/pending-approvals/:id/approve',
    '/api/admin/pending-approvals/:id/reject',
    '/api/admin/grievances/:id',
    '/api/admin/feedback/entries/:id',
    '/api/admin/feedback/entries/:id/resend',
    '/api/admin/conferences/:id/submissions/:subId',
    '/api/admin/conferences/:id/submissions/:subId/resend',
    '/api/admin/conferences/:id/registrations/:regId',
  ]);

  const missingGate: string[] = [];
  let checkedRoutes = 0;

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(routeRegex);
    if (!match) continue;
    const method = match[1].toUpperCase();
    const routePath = match[2];
    if (
      operationalAllowlist.has(routePath) ||
      operationalPrefixes.some((p) => routePath === p || routePath.startsWith(p))
    ) {
      continue;
    }

    checkedRoutes++;
    let block = lines[i] + '\n';
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s*app\.(get|post|put|patch|delete)\(/.test(lines[j]) || /^\s*async function /.test(lines[j])) break;
      block += lines[j] + '\n';
    }

    const hasApprovalGate =
      block.includes('canPublishDirectly') ||
      block.includes('queueSingletonConfigUpdate') ||
      block.includes('queueCollectionReorder') ||
      block.includes('recordModerationQueue');

    if (!hasApprovalGate) {
      missingGate.push(`${method} ${routePath} (line ${i + 1})`);
    }
  }

  assert.ok(checkedRoutes >= 45, `Expected to inspect >=45 content/config routes, inspected ${checkedRoutes}`);
  assert.deepEqual(missingGate, [], `Routes missing Super Admin approval gating:\n${missingGate.join('\n')}`);
});

test('PHP admin content/config endpoints enforce cmsIsSuperAdmin & maintain balanced PHP braces', () => {
  const phpAdminDir = path.join(ROOT_DIR, 'php-cms', 'admin');
  const helperFile = path.join(ROOT_DIR, 'php-cms', 'includes', 'moderation_helper.php');

  const unmoderatedAdminFiles = new Set([
    'login.php',
    'logout.php',
    'dashboard.php',
    'asset_proxy.php',
    'upload_handler.php',
    'manage_users.php',
    'manage_backups.php',
    'manage_logs_security.php',
    'pending_approvals.php',
  ]);

  const files = fs.readdirSync(phpAdminDir).filter((f) => f.endsWith('.php'));
  const missingSuperAdminCheck: string[] = [];
  const braceIssues: string[] = [];

  const checkPhpBraceBalance = (filePath: string): number => {
    const raw = fs.readFileSync(filePath, 'utf8');
    let depth = 0;
    let inPhp = false;
    let quote: '"' | "'" | null = null;
    let inLineComment = false;
    let inBlockComment = false;

    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      const next = raw[i + 1] ?? '';

      if (!inPhp) {
        if (raw.startsWith('<?php', i)) {
          inPhp = true;
          i += 4;
        }
        continue;
      }

      if (inLineComment) {
        if (ch === '\n') inLineComment = false;
        continue;
      }
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (quote) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === quote) quote = null;
        continue;
      }

      if (raw.startsWith('?>', i)) {
        inPhp = false;
        i++;
        continue;
      }
      if (ch === '/' && next === '/') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '#') {
        inLineComment = true;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
    }
    return depth;
  };

  const helperDepth = checkPhpBraceBalance(helperFile);
  if (helperDepth !== 0) {
    braceIssues.push(`moderation_helper.php brace depth = ${helperDepth}`);
  }

  for (const file of files) {
    const fullPath = path.join(phpAdminDir, file);
    if (!unmoderatedAdminFiles.has(file)) {
      const src = fs.readFileSync(fullPath, 'utf8');
      if (!src.includes('cmsIsSuperAdmin')) {
        missingSuperAdminCheck.push(file);
      }
    }
    const d = checkPhpBraceBalance(fullPath);
    if (d !== 0) {
      braceIssues.push(`${file} brace depth = ${d}`);
    }
  }

  assert.deepEqual(missingSuperAdminCheck, [], `PHP content/config pages missing cmsIsSuperAdmin gate: ${missingSuperAdminCheck.join(', ')}`);
  assert.deepEqual(braceIssues, [], `Unbalanced PHP braces detected: ${braceIssues.join(', ')}`);
});
