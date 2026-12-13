import type {
  CmsDatabase,
  CmsDocument,
  CmsPage,
  CmsPageElement,
  CmsUser,
  PageElementType,
  SearchResultItem,
  UserRole,
} from '../types/cms';
import { isRecordPublished } from './collegeFeaturesLogic';

export interface ThemePalette {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  soft: string;
}

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'royal-navy',
    name: 'Royal Navy & Gold',
    primary: '#0F294A',
    secondary: '#B45309',
    soft: '#EFF4FA',
  },
  {
    id: 'emerald-slate',
    name: 'Emerald Green & Slate',
    primary: '#064E3B',
    secondary: '#0F766E',
    soft: '#ECFDF5',
  },
  {
    id: 'crimson-charcoal',
    name: 'Crimson & Charcoal',
    primary: '#7F1D1D',
    secondary: '#B91C1C',
    soft: '#FEF2F2',
  },
];

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function validateExternalDocumentUrl(
  rawUrl: string,
): { valid: boolean; normalizedUrl?: string; reason?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'External link URL is required.' };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return { valid: false, reason: 'Unsafe URL scheme is blocked for security.' };
  }
  if (
    !trimmed.includes('..') &&
    (trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('/assets/') ||
      trimmed.startsWith('/src/assets/'))
  ) {
    return { valid: true, normalizedUrl: trimmed };
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      reason: 'External URL must start with https:// or http:// (or a local /uploads/ path).',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, reason: 'External URL must include a valid domain name.' };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, reason: 'Invalid URL format.' };
  }
}

const BLOCKED_EXTENSIONS = new Set([
  'php',
  'phtml',
  'php3',
  'php4',
  'php5',
  'phar',
  'exe',
  'sh',
  'bash',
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
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
]);

