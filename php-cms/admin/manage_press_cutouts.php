<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

$user = requireRoleAccess('press_cutouts');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$msg = '';
$err = '';

$categoryPresets    = pressCutoutCategoryPresets();
$publicationPresets = pressPublicationPresets();

$decodeCustomFields = static function (?string $raw): array {
    $dec = json_decode((string)($raw ?? '[]'), true);
    if (!is_array($dec)) {
        return [];
    }
    $out = [];
    foreach ($dec as $row) {
        if (is_array($row) && trim((string)($row['label'] ?? '')) !== '') {
            $out[] = ['label' => trim((string)$row['label']), 'value' => trim((string)($row['value'] ?? ''))];
        }
    }
    return $out;
};

$isSafeCutoutOrMediaUrl = static function (string $url, bool $allowEmpty = false): bool {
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

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = (string)($_POST['action'] ?? '');

    if ($action === 'save_portal_config') {
        $presetsRaw = trim((string)($_POST['custom_field_presets_csv'] ?? ''));
        $presetsArr = array_values(array_filter(array_map('trim', explode(',', $presetsRaw))));
        $cfgNext = [
            'heroBadge'            => trim((string)($_POST['hero_badge'] ?? '')),
            'heroTitle'            => trim((string)($_POST['hero_title'] ?? '')),
            'heroSubtitle'         => trim((string)($_POST['hero_subtitle'] ?? '')),
            'coordinatorName'      => trim((string)($_POST['coordinator_name'] ?? '')),
            'coordinatorTitle'     => trim((string)($_POST['coordinator_title'] ?? '')),
            'coordinatorEmail'     => trim((string)($_POST['coordinator_email'] ?? '')),
            'coordinatorPhone'     => trim((string)($_POST['coordinator_phone'] ?? '')),
            'officeAddress'        => trim((string)($_POST['office_address'] ?? '')),
            'submissionGuidelines' => trim((string)($_POST['submission_guidelines'] ?? '')),
            'customFieldPresets'   => $presetsArr,
        ];
        if (cmsIsSuperAdmin($user)) {
            savePressCoveragePortalConfig($pdo, $cfgNext);
            logAudit($pdo, $user, 'UPDATE_PRESS_COVERAGE_CONFIG', 'Press Coverage Portal', (string)($cfgNext['heroTitle'] ?: 'Press Coverage'));
            $msg = 'Media & Press Cell configuration saved.';
        } else {
            $curCfg = getPressCoveragePortalConfig($pdo);
            cmsQueueKvConfigRevision($pdo, $user, 'press_coverage_portal_config', 'Press Coverage Portal Configuration', $curCfg, $cfgNext);
            $msg = 'Media & Press Cell configuration submitted for Super Admin approval.';
        }
    } elseif ($action === 'save_cutout') {
        $editId          = (int)($_POST['edit_id'] ?? 0);
        $title           = trim((string)($_POST['title'] ?? ''));
        $publicationName = trim((string)($_POST['publication_name'] ?? $publicationPresets[0])) ?: $publicationPresets[0];
        $edition         = trim((string)($_POST['edition_or_location'] ?? ''));
        $pubDate         = trim((string)($_POST['publication_date'] ?? gmdate('Y-m-d'))) ?: gmdate('Y-m-d');
        $category        = trim((string)($_POST['category'] ?? $categoryPresets[0])) ?: $categoryPresets[0];
        $pageOrCol       = trim((string)($_POST['page_or_column'] ?? ''));
        $byline          = trim((string)($_POST['journalist_or_byline'] ?? ''));
        $description     = trim((string)($_POST['description'] ?? ''));
        $sourceType      = (string)($_POST['cutout_source_type'] ?? 'upload') === 'external' ? 'external' : 'upload';
        $cutoutUrl       = trim((string)($_POST['cutout_url'] ?? ''));
        $cutoutFileName  = trim((string)($_POST['cutout_file_name'] ?? ''));
        $thumbnailUrl    = trim((string)($_POST['thumbnail_url'] ?? ''));
        $externalArtUrl  = trim((string)($_POST['external_article_url'] ?? ''));
        $isPinned        = !empty($_POST['is_pinned']) ? 1 : 0;
        $isFeatured      = !empty($_POST['is_featured']) ? 1 : 0;
        $isPublished     = !empty($_POST['is_published']) ? 1 : 0;
        $isShareable     = !empty($_POST['is_shareable']) ? 1 : 0;
        $cfJson          = json_encode($decodeCustomFields($_POST['custom_fields_json'] ?? '[]'), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if (!empty($_FILES['cutout_file']['name'])) {
            $upCut = handleCmsUpload($pdo, $_FILES['cutout_file'], __DIR__ . '/../uploads', 'auto');
            if (!$upCut['ok']) {
                $err = $upCut['error'];
            } else {
                $sourceType = 'upload';
                $cutoutUrl = $upCut['file_url'];
                if ($cutoutFileName === '') {
                    $cutoutFileName = basename((string)$_FILES['cutout_file']['name']);
                }
                if ($thumbnailUrl === '' && preg_match('/\.(jpg|jpeg|png|webp)$/i', $cutoutUrl)) {
                    $thumbnailUrl = $cutoutUrl;
                }
            }
        }

        if ($err === '' && !empty($_FILES['thumbnail_file']['name'])) {
            $upTh = handleCmsUpload($pdo, $_FILES['thumbnail_file'], __DIR__ . '/../uploads', 'photo');
            if (!$upTh['ok']) {
                $err = $upTh['error'];
            } else {
                $thumbnailUrl = $upTh['file_url'];
            }
        }

        if ($err === '' && ($title === '' || $description === '')) {
            $err = 'Cutout Headline Title and Description are required.';
        } elseif ($err === '' && !$isSafeCutoutOrMediaUrl($cutoutUrl, false)) {
            $err = 'Please upload a cutout file or provide a valid http(s) Google Drive / download link.';
        } elseif ($err === '' && !$isSafeCutoutOrMediaUrl($thumbnailUrl, true)) {
            $err = 'Thumbnail URL must be a valid uploaded path or http(s) URL.';
        } elseif ($err === '' && !$isSafeCutoutOrMediaUrl($externalArtUrl, true)) {
            $err = 'E-Paper article URL must use http(s) or a valid relative path.';
        }

        if ($err === '') {
            $isSuper = cmsIsSuperAdmin($user);
            $revLabel = $publicationName . ' — ' . $title;
            $payload = [
                'title'                => $title,
                'publication_name'     => $publicationName,
                'edition_or_location'  => $edition,
                'publication_date'     => $pubDate,
                'category'             => $category,
                'description'          => $description,
                'thumbnail_url'        => $thumbnailUrl,
                'cutout_source_type'   => $sourceType,
                'cutout_url'           => $cutoutUrl,
                'cutout_file_name'     => $cutoutFileName,
                'external_article_url' => $externalArtUrl,
                'page_or_column'       => $pageOrCol,
                'journalist_or_byline' => $byline,
                'custom_fields_json'   => $cfJson,
                'is_pinned'            => $isPinned,
                'is_featured'          => $isFeatured,
                'is_published'         => $isPublished,
                'is_shareable'         => $isShareable,
                'submitted_by'         => (string)($user['email'] ?? 'staff'),
            ];

            if ($editId > 0) {
                $currStmt = $pdo->prepare('SELECT * FROM press_cutouts WHERE id = ? LIMIT 1');
                $currStmt->execute([$editId]);
                $curr = $currStmt->fetch();
                if (!$curr) {
                    $err = 'Newspaper cutout record not found.';
                } elseif ($isSuper) {
                    $pdo->prepare(
                        'UPDATE press_cutouts SET title=?, publication_name=?, edition_or_location=?, publication_date=?, category=?, description=?, thumbnail_url=?, cutout_source_type=?, cutout_url=?, cutout_file_name=?, external_article_url=?, page_or_column=?, journalist_or_byline=?, custom_fields_json=?, is_pinned=?, is_featured=?, is_published=?, is_shareable=?, moderation_status=? WHERE id=?'
                    )->execute([
                        $title, $publicationName, $edition, $pubDate, $category,
                        $description, $thumbnailUrl, $sourceType, $cutoutUrl, $cutoutFileName,
                        $externalArtUrl, $pageOrCol, $byline, $cfJson, $isPinned,
                        $isFeatured, $isPublished, $isShareable, 'published', $editId,
                    ]);
                    logAudit($pdo, $user, 'SAVE_PRESS_CUTOUT', 'Press Cutout', $revLabel);
                    $msg = 'Newspaper cutout "' . $title . '" updated and published.';
                } else {
                    cmsQueuePendingUpdate($pdo, $user, 'press_cutouts', $editId, $revLabel, $curr, $payload);
                    $msg = 'Updates to "' . $title . '" submitted for Super Admin approval. Live clipping remains unchanged.';
                }
            } else {
                $ord = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order), 0) FROM press_cutouts')->fetchColumn()) + 1;
                $insPub = $isSuper ? $isPublished : 0;
                $insMod = $isSuper ? 'published' : 'pending_approval';
                $pdo->prepare(
                    'INSERT INTO press_cutouts (title, publication_name, edition_or_location, publication_date, category, description, thumbnail_url, cutout_source_type, cutout_url, cutout_file_name, external_article_url, page_or_column, journalist_or_byline, custom_fields_json, is_pinned, is_featured, is_published, is_shareable, moderation_status, submitted_by, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
                )->execute([
                    $title, $publicationName, $edition, $pubDate, $category,
                    $description, $thumbnailUrl, $sourceType, $cutoutUrl, $cutoutFileName,
                    $externalArtUrl, $pageOrCol, $byline, $cfJson, $isPinned,
                    $isFeatured, $insPub, $isShareable, $insMod, (string)($user['email'] ?? 'staff'), $ord,
                ]);
                $newId = (int)$pdo->lastInsertId();
                if ($isSuper) {
                    logAudit($pdo, $user, 'SAVE_PRESS_CUTOUT', 'Press Cutout', $revLabel);
                    $msg = 'Newspaper cutout "' . $title . '" uploaded and published.';
                } else {
                    $payload['sort_order'] = $ord;
                    $payload['moderation_status'] = 'pending_approval';
                    cmsQueuePendingCreate($pdo, $user, 'press_cutouts', $newId, $revLabel, $payload);
                    $msg = 'Newspaper cutout "' . $title . '" uploaded and queued for Super Admin approval before going live.';
                }
            }
        }
    } elseif ($action === 'move_cutout' && !empty($_POST['id'])) {
        $pcId = (int)$_POST['id'];
        $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
        if (cmsIsSuperAdmin($user)) {
            swapSortOrder($pdo, 'press_cutouts', $pcId, $dir);
            $msg = 'Newspaper cutout display order updated.';
        } else {
            cmsQueueCollectionSwapRevision($pdo, $user, 'press_cutouts', $pcId, $dir, 'Reorder Newspaper Cutout #' . $pcId);
            $msg = 'Newspaper cutout reorder submitted for Super Admin approval.';
        }
    } elseif ($action === 'delete_cutout' && !empty($_POST['id'])) {
        $delId = (int)$_POST['id'];
        $currStmt = $pdo->prepare('SELECT * FROM press_cutouts WHERE id = ? LIMIT 1');
        $currStmt->execute([$delId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'Newspaper cutout record not found.';
        } elseif (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM press_cutouts WHERE id = ?')->execute([$delId]);
            logAudit($pdo, $user, 'DELETE_PRESS_CUTOUT', 'Press Cutout', (string)($curr['title'] ?? '#' . $delId));
            $msg = 'Newspaper cutout deleted.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'press_cutouts', $delId, (string)($curr['publication_name'] . ' — ' . $curr['title']), $curr);
            $msg = 'Delete request for "' . ($curr['title'] ?? '#' . $delId) . '" submitted for Super Admin approval.';
        }
    }
}

