<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

$user = requireRoleAccess('documents');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);
$msg = '';
$err = '';

$examRestricted = isExamRestrictedDocUser($user);
$allowedSections = $examRestricted ? ['question_papers', 'results'] : ['quick_links', 'question_papers', 'results'];
$allDocCats = getDocumentCategoryConfigs($pdo, null, false);

$rawSec = trim((string)($_GET['sec'] ?? ($_POST['sec'] ?? ($examRestricted ? 'question_papers' : 'all'))));
if ($examRestricted && !in_array($rawSec, ['question_papers', 'results'], true)) {
    $rawSec = 'question_papers';
} elseif (!$examRestricted && $rawSec !== 'all' && !in_array($rawSec, ['quick_links', 'question_papers', 'results'], true)) {
    $rawSec = 'all';
}
$secFilter = $rawSec;

$sectionLabel = static function (string $sec): string {
    if ($sec === 'question_papers') return 'Question Papers';
    if ($sec === 'results') return 'Examination Results';
    return 'Quick Links';
};

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = (string)($_POST['action'] ?? '');

    if ($action === 'add_doc_category') {
        $catName = trim((string)($_POST['cat_name'] ?? ''));
        $catSec  = (string)($_POST['cat_section'] ?? 'question_papers');
        if (!in_array($catSec, ['quick_links', 'question_papers', 'results'], true)) {
            $catSec = 'quick_links';
        }
        if ($catName === '') {
            $err = 'Category name is required.';
        } elseif (!canUserManageDocCategoryOrSection($user, $catSec, $allDocCats)) {
            $err = 'Access Denied: Examination Coordinators may only add categories under Question Papers or Examination Results.';
        } else {
            $dup = false;
            $maxId = 0;
            foreach ($allDocCats as $dc) {
                $maxId = max($maxId, (int)$dc['id']);
                if (($dc['section'] ?? '') === $catSec && strtolower(trim((string)$dc['name'])) === strtolower($catName)) {
                    $dup = true;
                }
            }
            if ($dup) {
                $err = 'Category "' . $catName . '" already exists in ' . $sectionLabel($catSec) . '.';
            } else {
                $nextCats = $allDocCats;
                $nextCats[] = [
                    'id'        => $maxId + 1,
                    'name'      => $catName,
                    'section'   => $catSec,
                    'isActive'  => true,
                    'sortOrder' => count($nextCats) + 1,
                ];
                if (cmsIsSuperAdmin($user)) {
                    $allDocCats = saveDocumentCategoryConfigs($pdo, $nextCats);
                    logAudit($pdo, $user, 'ADD_DOC_CATEGORY', 'Document Category', $catName . ' (' . $catSec . ')');
                    $msg = 'Category "' . $catName . '" added under ' . $sectionLabel($catSec) . '.';
                } else {
                    cmsQueueKvConfigRevision($pdo, $user, 'document_category_configs', 'Add Document Category: ' . $catName, ['categories' => $allDocCats], ['categories' => $nextCats]);
                    $msg = 'New document category "' . $catName . '" submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'rename_doc_category' && !empty($_POST['cat_id'])) {
        $cid = (int)$_POST['cat_id'];
        $newName = trim((string)($_POST['cat_name'] ?? ''));
        if ($newName === '') {
            $err = 'Category name cannot be empty.';
        } else {
            $nextCats = $allDocCats;
            $found = false;
            $oldName = '';
            foreach ($nextCats as &$dc) {
                if ((int)$dc['id'] === $cid) {
                    if (!canUserManageDocCategoryOrSection($user, (string)$dc['section'], $allDocCats)) {
                        $err = 'Access Denied: You cannot modify categories outside Examination sections.';
                        break;
                    }
                    $oldName = (string)$dc['name'];
                    $dc['name'] = $newName;
                    $found = true;
                    break;
                }
            }
            unset($dc);
            if ($err === '' && $found) {
                if (cmsIsSuperAdmin($user)) {
                    $allDocCats = saveDocumentCategoryConfigs($pdo, $nextCats);
                    if ($oldName !== '' && $oldName !== $newName) {
                        $pdo->prepare('UPDATE documents SET category = ? WHERE category = ?')->execute([$newName, $oldName]);
                    }
                    logAudit($pdo, $user, 'RENAME_DOC_CATEGORY', 'Document Category', $oldName . ' -> ' . $newName);
                    $msg = 'Category renamed to "' . $newName . '".';
                } else {
                    cmsQueueKvConfigRevision($pdo, $user, 'document_category_configs', 'Rename Document Category: ' . $oldName . ' → ' . $newName, ['categories' => $allDocCats], [
                        'categories'  => $nextCats,
                        '_rename_old' => $oldName,
                        '_rename_new' => $newName,
                    ]);
                    $msg = 'Category rename "' . $oldName . '" → "' . $newName . '" submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'toggle_doc_category' && !empty($_POST['cat_id'])) {
        $cid = (int)$_POST['cat_id'];
        $nextCats = $allDocCats;
        $catLabel = '#' . $cid;
        foreach ($nextCats as &$dc) {
            if ((int)$dc['id'] === $cid) {
                if (!canUserManageDocCategoryOrSection($user, (string)$dc['section'], $allDocCats)) {
                    $err = 'Access Denied: You cannot toggle categories outside Examination sections.';
                    break;
                }
                $dc['isActive'] = empty($dc['isActive']);
                $catLabel = (string)($dc['name'] ?? $catLabel);
                break;
            }
        }
        unset($dc);
        if ($err === '') {
            if (cmsIsSuperAdmin($user)) {
                $allDocCats = saveDocumentCategoryConfigs($pdo, $nextCats);
                $msg = 'Category visibility updated.';
            } else {
                cmsQueueKvConfigRevision($pdo, $user, 'document_category_configs', 'Toggle Document Category: ' . $catLabel, ['categories' => $allDocCats], ['categories' => $nextCats]);
                $msg = 'Category visibility change submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'move_doc_category' && !empty($_POST['cat_id'])) {
        $cid = (int)$_POST['cat_id'];
        $dir = ($_POST['dir'] ?? 'up') === 'down' ? 1 : -1;
        $nextCats = $allDocCats;
        $permittedIdxs = [];
        foreach ($nextCats as $idx => $dc) {
            if ($examRestricted && !canUserManageDocCategoryOrSection($user, (string)$dc['section'], $nextCats)) {
                continue;
            }
            if ($secFilter !== 'all' && ($dc['section'] ?? '') !== $secFilter) {
                continue;
            }
            $permittedIdxs[] = $idx;
        }
        $posInPerm = array_search($cid, array_map(static fn($i) => (int)$nextCats[$i]['id'], $permittedIdxs), true);
        if ($posInPerm !== false) {
            $targetPos = $posInPerm + $dir;
            if (isset($permittedIdxs[$targetPos])) {
                $idxA = $permittedIdxs[$posInPerm];
                $idxB = $permittedIdxs[$targetPos];
                $tmp = $nextCats[$idxB];
                $nextCats[$idxB] = $nextCats[$idxA];
                $nextCats[$idxA] = $tmp;
                foreach ($nextCats as $ord => &$row) {
                    $row['sortOrder'] = $ord + 1;
                }
                unset($row);
                if (cmsIsSuperAdmin($user)) {
                    $allDocCats = saveDocumentCategoryConfigs($pdo, $nextCats);
                    $msg = 'Category order updated.';
                } else {
                    cmsQueueKvConfigRevision($pdo, $user, 'document_category_configs', 'Reorder Document Category #' . $cid, ['categories' => $allDocCats], ['categories' => $nextCats]);
                    $msg = 'Category reorder submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'delete_doc_category' && !empty($_POST['cat_id'])) {
        $cid = (int)$_POST['cat_id'];
        $nextCats = [];
        $deletedName = '#' . $cid;
        foreach ($allDocCats as $dc) {
            if ((int)$dc['id'] === $cid) {
                if (!canUserManageDocCategoryOrSection($user, (string)$dc['section'], $allDocCats)) {
                    $err = 'Access Denied: You cannot delete categories outside Examination sections.';
                    $nextCats[] = $dc;
                } else {
                    $deletedName = (string)($dc['name'] ?? $deletedName);
                }
                continue;
            }
            $nextCats[] = $dc;
        }
        if ($err === '') {
            if (cmsIsSuperAdmin($user)) {
                $allDocCats = saveDocumentCategoryConfigs($pdo, $nextCats);
                logAudit($pdo, $user, 'DELETE_DOC_CATEGORY', 'Document Category', 'ID #' . $cid);
                $msg = 'Repository category deleted.';
            } else {
                cmsQueueKvConfigRevision($pdo, $user, 'document_category_configs', 'Delete Document Category: ' . $deletedName, ['categories' => $allDocCats], ['categories' => array_values($nextCats)]);
                $msg = 'Category deletion "' . $deletedName . '" submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'upload') {
        $sourceType = ($_POST['source_type'] ?? 'upload') === 'external' ? 'external' : 'upload';
        $title = trim((string)($_POST['title'] ?? ''));
        $catRaw = trim((string)($_POST['category'] ?? 'Circulars & Forms'));
        $catCustom = trim((string)($_POST['category_custom'] ?? ''));
        $category = ($catRaw === '__custom__' && $catCustom !== '') ? $catCustom : $catRaw;
        $isQuick = isset($_POST['is_quick_link']) ? 1 : 0;

        if (!canUserManageDocCategoryOrSection($user, $category, $allDocCats)) {
            $err = 'Access Denied: Examination Coordinators may only publish documents under Question Papers or Examination Results categories.';
        } elseif ($title === '') {
            $err = 'Document title is required.';
        } else {
            $isSuper = cmsIsSuperAdmin($user);
            $insStatus = $isSuper ? 'published' : 'pending_approval';
            if ($sourceType === 'external') {
                $extUrl = trim((string)($_POST['external_url'] ?? ''));
                if (!validateExternalUrl($extUrl)) {
                    $err = 'Please provide a valid external link starting with https:// or http:// (e.g. Google Drive share URL).';
                } else {
                    $stmt = $pdo->prepare('INSERT INTO documents (title, category, source_type, file_url, file_name, file_size_bytes, mime_type, uploaded_at, uploaded_by, is_quick_link, status) VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?)');
                    $stmt->execute([$title, $category, 'external', $extUrl, 'Google Drive / External Link', 0, 'text/uri-list', $user['full_name'], $isQuick, $insStatus]);
                    $docId = (int)$pdo->lastInsertId();
                    if ($isSuper) {
                        logAudit($pdo, $user, 'ADD_EXTERNAL_DOCUMENT', 'Document', $title);
                        $msg = 'External / Google Drive link published: ' . $extUrl;
                    } else {
                        cmsQueuePendingCreate($pdo, $user, 'documents', $docId, $title, [
                            'title' => $title,
                            'category' => $category,
                            'source_type' => 'external',
                            'file_url' => $extUrl,
                            'file_name' => 'Google Drive / External Link',
                            'file_size_bytes' => 0,
                            'mime_type' => 'text/uri-list',
                            'uploaded_by' => $user['full_name'],
                            'is_quick_link' => $isQuick,
                            'status' => 'pending_approval',
                        ]);
                        $msg = 'External document "' . $title . '" submitted for Super Admin approval before going live.';
                    }
                }
            } elseif (!empty($_FILES['doc_file']['name'])) {
                $res = handleCmsUpload($pdo, $_FILES['doc_file'], __DIR__ . '/../uploads', 'document');
                if ($res['ok']) {
                    $stmt = $pdo->prepare('INSERT INTO documents (title, category, source_type, file_url, file_name, file_size_bytes, mime_type, uploaded_at, uploaded_by, is_quick_link, status) VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?)');
                    $stmt->execute([
                        $title,
                        $category,
                        'upload',
                        $res['file_url'],
                        $res['file_name'],
                        $res['size'],
                        $res['mime_type'],
                        $user['full_name'],
                        $isQuick,
                        $insStatus,
                    ]);
                    $docId = (int)$pdo->lastInsertId();
                    if ($isSuper) {
                        logAudit($pdo, $user, 'UPLOAD_DOCUMENT', 'Document', $title);
                        $msg = 'Document uploaded and published securely: ' . $res['file_url'];
                    } else {
                        cmsQueuePendingCreate($pdo, $user, 'documents', $docId, $title, [
                            'title' => $title,
                            'category' => $category,
                            'source_type' => 'upload',
                            'file_url' => $res['file_url'],
                            'file_name' => $res['file_name'],
                            'file_size_bytes' => $res['size'],
                            'mime_type' => $res['mime_type'],
                            'uploaded_by' => $user['full_name'],
                            'is_quick_link' => $isQuick,
                            'status' => 'pending_approval',
                        ]);
                        $msg = 'Uploaded document "' . $title . '" submitted for Super Admin approval before going live.';
                    }
                } else {
                    $err = $res['error'];
                }
            } else {
                $err = 'Please select a file to upload or choose Google Drive / External Link mode.';
            }
        }
    } elseif ($action === 'move' && !empty($_POST['doc_id'])) {
        $docId = (int)$_POST['doc_id'];
        $currStmt = $pdo->prepare('SELECT * FROM documents WHERE id = ? LIMIT 1');
        $currStmt->execute([$docId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'Document record not found.';
        } elseif (!canUserManageDocCategoryOrSection($user, (string)$curr['category'], $allDocCats)) {
            $err = 'Access Denied: Examination Coordinators cannot reorder documents outside Question Papers & Results.';
        } else {
            $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
            if (cmsIsSuperAdmin($user)) {
                if (swapSortOrder($pdo, 'documents', $docId, $dir, null, null, 'uploaded_at DESC, id DESC')) {
                    $msg = 'Document order updated.';
                }
            } else {
                cmsQueueCollectionSwapRevision($pdo, $user, 'documents', $docId, $dir, 'Reorder Document: ' . (string)$curr['title'], null, null, 'uploaded_at DESC, id DESC');
                $msg = 'Document reorder for "' . $curr['title'] . '" submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'delete' && !empty($_POST['doc_id'])) {
        $docId = (int)$_POST['doc_id'];
        $currStmt = $pdo->prepare('SELECT * FROM documents WHERE id = ? LIMIT 1');
        $currStmt->execute([$docId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'Document record not found.';
        } elseif (!canUserManageDocCategoryOrSection($user, (string)$curr['category'], $allDocCats)) {
            $err = 'Access Denied: Examination Coordinators cannot delete documents outside Question Papers & Results.';
        } elseif (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM documents WHERE id = ?')->execute([$docId]);
            logAudit($pdo, $user, 'DELETE_DOCUMENT', 'Document', (string)($curr['title'] ?? 'ID #' . $docId));
            $msg = 'Document removed.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'documents', $docId, (string)($curr['title'] ?? 'Document #' . $docId), $curr);
            $msg = 'Delete request for document "' . ($curr['title'] ?? '#' . $docId) . '" submitted for Super Admin approval.';
        }
    }
}

$allDocs = $pdo->query('SELECT * FROM documents ORDER BY sort_order ASC, uploaded_at DESC, id DESC')->fetchAll();
$visibleDocs = array_values(array_filter($allDocs, static function (array $d) use ($allowedSections, $secFilter, $allDocCats): bool {
    $sec = resolveDocumentSectionByCategory((string)($d['category'] ?? ''), $allDocCats);
    if (!in_array($sec, $allowedSections, true)) return false;
    if ($secFilter !== 'all' && $sec !== $secFilter) return false;
    return true;
}));

$sectionCats = array_values(array_filter($allDocCats, static function (array $c) use ($allowedSections, $secFilter): bool {
    if (!in_array(($c['section'] ?? ''), $allowedSections, true)) return false;
    if ($secFilter !== 'all' && ($c['section'] ?? '') !== $secFilter) return false;
    return true;
}));

$groupedActiveCats = [];
foreach ($allowedSections as $secKey) {
    $groupedActiveCats[$secKey] = getDocumentCategoryConfigs($pdo, $secKey, true);
}

$adminPageTitle = $examRestricted
    ? 'Examination Coordinator — Question Papers & Results Repository'
    : 'Documents, Question Papers & Examination Results Manager';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>
  <?php if ($examRestricted): ?>
    <div class="card" style="background:#FFFBEB;border-color:#FCD34D;margin-bottom:1.1rem;">
      <strong style="color:#92400E;display:block;margin-bottom:0.2rem;">Examination Coordinator Role Scope Active</strong>
      <small style="color:#78350F;">You have dedicated Role-Based Access to publish and manage <strong>Question Papers Download</strong> and <strong>Examination Results</strong> (PDF uploads, Google Drive links, and programme categories).</small>
    </div>
  <?php endif; ?>

  <!-- Section Navigation Tabs -->
  <div class="admin-subtabs" style="margin-bottom:1.1rem;">
    <?php if (!$examRestricted): ?>
      <a href="?sec=all" class="admin-subtab <?= $secFilter === 'all' ? 'is-active' : '' ?>">All Sections (<?= count($allDocs) ?>)</a>
    <?php endif; ?>
    <?php foreach ($allowedSections as $secKey):
      $secCount = count(array_filter($allDocs, static fn(array $d): bool => resolveDocumentSectionByCategory((string)($d['category'] ?? ''), $allDocCats) === $secKey));
    ?>
      <a href="?sec=<?= e($secKey) ?>" class="admin-subtab <?= $secFilter === $secKey ? 'is-active' : '' ?>">
        <?= e($sectionLabel($secKey)) ?> (<?= (int)$secCount ?>)
      </a>
    <?php endforeach; ?>
  </div>

  <!-- Manage Section Categories -->
  <div class="card" style="margin-bottom:1.25rem;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.75rem;">
      <div>
        <h2 style="margin:0;font-size:1.05rem;">Manage Repository Categories (<?= count($sectionCats) ?>)</h2>
        <small style="color:var(--text-muted);">Categories added here appear automatically as filter buttons on Quick Links, Question Papers Download &amp; Examination Results pages.</small>
      </div>
    </div>
    <form method="post" style="display:grid;grid-template-columns:2fr 1.2fr auto;gap:0.6rem;align-items:end;margin-bottom:0.9rem;">
      <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
      <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
      <input type="hidden" name="action" value="add_doc_category">
      <label style="font-size:0.8rem;font-weight:600;">New Category Name
        <input type="text" name="cat_name" required placeholder="e.g. First Year Common Question Papers" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.8rem;font-weight:600;">Target Section
        <select name="cat_section" style="width:100%;padding:0.45rem;margin-top:3px;">
          <?php foreach ($allowedSections as $secKey): ?>
            <option value="<?= e($secKey) ?>" <?= ($secFilter === $secKey || ($secFilter === 'all' && $secKey === 'question_papers')) ? 'selected' : '' ?>><?= e($sectionLabel($secKey)) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <button type="submit" class="btn-primary">+ Add Category</button>
    </form>

    <div style="display:grid;gap:0.4rem;">
      <?php foreach ($sectionCats as $cIdx => $cRow): ?>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;padding:0.45rem 0.65rem;border:1px solid var(--border-color);border-radius:8px;flex-wrap:wrap;">
          <form method="post" style="display:flex;align-items:center;gap:0.5rem;flex:1;min-width:220px;">
            <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
            <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
            <input type="hidden" name="action" value="rename_doc_category">
            <input type="hidden" name="cat_id" value="<?= (int)$cRow['id'] ?>">
            <span style="font-size:0.72rem;font-weight:700;padding:0.15rem 0.45rem;border-radius:4px;background:#E7E5E4;white-space:nowrap;"><?= e($sectionLabel((string)$cRow['section'])) ?></span>
            <input type="text" name="cat_name" value="<?= e((string)$cRow['name']) ?>" style="padding:0.3rem 0.45rem;font-size:0.82rem;flex:1;<?= empty($cRow['isActive']) ? 'text-decoration:line-through;color:#78716C;' : '' ?>">
            <button type="submit" class="btn-secondary btn-sm">Save Name</button>
          </form>
          <div style="display:flex;gap:0.3rem;align-items:center;">
            <form method="post" style="display:inline;">
              <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
              <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
              <input type="hidden" name="action" value="toggle_doc_category">
              <input type="hidden" name="cat_id" value="<?= (int)$cRow['id'] ?>">
              <button type="submit" class="btn-secondary btn-sm"><?= empty($cRow['isActive']) ? 'Show' : 'Hide' ?></button>
            </form>
            <form method="post" style="display:inline;">
              <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
              <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
              <input type="hidden" name="action" value="move_doc_category">
              <input type="hidden" name="cat_id" value="<?= (int)$cRow['id'] ?>">
              <button type="submit" name="dir" value="up" class="btn-secondary btn-sm" <?= $cIdx === 0 ? 'disabled' : '' ?>>&uarr;</button>
              <button type="submit" name="dir" value="down" class="btn-secondary btn-sm" <?= $cIdx === count($sectionCats) - 1 ? 'disabled' : '' ?>>&darr;</button>
            </form>
            <form method="post" style="display:inline;" onsubmit="return confirm('Delete category <?= e((string)$cRow['name']) ?>?');">
              <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
              <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
              <input type="hidden" name="action" value="delete_doc_category">
              <input type="hidden" name="cat_id" value="<?= (int)$cRow['id'] ?>">
              <button type="submit" class="btn-danger btn-sm">Delete</button>
            </form>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>

  <form method="post" enctype="multipart/form-data" class="card" style="margin-bottom:1.5rem;">
    <h2 style="margin-top:0;"><?= $examRestricted ? 'Publish Question Paper / Examination Result (File OR Google Drive Link)' : 'Publish Document, Question Paper or Result (File Upload OR Google Drive Link)' ?></h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
    <input type="hidden" name="action" value="upload">

    <div class="grid-2" style="margin-bottom:0.65rem;">
      <label>Document / Paper / Result Title
        <input type="text" name="title" required placeholder="<?= $secFilter === 'question_papers' ? 'e.g. CSE Sem-V Machine Learning Question Paper (Nov 2026)' : ($secFilter === 'results' ? 'e.g. Winter 2026 B.Tech Sem-VII Result Gazette' : 'e.g. FRA Fee Structure 2026-27') ?>" style="width:100%;padding:0.5rem;">
      </label>
      <label>Repository Category (Section Scoped)
        <select name="category" onchange="toggleCustomDocCat(this.value)" style="width:100%;padding:0.5rem;">
          <?php foreach ($groupedActiveCats as $secKey => $catList): ?>
            <?php if (!empty($catList)): ?>
              <optgroup label="<?= e($sectionLabel($secKey)) ?>">
                <?php foreach ($catList as $cOpt): ?>
                  <option value="<?= e((string)$cOpt['name']) ?>" <?= ($secFilter !== 'all' && $secKey === $secFilter && $cOpt === $catList[0]) ? 'selected' : '' ?>>
                    <?= e((string)$cOpt['name']) ?>
                  </option>
                <?php endforeach; ?>
              </optgroup>
            <?php endif; ?>
          <?php endforeach; ?>
          <?php if (!$examRestricted): ?>
            <option value="__custom__">+ Custom Category Name...</option>
          <?php endif; ?>
        </select>
      </label>
    </div>

    <div id="custom-doc-cat-wrap" style="display:none;margin-bottom:0.65rem;">
      <label style="font-size:0.84rem;font-weight:600;">Custom Category Name
        <input type="text" name="category_custom" placeholder="Enter custom category name..." style="width:100%;padding:0.5rem;">
      </label>
    </div>

    <div style="display:flex;gap:1.5rem;margin-bottom:0.75rem;font-size:0.9rem;font-weight:600;">
      <label><input type="radio" name="source_type" value="upload" checked onchange="toggleDocMode(this.value)"> Upload File (PDF / DOCX / XLSX / Image)</label>
      <label><input type="radio" name="source_type" value="external" onchange="toggleDocMode(this.value)"> Google Drive / External Download Link</label>
    </div>

    <div id="doc-upload-box" style="margin-bottom:0.75rem;">
      <input id="doc-file-input" type="file" name="doc_file" required>
    </div>
    <div id="doc-external-box" style="display:none;margin-bottom:0.75rem;">
      <input id="doc-url-input" type="url" name="external_url" placeholder="https://drive.google.com/drive/folders/... or https://drive.google.com/file/d/.../view" style="width:100%;padding:0.5rem;">
    </div>

    <label style="display:block;margin-bottom:0.75rem;"><input type="checkbox" name="is_quick_link" checked> Show in Repository &amp; Highlighted Downloads</label>
    <button type="submit" class="btn-primary">Publish to Repository</button>
  </form>

  <div class="card">
    <h3 style="margin-top:0;"><?= $secFilter === 'all' ? 'All Published Documents' : e($sectionLabel($secFilter)) ?> (<?= count($visibleDocs) ?>)</h3>
    <table class="data-table">
      <thead><tr><th>Order</th><th>Title</th><th>Section &amp; Category</th><th>Source / Size</th><th>URL</th><th>Action</th></tr></thead>
      <tbody>
        <?php foreach ($visibleDocs as $d):
          $isExt = (($d['source_type'] ?? '') === 'external') || isExternalHttpUrl($d['file_url']);
          $dSec = resolveDocumentSectionByCategory((string)($d['category'] ?? ''), $allDocCats);
        ?>
          <tr>
            <td style="white-space:nowrap;">
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="sec" value="<?= e($secFilter) ?>"><input type="hidden" name="action" value="move"><input type="hidden" name="doc_id" value="<?= (int)$d['id'] ?>"><button type="submit" name="dir" value="up" class="btn-secondary" style="padding:2px 6px;">&uarr;</button><button type="submit" name="dir" value="down" class="btn-secondary" style="padding:2px 6px;">&darr;</button></form>
              <span style="margin-left:4px;font-size:0.8rem;">#<?= (int)($d['sort_order'] ?? 1) ?></span>
            </td>
            <td>
              <strong><?= e($d['title']) ?></strong>
              <div style="margin-top:3px;"><?= cmsModerationStatusBadge((string)($d['status'] ?? 'published')) ?></div>
            </td>
            <td>
              <span style="display:inline-block;font-size:0.7rem;font-weight:700;padding:0.12rem 0.42rem;border-radius:4px;background:#E7E5E4;margin-bottom:2px;"><?= e($sectionLabel($dSec)) ?></span><br>
              <?= e($d['category']) ?>
            </td>
            <td><?= $isExt ? 'External URL / Drive' : e(formatBytes((int)$d['file_size_bytes'])) ?></td>
            <td style="max-width:260px;overflow-wrap:anywhere;"><code><?= e($d['file_url']) ?></code></td>
            <td>
              <form method="post" style="display:inline;">
                <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
                <input type="hidden" name="sec" value="<?= e($secFilter) ?>">
                <input type="hidden" name="action" value="delete">
                <input type="hidden" name="doc_id" value="<?= (int)$d['id'] ?>">
                <button type="submit" class="btn-secondary">Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
<script>
function toggleDocMode(mode) {
  var upBox = document.getElementById('doc-upload-box');
  var exBox = document.getElementById('doc-external-box');
  var fileIn = document.getElementById('doc-file-input');
  var urlIn = document.getElementById('doc-url-input');
  if (mode === 'external') {
    upBox.style.display = 'none';
    exBox.style.display = 'block';
    fileIn.required = false;
    urlIn.required = true;
  } else {
    upBox.style.display = 'block';
    exBox.style.display = 'none';
    fileIn.required = true;
    urlIn.required = false;
  }
}
function toggleCustomDocCat(val) {
  var wrap = document.getElementById('custom-doc-cat-wrap');
  if (wrap) wrap.style.display = (val === '__custom__') ? 'block' : 'none';
}
</script>
<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>