export function validateUploadMeta(
  filename: string,
  mimeType: string,
  sizeBytes: number,
  maxBytes = 10 * 1024 * 1024,
): { valid: boolean; reason?: string; safeFilename?: string } {
  const cleanName = filename.trim();
  if (!cleanName || !cleanName.includes('.')) {
    return { valid: false, reason: 'File must have a valid extension.' };
  }
  const parts = cleanName.toLowerCase().split('.');
  // Check all extension segments (blocks double extensions like shell.php.jpg)
  for (let i = 1; i < parts.length; i += 1) {
    if (BLOCKED_EXTENSIONS.has(parts[i])) {
      return {
        valid: false,
        reason: `Executable or script extension ".${parts[i]}" is blocked for security.`,
      };
    }
  }
  const ext = parts[parts.length - 1];
  if (!['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx', 'xlsx', 'mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    return { valid: false, reason: `Unsupported file extension ".${ext}".` };
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { valid: false, reason: `Disallowed MIME type "${mimeType}".` };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    return {
      valid: false,
      reason: `File size must be between 1 B and ${formatBytes(maxBytes)}.`,
    };
  }
  const baseSlug = parts[0].replace(/[^a-z0-9_-]/g, '-').slice(0, 48) || 'doc';
  const safeFilename = `${baseSlug}-${Date.now()}.${ext}`;
  return { valid: true, safeFilename };
}

export type AdminResource =
  | 'users'
  | 'settings'
  | 'audit_logs'
  | 'categories'
  | 'pages'
  | 'sliders_events'
  | 'departments'
  | 'documents'
  | 'gallery'
  | 'leadership'
  | 'directory'
  | 'alumni'
  | 'conferences'
  | 'placements'
  | 'sports'
  | 'facilities'
  | 'tenders'
  | 'press_cutouts'
  | 'news_articles'
  | 'eureka'
  | 'grievances'
  | 'seo'
  | 'analytics';

export interface RbacModuleOption {
  id: AdminResource;
  label: string;
  description: string;
}

export const ALL_RBAC_MODULE_OPTIONS: RbacModuleOption[] = [
  { id: 'categories', label: 'Categories & Header Menus', description: 'Top nav portals & category ordering' },
  { id: 'pages', label: 'Pages & UGC Portal Content', description: 'Micro-pages selected in Per-Page matrix below' },
  { id: 'departments', label: 'Departments & Microsites', description: 'Department profiles, faculty, labs & sub-pages' },
  { id: 'sliders_events', label: 'Homepage, Sliders, Ticker & Events', description: 'Hero banners, news marquee & campus events' },
  { id: 'leadership', label: 'Leadership & Governance Committees', description: 'Statutory officers, BoG, Academic Council, ICC' },
  { id: 'conferences', label: 'Conferences (Nat\'l / Int\'l)', description: 'Call for papers, posters, tracks, speakers & reg' },
  { id: 'placements', label: 'Training & Placement Hub', description: 'Branch placement stats, notices & congratulations desk' },
  { id: 'sports', label: 'Student Life — Sports Portal', description: 'Facilities, events, student medals, gallery & notices' },
  { id: 'facilities', label: 'Campus Facilities & Infrastructure', description: 'Infrastructural, IT, student facilities & custom fields' },
  { id: 'tenders', label: 'Tenders & Purchase Notices', description: 'NITs, BOQs, corrigenda, procurement rules & awards' },
  { id: 'press_cutouts', label: 'Newspaper Cutouts & Media', description: 'Newspaper clippings, thumbnails, external links & approvals' },
  { id: 'news_articles', label: 'News Articles Publishing Desk', description: 'Full-fledged institutional news articles, editorial drafts & approvals' },
  { id: 'eureka', label: 'Eureka — Innovative Practices', description: 'Department innovative practice blogs, viewer comments & moderation' },
  { id: 'grievances', label: 'Grievance & Anti-Ragging Helpdesk', description: 'Review tickets & post resolution responses' },
  { id: 'alumni', label: 'Alumni Network, Jobs & Forum', description: 'Profiles, jobs, achievers, discussions & pledges' },
  { id: 'gallery', label: 'Picture & Video Gallery', description: 'Campus photo albums, video uploads, YouTube & platform embeds' },
  { id: 'documents', label: 'Document Repository & Quick Links', description: 'PDFs, circulars, fees & approvals' },
  { id: 'directory', label: 'Telephone Directory', description: 'Campus extensions & office contacts' },
  { id: 'seo', label: 'SEO, Sitemap & Meta Studio', description: 'Meta titles, OpenGraph, Schema.org JSON-LD & hit counter' },
  { id: 'analytics', label: 'Log Analyzer & Security Shield', description: 'Country/State/Area traffic logs, WAF & IP blocking' },
  { id: 'settings', label: 'Site Settings, Theme & Design', description: 'Colors, fonts, layout & upload size controls' },
  { id: 'users', label: 'Users, RBAC & Website Backup', description: 'Account roles, permissions & .zip migration' },
  { id: 'audit_logs', label: 'Security Audit Logs', description: 'View administrative change history' },
];

export type RbacUserLike = Pick<
  CmsUser,
  | 'role'
  | 'assignedDepartmentId'
  | 'allowedCategories'
  | 'allowedPageIds'
  | 'allowedModules'
  | 'allowedDepartmentIds'
  | 'isActive'
>;

export function canUserAccessResource(
  user: RbacUserLike | null,
  resource: AdminResource,
  targetDepartmentId?: number | null,
): boolean {
  if (!user || !user.isActive) return false;
  const role: UserRole = user.role;
  if (role === 'super_admin') return true;

  const explicitModules = Array.isArray(user.allowedModules) ? user.allowedModules : [];
  const hasExplicitModules = explicitModules.length > 0;
  const explicitDepts = Array.isArray(user.allowedDepartmentIds) ? user.allowedDepartmentIds : [];
  const hasExplicitPageScope =
    (user.allowedCategories?.length ?? 0) > 0 ||
    (user.allowedPageIds?.length ?? 0) > 0;

  // If explicit per-module permissions are granted, honor them directly for any resource
  if (hasExplicitModules) {
    if (resource === 'departments') {
      if (!explicitModules.includes('departments') && role !== 'department_admin') {
        return false;
      }
      if (targetDepartmentId === undefined || targetDepartmentId === null) {
        return explicitModules.includes('departments') || Boolean(user.assignedDepartmentId);
      }
      if (explicitDepts.length > 0) {
        return explicitDepts.includes(targetDepartmentId);
      }
      if (user.assignedDepartmentId) {
        return user.assignedDepartmentId === targetDepartmentId;
      }
      return explicitModules.includes('departments');
    }
    if (resource === 'eureka') {
      if (!explicitModules.includes('eureka')) return false;
      if (targetDepartmentId === undefined || targetDepartmentId === null) {
        return true;
      }
      if (role === 'department_admin') {
        if (explicitDepts.length > 0) return explicitDepts.includes(targetDepartmentId);
        if (user.assignedDepartmentId) return user.assignedDepartmentId === targetDepartmentId;
        return false;
      }
      if (explicitDepts.length > 0) return explicitDepts.includes(targetDepartmentId);
      return true;
    }
    if (resource === 'pages' && (explicitModules.includes('pages') || hasExplicitPageScope)) {
      return true;
    }
    return explicitModules.includes(resource);
  }

  switch (resource) {
    case 'users':
    case 'settings':
    case 'audit_logs':
      return false;
    case 'sliders_events':
    case 'gallery':
    case 'directory':
      return role === 'content_editor';
    case 'categories':
    case 'leadership':
    case 'alumni':
    case 'conferences':
    case 'placements':
    case 'sports':
    case 'facilities':
    case 'tenders':
    case 'press_cutouts':
    case 'news_articles':
    case 'grievances':
      return role === 'content_editor' || role === 'iqac_officer';
    case 'eureka':
      if (role === 'content_editor' || role === 'iqac_officer') {
        if (targetDepartmentId !== undefined && targetDepartmentId !== null && explicitDepts.length > 0) {
          return explicitDepts.includes(targetDepartmentId);
        }
        return true;
      }
      if (role === 'department_admin') {
        if (explicitDepts.length > 0) {
          if (targetDepartmentId === undefined || targetDepartmentId === null) return true;
          return explicitDepts.includes(targetDepartmentId);
        }
        if (targetDepartmentId === undefined || targetDepartmentId === null) {
          return Boolean(user.assignedDepartmentId);
        }
        return user.assignedDepartmentId === targetDepartmentId;
      }
      return false;
    case 'pages':
      return (
        role === 'content_editor' ||
        role === 'iqac_officer' ||
        role === 'exam_controller' ||
        role === 'specific_page_editor' ||
        hasExplicitPageScope
      );
    case 'documents':
      return (
        role === 'iqac_officer' ||
        role === 'content_editor' ||
        role === 'exam_controller'
      );
    case 'departments':
      if (explicitDepts.length > 0) {
        if (targetDepartmentId === undefined || targetDepartmentId === null) return true;
        return explicitDepts.includes(targetDepartmentId);
      }
      if (role !== 'department_admin') return false;
      if (targetDepartmentId === undefined || targetDepartmentId === null) {
        return Boolean(user.assignedDepartmentId);
      }
      return user.assignedDepartmentId === targetDepartmentId;
    default:
      return false;
  }
}

export function canUserAccessCategory(
  user: RbacUserLike | null,
  categorySlug: string,
): boolean {
  if (!user || !user.isActive) return false;
  if (user.role === 'super_admin') return true;
  const allowedCats = user.allowedCategories ?? [];
  const allowedPages = user.allowedPageIds ?? [];
  if (allowedCats.length > 0) {
    return allowedCats.includes(categorySlug);
  }
  if (allowedPages.length > 0) {
    // User is restricted to explicit individual page IDs rather than full categories
    return false;
  }
  if (user.role === 'exam_controller') {
    return categorySlug === 'examination';
  }
  if (user.allowedModules?.includes('pages') && user.role === 'specific_page_editor') {
    return true;
  }
  return user.role === 'content_editor' || user.role === 'iqac_officer';
}

export const LEADERSHIP_GROUP_PRESETS = [
  'Statutory Officer',
  'Governing Body',
  'Internal Complaint Committee (ICC)',
  'Academic Leadership',
  'Board of Studies',
  'Finance Committee',
  'Academic Council',
  'Anti-Ragging Committee',
  'Student Grievance Redressal Committee (SGRC)',
] as const;

export function formatCommitteeGroupLabel(group?: string): string {
  const raw = (group || '').trim();
  if (!raw) return 'Leadership & Governance';
  switch (raw) {
    case 'statutory':
      return 'Statutory Officer';
    case 'governance':
      return 'Governing Body';
    case 'icc':
      return 'Internal Complaint Committee (ICC)';
    case 'academic_leadership':
      return 'Academic Leadership';
    default:
      return raw;
  }
}

export function sortByOrder<T extends { id: number; sortOrder?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ao = a.sortOrder ?? a.id;
    const bo = b.sortOrder ?? b.id;
    if (ao !== bo) return ao - bo;
    return a.id - b.id;
  });
}

