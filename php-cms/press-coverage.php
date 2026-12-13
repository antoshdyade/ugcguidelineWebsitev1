<?php
declare(strict_types=1);
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';

$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$cfg = getPressCoveragePortalConfig($pdo);

$selectedCat  = trim((string)($_GET['cat'] ?? 'All'));
$selectedPub  = trim((string)($_GET['pub'] ?? 'All'));
$sortBy       = trim((string)($_GET['sort'] ?? 'latest'));
$searchQ      = trim((string)($_GET['q'] ?? ''));
$highlightId  = (int)($_GET['id'] ?? 0);

$allItems = [];
try {
    $allItems = $pdo->query(
        "SELECT * FROM press_cutouts WHERE is_published = 1 AND moderation_status = 'published' ORDER BY is_pinned DESC, publication_date DESC, sort_order ASC, id DESC"
    )->fetchAll();
} catch (Throwable $ignored) {
}

$categories = ['All'];
$publications = ['All'];
$featuredCount = 0;
foreach ($allItems as $pc) {
    $c = trim((string)($pc['category'] ?? ''));
    if ($c !== '' && !in_array($c, $categories, true)) {
        $categories[] = $c;
    }
    $p = trim((string)($pc['publication_name'] ?? ''));
    if ($p !== '' && !in_array($p, $publications, true)) {
        $publications[] = $p;
    }
    if (!empty($pc['is_pinned']) || !empty($pc['is_featured'])) {
        $featuredCount++;
    }
}

$visible = array_values(array_filter($allItems, static function (array $pc) use ($selectedCat, $selectedPub, $searchQ): bool {
    if ($selectedCat !== 'All' && strcasecmp((string)($pc['category'] ?? ''), $selectedCat) !== 0) {
        return false;
    }
    if ($selectedPub !== 'All' && strcasecmp((string)($pc['publication_name'] ?? ''), $selectedPub) !== 0) {
        return false;
    }
    if ($searchQ !== '') {
        $hay = strtolower(
            (string)($pc['title'] ?? '') . ' ' .
            (string)($pc['publication_name'] ?? '') . ' ' .
            (string)($pc['edition_or_location'] ?? '') . ' ' .
            (string)($pc['publication_date'] ?? '') . ' ' .
            (string)($pc['category'] ?? '') . ' ' .
            (string)($pc['description'] ?? '') . ' ' .
            (string)($pc['journalist_or_byline'] ?? '') . ' ' .
            (string)($pc['custom_fields_json'] ?? '')
        );
        if (!str_contains($hay, strtolower($searchQ))) {
            return false;
        }
    }
    return true;
}));

usort($visible, static function (array $a, array $b) use ($sortBy): int {
    $pinDiff = (int)(!empty($b['is_pinned'])) - (int)(!empty($a['is_pinned']));
    if ($pinDiff !== 0) {
        return $pinDiff;
    }
    if ($sortBy === 'publication') {
        $cmp = strcasecmp((string)($a['publication_name'] ?? ''), (string)($b['publication_name'] ?? ''));
        if ($cmp !== 0) return $cmp;
    } elseif ($sortBy === 'order') {
        $cmp = (int)($a['sort_order'] ?? 999) - (int)($b['sort_order'] ?? 999);
        if ($cmp !== 0) return $cmp;
    }
    $dateCmp = strcmp((string)($b['publication_date'] ?? ''), (string)($a['publication_date'] ?? ''));
    if ($dateCmp !== 0) return $dateCmp;
    return (int)($a['sort_order'] ?? 999) - (int)($b['sort_order'] ?? 999);
});

$safeHref = static function (?string $raw): ?string {
    $val = trim((string)($raw ?? ''));
    if ($val === '' || preg_match('#^(?:javascript|data|vbscript):#i', $val)) {
        return null;
    }
    if (preg_match('#^https?://#i', $val)) {
        return filter_var($val, FILTER_VALIDATE_URL) !== false ? $val : null;
    }
    return mediaUrl($val);
};

