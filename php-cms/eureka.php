<?php
declare(strict_types=1);
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/captcha.php';

$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$cfg = getEurekaPortalConfig($pdo);

$selectedDept = trim((string)($_GET['dept'] ?? 'All'));
$selectedCat  = trim((string)($_GET['cat'] ?? 'All'));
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

$allPosts = [];
try {
    $allPosts = $pdo->query(
        "SELECT * FROM eureka_posts WHERE is_published = 1 AND moderation_status = 'published' ORDER BY is_featured DESC, published_date DESC, sort_order ASC, id DESC"
    )->fetchAll();
} catch (Throwable $ignored) {
}

// Handle spam-proof public viewer comment submission BEFORE fetching approved comments
$commentSuccess = '';
$commentError = '';
$postedValues = [
    'author_name'        => '',
    'author_email'       => '',
    'author_affiliation' => 'Student / Learner',
    'comment_body'       => '',
];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && (string)($_POST['action'] ?? '') === 'submit_eureka_comment') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $targetPostId = (int)($_POST['post_id'] ?? 0);
    $reqId = $targetPostId > 0 ? $targetPostId : $reqId;

    $authorName   = trim((string)($_POST['author_name'] ?? ''));
    $authorEmail  = trim((string)($_POST['author_email'] ?? ''));
    $affiliation  = trim((string)($_POST['author_affiliation'] ?? 'Campus Reader')) ?: 'Campus Reader';
    $commentBody  = trim((string)($_POST['comment_body'] ?? ''));
    $honeypot     = (string)($_POST['website_url'] ?? '');
    $loadedAtRaw  = (float)($_POST['form_loaded_at'] ?? 0);
    $elapsedMs    = $loadedAtRaw > 0 ? (int)round((microtime(true) - $loadedAtRaw) * 1000) : null;

    $postedValues = [
        'author_name'        => $authorName,
        'author_email'       => $authorEmail,
        'author_affiliation' => $affiliation,
        'comment_body'       => $commentBody,
    ];

    $targetPost = null;
    foreach ($allPosts as $pRow) {
        if ((int)$pRow['id'] === $targetPostId) {
            $targetPost = $pRow;
            break;
        }
    }

    if (empty($cfg['allowPublicComments']) || ($targetPost && isset($targetPost['allow_comments']) && empty($targetPost['allow_comments']))) {
        http_response_code(403);
        $commentError = 'Public commenting is currently disabled for this practice post.';
    } elseif (!$targetPost) {
        http_response_code(404);
        $commentError = 'Innovative practice post was not found or is not yet published.';
    } else {
        $clientIp = substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 64);
        $now = time();
        if (!isset($_SESSION['eureka_comment_log']) || !is_array($_SESSION['eureka_comment_log'])) {
            $_SESSION['eureka_comment_log'] = [];
        }
        $sessionWindow = array_values(array_filter(
            array_map('intval', $_SESSION['eureka_comment_log']),
            static fn(int $t): bool => ($now - $t) < 600
        ));
        $lastSessionTs = !empty($sessionWindow) ? max($sessionWindow) : 0;

        $dbRecentCount = 0;
        $dbLastTs = 0;
        $recentBodies = [];
        try {
            $recentStmt = $pdo->prepare('SELECT comment_body, submitted_at, submitted_ip FROM eureka_comments WHERE post_id = ? ORDER BY id DESC LIMIT 40');
            $recentStmt->execute([$targetPostId]);
            foreach ($recentStmt->fetchAll() as $rc) {
                $recentBodies[] = (string)($rc['comment_body'] ?? '');
                if ((string)($rc['submitted_ip'] ?? '') === $clientIp) {
                    $ts = strtotime((string)($rc['submitted_at'] ?? '')) ?: 0;
                    if (($now - $ts) < 600) {
                        $dbRecentCount++;
                        if ($ts > $dbLastTs) {
                            $dbLastTs = $ts;
                        }
                    }
                }
            }
        } catch (Throwable $ignored) {
        }

        $effectiveLastTs = max($lastSessionTs, $dbLastTs);
        $cooldownRemaining = $effectiveLastTs > 0 ? (25 - ($now - $effectiveLastTs)) : 0;

        if ($cooldownRemaining > 0) {
            http_response_code(429);
            $commentError = 'Please wait ' . $cooldownRemaining . ' seconds before submitting another comment.';
        } elseif (count($sessionWindow) >= 4 || $dbRecentCount >= 4) {
            http_response_code(429);
            $commentError = 'Comment rate limit reached. Please try again in a few minutes.';
        } elseif (!empty($cfg['requireCaptchaOnComments']) && !verifyCaptchaAnswer($_POST['captcha_answer'] ?? '', 'eureka_comment_' . $targetPostId, $_POST['captcha_token'] ?? null)) {
            http_response_code(400);
            $commentError = 'Invalid or expired security CAPTCHA code. Please try again.';
        } else {
            $spamCheck = evaluateEurekaCommentSpam($authorName, $authorEmail, $commentBody, $honeypot, $elapsedMs, $recentBodies);
            if (!empty($spamCheck['isSpam'])) {
                http_response_code(400);
                $commentError = (string)$spamCheck['reason'];
            } else {
                $nowStr = gmdate('Y-m-d H:i:s');
                $postDeptId = (int)$targetPost['department_id'];
                $postDeptCode = (string)($targetPost['department_code'] ?: ($deptMap[$postDeptId]['code'] ?? 'DEPT'));
                $postTitleStr = (string)$targetPost['title'];

                $pdo->prepare(
                    'INSERT INTO eureka_comments (post_id, post_title, department_id, department_code, author_name, author_email, author_affiliation, comment_body, status, moderator_note, moderated_by, moderated_at, submitted_ip, submitted_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
                )->execute([
                    $targetPostId,
                    $postTitleStr,
                    $postDeptId,
                    $postDeptCode,
                    $authorName,
                    $authorEmail,
                    $affiliation,
                    $commentBody,
                    'pending_approval',
                    '',
                    '',
                    null,
                    $clientIp,
                    $nowStr,
                ]);
                $newCommentId = (int)$pdo->lastInsertId();

                // Queue moderation entry for Super Admin Approval Queue
                try {
                    $snap = [
                        'id'                 => $newCommentId,
                        'post_id'            => $targetPostId,
                        'post_title'         => $postTitleStr,
                        'department_id'      => $postDeptId,
                        'department_code'    => $postDeptCode,
                        'author_name'        => $authorName,
                        'author_affiliation' => $affiliation,
                        'comment_body'       => $commentBody,
                        'status'             => 'pending_approval',
                    ];
                    $prop = $snap;
                    $prop['status'] = 'approved';
                    $pdo->prepare(
                        'INSERT INTO content_pending_revisions (entity_table, entity_id, action_type, entity_title, current_snapshot_json, proposed_payload_json, submitted_by_user_id, submitted_by_name, submitted_by_email, submitted_by_role, status, submitted_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
                    )->execute([
                        'eureka_comments',
                        $newCommentId,
                        'update',
                        'Eureka Comment by ' . $authorName . ' on ' . $postTitleStr,
                        json_encode($snap, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                        json_encode($prop, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
                        0,
                        $authorName,
                        $authorEmail !== '' ? $authorEmail : 'viewer@public',
                        'public_viewer',
                        'pending_approval',
                        gmdate('Y-m-d\TH:i:s\Z'),
                    ]);
                } catch (Throwable $ignored) {
                }

                $sessionWindow[] = $now;
                $_SESSION['eureka_comment_log'] = $sessionWindow;
                $commentSuccess = 'Thank you! Your comment passed anti-spam verification and has been queued for moderator approval before appearing publicly.';
                $postedValues = [
                    'author_name'        => '',
                    'author_email'       => '',
                    'author_affiliation' => 'Student / Learner',
                    'comment_body'       => '',
                ];
            }
        }
    }
}

