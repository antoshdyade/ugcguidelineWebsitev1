<?php
declare(strict_types=1);
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$cat = trim((string)($_GET['cat'] ?? 'All'));
$q   = trim((string)($_GET['q'] ?? ''));

$allDocCats = getDocumentCategoryConfigs($pdo, null, false);
$activeQuickCats = getDocumentCategoryConfigs($pdo, 'quick_links', true);
$inactiveQuickNames = [];
foreach ($allDocCats as $dc) {
    if (($dc['section'] ?? '') === 'quick_links' && empty($dc['isActive'])) {
        $inactiveQuickNames[strtolower(trim((string)$dc['name']))] = true;
    }
}

$rawDocs = $pdo->query("SELECT * FROM documents WHERE status = 'published' ORDER BY sort_order ASC, uploaded_at DESC, id DESC")->fetchAll();
$sectionDocs = [];
$categoryButtons = [];
$seenCatLower = [];
foreach ($activeQuickCats as $aqc) {
    $cname = trim((string)$aqc['name']);
    $clow = strtolower($cname);
    if ($cname !== '' && !isset($seenCatLower[$clow])) {
        $seenCatLower[$clow] = true;
        $categoryButtons[] = $cname;
    }
}
foreach ($rawDocs as $row) {
    $rowCat = trim((string)($row['category'] ?? ''));
    if (resolveDocumentSectionByCategory($rowCat, $allDocCats) !== 'quick_links') {
        continue;
    }
    $low = strtolower($rowCat);
    if (isset($inactiveQuickNames[$low])) {
        continue;
    }
    if ($rowCat !== '' && !isset($seenCatLower[$low])) {
        $seenCatLower[$low] = true;
        $categoryButtons[] = $rowCat;
    }
    $sectionDocs[] = $row;
}

if ($cat !== 'All' && !in_array($cat, $categoryButtons, true)) {
    $cat = 'All';
}

$docs = array_values(array_filter($sectionDocs, static function (array $d) use ($cat, $q): bool {
    if ($cat !== 'All' && (string)$d['category'] !== $cat) {
        return false;
    }
    if ($q !== '') {
        $needle = strtolower($q);
        $hay = strtolower((string)$d['title'] . ' ' . (string)$d['category'] . ' ' . (string)$d['file_name']);
        if (strpos($hay, $needle) === false) {
            return false;
        }
    }
    return true;
}));

$pageTitle = 'Quick Links & Document Repository';
require_once __DIR__ . '/includes/header.php';
?>
<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap;margin-bottom:1rem;padding-bottom:0.85rem;border-bottom:1px solid var(--border-color);">
  <div>
    <small style="text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);font-weight:700;">UGC Self-Disclosure · Unrestricted Public Access</small>
    <h1 style="margin:0.2rem 0 0;font-family:var(--font-display);">Quick Links &amp; Downloadable Repository</h1>
  </div>
  <form method="get" style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">
    <input type="hidden" name="cat" value="<?= e($cat) ?>">
    <input type="search" name="q" value="<?= e($q) ?>" placeholder="Filter documents by title or filename..." aria-label="Filter downloadable documents" style="padding:0.5rem 0.75rem;border-radius:8px;border:1px solid var(--border-color);min-width:250px;">
    <button type="submit" class="btn-primary">Search</button>
    <?php if ($q !== '' || $cat !== 'All'): ?>
      <a href="<?= e(baseUrl('quick-links.php')) ?>" class="btn-secondary">Reset</a>
    <?php endif; ?>
  </form>
</div>

<div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:1.15rem;" role="group" aria-label="Document category filters">
  <?php $filterTabs = array_merge(['All'], $categoryButtons); ?>
  <?php foreach ($filterTabs as $c):
    $isAct = ($cat === $c);
    $tabHref = baseUrl('quick-links.php?cat=' . urlencode($c) . ($q !== '' ? '&q=' . urlencode($q) : ''));
  ?>
    <a href="<?= e($tabHref) ?>"
       class="<?= $isAct ? 'btn-primary' : 'btn-secondary' ?>"
       style="padding:0.42rem 0.78rem;font-size:0.8rem;text-decoration:none;border-radius:8px;">
      <?= e($c) ?>
    </a>
  <?php endforeach; ?>
