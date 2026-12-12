<?php
declare(strict_types=1);
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';

$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$cfg = getNewsArticlesPortalConfig($pdo);

$selectedCat  = trim((string)($_GET['cat'] ?? 'All'));
$selectedDept = trim((string)($_GET['dept'] ?? 'All'));
$sortBy       = trim((string)($_GET['sort'] ?? 'latest'));
$searchQ      = trim((string)($_GET['q'] ?? ''));
$reqSlug      = trim((string)($_GET['slug'] ?? ''));
$reqId        = (int)($_GET['id'] ?? 0);

$departments = [];
$deptMap = [];
try {
    foreach ($pdo->query('SELECT id, name, short_name, code, slug FROM departments ORDER BY sort_order ASC, id ASC')->fetchAll() as $d) {
        $departments[] = $d;
        $deptMap[(int)$d['id']] = $d;
    }
} catch (Throwable $ignored) {
}

$allArticles = [];
try {
    $allArticles = $pdo->query(
        "SELECT * FROM news_articles WHERE is_published = 1 AND moderation_status = 'published' ORDER BY is_pinned DESC, published_date DESC, sort_order ASC, id DESC"
    )->fetchAll();
} catch (Throwable $ignored) {
}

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

$sanitizeSafeHtml = static function (string $html): string {
    $clean = preg_replace('#<(script|iframe|object|embed|style|form)\b[^>]*>.*?</\1>#is', '', $html) ?? '';
    $clean = preg_replace('/\son[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $clean) ?? '';
    $clean = preg_replace('/\s(href|src)\s*=\s*(["\'])\s*(?:javascript|data|vbscript):.*?\2/i', ' $1="#"', $clean) ?? '';
    return $clean;
};

$decodeJsonArray = static function (?string $raw): array {
    $dec = json_decode((string)($raw ?? '[]'), true);
    return is_array($dec) ? $dec : [];
};

$activeArticle = null;
if ($reqSlug !== '' || $reqId > 0) {
    foreach ($allArticles as $art) {
        if (($reqSlug !== '' && strcasecmp((string)($art['slug'] ?? ''), $reqSlug) === 0) || ($reqId > 0 && (int)$art['id'] === $reqId)) {
            $activeArticle = $art;
            break;
        }
    }
    if ($activeArticle) {
        try {
            $pdo->prepare('UPDATE news_articles SET view_count = COALESCE(view_count, 0) + 1 WHERE id = ?')->execute([(int)$activeArticle['id']]);
            $activeArticle['view_count'] = ((int)($activeArticle['view_count'] ?? 0)) + 1;
        } catch (Throwable $ignored) {
        }
    }
}

$categories = ['All'];
$breakingList = [];
foreach ($allArticles as $art) {
    $c = trim((string)($art['category'] ?? ''));
    if ($c !== '' && !in_array($c, $categories, true)) {
        $categories[] = $c;
    }
    if (!empty($art['is_breaking'])) {
        $breakingList[] = $art;
    }
}

$filtered = array_values(array_filter($allArticles, static function (array $art) use ($selectedCat, $selectedDept, $searchQ): bool {
    if ($selectedCat !== 'All' && strcasecmp((string)($art['category'] ?? ''), $selectedCat) !== 0) {
        return false;
    }
    if ($selectedDept !== 'All' && (string)((int)($art['department_id'] ?? 0)) !== $selectedDept) {
        return false;
    }
    if ($searchQ !== '') {
        $hay = strtolower(
            (string)($art['title'] ?? '') . ' ' .
            (string)($art['subtitle'] ?? '') . ' ' .
            (string)($art['summary'] ?? '') . ' ' .
            strip_tags((string)($art['content_html'] ?? '')) . ' ' .
            (string)($art['category'] ?? '') . ' ' .
            (string)($art['author_name'] ?? '') . ' ' .
            (string)($art['tags_json'] ?? '')
        );
        if (!str_contains($hay, strtolower($searchQ))) {
            return false;
        }
    }
    return true;
}));

usort($filtered, static function (array $a, array $b) use ($sortBy): int {
    $pinDiff = (int)(!empty($b['is_pinned'])) - (int)(!empty($a['is_pinned']));
    if ($pinDiff !== 0) {
        return $pinDiff;
    }
    if ($sortBy === 'popular') {
        $vc = (int)($b['view_count'] ?? 0) - (int)($a['view_count'] ?? 0);
        if ($vc !== 0) return $vc;
    } elseif ($sortBy === 'order') {
        $so = (int)($a['sort_order'] ?? 999) - (int)($b['sort_order'] ?? 999);
        if ($so !== 0) return $so;
    }
    $dc = strcmp((string)($b['published_date'] ?? ''), (string)($a['published_date'] ?? ''));
    if ($dc !== 0) return $dc;
    return (int)($b['id'] ?? 0) - (int)($a['id'] ?? 0);
});

$pageTitle = $activeArticle
    ? (string)$activeArticle['title'] . ' — ' . (string)($cfg['heroTitle'] ?: 'Campus News Articles')
    : (string)($cfg['heroTitle'] ?: 'Campus News Articles & Dispatches');
$pageDesc = $activeArticle
    ? (string)($activeArticle['summary'] ?? '')
    : (string)($cfg['heroSubtitle'] ?? '');
require_once __DIR__ . '/includes/header.php';
?>

<style>
  .news-hero { background: var(--primary-color); color: #fff; border-color: transparent; margin-bottom: 1.25rem; padding: 1.5rem 1.75rem; }
  .news-breaking { background: #FFFBEB; border: 1px solid #FCD34D; border-radius: 10px; padding: 0.7rem 1rem; margin-bottom: 1.15rem; display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap; }
  .news-layout { display: grid; grid-template-columns: minmax(0, 2.35fr) minmax(260px, 1fr); gap: 1.25rem; align-items: start; }
  .news-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
  .news-cover { width: 100%; aspect-ratio: 16/9; background: #F5F5F4; border-bottom: 1px solid var(--border-color); overflow: hidden; }
  .news-cover img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.25s ease; }
  .news-card:hover .news-cover img { transform: scale(1.02); }
  .news-prose { font-size: 0.96rem; line-height: 1.78; color: #292524; }
  .news-prose h2, .news-prose h3 { color: #0F294A; margin: 1.35rem 0 0.55rem; }
  .news-prose p { margin: 0 0 0.95rem; }
  .news-prose ul, .news-prose ol { margin: 0 0 1rem 1.35rem; }
  @media (max-width: 980px) { .news-layout { grid-template-columns: 1fr; } }
  @media (max-width: 680px) { .news-grid { grid-template-columns: 1fr; } }
  @media print { .no-print { display: none !important; } }
</style>

<?php if ($activeArticle):
    $artId = (int)$activeArticle['id'];
    $deptObj = !empty($activeArticle['department_id']) ? ($deptMap[(int)$activeArticle['department_id']] ?? null) : null;
    $deptDisplay = $deptObj ? (string)($deptObj['short_name'] ?: $deptObj['name']) : (string)($activeArticle['department_name'] ?? '');
    $coverHref = $safeHref((string)($activeArticle['cover_image_url'] ?? ''));
    $attHref = $safeHref((string)($activeArticle['attachment_url'] ?? ''));
    $tags = $decodeJsonArray((string)($activeArticle['tags_json'] ?? '[]'));
    $customFields = $decodeJsonArray((string)($activeArticle['custom_fields_json'] ?? '[]'));
    $shareUrl = baseUrl('news-articles.php?slug=' . rawurlencode((string)($activeArticle['slug'] ?: (string)$artId)));
    $related = array_slice(array_values(array_filter($allArticles, static fn(array $r): bool => (int)$r['id'] !== $artId)), 0, 4);
?>

<div class="no-print" style="margin-bottom:0.9rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.65rem;">
  <a href="<?= e(baseUrl('news-articles.php')) ?>" class="btn-outline btn-sm" style="text-decoration:none;white-space:nowrap;">&larr; Back to Newsroom</a>
  <button type="button" onclick="window.print()" class="btn-outline btn-sm" style="white-space:nowrap;">Print Dispatch</button>
</div>

<div class="news-layout">
  <article class="card" style="padding:0;overflow:hidden;">
    <?php if ($coverHref !== null): ?>
      <figure style="margin:0;border-bottom:1px solid var(--border-color);background:#F5F5F4;">
        <img src="<?= e($coverHref) ?>" alt="<?= e((string)$activeArticle['title']) ?>" referrerpolicy="no-referrer" style="width:100%;max-height:420px;object-fit:cover;display:block;">
        <?php if (!empty($activeArticle['cover_caption'])): ?>
          <figcaption style="padding:0.55rem 1.25rem;font-size:0.78rem;color:#57534E;background:#FAFAF9;">
            <?= e((string)$activeArticle['cover_caption']) ?>
          </figcaption>
        <?php endif; ?>
      </figure>
    <?php endif; ?>

    <div style="padding:1.5rem 1.6rem;">
      <div style="display:flex;flex-wrap:wrap;gap:0.4rem;font-size:0.76rem;color:var(--text-muted);margin-bottom:0.55rem;font-variant-numeric:tabular-nums;">
        <strong style="color:var(--secondary-color);text-transform:uppercase;"><?= e((string)$activeArticle['category']) ?></strong>
        <?php if ($deptDisplay !== ''): ?>
          <span>&middot; <?= e($deptDisplay) ?></span>
        <?php endif; ?>
        <span>&middot; <?= e((string)$activeArticle['published_date']) ?></span>
        <span>&middot; <?= (int)($activeArticle['read_time_minutes'] ?: 4) ?> min read</span>
        <span>&middot; <?= (int)($activeArticle['view_count'] ?? 0) ?> views</span>
        <?php if (!empty($activeArticle['is_breaking'])): ?>
          <span style="font-weight:700;color:#B45309;">&middot; Breaking Dispatch</span>
        <?php endif; ?>
      </div>

      <h1 style="margin:0 0 0.45rem;font-size:1.75rem;line-height:1.25;color:#1C1917;"><?= e((string)$activeArticle['title']) ?></h1>
      <?php if (!empty($activeArticle['subtitle'])): ?>
        <p style="margin:0 0 0.9rem;font-size:1.05rem;color:#57534E;line-height:1.5;"><?= e((string)$activeArticle['subtitle']) ?></p>
      <?php endif; ?>

      <div style="padding:0.7rem 0;border-top:1px solid var(--border-color);border-bottom:1px solid var(--border-color);margin-bottom:1.1rem;font-size:0.84rem;color:#44403C;">
        By <strong><?= e((string)($activeArticle['author_name'] ?: 'Institutional Newsroom')) ?></strong>
        <?php if (!empty($activeArticle['author_role'])): ?>
          <span style="color:#78716C;"> &mdash; <?= e((string)$activeArticle['author_role']) ?></span>
        <?php endif; ?>
      </div>

      <?php if (!empty($activeArticle['summary'])): ?>
        <div style="padding:0.9rem 1.05rem;background:#FAFAF9;border:1px solid #E7E5E4;border-radius:8px;margin-bottom:1.2rem;font-size:0.95rem;color:#292524;line-height:1.6;">
          <?= e((string)$activeArticle['summary']) ?>
        </div>
      <?php endif; ?>

      <div class="news-prose">
        <?= $sanitizeSafeHtml((string)$activeArticle['content_html']) ?>
      </div>

      <?php if (!empty($customFields)): ?>
        <div style="margin-top:1.25rem;padding:0.9rem 1rem;background:#FAFAF9;border:1px solid var(--border-color);border-radius:8px;">
          <strong style="display:block;font-size:0.78rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--secondary-color);margin-bottom:0.45rem;">Dispatch Metadata</strong>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.5rem;font-size:0.84rem;">
            <?php foreach ($customFields as $cf): ?>
              <?php if (is_array($cf) && trim((string)($cf['label'] ?? '')) !== ''): ?>
                <div>
                  <span style="color:#78716C;"><?= e((string)$cf['label']) ?>:</span>
                  <strong style="color:#1C1917;"> <?= e((string)($cf['value'] ?? '')) ?></strong>
                </div>
              <?php endif; ?>
            <?php endforeach; ?>
          </div>
        </div>
      <?php endif; ?>

      <?php if ($attHref !== null): ?>
        <div style="margin-top:1.1rem;padding:0.85rem 1rem;border:1px solid #E7E5E4;border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
          <div>
            <strong style="display:block;font-size:0.86rem;color:#1C1917;"><?= e((string)($activeArticle['attachment_label'] ?: 'Official Press Release / Attachment')) ?></strong>
            <span style="font-size:0.76rem;color:#78716C;">Verified institutional document</span>
          </div>
          <a href="<?= e($attHref) ?>" target="_blank" rel="noopener noreferrer" class="btn-primary btn-sm" style="text-decoration:none;white-space:nowrap;">Open Document &#8599;</a>
        </div>
      <?php endif; ?>

      <?php if (!empty($tags)): ?>
        <div style="margin-top:1rem;font-size:0.78rem;color:#78716C;">
          <strong>Topics:</strong>
          <?= e(implode(' · ', array_map('strval', $tags))) ?>
        </div>
      <?php endif; ?>

      <?php if (!isset($activeArticle['is_shareable']) || !empty($activeArticle['is_shareable'])): ?>
        <div style="margin-top:1.25rem;padding-top:1rem;border-top:1px solid var(--border-color);">
          <?= renderPhpSocialShareBar($pdo, (string)$activeArticle['title'], (string)($activeArticle['summary'] ?? ''), $shareUrl, 'portal', true) ?>
        </div>
      <?php endif; ?>
    </div>
  </article>

  <aside style="display:flex;flex-direction:column;gap:1rem;">
    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Editorial Desk</small>
      <h3 style="margin:0 0 0.5rem;font-size:1.05rem;">Publications &amp; Newsroom</h3>
      <div style="font-size:0.84rem;color:#334155;line-height:1.55;">
        <div style="font-weight:700;color:#1C1917;"><?= e((string)$cfg['editorName']) ?></div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.5rem;"><?= e((string)$cfg['editorTitle']) ?></div>
        <?php if (!empty($cfg['editorEmail'])): ?>
          <div><strong>Email:</strong> <a href="mailto:<?= e((string)$cfg['editorEmail']) ?>"><?= e((string)$cfg['editorEmail']) ?></a></div>
        <?php endif; ?>
      </div>
    </section>

    <?php if (!empty($related)): ?>
      <section class="card">
        <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">More Chronicles</small>
        <h3 style="margin:0 0 0.65rem;font-size:1.05rem;">Recent Dispatches</h3>
        <div style="display:flex;flex-direction:column;gap:0.7rem;">
          <?php foreach ($related as $rel): ?>
            <a href="<?= e(baseUrl('news-articles.php?slug=' . rawurlencode((string)($rel['slug'] ?: (string)$rel['id'])))) ?>" style="text-decoration:none;color:inherit;border-bottom:1px solid var(--border-color);padding-bottom:0.55rem;">
              <div style="font-size:0.72rem;color:#78716C;font-weight:600;"><?= e((string)$rel['category']) ?> &middot; <?= e((string)$rel['published_date']) ?></div>
              <div style="font-size:0.86rem;font-weight:700;color:#1C1917;line-height:1.35;margin-top:2px;"><?= e((string)$rel['title']) ?></div>
            </a>
          <?php endforeach; ?>
        </div>
      </section>
    <?php endif; ?>
  </aside>
</div>

<?php else: ?>

<section class="card news-hero">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:1rem;">
    <div style="max-width:760px;">
      <p style="margin:0 0 0.35rem;font-size:0.74rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FCD34D;">
        <?= e((string)($cfg['heroBadge'] ?? 'Official Institutional Newsroom & Chronicles')) ?>
      </p>
      <h1 style="margin:0 0 0.45rem;color:#fff;font-size:1.85rem;"><?= e((string)$cfg['heroTitle']) ?></h1>
      <p style="margin:0;color:#E2E8F0;font-size:0.9rem;line-height:1.55;"><?= e((string)$cfg['heroSubtitle']) ?></p>
    </div>
    <div class="no-print" style="display:flex;flex-wrap:wrap;gap:0.5rem;">
      <button type="button" onclick="window.print()" class="btn-outline btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.3);font-weight:700;white-space:nowrap;">Print Chronicle</button>
      <a href="<?= e(baseUrl('press-coverage.php')) ?>" class="btn-outline btn-sm" style="background:#FBBF24;color:#0F172A;border-color:#FBBF24;font-weight:700;text-decoration:none;white-space:nowrap;">Newspaper Cutouts</a>
    </div>
  </div>
</section>

<?php if (!empty($breakingList)): ?>
  <div class="news-breaking">
    <strong style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.07em;color:#B45309;white-space:nowrap;">Breaking Bulletin:</strong>
    <div style="display:flex;flex-wrap:wrap;gap:0.85rem;font-size:0.84rem;font-weight:600;">
      <?php foreach ($breakingList as $br): ?>
        <a href="<?= e(baseUrl('news-articles.php?slug=' . rawurlencode((string)($br['slug'] ?: (string)$br['id'])))) ?>" style="color:#1C1917;text-decoration:underline;">
          <?= e((string)$br['title']) ?>
        </a>
      <?php endforeach; ?>
    </div>
  </div>
<?php endif; ?>

<form method="get" class="card no-print" style="margin-bottom:1.15rem;display:grid;grid-template-columns:minmax(180px,1.5fr) repeat(3,minmax(130px,1fr)) auto;gap:0.6rem;align-items:end;">
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Search Newsroom
    <input type="text" name="q" value="<?= e($searchQ) ?>" placeholder="Headline, author, keyword..." style="width:100%;padding:0.48rem 0.65rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
  </label>
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Category
    <select name="cat" style="width:100%;padding:0.48rem 0.6rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
      <?php foreach ($categories as $cat): ?>
        <option value="<?= e($cat) ?>" <?= $selectedCat === $cat ? 'selected' : '' ?>><?= e($cat) ?></option>
      <?php endforeach; ?>
    </select>
  </label>
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Department
    <select name="dept" style="width:100%;padding:0.48rem 0.6rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
      <option value="All" <?= $selectedDept === 'All' ? 'selected' : '' ?>>All Departments</option>
      <?php foreach ($departments as $d): ?>
        <option value="<?= (int)$d['id'] ?>" <?= $selectedDept === (string)((int)$d['id']) ? 'selected' : '' ?>><?= e((string)($d['short_name'] ?: $d['name'])) ?></option>
      <?php endforeach; ?>
    </select>
  </label>
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Sort Order
    <select name="sort" style="width:100%;padding:0.48rem 0.6rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
      <option value="latest" <?= $sortBy === 'latest' ? 'selected' : '' ?>>Latest First</option>
      <option value="popular" <?= $sortBy === 'popular' ? 'selected' : '' ?>>Most Read</option>
      <option value="order" <?= $sortBy === 'order' ? 'selected' : '' ?>>Editorial Order</option>
    </select>
  </label>
  <div style="display:flex;gap:0.4rem;">
    <button type="submit" class="btn-primary btn-sm" style="white-space:nowrap;">Apply</button>
    <?php if ($searchQ !== '' || $selectedCat !== 'All' || $selectedDept !== 'All'): ?>
      <a href="<?= e(baseUrl('news-articles.php')) ?>" class="btn-outline btn-sm" style="text-decoration:none;white-space:nowrap;">Reset</a>
    <?php endif; ?>
  </div>
</form>

<div class="news-layout">
  <div>
    <?php if (empty($filtered)): ?>
      <div class="card" style="text-align:center;padding:2.5rem 1.5rem;color:#57534E;">
        <p style="margin:0;font-size:0.95rem;font-weight:600;">No published news articles matched your filters.</p>
      </div>
    <?php else: ?>
      <div class="news-grid">
        <?php foreach ($filtered as $art):
            $artId = (int)$art['id'];
            $artSlugUrl = baseUrl('news-articles.php?slug=' . rawurlencode((string)($art['slug'] ?: (string)$artId)));
            $coverHref = $safeHref((string)($art['cover_image_url'] ?? ''));
            $deptObj = !empty($art['department_id']) ? ($deptMap[(int)$art['department_id']] ?? null) : null;
            $deptDisplay = $deptObj ? (string)($deptObj['short_name'] ?: $deptObj['name']) : (string)($art['department_name'] ?? '');
        ?>
          <article class="card news-card" style="padding:0;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;">
            <div>
              <a href="<?= e($artSlugUrl) ?>" class="news-cover" style="display:block;text-decoration:none;">
                <?php if ($coverHref !== null): ?>
                  <img src="<?= e($coverHref) ?>" alt="<?= e((string)$art['title']) ?>" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                  <div style="display:none;width:100%;height:100%;padding:1rem;align-items:center;justify-content:center;background:#F5F5F4;color:#57534E;font-weight:700;text-align:center;">
                    <?= e((string)$art['category']) ?>
                  </div>
                <?php else: ?>
                  <div style="display:flex;width:100%;height:100%;padding:1rem;align-items:center;justify-content:center;background:#F5F5F4;color:#57534E;font-weight:700;text-align:center;">
                    <?= e((string)$art['category']) ?>
                  </div>
                <?php endif; ?>
              </a>

              <div style="padding:1rem 1.1rem 0.75rem;">
                <div style="display:flex;flex-wrap:wrap;gap:0.35rem;font-size:0.74rem;color:var(--text-muted);font-variant-numeric:tabular-nums;margin-bottom:0.35rem;">
                  <strong style="color:var(--secondary-color);text-transform:uppercase;"><?= e((string)$art['category']) ?></strong>
                  <?php if ($deptDisplay !== ''): ?>
                    <span>&middot; <?= e($deptDisplay) ?></span>
                  <?php endif; ?>
                  <span>&middot; <?= e((string)$art['published_date']) ?></span>
                  <?php if (!empty($art['is_pinned'])): ?>
                    <span style="font-weight:700;color:var(--primary-color);">&middot; Pinned</span>
                  <?php endif; ?>
                </div>

                <h2 style="margin:0 0 0.4rem;font-size:1.08rem;line-height:1.35;">
                  <a href="<?= e($artSlugUrl) ?>" style="color:#1C1917;text-decoration:none;"><?= e((string)$art['title']) ?></a>
                </h2>

                <?php if (!empty($art['summary'])): ?>
                  <p style="margin:0 0 0.6rem;font-size:0.84rem;color:#44403C;line-height:1.52;"><?= e((string)$art['summary']) ?></p>
                <?php endif; ?>

                <div style="font-size:0.74rem;color:#78716C;">
                  By <strong style="color:#44403C;"><?= e((string)($art['author_name'] ?: 'Newsroom')) ?></strong>
                  &middot; <?= (int)($art['read_time_minutes'] ?: 4) ?> min read
                  &middot; <?= (int)($art['view_count'] ?? 0) ?> reads
                </div>
              </div>
            </div>

            <div style="padding:0 1.1rem 1rem;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding-top:0.65rem;border-top:1px solid var(--border-color);margin-bottom:0.55rem;">
                <a href="<?= e($artSlugUrl) ?>" class="btn-primary btn-sm" style="text-decoration:none;white-space:nowrap;">Read Full Article &rarr;</a>
              </div>
              <?php if (!isset($art['is_shareable']) || !empty($art['is_shareable'])): ?>
                <?= renderPhpSocialShareBar($pdo, (string)$art['title'], (string)($art['summary'] ?? ''), $artSlugUrl, 'portal', true, true) ?>
              <?php endif; ?>
            </div>
          </article>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>

  <aside style="display:flex;flex-direction:column;gap:1rem;">
    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Editorial Newsroom</small>
      <h3 style="margin:0 0 0.6rem;font-size:1.05rem;">Chief Editor &amp; Desk</h3>
      <div style="font-size:0.84rem;color:#334155;line-height:1.55;">
        <div style="font-weight:700;color:#1C1917;"><?= e((string)$cfg['editorName']) ?></div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.55rem;"><?= e((string)$cfg['editorTitle']) ?></div>
        <?php if (!empty($cfg['editorEmail'])): ?>
          <div><strong>Email:</strong> <a href="mailto:<?= e((string)$cfg['editorEmail']) ?>"><?= e((string)$cfg['editorEmail']) ?></a></div>
        <?php endif; ?>
      </div>
    </section>

    <?php if (!empty($cfg['editorialGuidelines'])): ?>
      <section class="card">
        <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Verification Policy</small>
        <h3 style="margin:0 0 0.55rem;font-size:1.05rem;">Editorial Standards</h3>
        <p style="margin:0;font-size:0.82rem;color:#334155;line-height:1.55;"><?= e((string)$cfg['editorialGuidelines']) ?></p>
      </section>
    <?php endif; ?>
  </aside>
</div>

<div style="margin-top:1.25rem;">
  <?= renderPhpSocialShareBar($pdo, $pageTitle, (string)($cfg['heroSubtitle'] ?? ''), baseUrl('news-articles.php'), 'portal', true) ?>
</div>

<?php endif; ?>

<?php require_once __DIR__ . '/includes/footer.php'; ?>