$cfg = getPressCoveragePortalConfig($pdo);

$editingPc = null;
if (!empty($_GET['edit_id'])) {
    $s = $pdo->prepare('SELECT * FROM press_cutouts WHERE id = ? LIMIT 1');
    $s->execute([(int)$_GET['edit_id']]);
    $editingPc = $s->fetch() ?: null;
}

$items = $pdo->query('SELECT * FROM press_cutouts ORDER BY is_pinned DESC, sort_order ASC, id DESC')->fetchAll();

$catOptions = $categoryPresets;
$pubOptions = $publicationPresets;
foreach ($items as $it) {
    $c = trim((string)($it['category'] ?? ''));
    if ($c !== '' && !in_array($c, $catOptions, true)) $catOptions[] = $c;
    $p = trim((string)($it['publication_name'] ?? ''));
    if ($p !== '' && !in_array($p, $pubOptions, true)) $pubOptions[] = $p;
}

$initCustomFields = $editingPc ? $decodeCustomFields((string)($editingPc['custom_fields_json'] ?? '[]')) : [];
$cfPresets = (array)($cfg['customFieldPresets'] ?? []);

$adminPageTitle = 'Newspaper Cutouts & Media Coverage';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>

<div class="admin-subtabs" style="align-items:center;">
  <span style="font-weight:700;font-size:0.86rem;">Manage Newspaper Cutouts &amp; Press Coverage (<?= count($items) ?> clippings)</span>
  <a href="<?= e(baseUrl('press-coverage.php')) ?>" target="_blank" class="btn-outline btn-sm" style="margin-left:auto;">Open Public Press Cutouts Page &rarr;</a>
