<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

$user = requireRoleAccess('news_articles');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$msg = '';
$err = '';

$categoryPresets = newsArticleCategoryPresets();
$departments = [];
$deptNameMap = [];
try {
    foreach ($pdo->query('SELECT id, name, short_name FROM departments ORDER BY sort_order ASC, id ASC')->fetchAll() as $d) {
        $departments[] = $d;
        $deptNameMap[(int)$d['id']] = (string)$d['name'];
    }
} catch (Throwable $ignored) {
}

$decodeCustomFields = static function (?string $raw): array {
    $dec = json_decode((string)($raw ?? '[]'), true);
    if (!is_array($dec)) {
        return [];
    }
    $out = [];
    foreach ($dec as $row) {
        if (is_array($row) && trim((string)($row['label'] ?? '')) !== '') {
            $out[] = ['label' => trim((string)$row['label']), 'value' => trim((string)$row['value'] ?? '')];
        }
    }
    return $out;
};

$decodeTags = static function (?string $raw): array {
    $dec = json_decode((string)($raw ?? '[]'), true);
    return is_array($dec) ? array_values(array_filter(array_map('strval', $dec))) : [];
};

$isSafeMediaOrDocUrl = static function (string $url, bool $allowEmpty = true): bool {
    $trimmed = trim($url);
    if ($trimmed === '') {
        return $allowEmpty;
    }
    if (preg_match('#^(?:javascript|data|vbscript):#i', $trimmed) || str_contains($trimmed, '..')) {
        return false;
    }
    if (preg_match('#^(?:uploads/|assets/|/uploads/|/assets/|/src/assets/)#i', $trimmed)) {
        return true;
    }
    return preg_match('#^https?://#i', $trimmed) === 1 && filter_var($trimmed, FILTER_VALIDATE_URL) !== false;
};