// Fetch strictly APPROVED public comments (never select author_email or submitted_ip)
$commentsByPost = [];
try {
    $cRows = $pdo->query(
        "SELECT id, post_id, department_id, department_code, author_name, author_affiliation, comment_body, submitted_at FROM eureka_comments WHERE status = 'approved' ORDER BY id ASC"
    )->fetchAll();
    foreach ($cRows as $cRow) {
        $commentsByPost[(int)$cRow['post_id']][] = $cRow;
    }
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

$decodeTags = static function (?string $raw): array {
    $dec = json_decode((string)($raw ?? '[]'), true);
    return is_array($dec) ? array_values(array_filter(array_map('strval', $dec))) : [];
};

$activePost = null;
if ($reqSlug !== '' || $reqId > 0) {
    foreach ($allPosts as $p) {
        if (($reqSlug !== '' && strcasecmp((string)($p['slug'] ?? ''), $reqSlug) === 0) || ($reqId > 0 && (int)$p['id'] === $reqId)) {
            $activePost = $p;
            break;
        }
    }
}

$categories = ['All'];
$deptCounts = [];
foreach ($allPosts as $p) {
    $c = trim((string)($p['practice_category'] ?? ''));
    if ($c !== '' && !in_array($c, $categories, true)) {
        $categories[] = $c;
    }
    $did = (int)($p['department_id'] ?? 0);
    $deptCounts[$did] = ($deptCounts[$did] ?? 0) + 1;
}

$filtered = array_values(array_filter($allPosts, static function (array $p) use ($selectedDept, $selectedCat, $searchQ): bool {
    if ($selectedDept !== 'All' && (string)((int)($p['department_id'] ?? 0)) !== $selectedDept) {
        return false;
    }
    if ($selectedCat !== 'All' && strcasecmp((string)($p['practice_category'] ?? ''), $selectedCat) !== 0) {
        return false;
    }
    if ($searchQ !== '') {
        $hay = strtolower(
            (string)($p['title'] ?? '') . ' ' .
            (string)($p['summary'] ?? '') . ' ' .
            (string)($p['problem_statement'] ?? '') . ' ' .
            strip_tags((string)($p['body_html'] ?? '')) . ' ' .
            (string)($p['outcomes_and_impact'] ?? '') . ' ' .
            (string)($p['department_name'] ?? '') . ' ' .
            (string)($p['author_name'] ?? '') . ' ' .
            (string)($p['tags_json'] ?? '')
        );
        if (!str_contains($hay, strtolower($searchQ))) {
            return false;
        }
    }
    return true;
}));

usort($filtered, static function (array $a, array $b) use ($sortBy, $commentsByPost): int {
    if ($sortBy === 'discussed') {
        $cc = count($commentsByPost[(int)$b['id']] ?? []) - count($commentsByPost[(int)$a['id']] ?? []);
        if ($cc !== 0) return $cc;
    }
    $featDiff = (int)(!empty($b['is_featured'])) - (int)(!empty($a['is_featured']));
    if ($featDiff !== 0) return $featDiff;
    $dc = strcmp((string)($b['published_date'] ?? ''), (string)($a['published_date'] ?? ''));
    if ($dc !== 0) return $dc;
    return (int)($b['id'] ?? 0) - (int)($a['id'] ?? 0);
});

$pageTitle = $activePost
    ? (string)$activePost['title'] . ' — Eureka Innovative Practices'
    : (string)($cfg['heroTitle'] ?: 'Eureka — Department Innovative Practices');
$pageDesc = $activePost
    ? (string)($activePost['summary'] ?? '')
    : (string)($cfg['heroSubtitle'] ?? '');
require_once __DIR__ . '/includes/header.php';
?>

<style>
  .eureka-hero { background: var(--primary-color); color: #fff; border-color: transparent; margin-bottom: 1.25rem; padding: 1.5rem 1.75rem; }
  .eureka-layout { display: grid; grid-template-columns: minmax(0, 2.35fr) minmax(260px, 1fr); gap: 1.25rem; align-items: start; }
  .eureka-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
  .eureka-cover { width: 100%; aspect-ratio: 16/9; background: #F5F5F4; border-bottom: 1px solid var(--border-color); overflow: hidden; }
  .eureka-cover img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.25s ease; }
  .eureka-card:hover .eureka-cover img { transform: scale(1.02); }
  .eureka-prose { font-size: 0.96rem; line-height: 1.75; color: #292524; }
  .eureka-prose p { margin: 0 0 0.9rem; }
  .eureka-prose ul, .eureka-prose ol { margin: 0 0 1rem 1.35rem; }
  .eureka-hp { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  @media (max-width: 980px) { .eureka-layout { grid-template-columns: 1fr; } }
  @media (max-width: 680px) { .eureka-grid { grid-template-columns: 1fr; } }
  @media print { .no-print { display: none !important; } }
</style>

<?php if ($activePost):
    $postId = (int)$activePost['id'];
    $deptObj = $deptMap[(int)$activePost['department_id']] ?? null;
    $deptLabel = $deptObj ? (string)($deptObj['name'] ?: $deptObj['short_name']) : (string)($activePost['department_name'] ?: 'Academic Department');
    $coverHref = $safeHref((string)($activePost['cover_image_url'] ?? ''));
    $attHref = $safeHref((string)($activePost['attachment_url'] ?? ''));
    $tags = $decodeTags((string)($activePost['tags_json'] ?? '[]'));
    $postComments = $commentsByPost[$postId] ?? [];
    $shareUrl = baseUrl('eureka.php?slug=' . rawurlencode((string)($activePost['slug'] ?: (string)$postId)));
?>

<div class="no-print" style="margin-bottom:0.9rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.65rem;">
  <a href="<?= e(baseUrl('eureka.php')) ?>" class="btn-outline btn-sm" style="text-decoration:none;white-space:nowrap;">&larr; All Department Practices</a>
  <button type="button" onclick="window.print()" class="btn-outline btn-sm" style="white-space:nowrap;">Print Practice Case Study</button>
</div>

<div class="eureka-layout">
  <div style="display:flex;flex-direction:column;gap:1.15rem;">
    <article class="card" style="padding:0;overflow:hidden;">
      <?php if ($coverHref !== null): ?>
        <div style="border-bottom:1px solid var(--border-color);background:#F5F5F4;">
          <img src="<?= e($coverHref) ?>" alt="<?= e((string)$activePost['title']) ?>" referrerpolicy="no-referrer" style="width:100%;max-height:400px;object-fit:cover;display:block;">
        </div>
      <?php endif; ?>

      <div style="padding:1.5rem 1.6rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.4rem;font-size:0.76rem;color:var(--text-muted);margin-bottom:0.55rem;font-variant-numeric:tabular-nums;">
          <strong style="color:var(--secondary-color);text-transform:uppercase;"><?= e($deptLabel) ?></strong>
          <span>&middot; <?= e((string)$activePost['practice_category']) ?></span>
          <?php if (!empty($activePost['academic_year'])): ?>
            <span>&middot; AY <?= e((string)$activePost['academic_year']) ?></span>
          <?php endif; ?>
          <span>&middot; <?= e((string)$activePost['published_date']) ?></span>
          <span>&middot; <?= count($postComments) ?> comments</span>
        </div>

        <h1 style="margin:0 0 0.45rem;font-size:1.72rem;line-height:1.25;color:#1C1917;"><?= e((string)$activePost['title']) ?></h1>
        <?php if (!empty($activePost['summary'])): ?>
          <p style="margin:0 0 0.9rem;font-size:1.02rem;color:#57534E;line-height:1.5;"><?= e((string)$activePost['summary']) ?></p>
        <?php endif; ?>

        <div style="padding:0.65rem 0;border-top:1px solid var(--border-color);border-bottom:1px solid var(--border-color);margin-bottom:1.1rem;font-size:0.84rem;color:#44403C;">
          Contributed by <strong><?= e((string)($activePost['author_name'] ?: 'Department Coordinator')) ?></strong>
          <?php if (!empty($activePost['author_designation'])): ?>
            <span style="color:#78716C;"> &mdash; <?= e((string)$activePost['author_designation']) ?></span>
          <?php endif; ?>
        </div>

        <?php if (!empty($activePost['problem_statement'])): ?>
          <div style="padding:0.95rem 1.05rem;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;margin-bottom:1.15rem;">
            <strong style="display:block;font-size:0.75rem;text-transform:uppercase;letter-spacing:0.06em;color:#B45309;margin-bottom:0.35rem;">Challenge &amp; Pedagogical Context</strong>
            <p style="margin:0;font-size:0.92rem;color:#292524;line-height:1.6;"><?= e((string)$activePost['problem_statement']) ?></p>
          </div>
        <?php endif; ?>

        <div class="eureka-prose">
          <?= $sanitizeSafeHtml((string)$activePost['body_html']) ?>
        </div>

        <?php if (!empty($activePost['outcomes_and_impact'])): ?>
          <div style="margin-top:1.15rem;padding:0.95rem 1.05rem;background:#ECFDF5;border:1px solid #A7F3D0;border-radius:8px;">
            <strong style="display:block;font-size:0.75rem;text-transform:uppercase;letter-spacing:0.06em;color:#065F46;margin-bottom:0.35rem;">Measurable Outcomes &amp; Impact</strong>
            <p style="margin:0;font-size:0.92rem;color:#064E3B;line-height:1.6;"><?= e((string)$activePost['outcomes_and_impact']) ?></p>
          </div>
        <?php endif; ?>

        <?php if ($attHref !== null): ?>
          <div style="margin-top:1.1rem;padding:0.85rem 1rem;border:1px solid #E7E5E4;border-radius:8px;display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;">
            <div>
              <strong style="display:block;font-size:0.86rem;color:#1C1917;"><?= e((string)($activePost['attachment_label'] ?: 'Practice Toolkit / Assessment Rubric')) ?></strong>
              <span style="font-size:0.76rem;color:#78716C;">Department best-practice reference resource</span>
            </div>
            <a href="<?= e($attHref) ?>" target="_blank" rel="noopener noreferrer" class="btn-primary btn-sm" style="text-decoration:none;white-space:nowrap;">Download Toolkit &#8599;</a>
          </div>
        <?php endif; ?>

        <?php if (!empty($tags)): ?>
          <div style="margin-top:1rem;font-size:0.78rem;color:#78716C;">
            <strong>Keywords:</strong> <?= e(implode(' · ', array_map('strval', $tags))) ?>
          </div>
        <?php endif; ?>

        <?php if (!isset($activePost['is_shareable']) || !empty($activePost['is_shareable'])): ?>
          <div style="margin-top:1.25rem;padding-top:1rem;border-top:1px solid var(--border-color);">
            <?= renderPhpSocialShareBar($pdo, (string)$activePost['title'], (string)($activePost['summary'] ?? ''), $shareUrl, 'portal', true) ?>
          </div>
        <?php endif; ?>
      </div>
    </article>

    <!-- Moderated Peer Comments & Spam-Proof Discussion -->
    <section id="comments" class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.75rem;">
        <div>
          <h2 style="margin:0;font-size:1.2rem;">Peer Discussion &amp; Moderated Comments (<?= count($postComments) ?>)</h2>
          <p style="margin:0.2rem 0 0;font-size:0.8rem;color:#57534E;"><?= e((string)$cfg['commentModerationNotice']) ?></p>
        </div>
      </div>

      <?php if (empty($postComments)): ?>
        <p style="font-size:0.88rem;color:#78716C;padding:0.75rem 0;border-bottom:1px solid var(--border-color);">No approved comments yet. Share constructive feedback on this innovative practice below.</p>
      <?php else: ?>
        <div style="display:flex;flex-direction:column;gap:0.75rem;margin-bottom:1.25rem;">
          <?php foreach ($postComments as $cm): ?>
            <div style="padding:0.85rem 1rem;border:1px solid var(--border-color);border-radius:8px;background:#FAFAF9;">
              <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.4rem;margin-bottom:0.35rem;">
                <div style="font-size:0.82rem;color:#44403C;">
                  <strong style="color:#1C1917;"><?= e((string)$cm['author_name']) ?></strong>
                  <?php if (!empty($cm['author_affiliation'])): ?>
                    <span style="color:var(--secondary-color);font-weight:600;"> &middot; <?= e((string)$cm['author_affiliation']) ?></span>
                  <?php endif; ?>
                </div>
                <span style="font-size:0.74rem;color:#78716C;font-variant-numeric:tabular-nums;"><?= e(substr((string)$cm['submitted_at'], 0, 16)) ?></span>
              </div>
              <p style="margin:0;font-size:0.88rem;color:#292524;line-height:1.58;white-space:pre-line;"><?= e((string)$cm['comment_body']) ?></p>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>

      <?php if (!empty($cfg['allowPublicComments']) && (!isset($activePost['allow_comments']) || !empty($activePost['allow_comments']))): ?>
        <form method="post" action="<?= e(baseUrl('eureka.php?slug=' . rawurlencode((string)($activePost['slug'] ?: (string)$postId)))) ?>#comments" style="padding-top:0.85rem;border-top:1px solid var(--border-color);position:relative;">
          <h3 style="margin:0 0 0.65rem;font-size:1.02rem;">Post a Moderated Comment</h3>
          <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
          <input type="hidden" name="action" value="submit_eureka_comment">
          <input type="hidden" name="post_id" value="<?= $postId ?>">
          <input type="hidden" name="form_loaded_at" value="<?= e(sprintf('%.3f', microtime(true))) ?>">

          <div class="eureka-hp" aria-hidden="true">
            <label>Website URL <input type="text" name="website_url" tabindex="-1" autocomplete="off" value=""></label>
          </div>

          <?php if ($commentSuccess !== ''): ?>
            <div style="padding:0.75rem 0.9rem;border-radius:8px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:0.86rem;font-weight:600;margin-bottom:0.85rem;">
              <?= e($commentSuccess) ?>
            </div>
          <?php endif; ?>
          <?php if ($commentError !== ''): ?>
            <div style="padding:0.75rem 0.9rem;border-radius:8px;background:#FFF1F2;border:1px solid #FECDD3;color:#9F1239;font-size:0.86rem;font-weight:600;margin-bottom:0.85rem;">
              <?= e($commentError) ?>
            </div>
          <?php endif; ?>

          <div class="grid-3" style="margin-bottom:0.65rem;">
            <label style="font-size:0.8rem;font-weight:600;">Your Name *
              <input type="text" name="author_name" required maxlength="80" value="<?= e($postedValues['author_name']) ?>" placeholder="Full name" style="width:100%;padding:0.48rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
            </label>
            <label style="font-size:0.8rem;font-weight:600;">Email (Private, never published)
              <input type="email" name="author_email" value="<?= e($postedValues['author_email']) ?>" placeholder="optional@domain.edu" style="width:100%;padding:0.48rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
            </label>
            <label style="font-size:0.8rem;font-weight:600;">Role / Affiliation
              <input type="text" name="author_affiliation" maxlength="140" value="<?= e($postedValues['author_affiliation']) ?>" placeholder="e.g. T.Y. B.Tech CSE Student / Faculty" style="width:100%;padding:0.48rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
            </label>
          </div>

          <label style="display:block;font-size:0.8rem;font-weight:600;margin-bottom:0.75rem;">Your Comment (10–1200 characters, plain text only) *
            <textarea name="comment_body" rows="4" required minlength="10" maxlength="1200" placeholder="Share how this innovative practice supports student outcomes or peer learning..." style="width:100%;padding:0.55rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;"><?= e($postedValues['comment_body']) ?></textarea>
          </label>

          <?php if (!empty($cfg['requireCaptchaOnComments'])): ?>
            <?= renderCaptchaWidget('eureka_comment_' . $postId) ?>
          <?php endif; ?>

          <button type="submit" class="btn-primary">Submit Comment for Moderation</button>
        </form>
      <?php endif; ?>
    </section>
  </div>

  <aside style="display:flex;flex-direction:column;gap:1rem;">
    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">IQAC Coordinator</small>
      <h3 style="margin:0 0 0.5rem;font-size:1.05rem;">Eureka Innovation Desk</h3>
      <div style="font-size:0.84rem;color:#334155;line-height:1.55;">
        <div style="font-weight:700;color:#1C1917;"><?= e((string)$cfg['coordinatorName']) ?></div>
        <?php if (!empty($cfg['coordinatorEmail'])): ?>
          <div><strong>Email:</strong> <a href="mailto:<?= e((string)$cfg['coordinatorEmail']) ?>"><?= e((string)$cfg['coordinatorEmail']) ?></a></div>
        <?php endif; ?>
      </div>
    </section>

    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Departments</small>
      <h3 style="margin:0 0 0.6rem;font-size:1.05rem;">Browse by Department</h3>
      <div style="display:flex;flex-direction:column;gap:0.4rem;font-size:0.84rem;">
        <a href="<?= e(baseUrl('eureka.php')) ?>" style="text-decoration:none;color:var(--primary-color);font-weight:700;">All Departments (<?= count($allPosts) ?>)</a>
        <?php foreach ($departments as $d): ?>
          <a href="<?= e(baseUrl('eureka.php?dept=' . (int)$d['id'])) ?>" style="text-decoration:none;color:#334155;display:flex;justify-content:space-between;">
            <span><?= e((string)($d['short_name'] ?: $d['name'])) ?></span>
            <span style="color:#78716C;font-variant-numeric:tabular-nums;"><?= (int)($deptCounts[(int)$d['id']] ?? 0) ?></span>
          </a>
        <?php endforeach; ?>
      </div>
    </section>
  </aside>
</div>

<?php else: ?>

<section class="card eureka-hero">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:1rem;">
    <div style="max-width:760px;">
      <p style="margin:0 0 0.35rem;font-size:0.74rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#FCD34D;">
        <?= e((string)($cfg['heroBadge'] ?? 'IQAC Best Practices · Department Innovation Blog')) ?>
      </p>
      <h1 style="margin:0 0 0.45rem;color:#fff;font-size:1.85rem;"><?= e((string)$cfg['heroTitle']) ?></h1>
      <p style="margin:0;color:#E2E8F0;font-size:0.9rem;line-height:1.55;"><?= e((string)$cfg['heroSubtitle']) ?></p>
    </div>
    <div class="no-print" style="display:flex;flex-wrap:wrap;gap:0.5rem;">
      <button type="button" onclick="window.print()" class="btn-outline btn-sm" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.3);font-weight:700;white-space:nowrap;">Print Compendium</button>
    </div>
  </div>
</section>

<form method="get" class="card no-print" style="margin-bottom:1.15rem;display:grid;grid-template-columns:minmax(180px,1.5fr) repeat(3,minmax(130px,1fr)) auto;gap:0.6rem;align-items:end;">
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Search Practices
    <input type="text" name="q" value="<?= e($searchQ) ?>" placeholder="Pedagogy, lab, faculty, outcome..." style="width:100%;padding:0.48rem 0.65rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
  </label>
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Department
    <select name="dept" style="width:100%;padding:0.48rem 0.6rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
      <option value="All" <?= $selectedDept === 'All' ? 'selected' : '' ?>>All Departments</option>
      <?php foreach ($departments as $d): ?>
        <option value="<?= (int)$d['id'] ?>" <?= $selectedDept === (string)((int)$d['id']) ? 'selected' : '' ?>><?= e((string)($d['short_name'] ?: $d['name'])) ?> (<?= (int)($deptCounts[(int)$d['id']] ?? 0) ?>)</option>
      <?php endforeach; ?>
    </select>
  </label>
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Practice Domain
    <select name="cat" style="width:100%;padding:0.48rem 0.6rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
      <?php foreach ($categories as $cat): ?>
        <option value="<?= e($cat) ?>" <?= $selectedCat === $cat ? 'selected' : '' ?>><?= e($cat) ?></option>
      <?php endforeach; ?>
    </select>
  </label>
  <label style="font-size:0.76rem;font-weight:700;color:#57534E;">Sort By
    <select name="sort" style="width:100%;padding:0.48rem 0.6rem;margin-top:3px;border:1px solid var(--border-color);border-radius:7px;">
      <option value="latest" <?= $sortBy === 'latest' ? 'selected' : '' ?>>Latest First</option>
      <option value="discussed" <?= $sortBy === 'discussed' ? 'selected' : '' ?>>Most Discussed</option>
    </select>
  </label>
  <div style="display:flex;gap:0.4rem;">
    <button type="submit" class="btn-primary btn-sm" style="white-space:nowrap;">Apply</button>
    <?php if ($searchQ !== '' || $selectedDept !== 'All' || $selectedCat !== 'All'): ?>
      <a href="<?= e(baseUrl('eureka.php')) ?>" class="btn-outline btn-sm" style="text-decoration:none;white-space:nowrap;">Reset</a>
    <?php endif; ?>
  </div>
</form>

<div class="eureka-layout">
  <div>
    <?php if (empty($filtered)): ?>
      <div class="card" style="text-align:center;padding:2.5rem 1.5rem;color:#57534E;">
        <p style="margin:0;font-size:0.95rem;font-weight:600;">No published department innovative practices matched your filters.</p>
      </div>
    <?php else: ?>
      <div class="eureka-grid">
        <?php foreach ($filtered as $p):
            $pid = (int)$p['id'];
            $pUrl = baseUrl('eureka.php?slug=' . rawurlencode((string)($p['slug'] ?: (string)$pid)));
            $coverHref = $safeHref((string)($p['cover_image_url'] ?? ''));
            $deptObj = $deptMap[(int)$p['department_id']] ?? null;
            $deptShort = $deptObj ? (string)($deptObj['short_name'] ?: $deptObj['name']) : (string)($p['department_code'] ?: 'Dept');
            $commentCnt = count($commentsByPost[$pid] ?? []);
        ?>
          <article class="card eureka-card" style="padding:0;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;">
            <div>
              <a href="<?= e($pUrl) ?>" class="eureka-cover" style="display:block;text-decoration:none;">
                <?php if ($coverHref !== null): ?>
                  <img src="<?= e($coverHref) ?>" alt="<?= e((string)$p['title']) ?>" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
                  <div style="display:none;width:100%;height:100%;padding:1rem;align-items:center;justify-content:center;background:#F5F5F4;color:#57534E;font-weight:700;text-align:center;">
                    <?= e($deptShort) ?> &middot; <?= e((string)$p['practice_category']) ?>
                  </div>
                <?php else: ?>
                  <div style="display:flex;width:100%;height:100%;padding:1rem;align-items:center;justify-content:center;background:#F5F5F4;color:#57534E;font-weight:700;text-align:center;">
                    <?= e($deptShort) ?> &middot; <?= e((string)$p['practice_category']) ?>
                  </div>
                <?php endif; ?>
              </a>

              <div style="padding:1rem 1.1rem 0.75rem;">
                <div style="display:flex;flex-wrap:wrap;gap:0.35rem;font-size:0.74rem;color:var(--text-muted);font-variant-numeric:tabular-nums;margin-bottom:0.35rem;">
                  <strong style="color:var(--secondary-color);text-transform:uppercase;"><?= e($deptShort) ?></strong>
                  <span>&middot; <?= e((string)$p['practice_category']) ?></span>
                  <span>&middot; <?= e((string)$p['published_date']) ?></span>
                  <?php if (!empty($p['is_featured'])): ?>
                    <span style="font-weight:700;color:var(--primary-color);">&middot; Featured</span>
                  <?php endif; ?>
                </div>

                <h2 style="margin:0 0 0.4rem;font-size:1.08rem;line-height:1.35;">
                  <a href="<?= e($pUrl) ?>" style="color:#1C1917;text-decoration:none;"><?= e((string)$p['title']) ?></a>
                </h2>

                <?php if (!empty($p['summary'])): ?>
                  <p style="margin:0 0 0.55rem;font-size:0.84rem;color:#44403C;line-height:1.52;"><?= e((string)$p['summary']) ?></p>
                <?php endif; ?>

                <div style="font-size:0.74rem;color:#78716C;">
                  By <strong style="color:#44403C;"><?= e((string)($p['author_name'] ?: 'Department Faculty')) ?></strong>
                  &middot; <?= $commentCnt ?> moderated comment<?= $commentCnt === 1 ? '' : 's' ?>
                </div>
              </div>
            </div>

            <div style="padding:0 1.1rem 1rem;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding-top:0.65rem;border-top:1px solid var(--border-color);margin-bottom:0.55rem;">
                <a href="<?= e($pUrl) ?>" class="btn-primary btn-sm" style="text-decoration:none;white-space:nowrap;">Read &amp; Comment &rarr;</a>
              </div>
              <?php if (!isset($p['is_shareable']) || !empty($p['is_shareable'])): ?>
                <?= renderPhpSocialShareBar($pdo, (string)$p['title'], (string)($p['summary'] ?? ''), $pUrl, 'portal', true, true) ?>
              <?php endif; ?>
            </div>
          </article>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </div>

  <aside style="display:flex;flex-direction:column;gap:1rem;">
    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">IQAC Coordinator</small>
      <h3 style="margin:0 0 0.55rem;font-size:1.05rem;">Eureka Innovation Cell</h3>
      <div style="font-size:0.84rem;color:#334155;line-height:1.55;">
        <div style="font-weight:700;color:#1C1917;"><?= e((string)$cfg['coordinatorName']) ?></div>
        <?php if (!empty($cfg['coordinatorEmail'])): ?>
          <div><strong>Email:</strong> <a href="mailto:<?= e((string)$cfg['coordinatorEmail']) ?>"><?= e((string)$cfg['coordinatorEmail']) ?></a></div>
        <?php endif; ?>
      </div>
    </section>

    <section class="card">
      <small style="display:block;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--secondary-color);margin-bottom:0.25rem;">Moderation &amp; Anti-Spam</small>
      <h3 style="margin:0 0 0.55rem;font-size:1.05rem;">Submission Standards</h3>
      <p style="margin:0;font-size:0.82rem;color:#334155;line-height:1.55;"><?= e((string)$cfg['submissionGuidelines']) ?></p>
    </section>
  </aside>
</div>

<div style="margin-top:1.25rem;">
  <?= renderPhpSocialShareBar($pdo, $pageTitle, (string)($cfg['heroSubtitle'] ?? ''), baseUrl('eureka.php'), 'portal', true) ?>
</div>

<?php endif; ?>

<?php require_once __DIR__ . '/includes/footer.php'; ?>