</div>

<?php if (!cmsIsSuperAdmin($user)): ?>
  <div class="card" style="background:#FFFBEB;border-color:#FCD34D;margin-bottom:1.1rem;font-size:0.84rem;color:#92400E;">
    <strong>Super Admin Approval Enforced:</strong> Newspaper cutouts uploaded, edited, or deleted by assigned users are queued in <em>Pending Approvals</em> and published live only after Super Admin verification.
  </div>
<?php endif; ?>

<!-- Media Desk Configuration -->
<form method="post" class="card" style="margin-bottom:1.25rem;">
  <h2 style="margin-top:0;">Media &amp; Public Relations Desk Configuration</h2>
  <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
  <input type="hidden" name="action" value="save_portal_config">

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="font-size:0.82rem;font-weight:600;">Portal Badge
      <input type="text" name="hero_badge" value="<?= e((string)$cfg['heroBadge']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Portal Title
      <input type="text" name="hero_title" required value="<?= e((string)$cfg['heroTitle']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Custom Field Presets (comma-separated)
      <input type="text" name="custom_field_presets_csv" value="<?= e(implode(', ', $cfPresets)) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Portal Subtitle
    <textarea name="hero_subtitle" rows="2" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)$cfg['heroSubtitle']) ?></textarea>
  </label>

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="font-size:0.82rem;font-weight:600;">Media Coordinator / PRO Name
      <input type="text" name="coordinator_name" value="<?= e((string)$cfg['coordinatorName']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Designation
      <input type="text" name="coordinator_title" value="<?= e((string)$cfg['coordinatorTitle']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Coordinator Email
      <input type="email" name="coordinator_email" value="<?= e((string)$cfg['coordinatorEmail']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Coordinator Phone
      <input type="text" name="coordinator_phone" value="<?= e((string)$cfg['coordinatorPhone']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="grid-column:span 2;font-size:0.82rem;font-weight:600;">PRO Office Address
      <input type="text" name="office_address" value="<?= e((string)$cfg['officeAddress']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.75rem;">Editorial Archive &amp; Approval Guidelines
    <textarea name="submission_guidelines" rows="2" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)$cfg['submissionGuidelines']) ?></textarea>
  </label>

  <button type="submit" class="btn-outline btn-sm">Save Media Desk Settings</button>