$slugify = static function (string $text): string {
    $s = strtolower(trim($text));
    $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? 'article';
    $s = trim($s, '-');
    return $s !== '' ? $s : ('article-' . time());
};

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = (string)($_POST['action'] ?? '');

    if ($action === 'save_portal_config') {
        $presetsRaw = trim((string)($_POST['custom_field_presets_csv'] ?? ''));
        $presetsArr = array_values(array_filter(array_map('trim', explode(',', $presetsRaw))));
        $cfgNext = [
            'heroBadge'              => trim((string)($_POST['hero_badge'] ?? '')),
            'heroTitle'              => trim((string)($_POST['hero_title'] ?? '')),
            'heroSubtitle'           => trim((string)($_POST['hero_subtitle'] ?? '')),
            'editorName'             => trim((string)($_POST['editor_name'] ?? '')),
            'editorTitle'            => trim((string)($_POST['editor_title'] ?? '')),
            'editorEmail'            => trim((string)($_POST['editor_email'] ?? '')),
            'editorialGuidelines'    => trim((string)($_POST['editorial_guidelines'] ?? '')),
            'allowViewerSubmissions' => !empty($_POST['allow_viewer_submissions']),
            'customFieldPresets'     => $presetsArr,
        ];
        if (cmsIsSuperAdmin($user)) {
            saveNewsArticlesPortalConfig($pdo, $cfgNext);
            logAudit($pdo, $user, 'UPDATE_NEWS_ARTICLES_CONFIG', 'News Articles Portal', (string)($cfgNext['heroTitle'] ?: 'Campus Newsroom'));
            $msg = 'Editorial Newsroom configuration saved.';
        } else {
            $curCfg = getNewsArticlesPortalConfig($pdo);
            cmsQueueKvConfigRevision($pdo, $user, 'news_articles_portal_config', 'News Articles Portal Configuration', $curCfg, $cfgNext);
            $msg = 'Editorial Newsroom configuration submitted for Super Admin approval.';
        }
    } elseif ($action === 'save_article') {
        $editId        = (int)($_POST['edit_id'] ?? 0);
        $title         = trim((string)($_POST['title'] ?? ''));
        $subtitle      = trim((string)($_POST['subtitle'] ?? ''));
        $category      = trim((string)($_POST['category'] ?? $categoryPresets[0])) ?: $categoryPresets[0];
        $departmentId  = (int)($_POST['department_id'] ?? 0);
        $deptVal       = $departmentId > 0 ? $departmentId : null;
        $deptName      = $deptVal !== null ? (string)($deptNameMap[$deptVal] ?? '') : '';
        $summary       = trim((string)($_POST['summary'] ?? ''));
        $contentHtml   = trim((string)($_POST['content_html'] ?? ''));
        $authorName    = trim((string)($_POST['author_name'] ?? ($user['full_name'] ?? 'Campus Newsroom'))) ?: 'Campus Newsroom';
        $authorRole    = trim((string)($_POST['author_role'] ?? 'Editorial Correspondent'));
        $publishedDate = trim((string)($_POST['published_date'] ?? gmdate('Y-m-d'))) ?: gmdate('Y-m-d');
        $readTime      = max(1, (int)($_POST['read_time_minutes'] ?? 4));
        $coverUrl      = trim((string)($_POST['cover_image_url'] ?? ''));
        $coverCaption  = trim((string)($_POST['cover_caption'] ?? ''));
        $attUrl        = trim((string)($_POST['attachment_url'] ?? ''));
        $attLabel      = trim((string)($_POST['attachment_label'] ?? ''));
        $tagsArr       = array_values(array_filter(array_map('trim', explode(',', (string)($_POST['tags_csv'] ?? '')))));
        $tagsJson      = json_encode($tagsArr, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $cfJson        = json_encode($decodeCustomFields($_POST['custom_fields_json'] ?? '[]'), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $isFeatured    = !empty($_POST['is_featured']) ? 1 : 0;
        $isPinned      = !empty($_POST['is_pinned']) ? 1 : 0;
        $isBreaking    = !empty($_POST['is_breaking']) ? 1 : 0;
        $isPublished   = !empty($_POST['is_published']) ? 1 : 0;
        $isShareable   = !empty($_POST['is_shareable']) ? 1 : 0;

        if (!empty($_FILES['cover_image_file']['name'])) {
            $upCov = handleCmsUpload($pdo, $_FILES['cover_image_file'], __DIR__ . '/../uploads', 'photo');
            if (!$upCov['ok']) {
                $err = $upCov['error'];
            } else {
                $coverUrl = $upCov['file_url'];
            }
        }
        if ($err === '' && !empty($_FILES['attachment_file']['name'])) {
            $upAtt = handleCmsUpload($pdo, $_FILES['attachment_file'], __DIR__ . '/../uploads', 'auto');
            if (!$upAtt['ok']) {
                $err = $upAtt['error'];
            } else {
                $attUrl = $upAtt['file_url'];
                if ($attLabel === '') {
                    $attLabel = basename((string)$_FILES['attachment_file']['name']);
                }
            }
        }

        if ($err === '' && ($title === '' || $summary === '' || $contentHtml === '')) {
            $err = 'Article Title, Lead Summary, and Article Body are required.';
        } elseif ($err === '' && !$isSafeMediaOrDocUrl($coverUrl, true)) {
            $err = 'Cover image URL must be a valid uploaded path or http(s) link.';
        } elseif ($err === '' && !$isSafeMediaOrDocUrl($attUrl, true)) {
            $err = 'Attachment / Drive link must use http(s) or a valid uploaded file path.';
        }

        if ($err === '') {
            $isSuper = cmsIsSuperAdmin($user);
            $revLabel = $category . ' — ' . $title;
            $baseSlug = $slugify(trim((string)($_POST['slug'] ?? '')) ?: $title);

            if ($editId > 0) {
                $currStmt = $pdo->prepare('SELECT * FROM news_articles WHERE id = ? LIMIT 1');
                $currStmt->execute([$editId]);
                $curr = $currStmt->fetch();
                if (!$curr) {
                    $err = 'News article record not found.';
                } else {
                    $slug = trim((string)($_POST['slug'] ?? '')) !== '' ? $baseSlug : (string)($curr['slug'] ?: $baseSlug);
                    $payload = [
                        'slug'               => $slug,
                        'title'              => $title,
                        'subtitle'           => $subtitle,
                        'category'           => $category,
                        'department_id'      => $deptVal,
                        'department_name'    => $deptName,
                        'author_name'        => $authorName,
                        'author_role'        => $authorRole,
                        'published_date'     => $publishedDate,
                        'read_time_minutes'  => $readTime,
                        'cover_image_url'    => $coverUrl,
                        'cover_caption'      => $coverCaption,
                        'summary'            => $summary,
                        'content_html'       => $contentHtml,
                        'attachment_url'     => $attUrl,
                        'attachment_label'   => $attLabel,
                        'tags_json'          => $tagsJson,
                        'custom_fields_json' => $cfJson,
                        'is_breaking'        => $isBreaking,
                        'is_featured'        => $isFeatured,
                        'is_pinned'          => $isPinned,
                        'is_published'       => $isPublished,
                        'is_shareable'       => $isShareable,
                        'submitted_by'       => (string)($user['email'] ?? 'editor'),
                    ];
                    if ($isSuper) {
                        $pdo->prepare(
                            'UPDATE news_articles SET slug=?, title=?, subtitle=?, category=?, department_id=?, department_name=?, author_name=?, author_role=?, published_date=?, read_time_minutes=?, cover_image_url=?, cover_caption=?, summary=?, content_html=?, attachment_url=?, attachment_label=?, tags_json=?, custom_fields_json=?, is_breaking=?, is_featured=?, is_pinned=?, is_published=?, is_shareable=?, moderation_status=? WHERE id=?'
                        )->execute([
                            $slug, $title, $subtitle, $category, $deptVal, $deptName,
                            $authorName, $authorRole, $publishedDate, $readTime, $coverUrl,
                            $coverCaption, $summary, $contentHtml, $attUrl, $attLabel,
                            $tagsJson, $cfJson, $isBreaking, $isFeatured, $isPinned,
                            $isPublished, $isShareable, 'published', $editId,
                        ]);
                        logAudit($pdo, $user, 'SAVE_NEWS_ARTICLE', 'News Articles', $revLabel);
                        $msg = 'News article "' . $title . '" updated and published.';
                    } else {
                        cmsQueuePendingUpdate($pdo, $user, 'news_articles', $editId, $revLabel, $curr, $payload);
                        $msg = 'Updates to "' . $title . '" submitted for Super Admin approval. Live story remains unchanged.';
                    }
                }
            } else {
                $slugCheck = $pdo->prepare('SELECT id FROM news_articles WHERE slug = ? LIMIT 1');
                $slugCheck->execute([$baseSlug]);
                $slug = $slugCheck->fetchColumn() ? ($baseSlug . '-' . time()) : $baseSlug;
                $ord = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order), 0) FROM news_articles')->fetchColumn()) + 1;
                $insPub = $isSuper ? $isPublished : 0;
                $insMod = $isSuper ? 'published' : 'pending_approval';
                $pdo->prepare(
                    'INSERT INTO news_articles (slug, title, subtitle, category, department_id, department_name, author_name, author_role, published_date, read_time_minutes, cover_image_url, cover_caption, summary, content_html, attachment_url, attachment_label, tags_json, custom_fields_json, is_breaking, is_featured, is_pinned, is_published, is_shareable, view_count, moderation_status, submitted_by, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
                )->execute([
                    $slug, $title, $subtitle, $category, $deptVal, $deptName,
                    $authorName, $authorRole, $publishedDate, $readTime, $coverUrl,
                    $coverCaption, $summary, $contentHtml, $attUrl, $attLabel,
                    $tagsJson, $cfJson, $isBreaking, $isFeatured, $isPinned,
                    $insPub, $isShareable, 0, $insMod, (string)($user['email'] ?? 'editor'), $ord,
                ]);
                $newId = (int)$pdo->lastInsertId();
                if ($isSuper) {
                    logAudit($pdo, $user, 'SAVE_NEWS_ARTICLE', 'News Articles', $revLabel);
                    $msg = 'News article "' . $title . '" published to Newsroom.';
                } else {
                    $payload = [
                        'slug'               => $slug,
                        'title'              => $title,
                        'subtitle'           => $subtitle,
                        'category'           => $category,
                        'department_id'      => $deptVal,
                        'department_name'    => $deptName,
                        'author_name'        => $authorName,
                        'author_role'        => $authorRole,
                        'published_date'     => $publishedDate,
                        'read_time_minutes'  => $readTime,
                        'cover_image_url'    => $coverUrl,
                        'cover_caption'      => $coverCaption,
                        'summary'            => $summary,
                        'content_html'       => $contentHtml,
                        'attachment_url'     => $attUrl,
                        'attachment_label'   => $attLabel,
                        'tags_json'          => $tagsJson,
                        'custom_fields_json' => $cfJson,
                        'is_breaking'        => $isBreaking,
                        'is_featured'        => $isFeatured,
                        'is_pinned'          => $isPinned,
                        'is_published'       => $isPublished,
                        'is_shareable'       => $isShareable,
                        'moderation_status'  => 'pending_approval',
                        'submitted_by'       => (string)($user['email'] ?? 'editor'),
                        'sort_order'         => $ord,
                    ];
                    cmsQueuePendingCreate($pdo, $user, 'news_articles', $newId, $revLabel, $payload);
                    $msg = 'News article "' . $title . '" drafted and queued for Super Admin approval before publishing live.';
                }
            }
        }
    } elseif ($action === 'move_article' && !empty($_POST['id'])) {
        $artId = (int)$_POST['id'];
        $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
        if (cmsIsSuperAdmin($user)) {
            swapSortOrder($pdo, 'news_articles', $artId, $dir);
            $msg = 'News article display order updated.';
        } else {
            cmsQueueCollectionSwapRevision($pdo, $user, 'news_articles', $artId, $dir, 'Reorder News Article #' . $artId);
            $msg = 'News article reorder submitted for Super Admin approval.';
        }
    } elseif ($action === 'toggle_publish' && !empty($_POST['id'])) {
        $artId = (int)$_POST['id'];
        $currStmt = $pdo->prepare('SELECT * FROM news_articles WHERE id = ? LIMIT 1');
        $currStmt->execute([$artId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'News article record not found.';
        } else {
            $nextPub = empty($curr['is_published']) ? 1 : 0;
            if (cmsIsSuperAdmin($user)) {
                $pdo->prepare('UPDATE news_articles SET is_published=?, moderation_status=? WHERE id=?')
                    ->execute([$nextPub, 'published', $artId]);
                logAudit($pdo, $user, 'TOGGLE_NEWS_ARTICLE', 'News Articles', (string)$curr['title']);
                $msg = $nextPub ? 'News article published.' : 'News article hidden from public.';
            } else {
                $prop = $curr;
                $prop['is_published'] = $nextPub;
                cmsQueuePendingUpdate($pdo, $user, 'news_articles', $artId, (string)$curr['title'], $curr, $prop);
                $msg = 'Visibility change for "' . $curr['title'] . '" submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'delete_article' && !empty($_POST['id'])) {
        $delId = (int)$_POST['id'];
        $currStmt = $pdo->prepare('SELECT * FROM news_articles WHERE id = ? LIMIT 1');
        $currStmt->execute([$delId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'News article record not found.';
        } elseif (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM news_articles WHERE id = ?')->execute([$delId]);
            logAudit($pdo, $user, 'DELETE_NEWS_ARTICLE', 'News Articles', (string)($curr['title'] ?? '#' . $delId));
            $msg = 'News article deleted.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'news_articles', $delId, (string)($curr['title'] ?? '#' . $delId), $curr);
            $msg = 'Delete request for "' . ($curr['title'] ?? '#' . $delId) . '" submitted for Super Admin approval.';
        }
    }
}

$cfg = getNewsArticlesPortalConfig($pdo);

$editingArt = null;
if (!empty($_GET['edit_id'])) {
    $s = $pdo->prepare('SELECT * FROM news_articles WHERE id = ? LIMIT 1');
    $s->execute([(int)$_GET['edit_id']]);
    $editingArt = $s->fetch() ?: null;
}

$items = $pdo->query('SELECT * FROM news_articles ORDER BY is_pinned DESC, sort_order ASC, id DESC')->fetchAll();

$catOptions = $categoryPresets;
foreach ($items as $it) {
    $c = trim((string)($it['category'] ?? ''));
    if ($c !== '' && !in_array($c, $catOptions, true)) {
        $catOptions[] = $c;
    }
}

$initCustomFields = $editingArt ? $decodeCustomFields((string)($editingArt['custom_fields_json'] ?? '[]')) : [];
$initTagsCsv = $editingArt ? implode(', ', $decodeTags((string)($editingArt['tags_json'] ?? '[]'))) : '';
$cfPresets = (array)($cfg['customFieldPresets'] ?? []);

$adminPageTitle = 'News Articles & Chronicles';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>

<div class="admin-subtabs" style="align-items:center;">
  <span style="font-weight:700;font-size:0.86rem;">Manage Institutional Newsroom Articles (<?= count($items) ?> dispatches)</span>
  <a href="<?= e(baseUrl('news-articles.php')) ?>" target="_blank" class="btn-outline btn-sm" style="margin-left:auto;">Open Public Newsroom &rarr;</a>
</div>

<?php if (!cmsIsSuperAdmin($user)): ?>
  <div class="card" style="background:#FFFBEB;border-color:#FCD34D;margin-bottom:1.1rem;font-size:0.84rem;color:#92400E;">
    <strong>Super Admin Approval Enforced:</strong> Articles drafted, edited, reordered, or deleted by non-Super Admin roles are held in <em>Pending Approvals</em> until verified by a Super Admin.
  </div>
<?php endif; ?>

<form method="post" class="card" style="margin-bottom:1.25rem;">
  <h2 style="margin-top:0;">Editorial Desk &amp; Portal Settings</h2>
  <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
  <input type="hidden" name="action" value="save_portal_config">

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="font-size:0.82rem;font-weight:600;">Portal Badge
      <input type="text" name="hero_badge" value="<?= e((string)$cfg['heroBadge']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Portal Title
      <input type="text" name="hero_title" required value="<?= e((string)$cfg['heroTitle']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Custom Field Presets (CSV)
      <input type="text" name="custom_field_presets_csv" value="<?= e(implode(', ', $cfPresets)) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Portal Subtitle
    <textarea name="hero_subtitle" rows="2" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)$cfg['heroSubtitle']) ?></textarea>
  </label>

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="font-size:0.82rem;font-weight:600;">Chief Editor Name
      <input type="text" name="editor_name" value="<?= e((string)$cfg['editorName']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Designation
      <input type="text" name="editor_title" value="<?= e((string)$cfg['editorTitle']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Newsroom Email
      <input type="email" name="editor_email" value="<?= e((string)$cfg['editorEmail']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.75rem;">Editorial Verification Guidelines
    <textarea name="editorial_guidelines" rows="2" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)$cfg['editorialGuidelines']) ?></textarea>
  </label>

  <button type="submit" class="btn-outline btn-sm">Save Editorial Desk Config</button>
