<?php
declare(strict_types=1);
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';

$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);
$q = trim($_GET['q'] ?? '');
$results = [];

if (mb_strlen($q) >= 2) {
    $like = '%' . $q . '%';

    $pStmt = $pdo->prepare("SELECT title, slug FROM pages WHERE is_published = 1 AND status = 'published' AND (title LIKE ? OR content_html LIKE ?) LIMIT 8");
    $pStmt->execute([$like, $like]);
    foreach ($pStmt->fetchAll() as $r) {
        $results[] = ['type' => 'UGC Page', 'title' => $r['title'], 'url' => 'page.php?slug=' . urlencode($r['slug'])];
    }

    $fStmt = $pdo->prepare("SELECT f.name, f.designation, d.slug FROM faculty f JOIN departments d ON f.department_id = d.id WHERE d.is_published = 1 AND d.status = 'published' AND (f.name LIKE ? OR f.specialization LIKE ?) LIMIT 8");
    $fStmt->execute([$like, $like]);
    foreach ($fStmt->fetchAll() as $r) {
        $results[] = ['type' => 'Faculty · ' . $r['designation'], 'title' => $r['name'], 'url' => 'department.php?dept=' . urlencode($r['slug']) . '&sub=faculty'];
    }

    $deptStmt = $pdo->prepare("SELECT name, code, slug FROM departments WHERE is_published = 1 AND status = 'published' AND (name LIKE ? OR code LIKE ? OR overview LIKE ?) ORDER BY sort_order ASC LIMIT 6");
    $deptStmt->execute([$like, $like, $like]);
    foreach ($deptStmt->fetchAll() as $r) {
        $results[] = ['type' => 'Department · ' . $r['code'], 'title' => $r['name'], 'url' => 'department.php?dept=' . urlencode($r['slug'])];
    }

    $subStmt = $pdo->prepare("SELECT s.title, s.slug, s.page_type, d.slug AS dept_slug, d.code AS dept_code FROM department_subpages s JOIN departments d ON s.department_id = d.id WHERE d.is_published = 1 AND d.status = 'published' AND s.is_published = 1 AND s.status = 'published' AND (s.title LIKE ? OR s.page_type LIKE ? OR s.content_html LIKE ?) ORDER BY d.sort_order ASC, s.sort_order ASC LIMIT 8");
    $subStmt->execute([$like, $like, $like]);
    foreach ($subStmt->fetchAll() as $r) {
        $results[] = ['type' => $r['dept_code'] . ' Subpage', 'title' => $r['title'], 'url' => 'department.php?dept=' . urlencode($r['dept_slug']) . '&sub=' . urlencode($r['slug'])];
    }

    $dStmt = $pdo->prepare("SELECT title, category, file_url FROM documents WHERE status = 'published' AND (title LIKE ? OR category LIKE ?) LIMIT 8");
    $dStmt->execute([$like, $like]);
    foreach ($dStmt->fetchAll() as $r) {
        $results[] = ['type' => 'Document · ' . $r['category'], 'title' => $r['title'], 'url' => $r['file_url']];
    }

    try {
        $facStmt = $pdo->prepare("SELECT title, category FROM facilities WHERE is_published = 1 AND status = 'published' AND (title LIKE ? OR category LIKE ? OR short_summary LIKE ? OR custom_fields_json LIKE ?) LIMIT 6");
        $facStmt->execute([$like, $like, $like, $like]);
        foreach ($facStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Campus Facility · ' . $r['category'], 'title' => $r['title'], 'url' => 'facilities.php?cat=' . urlencode($r['category'])];
        }

        $sfStmt = $pdo->prepare("SELECT name, facility_type FROM sports_facilities WHERE is_published = 1 AND status = 'published' AND (name LIKE ? OR facility_type LIKE ? OR description LIKE ?) LIMIT 5");
        $sfStmt->execute([$like, $like, $like]);
        foreach ($sfStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Sports Facility · ' . $r['facility_type'], 'title' => $r['name'], 'url' => 'sports.php?tab=facilities'];
        }

        $seStmt = $pdo->prepare("SELECT title, event_type FROM sports_events WHERE is_published = 1 AND moderation_status = 'published' AND (title LIKE ? OR discipline LIKE ? OR description LIKE ?) LIMIT 5");
        $seStmt->execute([$like, $like, $like]);
        foreach ($seStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Sports Event · ' . $r['event_type'], 'title' => $r['title'], 'url' => 'sports.php?tab=events'];
        }

        $saStmt = $pdo->prepare("SELECT student_or_team_name, sport_name, level FROM sports_achievements WHERE status = 'published' AND (student_or_team_name LIKE ? OR sport_name LIKE ? OR event_name LIKE ?) LIMIT 5");
        $saStmt->execute([$like, $like, $like]);
        foreach ($saStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Sports Achievement · ' . $r['level'], 'title' => $r['student_or_team_name'] . ' (' . $r['sport_name'] . ')', 'url' => 'sports.php?tab=achievements'];
        }

        $cfStmt = $pdo->prepare("SELECT slug, short_name, title, scope FROM conferences WHERE is_published = 1 AND status = 'published' AND (title LIKE ? OR short_name LIKE ? OR poster_guidelines_html LIKE ? OR poster_items_json LIKE ?) LIMIT 5");
        $cfStmt->execute([$like, $like, $like, $like]);
        foreach ($cfStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Conference · ' . $r['scope'], 'title' => $r['short_name'] . ' — ' . $r['title'], 'url' => 'conference.php?slug=' . urlencode($r['slug'])];
        }

        $rpStmt = $pdo->prepare("SELECT title, funding_agency, project_code FROM research_projects WHERE is_published = 1 AND moderation_status = 'published' AND (title LIKE ? OR funding_agency LIKE ? OR principal_investigator LIKE ? OR project_code LIKE ?) LIMIT 5");
        $rpStmt->execute([$like, $like, $like, $like]);
        foreach ($rpStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Funded R&D Project · ' . $r['funding_agency'], 'title' => $r['title'], 'url' => 'page.php?slug=research-development-cell'];
        }

        $riStmt = $pdo->prepare("SELECT item_type, title, inventors_or_lead FROM research_patents WHERE is_published = 1 AND moderation_status = 'published' AND (title LIKE ? OR item_type LIKE ? OR inventors_or_lead LIKE ? OR reference_number LIKE ?) LIMIT 5");
        $riStmt->execute([$like, $like, $like, $like]);
        foreach ($riStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Research · ' . $r['item_type'], 'title' => $r['title'], 'url' => 'page.php?slug=research-development-cell'];
        }

        $tnStmt = $pdo->prepare("SELECT reference_number, title, lifecycle_status FROM tender_notices WHERE is_published = 1 AND moderation_status = 'published' AND (reference_number LIKE ? OR title LIKE ? OR category LIKE ? OR department_name LIKE ? OR summary LIKE ? OR custom_fields_json LIKE ?) LIMIT 6");
        $tnStmt->execute([$like, $like, $like, $like, $like, $like]);
        foreach ($tnStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Tender (' . $r['lifecycle_status'] . ') · ' . $r['reference_number'], 'title' => $r['title'], 'url' => 'tenders.php?ref=' . urlencode((string)$r['reference_number'])];
        }

        $pcStmt = $pdo->prepare("SELECT id, title, publication_name, publication_date FROM press_cutouts WHERE is_published = 1 AND moderation_status = 'published' AND (title LIKE ? OR publication_name LIKE ? OR edition_or_location LIKE ? OR category LIKE ? OR description LIKE ? OR journalist_or_byline LIKE ?) ORDER BY is_pinned DESC, publication_date DESC, id DESC LIMIT 6");
        $pcStmt->execute([$like, $like, $like, $like, $like, $like]);
        foreach ($pcStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Newspaper Cutout · ' . $r['publication_name'] . ' (' . $r['publication_date'] . ')', 'title' => $r['title'], 'url' => 'press-coverage.php?id=' . (int)$r['id']];
        }

        $naStmt = $pdo->prepare("SELECT id, slug, title, category, published_date FROM news_articles WHERE is_published = 1 AND moderation_status = 'published' AND (title LIKE ? OR subtitle LIKE ? OR category LIKE ? OR author_name LIKE ? OR summary LIKE ? OR tags_json LIKE ?) ORDER BY is_pinned DESC, published_date DESC, id DESC LIMIT 6");
        $naStmt->execute([$like, $like, $like, $like, $like, $like]);
        foreach ($naStmt->fetchAll() as $r) {
            $results[] = ['type' => 'News Article · ' . $r['category'] . ' (' . $r['published_date'] . ')', 'title' => $r['title'], 'url' => 'news-articles.php?slug=' . urlencode((string)$r['slug'])];
        }

        $euStmt = $pdo->prepare("SELECT id, slug, title, department_code, practice_category FROM eureka_posts WHERE is_published = 1 AND moderation_status = 'published' AND (title LIKE ? OR department_code LIKE ? OR department_name LIKE ? OR practice_category LIKE ? OR author_name LIKE ? OR summary LIKE ? OR outcomes_and_impact LIKE ?) ORDER BY is_featured DESC, published_date DESC, id DESC LIMIT 6");
        $euStmt->execute([$like, $like, $like, $like, $like, $like, $like]);
        foreach ($euStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Eureka Practice · ' . $r['department_code'] . ' (' . $r['practice_category'] . ')', 'title' => $r['title'], 'url' => 'eureka.php?slug=' . urlencode((string)$r['slug'])];
        }

        $galStmt = $pdo->prepare("SELECT DISTINCT a.id, a.title, a.category, a.event_date FROM gallery_albums a LEFT JOIN gallery_photos p ON p.album_id = a.id WHERE a.status = 'published' AND (a.title LIKE ? OR a.category LIKE ? OR a.description LIKE ? OR p.caption LIKE ?) ORDER BY a.sort_order ASC, a.event_date DESC LIMIT 6");
        $galStmt->execute([$like, $like, $like, $like]);
        foreach ($galStmt->fetchAll() as $r) {
            $results[] = ['type' => 'Gallery · ' . $r['category'] . ' (' . $r['event_date'] . ')', 'title' => $r['title'], 'url' => 'gallery.php?album=' . (int)$r['id']];
        }

        if (function_exists('getCreditsPageConfig')) {
            $cpCfg = getCreditsPageConfig($pdo);
            $ql = strtolower($q);
            $creditsHit = str_contains($ql, 'credit')
                || str_contains($ql, 'developer')
                || str_contains($ql, 'creator')
                || str_contains($ql, 'contributor')
                || str_contains(strtolower((string)($cpCfg['pageTitle'] ?? '')), $ql)
                || str_contains(strtolower((string)($cpCfg['pageSubtitle'] ?? '')), $ql);
            $matchedContributor = '';
            foreach (($cpCfg['contributors'] ?? []) as $contrib) {
                if (empty($contrib['isActive'])) continue;
                $cHay = strtolower(
                    (string)($contrib['name'] ?? '') . ' '
                    . (string)($contrib['role'] ?? '') . ' '
                    . (string)($contrib['category'] ?? '') . ' '
                    . (string)($contrib['affiliation'] ?? '') . ' '
                    . (string)($contrib['contributions'] ?? '')
                );
                if (str_contains($cHay, $ql)) {
                    $creditsHit = true;
                    $matchedContributor = (string)$contrib['name'];
                    break;
                }
            }
            if ($creditsHit) {
                $results[] = [
                    'type'  => $matchedContributor !== '' ? ('Contributor · ' . $matchedContributor) : 'Portal Attribution',
                    'title' => (string)($cpCfg['pageTitle'] ?: 'Platform Creators, Developers & Contributors'),
                    'url'   => 'credits.php',
                ];
            }
        }
    } catch (Throwable $ignoredSearch) {
    }
}

if (isset($_GET['ajax'])) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($results);
    exit;
}

$pageTitle = 'Search Results';
require_once __DIR__ . '/includes/header.php';
?>
<h1>Global Search Results for &ldquo;<?= e($q) ?>&rdquo;</h1>
<div class="card">
  <?php if (!$results): ?>
    <p>No matching disclosures, faculty profiles, or downloadable documents found.</p>
  <?php else: ?>
    <ul>
      <?php foreach ($results as $item): ?>
        <li style="margin-bottom:0.65rem;">
          <a href="<?= e(baseUrl($item['url'])) ?>"><strong><?= e($item['title']) ?></strong></a>
          <small style="color:var(--text-muted);"> (<?= e($item['type']) ?>)</small>
        </li>
      <?php endforeach; ?>
    </ul>
  <?php endif; ?>
</div>
<?php require_once __DIR__ . '/includes/footer.php'; ?>
