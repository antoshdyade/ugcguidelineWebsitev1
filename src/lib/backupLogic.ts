import type {
  BackupFrequency,
  BackupPackage,
  BackupScheduleConfig,
  CmsDatabase,
} from '../types/cms';

export const BACKUP_DATA_KEYS = [
  'schemaVersion',
  'categories',
  'pages',
  'leadership',
  'departments',
  'sliders',
  'ticker',
  'events',
  'documents',
  'gallery',
  'telephoneDirectory',
  'alumni',
  'conferences',
  'conferenceSubmissions',
  'conferenceRegistrations',
  'placements',
  'sports',
  'facilities',
  'tenders',
  'pressCoverage',
  'newsArticles',
  'eureka',
  'researchPortfolio',
  'grievances',
  'feedbackSections',
  'feedbackEntries',
  'emailPushConfig',
  'emailDispatchLogs',
  'users',
  'auditLogs',
  'pendingContentRevisions',
  'settings',
  'seo',
  'hitCounter',
  'visitorLogs',
  'blockedIps',
  'securityConfig',
] as const;

export type BackupDataKey = (typeof BACKUP_DATA_KEYS)[number];

export function extractSnapshotData(
  db: CmsDatabase,
): Omit<CmsDatabase, 'backups' | 'backupSchedule'> {
  return {
    schemaVersion: db.schemaVersion,
    categories: db.categories,
    pages: db.pages,
    leadership: db.leadership,
    departments: db.departments,
    sliders: db.sliders,
    ticker: db.ticker,
    events: db.events,
    documents: db.documents,
    gallery: db.gallery,
    telephoneDirectory: db.telephoneDirectory,
    alumni: db.alumni,
    conferences: db.conferences,
    conferenceSubmissions: db.conferenceSubmissions,
    conferenceRegistrations: db.conferenceRegistrations,
    placements: db.placements,
    sports: db.sports,
    facilities: db.facilities,
    tenders: db.tenders,
    pressCoverage: db.pressCoverage,
    newsArticles: db.newsArticles,
    eureka: db.eureka,
    researchPortfolio: db.researchPortfolio,
    grievances: db.grievances,
    feedbackSections: db.feedbackSections,
    feedbackEntries: db.feedbackEntries,
    emailPushConfig: db.emailPushConfig,
    emailDispatchLogs: db.emailDispatchLogs,
    users: db.users,
    auditLogs: db.auditLogs,
    pendingContentRevisions: db.pendingContentRevisions,
    settings: db.settings,
    seo: db.seo,
    hitCounter: db.hitCounter,
    visitorLogs: db.visitorLogs,
    blockedIps: db.blockedIps,
    securityConfig: db.securityConfig,
  };
}

export function countDatabaseEntities(
  data: Partial<Omit<CmsDatabase, 'backups' | 'backupSchedule'>>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const key of BACKUP_DATA_KEYS) {
    const val = data[key];
    if (Array.isArray(val)) {
      counts[key] = val.length;
    } else if (val && typeof val === 'object') {
      if (key === 'alumni' && 'profiles' in val && Array.isArray((val as { profiles?: unknown[] }).profiles)) {
        const alum = val as {
          profiles: unknown[];
          jobs?: unknown[];
          events?: unknown[];
          achievers?: unknown[];
          pledges?: unknown[];
          discussionPosts?: unknown[];
        };
        counts[key] =
          alum.profiles.length +
          (alum.jobs?.length ?? 0) +
          (alum.events?.length ?? 0) +
          (alum.achievers?.length ?? 0) +
          (alum.pledges?.length ?? 0) +
          (alum.discussionPosts?.length ?? 0);
      } else if (key === 'placements' && 'stats' in val && Array.isArray((val as { stats?: unknown[] }).stats)) {
        const pl = val as {
          stats: unknown[];
          stories?: unknown[];
          notices?: unknown[];
          customSections?: unknown[];
        };
        counts[key] =
          pl.stats.length +
          (pl.stories?.length ?? 0) +
          (pl.notices?.length ?? 0) +
          (pl.customSections?.length ?? 0);
      } else if (key === 'sports' && 'facilities' in val) {
        const sp = val as {
          facilities?: unknown[];
          events?: unknown[];
          achievements?: unknown[];
          gallery?: unknown[];
          notices?: unknown[];
        };
        counts[key] =
          (sp.facilities?.length ?? 0) +
          (sp.events?.length ?? 0) +
          (sp.achievements?.length ?? 0) +
          (sp.gallery?.length ?? 0) +
          (sp.notices?.length ?? 0);
      } else if (key === 'researchPortfolio' && ('projects' in val || 'patents' in val)) {
        const rp = val as { projects?: unknown[]; patents?: unknown[] };
        counts[key] = (rp.projects?.length ?? 0) + (rp.patents?.length ?? 0);
      } else if ((key === 'facilities' || key === 'tenders' || key === 'pressCoverage' || key === 'newsArticles') && 'items' in val && Array.isArray((val as { items?: unknown[] }).items)) {
        counts[key] = (val as { items: unknown[] }).items.length;
      } else if (key === 'eureka' && ('posts' in val || 'comments' in val)) {
        const eu = val as { posts?: unknown[]; comments?: unknown[] };
        counts[key] = (eu.posts?.length ?? 0) + (eu.comments?.length ?? 0);
      } else {
        counts[key] = 1;
      }
    }
  }
  return counts;
}

