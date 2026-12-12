<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

$user = requireRoleAccess('eureka');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$msg = '';
$err = '';

$isDeptAdminOnly = (($user['role'] ?? '') === 'department_admin');
$categoryPresets = eurekaPracticeCategoryPresets();

$allDepartments = [];
$deptMap = [];
try {
    foreach ($pdo->query('SELECT id, name, short_name, code FROM departments ORDER BY sort_order ASC, id ASC')->fetchAll() as $d) {
        $allDepartments[] = $d;
        $deptMap[(int)$d['id']] = $d;
    }
} catch (Throwable $ignored) {
}

$accessibleDepartments = array_values(array_filter(
    $allDepartments,
    static fn(array $d): bool => canAccessResource($user, 'eureka', (int)$d['id'])
));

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
    $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? 'practice';
    $s = trim($s, '-');
    return $s !== '' ? $s : ('practice-' . time());
};

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = (string)($_POST['action'] ?? '');

    if ($action === 'save_portal_config') {
        if ($isDeptAdminOnly) {
            $err = 'Only central IQAC/Content/Super Admin accounts can modify Eureka portal-wide configuration.';
        } else {
            $cfgNext = [
                'heroBadge'                => trim((string)($_POST['hero_badge'] ?? '')),
                'heroTitle'                => trim((string)($_POST['hero_title'] ?? '')),
                'heroSubtitle'             => trim((string)($_POST['hero_subtitle'] ?? '')),
                'coordinatorName'          => trim((string)($_POST['coordinator_name'] ?? '')),
                'coordinatorEmail'         => trim((string)($_POST['coordinator_email'] ?? '')),
                'submissionGuidelines'     => trim((string)($_POST['submission_guidelines'] ?? '')),
                'commentModerationNotice'  => trim((string)($_POST['comment_moderation_notice'] ?? '')),
                'allowPublicComments'      => !empty($_POST['allow_public_comments']),
                'requireCaptchaOnComments' => !empty($_POST['require_captcha_on_comments']),
            ];
            if (cmsIsSuperAdmin($user)) {
                saveEurekaPortalConfig($pdo, $cfgNext);
                logAudit($pdo, $user, 'UPDATE_EUREKA_CONFIG', 'Eureka Portal', (string)($cfgNext['heroTitle'] ?: 'Eureka'));
                $msg = 'Eureka Portal configuration saved.';
            } else {
                $curCfg = getEurekaPortalConfig($pdo);
                cmsQueueKvConfigRevision($pdo, $user, 'eureka_portal_config', 'Eureka Portal Configuration', $curCfg, $cfgNext);
                $msg = 'Eureka Portal configuration submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'save_post') {
        $editId           = (int)($_POST['edit_id'] ?? 0);
        $title            = trim((string)($_POST['title'] ?? ''));
        $summary          = trim((string)($_POST['summary'] ?? ''));
        $departmentId     = (int)($_POST['department_id'] ?? 0);
        $practiceCategory = trim((string)($_POST['practice_category'] ?? $categoryPresets[0])) ?: $categoryPresets[0];
        $problemStmt      = trim((string)($_POST['problem_statement'] ?? ''));
        $bodyHtml         = trim((string)($_POST['body_html'] ?? ''));
        $outcomesImpact   = trim((string)($_POST['outcomes_and_impact'] ?? ''));
        $authorName       = trim((string)($_POST['author_name'] ?? ($user['full_name'] ?? 'Department Coordinator'))) ?: 'Department Coordinator';
        $authorDesig      = trim((string)($_POST['author_designation'] ?? 'Department Innovation Coordinator'));
        $academicYear     = trim((string)($_POST['academic_year'] ?? '2025-26'));
        $publishedDate    = trim((string)($_POST['published_date'] ?? gmdate('Y-m-d'))) ?: gmdate('Y-m-d');
        $coverUrl         = trim((string)($_POST['cover_image_url'] ?? ''));
        $attUrl           = trim((string)($_POST['attachment_url'] ?? ''));
        $attLabel         = trim((string)($_POST['attachment_label'] ?? ''));
        $tagsArr          = array_values(array_filter(array_map('trim', explode(',', (string)($_POST['tags_csv'] ?? '')))));
        $tagsJson         = json_encode($tagsArr, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $allowComments    = !empty($_POST['allow_comments']) ? 1 : 0;
        $isFeatured       = !empty($_POST['is_featured']) ? 1 : 0;
        $isPublished      = !empty($_POST['is_published']) ? 1 : 0;
        $isShareable      = !empty($_POST['is_shareable']) ? 1 : 0;

        if ($departmentId <= 0 || !isset($deptMap[$departmentId])) {
            $err = 'Please select a valid academic department.';
        } elseif (!canAccessResource($user, 'eureka', $departmentId)) {
            $err = 'Department Scope Restriction: You may only publish or edit Eureka practices for your assigned department.';
        }

        if ($err === '' && !empty($_FILES['cover_image_file']['name'])) {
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

        if ($err === '' && ($title === '' || $summary === '' || $bodyHtml === '')) {
            $err = 'Practice Title, Summary, and Practice Body HTML are required.';
        } elseif ($err === '' && !$isSafeMediaOrDocUrl($coverUrl, true)) {
            $err = 'Cover image URL must be valid.';
        } elseif ($err === '' && !$isSafeMediaOrDocUrl($attUrl, true)) {
            $err = 'Attachment / Drive link must use http(s) or a valid uploaded file path.';
        }

        if ($err === '') {
            $isSuper = cmsIsSuperAdmin($user);
            $deptCode = (string)($deptMap[$departmentId]['code'] ?: $deptMap[$departmentId]['short_name'] ?: 'DEPT');
            $deptName = (string)($deptMap[$departmentId]['name'] ?? '');
            $revLabel = '[' . $deptCode . '] ' . $title;
            $baseSlug = $slugify(trim((string)($_POST['slug'] ?? '')) ?: $title);

            if ($editId > 0) {
                $currStmt = $pdo->prepare('SELECT * FROM eureka_posts WHERE id = ? LIMIT 1');
                $currStmt->execute([$editId]);
                $curr = $currStmt->fetch();
                if (!$curr) {
                    $err = 'Eureka practice post not found.';
                } elseif (!canAccessResource($user, 'eureka', (int)$curr['department_id'])) {
                    $err = 'You do not have permission to modify another department\'s Eureka post.';
                } else {
                    $slug = trim((string)($_POST['slug'] ?? '')) !== '' ? $baseSlug : (string)($curr['slug'] ?: $baseSlug);
                    $payload = [
                        'slug'                => $slug,
                        'title'               => $title,
                        'department_id'       => $departmentId,
                        'department_code'     => $deptCode,
                        'department_name'     => $deptName,
                        'practice_category'   => $practiceCategory,
                        'author_name'         => $authorName,
                        'author_designation'  => $authorDesig,
                        'academic_year'       => $academicYear,
                        'published_date'      => $publishedDate,
                        'cover_image_url'     => $coverUrl,
                        'summary'             => $summary,
                        'problem_statement'   => $problemStmt,
                        'body_html'           => $bodyHtml,
                        'outcomes_and_impact' => $outcomesImpact,
                        'attachment_url'      => $attUrl,
                        'attachment_label'    => $attLabel,
                        'tags_json'           => $tagsJson,
                        'allow_comments'      => $allowComments,
                        'is_featured'         => $isFeatured,
                        'is_published'        => $isPublished,
                        'is_shareable'        => $isShareable,
                        'submitted_by'        => (string)($user['email'] ?? 'coordinator'),
                    ];
                    if ($isSuper) {
                        $pdo->prepare(
                            'UPDATE eureka_posts SET slug=?, title=?, department_id=?, department_code=?, department_name=?, practice_category=?, author_name=?, author_designation=?, academic_year=?, published_date=?, cover_image_url=?, summary=?, problem_statement=?, body_html=?, outcomes_and_impact=?, attachment_url=?, attachment_label=?, tags_json=?, allow_comments=?, is_featured=?, is_published=?, is_shareable=?, moderation_status=? WHERE id=?'
                        )->execute([
                            $slug, $title, $departmentId, $deptCode, $deptName,
                            $practiceCategory, $authorName, $authorDesig, $academicYear, $publishedDate,
                            $coverUrl, $summary, $problemStmt, $bodyHtml, $outcomesImpact,
                            $attUrl, $attLabel, $tagsJson, $allowComments, $isFeatured,
                            $isPublished, $isShareable, 'published', $editId,
                        ]);
                        logAudit($pdo, $user, 'SAVE_EUREKA_POST', 'Eureka', $revLabel);
                        $msg = 'Eureka post "' . $title . '" updated and published.';
                    } else {
                        cmsQueuePendingUpdate($pdo, $user, 'eureka_posts', $editId, $revLabel, $curr, $payload);
                        $msg = 'Updates to "' . $title . '" submitted for Super Admin approval. Live post remains unchanged.';
                    }
                }
            } else {
                $slugCheck = $pdo->prepare('SELECT id FROM eureka_posts WHERE slug = ? LIMIT 1');
                $slugCheck->execute([$baseSlug]);
                $slug = $slugCheck->fetchColumn() ? ($baseSlug . '-' . time()) : $baseSlug;
                $ord = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order), 0) FROM eureka_posts')->fetchColumn()) + 1;
                $insPub = $isSuper ? $isPublished : 0;
                $insMod = $isSuper ? 'published' : 'pending_approval';
                $pdo->prepare(
                    'INSERT INTO eureka_posts (slug, title, department_id, department_code, department_name, practice_category, author_name, author_designation, academic_year, published_date, cover_image_url, summary, problem_statement, body_html, outcomes_and_impact, attachment_url, attachment_label, tags_json, allow_comments, is_featured, is_published, is_shareable, moderation_status, submitted_by, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
                )->execute([
                    $slug, $title, $departmentId, $deptCode, $deptName,
                    $practiceCategory, $authorName, $authorDesig, $academicYear, $publishedDate,
                    $coverUrl, $summary, $problemStmt, $bodyHtml, $outcomesImpact,
                    $attUrl, $attLabel, $tagsJson, $allowComments, $isFeatured,
                    $insPub, $isShareable, $insMod, (string)($user['email'] ?? 'coordinator'), $ord,
                ]);
                $newId = (int)$pdo->lastInsertId();
                if ($isSuper) {
                    logAudit($pdo, $user, 'SAVE_EUREKA_POST', 'Eureka', $revLabel);
                    $msg = 'Eureka innovative practice "' . $title . '" published.';
                } else {
                    $payload = [
                        'slug'                => $slug,
                        'title'               => $title,
                        'department_id'       => $departmentId,
                        'department_code'     => $deptCode,
                        'department_name'     => $deptName,
                        'practice_category'   => $practiceCategory,
                        'author_name'         => $authorName,
                        'author_designation'  => $authorDesig,
                        'academic_year'       => $academicYear,
                        'published_date'      => $publishedDate,
                        'cover_image_url'     => $coverUrl,
                        'summary'             => $summary,
                        'problem_statement'   => $problemStmt,
                        'body_html'           => $bodyHtml,
                        'outcomes_and_impact' => $outcomesImpact,
                        'attachment_url'      => $attUrl,
                        'attachment_label'    => $attLabel,
                        'tags_json'           => $tagsJson,
                        'allow_comments'      => $allowComments,
                        'is_featured'         => $isFeatured,
                        'is_published'        => $isPublished,
                        'is_shareable'        => $isShareable,
                        'moderation_status'   => 'pending_approval',
                        'submitted_by'        => (string)($user['email'] ?? 'coordinator'),
                        'sort_order'          => $ord,
                    ];
                    cmsQueuePendingCreate($pdo, $user, 'eureka_posts', $newId, $revLabel, $payload);
                    $msg = 'Eureka post "' . $title . '" submitted and queued for Super Admin approval before appearing publicly.';
                }
            }
        }
    } elseif ($action === 'move_post' && !empty($_POST['id'])) {
        if ($isDeptAdminOnly) {
            $err = 'Department coordinators cannot reorder global cross-department listings.';
        } else {
            $postId = (int)$_POST['id'];
            $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
            if (cmsIsSuperAdmin($user)) {
                swapSortOrder($pdo, 'eureka_posts', $postId, $dir);
                $msg = 'Eureka display order updated.';
            } else {
                cmsQueueCollectionSwapRevision($pdo, $user, 'eureka_posts', $postId, $dir, 'Reorder Eureka Post #' . $postId);
                $msg = 'Eureka post reorder submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'toggle_publish' && !empty($_POST['id'])) {
        $postId = (int)$_POST['id'];
        $currStmt = $pdo->prepare('SELECT * FROM eureka_posts WHERE id = ? LIMIT 1');
        $currStmt->execute([$postId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'Eureka post not found.';
        } elseif (!canAccessResource($user, 'eureka', (int)$curr['department_id'])) {
            $err = 'You do not have permission to change another department\'s Eureka post.';
        } else {
            $nextPub = empty($curr['is_published']) ? 1 : 0;
            if (cmsIsSuperAdmin($user)) {
                $pdo->prepare('UPDATE eureka_posts SET is_published=?, moderation_status=? WHERE id=?')
                    ->execute([$nextPub, 'published', $postId]);
                logAudit($pdo, $user, 'TOGGLE_EUREKA_POST', 'Eureka', (string)$curr['title']);
                $msg = $nextPub ? 'Eureka practice published.' : 'Eureka practice hidden.';
            } else {
                $prop = $curr;
                $prop['is_published'] = $nextPub;
                cmsQueuePendingUpdate($pdo, $user, 'eureka_posts', $postId, (string)$curr['title'], $curr, $prop);
                $msg = 'Visibility change for "' . $curr['title'] . '" submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'delete_post' && !empty($_POST['id'])) {
        $delId = (int)$_POST['id'];
        $currStmt = $pdo->prepare('SELECT * FROM eureka_posts WHERE id = ? LIMIT 1');
        $currStmt->execute([$delId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'Eureka post not found.';
        } elseif (!canAccessResource($user, 'eureka', (int)$curr['department_id'])) {
            $err = 'You do not have permission to delete another department\'s Eureka post.';
        } elseif (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM eureka_comments WHERE post_id = ?')->execute([$delId]);
            $pdo->prepare('DELETE FROM eureka_posts WHERE id = ?')->execute([$delId]);
            logAudit($pdo, $user, 'DELETE_EUREKA_POST', 'Eureka', (string)($curr['title'] ?? '#' . $delId));
            $msg = 'Eureka post and its comments deleted.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'eureka_posts', $delId, (string)($curr['title'] ?? '#' . $delId), $curr);
            $msg = 'Delete request for "' . ($curr['title'] ?? '#' . $delId) . '" submitted for Super Admin approval.';
        }
    } elseif ($action === 'moderate_comment' && !empty($_POST['comment_id'])) {
        $cmId = (int)$_POST['comment_id'];
        $nextStatus = (string)($_POST['next_status'] ?? 'approved');
        $note = trim((string)($_POST['moderation_note'] ?? ''));
        if (!in_array($nextStatus, ['approved', 'spam', 'rejected', 'pending_approval'], true)) {
            $err = 'Invalid comment moderation status.';
        } else {
            $cmStmt = $pdo->prepare('SELECT * FROM eureka_comments WHERE id = ? LIMIT 1');
            $cmStmt->execute([$cmId]);
            $currCm = $cmStmt->fetch();
            if (!$currCm) {
                $err = 'Comment not found.';
            } elseif (!canAccessResource($user, 'eureka', (int)$currCm['department_id'])) {
                $err = 'You cannot moderate comments belonging to another department.';
            } elseif (cmsIsSuperAdmin($user)) {
                $pdo->prepare('UPDATE eureka_comments SET status=?, moderator_note=?, moderated_by=?, moderated_at=? WHERE id=?')
                    ->execute([$nextStatus, $note, (string)($user['email'] ?? 'superadmin'), gmdate('Y-m-d\TH:i:s\Z'), $cmId]);
                $revState = $nextStatus === 'approved' ? 'approved' : ($nextStatus === 'pending_approval' ? 'pending_approval' : 'rejected');
                if ($revState !== 'pending_approval') {
                    $pdo->prepare(
                        "UPDATE content_pending_revisions SET status=?, reviewer_email=?, reviewed_at=?, reviewer_note=? WHERE entity_table='eureka_comments' AND entity_id=? AND status='pending_approval'"
                    )->execute([
                        $revState,
                        (string)($user['email'] ?? 'superadmin'),
                        gmdate('Y-m-d\TH:i:s\Z'),
                        $note !== '' ? $note : ('Comment marked ' . $nextStatus),
                        $cmId,
                    ]);
                }
                logAudit($pdo, $user, 'MODERATE_EUREKA_COMMENT', 'Eureka Comment #' . $cmId, strtoupper($nextStatus));
                $msg = 'Comment #' . $cmId . ' marked as ' . strtoupper(str_replace('_', ' ', $nextStatus)) . '.';
            } else {
                $prop = $currCm;
                $prop['status'] = $nextStatus;
                $prop['moderator_note'] = $note;
                cmsQueuePendingUpdate($pdo, $user, 'eureka_comments', $cmId, 'Comment Moderation by ' . (string)$currCm['author_name'], $currCm, $prop);
                $msg = 'Comment moderation action (' . $nextStatus . ') queued for Super Admin approval.';
            }
        }
    } elseif ($action === 'delete_comment' && !empty($_POST['comment_id'])) {
        $cmId = (int)$_POST['comment_id'];
        $cmStmt = $pdo->prepare('SELECT * FROM eureka_comments WHERE id = ? LIMIT 1');
        $cmStmt->execute([$cmId]);
        $currCm = $cmStmt->fetch();
        if (!$currCm) {
            $err = 'Comment not found.';
        } elseif (!canAccessResource($user, 'eureka', (int)$currCm['department_id'])) {
            $err = 'You cannot delete comments belonging to another department.';
        } elseif (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM eureka_comments WHERE id = ?')->execute([$cmId]);
            $pdo->prepare("DELETE FROM content_pending_revisions WHERE entity_table='eureka_comments' AND entity_id=?")->execute([$cmId]);
            logAudit($pdo, $user, 'DELETE_EUREKA_COMMENT', 'Eureka Comment', '#' . $cmId);
            $msg = 'Comment deleted.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'eureka_comments', $cmId, 'Delete Comment #' . $cmId . ' by ' . (string)$currCm['author_name'], $currCm);
            $msg = 'Comment delete request submitted for Super Admin approval.';
        }
    }
}

$cfg = getEurekaPortalConfig($pdo);

$editingPost = null;
if (!empty($_GET['edit_id'])) {
    $s = $pdo->prepare('SELECT * FROM eureka_posts WHERE id = ? LIMIT 1');
    $s->execute([(int)$_GET['edit_id']]);
    $cand = $s->fetch();
    if ($cand && canAccessResource($user, 'eureka', (int)$cand['department_id'])) {
        $editingPost = $cand;
    }
}

$allPosts = $pdo->query('SELECT * FROM eureka_posts ORDER BY is_featured DESC, sort_order ASC, id DESC')->fetchAll();
$visiblePosts = array_values(array_filter(
    $allPosts,
    static fn(array $p): bool => canAccessResource($user, 'eureka', (int)$p['department_id'])
));
$postTitleMap = [];
foreach ($allPosts as $p) {
    $postTitleMap[(int)$p['id']] = (string)$p['title'];
}

$commentFilter = (string)($_GET['cstatus'] ?? 'pending_approval');
if (!in_array($commentFilter, ['pending_approval', 'approved', 'spam', 'rejected', 'all'], true)) {
    $commentFilter = 'pending_approval';
}

$allComments = $pdo->query('SELECT * FROM eureka_comments ORDER BY id DESC LIMIT 300')->fetchAll();
$visibleComments = array_values(array_filter($allComments, static function (array $cm) use ($user, $commentFilter): bool {
    if (!canAccessResource($user, 'eureka', (int)$cm['department_id'])) {
        return false;
    }
    if ($commentFilter !== 'all' && (string)($cm['status'] ?? '') !== $commentFilter) {
        return false;
    }
    return true;
}));

$catOptions = $categoryPresets;
foreach ($visiblePosts as $vp) {
    $c = trim((string)($vp['practice_category'] ?? ''));
    if ($c !== '' && !in_array($c, $catOptions, true)) {
        $catOptions[] = $c;
    }
}

$initTagsCsv = $editingPost ? implode(', ', $decodeTags((string)($editingPost['tags_json'] ?? '[]'))) : '';
$activeTab = (string)($_GET['tab'] ?? 'posts');

$adminPageTitle = 'Eureka — Innovative Practices';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>

<div class="admin-subtabs" style="align-items:center;">
  <a href="?tab=posts" class="<?= $activeTab === 'posts' ? 'active' : '' ?>">Practice Posts (<?= count($visiblePosts) ?>)</a>
  <a href="?tab=comments" class="<?= $activeTab === 'comments' ? 'active' : '' ?>">Viewer Comments Moderation</a>
  <?php if (!$isDeptAdminOnly): ?>
    <a href="?tab=config" class="<?= $activeTab === 'config' ? 'active' : '' ?>">Eureka Portal Config</a>
  <?php endif; ?>
  <a href="<?= e(baseUrl('eureka.php')) ?>" target="_blank" class="btn-outline btn-sm" style="margin-left:auto;">Open Public Eureka Blog &rarr;</a>
</div>

<?php if (!cmsIsSuperAdmin($user)): ?>
  <div class="card" style="background:#FFFBEB;border-color:#FCD34D;margin-bottom:1.1rem;font-size:0.84rem;color:#92400E;">
    <strong>Super Admin Approval Enforced:</strong> All practice posts, edits, deletions, and comment moderation decisions are queued in <em>Pending Approvals</em> before affecting live pages.
  </div>
<?php endif; ?>

<?php if ($activeTab === 'comments'): ?>

  <div class="card" style="margin-bottom:1.1rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
    <div>
      <h2 style="margin:0 0 0.2rem;">Moderated Viewer Comments</h2>
      <p style="margin:0;font-size:0.84rem;color:#57534E;">Only approved comments appear publicly. Suspicious bots are pre-filtered via honeypot, CAPTCHA, rate limits, and spam rules.</p>
    </div>
    <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
      <?php foreach (['pending_approval' => 'Pending', 'approved' => 'Approved', 'spam' => 'Spam', 'rejected' => 'Rejected', 'all' => 'All'] as $stKey => $stLabel): ?>
        <a href="?tab=comments&cstatus=<?= e($stKey) ?>" class="btn <?= $commentFilter === $stKey ? 'btn-primary' : 'btn-outline' ?> btn-sm"><?= e($stLabel) ?></a>
      <?php endforeach; ?>
    </div>
  </div>

  <?php if (empty($visibleComments)): ?>
    <div class="card" style="text-align:center;padding:2rem;color:#57534E;">No comments in &ldquo;<?= e(str_replace('_', ' ', $commentFilter)) ?>&rdquo;.</div>
  <?php else: ?>
    <div style="display:flex;flex-direction:column;gap:0.85rem;">
      <?php foreach ($visibleComments as $cm):
          $cmId = (int)$cm['id'];
          $deptObj = $deptMap[(int)$cm['department_id']] ?? null;
      ?>
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;flex-wrap:wrap;">
            <div>
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;font-size:0.86rem;">
                <strong><?= e((string)$cm['author_name']) ?></strong>
                <?php if (!empty($cm['author_affiliation'])): ?>
                  <span style="color:var(--secondary-color);font-weight:600;">&middot; <?= e((string)$cm['author_affiliation']) ?></span>
                <?php endif; ?>
                <?= cmsModerationStatusBadge((string)($cm['status'] ?? 'pending_approval')) ?>
              </div>
              <div style="font-size:0.76rem;color:#78716C;margin-top:2px;">
                Post: <strong><?= e((string)($cm['post_title'] ?: ($postTitleMap[(int)$cm['post_id']] ?? ('#' . (int)$cm['post_id'])))) ?></strong>
                &middot; <?= e((string)($cm['department_code'] ?: ($deptObj['short_name'] ?? 'Dept'))) ?>
                &middot; <?= e(substr((string)$cm['submitted_at'], 0, 16)) ?>
              </div>
            </div>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_comment"><input type="hidden" name="comment_id" value="<?= $cmId ?>"><input type="hidden" name="next_status" value="approved"><button type="submit" class="btn-primary btn-sm">Approve</button></form>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_comment"><input type="hidden" name="comment_id" value="<?= $cmId ?>"><input type="hidden" name="next_status" value="spam"><button type="submit" class="btn-outline btn-sm">Mark Spam</button></form>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_comment"><input type="hidden" name="comment_id" value="<?= $cmId ?>"><input type="hidden" name="next_status" value="rejected"><button type="submit" class="btn-outline btn-sm">Reject</button></form>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_comment"><input type="hidden" name="comment_id" value="<?= $cmId ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
            </div>
          </div>
          <p style="margin:0.65rem 0 0;padding:0.65rem 0.85rem;background:#FAFAF9;border-radius:7px;font-size:0.88rem;line-height:1.55;color:#292524;white-space:pre-line;"><?= e((string)$cm['comment_body']) ?></p>
        </div>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>

<?php elseif ($activeTab === 'config' && !$isDeptAdminOnly): ?>

  <form method="post" class="card">
    <h2 style="margin-top:0;">Eureka Portal Configuration &amp; Anti-Spam Policy</h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_portal_config">

    <div class="grid-3" style="margin-bottom:0.65rem;">
      <label style="font-size:0.82rem;font-weight:600;">Portal Badge
        <input type="text" name="hero_badge" value="<?= e((string)$cfg['heroBadge']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Portal Title
        <input type="text" name="hero_title" required value="<?= e((string)$cfg['heroTitle']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">IQAC Coordinator Name
        <input type="text" name="coordinator_name" value="<?= e((string)$cfg['coordinatorName']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
    </div>

    <div class="grid-3" style="margin-bottom:0.65rem;">
      <label style="font-size:0.82rem;font-weight:600;">Coordinator Email
        <input type="email" name="coordinator_email" value="<?= e((string)$cfg['coordinatorEmail']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="grid-column:span 2;font-size:0.82rem;font-weight:600;">Public Comment Moderation Notice
        <input type="text" name="comment_moderation_notice" value="<?= e((string)$cfg['commentModerationNotice']) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
    </div>

    <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Portal Subtitle
      <textarea name="hero_subtitle" rows="2" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)$cfg['heroSubtitle']) ?></textarea>
    </label>

    <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.75rem;">Department Submission &amp; Verification Guidelines
      <textarea name="submission_guidelines" rows="2" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)$cfg['submissionGuidelines']) ?></textarea>
    </label>

    <div style="display:flex;gap:1.5rem;flex-wrap:wrap;margin-bottom:0.85rem;font-size:0.84rem;font-weight:600;">
      <label><input type="checkbox" name="allow_public_comments" value="1" <?= !empty($cfg['allowPublicComments']) ? 'checked' : '' ?>> Allow Viewer Comments (Moderated)</label>
      <label><input type="checkbox" name="require_captcha_on_comments" value="1" <?= !empty($cfg['requireCaptchaOnComments']) ? 'checked' : '' ?>> Require CAPTCHA on Every Comment</label>
    </div>

    <button type="submit" class="btn-primary">Save Eureka Configuration</button>
  </form>

<?php else: ?>

  <form method="post" enctype="multipart/form-data" class="card" style="margin-bottom:1.25rem;">
    <h2 style="margin-top:0;"><?= $editingPost ? 'Edit Innovative Practice #' . (int)$editingPost['id'] : 'Publish New Department Innovative Practice' ?></h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_post">
    <input type="hidden" name="edit_id" value="<?= (int)($editingPost['id'] ?? 0) ?>">

    <div class="grid-3" style="margin-bottom:0.65rem;">
      <label style="grid-column:span 2;font-size:0.82rem;font-weight:600;">Practice Title *
        <input type="text" name="title" required placeholder="e.g. Peer-Assisted Micro-Capstone Sprints in Core Labs" value="<?= e((string)($editingPost['title'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Department (Scoped) *
        <select name="department_id" required style="width:100%;padding:0.45rem;margin-top:3px;">
          <?php foreach ($accessibleDepartments as $d): ?>
            <option value="<?= (int)$d['id'] ?>" <?= ((int)($editingPost['department_id'] ?? ($accessibleDepartments[0]['id'] ?? 0))) === (int)$d['id'] ? 'selected' : '' ?>><?= e((string)$d['name']) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
    </div>

    <div class="grid-3" style="margin-bottom:0.65rem;">
      <label style="font-size:0.82rem;font-weight:600;">Practice Domain (Custom Enabled) *
        <select name="practice_category" data-custom-select="1" style="width:100%;padding:0.45rem;margin-top:3px;">
          <?php foreach ($catOptions as $co): ?>
            <option value="<?= e($co) ?>" <?= ($editingPost['practice_category'] ?? $catOptions[0]) === $co ? 'selected' : '' ?>><?= e($co) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Academic Year
        <input type="text" name="academic_year" value="<?= e((string)($editingPost['academic_year'] ?? '2025-26')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Published Date *
        <input type="date" name="published_date" required value="<?= e((string)($editingPost['published_date'] ?? gmdate('Y-m-d'))) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Contributor Name
        <input type="text" name="author_name" value="<?= e((string)($editingPost['author_name'] ?? ($user['full_name'] ?? 'Department Coordinator'))) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">Designation
        <input type="text" name="author_designation" value="<?= e((string)($editingPost['author_designation'] ?? 'Department Innovation Coordinator')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
      <label style="font-size:0.82rem;font-weight:600;">URL Slug (auto if blank)
        <input type="text" name="slug" value="<?= e((string)($editingPost['slug'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
      </label>
    </div>

    <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Executive Summary / Practice Snapshot *
      <textarea name="summary" rows="2" required placeholder="Brief summary displayed on Eureka practice cards..." style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)($editingPost['summary'] ?? '')) ?></textarea>
    </label>

    <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Challenge / Problem Statement Addressed
      <textarea name="problem_statement" rows="2" placeholder="What classroom, lab, or community gap did this practice solve?" style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)($editingPost['problem_statement'] ?? '')) ?></textarea>
    </label>

    <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Implementation Methodology &amp; Practice Details (HTML / Paragraphs) *
      <textarea name="body_html" rows="7" required placeholder="<p>Describe step-by-step execution, tools, and faculty/student involvement...</p>" style="width:100%;padding:0.55rem;margin-top:3px;font-family:inherit;"><?= e((string)($editingPost['body_html'] ?? '')) ?></textarea>
    </label>

    <label style="display:block;font-size:0.82rem;font-weight:600;margin-bottom:0.65rem;">Measurable Outcomes &amp; Student Impact
      <textarea name="outcomes_and_impact" rows="2" placeholder="Quantified attainment improvements, projects delivered, patents, or feedback metrics..." style="width:100%;padding:0.45rem;margin-top:3px;"><?= e((string)($editingPost['outcomes_and_impact'] ?? '')) ?></textarea>
    </label>

    <div style="padding:0.85rem;background:#FAFAF9;border:1px solid var(--border-color);border-radius:8px;margin-bottom:0.75rem;">
      <strong style="display:block;font-size:0.84rem;margin-bottom:0.5rem;">Visual Media &amp; Best-Practice Toolkit</strong>
      <div class="grid-3">
        <label style="font-size:0.82rem;font-weight:600;">Upload Cover Image
          <input type="file" name="cover_image_file" accept=".jpg,.jpeg,.png,.webp" style="width:100%;margin-top:3px;">
        </label>
        <label style="font-size:0.82rem;font-weight:600;">Cover Image URL
          <input type="text" name="cover_image_url" placeholder="assets/images/... or uploads/..." value="<?= e((string)($editingPost['cover_image_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
        </label>
        <label style="font-size:0.82rem;font-weight:600;">Keywords / Tags (CSV)
          <input type="text" name="tags_csv" placeholder="OBE, Flipped Classroom, Clean Tech" value="<?= e($initTagsCsv) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
        </label>
        <label style="font-size:0.82rem;font-weight:600;">Upload Rubric / Toolkit PDF
          <input type="file" name="attachment_file" accept=".pdf,.doc,.docx,.jpg,.png" style="width:100%;margin-top:3px;">
        </label>
        <label style="font-size:0.82rem;font-weight:600;">Toolkit or Google Drive Link
          <input type="text" name="attachment_url" value="<?= e((string)($editingPost['attachment_url'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
        </label>
        <label style="font-size:0.82rem;font-weight:600;">Toolkit Button Label
          <input type="text" name="attachment_label" value="<?= e((string)($editingPost['attachment_label'] ?? '')) ?>" style="width:100%;padding:0.45rem;margin-top:3px;">
        </label>
      </div>
    </div>

    <div style="display:flex;gap:1.25rem;flex-wrap:wrap;margin-bottom:0.75rem;font-size:0.84rem;font-weight:600;">
      <label><input type="checkbox" name="is_published" value="1" <?= (!isset($editingPost['is_published']) || !empty($editingPost['is_published'])) ? 'checked' : '' ?>> Published (Visible)</label>
      <label><input type="checkbox" name="is_featured" value="1" <?= !empty($editingPost['is_featured']) ? 'checked' : '' ?>> Featured Practice</label>
      <label><input type="checkbox" name="allow_comments" value="1" <?= (!isset($editingPost) || !array_key_exists('allow_comments', (array)$editingPost) || !empty($editingPost['allow_comments'])) ? 'checked' : '' ?>> Allow Viewer Comments</label>
      <label><input type="checkbox" name="is_shareable" value="1" <?= (!isset($editingPost) || !array_key_exists('is_shareable', (array)$editingPost) || !empty($editingPost['is_shareable'])) ? 'checked' : '' ?>> Enable Social Share</label>
    </div>

    <div style="display:flex;gap:0.6rem;">
      <button type="submit" class="btn-primary">
        <?= $editingPost ? (cmsIsSuperAdmin($user) ? 'Update Practice Post' : 'Submit Update for Approval') : (cmsIsSuperAdmin($user) ? 'Publish Practice Post' : 'Submit Practice for Approval') ?>
      </button>
      <?php if ($editingPost): ?><a href="manage_eureka.php" class="btn-outline">Cancel Editing</a><?php endif; ?>
    </div>
  </form>

  <div class="card">
    <h2 style="margin-top:0;">Department Innovative Practices (<?= count($visiblePosts) ?>)</h2>
    <?php foreach ($visiblePosts as $vp):
        $deptObj = $deptMap[(int)$vp['department_id']] ?? null;
    ?>
      <div class="admin-list-row">
        <div style="display:flex;align-items:center;gap:0.75rem;min-width:0;">
          <?php if (!empty($vp['cover_image_url'])): ?>
            <img src="<?= e(mediaUrl((string)$vp['cover_image_url'])) ?>" alt="<?= e((string)$vp['title']) ?>" referrerpolicy="no-referrer" style="width:68px;height:48px;object-fit:cover;border-radius:6px;border:1px solid #D6D3D1;flex-shrink:0;">
          <?php endif; ?>
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
              <strong style="color:var(--secondary-color);"><?= e((string)($deptObj['short_name'] ?? $vp['department_code'] ?? 'Dept')) ?></strong>
              <strong><?= e((string)$vp['title']) ?></strong>
              <?= cmsModerationStatusBadge((string)($vp['moderation_status'] ?? 'published')) ?>
            </div>
            <div style="font-size:0.78rem;color:#78716C;margin-top:2px;">
              <?= e((string)$vp['practice_category']) ?> &middot; <?= e((string)$vp['published_date']) ?>
              &middot; By <?= e((string)$vp['author_name']) ?>
              &middot; <?= !empty($vp['is_published']) ? 'Published' : 'Hidden' ?>
            </div>
          </div>
        </div>
        <div style="display:flex;gap:0.4rem;flex-shrink:0;flex-wrap:wrap;">
          <?php if (!$isDeptAdminOnly): ?>
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_post"><input type="hidden" name="id" value="<?= (int)$vp['id'] ?>"><button type="submit" name="dir" value="up" class="btn-outline btn-sm">&uarr;</button><button type="submit" name="dir" value="down" class="btn-outline btn-sm">&darr;</button></form>
          <?php endif; ?>
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="toggle_publish"><input type="hidden" name="id" value="<?= (int)$vp['id'] ?>"><button type="submit" class="btn-outline btn-sm"><?= !empty($vp['is_published']) ? 'Hide' : 'Publish' ?></button></form>
          <a href="?edit_id=<?= (int)$vp['id'] ?>" class="btn-primary btn-sm">Edit</a>
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_post"><input type="hidden" name="id" value="<?= (int)$vp['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<?php endif; ?>

<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>
