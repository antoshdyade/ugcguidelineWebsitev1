<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

$user = requireRoleAccess('pages');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);
$msg = '';
$err = '';

$allCats = $pdo->query('SELECT * FROM categories ORDER BY sort_order ASC, id ASC')->fetchAll();
$catsById = [];
$cats = [];
foreach ($allCats as $c) {
    $catsById[(int)$c['id']] = $c;
    if (canAccessCategory($user, $c['slug'])) {
        $cats[] = $c;
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = $_POST['action'] ?? '';

    if ($action === 'create' || $action === 'update') {
        $targetCatId = (int)($_POST['category_id'] ?? 0);
        $targetCat = $catsById[$targetCatId] ?? null;

        if ($action === 'update' && !empty($_POST['page_id'])) {
            $chk = $pdo->prepare('SELECT p.*, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id WHERE p.id = ? LIMIT 1');
            $chk->execute([(int)$_POST['page_id']]);
            $existing = $chk->fetch();
            if (!$existing || !canAccessPage($user, $existing, $existing['cat_slug'])) {
                $err = 'Access Denied: You do not have permission to edit this specific page.';
            } elseif (!$targetCat || ($targetCatId !== (int)$existing['category_id'] && !canAccessCategory($user, $targetCat['slug']))) {
                $err = 'Access Denied: Your RBAC role does not allow moving this page to that category.';
            }
        } else {
            if (!$targetCat || !canAccessCategory($user, $targetCat['slug'])) {
                $err = 'Access Denied: Your RBAC role does not allow creating pages in this category.';
            }
        }

        if ($err === '') {
            $pdfUrl = trim($_POST['attached_pdf_url'] ?? '');
            $pdfLabel = trim($_POST['attached_pdf_label'] ?? '');
            if (!empty($_FILES['pdf_file']['name'])) {
                $up = handleCmsUpload($pdo, $_FILES['pdf_file'], __DIR__ . '/../uploads', 'document');
                if ($up['ok']) {
                    $pdfUrl = $up['file_url'];
                    if ($pdfLabel === '') {
                        $pdfLabel = 'Download Attachment (' . $_FILES['pdf_file']['name'] . ')';
                    }
                } else {
                    $err = $up['error'];
                }
            } elseif ($pdfUrl !== '' && strpos($pdfUrl, 'uploads/') !== 0 && !validateExternalUrl($pdfUrl)) {
                $err = 'Attachment URL must be a relative uploads/... path or a valid https:// / http:// link (e.g. Google Drive).';
            }
        }

        $elementsJson = null;
        if ($err === '') {
            $rawElsJson = trim((string)($_POST['elements_json'] ?? ''));
            $decodedEls = $rawElsJson !== '' ? json_decode($rawElsJson, true) : [];
            if ($rawElsJson !== '' && !is_array($decodedEls)) {
                $err = 'Invalid page elements payload.';
            } else {
                $elRes = normalizePhpPageElements(is_array($decodedEls) ? $decodedEls : []);
                if (!empty($elRes['error'])) {
                    $err = (string)$elRes['error'];
                } else {
                    $elementsJson = !empty($elRes['elements'])
                        ? json_encode($elRes['elements'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
                        : null;
                }
            }
        }

        if ($err === '') {
            $rawSlug = trim((string)($_POST['slug'] ?? ''));
            if ($rawSlug === '') {
                $rawSlug = trim((string)($_POST['title'] ?? ''));
            }
            $slug = normalizePhpSlug($rawSlug);
            if ($slug === '') {
                $slug = 'page-' . random_int(100, 999);
            }
            $sortOrder = max(1, (int)($_POST['sort_order'] ?? 1));
            $metaDesc = trim((string)($_POST['meta_description'] ?? ''));
            $isShareable = (isset($_POST['is_shareable']) || isset($_POST['show_share_bar'])) ? 1 : 0;
            $desiredPublished = isset($_POST['is_published']) ? 1 : 0;
            $titleClean = trim((string)$_POST['title']);
            $subtitleClean = trim((string)($_POST['subtitle'] ?? ''));
            $contentHtml = (string)($_POST['content_html'] ?? '<p></p>');
            $isSuper = cmsIsSuperAdmin($user);

            if ($action === 'update' && !empty($_POST['page_id'])) {
                $pid = (int)$_POST['page_id'];
                if ($isSuper) {
                    $stmt = $pdo->prepare(
                        'UPDATE pages SET category_id = ?, slug = ?, title = ?, subtitle = ?, meta_description = ?, content_html = ?, attached_pdf_url = ?, attached_pdf_label = ?, elements_json = ?, show_share_bar = ?, is_shareable = ?, is_published = ?, sort_order = ?, updated_by = ?, updated_at = CURDATE(), status = \'published\' WHERE id = ?'
                    );
                    $stmt->execute([
                        $targetCatId,
                        $slug,
                        $titleClean,
                        $subtitleClean,
                        $metaDesc,
                        $contentHtml,
                        $pdfUrl !== '' ? $pdfUrl : null,
                        $pdfLabel !== '' ? $pdfLabel : null,
                        $elementsJson,
                        $isShareable,
                        $isShareable,
                        $desiredPublished,
                        $sortOrder,
                        $user['full_name'],
                        $pid,
                    ]);
                    logAudit($pdo, $user, 'UPDATE_PAGE', 'Page', $titleClean);
                    $msg = 'Disclosure page updated and published.';
                } else {
                    $proposed = [
                        'category_id'        => $targetCatId,
                        'slug'               => $slug,
                        'title'              => $titleClean,
                        'subtitle'           => $subtitleClean,
                        'meta_description'   => $metaDesc,
                        'content_html'       => $contentHtml,
                        'attached_pdf_url'   => $pdfUrl !== '' ? $pdfUrl : null,
                        'attached_pdf_label' => $pdfLabel !== '' ? $pdfLabel : null,
                        'elements_json'      => $elementsJson,
                        'show_share_bar'     => $isShareable,
                        'is_shareable'       => $isShareable,
                        'is_published'       => $desiredPublished,
                        'sort_order'         => $sortOrder,
                        'updated_by'         => $user['full_name'],
                        'updated_at'         => date('Y-m-d'),
                    ];
                    cmsQueuePendingUpdate($pdo, $user, 'pages', $pid, $titleClean, $existing, $proposed);
                    $msg = 'Changes submitted for Super Admin approval. Live page remains unchanged until approved.';
                }
            } else {
                $stmt = $pdo->prepare(
                    'INSERT INTO pages (category_id, slug, title, subtitle, meta_description, content_html, attached_pdf_url, attached_pdf_label, elements_json, show_share_bar, is_shareable, is_published, sort_order, updated_by, updated_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?)'
                );
                $stmt->execute([
                    $targetCatId,
                    $slug,
                    $titleClean,
                    $subtitleClean,
                    $metaDesc,
                    $contentHtml,
                    $pdfUrl !== '' ? $pdfUrl : null,
                    $pdfLabel !== '' ? $pdfLabel : null,
                    $elementsJson,
                    $isShareable,
                    $isShareable,
                    $isSuper ? $desiredPublished : 0,
                    $sortOrder,
                    $user['full_name'],
                    $isSuper ? 'published' : 'pending_approval',
                ]);
                $newPageId = (int)$pdo->lastInsertId();
                if ($isSuper) {
                    logAudit($pdo, $user, 'CREATE_PAGE', 'Page', $titleClean);
                    $msg = 'Disclosure page created successfully.';
                } else {
                    cmsQueuePendingCreate($pdo, $user, 'pages', $newPageId, $titleClean, [
                        'category_id'        => $targetCatId,
                        'slug'               => $slug,
                        'title'              => $titleClean,
                        'subtitle'           => $subtitleClean,
                        'meta_description'   => $metaDesc,
                        'elements_json'      => $elementsJson,
                        'is_shareable'       => $isShareable,
                        'is_published'       => $desiredPublished,
                        'sort_order'         => $sortOrder,
                    ]);
                    $msg = 'Page submitted for Super Admin approval. It remains hidden until approved.';
                }
            }
        }
    } elseif ($action === 'toggle_publish' && !empty($_POST['page_id'])) {
        $chk = $pdo->prepare('SELECT p.*, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id WHERE p.id = ? LIMIT 1');
        $chk->execute([(int)$_POST['page_id']]);
        $existing = $chk->fetch();
        if (!$existing || !canAccessPage($user, $existing, $existing['cat_slug'])) {
            $err = 'Access Denied: Cannot change visibility of a page outside your RBAC scope.';
        } else {
            $nextState = !empty($existing['is_published']) ? 0 : 1;
            if (cmsIsSuperAdmin($user)) {
                $pdo->prepare("UPDATE pages SET is_published = ?, status = 'published', updated_by = ?, updated_at = CURDATE() WHERE id = ?")
                    ->execute([$nextState, $user['full_name'], (int)$existing['id']]);
                logAudit($pdo, $user, $nextState ? 'SHOW_PAGE' : 'HIDE_PAGE', 'Page', $existing['title']);
                $msg = 'Micro-page "' . $existing['title'] . '" is now ' . ($nextState ? 'Visible (Published).' : 'Hidden (Draft).');
            } else {
                cmsQueuePendingUpdate($pdo, $user, 'pages', (int)$existing['id'], (string)$existing['title'], $existing, [
                    'is_published' => $nextState,
                    'updated_by'   => $user['full_name'],
                    'updated_at'   => date('Y-m-d'),
                ]);
                $msg = 'Visibility change for "' . $existing['title'] . '" submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'delete') {
        $chk = $pdo->prepare('SELECT p.*, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id WHERE p.id = ? LIMIT 1');
        $chk->execute([(int)$_POST['page_id']]);
        $existing = $chk->fetch();
        if (!$existing || !canAccessPage($user, $existing, $existing['cat_slug'])) {
            $err = 'Access Denied: Cannot delete a page outside your RBAC scope.';
        } elseif (cmsIsSuperAdmin($user)) {
            $stmt = $pdo->prepare('DELETE FROM pages WHERE id = ?');
            $stmt->execute([(int)$_POST['page_id']]);
            logAudit($pdo, $user, 'DELETE_PAGE', 'Page', $existing['title']);
            $msg = 'Page deleted.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'pages', (int)$existing['id'], (string)$existing['title'], $existing);
            $msg = 'Deletion request for "' . $existing['title'] . '" submitted for Super Admin approval. Live page remains untouched.';
        }
    } elseif ($action === 'move' && !empty($_POST['page_id'])) {
        $chk = $pdo->prepare('SELECT p.*, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id WHERE p.id = ? LIMIT 1');
        $chk->execute([(int)$_POST['page_id']]);
        $existing = $chk->fetch();
        if (!$existing || !canAccessPage($user, $existing, $existing['cat_slug'])) {
            $err = 'Access Denied: Cannot reorder a page outside your RBAC scope.';
        } else {
            $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
            if (cmsIsSuperAdmin($user)) {
                if (swapSortOrder($pdo, 'pages', (int)$existing['id'], $dir, 'category_id', (int)$existing['category_id'], 'id DESC')) {
                    logAudit($pdo, $user, 'REORDER_PAGES', 'Page', $existing['title']);
                    $msg = 'Page order updated.';
                }
            } else {
                cmsQueueCollectionSwapRevision($pdo, $user, 'pages', (int)$existing['id'], $dir, 'Reorder Page: ' . (string)$existing['title'], 'category_id', (int)$existing['category_id'], 'id DESC');
                $msg = 'Page reorder for "' . $existing['title'] . '" submitted for Super Admin approval.';
            }
        }
    }
}

$editingPage = null;
if (!empty($_GET['edit'])) {
    $st = $pdo->prepare('SELECT p.*, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id WHERE p.id = ? LIMIT 1');
    $st->execute([(int)$_GET['edit']]);
    $cand = $st->fetch() ?: null;
    if ($cand && canAccessPage($user, $cand, $cand['cat_slug'])) {
        $editingPage = $cand;
    } elseif ($cand) {
        $err = 'Access Denied: Requested page is outside your RBAC permission scope.';
    }
}

$filterCatId = !empty($_GET['cat']) ? (int)$_GET['cat'] : 0;
if ($filterCatId > 0) {
    $stPg = $pdo->prepare('SELECT p.*, c.name AS cat_name, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id WHERE p.category_id = ? ORDER BY p.sort_order ASC, p.id DESC');
    $stPg->execute([$filterCatId]);
    $rawPages = $stPg->fetchAll();
} else {
    $rawPages = $pdo->query('SELECT p.*, c.name AS cat_name, c.slug AS cat_slug FROM pages p JOIN categories c ON p.category_id = c.id ORDER BY c.sort_order ASC, p.sort_order ASC, p.id DESC')->fetchAll();
}
$pages = array_values(array_filter($rawPages, static fn($pg) => canAccessPage($user, $pg, $pg['cat_slug'])));

$adminPageTitle = $editingPage ? 'Edit Page: ' . $editingPage['title'] : 'Manage Dynamic UGC & Autonomous Micro-Pages';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>
  <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.85rem;">
    <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
      <a href="manage_pages.php" class="<?= $filterCatId === 0 ? 'btn-primary' : 'btn-secondary' ?>" style="font-size:0.8rem;padding:0.35rem 0.7rem;">All Permitted Categories</a>
      <?php foreach ($cats as $c): ?>
        <a href="?cat=<?= (int)$c['id'] ?>" class="<?= $filterCatId === (int)$c['id'] ? 'btn-primary' : 'btn-secondary' ?>" style="font-size:0.8rem;padding:0.35rem 0.7rem;">
          <?= e($c['name']) ?>
        </a>
      <?php endforeach; ?>
    </div>
    <?php if (canAccessResource($user, 'categories')): ?>
      <a href="manage_categories.php" class="btn-secondary" style="font-size:0.8rem;padding:0.35rem 0.75rem;">Manage Categories &amp; Nav &rarr;</a>
    <?php endif; ?>
  </div>

  <?php if (!empty($user['allowed_page_ids']) || $user['role'] === 'specific_page_editor'): ?>
    <div style="background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;padding:0.65rem 0.9rem;border-radius:8px;font-size:0.82rem;margin-bottom:1rem;">
      <strong>Per-Page / Category RBAC Active:</strong> You are authorized to edit <?= count($pages) ?> specifically assigned disclosure page(s)<?= !empty($cats) ? ' across ' . count($cats) . ' permitted category(ies)' : '' ?>.
    </div>
  <?php elseif ($user['role'] === 'exam_controller'): ?>
    <div style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;padding:0.65rem 0.9rem;border-radius:8px;font-size:0.82rem;margin-bottom:1rem;">
      <strong>Examination Controller Scope:</strong> Scoped strictly to Examination Cell &amp; CoE micro-pages.
    </div>
  <?php endif; ?>

  <?php
  $formCats = $cats;
  if ($editingPage && empty($formCats) && isset($catsById[(int)$editingPage['category_id']])) {
      $formCats = [$catsById[(int)$editingPage['category_id']]];
  }
  ?>
  <?php if (!empty($formCats)): ?>
  <form method="post" enctype="multipart/form-data" class="card" style="margin-bottom:1.5rem;">
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="<?= $editingPage ? 'update' : 'create' ?>">
    <?php if ($editingPage): ?>
      <input type="hidden" name="page_id" value="<?= (int)$editingPage['id'] ?>">
    <?php endif; ?>
    <div class="grid-2" style="margin-bottom:0.75rem;">
      <select name="category_id" required style="padding:0.5rem;">
        <?php foreach ($formCats as $c): ?>
          <?php $selectedCat = $editingPage ? (int)$editingPage['category_id'] : $filterCatId; ?>
          <option value="<?= (int)$c['id'] ?>" <?= $selectedCat === (int)$c['id'] ? 'selected' : '' ?>>
            <?= e($c['name']) ?>
          </option>
        <?php endforeach; ?>
      </select>
      <div style="display:flex;gap:0.5rem;">
        <input type="text" name="slug" required value="<?= e($editingPage['slug'] ?? '') ?>" placeholder="url-slug" style="flex:1;padding:0.5rem;">
        <input type="number" name="sort_order" min="1" value="<?= (int)($editingPage['sort_order'] ?? 1) ?>" title="Sr. No. / Order" style="width:72px;padding:0.5rem;">
      </div>
    </div>
    <input type="text" name="title" required value="<?= e($editingPage['title'] ?? '') ?>" placeholder="Page Title" style="width:100%;padding:0.5rem;margin-bottom:0.75rem;">
    <input type="text" name="subtitle" value="<?= e($editingPage['subtitle'] ?? '') ?>" placeholder="Subtitle / UGC Reference" style="width:100%;padding:0.5rem;margin-bottom:0.75rem;">
    <input type="text" name="meta_description" value="<?= e((string)($editingPage['meta_description'] ?? '')) ?>" placeholder="OpenGraph & SEO Meta Description (used when sharing on WhatsApp / LinkedIn / Google)" style="width:100%;padding:0.5rem;margin-bottom:0.75rem;">

    <?php if (!$editingPage): ?>
      <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;padding:0.65rem 0.85rem;margin-bottom:0.75rem;">
        <div style="font-size:0.76rem;font-weight:700;color:#92400E;margin-bottom:0.4rem;text-transform:uppercase;">
          1-Click Standard Micro-Page Templates (Admissions &amp; IQAC / NAAC)
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
          <button type="button" class="btn-secondary" style="font-size:0.76rem;padding:0.3rem 0.6rem;" onclick="svcoerApplyPagePreset('admissions-fee','CAP Round Cut-Off List & Merit Ranks','Branch-Wise Opening & Closing Percentiles / Ranks','<h2>CAP Round Cut-Off Matrix</h2><table class=&quot;cms-table cms-table-navy&quot;><thead><tr><th>Programme</th><th>Choice Code</th><th>Open %ile</th><th>OBC %ile</th><th>TFWS %ile</th></tr></thead><tbody><tr><td>B.Tech Computer Science &amp; Engg</td><td>0622024510</td><td>91.42</td><td>89.65</td><td>94.10</td></tr></tbody></table>')">+ CAP Cut-Off List</button>
          <button type="button" class="btn-secondary" style="font-size:0.76rem;padding:0.3rem 0.6rem;" onclick="svcoerApplyPagePreset('admissions-fee','Direct Second Year (DSE) Admissions','Diploma Lateral Entry Eligibility & Seat Matrix','<h2>Direct Second Year (DSE) Admission Details</h2><p>Diploma holders in Engineering/Technology are eligible for Direct Second Year B.Tech admissions through Maharashtra State CET Cell CAP.</p>')">+ Lateral Entry (DSE)</button>
          <button type="button" class="btn-secondary" style="font-size:0.76rem;padding:0.3rem 0.6rem;" onclick="svcoerApplyPagePreset('admissions-fee','Admission Counseling & Spot Round Notice','Important Schedule for Prospective Candidates','<h2>Official Admission Notice</h2><p>Reporting dates, document scrutiny hours, and Institute Level / Against-CAP spot vacancy rounds published transparently.</p>')">+ Admission Notice</button>
          <button type="button" class="btn-secondary" style="font-size:0.76rem;padding:0.3rem 0.6rem;" onclick="svcoerApplyPagePreset('iqac-naac','NAAC Criterion Supporting Documents','Metric-Wise SSR & DVV Supporting Data Matrix','<h2>NAAC Criterion Supporting Data</h2><table class=&quot;cms-table cms-table-navy&quot;><thead><tr><th>Metric ID</th><th>Description</th><th>Verification Status</th></tr></thead><tbody><tr><td>1.1.1</td><td>Curricular Planning &amp; Implementation</td><td>DVV Verified</td></tr></tbody></table>')">+ NAAC Criterion File</button>
          <button type="button" class="btn-secondary" style="font-size:0.76rem;padding:0.3rem 0.6rem;" onclick="svcoerApplyPagePreset('iqac-naac','Annual Quality Assurance Report (AQAR)','NAAC Yearly Quality Submission Dossier','<h2>AQAR Submission Overview</h2><p>Annual data report covering curriculum enrichment, R&amp;D grants, student progression, and institutional values audited by IQAC.</p>')">+ AQAR Annual Report</button>
          <button type="button" class="btn-secondary" style="font-size:0.76rem;padding:0.3rem 0.6rem;" onclick="svcoerApplyPagePreset('iqac-naac','IQAC Meeting Minutes & ATR','Quarterly Agenda Resolutions & Action Taken Report','<h2>IQAC Review Minutes &amp; Action Taken</h2><table class=&quot;cms-table cms-table-navy&quot;><thead><tr><th>Agenda Item</th><th>Resolution</th><th>Action Taken Report (ATR)</th></tr></thead><tbody><tr><td>OBE Audit</td><td>Quarterly CO-PO Review</td><td>Completed &amp; verified</td></tr></tbody></table>')">+ IQAC Minutes &amp; ATR</button>
        </div>
      </div>
      <script>
        function svcoerApplyPagePreset(catSlug, title, subtitle, html) {
          var form = document.querySelector('form.card');
          if (!form) return;
          var catSel = form.querySelector('select[name="category_id"]');
          if (catSel) {
            for (var i = 0; i < catSel.options.length; i++) {
              var txt = (catSel.options[i].textContent || '').toLowerCase();
              if ((catSlug === 'admissions-fee' && txt.indexOf('admission') !== -1) ||
                  (catSlug === 'iqac-naac' && (txt.indexOf('iqac') !== -1 || txt.indexOf('naac') !== -1))) {
                catSel.selectedIndex = i;
                break;
              }
            }
          }
          var slugInp = form.querySelector('input[name="slug"]');
          var titleInp = form.querySelector('input[name="title"]');
          var subInp = form.querySelector('input[name="subtitle"]');
          var ta = form.querySelector('textarea[name="content_html"]');
          var cleanSlug = title.toLowerCase().replace(/&/g, '-and-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + String(Date.now()).slice(-4);
          if (titleInp) titleInp.value = title;
          if (slugInp) slugInp.value = cleanSlug;
          if (subInp) subInp.value = subtitle;
          if (ta) {
            ta.value = html;
            if (window.tinymce && tinymce.activeEditor) {
              tinymce.activeEditor.setContent(html);
            }
            var visualArea = form.querySelector('.rte-visual[contenteditable="true"]');
            if (visualArea) {
              visualArea.innerHTML = html;
            }
          }
        }
      </script>
    <?php endif; ?>

    <label style="display:block;font-weight:600;margin-bottom:0.35rem;">Page Content (Visual Word-Style Editor &amp; Optional HTML Source Toggle):</label>
    <textarea class="rich-editor" data-csrf="<?= e(csrfToken()) ?>" data-upload-url="<?= e(baseUrl('admin/upload_handler.php')) ?>" name="content_html" rows="10"><?= htmlspecialchars($editingPage['content_html'] ?? '<h2>Disclosure Overview</h2><p>Enter institutional disclosure details...</p>', ENT_QUOTES, 'UTF-8') ?></textarea>

    <div class="grid-2" style="margin:0.75rem 0;">
      <label style="font-size:0.85rem;">Upload Attached PDF (Optional):
        <input type="file" name="pdf_file" accept="application/pdf" style="display:block;margin-top:4px;">
      </label>
      <label style="font-size:0.85rem;">Or Paste External / Google Drive PDF Link &amp; Label:
        <input type="text" name="attached_pdf_url" value="<?= e($editingPage['attached_pdf_url'] ?? '') ?>" placeholder="https://drive.google.com/... or uploads/document.pdf" style="width:100%;padding:0.4rem;margin-bottom:4px;">
        <input type="text" name="attached_pdf_label" value="<?= e($editingPage['attached_pdf_label'] ?? '') ?>" placeholder="Download Official PDF / Open Google Drive" style="width:100%;padding:0.4rem;">
      </label>
    </div>

    <?php
      $initialPageEls = [];
      if ($editingPage && !empty($editingPage['elements_json'])) {
          $dec = json_decode((string)$editingPage['elements_json'], true);
          if (is_array($dec)) $initialPageEls = $dec;
      }
      $initialPageElsJson = json_encode($initialPageEls, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '[]';
    ?>
    <input type="hidden" id="php-page-elements-json" name="elements_json" value="<?= htmlspecialchars($initialPageElsJson, ENT_QUOTES, 'UTF-8') ?>">

    <div style="border:1px solid var(--border-color);border-radius:10px;padding:0.9rem;background:var(--surface-bg);margin:0.85rem 0;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.65rem;">
        <strong style="font-size:0.88rem;">Structured Micro-Page Elements &amp; Options (<span id="php-el-count">0</span>)</strong>
        <small style="color:var(--text-muted);">Add, edit, show/hide, swap (&uarr;/&darr;), or delete cards, notices, KPI metrics, FAQs &amp; Drive/PDF downloads</small>
      </div>
      <div class="grid-3" style="gap:0.5rem;margin-bottom:0.5rem;">
        <select id="php-el-type" style="padding:0.42rem;">
          <option value="highlight_card">Highlight Card / Feature</option>
          <option value="download_link">Downloadable File / Drive Link</option>
          <option value="notice_card">Notice / Announcement Card</option>
          <option value="metric_row">KPI / Statistic Tile</option>
          <option value="faq_item">FAQ / Info Row</option>
        </select>
        <input type="text" id="php-el-title" placeholder="Title or Metric Value (e.g. NAAC A+ · 3.46)" style="padding:0.42rem;">
        <input type="text" id="php-el-badge" placeholder="Tag / Badge (e.g. Intake 180)" style="padding:0.42rem;">
      </div>
      <div class="grid-3" style="gap:0.5rem;margin-bottom:0.5rem;">
        <input type="date" id="php-el-date" style="padding:0.42rem;">
        <input type="text" id="php-el-desc" placeholder="Description, eligibility, or answer..." style="grid-column:span 2;padding:0.42rem;">
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;margin-bottom:0.65rem;">
        <label class="btn-secondary" style="font-size:0.78rem;padding:0.35rem 0.65rem;cursor:pointer;">
          Upload File
          <input type="file" id="php-el-file" accept=".pdf,.docx,.xlsx,.jpg,.png" style="display:none;" onchange="svcoerUploadElementFile(this)">
        </label>
        <input type="text" id="php-el-url" placeholder="Optional https://drive.google.com/... or uploads/file.pdf" style="flex:1;min-width:180px;padding:0.42rem;">
        <input type="text" id="php-el-link-label" placeholder="Button Label" style="width:140px;padding:0.42rem;">
        <button type="button" id="php-el-add-btn" class="btn-primary" style="font-size:0.8rem;padding:0.42rem 0.8rem;" onclick="svcoerSavePhpElement()">+ Add Element</button>
        <button type="button" id="php-el-cancel-btn" class="btn-secondary" style="display:none;font-size:0.78rem;padding:0.4rem 0.7rem;" onclick="svcoerCancelPhpElement()">Cancel</button>
      </div>
      <div id="php-el-list" style="display:grid;gap:0.4rem;"></div>
    </div>

    <script>
      (function () {
        var hiddenInp = document.getElementById('php-page-elements-json');
        var listBox = document.getElementById('php-el-list');
        var countSpan = document.getElementById('php-el-count');
        var editIdx = -1;
        var elements = [];
        try {
          var parsed = JSON.parse(hiddenInp.value || '[]');
          if (Array.isArray(parsed)) elements = parsed;
        } catch (e) { elements = []; }

        function syncHidden() {
          hiddenInp.value = JSON.stringify(elements);
          if (countSpan) countSpan.textContent = String(elements.length);
        }

        function clearDraft() {
          editIdx = -1;
          document.getElementById('php-el-title').value = '';
          document.getElementById('php-el-badge').value = '';
          document.getElementById('php-el-date').value = '';
          document.getElementById('php-el-desc').value = '';
          document.getElementById('php-el-url').value = '';
          document.getElementById('php-el-link-label').value = '';
          document.getElementById('php-el-add-btn').textContent = '+ Add Element';
          document.getElementById('php-el-cancel-btn').style.display = 'none';
        }

        function renderList() {
          syncHidden();
          listBox.innerHTML = '';
          elements.forEach(function (el, idx) {
            var row = document.createElement('div');
            row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;padding:0.45rem 0.65rem;border:1px solid var(--border-color);border-radius:6px;background:#fff;' + (el.isVisible === false ? 'opacity:0.6;' : '');
            var info = document.createElement('div');
            info.style.cssText = 'min-width:0;font-size:0.8rem;';
            var titleStrong = document.createElement('strong');
            titleStrong.textContent = el.title || '';
            info.appendChild(titleStrong);
            var tagSmall = document.createElement('small');
            tagSmall.style.color = 'var(--text-muted)';
            tagSmall.textContent = ' [' + (el.elementType || 'highlight_card') + ']' + (el.badge ? ' · ' + el.badge : '') + (el.isVisible === false ? ' · HIDDEN' : '');
            info.appendChild(tagSmall);
            row.appendChild(info);

            var btns = document.createElement('div');
            btns.style.cssText = 'display:flex;gap:4px;flex-shrink:0;';

            function makeBtn(lbl, disabled, onClick) {
              var b = document.createElement('button');
              b.type = 'button';
              b.className = 'btn-secondary';
              b.style.cssText = 'padding:2px 7px;font-size:0.74rem;';
              b.textContent = lbl;
              b.disabled = !!disabled;
              b.onclick = onClick;
              return b;
            }

            btns.appendChild(makeBtn('\u2191', idx === 0, function () {
              var t = elements[idx - 1]; elements[idx - 1] = elements[idx]; elements[idx] = t; renderList();
            }));
            btns.appendChild(makeBtn('\u2193', idx === elements.length - 1, function () {
              var t = elements[idx + 1]; elements[idx + 1] = elements[idx]; elements[idx] = t; renderList();
            }));
            btns.appendChild(makeBtn(el.isVisible === false ? 'Show' : 'Hide', false, function () {
              elements[idx].isVisible = (elements[idx].isVisible === false); renderList();
            }));
            btns.appendChild(makeBtn('Edit', false, function () {
              editIdx = idx;
              document.getElementById('php-el-type').value = el.elementType || 'highlight_card';
              document.getElementById('php-el-title').value = el.title || '';
              document.getElementById('php-el-badge').value = el.badge || '';
              document.getElementById('php-el-date').value = el.date || '';
              document.getElementById('php-el-desc').value = el.description || '';
              document.getElementById('php-el-url').value = el.url || '';
              document.getElementById('php-el-link-label').value = el.linkLabel || '';
              document.getElementById('php-el-add-btn').textContent = 'Save Element';
              document.getElementById('php-el-cancel-btn').style.display = 'inline-block';
            }));
            btns.appendChild(makeBtn('Delete', false, function () {
              if (editIdx === idx) clearDraft();
              elements.splice(idx, 1);
              renderList();
            }));
            row.appendChild(btns);
            listBox.appendChild(row);
          });
        }

        window.svcoerSavePhpElement = function () {
          var title = document.getElementById('php-el-title').value.trim();
          if (!title) { alert('Enter an element title first.'); return; }
          var url = document.getElementById('php-el-url').value.trim();
          var entry = {
            id: (editIdx >= 0 && elements[editIdx] && elements[editIdx].id) ? elements[editIdx].id : Date.now(),
            elementType: document.getElementById('php-el-type').value || 'highlight_card',
            title: title,
            badge: document.getElementById('php-el-badge').value.trim(),
            date: document.getElementById('php-el-date').value.trim(),
            description: document.getElementById('php-el-desc').value.trim(),
            url: url,
            sourceType: url ? (url.indexOf('uploads/') === 0 || url.indexOf('/uploads/') === 0 ? 'upload' : 'external') : '',
            linkLabel: document.getElementById('php-el-link-label').value.trim(),
            isVisible: (editIdx >= 0 && elements[editIdx]) ? (elements[editIdx].isVisible !== false) : true
          };
          if (editIdx >= 0) {
            elements[editIdx] = entry;
          } else {
            elements.push(entry);
          }
          clearDraft();
          renderList();
        };

        window.svcoerCancelPhpElement = clearDraft;

        window.svcoerUploadElementFile = function (inp) {
          var f = inp.files && inp.files[0];
          inp.value = '';
          if (!f) return;
          var fd = new FormData();
          fd.append('csrf_token', <?= json_encode(csrfToken()) ?>);
          fd.append('file', f);
          fetch(<?= json_encode(baseUrl('admin/upload_handler.php')) ?>, { method: 'POST', body: fd })
            .then(function (r) { return r.json(); })
            .then(function (data) {
              if (!data || !data.ok) { alert((data && data.error) || 'Upload failed.'); return; }
              document.getElementById('php-el-url').value = data.file_url || '';
              if (!document.getElementById('php-el-link-label').value) {
                document.getElementById('php-el-link-label').value = 'Download File';
              }
            })
            .catch(function () { alert('File upload request failed.'); });
        };

        renderList();
      })();
    </script>

    <div style="display:flex;flex-wrap:wrap;gap:1.25rem;margin:0.75rem 0;font-size:0.88rem;font-weight:600;">
      <label><input type="checkbox" name="is_published" <?= (!$editingPage || !empty($editingPage['is_published'])) ? 'checked' : '' ?>> Visible / Published on Website</label>
      <?php $pgShareChecked = !$editingPage || ((int)($editingPage['is_shareable'] ?? $editingPage['show_share_bar'] ?? 1) === 1); ?>
      <label><input type="checkbox" name="is_shareable" value="1" <?= $pgShareChecked ? 'checked' : '' ?>> Enable Social Share Buttons on this Micro-Page</label>
    </div>
    <button type="submit" class="btn-primary"><?= $editingPage ? (cmsIsSuperAdmin($user) ? 'Update Disclosure Page' : 'Submit Page Update for Approval') : (cmsIsSuperAdmin($user) ? 'Save &amp; Publish Page' : 'Submit Page for Super Admin Approval') ?></button>
    <?php if ($editingPage): ?>
      <a href="manage_pages.php" class="btn-secondary" style="margin-left:0.5rem;">Cancel Edit</a>
    <?php endif; ?>
  </form>
  <?php else: ?>
    <div class="card" style="margin-bottom:1.5rem;color:var(--text-muted);font-size:0.9rem;">
      Select <strong>Edit</strong> on one of your assigned pages below to modify its content.
    </div>
  <?php endif; ?>

  <div class="card">
    <table class="data-table">
      <thead><tr><th>Order</th><th>Title</th><th>Category</th><th>Slug</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
      <tbody>
        <?php foreach ($pages as $pg): ?>
          <tr>
            <td style="white-space:nowrap;">
              <form method="post" style="display:inline;">
                <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
                <input type="hidden" name="action" value="move">
                <input type="hidden" name="page_id" value="<?= (int)$pg['id'] ?>">
                <button type="submit" name="dir" value="up" class="btn-secondary" style="padding:0.2rem 0.45rem;" title="Move Up">&uarr;</button>
                <button type="submit" name="dir" value="down" class="btn-secondary" style="padding:0.2rem 0.45rem;" title="Move Down">&darr;</button>
              </form>
              <span style="margin-left:4px;font-size:0.8rem;">#<?= (int)($pg['sort_order'] ?? 1) ?></span>
            </td>
            <td><?= e($pg['title']) ?></td>
            <td><?= e($pg['cat_name']) ?></td>
            <td><code><?= e($pg['slug']) ?></code></td>
            <td>
              <span class="badge <?= !empty($pg['is_published']) ? 'badge-ok' : 'badge-warn' ?>">
                <?= !empty($pg['is_published']) ? 'Visible' : 'Hidden' ?>
              </span>
              <?= cmsModerationStatusBadge((string)($pg['status'] ?? 'published')) ?>
            </td>
            <td><?= e($pg['updated_at']) ?></td>
            <td style="white-space:nowrap;">
              <a href="<?= e(baseUrl('page.php?slug=' . urlencode($pg['slug']))) ?>" target="_blank" class="btn-outline btn-sm" style="padding:0.35rem 0.55rem;font-size:0.78rem;">View</a>
              <a href="?edit=<?= (int)$pg['id'] ?>" class="btn-primary" style="padding:0.35rem 0.65rem;font-size:0.8rem;">Edit</a>
              <form method="post" style="display:inline;">
                <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
                <input type="hidden" name="action" value="toggle_publish">
                <input type="hidden" name="page_id" value="<?= (int)$pg['id'] ?>">
                <button type="submit" class="btn-secondary" style="padding:0.35rem 0.65rem;font-size:0.8rem;"><?= !empty($pg['is_published']) ? 'Hide' : 'Show' ?></button>
              </form>
              <form method="post" style="display:inline;" onsubmit="return confirm('Delete this page?');">
                <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
                <input type="hidden" name="action" value="delete">
                <input type="hidden" name="page_id" value="<?= (int)$pg['id'] ?>">
                <button type="submit" class="btn-secondary" style="padding:0.35rem 0.65rem;font-size:0.8rem;">Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>