export function swapArrayItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const next = [...items];
  const tmp = next[index];
  next[index] = next[target];
  next[target] = tmp;
  return next;
}

export function filterVisibleElements<T extends { isVisible?: boolean }>(items?: T[] | null): T[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item.isVisible !== false);
}

const VALID_PAGE_ELEMENT_TYPES = new Set<PageElementType>([
  'highlight_card',
  'download_link',
  'notice_card',
  'metric_row',
  'faq_item',
]);

export function normalizePageElements(raw: unknown): {
  elements: CmsPageElement[];
  error?: string;
} {
  if (raw === undefined || raw === null) {
    return { elements: [] };
  }
  if (!Array.isArray(raw)) {
    return { elements: [], error: 'Page elements must be an array.' };
  }
  const normalized: CmsPageElement[] = [];
  for (let idx = 0; idx < raw.length; idx += 1) {
    const row = raw[idx] as Record<string, unknown> | null;
    if (!row || typeof row !== 'object') continue;
    const title = String(row.title ?? '').trim();
    if (!title) continue;
    const rawType = String(row.elementType ?? 'highlight_card') as PageElementType;
    const elementType: PageElementType = VALID_PAGE_ELEMENT_TYPES.has(rawType)
      ? rawType
      : 'highlight_card';
    const rawUrl = String(row.url ?? '').trim();
    let cleanUrl: string | undefined;
    if (rawUrl) {
      const urlCheck = validateExternalDocumentUrl(rawUrl);
      if (!urlCheck.valid) {
        return {
          elements: [],
          error: `Element "${title}": ${urlCheck.reason || 'Invalid attachment or link URL.'}`,
        };
      }
      cleanUrl = urlCheck.normalizedUrl || rawUrl;
    }
    const sourceType: 'upload' | 'external' | undefined = cleanUrl
      ? row.sourceType === 'upload' || cleanUrl.startsWith('/uploads/')
        ? 'upload'
        : 'external'
      : undefined;
    normalized.push({
      id: Number(row.id) > 0 ? Number(row.id) : idx + 1,
      elementType,
      title,
      badge: String(row.badge ?? '').trim() || undefined,
      date: String(row.date ?? '').trim() || undefined,
      description: String(row.description ?? '').trim() || undefined,
      url: cleanUrl,
      sourceType,
      linkLabel: String(row.linkLabel ?? '').trim() || undefined,
      isVisible: row.isVisible !== false,
      sortOrder: idx + 1,
    });
  }
  return { elements: normalized };
}