</form>

<!-- Add / Edit Newspaper Cutout -->
<form method="post" enctype="multipart/form-data" id="press-cutout-form" class="card" style="margin-bottom:1.25rem;">
  <h2 style="margin-top:0;"><?= $editingPc ? 'Edit Newspaper Cutout #' . (int)$editingPc['id'] : 'Upload / Add Newspaper Cutout' ?></h2>
  <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
  <input type="hidden" name="action" value="save_cutout">
  <input type="hidden" name="edit_id" value="<?= (int)($editingPc['id'] ?? 0) ?>">
  <input type="hidden" name="custom_fields_json" id="pc_cf_json">

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Cutout Headline / Title *
    <input type="text" name="title" required placeholder="e.g. NAAC A+ Accreditation Conferred Upon SVCOER" value="<?= e((string)($editingPc['title'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
  </label>

  <div class="grid-3" style="margin-bottom:0.65rem;">
    <label style="font-size:0.82rem;font-weight:600;">Newspaper / Publication (Custom Enabled) *
      <select name="publication_name" data-custom-select="1" style="width:100%;padding:0.45rem;margin-top:3px;">
        <?php foreach ($pubOptions as $po): ?>
          <option value="<?= e($po) ?>" <?= ($editingPc['publication_name'] ?? $pubOptions[0]) === $po ? 'selected' : '' ?>><?= e($po) ?></option>
        <?php endforeach; ?>
      </select>
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Coverage Category (Custom Enabled) *
      <select name="category" data-custom-select="1" style="width:100%;padding:0.45rem;margin-top:3px;">
        <?php foreach ($catOptions as $co): ?>
          <option value="<?= e($co) ?>" <?= ($editingPc['category'] ?? $catOptions[0]) === $co ? 'selected' : '' ?>><?= e($co) ?></option>
        <?php endforeach; ?>
      </select>
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Publication Date *
      <input type="date" name="publication_date" required value="<?= e((string)($editingPc['publication_date'] ?? gmdate('Y-m-d'))) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Edition / City
      <input type="text" name="edition_or_location" placeholder="e.g. Solapur & Pandharpur Edition" value="<?= e((string)($editingPc['edition_or_location'] ?? 'Solapur / Pandharpur Edition')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Page / Column Reference
      <input type="text" name="page_or_column" placeholder="e.g. Page 03 · Education Desk" value="<?= e((string)($editingPc['page_or_column'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
    <label style="font-size:0.82rem;font-weight:600;">Journalist / Bureau Byline
      <input type="text" name="journalist_or_byline" placeholder="e.g. Staff Correspondent" value="<?= e((string)($editingPc['journalist_or_byline'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
    </label>
  </div>

  <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Cutout Description / Summary *
    <textarea name="description" rows="3" required placeholder="Describe the newspaper clipping, quotes, achievements, or dates..." style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)($editingPc['description'] ?? '')) ?></textarea>
  </label>

  <!-- Cutout Upload OR Google Drive / Download Link -->
  <div style="padding:0.85rem;background:#FAFAF9;border:1px solid var(--border-color);border-radius:8px;margin-bottom:0.75rem;">
    <strong style="display:block;font-size:0.84rem;margin-bottom:0.5rem;">Newspaper Cutout File OR Google Drive / External Download Link *</strong>
    <div style="display:flex;gap:1rem;margin-bottom:0.55rem;font-size:0.82rem;font-weight:600;">
      <label><input type="radio" name="cutout_source_type" value="upload" <?= ($editingPc['cutout_source_type'] ?? 'upload') !== 'external' ? 'checked' : '' ?>> Upload Cutout File (JPG, PNG, WEBP, PDF)</label>
      <label><input type="radio" name="cutout_source_type" value="external" <?= ($editingPc['cutout_source_type'] ?? 'upload') === 'external' ? 'checked' : '' ?>> Share Google Drive / External Download Link</label>
    </div>
    <div class="grid-3">
      <label style="font-size:0.82rem;font-weight:600;">Upload Cutout Image / PDF
        <input type="file" name="cutout_file" accept=".jpg,.jpeg,.png,.webp,.pdf" style="width:100%;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Cutout File URL or Google Drive Link
        <input type="text" name="cutout_url" placeholder="https://drive.google.com/file/d/... or uploads/..." value="<?= e((string)($editingPc['cutout_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Display Filename / Link Label
        <input type="text" name="cutout_file_name" placeholder="e.g. Sakal-Cutout.pdf" value="<?= e((string)($editingPc['cutout_file_name'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
    </div>
  </div>

  <!-- Thumbnail Showing Newspaper Cutout -->
  <div style="padding:0.85rem;background:#FAFAF9;border:1px solid var(--border-color);border-radius:8px;margin-bottom:0.75rem;">
    <strong style="display:block;font-size:0.84rem;margin-bottom:0.5rem;">Thumbnail Showing the Newspaper Cutout</strong>
    <div class="grid-3">
      <label style="font-size:0.82rem;font-weight:600;">Upload Cutout Thumbnail (JPG/PNG/WEBP)
        <input type="file" name="thumbnail_file" accept=".jpg,.jpeg,.png,.webp" style="width:100%;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Thumbnail Image URL
        <input type="text" name="thumbnail_url" placeholder="assets/images/... or uploads/..." value="<?= e((string)($editingPc['thumbnail_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Optional E-Paper / News Article URL
        <input type="text" name="external_article_url" placeholder="https://epaper..." value="<?= e((string)($editingPc['external_article_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
    </div>
    <?php if (!empty($editingPc['thumbnail_url'])): ?>
      <div style="margin-top:0.55rem;display:flex;align-items:center;gap:0.75rem;">
        <img src="<?= e(mediaUrl((string)$editingPc['thumbnail_url'])) ?>" alt="Thumbnail preview" style="width:84px;height:63px;object-fit:cover;border-radius:6px;border:1px solid #D6D3D1;">
        <span style="font-size:0.76rem;color:#78716C;">Current cutout thumbnail preview</span>
      </div>
    <?php endif; ?>
  </div>

  <!-- Custom Metadata Builder -->
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.45rem;">
    <strong style="font-size:0.84rem;">Additional Cutout Metadata Fields</strong>
    <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
      <?php foreach ($cfPresets as $presetLabel): ?>
        <button type="button" class="btn-outline btn-sm" onclick="addPcCf(<?= e(json_encode((string)$presetLabel)) ?>)">+ <?= e((string)$presetLabel) ?></button>
      <?php endforeach; ?>
      <button type="button" class="btn-outline btn-sm" onclick="addPcCf('')">+ Custom Field</button>
    </div>
  </div>
  <div id="pc-cf-list" style="display:flex;flex-direction:column;gap:0.4rem;margin-bottom:0.75rem;"></div>

  <div style="display:flex;gap:1.25rem;flex-wrap:wrap;margin-bottom:0.75rem;font-size:0.84rem;font-weight:600;">
    <label><input type="checkbox" name="is_published" value="1" <?= (!isset($editingPc['is_published']) || !empty($editingPc['is_published'])) ? 'checked' : '' ?>> Published (Visible)</label>
    <label><input type="checkbox" name="is_pinned" value="1" <?= !empty($editingPc['is_pinned']) ? 'checked' : '' ?>> Pin to Top</label>
    <label><input type="checkbox" name="is_featured" value="1" <?= !empty($editingPc['is_featured']) ? 'checked' : '' ?>> Featured Story</label>
    <label><input type="checkbox" name="is_shareable" value="1" <?= (!isset($editingPc) || !array_key_exists('is_shareable', (array)$editingPc) || !empty($editingPc['is_shareable'])) ? 'checked' : '' ?>> Enable Social Share Icons</label>
  </div>

  <div style="display:flex;gap:0.6rem;">
    <button type="submit" class="btn-primary">
      <?= $editingPc ? (cmsIsSuperAdmin($user) ? 'Update Newspaper Cutout' : 'Submit Update for Approval') : (cmsIsSuperAdmin($user) ? 'Save &amp; Publish Cutout' : 'Upload for Super Admin Approval') ?>
    </button>
    <?php if ($editingPc): ?><a href="manage_press_cutouts.php" class="btn-outline">Cancel Editing</a><?php endif; ?>
  </div>