export function computeIncrementalDiff(
  baselineData: Partial<Omit<CmsDatabase, 'backups' | 'backupSchedule'>> | null,
  currentDb: CmsDatabase,
): {
  changedData: Partial<Omit<CmsDatabase, 'backups' | 'backupSchedule'>>;
  changedKeys: string[];
} {
  const current = extractSnapshotData(currentDb);
  if (!baselineData) {
    return {
      changedData: current,
      changedKeys: [...BACKUP_DATA_KEYS],
    };
  }

  const changedData: Partial<Omit<CmsDatabase, 'backups' | 'backupSchedule'>> = {};
  const changedKeys: string[] = [];

  for (const key of BACKUP_DATA_KEYS) {
    const prevJson = JSON.stringify(baselineData[key] ?? null);
    const currJson = JSON.stringify(current[key] ?? null);
    if (prevJson !== currJson) {
      (changedData as Record<string, unknown>)[key] = current[key];
      changedKeys.push(key);
    }
  }

  return { changedData, changedKeys };
}

export function validateBackupPackage(raw: unknown): {
  valid: boolean;
  reason?: string;
  pkg?: BackupPackage;
  entityCounts?: Record<string, number>;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, reason: 'Backup payload must be a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'svcoer-cms-backup') {
    return {
      valid: false,
      reason: 'Unrecognized backup format header (expected "svcoer-cms-backup").',
    };
  }
  if (!obj.data || typeof obj.data !== 'object') {
    return { valid: false, reason: 'Backup archive is missing its "data" payload.' };
  }
  const mode = obj.mode === 'incremental' ? 'incremental' : 'full';
  const data = obj.data as Partial<Omit<CmsDatabase, 'backups' | 'backupSchedule'>>;

  if (mode === 'full') {
    const requiredKeys: BackupDataKey[] = [
      'categories',
      'pages',
      'departments',
      'users',
      'settings',
    ];
    for (const k of requiredKeys) {
      if (!data[k]) {
        return {
          valid: false,
          reason: `Full backup is incomplete: missing required section "${k}".`,
        };
      }
    }
  } else {
    const hasAny = BACKUP_DATA_KEYS.some((k) => data[k] !== undefined);
    if (!hasAny) {
      return {
        valid: false,
        reason: 'Incremental backup contains no modified CMS sections to restore.',
      };
    }
  }

  const pkg: BackupPackage = {
    format: 'svcoer-cms-backup',
    version: typeof obj.version === 'number' ? obj.version : 1,
    mode,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    baseBackupId: typeof obj.baseBackupId === 'string' ? obj.baseBackupId : null,
    sha256: typeof obj.sha256 === 'string' ? obj.sha256 : undefined,
    data,
    uploadManifest: Array.isArray(obj.uploadManifest)
      ? (obj.uploadManifest as BackupPackage['uploadManifest'])
      : undefined,
  };

  return {
    valid: true,
    pkg,
    entityCounts: countDatabaseEntities(data),
  };
}

export function applyBackupRestore(
  currentDb: CmsDatabase,
  pkg: BackupPackage,
): CmsDatabase {
  const next: CmsDatabase = {
    ...currentDb,
  };

  for (const key of BACKUP_DATA_KEYS) {
    const incoming = pkg.data[key];
    if (incoming !== undefined) {
      (next as unknown as Record<string, unknown>)[key] = structuredClone(incoming);
    }
  }

  // Ensure backup metadata & schedules survive restore safely
  next.backups = currentDb.backups ?? [];
  next.backupSchedule = currentDb.backupSchedule ?? defaultBackupSchedule();
  return next;
}