export function canUserAccessPage(
  user: RbacUserLike | null,
  page: Pick<CmsPage, 'id' | 'categorySlug'>,
): boolean {
  if (!user || !user.isActive) return false;
  if (user.role === 'super_admin') return true;
  const allowedCats = user.allowedCategories ?? [];
  const allowedPages = user.allowedPageIds ?? [];
  if (allowedPages.length > 0) {
    return allowedPages.includes(page.id);
  }
  if (allowedCats.length > 0) {
    return allowedCats.includes(page.categorySlug);
  }
  if (user.role === 'exam_controller') {
    return page.categorySlug === 'examination';
  }
  if (user.allowedModules?.includes('pages') && user.role === 'specific_page_editor') {
    return true;
  }
  return user.role === 'content_editor' || user.role === 'iqac_officer';
}

export function filterDocuments(
  docs: CmsDocument[],
  category: string,
  query: string,
): CmsDocument[] {
  const q = query.trim().toLowerCase();
  return docs.filter((doc) => {
    const matchCategory = !category || category === 'All' || doc.category === category;
    if (!matchCategory) return false;
    if (!q) return true;
    return (
      doc.title.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q) ||
      doc.fileName.toLowerCase().includes(q)
    );
  });
}

export function searchCmsContent(
  query: string,
  db: Pick<
    CmsDatabase,
    'pages' | 'departments' | 'documents' | 'events' | 'conferences' | 'sports' | 'facilities' | 'tenders' | 'pressCoverage' | 'newsArticles' | 'eureka' | 'researchPortfolio'
  > & { settings?: CmsDatabase['settings']; gallery?: CmsDatabase['gallery'] },
): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const results: SearchResultItem[] = [];

  for (const page of db.pages) {
    if (!page.isPublished || !isRecordPublished(page)) continue;
    const plain = page.contentHtml.replace(/<[^>]+>/g, ' ').toLowerCase();
    if (
      page.title.toLowerCase().includes(q) ||
      page.subtitle.toLowerCase().includes(q) ||
      plain.includes(q)
    ) {
      results.push({
        id: `page-${page.id}`,
        type: 'page',
        title: page.title,
        subtitle: page.subtitle || 'UGC Mandatory Disclosure Page',
        url: `/page/${page.slug}`,
        meta: `UGC Disclosure · ${page.categorySlug.replace('-', ' ')}`,
      });
    }
  }

  for (const conf of db.conferences || []) {
    if (!conf.isPublished || !isRecordPublished(conf)) continue;
    if (
      conf.title.toLowerCase().includes(q) ||
      conf.shortName.toLowerCase().includes(q) ||
      conf.theme.toLowerCase().includes(q) ||
      conf.scope.toLowerCase().includes(q) ||
      (conf.posterItems || []).some((pi) => pi.title.toLowerCase().includes(q) || pi.authors.toLowerCase().includes(q))
    ) {
      results.push({
        id: `conf-${conf.id}`,
        type: 'conference',
        title: `${conf.shortName}: ${conf.title}`,
        subtitle: `${conf.scope} · ${conf.startDate} to ${conf.endDate}`,
        url: `/conference/${conf.slug}`,
        meta: `${conf.organizingDepartment} · ${conf.mode}`,
      });
    }
  }

  for (const fac of db.facilities?.items || []) {
    if (fac.isPublished === false || !isRecordPublished(fac)) continue;
    const plain = fac.descriptionHtml.replace(/<[^>]+>/g, ' ').toLowerCase();
    const cfMatch = (fac.customFields || []).some(
      (f) => f.label.toLowerCase().includes(q) || f.value.toLowerCase().includes(q),
    );
    if (
      fac.title.toLowerCase().includes(q) ||
      fac.category.toLowerCase().includes(q) ||
      fac.shortSummary.toLowerCase().includes(q) ||
      fac.locationBlock.toLowerCase().includes(q) ||
      plain.includes(q) ||
      cfMatch
    ) {
      results.push({
        id: `facility-${fac.id}`,
        type: 'facility',
        title: fac.title,
        subtitle: fac.shortSummary || `${fac.category} · ${fac.locationBlock}`,
        url: `/facilities?cat=${encodeURIComponent(fac.category)}`,
        meta: `${fac.category} · ${fac.capacity || fac.timings}`,
      });
    }
  }

  for (const sf of db.sports?.facilities || []) {
    if (!isRecordPublished(sf, 'moderationStatus')) continue;
    if (
      sf.name.toLowerCase().includes(q) ||
      sf.facilityType.toLowerCase().includes(q) ||
      sf.description.toLowerCase().includes(q)
    ) {
      results.push({
        id: `sports-fac-${sf.id}`,
        type: 'sports',
        title: sf.name,
        subtitle: `${sf.facilityType} · ${sf.dimensionsOrCapacity}`,
        url: '/sports?tab=facilities',
        meta: `Student Life · Sports Infrastructure`,
      });
    }
  }

  for (const se of db.sports?.events || []) {
    if (!isRecordPublished(se, 'moderationStatus')) continue;
    if (
      se.title.toLowerCase().includes(q) ||
      se.discipline.toLowerCase().includes(q) ||
      se.eventType.toLowerCase().includes(q)
    ) {
      results.push({
        id: `sports-ev-${se.id}`,
        type: 'sports',
        title: se.title,
        subtitle: `${se.eventType} · ${se.discipline} · ${se.eventDate}`,
        url: '/sports?tab=events',
        meta: `Sports Event · ${se.venue}`,
      });
    }
  }

  for (const sa of db.sports?.achievements || []) {
    if (!isRecordPublished(sa)) continue;
    if (
      sa.studentOrTeamName.toLowerCase().includes(q) ||
      sa.sportName.toLowerCase().includes(q) ||
      sa.eventName.toLowerCase().includes(q) ||
      sa.level.toLowerCase().includes(q)
    ) {
      results.push({
        id: `sports-ach-${sa.id}`,
        type: 'sports',
        title: `${sa.studentOrTeamName} — ${sa.medalOrRank}`,
        subtitle: `${sa.sportName} · ${sa.eventName}`,
        url: '/sports?tab=achievements',
        meta: `${sa.level} Achievement · ${sa.departmentCode}`,
      });
    }
  }

  for (const dept of db.departments) {
    if (dept.isPublished === false || !isRecordPublished(dept)) continue;
    if (
      dept.name.toLowerCase().includes(q) ||
      dept.code.toLowerCase().includes(q) ||
      dept.overview.toLowerCase().includes(q) ||
      dept.hodName.toLowerCase().includes(q)
    ) {
      results.push({
        id: `dept-${dept.id}`,
        type: 'department',
        title: dept.name,
        subtitle: `Head of Department: ${dept.hodName} · Intake ${dept.intakeCapacity}`,
        url: `/department/${dept.slug}`,
        meta: `Academic Department · ${dept.code}`,
      });
    }
    for (const sp of dept.subPages || []) {
      if (sp.isPublished === false || !isRecordPublished(sp)) continue;
      const spPlain = (sp.contentHtml || '').replace(/<[^>]+>/g, ' ').toLowerCase();
      if (
        sp.title.toLowerCase().includes(q) ||
        (sp.pageType || '').toLowerCase().includes(q) ||
        spPlain.includes(q)
      ) {
        results.push({
          id: `dept-sub-${dept.id}-${sp.id}`,
          type: 'department',
          title: `${dept.shortName}: ${sp.title}`,
          subtitle: `${dept.name} · ${sp.pageType === 'pg_programme' ? 'Postgraduate Programme' : sp.pageType === 'phd_programme' ? 'Ph.D. Research Centre' : 'Micro-Page'}`,
          url: `/department/${dept.slug}/${sp.slug}`,
          meta: `${dept.code} · Updated ${sp.updatedAt}`,
        });
      }
    }
    for (const fac of dept.faculty) {
      if (
        fac.name.toLowerCase().includes(q) ||
        fac.specialization.toLowerCase().includes(q) ||
        fac.designation.toLowerCase().includes(q)
      ) {
        results.push({
          id: `faculty-${fac.id}`,
          type: 'faculty',
          title: fac.name,
          subtitle: `${fac.designation} · ${dept.shortName}`,
          url: `/department/${dept.slug}/faculty`,
          meta: `${fac.qualification} · ${fac.specialization}`,
        });
      }
    }
  }

  for (const doc of db.documents) {
    if (!isRecordPublished(doc)) continue;
    if (
      doc.title.toLowerCase().includes(q) ||
      doc.category.toLowerCase().includes(q) ||
      doc.fileName.toLowerCase().includes(q)
    ) {
      const isExternal = doc.sourceType === 'external';
      results.push({
        id: `doc-${doc.id}`,
        type: 'document',
        title: doc.title,
        subtitle: isExternal
          ? `${doc.category} · External Link`
          : `${doc.category} · ${formatBytes(doc.fileSizeBytes)}`,
        url: `/quick-links?q=${encodeURIComponent(doc.title)}`,
        meta: `${isExternal ? 'External Document' : 'Downloadable PDF'} · ${doc.uploadedAt}`,
      });
    }
  }

  for (const ev of db.events) {
    if (!isRecordPublished(ev)) continue;
    if (
      ev.title.toLowerCase().includes(q) ||
      ev.summary.toLowerCase().includes(q) ||
      ev.category.toLowerCase().includes(q)
    ) {
      results.push({
        id: `event-${ev.id}`,
        type: 'notice',
        title: ev.title,
        subtitle: ev.summary,
        url: `/page/circulars-notices`,
        meta: `${ev.category} · ${ev.eventDate}`,
      });
    }
  }

  for (const alb of db.gallery || []) {
    if (!isRecordPublished(alb)) continue;
    const matchedMedia = (alb.photos || []).find(
      (ph) =>
        ph.caption.toLowerCase().includes(q) ||
        ph.altText.toLowerCase().includes(q) ||
        (ph.videoSource || '').toLowerCase().includes(q),
    );
    if (
      alb.title.toLowerCase().includes(q) ||
      alb.category.toLowerCase().includes(q) ||
      (alb.description || '').toLowerCase().includes(q) ||
      matchedMedia
    ) {
      const videoCount = (alb.photos || []).filter((p) => p.mediaType === 'video').length;
      const photoCount = Math.max(0, (alb.photos || []).length - videoCount);
      results.push({
        id: `gallery-${alb.id}`,
        type: 'gallery',
        title: alb.title,
        subtitle:
          matchedMedia?.caption ||
          alb.description ||
          `${alb.category} · ${photoCount} Photos · ${videoCount} Videos`,
        url: `/gallery?album=${encodeURIComponent(String(alb.id))}`,
        meta: `Picture & Video Gallery · ${alb.eventDate}`,
      });
    }
  }

  for (const rp of db.researchPortfolio?.projects || []) {
    if (!isRecordPublished(rp, 'moderationStatus')) continue;
    if (
      rp.title.toLowerCase().includes(q) ||
      rp.fundingAgency.toLowerCase().includes(q) ||
      rp.principalInvestigator.toLowerCase().includes(q) ||
      rp.departmentCode.toLowerCase().includes(q)
    ) {
      results.push({
        id: `research-proj-${rp.id}`,
        type: 'research',
        title: rp.title,
        subtitle: `${rp.fundingAgency} · PI: ${rp.principalInvestigator} (${rp.departmentCode})`,
        url: '/page/research-development-cell',
        meta: `Funded Research · ${rp.grantAmountLakhs} · ${rp.status}`,
      });
    }
  }

  for (const pat of db.researchPortfolio?.patents || []) {
    if (!isRecordPublished(pat, 'moderationStatus')) continue;
    if (
      pat.title.toLowerCase().includes(q) ||
      pat.itemType.toLowerCase().includes(q) ||
      pat.inventorsOrLead.toLowerCase().includes(q) ||
      pat.referenceNumber.toLowerCase().includes(q)
    ) {
      results.push({
        id: `research-pat-${pat.id}`,
        type: 'research',
        title: pat.title,
        subtitle: `${pat.itemType} · ${pat.inventorsOrLead}`,
        url: '/page/research-development-cell',
        meta: `${pat.referenceNumber} · ${pat.status}`,
      });
    }
  }

  for (const td of db.tenders?.items || []) {
    if (td.isPublished === false || !isRecordPublished(td, 'moderationStatus')) continue;
    const plainElig = (td.eligibilityHtml || '').replace(/<[^>]+>/g, ' ').toLowerCase();
    const cfMatch = (td.customFields || []).some(
      (f) => f.label.toLowerCase().includes(q) || f.value.toLowerCase().includes(q),
    );
    if (
      td.title.toLowerCase().includes(q) ||
      td.referenceNumber.toLowerCase().includes(q) ||
      td.category.toLowerCase().includes(q) ||
      td.departmentName.toLowerCase().includes(q) ||
      td.summary.toLowerCase().includes(q) ||
      plainElig.includes(q) ||
      cfMatch
    ) {
      results.push({
        id: `tender-${td.id}`,
        type: 'tender',
        title: `${td.referenceNumber}: ${td.title}`,
        subtitle: `${td.category} · Due ${td.submissionDeadline} · ${td.lifecycleStatus}`,
        url: `/tenders?ref=${encodeURIComponent(td.referenceNumber)}`,
        meta: `${td.procurementMode} · ${td.departmentName}`,
      });
    }
  }

  for (const pc of db.pressCoverage?.items || []) {
    if (pc.isPublished === false || !isRecordPublished(pc, 'moderationStatus')) continue;
    const cfMatch = (pc.customFields || []).some(
      (f: { label: string; value: string }) => f.label.toLowerCase().includes(q) || f.value.toLowerCase().includes(q),
    );
    if (
      pc.title.toLowerCase().includes(q) ||
      pc.publicationName.toLowerCase().includes(q) ||
      pc.editionOrLocation.toLowerCase().includes(q) ||
      pc.category.toLowerCase().includes(q) ||
      pc.description.toLowerCase().includes(q) ||
      (pc.journalistOrByline || '').toLowerCase().includes(q) ||
      cfMatch
    ) {
      results.push({
        id: `press-${pc.id}`,
        type: 'press',
        title: pc.title,
        subtitle: `${pc.publicationName} · ${pc.publicationDate} · ${pc.category}`,
        url: `/press-coverage?id=${encodeURIComponent(String(pc.id))}`,
        meta: `${pc.editionOrLocation || 'Press Cutout'}`,
      });
    }
  }

  for (const na of db.newsArticles?.items || []) {
    if (na.isPublished === false || !isRecordPublished(na, 'moderationStatus')) continue;
    const plain = (na.contentHtml || '').replace(/<[^>]+>/g, ' ').toLowerCase();
    const tagsStr = (na.tags || []).join(' ').toLowerCase();
    if (
      na.title.toLowerCase().includes(q) ||
      (na.subtitle || '').toLowerCase().includes(q) ||
      na.category.toLowerCase().includes(q) ||
      na.authorName.toLowerCase().includes(q) ||
      na.summary.toLowerCase().includes(q) ||
      plain.includes(q) ||
      tagsStr.includes(q)
    ) {
      results.push({
        id: `news-${na.id}`,
        type: 'news',
        title: na.title,
        subtitle: `${na.category} · By ${na.authorName} · ${na.publishedDate}`,
        url: `/news-articles?slug=${encodeURIComponent(na.slug)}`,
        meta: `News Desk · ${na.readingTimeMinutes || 3} min read`,
      });
    }
  }

  for (const ep of db.eureka?.posts || []) {
    if (ep.isPublished === false || !isRecordPublished(ep, 'moderationStatus')) continue;
    const plain = (ep.contentHtml || '').replace(/<[^>]+>/g, ' ').toLowerCase();
    const tagsStr = (ep.tags || []).join(' ').toLowerCase();
    if (
      ep.title.toLowerCase().includes(q) ||
      ep.departmentName.toLowerCase().includes(q) ||
      ep.departmentCode.toLowerCase().includes(q) ||
      ep.practiceCategory.toLowerCase().includes(q) ||
      ep.authorName.toLowerCase().includes(q) ||
      ep.summary.toLowerCase().includes(q) ||
      (ep.outcomesAndImpact || '').toLowerCase().includes(q) ||
      plain.includes(q) ||
      tagsStr.includes(q)
    ) {
      results.push({
        id: `eureka-${ep.id}`,
        type: 'eureka',
        title: ep.title,
        subtitle: `${ep.departmentCode} · ${ep.practiceCategory} · By ${ep.authorName}`,
        url: `/eureka?slug=${encodeURIComponent(ep.slug)}`,
        meta: `Eureka Innovation · ${ep.publishedDate}`,
      });
    }
  }

  const cp = db.settings?.creditsPage;
  const creditsKeywords = ['developer', 'developers', 'creator', 'creators', 'contributor', 'contributors', 'credits', 'team', 'author'];
  const matchesCredits =
    creditsKeywords.some((kw) => kw.includes(q) || q.includes(kw)) ||
    (cp?.pageTitle || '').toLowerCase().includes(q) ||
    (cp?.contributors || []).some(
      (c) =>
        c.isActive &&
        (c.name.toLowerCase().includes(q) ||
          c.role.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.contributions.toLowerCase().includes(q)),
    );
  if (matchesCredits) {
    results.push({
      id: 'page-credits',
      type: 'page',
      title: cp?.pageTitle || 'Platform Creators, Developers & Contributors',
      subtitle: cp?.organizationCredit || 'Portal Architecture & Attribution',
      url: '/credits',
      meta: `Attribution · ${cp?.projectVersion || 'Credits'}`,
    });
  }

  return results.slice(0, 24);
}