</div>

<div class="card">
  <?php if (empty($docs)): ?>
    <p style="text-align:center;color:var(--text-muted);padding:1.5rem 0;">No documents match your current filter. Try clearing your search or selecting &ldquo;All&rdquo;.</p>
  <?php else: ?>
  <table class="data-table">
    <thead><tr><th>Document Title</th><th>Category</th><th>Source / Size</th><th>Published</th><th>Actions</th></tr></thead>
    <tbody>
      <?php foreach ($docs as $d):
        $isExt = (($d['source_type'] ?? '') === 'external') || preg_match('#^https?://#i', (string)$d['file_url']) === 1;
        $resolvedHref = $isExt ? (string)$d['file_url'] : baseUrl((string)$d['file_url']);
      ?>
        <tr>
          <td><strong><?= e((string)$d['title']) ?></strong><br><small style="color:var(--text-muted);"><?= $isExt ? 'Google Drive / External Link · ' . e((string)$d['file_name']) : e((string)$d['file_name']) ?></small></td>
          <td><?= e((string)$d['category']) ?></td>
          <td><?= $isExt ? 'External URL / Drive' : e(formatBytes((int)$d['file_size_bytes'])) ?></td>
          <td><?= e((string)$d['uploaded_at']) ?></td>
          <td style="white-space:nowrap;">
            <?php if ($isExt): ?>
              <a href="<?= e($resolvedHref) ?>" target="_blank" rel="noopener noreferrer" class="btn-primary" style="font-size:0.78rem;padding:0.35rem 0.7rem;">Open Link &nearr;</a>
            <?php else: ?>
              <button type="button" class="btn-secondary" style="font-size:0.78rem;padding:0.35rem 0.65rem;" onclick="svcoerPreviewDoc(<?= htmlspecialchars(json_encode(['title' => (string)$d['title'], 'cat' => (string)$d['category'], 'url' => $resolvedHref], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8') ?>)">Preview</button>
              <a href="<?= e($resolvedHref) ?>" download="<?= e((string)$d['file_name']) ?>" class="btn-primary" style="font-size:0.78rem;padding:0.35rem 0.7rem;">Download</a>
            <?php endif; ?>
          </td>
        </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
  <?php endif; ?>
</div>

<div id="svcoer-doc-preview-modal" role="dialog" aria-modal="true" style="display:none;position:fixed;inset:0;z-index:900;background:rgba(2,6,23,0.75);align-items:center;justify-content:center;padding:1rem;">
  <div style="background:#fff;border-radius:12px;width:100%;max-width:900px;height:82vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.35);">
    <div style="padding:0.8rem 1rem;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:0.75rem;">
      <div>
        <strong id="svcoer-preview-title" style="display:block;font-size:0.95rem;color:#0f172a;"></strong>
        <small id="svcoer-preview-cat" style="color:#64748b;"></small>
      </div>
      <div style="display:flex;gap:0.5rem;align-items:center;">
        <a id="svcoer-preview-dl" href="#" target="_blank" rel="noopener noreferrer" class="btn-primary" style="font-size:0.78rem;padding:0.35rem 0.75rem;">Open / Download</a>
        <button type="button" class="btn-secondary" style="padding:0.35rem 0.7rem;" onclick="document.getElementById('svcoer-doc-preview-modal').style.display='none';document.getElementById('svcoer-preview-frame').src='about:blank';">Close</button>
      </div>
    </div>
    <iframe id="svcoer-preview-frame" src="about:blank" title="Document Preview" style="width:100%;flex:1;border:0;background:#f8fafc;"></iframe>
  </div>
</div>
<script>
function svcoerPreviewDoc(info) {
  var modal = document.getElementById('svcoer-doc-preview-modal');
  if (!modal || !info) return;
  document.getElementById('svcoer-preview-title').textContent = info.title || 'Document';
  document.getElementById('svcoer-preview-cat').textContent = info.cat || '';
  document.getElementById('svcoer-preview-dl').href = info.url || '#';
  document.getElementById('svcoer-preview-frame').src = info.url || 'about:blank';
  modal.style.display = 'flex';
}
</script>
<?php require_once __DIR__ . '/includes/footer.php'; ?>