</form>

<form method="post" enctype="multipart/form-data" id="news-article-form" class="card" style="margin-bottom:1.25rem;">
  <h2 style="margin-top:0;"><?= $editingArt ? 'Edit News Article #' . (int)$editingArt['id'] : 'Compose &amp; Publish News Article' ?></h2>
  <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
  <input type="hidden" name="action" value="save_article">
  <input type="hidden" name="edit_id" value="<?= (int)($editingArt['id'] ?? 0) ?>">
  <input type="hidden" name="custom_fields_json" id="na_cf_json">

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="grid-column:span 2;font-size:0.82rem;font-weight:600;">Headline Title *
      <input type="text" name="title" required placeholder="e.g. SVCOER Honours Graduating Batch at 26th Annual Convocation" value="<?= e((string)($editingArt['title'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">URL Slug (auto if blank)
      <input type="text" name="slug" placeholder="auto-generated-from-title" value="<?= e((string)($editingArt['slug'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Subheadline / Deck
    <input type="text" name="subtitle" placeholder="Optional editorial standfirst" value="<?= e((string)($editingArt['subtitle'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
  </label>

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="font-size:0.82rem;font-weight:600;">News Category (Custom Enabled) *
      <select name="category" data-custom-select="1" style="width:100%;padding:0.45rem;margin-top:3px;">
        <?php foreach ($catOptions as $co): ?>
          <option value="<?= e($co) ?>" <?= ($editingArt['category'] ?? $catOptions[0]) === $co ? 'selected' : '' ?>><?= e($co) ?></option>
        <?php endforeach; ?>
      </select>
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Associated Department
      <select name="department_id" style="width:100%;padding:0.45rem;margin-top:3px;">
        <option value="0">All Campus / Central Cell</option>
        <?php foreach ($departments as $d): ?>
          <option value="<?= (int)$d['id'] ?>" <?= ((int)($editingArt['department_id'] ?? 0)) === (int)$d['id'] ? 'selected' : '' ?>><?= e((string)$d['name']) ?></option>
        <?php endforeach; ?>
      </select>
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Publication Date *
      <input type="date" name="published_date" required value="<?= e((string)($editingArt['published_date'] ?? gmdate('Y-m-d'))) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Author / Reporter Name
      <input type="text" name="author_name" value="<?= e((string)($editingArt['author_name'] ?? ($user['full_name'] ?? 'Campus Newsroom'))) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Author Role / Designation
      <input type="text" name="author_role" value="<?= e((string)($editingArt['author_role'] ?? 'Editorial Correspondent')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Estimated Read Time (mins)
      <input type="number" min="1" max="60" name="read_time_minutes" value="<?= (int)($editingArt['read_time_minutes'] ?? 4) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Lead Summary / Abstract *
    <textarea name="summary" rows="2" required placeholder="Concise summary displayed on newsroom cards and RSS/search previews..." style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)($editingArt['summary'] ?? '')) ?></textarea>
  </label>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Full Article Content (HTML / Paragraphs) *
    <textarea name="content_html" rows="8" required placeholder="<p>Write the complete news dispatch...</p>" style="width:100%;padding:0.55rem;margin-top:3px;font-family:inherit;"><?= e((string)($editingArt['content_html'] ?? '')) ?></textarea>
  </label>

  <div style="padding:0.85rem;background:#FAFAF9;border:1px solid var(--border-color);border-radius:8px;margin-bottom:0.75rem;">
    <strong style="display:block;font-size:0.84rem;margin-bottom:0.5rem;">Cover Photograph &amp; Attachment</strong>
    <div class="grid-3">
      <label style="font-size:0.82rem;font-weight:600;">Upload Cover Image
        <input type="file" name="cover_image_file" accept=".jpg,.jpeg,.png,.webp" style="width:100%;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Cover Image URL
        <input type="text" name="cover_image_url" placeholder="assets/images/... or uploads/..." value="<?= e((string)($editingArt['cover_image_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Photo Caption
        <input type="text" name="cover_caption" value="<?= e((string)($editingArt['cover_caption'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Upload PDF / Press Kit
        <input type="file" name="attachment_file" accept=".pdf,.doc,.docx,.jpg,.png" style="width:100%;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Attachment or Google Drive Link
        <input type="text" name="attachment_url" placeholder="https://drive.google.com/... or uploads/..." value="<?= e((string)($editingArt['attachment_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Attachment Button Label
        <input type="text" name="attachment_label" placeholder="e.g. Official Press Release PDF" value="<?= e((string)($editingArt['attachment_label'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
    </div>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Topic Tags (comma-separated)
    <input type="text" name="tags_csv" placeholder="Convocation, NAAC A+, Campus Excellence" value="<?= e($initTagsCsv) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
  </label>

  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.45rem;">
    <strong style="font-size:0.84rem;">Additional Dispatch Metadata Fields</strong>
    <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
      <?php foreach ($cfPresets as $presetLabel): ?>
        <button type="button" class="btn-outline btn-sm" onclick="addNaCf(<?= e(json_encode((string)$presetLabel)) ?>)">+ <?= e((string)$presetLabel) ?></button>
      <?php endforeach; ?>
      <button type="button" class="btn-outline btn-sm" onclick="addNaCf('')">+ Custom Field</button>
    </div>
  </div>
  <div id="na-cf-list" style="display:flex;flex-direction:column;gap:0.4rem;margin-bottom:0.75rem;"></div>

  <div style="display:flex;gap:1.25rem;flex-wrap:wrap;margin-bottom:0.75rem;font-size:0.84rem;font-weight:600;">
    <label><input type="checkbox" name="is_published" value="1" <?= (!isset($editingArt['is_published']) || !empty($editingArt['is_published'])) ? 'checked' : '' ?>> Published (Visible)</label>
    <label><input type="checkbox" name="is_featured" value="1" <?= !empty($editingArt['is_featured']) ? 'checked' : '' ?>> Featured Story</label>
    <label><input type="checkbox" name="is_pinned" value="1" <?= !empty($editingArt['is_pinned']) ? 'checked' : '' ?>> Pin to Top</label>
    <label><input type="checkbox" name="is_breaking" value="1" <?= !empty($editingArt['is_breaking']) ? 'checked' : '' ?>> Breaking Bulletin</label>
    <label><input type="checkbox" name="is_shareable" value="1" <?= (!isset($editingArt) || !array_key_exists('is_shareable', (array)$editingArt) || !empty($editingArt['is_shareable'])) ? 'checked' : '' ?>> Enable Social Share</label>
  </div>

  <div style="display:flex;gap:0.6rem;">
    <button type="submit" class="btn-primary">
      <?= $editingArt ? (cmsIsSuperAdmin($user) ? 'Update News Article' : 'Submit Update for Approval') : (cmsIsSuperAdmin($user) ? 'Publish News Article' : 'Submit Article for Approval') ?>
    </button>
    <?php if ($editingArt): ?><a href="manage_news_articles.php" class="btn-outline">Cancel Editing</a><?php endif; ?>
  </div>