function buildDomainReplacementPairs(oldBaseUrl: string, newBaseUrl: string): [string, string][] {
  const from = (oldBaseUrl || '').trim().replace(/\/+$/, '');
  const to = (newBaseUrl || '').trim().replace(/\/+$/, '');
  if (!from || !to || from === to) return [];

  const pairs: [string, string][] = [];
  const seen = new Set<string>();
  const addPair = (src: string, dst: string) => {
    if (!src || src === dst || seen.has(src)) return;
    seen.add(src);
    pairs.push([src, dst]);
    const escSrc = src.replace(/\//g, '\\/');
    const escDst = dst.replace(/\//g, '\\/');
    if (escSrc !== src && !seen.has(escSrc)) {
      seen.add(escSrc);
      pairs.push([escSrc, escDst]);
    }
  };

  // Exact base URL (including subfolder path if any, e.g. https://temp.edu/portal -> https://main.edu)
  addPair(from, to);

  // Also replace http <-> https scheme variants and protocol-relative //host/path without touching emails (@host)
  try {
    const parsedFrom = new URL(from.includes('://') ? from : `https://${from}`);
    const parsedTo = new URL(to.includes('://') ? to : `https://${to}`);
    const fromHostPath = `${parsedFrom.host}${parsedFrom.pathname.replace(/\/+$/, '')}`;
    const toTarget = `${parsedTo.origin}${parsedTo.pathname.replace(/\/+$/, '')}`;
    const toHostPath = `${parsedTo.host}${parsedTo.pathname.replace(/\/+$/, '')}`;

    addPair(`https://${fromHostPath}`, toTarget);
    addPair(`http://${fromHostPath}`, toTarget);
    addPair(`//${fromHostPath}`, `//${toHostPath}`);

    // If source had a path segment and host differs, also handle bare origin links
    if (parsedFrom.pathname && parsedFrom.pathname !== '/' && parsedFrom.host !== parsedTo.host) {
      addPair(`https://${parsedFrom.host}`, parsedTo.origin);
      addPair(`http://${parsedFrom.host}`, parsedTo.origin);
    }
  } catch {
    // Non-URL string: exact pair above already registered
  }

  // Replace longest prefixes first so subfolder paths are matched before bare origins
  return pairs.sort((a, b) => b[0].length - a[0].length);
}

export function rewriteDomainUrlsInString(
  input: string,
  oldBaseUrl: string,
  newBaseUrl: string,
): string {
  const pairs = buildDomainReplacementPairs(oldBaseUrl, newBaseUrl);
  if (pairs.length === 0 || !input) return input;
  let out = input;
  for (const [src, dst] of pairs) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }
  return out;
}

export function rewriteDomainUrlsInValue<T>(
  value: T,
  oldBaseUrl: string,
  newBaseUrl: string,
): T {
  const pairs = buildDomainReplacementPairs(oldBaseUrl, newBaseUrl);
  if (pairs.length === 0) return value;

  const visit = (node: unknown): unknown => {
    if (typeof node === 'string') {
      let out = node;
      for (const [src, dst] of pairs) {
        if (out.includes(src)) {
          out = out.split(src).join(dst);
        }
      }
      return out;
    }
    if (Array.isArray(node)) {
      return node.map(visit);
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node)) {
        if (k === 'passwordHash' || k === 'password_hash') {
          out[k] = v;
        } else {
          out[k] = visit(v);
        }
      }
      return out;
    }
    return node;
  };

  return visit(value) as T;
}

/**
 * Normalizes absolute URLs pointing back at the temporary/source host's uploaded assets
 * (e.g. https://temp.college.ac.in/uploads/foo.pdf -> /uploads/foo.pdf) so content remains
 * domain-independent across domains and subdomains without touching external links or emails.
 */
export function makeSelfHostedAssetUrlsRelative<T>(value: T, sourceOrigin: string): T {
  const cleanOrigin = (sourceOrigin || '').trim().replace(/\/+$/, '');
  if (!cleanOrigin) return value;

  let host = '';
  let basePath = '';
  try {
    const parsed = new URL(cleanOrigin.includes('://') ? cleanOrigin : `https://${cleanOrigin}`);
    host = parsed.host;
    basePath = parsed.pathname.replace(/\/+$/, '');
  } catch {
    return value;
  }
  if (!host) return value;

  const prefixes = [
    `https://${host}${basePath}`,
    `http://${host}${basePath}`,
    `//${host}${basePath}`,
  ].filter(Boolean);
  const folders = ['/uploads/', '/assets/'];

  const visit = (node: unknown): unknown => {
    if (typeof node === 'string') {
      let out = node;
      for (const pfx of prefixes) {
        for (const folder of folders) {
          const target = `${pfx}${folder}`;
          if (out.includes(target)) {
            out = out.split(target).join(folder);
          }
          const escTarget = target.replace(/\//g, '\\/');
          const escFolder = folder.replace(/\//g, '\\/');
          if (out.includes(escTarget)) {
            out = out.split(escTarget).join(escFolder);
          }
        }
      }
      return out;
    }
    if (Array.isArray(node)) return node.map(visit);
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node)) {
        if (k === 'passwordHash' || k === 'password_hash' || k === 'canonicalBaseUrl') {
          out[k] = v;
        } else {
          out[k] = visit(v);
        }
      }
      return out;
    }
    return node;
  };

  return visit(value) as T;
}