$pageTitle = (string)($cfg['heroTitle'] ?: 'Press Releases & Newspaper Cutouts');
$pageDesc  = (string)($cfg['heroSubtitle'] ?? '');
require_once __DIR__ . '/includes/header.php';
?>

<style>
  .press-hero { background: var(--primary-color); color: #fff; border-color: transparent; margin-bottom: 1.25rem; padding: 1.5rem 1.75rem; }
  .press-stats-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(255,255,255,0.16); }
  .press-layout { display: grid; grid-template-columns: minmax(0, 2.3fr) minmax(260px, 1fr); gap: 1.25rem; align-items: start; }
  .press-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
  .press-thumb-btn { position: relative; display: block; width: 100%; aspect-ratio: 4/3; border: none; border-bottom: 1px solid var(--border-color); padding: 0; background: #F5F5F4; cursor: pointer; overflow: hidden; text-align: left; }
  .press-thumb-btn img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.25s ease; }
  .press-thumb-btn:hover img { transform: scale(1.02); }
  .press-thumb-fallback { display: flex; flex-direction: column; justify-content: space-between; width: 100%; height: 100%; padding: 1rem; box-sizing: border-box; background: #F5F5F4; color: #292524; }
  .press-modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.78); z-index: 9999; display: none; align-items: center; justify-content: center; padding: 1rem; overflow-y: auto; }
  .press-modal-backdrop.is-open { display: flex; }
  .press-modal-box { width: 100%; max-width: 900px; background: #fff; border-radius: 12px; overflow: hidden; border: 1px solid var(--border-color); box-shadow: 0 24px 48px rgba(0,0,0,0.35); margin: auto; }
  @media (max-width: 980px) {
    .press-layout { grid-template-columns: 1fr; }
  }
  @media (max-width: 680px) {
    .press-grid { grid-template-columns: 1fr; }
    .press-stats-row { grid-template-columns: 1fr; }
  }
  @media print {
    .no-print { display: none !important; }
  }
</style>

<section class="card press-hero">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:1rem;">
    <div style="max-width:760px;">
      <p style="margin:0 0 0.35rem;font-size:0.74rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FCD34D;">
        <?= e((string)($cfg['heroBadge'] ?? 'Media & Public Relations Cell')) ?>
      </p>
      <h1 style="margin:0 0 0.45rem;color:#fff;font-size:1.85rem;"><?= e((string)$cfg['heroTitle']) ?></h1>
      <p style="margin:0;color:#E2E8F0;font-size:0.9rem;line-height:1.55;"><?= e((string)$cfg['heroSubtitle']) ?></p>
    </div>
    <div class="no-print" style="display:flex;flex-wrap:wrap;gap:0.5rem;">
      <button type="button" onclick="window.print()" class="btn-outline btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.3);font-weight:700;white-space:nowrap;">
        Print Press Dossier
      </button>
      <a href="<?= e(baseUrl('gallery.php')) ?>" class="btn-outline btn-sm" style="background:#FBBF24;color:#0F172A;border-color:#FBBF24;font-weight:700;text-decoration:none;white-space:nowrap;">
        Picture &amp; Video Gallery
      </a>
    </div>
  </div>

  <div class="press-stats-row">
    <div>
      <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.08em;color:#CBD5E1;">Press Clippings</div>
      <div style="font-size:1.45rem;font-weight:700;font-variant-numeric:tabular-nums;margin-top:2px;"><?= count($allItems) ?></div>
    </div>
    <div>
      <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.08em;color:#CBD5E1;">Newspapers Featured</div>
      <div style="font-size:1.45rem;font-weight:700;font-variant-numeric:tabular-nums;color:#FCD34D;margin-top:2px;"><?= max(0, count($publications) - 1) ?></div>
    </div>
    <div>
      <div style="font-size:0.7rem;text-transform:uppercase;letter-spacing:0.08em;color:#CBD5E1;">Featured Stories</div>
      <div style="font-size:1.45rem;font-weight:700;font-variant-numeric:tabular-nums;color:#6EE7B7;margin-top:2px;"><?= $featuredCount ?></div>
    </div>
  </div>
</section>

<!-- Filter & Search Bar -->
<div class="card no-print" style="margin-bottom:1.25rem;">
  <form method="get" style="display:flex;flex-direction:column;gap:0.75rem;">
    <div style="display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;">
      <?php foreach ($categories as $catOpt): ?>
        <a href="?cat=<?= urlencode($catOpt) ?>&pub=<?= urlencode($selectedPub) ?>&sort=<?= urlencode($sortBy) ?><?= $searchQ !== '' ? '&q=' . urlencode($searchQ) : '' ?>"
           class="<?= $selectedCat === $catOpt ? 'btn-primary' : 'btn-outline' ?> btn-sm" style="text-decoration:none;white-space:nowrap;"><?= e($catOpt) ?></a>
      <?php endforeach; ?>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;border-top:1px solid var(--border-color);padding-top:0.65rem;">
      <input type="hidden" name="cat" value="<?= e($selectedCat) ?>">
      <input type="search" name="q" value="<?= e($searchQ) ?>" placeholder="Search headline, newspaper, edition, journalist..." style="flex:1;min-width:210px;padding:0.45rem 0.7rem;border:1px solid var(--border-color);border-radius:8px;">
      <select name="pub" onchange="this.form.submit()" aria-label="Filter by Newspaper" style="padding:0.45rem 0.65rem;border:1px solid var(--border-color);border-radius:8px;background:#fff;">
        <?php foreach ($publications as $pubOpt): ?>
          <option value="<?= e($pubOpt) ?>" <?= $selectedPub === $pubOpt ? 'selected' : '' ?>><?= $pubOpt === 'All' ? 'All Newspapers / Media' : e($pubOpt) ?></option>
        <?php endforeach; ?>
      </select>
      <select name="sort" onchange="this.form.submit()" aria-label="Sort Cutouts" style="padding:0.45rem 0.65rem;border:1px solid var(--border-color);border-radius:8px;background:#fff;">
        <option value="latest" <?= $sortBy === 'latest' ? 'selected' : '' ?>>Latest Date</option>
        <option value="order" <?= $sortBy === 'order' ? 'selected' : '' ?>>Display Order</option>
        <option value="publication" <?= $sortBy === 'publication' ? 'selected' : '' ?>>Newspaper A–Z</option>
      </select>
      <button type="submit" class="btn-primary btn-sm">Filter</button>
      <?php if ($selectedCat !== 'All' || $selectedPub !== 'All' || $searchQ !== '' || $sortBy !== 'latest'): ?>
        <a href="<?= e(baseUrl('press-coverage.php')) ?>" class="btn-outline btn-sm" style="text-decoration:none;">Reset</a>
      <?php endif; ?>
    </div>
  </form>
</div>

<div class="press-layout">
  <div>
    <?php if (empty($visible)): ?>
      <div class="card" style="text-align:center;padding:2.25rem;">
        <p style="margin:0;color:var(--text-muted);font-weight:600;">No published newspaper cutouts match your current filters.</p>
      </div>
    <?php else: ?>
      <div class="press-grid">
        <?php foreach ($visible as $pc):
          $pcId         = (int)$pc['id'];
          $thumbHref    = $safeHref((string)($pc['thumbnail_url'] ?? ''));
          $cutoutHref   = $safeHref((string)($pc['cutout_url'] ?? ''));
          $articleHref  = $safeHref((string)($pc['external_article_url'] ?? ''));
          $isExternal   = (($pc['cutout_source_type'] ?? 'upload') === 'external') || ($cutoutHref !== null && preg_match('#^https?://#i', (string)($pc['cutout_url'] ?? '')));
          $cfRows       = json_decode((string)($pc['custom_fields_json'] ?? '[]'), true);
          if (!is_array($cfRows)) $cfRows = [];
          $isHighlight  = $highlightId > 0 && $highlightId === $pcId;

          $modalPayload = [
              'id'               => $pcId,
              'title'            => (string)$pc['title'],
              'publicationName'  => (string)$pc['publication_name'],
              'edition'          => (string)($pc['edition_or_location'] ?? ''),
              'date'             => (string)$pc['publication_date'],
              'category'         => (string)$pc['category'],
              'description'      => (string)($pc['description'] ?? ''),
              'pageOrColumn'     => (string)($pc['page_or_column'] ?? ''),
              'byline'           => (string)($pc['journalist_or_byline'] ?? ''),
              'thumbnailUrl'     => $thumbHref ?: '',
              'cutoutUrl'        => $cutoutHref ?: '',
              'cutoutFileName'   => (string)($pc['cutout_file_name'] ?? ''),
              'sourceType'       => $isExternal ? 'external' : 'upload',
              'externalUrl'      => $articleHref ?: '',
              'customFields'     => $cfRows,
          ];
          $modalJson = json_encode($modalPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        ?>
          <article id="cutout-<?= $pcId ?>" class="card" style="padding:0;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;<?= $isHighlight ? 'border-color:var(--primary-color);box-shadow:0 0 0 2px rgba(15,41,74,0.16);' : '' ?>">
            <div>
              <button type="button" class="press-thumb-btn" onclick="window.openPressCutoutModal(this)" data-cutout="<?= e((string)$modalJson) ?>" aria-label="View newspaper cutout: <?= e((string)$pc['title']) ?>">
                <?php if ($thumbHref !== null): ?>
                  <img src="<?= e($thumbHref) ?>"
                       alt="<?= e((string)$pc['publication_name']) ?> clipping: <?= e((string)$pc['title']) ?>"
                       referrerpolicy="no-referrer"
                       onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                  <div class="press-thumb-fallback" style="display:none;">
                    <div style="display:flex;justify-content:space-between;font-size:0.72rem;font-family:monospace;text-transform:uppercase;color:#78716C;border-bottom:1px solid #D6D3D1;padding-bottom:0.35rem;">
                      <span><?= e((string)$pc['publication_name']) ?></span>
                      <span><?= e((string)$pc['publication_date']) ?></span>
                    </div>
                    <strong style="font-size:0.95rem;line-height:1.35;color:#1C1917;"><?= e((string)$pc['title']) ?></strong>
                    <span style="font-size:0.72rem;color:#78716C;">Click to inspect cutout</span>
                  </div>
                <?php else: ?>
                  <div class="press-thumb-fallback">
                    <div style="display:flex;justify-content:space-between;font-size:0.72rem;font-family:monospace;text-transform:uppercase;color:#78716C;border-bottom:1px solid #D6D3D1;padding-bottom:0.35rem;">
                      <span><?= e((string)$pc['publication_name']) ?></span>
                      <span><?= e((string)$pc['publication_date']) ?></span>
                    </div>
                    <strong style="font-size:0.95rem;line-height:1.35;color:#1C1917;"><?= e((string)$pc['title']) ?></strong>
                    <span style="font-size:0.72rem;color:#78716C;">Click to inspect cutout</span>
                  </div>
                <?php endif; ?>
              </button>

              <div style="padding:1rem 1.1rem 0.75rem;">
                <!-- Unboxed Metadata Row -->
                <div style="display:flex;flex-wrap:wrap;gap:0.35rem;font-size:0.74rem;color:var(--text-muted);font-variant-numeric:tabular-nums;margin-bottom:0.35rem;">
                  <strong style="color:var(--secondary-color);text-transform:uppercase;"><?= e((string)$pc['publication_name']) ?></strong>
                  <?php if (!empty($pc['edition_or_location'])): ?>
                    <span>&middot; <?= e((string)$pc['edition_or_location']) ?></span>
                  <?php endif; ?>
                  <span>&middot; <?= e((string)$pc['publication_date']) ?></span>
                  <span>&middot; <?= e((string)$pc['category']) ?></span>
                  <?php if (!empty($pc['is_pinned'])): ?>
                    <span style="font-weight:700;color:var(--primary-color);">&middot; Pinned</span>
                  <?php endif; ?>
                </div>

                <h2 style="margin:0 0 0.4rem;font-size:1.05rem;line-height:1.35;color:#1C1917;">
                  <?= e((string)$pc['title']) ?>
                </h2>

                <?php if (!empty($pc['description'])): ?>
                  <p style="margin:0 0 0.55rem;font-size:0.84rem;color:#44403C;line-height:1.52;"><?= e((string)$pc['description']) ?></p>
                <?php endif; ?>

                <?php if (!empty($pc['page_or_column']) || !empty($pc['journalist_or_byline'])): ?>
                  <p style="margin:0 0 0.5rem;font-size:0.74rem;color:var(--text-muted);">
                    <?= e(implode(' · ', array_filter([(string)($pc['page_or_column'] ?? ''), (string)($pc['journalist_or_byline'] ?? '')]))) ?>
                  </p>
                <?php endif; ?>

                <?php if (!empty($cfRows)): ?>
                  <div style="border-top:1px solid var(--border-color);padding-top:0.45rem;margin-top:0.45rem;font-size:0.76rem;display:flex;flex-direction:column;gap:0.2rem;">
                    <?php foreach (array_slice($cfRows, 0, 3) as $cf): ?>
                      <?php if (trim((string)($cf['label'] ?? '')) !== ''): ?>
                        <div style="display:flex;justify-content:space-between;gap:0.5rem;">
                          <span style="color:var(--text-muted);"><?= e((string)$cf['label']) ?></span>
                          <strong style="color:#1C1917;text-align:right;"><?= e((string)($cf['value'] ?? '')) ?></strong>
                        </div>
                      <?php endif; ?>
                    <?php endforeach; ?>
                  </div>
                <?php endif; ?>
              </div>
            </div>

            <div style="padding:0 1.1rem 1rem;">
              <div style="display:flex;flex-wrap:wrap;gap:0.45rem;padding-top:0.65rem;border-top:1px solid var(--border-color);margin-bottom:0.55rem;">
                <button type="button" class="btn-primary btn-sm" onclick="window.openPressCutoutModal(this)" data-cutout="<?= e((string)$modalJson) ?>" style="white-space:nowrap;">
                  View Cutout
                </button>
                <?php if ($cutoutHref !== null): ?>
                  <a href="<?= e($cutoutHref) ?>" target="_blank" rel="noopener noreferrer" <?= !$isExternal && !empty($pc['cutout_file_name']) ? 'download="' . e((string)$pc['cutout_file_name']) . '"' : '' ?> class="btn-outline btn-sm" style="text-decoration:none;white-space:nowrap;">
                    <?= $isExternal ? 'Open Drive / Link &#8599;' : 'Download Cutout &darr;' ?>
                  </a>
                <?php endif; ?>
                <?php if ($articleHref !== null): ?>
                  <a href="<?= e($articleHref) ?>" target="_blank" rel="noopener noreferrer" style="font-size:0.76rem;font-weight:700;color:var(--secondary-color);align-self:center;margin-left:auto;">
                    E-Paper &rarr;
                  </a>
                <?php endif; ?>
              </div>

              <?php if (!isset($pc['is_shareable']) || !empty($pc['is_shareable'])): ?>
                <?= renderPhpSocialShareBar($pdo, (string)$pc['publication_name'] . ': ' . (string)$pc['title'], (string)($pc['description'] ?? ''), baseUrl('press-coverage.php?id=' . $pcId), 'portal', true, true) ?>
              <?php endif; ?>
            </div>
          </article>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>

  <!-- Media Cell Sidebar -->
  <aside style="display:flex;flex-direction:column;gap:1rem;">
    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Public Relations Cell</small>
      <h3 style="margin:0 0 0.6rem;font-size:1.05rem;">Media &amp; Press Coordinator</h3>
      <div style="font-size:0.84rem;color:#334155;line-height:1.55;">
        <div style="font-weight:700;color:#1C1917;"><?= e((string)$cfg['coordinatorName']) ?></div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.6rem;"><?= e((string)$cfg['coordinatorTitle']) ?></div>
        <?php if (!empty($cfg['coordinatorEmail'])): ?>
          <div><strong>Email:</strong> <a href="mailto:<?= e((string)$cfg['coordinatorEmail']) ?>"><?= e((string)$cfg['coordinatorEmail']) ?></a></div>
        <?php endif; ?>
        <?php if (!empty($cfg['coordinatorPhone'])): ?>
          <div><strong>Phone:</strong> <?= e((string)$cfg['coordinatorPhone']) ?></div>
        <?php endif; ?>
        <?php if (!empty($cfg['officeAddress'])): ?>
          <div style="margin-top:0.45rem;color:var(--text-muted);font-size:0.8rem;"><?= e((string)$cfg['officeAddress']) ?></div>
        <?php endif; ?>
      </div>
    </section>

    <?php if (!empty($cfg['submissionGuidelines'])): ?>
      <section class="card">
        <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Editorial Archive Policy</small>
        <h3 style="margin:0 0 0.55rem;font-size:1.05rem;">Press Cutout Standards</h3>
        <p style="margin:0;font-size:0.82rem;color:#334155;line-height:1.55;"><?= e((string)$cfg['submissionGuidelines']) ?></p>
      </section>
    <?php endif; ?>
  </aside>
</div>

<div style="margin-top:1.25rem;">
  <?= renderPhpSocialShareBar($pdo, $pageTitle, (string)($cfg['heroSubtitle'] ?? ''), baseUrl('press-coverage.php'), 'portal', true) ?>
</div>

<!-- Cutout Preview Modal -->
<div id="press-cutout-modal" class="press-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pcm-title" onclick="if(event.target===this) window.closePressCutoutModal();">
  <div class="press-modal-box">
    <div style="background:var(--primary-color);color:#fff;padding:0.9rem 1.25rem;display:flex;align-items:center;justify-content:space-between;gap:1rem;">
      <div style="min-width:0;">
        <div id="pcm-meta" style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#FCD34D;"></div>
        <h3 id="pcm-title" style="margin:0.15rem 0 0;color:#fff;font-size:1.08rem;"></h3>
      </div>
      <button type="button" onclick="window.closePressCutoutModal()" class="btn-outline btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.3);">&times; Close</button>
    </div>
    <div id="pcm-body" style="padding:1.25rem;max-height:80vh;overflow-y:auto;display:flex;flex-direction:column;gap:0.9rem;"></div>
  </div>
</div>

<script>
(function () {
  function escHtml(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function drivePreview(url) {
    var m = String(url || '').match(/^https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    return m && m[1] ? ('https://drive.google.com/file/d/' + m[1] + '/preview') : '';
  }
  window.openPressCutoutModal = function (btn) {
    try {
      var raw = btn.getAttribute('data-cutout') || '{}';
      var item = JSON.parse(raw);
      document.getElementById('pcm-meta').textContent =
        [item.publicationName, item.edition, item.date].filter(Boolean).join(' · ');
      document.getElementById('pcm-title').textContent = item.title || 'Newspaper Cutout';

      var html = '';
      var url = String(item.cutoutUrl || '');
      var thumb = String(item.thumbnailUrl || '');
      var gDrive = drivePreview(url);
      var isPdf = /\.pdf(\?.*)?$/i.test(url);
      var isImg = /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(url);
      var displayImg = isImg ? url : thumb;

      if (isPdf && url) {
        html += '<iframe src="' + escHtml(url) + '" title="' + escHtml(item.title) + '" style="width:100%;height:440px;border:1px solid #E7E5E4;border-radius:8px;"></iframe>';
      } else if (gDrive) {
        if (displayImg) {
          html += '<div style="text-align:center;background:#F5F5F4;border:1px solid #E7E5E4;border-radius:8px;padding:0.5rem;"><img src="' + escHtml(displayImg) + '" alt="' + escHtml(item.title) + '" referrerpolicy="no-referrer" style="max-height:320px;max-width:100%;object-fit:contain;"></div>';
        }
        html += '<iframe src="' + escHtml(gDrive) + '" title="Google Drive Preview" style="width:100%;height:360px;border:1px solid #E7E5E4;border-radius:8px;"></iframe>';
      } else if (displayImg) {
        html += '<div style="text-align:center;background:#F5F5F4;border:1px solid #E7E5E4;border-radius:8px;padding:0.5rem;"><img src="' + escHtml(displayImg) + '" alt="' + escHtml(item.title) + '" referrerpolicy="no-referrer" style="max-height:480px;max-width:100%;object-fit:contain;"></div>';
      }

      var subLine = [item.category, item.pageOrColumn, item.byline].filter(Boolean).join(' · ');
      if (subLine) {
        html += '<div style="font-size:0.78rem;color:#78716C;font-weight:600;">' + escHtml(subLine) + '</div>';
      }
      if (item.description) {
        html += '<p style="margin:0;font-size:0.9rem;color:#292524;line-height:1.58;">' + escHtml(item.description) + '</p>';
      }
      if (Array.isArray(item.customFields) && item.customFields.length > 0) {
        html += '<table class="data-table" style="font-size:0.8rem;"><tbody>';
        item.customFields.forEach(function (cf) {
          if (cf && cf.label) {
            html += '<tr><th style="width:36%;text-align:left;background:#FAFAF9;">' + escHtml(cf.label) + '</th><td>' + escHtml(cf.value || '') + '</td></tr>';
          }
        });
        html += '</tbody></table>';
      }
      html += '<div style="display:flex;flex-wrap:wrap;gap:0.5rem;padding-top:0.65rem;border-top:1px solid #E7E5E4;">';
      if (url) {
        var dlAttr = item.sourceType === 'upload' && item.cutoutFileName ? (' download="' + escHtml(item.cutoutFileName) + '"') : '';
        html += '<a href="' + escHtml(url) + '" target="_blank" rel="noopener noreferrer"' + dlAttr + ' class="btn-primary btn-sm" style="text-decoration:none;">' +
          (item.sourceType === 'external' ? 'Open External / Google Drive Link &#8599;' : 'Download Full Cutout File &darr;') + '</a>';
      }
      if (item.externalUrl) {
        html += '<a href="' + escHtml(item.externalUrl) + '" target="_blank" rel="noopener noreferrer" class="btn-outline btn-sm" style="text-decoration:none;">Read E-Paper Article &#8599;</a>';
      }
      html += '</div>';

      document.getElementById('pcm-body').innerHTML = html;
      document.getElementById('press-cutout-modal').classList.add('is-open');
    } catch (e) {}
  };
  window.closePressCutoutModal = function () {
    document.getElementById('press-cutout-modal').classList.remove('is-open');
    document.getElementById('pcm-body').innerHTML = '';
  };
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') window.closePressCutoutModal();
  });
})();
</script>

<?php if ($highlightId > 0): ?>
<script>
  window.addEventListener('DOMContentLoaded', function () {
    var card = document.getElementById('cutout-<?= (int)$highlightId ?>');
    if (card) {
      var btn = card.querySelector('.press-thumb-btn');
      if (btn && typeof window.openPressCutoutModal === 'function') {
        window.openPressCutoutModal(btn);
      }
    }
  });
</script>
<?php endif; ?>

<?php require_once __DIR__ . '/includes/footer.php'; ?>
