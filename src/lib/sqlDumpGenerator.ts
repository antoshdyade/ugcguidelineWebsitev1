import fs from 'node:fs';
import path from 'node:path';
import type { CmsDatabase } from '../types/cms';
import {
  makeSelfHostedAssetUrlsRelative,
  rewriteDomainUrlsInValue,
} from './backupLogic';
import { normalizeFooterConfig } from './collegeFeaturesLogic';
import { normalizeTtsConfig } from './ttsReaderLogic';

export interface SqlDumpOptions {
  sourceBaseUrl?: string;
  targetDomainUrl?: string;
  portableRelativeUploads?: boolean;
  schemaSqlPath?: string;
  generatedAt?: string;
  createdBy?: string;
}

export function sqlEscapeValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const str = String(value);
  let escaped = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    switch (ch) {
      case '\0':
        escaped += '\\0';
        break;
      case '\b':
        escaped += '\\b';
        break;
      case '\n':
        escaped += '\\n';
        break;
      case '\r':
        escaped += '\\r';
        break;
      case '\t':
        escaped += '\\t';
        break;
      case '\x1a':
        escaped += '\\Z';
        break;
      case '\\':
        escaped += '\\\\';
        break;
      case "'":
        escaped += "\\'";
        break;
      case '"':
        escaped += '\\"';
        break;
      default:
        escaped += ch;
        break;
    }
  }
  return `'${escaped}'`;
}

function sqlIdent(name: string): string {
  if (!/^[a-zA-Z0-9_]+$/.test(name)) {
    throw new Error(`Unsafe SQL identifier rejected: "${name}"`);
  }
  return `\`${name}\``;
}

function insertRow(table: string, row: Record<string, unknown>): string {
  const cols = Object.keys(row);
  if (cols.length === 0) return '';
  const colSql = cols.map(sqlIdent).join(', ');
  const valSql = cols.map((c) => sqlEscapeValue(row[c])).join(', ');
  return `INSERT INTO ${sqlIdent(table)} (${colSql}) VALUES (${valSql});`;
}

function toJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function toMysqlDate(raw?: string | null, fallback = '2026-01-01'): string {
  const s = String(raw || '').trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : fallback;
}

function toMysqlDateTime(raw?: string | null): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const iso = s.replace('T', ' ').replace(/Z$/, '');
  const m = iso.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const time = m[2] ? `${m[2]}:${m[3] || '00'}` : '00:00:00';
  return `${m[1]} ${time}`;
}

function mapEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  const s = String(raw ?? '').trim();
  const exact = allowed.find((a) => a === s);
  if (exact) return exact;
  const lower = allowed.find((a) => a.toLowerCase() === s.toLowerCase());
  return lower ?? fallback;
}

/**
 * Converts React/Express asset URLs to portable PHP-friendly relative paths while leaving
 * external links (e.g. Google Drive, GeM, IEEE, custom target domains) completely unchanged.
 */