</form>

<script>
  (function(){
    var cfs = <?= json_encode($initCustomFields, JSON_UNESCAPED_SLASHES) ?>;
    function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;');}
    window.renderPcCf = function(){
      document.getElementById('pc-cf-list').innerHTML = cfs.map(function(c,i){
        return '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:6px;">' +
          '<input type="text" placeholder="Field Label" value="'+esc(c.label)+'" oninput="window._pcCfs['+i+'].label=this.value" style="padding:5px;border:1px solid #D6D3D1;border-radius:6px;">' +
          '<input type="text" placeholder="Value" value="'+esc(c.value)+'" oninput="window._pcCfs['+i+'].value=this.value" style="padding:5px;border:1px solid #D6D3D1;border-radius:6px;">' +
          '<button type="button" class="btn-danger btn-sm" onclick="window._pcCfs.splice('+i+',1);window.renderPcCf()">&times;</button></div>';
      }).join('');
    };
    window._pcCfs = cfs;
    window.addPcCf = function(preset){ cfs.push({label:preset||'',value:''}); window.renderPcCf(); };
    window.renderPcCf();
    document.getElementById('press-cutout-form').addEventListener('submit', function(){
      document.getElementById('pc_cf_json').value = JSON.stringify(cfs);
    });
  })();
</script>