const ALLOWED_RESTORE_UPLOAD_EXTS = new Set([
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'avif',
  'ico',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'txt',
  'rtf',
  'odt',
  'ods',
  'odp',
  'zip',
  'mp4',
  'webm',
  'mp3',
]);

const BLOCKED_INTERMEDIATE_EXTS = new Set([
  'php',
  'phtml',
  'php3',
  'php4',
  'php5',
  'php7',
  'php8',
  'phar',
  'sh',
  'bash',
  'exe',
  'bat',
  'cmd',
  'js',
  'mjs',
  'cjs',
  'html',
  'htm',
  'svg',
  'cgi',
  'pl',
  'py',
  'rb',
  'jsp',
  'asp',
  'aspx',
  'htaccess',
  'htpasswd',
]);

export function validateSafeRestoreAssetPath(
  entryPath: string,
): {
  safe: boolean;
  targetSubdir?: 'uploads' | 'assets' | 'public-assets';
  relativeName?: string;
} {
  const normalized = (entryPath || '').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+/g, '/');
  if (!normalized || normalized.endsWith('/') || normalized.includes('..') || normalized.includes('\0')) {
    return { safe: false };
  }

  let targetSubdir: 'uploads' | 'assets' | 'public-assets' | undefined;
  let rel = '';

  const prefixMap: [string, 'uploads' | 'assets' | 'public-assets'][] = [
    ['media/uploads/', 'uploads'],
    ['media/public-assets/', 'public-assets'],
    ['media/assets/', 'assets'],
    ['code/public/uploads/', 'uploads'],
    ['code/public/assets/', 'public-assets'],
    ['code/src/assets/images/', 'assets'],
    ['code/php-cms/uploads/', 'uploads'],
    ['public/uploads/', 'uploads'],
    ['public/assets/', 'public-assets'],
    ['uploads/', 'uploads'],
    ['assets/images/', 'assets'],
  ];

  for (const [prefix, subdir] of prefixMap) {
    if (normalized.startsWith(prefix)) {
      targetSubdir = subdir;
      rel = normalized.slice(prefix.length);
      break;
    }
  }

  if (!targetSubdir || !rel) {
    return { safe: false };
  }

  // Validate every nested directory/file segment strictly (no dotfiles, traversal, or control chars)
  const segments = rel.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.startsWith('.') || /[\x00-\x1f<>:"|?*]/.test(seg)) {
      return { safe: false };
    }
  }

  const baseName = segments[segments.length - 1];
  const lower = baseName.toLowerCase();
  const parts = lower.split('.');
  if (parts.length < 2) return { safe: false };
  const ext = parts[parts.length - 1];
  if (!ALLOWED_RESTORE_UPLOAD_EXTS.has(ext)) {
    return { safe: false };
  }
  // Block dangerous intermediate extensions like .php.jpg
  for (let i = 1; i < parts.length - 1; i += 1) {
    if (BLOCKED_INTERMEDIATE_EXTS.has(parts[i])) {
      return { safe: false };
    }
  }

  return { safe: true, targetSubdir, relativeName: segments.join('/') };
}

export function computeNextRunIso(
  frequency: BackupFrequency,
  fromDate = new Date(),
): string {
  const ms =
    frequency === 'hourly'
      ? 60 * 60 * 1000
      : frequency === 'weekly'
        ? 7 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
  return new Date(fromDate.getTime() + ms).toISOString();
}

export function defaultBackupSchedule(): BackupScheduleConfig {
  return {
    enabled: false,
    frequency: 'daily',
    mode: 'incremental',
    destination: 'local',
    autoExportJson: true,
    retentionCount: 14,
    scpConfig: {
      host: '',
      port: 22,
      username: '',
      remoteDir: '/var/backups/svcoer-cms',
      keyPath: '',
    },
    webhookUrl: '',
  };
}