export function normalizeAssetUrlForPhpSql(rawUrl?: string | null, fallback = ''): string {
  const url = String(rawUrl || '').trim();
  if (!url) return fallback;
  if (/^\/uploads\//i.test(url)) return url.slice(1); // uploads/<file>
  if (/^\/assets\/aistudio\//i.test(url)) return `uploads/${path.basename(url)}`;
  if (/^\/assets\/images\//i.test(url)) return url.slice(1); // assets/images/<file>
  const bundledMap: [RegExp, string][] = [
    [/hero_campus_aerial[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/hero_campus.jpg'],
    [/hero_library_atrium[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/hero_library.jpg'],
    [/hero_robotics_lab[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/hero_robotics.jpg'],
    [/campus_convocation[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/convocation.jpg'],
    [/campus_facilities[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/campus_facilities.jpg'],
    [/leadership_principal[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/principal.jpg'],
    [/poster_session[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/poster_session.jpg'],
    [/sports_complex[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/sports_complex.jpg'],
    [/press_cutout_naac_award[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/press_naac_award.jpg'],
    [/press_cutout_placement_drive[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/press_placement_drive.jpg'],
    [/press_cutout_research_patent[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/press_research_patent.jpg'],
    [/news_academic_convocation[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/news_convocation.jpg'],
    [/news_innovation_hub[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/news_innovation_hub.jpg'],
    [/eureka_smart_pedagogy[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/eureka_pedagogy.jpg'],
    [/eureka_clean_tech_lab[^/]*\.(jpg|jpeg|png|webp)$/i, 'assets/images/eureka_clean_tech.jpg'],
  ];
  for (const [rx, target] of bundledMap) {
    if (rx.test(url)) return target;
  }
  return url;
}

/**
 * Extracts all `CREATE TABLE IF NOT EXISTS ... ENGINE=InnoDB;` DDL blocks from php-cms/database.sql
 * so the exported .sql dump can initialize a brand-new empty production MySQL database cleanly.
 */
export function extractSchemaDdlBlocks(schemaSql: string): string[] {
  const blocks: string[] = [];
  const regex = /CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+[`]?[a-zA-Z0-9_]+[`]?\s*\([\s\S]*?\)\s*ENGINE\s*=\s*InnoDB[^;]*;/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(schemaSql)) !== null) {
    blocks.push(m[0].trim());
  }
  return blocks;
}

export function buildMySqlDumpFromCmsDatabase(
  rawDb: CmsDatabase,
  options: SqlDumpOptions = {},
): string {
  const generatedAt = options.generatedAt || new Date().toISOString();
  const sourceBaseUrl = (options.sourceBaseUrl || '').trim().replace(/\/+$/, '');
  const targetDomainUrl = (options.targetDomainUrl || '').trim().replace(/\/+$/, '');

  // Clone and apply optional URL normalization / domain rewrite
  let db: CmsDatabase = structuredClone(rawDb);
  if (options.portableRelativeUploads !== false && sourceBaseUrl && !targetDomainUrl) {
    db = makeSelfHostedAssetUrlsRelative(db, sourceBaseUrl);
  }
  if (sourceBaseUrl && targetDomainUrl && sourceBaseUrl !== targetDomainUrl) {
    db = rewriteDomainUrlsInValue(db, sourceBaseUrl, targetDomainUrl);
    if (db.seo && db.seo.canonicalBaseUrl) {
      db.seo.canonicalBaseUrl = targetDomainUrl;
    }
  }

  const schemaPath =
    options.schemaSqlPath || path.resolve(process.cwd(), 'php-cms', 'database.sql');
  const ddlBlocks = fs.existsSync(schemaPath)
    ? extractSchemaDdlBlocks(fs.readFileSync(schemaPath, 'utf-8'))
    : [];

  const lines: string[] = [
    '-- ============================================================================',
    `-- ${db.settings?.shortCode || 'SVCOER'} CMS — Complete Portable MySQL / MariaDB Database Backup`,
    `-- Generated: ${generatedAt}`,
    `-- Exported By: ${options.createdBy || 'Super Admin'}`,
    sourceBaseUrl ? `-- Source Domain: ${sourceBaseUrl}` : '-- Source Domain: (auto)',
    targetDomainUrl
      ? `-- Pre-Rewritten Target Domain: ${targetDomainUrl}`
      : '-- URL Mode: Portable relative / source-preserving (import on any domain or subdomain)',
    '-- Compatible with: MySQL 8.x / MariaDB 10.4+ (Webmin, Virtualmin, cPanel, phpMyAdmin, CLI)',
    '-- NOTE: Safe to import into an empty database OR an existing CMS database.',
    '-- ============================================================================',
    '',
    'SET NAMES utf8mb4;',
    'SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";',
    'SET FOREIGN_KEY_CHECKS = 0;',
    '',
  ];

  // 1. Full schema DDL so empty production databases bootstrap with zero manual steps
  if (ddlBlocks.length > 0) {
    lines.push('-- ---- 1. Table Schema (CREATE TABLE IF NOT EXISTS) ----');
    for (const ddl of ddlBlocks) {
      lines.push(ddl);
      lines.push('');
    }
  }

  lines.push('-- ---- 2. Live Website Data Snapshot ----');

  const emitTable = (table: string, rows: Record<string, unknown>[]) => {
    lines.push(`-- Table: ${table} (${rows.length} rows)`);
    lines.push(`DELETE FROM ${sqlIdent(table)};`);
    for (const r of rows) {
      lines.push(insertRow(table, r));
    }
    lines.push('');
  };

  // site_settings
  const s = db.settings;
  if (s) {
    emitTable('site_settings', [
      {
        id: 1,
        trust_name: s.trustName || '',
        institution_name: s.institutionName || 'SVCOER',
        short_code: s.shortCode || 'SVCOER',
        logo_url: normalizeAssetUrlForPhpSql(s.logoUrl, ''),
        affiliation: s.affiliation || '',
        aicte_code: s.aicteCode || '',
        dte_code: s.dteCode || '',
        address: s.address || '',
        phone: s.phone || '',
        email: s.email || '',
        emergency_helpline: s.emergencyHelpline || '',
        anti_ragging_helpline: s.antiRaggingHelpline || '',
        default_palette_id: s.defaultPaletteId || 'royal-navy',
        primary_color: s.primaryColor || '#0F294A',
        secondary_color: s.secondaryColor || '#B45309',
        about_summary: s.aboutSummary || '',
        about_image_url: normalizeAssetUrlForPhpSql(s.aboutImageUrl, 'assets/images/hero_campus.jpg'),
        vision_text: s.visionText || '',
        mission_text: Array.isArray(s.missionItems) ? s.missionItems.join('\n') : '',
        recruiters: Array.isArray(s.recruiters) ? s.recruiters.join(', ') : '',
        home_sections_json: toJson(s.homeSections || {}),
        highlights_json: toJson(s.highlightsStats || []),
        approved_bodies_json: toJson(s.approvedBodies || []),
        map_embed_query: s.mapEmbedQuery || 'Pandharpur,Maharashtra,India',
      },
    ]);
  }

  // departments + subpages + faculty + labs
  const deptRows: Record<string, unknown>[] = [];
  const subPageRows: Record<string, unknown>[] = [];
  const facultyRows: Record<string, unknown>[] = [];
  const labRows: Record<string, unknown>[] = [];
  let nextSubId = 1;
  let nextFacId = 1;
  let nextLabId = 1;

  for (const d of db.departments || []) {
    deptRows.push({
      id: d.id,
      slug: d.slug,
      code: d.code,
      name: d.name,
      short_name: d.shortName,
      established_year: d.establishedYear || 2000,
      intake_capacity: d.intakeCapacity || 60,
      nba_status: d.nbaStatus || '',
      hod_name: d.hodName || '',
      hod_message: d.hodMessage || '',
      overview: d.overview || '',
      vision: d.vision || '',
      mission: Array.isArray(d.mission) ? d.mission.join('\n') : String(d.mission || ''),
      hero_image_url: normalizeAssetUrlForPhpSql(d.heroImageUrl, 'assets/images/hero_robotics.jpg'),
      library_json: d.library ? toJson(d.library) : null,
      faculty_field_schema_json: d.facultyFieldSchema ? toJson(d.facultyFieldSchema) : null,
      is_published: d.isPublished !== false ? 1 : 0,
      is_shareable: d.isShareable !== false ? 1 : 0,
      status: mapEnum(d.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: d.sortOrder ?? d.id,
    });

    for (const sp of d.subPages || []) {
      const photos = (sp.photos || []).map((ph) => ({
        ...ph,
        imageUrl: normalizeAssetUrlForPhpSql(ph.imageUrl, ph.imageUrl),
      }));
      const items = (sp.items || []).map((it) => ({
        ...it,
        url: it.url ? normalizeAssetUrlForPhpSql(it.url, it.url) : it.url,
      }));
      subPageRows.push({
        id: Number(sp.id) > 0 ? sp.id : nextSubId++,
        department_id: d.id,
        slug: sp.slug,
        title: sp.title,
        page_type: sp.pageType || 'general',
        content_html: sp.contentHtml || '',
        photos_json: photos.length > 0 ? toJson(photos) : null,
        items_json: items.length > 0 ? toJson(items) : null,
        sort_order: sp.sortOrder ?? 1,
        is_published: sp.isPublished !== false ? 1 : 0,
        is_shareable: sp.isShareable !== false ? 1 : 0,
        status: mapEnum(sp.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
        updated_at: toMysqlDate(sp.updatedAt),
      });
    }

    for (const f of d.faculty || []) {
      facultyRows.push({
        id: Number(f.id) > 0 ? f.id : nextFacId++,
        department_id: d.id,
        name: f.name,
        designation: f.designation,
        qualification: f.qualification,
        specialization: f.specialization,
        email: f.email || '',
        phone: f.phone || null,
        experience_years: Math.max(0, Math.min(255, Number(f.experienceYears || 0))),
        photo_url: normalizeAssetUrlForPhpSql(f.photoUrl, 'assets/images/principal.jpg'),
        external_profile_url: f.externalProfileUrl || null,
        external_profile_label: f.externalProfileLabel || null,
        custom_fields_json: f.customFields ? toJson(f.customFields) : null,
        is_hod: f.isHod ? 1 : 0,
        sort_order: f.sortOrder ?? 1,
      });
    }

    for (const lab of d.labs || []) {
      labRows.push({
        id: Number(lab.id) > 0 ? lab.id : nextLabId++,
        department_id: d.id,
        name: lab.name,
        area_sqft: Number(lab.areaSqFt || 0),
        equipment_summary: lab.equipmentSummary || '',
        incharge: lab.incharge || '',
        photo_url: lab.photoUrl ? normalizeAssetUrlForPhpSql(lab.photoUrl, '') : null,
        sort_order: lab.sortOrder ?? 1,
      });
    }
  }

  emitTable('departments', deptRows);
  emitTable('department_subpages', subPageRows);
  emitTable('faculty', facultyRows);
  emitTable('department_labs', labRows);

  // users (preserves email, role, RBAC grants & hashed passwords)
  // Note: Express uses scrypt hashes; setup.php can re-hash PHP password_hash() defaults if switching runtimes.
  emitTable(
    'users',
    (db.users || []).map((u) => ({
      id: u.id,
      full_name: u.fullName,
      email: u.email,
      password_hash: u.passwordHash || '',
      role: mapEnum(
        u.role,
        ['super_admin', 'content_editor', 'department_admin', 'iqac_officer', 'exam_controller', 'specific_page_editor'] as const,
        'content_editor',
      ),
      assigned_department_id: u.assignedDepartmentId ?? null,
      allowed_categories_json: u.allowedCategories ? toJson(u.allowedCategories) : null,
      allowed_page_ids_json: u.allowedPageIds ? toJson(u.allowedPageIds) : null,
      allowed_modules_json: u.allowedModules ? toJson(u.allowedModules) : null,
      allowed_department_ids_json: u.allowedDepartmentIds ? toJson(u.allowedDepartmentIds) : null,
      is_active: u.isActive !== false ? 1 : 0,
      last_login_at: toMysqlDateTime(u.lastLoginAt),
    })),
  );

  // categories
  const catSlugToId = new Map<string, number>();
  const catRows = (db.categories || []).map((c) => {
    catSlugToId.set(c.slug, c.id);
    return {
      id: c.id,
      slug: c.slug,
      name: c.name,
      short_label: c.shortLabel || '',
      ugc_code: c.ugcCode || '',
      description: c.description || '',
      show_in_menu: c.showInMenu !== false ? 1 : 0,
      menu_location: mapEnum(c.menuLocation, ['main', 'more', 'hidden'] as const, c.showInMenu === false ? 'hidden' : 'main'),
      show_on_home: c.showOnHome !== false ? 1 : 0,
      sort_order: c.sortOrder ?? c.id,
    };
  });
  emitTable('categories', catRows);
  const fallbackCatId = catRows[0]?.id ?? 1;

  // pages (including structured elements_json)
  emitTable(
    'pages',
    (db.pages || []).map((p) => {
      const normalizedElements = Array.isArray(p.elements)
        ? p.elements.map((el) => ({
            ...el,
            url: el.url ? normalizeAssetUrlForPhpSql(el.url, el.url) : el.url,
          }))
        : null;
      return {
        id: p.id,
        category_id: catSlugToId.get(p.categorySlug) ?? fallbackCatId,
        slug: p.slug,
        title: p.title,
        subtitle: p.subtitle || '',
        content_html: p.contentHtml || '',
        meta_description: p.metaDescription || '',
        attached_pdf_url: p.attachedPdfUrl ? normalizeAssetUrlForPhpSql(p.attachedPdfUrl, p.attachedPdfUrl) : null,
        attached_pdf_label: p.attachedPdfLabel || null,
        elements_json: normalizedElements && normalizedElements.length > 0 ? toJson(normalizedElements) : null,
        is_published: p.isPublished !== false ? 1 : 0,
        status: mapEnum(p.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
        show_share_bar: p.showShareBar !== false ? 1 : 0,
        is_shareable: p.isShareable !== false ? 1 : 0,
        sort_order: p.sortOrder ?? p.id,
        updated_by: p.updatedBy || 'Super Admin',
        updated_at: toMysqlDate(p.updatedAt),
      };
    }),
  );

  // leadership_profiles
  emitTable(
    'leadership_profiles',
    (db.leadership || []).map((lp) => ({
      id: lp.id,
      role_title: lp.roleTitle,
      name: lp.name,
      qualification: lp.qualification,
      email: lp.email || '',
      phone: lp.phone || '',
      photo_url: normalizeAssetUrlForPhpSql(lp.photoUrl, 'assets/images/principal.jpg'),
      bio: lp.bio || '',
      committee_group: lp.committeeGroup || 'Statutory Officer',
      status: mapEnum(lp.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: lp.sortOrder ?? lp.id,
    })),
  );

  // sliders
  emitTable(
    'sliders',
    (db.sliders || []).map((sl) => ({
      id: sl.id,
      title: sl.title,
      caption: sl.caption || '',
      image_url: normalizeAssetUrlForPhpSql(sl.imageUrl, 'assets/images/hero_campus.jpg'),
      cta_label: sl.ctaLabel || 'Learn More',
      cta_link: sl.ctaLink || 'page.php?slug=about-overview',
      sort_order: sl.sortOrder ?? sl.id,
      is_active: sl.isActive !== false ? 1 : 0,
      status: mapEnum(sl.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
    })),
  );

  // ticker_items
  emitTable(
    'ticker_items',
    (db.ticker || []).map((tk) => ({
      id: tk.id,
      text: tk.text,
      link_url: normalizeAssetUrlForPhpSql(tk.linkUrl, '#'),
      badge_text: tk.badgeText || 'Notice',
      is_active: tk.isActive !== false ? 1 : 0,
      status: mapEnum(tk.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: tk.sortOrder ?? tk.id,
    })),
  );

  // campus_events
  emitTable(
    'campus_events',
    (db.events || []).map((ev) => ({
      id: ev.id,
      title: ev.title,
      event_date: toMysqlDate(ev.eventDate),
      category: String(ev.category || 'Notice').trim().slice(0, 80) || 'Notice',
      summary: ev.summary || '',
      content_html: ev.contentHtml || '',
      image_url: normalizeAssetUrlForPhpSql(ev.imageUrl, ''),
      is_featured: ev.isFeatured ? 1 : 0,
      is_shareable: ev.isShareable !== false ? 1 : 0,
      status: mapEnum(ev.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: ev.sortOrder ?? ev.id,
    })),
  );

  // documents (Quick Links, Question Papers, Results — uploaded files + external Drive links)
  emitTable(
    'documents',
    (db.documents || []).map((doc) => ({
      id: doc.id,
      title: doc.title,
      category: doc.category || 'Circulars',
      source_type: doc.sourceType || (String(doc.fileUrl || '').startsWith('http') ? 'external' : 'upload'),
      file_url: normalizeAssetUrlForPhpSql(doc.fileUrl, ''),
      file_name: doc.fileName || '',
      file_size_bytes: Math.max(0, Number(doc.fileSizeBytes || 0)),
      mime_type: doc.mimeType || 'application/pdf',
      uploaded_at: toMysqlDate(doc.uploadedAt),
      uploaded_by: doc.uploadedBy || 'Super Admin',
      is_quick_link: doc.isQuickLink !== false ? 1 : 0,
      status: mapEnum(doc.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: doc.sortOrder ?? doc.id,
    })),
  );

  // gallery_albums & gallery_photos (photos + uploaded/embedded videos)
  const albumRows: Record<string, unknown>[] = [];
  const photoRows: Record<string, unknown>[] = [];
  let nextPhotoId = 1;
  for (const alb of db.gallery || []) {
    albumRows.push({
      id: alb.id,
      title: alb.title,
      category: alb.category || 'Campus',
      event_date: toMysqlDate(alb.eventDate),
      cover_url: normalizeAssetUrlForPhpSql(alb.coverUrl, 'assets/images/hero_campus.jpg'),
      description: alb.description || '',
      is_shareable: alb.isShareable !== false ? 1 : 0,
      status: mapEnum(alb.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: alb.sortOrder ?? alb.id,
    });
    let idx = 1;
    for (const ph of alb.photos || []) {
      const isVid = ph.mediaType === 'video' || Boolean(ph.videoUrl);
      photoRows.push({
        id: Number(ph.id) > 0 ? ph.id : nextPhotoId++,
        album_id: alb.id,
        media_type: isVid ? 'video' : 'photo',
        image_url: normalizeAssetUrlForPhpSql(ph.imageUrl, 'assets/images/hero_campus.jpg'),
        caption: ph.caption || '',
        alt_text: ph.altText || ph.caption || alb.title,
        video_url: isVid ? normalizeAssetUrlForPhpSql(ph.videoUrl, '') : '',
        video_source: isVid ? (ph.videoSource || 'embed_url') : '',
        duration_label: ph.durationLabel || '',
        sort_order: ph.sortOrder ?? idx,
      });
      idx += 1;
    }
  }
  emitTable('gallery_albums', albumRows);
  emitTable('gallery_photos', photoRows);

  // telephone_directory
  emitTable(
    'telephone_directory',
    (db.telephoneDirectory || []).map((td) => ({
      id: td.id,
      section: td.section,
      officer_name: td.officerName,
      designation: td.designation,
      extension: td.extension || '',
      direct_phone: td.directPhone || '',
      email: td.email || '',
      status: mapEnum(td.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: td.sortOrder ?? td.id,
    })),
  );

  // audit_logs
  emitTable(
    'audit_logs',
    (db.auditLogs || []).map((al) => ({
      id: al.id,
      actor_email: al.actorEmail || '',
      actor_role: al.actorRole || 'super_admin',
      action: al.action || '',
      entity_type: al.entityType || '',
      entity_title: String(al.entityTitle || '').slice(0, 255),
      created_at: toMysqlDateTime(al.timestamp) || toMysqlDateTime(generatedAt),
    })),
  );

  // custom_home_components
  emitTable(
    'custom_home_components',
    (s?.customHomeComponents || []).map((chc) => ({
      id: chc.id,
      title: chc.title,
      placement: mapEnum(chc.placement, ['after-hero', 'after-about', 'after-depts', 'before-footer'] as const, 'after-hero'),
      html_content: chc.contentHtml || '',
      sort_order: chc.sortOrder ?? chc.id,
      is_active: chc.isActive !== false ? 1 : 0,
      status: mapEnum(chc.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
    })),
  );

  // alumni tables
  const alum = db.alumni;
  emitTable(
    'alumni_profiles',
    (alum?.profiles || []).map((ap) => ({
      id: ap.id,
      full_name: ap.fullName,
      email: ap.email,
      password_hash: ap.passwordHash || '',
      phone: ap.phone || null,
      graduation_year: ap.graduationYear || 2020,
      department_code: ap.departmentCode || 'CSE',
      department_name: ap.departmentName || 'Computer Science & Engineering',
      degree: ap.degree || 'B.Tech',
      current_company: ap.currentCompany || null,
      designation: ap.designation || null,
      location: ap.location || null,
      chapter: ap.chapter || 'Pandharpur Home Chapter',
      linkedin_url: ap.linkedinUrl || null,
      photo_url: normalizeAssetUrlForPhpSql(ap.photoUrl, 'assets/images/principal.jpg'),
      bio: ap.bio || null,
      open_to_mentorship: ap.openToMentorship ? 1 : 0,
      is_featured: ap.isFeatured ? 1 : 0,
      status: mapEnum(ap.status, ['approved', 'pending', 'rejected'] as const, 'pending'),
      sort_order: ap.sortOrder ?? ap.id,
      registered_at: toMysqlDate(ap.registeredAt),
    })),
  );

  emitTable(
    'alumni_jobs',
    (alum?.jobs || []).map((aj) => ({
      id: aj.id,
      title: aj.title,
      company: aj.company,
      location: aj.location,
      job_type: aj.jobType || 'Full-Time',
      department_focus: aj.departmentFocus || 'ALL',
      experience_range: aj.experienceRange || '0-2 Years',
      compensation: aj.compensation || null,
      description: aj.description || '',
      apply_url_or_email: aj.applyUrlOrEmail || '',
      posted_by_alumni_name: aj.postedByAlumniName || '',
      posted_by_batch: aj.postedByBatch || '',
      deadline_date: aj.deadlineDate ? toMysqlDate(aj.deadlineDate) : null,
      status: mapEnum(aj.status, ['open', 'pending', 'closed'] as const, 'open'),
      posted_at: toMysqlDate(aj.postedAt),
      sort_order: aj.sortOrder ?? aj.id,
    })),
  );

  emitTable(
    'alumni_events',
    (alum?.events || []).map((ae) => ({
      id: ae.id,
      title: ae.title,
      chapter: ae.chapter,
      event_date: toMysqlDate(ae.eventDate),
      venue: ae.venue,
      organizer: ae.organizer,
      description: ae.description || '',
      banner_url: normalizeAssetUrlForPhpSql(ae.bannerUrl, 'assets/images/convocation.jpg'),
      registration_url: ae.registrationUrl || null,
      rsvp_count: Math.max(0, Number(ae.rsvpCount || 0)),
      is_active: ae.isActive !== false ? 1 : 0,
      sort_order: ae.sortOrder ?? ae.id,
    })),
  );

  emitTable(
    'alumni_discussion_topics',
    (alum?.discussionTopics || []).map((t) => ({
      id: t.id,
      slug: t.slug,
      title: t.title,
      description: t.description || null,
      is_active: t.isActive !== false ? 1 : 0,
      sort_order: t.sortOrder ?? t.id,
    })),
  );

  const postRows: Record<string, unknown>[] = [];
  const commentRows: Record<string, unknown>[] = [];
  let nextCommentId = 1;
  for (const post of alum?.discussions || []) {
    postRows.push({
      id: post.id,
      topic_id: post.topicId,
      author_alumni_id: Number(post.authorAlumniId || 0),
      author_name: post.authorName,
      author_batch: post.authorBatch || '',
      author_role: post.authorDesignation || null,
      title: post.title,
      summary: null,
      content: post.content || '',
      status: mapEnum(post.status, ['approved', 'pending', 'rejected'] as const, 'approved'),
      is_pinned: post.isPinned ? 1 : 0,
      created_at: String(post.createdAt || generatedAt).slice(0, 32),
      updated_at: String(post.updatedAt || post.createdAt || generatedAt).slice(0, 32),
    });
    for (const cm of post.comments || []) {
      commentRows.push({
        id: Number(cm.id) > 0 ? cm.id : nextCommentId++,
        post_id: post.id,
        author_alumni_id: Number(cm.authorAlumniId || 0),
        author_name: cm.authorName,
        author_batch: cm.authorBatch || '',
        body: cm.content || '',
        created_at: String(cm.createdAt || generatedAt).slice(0, 32),
      });
    }
  }
  emitTable('alumni_discussion_posts', postRows);
  emitTable('alumni_discussion_comments', commentRows);

  emitTable(
    'alumni_achievers',
    (alum?.achievers || []).map((ac) => ({
      id: ac.id,
      full_name: ac.fullName,
      batch_year: Number(ac.batchYear || 2020),
      department_code: ac.departmentCode || 'CSE',
      designation: ac.designation || null,
      organization: ac.organization || null,
      award_title: ac.awardTitle,
      citation: ac.citation || null,
      photo_url: normalizeAssetUrlForPhpSql(ac.photoUrl, 'assets/images/principal.jpg'),
      linkedin_url: ac.linkedinUrl || null,
      sort_order: ac.sortOrder ?? ac.id,
    })),
  );

  emitTable(
    'alumni_pledges',
    (alum?.pledges || []).map((pl) => ({
      id: pl.id,
      full_name: pl.fullName,
      email: pl.email,
      phone: pl.phone || null,
      batch_year: Number(pl.batchYear || 2020),
      department_code: pl.departmentCode || 'CSE',
      pledge_type: pl.pledgeType || 'Scholarship Fund',
      amount_or_support: pl.amountOrSupport || '',
      message: pl.message || null,
      status: mapEnum(pl.status, ['pending', 'acknowledged', 'fulfilled'] as const, 'pending'),
      submitted_at: String(pl.submittedAt || generatedAt).slice(0, 32),
    })),
  );

  // conferences & submissions & registrations
  emitTable(
    'conferences',
    (db.conferences || []).map((cf) => ({
      id: cf.id,
      slug: cf.slug,
      title: cf.title,
      short_name: cf.shortName,
      scope: cf.scope || 'International Conference',
      theme: cf.theme || '',
      start_date: toMysqlDate(cf.startDate),
      end_date: toMysqlDate(cf.endDate),
      venue: cf.venue || '',
      mode: cf.mode || 'Hybrid (On-Campus + Online)',
      organizing_department: cf.organizingDepartment || '',
      indexing_partners_json: toJson(cf.indexingPartners || []),
      contact_email: cf.contactEmail || '',
      contact_phone: cf.contactPhone || '',
      banner_url: normalizeAssetUrlForPhpSql(cf.bannerUrl, 'assets/images/hero_campus.jpg'),
      hero_slides_json: cf.heroSlides ? toJson(cf.heroSlides) : null,
      overview_html: cf.overviewHtml || '',
      cfp_html: cf.cfpHtml || '',
      tracks_json: toJson(cf.tracks || []),
      important_dates_json: toJson(cf.importantDates || []),
      people_json: toJson(cf.people || []),
      schedule_json: toJson(cf.schedule || []),
      fee_tiers_json: toJson(cf.feeTiers || []),
      submission_mode: mapEnum(cf.submissionMode, ['internal', 'external', 'closed'] as const, 'internal'),
      external_submission_url: cf.externalSubmissionUrl || null,
      external_submission_label: cf.externalSubmissionLabel || null,
      submission_instructions_html: cf.submissionInstructionsHtml || null,
      enable_poster_presentation: cf.enablePosterPresentation !== false ? 1 : 0,
      poster_dimensions: cf.posterDimensions || null,
      poster_guidelines_html: cf.posterGuidelinesHtml || null,
      poster_template_url: cf.posterTemplateUrl ? normalizeAssetUrlForPhpSql(cf.posterTemplateUrl, cf.posterTemplateUrl) : null,
      poster_prizes_text: cf.posterPrizesText || null,
      poster_items_json: cf.posterItems ? toJson(cf.posterItems) : null,
      custom_sections_json: cf.customSections ? toJson(cf.customSections) : null,
      is_published: cf.isPublished !== false ? 1 : 0,
      is_featured: cf.isFeatured ? 1 : 0,
      is_shareable: cf.isShareable !== false ? 1 : 0,
      status: mapEnum(cf.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: cf.sortOrder ?? cf.id,
    })),
  );

  const subStatusMap: Record<string, string> = {
    submitted: 'Submitted',
    under_review: 'Under Review',
    revision_required: 'Revision Requested',
    accepted: 'Accepted',
    rejected: 'Rejected',
  };
  emitTable(
    'conference_submissions',
    (db.conferenceSubmissions || []).map((cs) => ({
      id: cs.id,
      conference_id: cs.conferenceId,
      tracking_code: cs.trackingCode,
      paper_title: cs.paperTitle,
      track_title: cs.trackTitle,
      presentation_type: cs.presentationType || 'Oral Paper Presentation',
      author_name: cs.authorName,
      author_email: cs.authorEmail,
      author_phone: cs.authorPhone || null,
      affiliation: cs.affiliation,
      co_authors: cs.coAuthors || null,
      abstract_text: cs.abstractText,
      manuscript_url: cs.manuscriptUrl ? normalizeAssetUrlForPhpSql(cs.manuscriptUrl, cs.manuscriptUrl) : null,
      status: subStatusMap[cs.status] || 'Submitted',
      reviewer_notes: cs.reviewerNote || null,
      submitted_at: String(cs.submittedAt || generatedAt).slice(0, 32),
    })),
  );

  const regStatusMap: Record<string, string> = {
    registered: 'Pending',
    verified: 'Confirmed',
    cancelled: 'Cancelled',
  };
  emitTable(
    'conference_registrations',
    (db.conferenceRegistrations || []).map((cr) => ({
      id: cr.id,
      conference_id: cr.conferenceId,
      registration_code: cr.regCode,
      attendee_name: cr.attendeeName,
      email: cr.email,
      phone: cr.phone || null,
      affiliation: cr.affiliation,
      fee_category: cr.feeCategory,
      paper_id_ref: cr.paperTrackingCode || null,
      payment_ref: cr.paymentRef || null,
      status: regStatusMap[cr.status] || 'Pending',
      registered_at: String(cr.registeredAt || generatedAt).slice(0, 32),
    })),
  );

  // placements
  const pl = db.placements;
  emitTable(
    'placement_stats',
    (pl?.stats || []).map((ps) => ({
      id: ps.id,
      academic_year: ps.academicYear,
      branch: ps.branch,
      eligible_students: Number(ps.eligibleStudents || 0),
      placed_students: Number(ps.placedStudents || 0),
      highest_package_lpa: Number(ps.highestPackageLpa || 0),
      average_package_lpa: Number(ps.averagePackageLpa || 0),
      top_recruiters_list: ps.topRecruitersList || null,
      status: mapEnum(ps.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: ps.sortOrder ?? ps.id,
    })),
  );

  emitTable(
    'placement_stories',
    (pl?.stories || []).map((st) => ({
      id: st.id,
      entry_type: st.entryType || 'Campus Placement',
      headline: st.headline || null,
      student_name: st.studentName,
      batch_year: st.batchYear || '',
      branch: st.branch || '',
      company: st.company || '',
      role_title: st.roleOrAward || 'Placed Student',
      package_lpa: st.packageLpa || '',
      photo_url: normalizeAssetUrlForPhpSql(st.photoUrl, 'assets/images/principal.jpg'),
      quote_text: st.quote || null,
      is_featured: st.isFeatured ? 1 : 0,
      is_shareable: st.isShareable !== false ? 1 : 0,
      status: mapEnum(st.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: st.sortOrder ?? st.id,
    })),
  );

  emitTable(
    'placement_notices',
    (pl?.notices || []).map((pn) => ({
      id: pn.id,
      title: pn.title,
      notice_date: pn.noticeDate,
      category: pn.category || 'Campus Drive Circular',
      summary: pn.summary || null,
      attachment_url: pn.attachmentUrl ? normalizeAssetUrlForPhpSql(pn.attachmentUrl, pn.attachmentUrl) : null,
      link_label: pn.linkLabel || null,
      is_pinned: pn.isPinned ? 1 : 0,
      is_shareable: pn.isShareable !== false ? 1 : 0,
      status: mapEnum(pn.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: pn.sortOrder ?? pn.id,
    })),
  );

  emitTable(
    'placement_custom_sections',
    (pl?.customSections || []).map((pcs) => ({
      id: pcs.id,
      title: pcs.title,
      subtitle: pcs.subtitle || null,
      section_type: mapEnum(pcs.sectionType, ['table', 'cards', 'brochure', 'html'] as const, 'table'),
      html_content: pcs.htmlContent || null,
      payload_json: toJson({
        tableHeaders: pcs.tableHeaders || [],
        tableRows: pcs.tableRows || [],
        cards: pcs.cards || [],
      }),
      cta_label: pcs.ctaLabel || null,
      cta_url: pcs.ctaUrl ? normalizeAssetUrlForPhpSql(pcs.ctaUrl, pcs.ctaUrl) : null,
      is_published: pcs.isPublished !== false ? 1 : 0,
      status: mapEnum(pcs.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: pcs.sortOrder ?? pcs.id,
    })),
  );

  // grievances
  const grievStatusMap: Record<string, string> = {
    submitted: 'Open',
    in_review: 'Under Review',
    resolved: 'Resolved',
    closed: 'Resolved',
  };
  emitTable(
    'grievances',
    (db.grievances || []).map((gr) => ({
      id: gr.id,
      ticket_code: gr.ticketCode,
      complainant_name: gr.complainantName,
      email: gr.email,
      phone: gr.phone || null,
      reporter_role: gr.complainantRole || 'Student',
      category: gr.category,
      subject: gr.subject,
      description: gr.description,
      urgency: mapEnum(gr.urgency, ['Normal', 'High', 'Urgent'] as const, 'Normal'),
      is_anonymous: gr.isAnonymous ? 1 : 0,
      attachment_url: gr.attachmentUrl ? normalizeAssetUrlForPhpSql(gr.attachmentUrl, gr.attachmentUrl) : null,
      status: grievStatusMap[gr.status] || 'Open',
      resolution_note: gr.resolutionNote || null,
      submitted_at: String(gr.submittedAt || generatedAt).slice(0, 32),
      updated_at: String(gr.updatedAt || gr.submittedAt || generatedAt).slice(0, 32),
    })),
  );

  // sports tables
  const sp = db.sports;
  emitTable(
    'sports_facilities',
    (sp?.facilities || []).map((sf) => ({
      id: sf.id,
      name: sf.name,
      facility_type: sf.facilityType || 'Outdoor Ground / Track',
      dimensions_or_capacity: sf.dimensionsOrCapacity || null,
      timings: sf.timings || null,
      incharge_name: sf.inchargeName || null,
      description: sf.description || null,
      image_url: normalizeAssetUrlForPhpSql(sf.imageUrl, 'assets/images/sports_complex.jpg'),
      custom_fields_json: sf.customFields ? toJson(sf.customFields) : null,
      is_published: sf.isPublished !== false ? 1 : 0,
      status: mapEnum(sf.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: sf.sortOrder ?? sf.id,
    })),
  );

  emitTable(
    'sports_events',
    (sp?.events || []).map((se) => ({
      id: se.id,
      title: se.title,
      event_type: se.eventType || 'Annual Sports Meet',
      discipline: se.discipline || 'Multi-Sport',
      event_date: se.eventDate,
      venue: se.venue,
      organizer: se.organizer || null,
      status: mapEnum(se.status, ['Upcoming', 'Registrations Open', 'Completed'] as const, 'Upcoming'),
      registration_url: se.registrationUrl || null,
      description: se.description || null,
      banner_url: normalizeAssetUrlForPhpSql(se.bannerUrl, 'assets/images/sports_complex.jpg'),
      is_published: se.isPublished !== false ? 1 : 0,
      is_shareable: se.isShareable !== false ? 1 : 0,
      moderation_status: mapEnum(se.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: se.sortOrder ?? se.id,
    })),
  );

  emitTable(
    'sports_achievements',
    (sp?.achievements || []).map((sa) => ({
      id: sa.id,
      student_or_team_name: sa.studentOrTeamName,
      department_code: sa.departmentCode,
      batch_year: sa.batchYear || null,
      sport_name: sa.sportName,
      level: mapEnum(sa.level, ['University', 'State', 'National', 'International', 'Zonal / Intercollegiate'] as const, 'State'),
      medal_or_rank: sa.medalOrRank,
      event_name: sa.eventName,
      event_date: sa.eventDate,
      photo_url: normalizeAssetUrlForPhpSql(sa.photoUrl, 'assets/images/sports_complex.jpg'),
      highlights: sa.highlights || null,
      is_featured: sa.isFeatured ? 1 : 0,
      status: mapEnum(sa.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: sa.sortOrder ?? sa.id,
    })),
  );

  emitTable(
    'sports_gallery',
    (sp?.gallery || []).map((sg) => ({
      id: sg.id,
      title: sg.title,
      media_type: mapEnum(sg.mediaType, ['Photo', 'Video'] as const, 'Photo'),
      category: sg.category || 'Annual Sports Meet',
      media_url: normalizeAssetUrlForPhpSql(sg.mediaUrl, ''),
      thumbnail_url: sg.thumbnailUrl ? normalizeAssetUrlForPhpSql(sg.thumbnailUrl, sg.thumbnailUrl) : null,
      event_date: sg.eventDate || null,
      caption: sg.caption || null,
      is_published: sg.isPublished !== false ? 1 : 0,
      status: mapEnum(sg.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: sg.sortOrder ?? sg.id,
    })),
  );

  emitTable(
    'sports_notices',
    (sp?.notices || []).map((sn) => ({
      id: sn.id,
      title: sn.title,
      notice_date: sn.noticeDate,
      category: sn.category || 'Trials & Selection',
      summary: sn.summary || null,
      attachment_url: sn.attachmentUrl ? normalizeAssetUrlForPhpSql(sn.attachmentUrl, sn.attachmentUrl) : null,
      registration_link: sn.registrationLink || null,
      is_pinned: sn.isPinned ? 1 : 0,
      is_published: sn.isPublished !== false ? 1 : 0,
      status: mapEnum(sn.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: sn.sortOrder ?? sn.id,
    })),
  );

  // facilities
  emitTable(
    'facilities',
    (db.facilities?.items || []).map((fi) => ({
      id: fi.id,
      title: fi.title,
      category: fi.category || 'Infrastructural Facilities',
      short_summary: fi.shortSummary || null,
      description_html: fi.descriptionHtml || null,
      location_block: fi.locationBlock || null,
      capacity: fi.capacity || null,
      timings: fi.timings || null,
      incharge_name: fi.inchargeName || null,
      incharge_email: fi.inchargeEmail || null,
      incharge_phone: fi.inchargePhone || null,
      image_url: normalizeAssetUrlForPhpSql(fi.imageUrl, 'assets/images/campus_facilities.jpg'),
      brochure_url: fi.brochureUrl ? normalizeAssetUrlForPhpSql(fi.brochureUrl, fi.brochureUrl) : null,
      custom_fields_json: fi.customFields ? toJson(fi.customFields) : null,
      is_featured: fi.isFeatured ? 1 : 0,
      is_published: fi.isPublished !== false ? 1 : 0,
      is_shareable: fi.isShareable !== false ? 1 : 0,
      status: mapEnum(fi.status, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: fi.sortOrder ?? fi.id,
    })),
  );

  // tender_notices
  emitTable(
    'tender_notices',
    (db.tenders?.items || []).map((tn) => ({
      id: tn.id,
      reference_number: tn.referenceNumber,
      title: tn.title,
      category: tn.category || 'Lab Equipment & Machinery',
      department_name: tn.departmentName || 'Central Purchase Cell',
      procurement_mode: tn.procurementMode || 'Open Tender (Two-Bid System)',
      estimated_value: tn.estimatedValue || '',
      emd_amount: tn.emdAmount || '',
      tender_fee: tn.tenderFee || '',
      publish_date: tn.publishDate,
      pre_bid_date: tn.preBidDate || '',
      submission_deadline: tn.submissionDeadline,
      bid_opening_date: tn.bidOpeningDate || '',
      lifecycle_status: tn.lifecycleStatus || 'Open',
      summary: tn.summary || null,
      eligibility_html: tn.eligibilityHtml || null,
      nit_pdf_url: normalizeAssetUrlForPhpSql(tn.nitPdfUrl, ''),
      boq_url: normalizeAssetUrlForPhpSql(tn.boqUrl, ''),
      corrigendum_note: tn.corrigendumNote || null,
      corrigendum_url: normalizeAssetUrlForPhpSql(tn.corrigendumUrl, ''),
      awarded_to: tn.awardedTo || '',
      awarded_value: tn.awardedValue || '',
      po_reference: tn.poReference || '',
      custom_fields_json: tn.customFields ? toJson(tn.customFields) : null,
      is_pinned: tn.isPinned ? 1 : 0,
      is_published: tn.isPublished !== false ? 1 : 0,
      is_shareable: tn.isShareable !== false ? 1 : 0,
      moderation_status: mapEnum(tn.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: tn.sortOrder ?? tn.id,
    })),
  );

  // press_cutouts
  emitTable(
    'press_cutouts',
    (db.pressCoverage?.items || []).map((pc) => ({
      id: pc.id,
      title: pc.title,
      publication_name: pc.publicationName || 'Daily Newspaper',
      edition_or_location: pc.editionOrLocation || '',
      publication_date: toMysqlDate(pc.publicationDate),
      category: pc.category || 'Academic Excellence',
      description: pc.description || '',
      thumbnail_url: normalizeAssetUrlForPhpSql(pc.thumbnailUrl, 'assets/images/press_naac_award.jpg'),
      cutout_source_type: pc.cutoutSourceType === 'external' ? 'external' : 'upload',
      cutout_url: normalizeAssetUrlForPhpSql(pc.cutoutUrl, ''),
      cutout_file_name: pc.cutoutFileName || '',
      external_article_url: normalizeAssetUrlForPhpSql(pc.externalArticleUrl, ''),
      page_or_column: pc.pageOrColumn || '',
      journalist_or_byline: pc.journalistOrByline || '',
      custom_fields_json: toJson(pc.customFields || []),
      is_pinned: pc.isPinned ? 1 : 0,
      is_featured: pc.isFeatured ? 1 : 0,
      is_published: pc.isPublished !== false ? 1 : 0,
      is_shareable: pc.isShareable !== false ? 1 : 0,
      moderation_status: mapEnum(pc.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      submitted_by: pc.submittedBy || '',
      sort_order: pc.sortOrder ?? pc.id,
    })),
  );

  // news_articles
  emitTable(
    'news_articles',
    (db.newsArticles?.items || []).map((na) => {
      const deptCode = (na.authorDepartmentCode || '').trim();
      const matchedDept = deptCode && deptCode.toUpperCase() !== 'ALL'
        ? (db.departments || []).find((d) => d.code.toLowerCase() === deptCode.toLowerCase())
        : undefined;
      return {
        id: na.id,
        slug: na.slug,
        title: na.title,
        subtitle: na.subtitle || '',
        category: na.category || 'Academic & Research',
        department_id: matchedDept ? matchedDept.id : null,
        department_name: matchedDept ? matchedDept.name : deptCode,
        author_name: na.authorName || 'Editorial Desk',
        author_role: na.authorDesignation || '',
        published_date: toMysqlDate(na.publishedDate),
        read_time_minutes: Number(na.readingTimeMinutes || 3),
        cover_image_url: normalizeAssetUrlForPhpSql(na.featuredImageUrl, 'assets/images/news_convocation.jpg'),
        cover_caption: na.featuredImageCaption || '',
        summary: na.summary || '',
        content_html: na.contentHtml || '',
        attachment_url: normalizeAssetUrlForPhpSql(na.attachmentUrl, ''),
        attachment_label: na.attachmentLabel || '',
        tags_json: toJson(na.tags || []),
        custom_fields_json: toJson(na.customFields || []),
        is_breaking: na.isBreaking ? 1 : 0,
        is_featured: na.isFeatured ? 1 : 0,
        is_pinned: na.isPinned ? 1 : 0,
        is_published: na.isPublished !== false ? 1 : 0,
        is_shareable: na.isShareable !== false ? 1 : 0,
        view_count: Number(na.viewCount || 0),
        moderation_status: mapEnum(na.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
        submitted_by: na.submittedBy || '',
        sort_order: na.sortOrder ?? na.id,
      };
    }),
  );

  // eureka_posts & eureka_comments
  emitTable(
    'eureka_posts',
    (db.eureka?.posts || []).map((ep) => ({
      id: ep.id,
      slug: ep.slug,
      title: ep.title,
      department_id: ep.departmentId,
      department_code: ep.departmentCode || 'GEN',
      department_name: ep.departmentName || '',
      practice_category: ep.practiceCategory || 'Pedagogy & Teaching-Learning',
      author_name: ep.authorName || 'Department Coordinator',
      author_designation: ep.authorDesignation || '',
      academic_year: ep.academicYear || '2026-27',
      published_date: toMysqlDate(ep.publishedDate),
      cover_image_url: normalizeAssetUrlForPhpSql(ep.coverImageUrl, 'assets/images/eureka_pedagogy.jpg'),
      summary: ep.summary || '',
      problem_statement: ep.summary || '',
      body_html: ep.contentHtml || '',
      outcomes_and_impact: ep.outcomesAndImpact || '',
      attachment_url: normalizeAssetUrlForPhpSql(ep.attachmentUrl || ep.externalDemoUrl, ''),
      attachment_label: ep.attachmentLabel || '',
      tags_json: toJson(ep.tags || []),
      allow_comments: ep.allowComments !== false ? 1 : 0,
      is_featured: ep.isFeatured ? 1 : 0,
      is_published: ep.isPublished !== false ? 1 : 0,
      is_shareable: ep.isShareable !== false ? 1 : 0,
      moderation_status: mapEnum(ep.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      submitted_by: ep.submittedBy || '',
      sort_order: ep.sortOrder ?? ep.id,
    })),
  );

  emitTable(
    'eureka_comments',
    (db.eureka?.comments || []).map((ec) => {
      const parentPost = (db.eureka?.posts || []).find((p) => p.id === ec.postId);
      return {
        id: ec.id,
        post_id: ec.postId,
        post_title: parentPost?.title || '',
        department_id: parentPost?.departmentId ?? null,
        department_code: parentPost?.departmentCode || '',
        author_name: ec.authorName,
        author_email: ec.authorEmail || '',
        author_affiliation: ec.authorAffiliation || 'Campus Reader',
        comment_body: ec.commentBody,
        status: mapEnum(ec.status, ['pending_approval', 'approved', 'spam', 'rejected'] as const, 'pending_approval'),
        moderator_note: ec.moderatorNote || '',
        moderated_by: ec.moderatedBy || '',
        moderated_at: ec.moderatedAt ? String(ec.moderatedAt).slice(0, 40) : null,
        submitted_ip: ec.submittedIp || '',
        submitted_at: String(ec.createdAt || generatedAt).slice(0, 40),
      };
    }),
  );

  // research_projects & research_patents
  emitTable(
    'research_projects',
    (db.researchPortfolio?.projects || []).map((rp) => ({
      id: rp.id,
      title: rp.title,
      funding_agency: rp.fundingAgency,
      principal_investigator: rp.principalInvestigator,
      co_investigator: rp.coInvestigator || '',
      department_code: rp.departmentCode || 'ALL',
      grant_amount_lakhs: rp.grantAmountLakhs || '',
      sanction_year: rp.sanctionYear || '2025-26',
      duration: rp.duration || '24 Months',
      status: mapEnum(rp.status, ['Ongoing', 'Completed', 'Sanctioned', 'Submitted'] as const, 'Ongoing'),
      project_code: rp.projectCode || '',
      summary: rp.summary || null,
      document_url: normalizeAssetUrlForPhpSql(rp.documentUrl, ''),
      is_published: rp.isPublished !== false ? 1 : 0,
      is_shareable: rp.isShareable !== false ? 1 : 0,
      moderation_status: mapEnum(rp.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: rp.sortOrder ?? rp.id,
    })),
  );

  emitTable(
    'research_patents',
    (db.researchPortfolio?.patents || []).map((pat) => ({
      id: pat.id,
      item_type: pat.itemType || 'Patent Granted',
      title: pat.title,
      inventors_or_lead: pat.inventorsOrLead,
      department_code: pat.departmentCode || 'ALL',
      reference_number: pat.referenceNumber || '',
      filing_or_grant_date: pat.filingOrGrantDate || '',
      status: pat.status || '',
      partner_or_agency: pat.partnerOrAgency || '',
      summary: pat.summary || null,
      external_url: normalizeAssetUrlForPhpSql(pat.externalUrl, ''),
      is_published: pat.isPublished !== false ? 1 : 0,
      is_shareable: pat.isShareable !== false ? 1 : 0,
      moderation_status: mapEnum(pat.moderationStatus, ['published', 'pending_approval', 'rejected', 'draft'] as const, 'published'),
      sort_order: pat.sortOrder ?? pat.id,
    })),
  );

  // social_media_links
  emitTable(
    'social_media_links',
    (s?.socialMediaLinks || []).map((sm) => ({
      id: sm.id,
      platform: sm.platform || 'custom',
      label: sm.label,
      url: sm.url,
      handle: sm.handle || '',
      custom_svg: null,
      is_active: sm.isActive !== false ? 1 : 0,
      sort_order: sm.sortOrder ?? sm.id,
    })),
  );

  // feedback_sections & feedback_entries & email_dispatch_logs
  const fbSlugToId = new Map<string, number>();
  emitTable(
    'feedback_sections',
    (db.feedbackSections || []).map((fsItem) => {
      fbSlugToId.set(fsItem.slug, fsItem.id);
      return {
        id: fsItem.id,
        slug: fsItem.slug,
        section_name: fsItem.sectionName,
        subsections_json: toJson(fsItem.subsections || []),
        recipient_emails: fsItem.recipientEmails || '',
        cc_emails: fsItem.ccEmails || '',
        incharge_name: fsItem.inchargeName || '',
        incharge_designation: fsItem.inchargeDesignation || '',
        sla_days: Number(fsItem.slaDays || 5),
        auto_email_enabled: fsItem.autoEmailEnabled !== false ? 1 : 0,
        is_active: fsItem.isActive !== false ? 1 : 0,
        sort_order: fsItem.sortOrder ?? fsItem.id,
      };
    }),
  );

  const fbStatusMap: Record<string, string> = {
    new: 'New',
    forwarded: 'Acknowledged',
    in_review: 'In Progress',
    resolved: 'Resolved',
    closed: 'Closed',
  };
  emitTable(
    'feedback_entries',
    (db.feedbackEntries || []).map((fe) => ({
      id: fe.id,
      tracking_code: fe.ticketCode,
      section_id: fbSlugToId.get(fe.sectionSlug) ?? 1,
      section_name: fe.sectionName,
      subsection: fe.subsection || 'General',
      submission_type: mapEnum(fe.submissionType, ['Complaint', 'Suggestion', 'Appreciation', 'Service Request'] as const, 'Suggestion'),
      stakeholder_role: fe.senderRole || 'Student',
      sender_name: fe.senderName,
      sender_email: fe.senderEmail,
      sender_phone: fe.senderPhone || '',
      department_or_batch: fe.departmentOrRollNo || '',
      rating: Math.max(1, Math.min(5, Number(fe.rating || 5))),
      subject: fe.subject,
      message: fe.message,
      is_anonymous: fe.isConfidential ? 1 : 0,
      attachment_url: normalizeAssetUrlForPhpSql(fe.attachmentUrl, ''),
      routed_to_emails: fe.routedToEmails || '',
      email_dispatch_status: mapEnum(fe.emailPushStatus, ['sent', 'queued', 'disabled', 'failed'] as const, 'queued'),
      email_dispatch_detail: '',
      status: fbStatusMap[fe.status] || 'New',
      action_taken_note: fe.actionTakenNote || null,
      submitted_at: String(fe.submittedAt || generatedAt).slice(0, 32),
      updated_at: String(fe.updatedAt || fe.submittedAt || generatedAt).slice(0, 32),
    })),
  );

  emitTable(
    'email_dispatch_logs',
    (db.emailDispatchLogs || []).map((edl) => ({
      id: edl.id,
      category: edl.category || 'feedback',
      recipients: edl.recipientEmails || '',
      subject: edl.subject || '',
      transport_mode: edl.transport || 'php_mail',
      status: mapEnum(edl.status, ['sent', 'queued', 'failed'] as const, 'queued'),
      detail: String(edl.detail || '').slice(0, 480),
      sent_at: String(edl.sentAt || generatedAt).slice(0, 32),
    })),
  );

  // content_pending_revisions
  emitTable(
    'content_pending_revisions',
    (db.pendingContentRevisions || []).map((rev) => ({
      id: rev.id,
      entity_table: rev.entityTable,
      entity_id: rev.entityId ?? null,
      action_type: mapEnum(rev.actionType, ['create', 'update', 'delete'] as const, 'update'),
      entity_title: rev.entityTitle,
      current_snapshot_json: rev.currentSnapshot ? toJson(rev.currentSnapshot) : null,
      proposed_payload_json: rev.proposedPayload ? toJson(rev.proposedPayload) : null,
      submitted_by_user_id: rev.submittedByUserId ?? null,
      submitted_by_name: rev.submittedByName || '',
      submitted_by_email: rev.submittedByEmail || '',
      submitted_by_role: rev.submittedByRole || 'content_editor',
      status: mapEnum(rev.status, ['pending_approval', 'approved', 'rejected'] as const, 'pending_approval'),
      reviewer_email: rev.reviewerEmail || null,
      reviewer_note: rev.reviewerNote || null,
      submitted_at: String(rev.submittedAt || generatedAt).slice(0, 40),
      reviewed_at: rev.reviewedAt ? String(rev.reviewedAt).slice(0, 40) : null,
    })),
  );

  // visitor_logs & security_blocked_ips
  emitTable(
    'visitor_logs',
    (db.visitorLogs || []).slice(0, 5000).map((vl) => ({
      id: vl.id,
      timestamp_iso: String(vl.timestamp || generatedAt).slice(0, 40),
      ip: String(vl.ipAddress || '0.0.0.0').slice(0, 64),
      country: String(vl.country || 'India').slice(0, 100),
      country_code: String(vl.countryCode || 'IN').slice(0, 12),
      state: String(vl.state || '').slice(0, 120),
      area: String(vl.area || '').slice(0, 140),
      method: String(vl.method || 'GET').slice(0, 12),
      path: String(vl.path || '/').slice(0, 260),
      query_string: null,
      status_code: Number(vl.statusCode || 200),
      latency_ms: Number(vl.responseTimeMs || 0),
      referrer: vl.referrer ? String(vl.referrer).slice(0, 320) : null,
      user_agent: vl.userAgent ? String(vl.userAgent).slice(0, 320) : null,
      device_type: String(vl.deviceType || 'Desktop').slice(0, 32),
      browser: String(vl.browser || 'Unknown').slice(0, 64),
      os: String(vl.os || 'Unknown').slice(0, 64),
      event_type: String(vl.eventType || 'page_view').slice(0, 40),
      severity: String(vl.severity || 'info').slice(0, 16),
      threat_category: vl.threatCategory ? String(vl.threatCategory).slice(0, 160) : null,
      actor_email: vl.actorEmail ? String(vl.actorEmail).slice(0, 160) : null,
      note: null,
    })),
  );

  emitTable(
    'security_blocked_ips',
    (db.blockedIps || []).map((bi) => ({
      id: bi.id,
      ip: bi.ipAddress,
      reason: String(bi.reason || '').slice(0, 260),
      blocked_by: bi.blockedBy || 'system',
      blocked_at: String(bi.createdAt || generatedAt).slice(0, 40),
      expires_at: bi.expiresAt ? String(bi.expiresAt).slice(0, 40) : null,
    })),
  );

  // cms_kv_store (all dynamic configs, menus, languages, document categories, SEO, hit counter, seed guards)
  const kvEntries: Record<string, unknown> = {
    // Seed flags prevent ensureCmsSchemaUpgraded() from duplicating/overwriting migrated live data
    alumni_seeded_v1: 1,
    alumni_extras_seeded_v1: 1,
    alumni_discussions_seeded_v1: 1,
    conferences_seeded_v1: 1,
    placements_seeded_v1: 1,
    placements_enhanced_seeded_v1: 1,
    sports_seeded_v1: 1,
    facilities_seeded_v1: 1,
    pages_parity_seeded_v2: 1,
    social_seeded_v1: 1,
    research_portfolio_seeded_v1: 1,
    feedback_seeded_v1: 1,
    shareable_synced_v1: 1,
    tenders_seeded_v1: 1,
    press_cutouts_seeded_v1: 1,
    news_articles_seeded_v1: 1,
    eureka_seeded_v1: 1,
    analytics_seo_seeded_v1: 1,
    academic_programs_v13_seeded: 1,
    admissions_iqac_v14_seeded: 1,
    exam_qp_results_lang_v15_seeded: 1,
    gallery_video_v18_seeded: 1,
    tts_config_v20_seeded: 1,
  };

  if (s?.languages) kvEntries.site_languages = s.languages;
  kvEntries.tts_config = normalizeTtsConfig(s?.ttsConfig);
  if (s?.documentCategories) kvEntries.document_categories = s.documentCategories;
  if (s?.headerConfig) kvEntries.header_config = s.headerConfig;
  if (s?.topBarLinks) kvEntries.top_bar_links = s.topBarLinks;
  if (s?.footerColumns) kvEntries.footer_columns = s.footerColumns;
  kvEntries.footer_config = normalizeFooterConfig(s?.footerConfig);
  if (s?.creditsPage) kvEntries.credits_page_config = s.creditsPage;
  if (s?.socialSharing) kvEntries.social_sharing_config = s.socialSharing;
  if (s?.portalMenuItems) kvEntries.portal_menu_items = s.portalMenuItems;
  if (s?.grievancePortal) kvEntries.grievance_portal_config = s.grievancePortal;
  if (s?.intakePrograms) kvEntries.intake_programs = s.intakePrograms;
  if (s?.researchSliderSlides) kvEntries.research_slider_slides = s.researchSliderSlides;
  kvEntries.upload_policy = {
    maxPhotoUploadMb: s?.maxPhotoUploadMb ?? 2,
    maxDocumentUploadMb: s?.maxDocumentUploadMb ?? 10,
    maxVideoUploadMb: s?.maxVideoUploadMb ?? 50,
    autoCropImages: s?.autoCropImages !== false,
    max_photo_mb: s?.maxPhotoUploadMb ?? 2,
    max_doc_mb: s?.maxDocumentUploadMb ?? 10,
    max_video_mb: s?.maxVideoUploadMb ?? 50,
    auto_crop_enabled: s?.autoCropImages !== false ? 1 : 0,
  };
  if (alum?.settings) kvEntries.alumni_settings = alum.settings;
  if (pl) {
    kvEntries.placements_summary = {
      summaryNote: pl.summaryNote,
      coordinatorName: pl.coordinatorName,
      coordinatorEmail: pl.coordinatorEmail,
      coordinatorPhone: pl.coordinatorPhone,
      brochureUrl: normalizeAssetUrlForPhpSql(pl.brochureUrl, ''),
      brochureLabel: pl.brochureLabel || 'Download Placement Brochure',
    };
    if (pl.upcomingDrives) kvEntries.placement_upcoming_drives = pl.upcomingDrives;
  }
  if (sp?.config) kvEntries.sports_portal_config = sp.config;
  if (db.facilities?.config) kvEntries.facilities_portal_config = db.facilities.config;
  if (db.tenders?.config) kvEntries.tender_portal_config = db.tenders.config;
  if (db.pressCoverage?.config) kvEntries.press_coverage_portal_config = db.pressCoverage.config;
  if (db.newsArticles?.config) kvEntries.news_articles_portal_config = db.newsArticles.config;
  if (db.eureka?.config) kvEntries.eureka_portal_config = db.eureka.config;
  if (db.researchPortfolio?.config) kvEntries.research_portfolio_config = db.researchPortfolio.config;
  if (db.emailPushConfig) kvEntries.email_push_config = db.emailPushConfig;
  if (db.seo) kvEntries.seo_settings = db.seo;
  if (db.hitCounter) kvEntries.hit_counter = db.hitCounter;
  if (db.securityConfig) kvEntries.security_config = db.securityConfig;

  lines.push(`-- Table: cms_kv_store (${Object.keys(kvEntries).length} config entries)`);
  lines.push(
    "DELETE FROM `cms_kv_store` WHERE `key_name` NOT IN ('backup_index','backup_schedule','backup_baseline_snapshot');",
  );
  for (const [k, v] of Object.entries(kvEntries)) {
    lines.push(
      `INSERT INTO \`cms_kv_store\` (\`key_name\`, \`val_json\`) VALUES (${sqlEscapeValue(k)}, ${sqlEscapeValue(typeof v === 'number' ? String(v) : toJson(v))}) ON DUPLICATE KEY UPDATE \`val_json\` = VALUES(\`val_json\`);`,
    );
  }
  lines.push('');

  lines.push('SET FOREIGN_KEY_CHECKS = 1;');
  lines.push('-- End of SVCOER CMS Portable SQL Database Backup');
  lines.push('');

  return lines.join('\n');
}

export function buildMigrationDeployReadme(meta: {
  shortCode: string;
  createdAt: string;
  sourceBaseUrl: string;
  targetDomainUrl?: string;
  mediaCount: number;
  codeFilesCount: number;
  hasSqlDump: boolean;
  platform: 'fullstack-node-and-php' | 'php-mysql';
}): string {
  return [
    `# ${meta.shortCode || 'SVCOER'} CMS — Zero-Change Domain & Subdomain Migration Guide`,
    '',
    `- **Created:** ${meta.createdAt}`,
    `- **Source Domain:** ${meta.sourceBaseUrl || '(auto-detected)'}`,
    `- **Target Domain (Pre-rewritten):** ${meta.targetDomainUrl || 'Portable — auto-rewrites on import to any domain or subdomain'}`,
    `- **Uploaded Media & Documents:** ${meta.mediaCount} files`,
    `- **Bundled Code Files:** ${meta.codeFilesCount} files`,
    `- **MySQL Database Backup (\`.sql\`):** ${meta.hasSqlDump ? 'Included (`database-dump.sql` — complete schema + live data)' : 'Not selected'}`,
    '',
    '## Included Files in This Archive',
    meta.hasSqlDump
      ? '- `database-dump.sql` — Complete standalone MySQL/MariaDB database backup (`CREATE TABLE IF NOT EXISTS` + live `INSERT INTO` rows for all pages, micro-page elements, departments, faculty, documents, links, images, languages, tenders, alumni, settings, and hashed accounts).'
      : '',
    meta.platform === 'php-mysql'
      ? '- `migration-data.json` — Complete lossless JSON snapshot for 1-click Admin Portal restore.'
      : '- `database-backup.json` — Complete lossless JSON snapshot for 1-click Admin Portal restore.',
    '- `migration-manifest.json` — Source domain metadata, entity counts, and SHA-256 checksums.',
    meta.platform === 'php-mysql'
      ? '- `uploads/` & `assets/images/` — All uploaded PDFs, documents, faculty photos, logos, slider images, gallery albums, tender files, and examination papers.'
      : '- `media/uploads/`, `media/public-assets/` & `media/assets/` — All uploaded PDFs, documents, images, logos, gallery photos, and bundled assets (exact filenames & subfolders preserved).',
    meta.platform === 'php-mysql'
      ? '- Root PHP files (`index.php`, `admin/`, `includes/`, `config/`, `.htaccess`, `setup.php`) — Ready to extract directly into `public_html/`.'
      : '- `code/` — Full Node.js/React/Express application AND ready-to-deploy `code/php-cms/` Apache/Webmin package (including synced uploaded files in `code/php-cms/uploads/`).',
    '',
    '## Option A — 1-Click Migration via Admin Dashboard (Recommended for Staging -> Production)',
    '1. Log in to **Admin Dashboard -> Backup & Migration** on your production domain or subdomain.',
    '2. Under **Cross-Domain Import (.zip)**, select this `.zip` file.',
    '3. Verify the auto-detected **Old (Temporary) Domain URL** and **New (Production) Domain URL**.',
    '4. Click **Import Site & Rewrite Domain URLs** (a pre-migration safety snapshot is automatically saved first).',
    '5. All pages, database records, documents, external links, images, logos, languages, and accounts are restored intact.',
    '',
    '## Option B — Fresh Hosting / Ubuntu Webmin / cPanel / Subdomain Deployment (Direct Extract)',
    meta.platform === 'php-mysql'
      ? '1. Extract this entire `.zip` directly into the new domain or subdomain `public_html/` directory.'
      : '1. Copy the contents of `code/php-cms/` into the new domain or subdomain `public_html/` directory, and copy `database-dump.sql` alongside it.',
    '2. Copy `config/config.local.php.example` to `config/config.local.php` and set your new MySQL `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS` (leave `BASE_URL` empty for automatic domain/subdomain/subfolder detection!).',
    '3. Create an empty MySQL database and either:',
    '   - Open `https://your-new-domain/setup.php` and click **1-Click Import Bundled `database-dump.sql`** (automatically rewrites temporary domain URLs to your new domain!), **OR**',
    '   - Import `database-dump.sql` directly via Webmin MySQL, phpMyAdmin, or CLI: `mysql -u USER -p DB_NAME < database-dump.sql`.',
    '4. Set permissions on Linux: `chmod 755 uploads backups` (and delete `setup.php`, `database-dump.sql`, `migration-data.json`, and `migration-manifest.json` from `public_html/` after verifying — `.htaccess` also blocks direct HTTP access to them automatically).',
    '',
    meta.platform === 'fullstack-node-and-php'
      ? [
          '## Option C — Fresh Node.js / Express Deployment',
          '1. Extract `code/` to your target server directory and copy `media/uploads/*` into `public/uploads/`.',
          '2. Run `npm install && npm run build`, copy `.env.example` to `.env`, and start with `npm start`.',
          '3. Log in to `/admin` and import this `.zip` under **Backup & Migration** to restore all live data and uploaded files.',
        ].join('\n')
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}