<!-- Existing Newspaper Cutouts -->
<div class="card">
  <h2 style="margin-top:0;">Managed Newspaper Cutouts (<?= count($items) ?>)</h2>
  <?php foreach ($items as $it): ?>
    <div class="admin-list-row">
      <div style="display:flex;align-items:center;gap:0.75rem;min-width:0;">
        <?php if (!empty($it['thumbnail_url'])): ?>
          <img src="<?= e(mediaUrl((string)$it['thumbnail_url'])) ?>" alt="<?= e((string)$it['title']) ?>" referrerpolicy="no-referrer" style="width:64px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #D6D3D1;flex-shrink:0;">
        <?php else: ?>
          <div style="width:64px;height:48px;border-radius:6px;border:1px solid #D6D3D1;background:#F5F5F4;display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:#78716C;flex-shrink:0;">No Thumb</div>
        <?php endif; ?>
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
            <strong style="color:var(--secondary-color);"><?= e((string)$it['publication_name']) ?></strong>
            <strong><?= e((string)$it['title']) ?></strong>
            <?= cmsModerationStatusBadge((string)($it['moderation_status'] ?? 'published')) ?>
          </div>
          <div style="font-size:0.78rem;color:#78716C;margin-top:2px;">
            <?= e((string)$it['publication_date']) ?> &middot; <?= e((string)$it['category']) ?>
            &middot; <?= (($it['cutout_source_type'] ?? 'upload') === 'external') ? 'Google Drive / External Link' : e((string)($it['cutout_file_name'] ?: 'Uploaded File')) ?>
            &middot; <?= !empty($it['is_published']) ? 'Published' : 'Hidden' ?>
            <?= !empty($it['is_pinned']) ? ' · Pinned' : '' ?>
          </div>
        </div>
      </div>
      <div style="display:flex;gap:0.4rem;flex-shrink:0;">
        <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_cutout"><input type="hidden" name="id" value="<?= (int)$it['id'] ?>"><button type="submit" name="dir" value="up" class="btn-outline btn-sm">&uarr;</button><button type="submit" name="dir" value="down" class="btn-outline btn-sm">&darr;</button></form>
        <a href="?edit_id=<?= (int)$it['id'] ?>" class="btn-primary btn-sm">Edit</a>
        <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_cutout"><input type="hidden" name="id" value="<?= (int)$it['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
      </div>
    </div>
  <?php endforeach; ?>
</div>

<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>