</form>

<script>
  (function(){
    var cfs = <?= json_encode($initCustomFields, JSON_UNESCAPED_SLASHES) ?>;
    function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;');}
    window.renderNaCf = function(){
      document.getElementById('na-cf-list').innerHTML = cfs.map(function(c,i){
        return '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;">' +
          '<input type="text" placeholder="Label" value="'+esc(c.label)+'" oninput="window._naCfs['+i+'].label=this.value" style="padding:5px;border:1px solid #D6D3D1;border-radius:6px;">' +
          '<input type="text" placeholder="Value" value="'+esc(c.value)+'" oninput="window._naCfs['+i+'].value=this.value" style="padding:5px;border:1px solid #D6D3D1;border-radius:6px;">' +
          '<button type="button" class="btn-danger btn-sm" onclick="window._naCfs.splice('+i+',1);window.renderNaCf()">&times;</button></div>';
      }).join('');
    };
    window._naCfs = cfs;
    window.addNaCf = function(preset){ cfs.push({label:preset||'',value:''}); window.renderNaCf(); };
    window.renderNaCf();
    document.getElementById('news-article-form').addEventListener('submit', function(){
      document.getElementById('na_cf_json').value = JSON.stringify(cfs);
    });
  })();
</script>

<div class="card">
  <h2 style="margin-top:0;">Managed News Articles (<?= count($items) ?>)</h2>
  <?php foreach ($items as $it): ?>
    <div class="admin-list-row">
      <div style="display:flex;align-items:center;gap:0.75rem;min-width:0;">
        <?php if (!empty($it['cover_image_url'])): ?>
          <img src="<?= e(mediaUrl((string)$it['cover_image_url'])) ?>" alt="<?= e((string)$it['title']) ?>" referrerpolicy="no-referrer" style="width:68px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #D6D3D1;flex-shrink:0;">
        <?php endif; ?>
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
            <strong style="color:var(--secondary-color);"><?= e((string)$it['category']) ?></strong>
            <strong><?= e((string)$it['title']) ?></strong>
            <?= cmsModerationStatusBadge((string)($it['moderation_status'] ?? 'published')) ?>
          </div>
          <div style="font-size:0.78rem;color:#78716C;margin-top:2px;">
            <?= e((string)$it['published_date']) ?> &middot; By <?= e((string)$it['author_name']) ?>
            &middot; <?= !empty($it['is_published']) ? 'Published' : 'Hidden' ?>
            &middot; <?= (int)($it['view_count'] ?? 0) ?> reads
          </div>
        </div>
      </div>
      <div style="display:flex;gap:0.4rem;flex-shrink:0;flex-wrap:wrap;">
        <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_article"><input type="hidden" name="id" value="<?= (int)$it['id'] ?>"><button type="submit" name="dir" value="up" class="btn-outline btn-sm">&uarr;</button><button type="submit" name="dir" value="down" class="btn-outline btn-sm">&darr;</button></form>
        <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="toggle_publish"><input type="hidden" name="id" value="<?= (int)$it['id'] ?>"><button type="submit" class="btn-outline btn-sm"><?= !empty($it['is_published']) ? 'Hide' : 'Publish' ?></button></form>
        <a href="?edit_id=<?= (int)$it['id'] ?>" class="btn-primary btn-sm">Edit</a>
        <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_article"><input type="hidden" name="id" value="<?= (int)$it['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
      </div>
    </div>
  <?php endforeach; ?>
</div>

<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>
