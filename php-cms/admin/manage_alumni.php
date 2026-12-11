<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/backup_helper.php';

$user = requireRoleAccess('alumni');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$subTab = $_GET['sub'] ?? 'profiles';
if (!in_array($subTab, ['profiles', 'achievers', 'jobs', 'events', 'pledges', 'discussions', 'settings'], true)) {
    $subTab = 'profiles';
}

$msg = '';
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = $_POST['action'] ?? '';
    $isSuper = cmsIsSuperAdmin($user);

    if ($action === 'move_alumni') {
        $tbl = $_POST['table'] ?? '';
        $id = (int)($_POST['id'] ?? 0);
        $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
        if (in_array($tbl, ['alumni_profiles', 'alumni_jobs', 'alumni_events', 'alumni_achievers'], true)) {
            if ($isSuper) {
                if (swapSortOrder($pdo, $tbl, $id, $dir)) {
                    $msg = 'Display order updated.';
                }
            } else {
                cmsQueueCollectionSwapRevision($pdo, $user, $tbl, $id, $dir, "Reorder $tbl #$id", null, null, 'id ASC');
                $msg = 'Display order change submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'save_profile') {
        $subTab = 'profiles';
        $editId = (int)($_POST['edit_id'] ?? 0);
        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = trim((string)($_POST['email'] ?? ''));
        $phone = trim((string)($_POST['phone'] ?? ''));
        $gradYear = (int)($_POST['graduation_year'] ?? 2020);
        $deptCode = strtoupper(trim((string)($_POST['department_code'] ?? 'CSE')));
        $deptName = trim((string)($_POST['department_name'] ?? $deptCode));
        $degree = trim((string)($_POST['degree'] ?? 'B.Tech'));
        $company = trim((string)($_POST['current_company'] ?? ''));
        $designation = trim((string)($_POST['designation'] ?? ''));
        $location = trim((string)($_POST['location'] ?? ''));
        $chapter = trim((string)($_POST['chapter'] ?? 'Pandharpur Home Chapter')) ?: 'Pandharpur Home Chapter';
        $linkedin = trim((string)($_POST['linkedin_url'] ?? ''));
        $bio = trim((string)($_POST['bio'] ?? ''));
        $status = in_array($_POST['status'] ?? 'approved', ['approved', 'pending', 'rejected'], true) ? $_POST['status'] : 'approved';
        $mentor = isset($_POST['open_to_mentorship']) ? 1 : 0;
        $featured = isset($_POST['is_featured']) ? 1 : 0;
        $portalPw = trim((string)($_POST['portal_password'] ?? ''));
        $photoUrl = trim((string)($_POST['existing_photo_url'] ?? 'assets/images/principal.jpg')) ?: 'assets/images/principal.jpg';

        if (!empty($_FILES['photo']['name'])) {
            $up = handleCmsUpload($pdo, $_FILES['photo'], __DIR__ . '/../uploads', 'photo');
            if (!$up['ok']) {
                $err = $up['error'];
            } else {
                $photoUrl = $up['file_url'];
            }
        }

        if ($err === '') {
            if ($fullName === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $err = 'Full name and valid email are required.';
            } elseif ($portalPw !== '' && strlen($portalPw) < 6) {
                $err = 'Alumni portal password must be at least 6 characters.';
            } elseif ($editId > 0) {
                $profPayload = [
                    'full_name'          => $fullName,
                    'email'              => $email,
                    'phone'              => $phone !== '' ? $phone : null,
                    'graduation_year'    => $gradYear,
                    'department_code'    => $deptCode,
                    'department_name'    => $deptName,
                    'degree'             => $degree,
                    'current_company'    => $company !== '' ? $company : null,
                    'designation'        => $designation !== '' ? $designation : null,
                    'location'           => $location !== '' ? $location : null,
                    'chapter'            => $chapter,
                    'linkedin_url'       => $linkedin !== '' ? $linkedin : null,
                    'photo_url'          => $photoUrl,
                    'bio'                => $bio !== '' ? $bio : null,
                    'open_to_mentorship' => $mentor,
                    'is_featured'        => $featured,
                    'status'             => $status,
                ];
                if ($portalPw !== '') {
                    $profPayload['password_hash'] = password_hash($portalPw, PASSWORD_DEFAULT);
                }
                if ($isSuper) {
                    $pdo->prepare(
                        'UPDATE alumni_profiles SET full_name=?, email=?, phone=?, graduation_year=?, department_code=?, department_name=?, degree=?, current_company=?, designation=?, location=?, chapter=?, linkedin_url=?, photo_url=?, bio=?, open_to_mentorship=?, is_featured=?, status=? WHERE id=?'
                    )->execute([
                        $fullName, $email, $profPayload['phone'], $gradYear, $deptCode, $deptName, $degree,
                        $profPayload['current_company'], $profPayload['designation'],
                        $profPayload['location'], $chapter, $profPayload['linkedin_url'],
                        $photoUrl, $profPayload['bio'], $mentor, $featured, $status, $editId,
                    ]);
                    if ($portalPw !== '') {
                        $pdo->prepare('UPDATE alumni_profiles SET password_hash = ? WHERE id = ?')
                            ->execute([$profPayload['password_hash'], $editId]);
                    }
                    logAudit($pdo, $user, 'UPDATE_ALUMNI_PROFILE', 'AlumniProfile', $fullName);
                    $msg = 'Alumni profile updated: ' . $fullName;
                } else {
                    $stCur = $pdo->prepare('SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1');
                    $stCur->execute([$editId]);
                    $cur = $stCur->fetch() ?: [];
                    unset($cur['password_hash']);
                    cmsQueuePendingUpdate($pdo, $user, 'alumni_profiles', $editId, $fullName, $cur, $profPayload);
                    $msg = 'Alumni profile update for "' . $fullName . '" submitted for Super Admin approval.';
                }
            } else {
                $nextSort = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order),0) FROM alumni_profiles')->fetchColumn()) + 1;
                $pwHash = password_hash($portalPw !== '' ? $portalPw : 'Alumni@123', PASSWORD_DEFAULT);
                $profPayload = [
                    'full_name'          => $fullName,
                    'email'              => $email,
                    'password_hash'      => $pwHash,
                    'phone'              => $phone !== '' ? $phone : null,
                    'graduation_year'    => $gradYear,
                    'department_code'    => $deptCode,
                    'department_name'    => $deptName,
                    'degree'             => $degree,
                    'current_company'    => $company !== '' ? $company : null,
                    'designation'        => $designation !== '' ? $designation : null,
                    'location'           => $location !== '' ? $location : null,
                    'chapter'            => $chapter,
                    'linkedin_url'       => $linkedin !== '' ? $linkedin : null,
                    'photo_url'          => $photoUrl,
                    'bio'                => $bio !== '' ? $bio : null,
                    'open_to_mentorship' => $mentor,
                    'is_featured'        => $featured,
                    'status'             => $status,
                    'sort_order'         => $nextSort,
                    'registered_at'      => date('Y-m-d'),
                ];
                if ($isSuper) {
                    $pdo->prepare(
                        'INSERT INTO alumni_profiles (full_name, email, password_hash, phone, graduation_year, department_code, department_name, degree, current_company, designation, location, chapter, linkedin_url, photo_url, bio, open_to_mentorship, is_featured, status, sort_order, registered_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURDATE())'
                    )->execute([
                        $fullName, $email, $pwHash, $profPayload['phone'], $gradYear, $deptCode, $deptName, $degree,
                        $profPayload['current_company'], $profPayload['designation'],
                        $profPayload['location'], $chapter, $profPayload['linkedin_url'],
                        $photoUrl, $profPayload['bio'], $mentor, $featured, $status, $nextSort,
                    ]);
                    logAudit($pdo, $user, 'CREATE_ALUMNI_PROFILE', 'AlumniProfile', $fullName);
                    $msg = 'Alumni profile added: ' . $fullName;
                } else {
                    cmsQueueDeferredCreate($pdo, $user, 'alumni_profiles', $fullName, $profPayload);
                    $msg = 'New alumni profile "' . $fullName . '" submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'set_profile_status') {
        $subTab = 'profiles';
        $id = (int)($_POST['id'] ?? 0);
        $st = in_array($_POST['status'] ?? '', ['approved', 'pending', 'rejected'], true) ? $_POST['status'] : 'approved';
        if ($isSuper) {
            $pdo->prepare('UPDATE alumni_profiles SET status = ? WHERE id = ?')->execute([$st, $id]);
            logAudit($pdo, $user, 'MODERATE_ALUMNI_PROFILE', 'AlumniProfile', "#$id -> $st");
            $msg = "Alumni profile #$id marked as $st.";
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                unset($cur['password_hash']);
                cmsQueuePendingUpdate($pdo, $user, 'alumni_profiles', $id, (string)($cur['full_name'] ?? "Alumni #$id"), $cur, ['status' => $st]);
                $msg = "Alumni profile status change (#$id -> $st) submitted for Super Admin approval.";
            }
        }
    } elseif ($action === 'delete_profile') {
        $subTab = 'profiles';
        $id = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_profiles WHERE id = ?')->execute([$id]);
            logAudit($pdo, $user, 'DELETE_ALUMNI_PROFILE', 'AlumniProfile', "#$id");
            $msg = 'Alumni profile deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                unset($cur['password_hash']);
                cmsQueuePendingDelete($pdo, $user, 'alumni_profiles', $id, (string)($cur['full_name'] ?? "Alumni #$id"), $cur);
                $msg = 'Alumni profile deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'save_job') {
        $subTab = 'jobs';
        $editId = (int)($_POST['edit_job_id'] ?? 0);
        $title = trim((string)($_POST['title'] ?? ''));
        $company = trim((string)($_POST['company'] ?? ''));
        $location = trim((string)($_POST['location'] ?? ''));
        $jobType = mb_substr(trim((string)($_POST['job_type'] ?? 'Full-Time')) ?: 'Full-Time', 0, 80);
        $deptFocus = strtoupper(trim((string)($_POST['department_focus'] ?? 'ALL'))) ?: 'ALL';
        $expRange = trim((string)($_POST['experience_range'] ?? '0-2 Years')) ?: '0-2 Years';
        $comp = trim((string)($_POST['compensation'] ?? ''));
        $desc = trim((string)($_POST['description'] ?? ''));
        $applyTarget = trim((string)($_POST['apply_url_or_email'] ?? ''));
        $posterName = trim((string)($_POST['posted_by_alumni_name'] ?? 'Alumni Cell'));
        $posterBatch = trim((string)($_POST['posted_by_batch'] ?? 'Official'));
        $deadline = trim((string)($_POST['deadline_date'] ?? ''));
        $status = in_array($_POST['status'] ?? 'open', ['open', 'pending', 'closed'], true) ? $_POST['status'] : 'open';

        $jobPayload = [
            'title'                 => $title,
            'company'               => $company,
            'location'              => $location,
            'job_type'              => $jobType,
            'department_focus'      => $deptFocus,
            'experience_range'      => $expRange,
            'compensation'          => $comp !== '' ? $comp : null,
            'description'           => $desc,
            'apply_url_or_email'    => $applyTarget,
            'posted_by_alumni_name' => $posterName,
            'posted_by_batch'       => $posterBatch,
            'deadline_date'         => $deadline !== '' ? $deadline : null,
            'status'                => $status,
        ];

        if ($title === '' || $company === '') {
            $err = 'Job title and company are required.';
        } elseif ($editId > 0) {
            if ($isSuper) {
                $pdo->prepare(
                    'UPDATE alumni_jobs SET title=?, company=?, location=?, job_type=?, department_focus=?, experience_range=?, compensation=?, description=?, apply_url_or_email=?, posted_by_alumni_name=?, posted_by_batch=?, deadline_date=?, status=? WHERE id=?'
                )->execute([
                    $title, $company, $location, $jobType, $deptFocus, $expRange, $jobPayload['compensation'],
                    $desc, $applyTarget, $posterName, $posterBatch, $jobPayload['deadline_date'], $status, $editId,
                ]);
                $msg = 'Alumni job updated: ' . $title;
            } else {
                $stCur = $pdo->prepare('SELECT * FROM alumni_jobs WHERE id = ? LIMIT 1');
                $stCur->execute([$editId]);
                $cur = $stCur->fetch() ?: [];
                cmsQueuePendingUpdate($pdo, $user, 'alumni_jobs', $editId, $title . ' (' . $company . ')', $cur, $jobPayload);
                $msg = 'Alumni job update "' . $title . '" submitted for Super Admin approval.';
            }
        } else {
            $nextSort = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order),0) FROM alumni_jobs')->fetchColumn()) + 1;
            $jobPayload['posted_at'] = date('Y-m-d');
            $jobPayload['sort_order'] = $nextSort;
            if ($isSuper) {
                $pdo->prepare(
                    'INSERT INTO alumni_jobs (title, company, location, job_type, department_focus, experience_range, compensation, description, apply_url_or_email, posted_by_alumni_name, posted_by_batch, deadline_date, status, posted_at, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,CURDATE(),?)'
                )->execute([
                    $title, $company, $location, $jobType, $deptFocus, $expRange, $jobPayload['compensation'],
                    $desc, $applyTarget, $posterName, $posterBatch, $jobPayload['deadline_date'], $status, $nextSort,
                ]);
                $msg = 'Alumni job published: ' . $title;
            } else {
                cmsQueueDeferredCreate($pdo, $user, 'alumni_jobs', $title . ' (' . $company . ')', $jobPayload);
                $msg = 'New alumni job "' . $title . '" submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'set_job_status') {
        $subTab = 'jobs';
        $id = (int)($_POST['id'] ?? 0);
        $st = in_array($_POST['status'] ?? '', ['open', 'pending', 'closed'], true) ? $_POST['status'] : 'open';
        if ($isSuper) {
            $pdo->prepare('UPDATE alumni_jobs SET status = ? WHERE id = ?')->execute([$st, $id]);
            $msg = "Job #$id marked as $st.";
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_jobs WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingUpdate($pdo, $user, 'alumni_jobs', $id, (string)($cur['title'] ?? "Job #$id"), $cur, ['status' => $st]);
                $msg = "Job #$id status change submitted for Super Admin approval.";
            }
        }
    } elseif ($action === 'delete_job') {
        $subTab = 'jobs';
        $id = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_jobs WHERE id = ?')->execute([$id]);
            $msg = 'Job posting deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_jobs WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'alumni_jobs', $id, (string)($cur['title'] ?? "Job #$id"), $cur);
                $msg = 'Job deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'save_event') {
        $subTab = 'events';
        $editId = (int)($_POST['edit_event_id'] ?? 0);
        $title = trim((string)($_POST['title'] ?? ''));
        $chapter = trim((string)($_POST['chapter'] ?? 'Pandharpur Home Chapter'));
        $eventDate = trim((string)($_POST['event_date'] ?? date('Y-m-d')));
        $venue = trim((string)($_POST['venue'] ?? ''));
        $organizer = trim((string)($_POST['organizer'] ?? 'SVERI Alumni Association'));
        $desc = trim((string)($_POST['description'] ?? ''));
        $regUrl = trim((string)($_POST['registration_url'] ?? ''));
        $rsvpCount = max(0, (int)($_POST['rsvp_count'] ?? 0));
        $isActive = isset($_POST['is_active']) ? 1 : 0;
        $bannerUrl = trim((string)($_POST['existing_banner_url'] ?? 'assets/images/convocation.jpg')) ?: 'assets/images/convocation.jpg';

        if (!empty($_FILES['slide_image']['name'])) {
            $up = handleCmsUpload($pdo, $_FILES['slide_image'], __DIR__ . '/../uploads', 'photo');
            if (!$up['ok']) {
                $err = $up['error'];
            } else {
                $bannerUrl = $up['file_url'];
            }
        }

        if ($err === '') {
            if ($title === '' || $venue === '') {
                $err = 'Event title and venue are required.';
            } elseif ($editId > 0) {
                $evPayload = [
                    'title'            => $title,
                    'chapter'          => $chapter,
                    'event_date'       => $eventDate,
                    'venue'            => $venue,
                    'organizer'        => $organizer,
                    'description'      => $desc,
                    'banner_url'       => $bannerUrl,
                    'registration_url' => $regUrl,
                    'rsvp_count'       => $rsvpCount,
                    'is_active'        => $isActive,
                ];
                if ($isSuper) {
                    $pdo->prepare(
                        'UPDATE alumni_events SET title=?, chapter=?, event_date=?, venue=?, organizer=?, description=?, banner_url=?, registration_url=?, rsvp_count=?, is_active=? WHERE id=?'
                    )->execute([$title, $chapter, $eventDate, $venue, $organizer, $desc, $bannerUrl, $regUrl, $rsvpCount, $isActive, $editId]);
                    $msg = 'Chapter event updated: ' . $title;
                } else {
                    $stCur = $pdo->prepare('SELECT * FROM alumni_events WHERE id = ? LIMIT 1');
                    $stCur->execute([$editId]);
                    $cur = $stCur->fetch() ?: [];
                    cmsQueuePendingUpdate($pdo, $user, 'alumni_events', $editId, $title, $cur, $evPayload);
                    $msg = 'Chapter event update "' . $title . '" submitted for Super Admin approval.';
                }
            } else {
                $nextSort = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order),0) FROM alumni_events')->fetchColumn()) + 1;
                $evPayload = [
                    'title'            => $title,
                    'chapter'          => $chapter,
                    'event_date'       => $eventDate,
                    'venue'            => $venue,
                    'organizer'        => $organizer,
                    'description'      => $desc,
                    'banner_url'       => $bannerUrl,
                    'registration_url' => $regUrl,
                    'rsvp_count'       => $rsvpCount,
                    'is_active'        => $isActive,
                    'sort_order'       => $nextSort,
                ];
                if ($isSuper) {
                    $pdo->prepare(
                        'INSERT INTO alumni_events (title, chapter, event_date, venue, organizer, description, banner_url, registration_url, rsvp_count, is_active, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
                    )->execute([$title, $chapter, $eventDate, $venue, $organizer, $desc, $bannerUrl, $regUrl, $rsvpCount, $isActive, $nextSort]);
                    $msg = 'Chapter event added: ' . $title;
                } else {
                    cmsQueueDeferredCreate($pdo, $user, 'alumni_events', $title, $evPayload);
                    $msg = 'New chapter event "' . $title . '" submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'delete_event') {
        $subTab = 'events';
        $id = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_events WHERE id = ?')->execute([$id]);
            $msg = 'Chapter event deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_events WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'alumni_events', $id, (string)($cur['title'] ?? "Event #$id"), $cur);
                $msg = 'Chapter event deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'save_topic') {
        $subTab = 'discussions';
        $topicId = (int)($_POST['edit_topic_id'] ?? 0);
        $title = trim((string)($_POST['topic_title'] ?? ''));
        $desc = trim((string)($_POST['topic_description'] ?? ''));
        $isActive = isset($_POST['topic_active']) ? 1 : 0;
        if ($title === '') {
            $err = 'Discussion topic title is required.';
        } elseif ($topicId > 0) {
            if ($isSuper) {
                $pdo->prepare('UPDATE alumni_discussion_topics SET title = ?, description = ?, is_active = ? WHERE id = ?')
                    ->execute([$title, $desc, $isActive, $topicId]);
                logAudit($pdo, $user, 'UPDATE_ALUMNI_TOPIC', 'AlumniTopic', $title);
                $msg = 'Discussion topic updated.';
            } else {
                $stCur = $pdo->prepare('SELECT * FROM alumni_discussion_topics WHERE id = ? LIMIT 1');
                $stCur->execute([$topicId]);
                $cur = $stCur->fetch() ?: [];
                cmsQueuePendingUpdate($pdo, $user, 'alumni_discussion_topics', $topicId, $title, $cur, [
                    'title'       => $title,
                    'description' => $desc,
                    'is_active'   => $isActive,
                ]);
                $msg = 'Discussion topic update submitted for Super Admin approval.';
            }
        } else {
            $slug = trim((string)preg_replace('/[^a-z0-9]+/', '-', strtolower($title)), '-') ?: ('topic-' . time());
            $fullSlug = $slug . '-' . substr(bin2hex(random_bytes(2)), 0, 3);
            $nextSort = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order),0) FROM alumni_discussion_topics')->fetchColumn()) + 1;
            if ($isSuper) {
                $pdo->prepare('INSERT INTO alumni_discussion_topics (slug, title, description, is_active, sort_order) VALUES (?,?,?,?,?)')
                    ->execute([$fullSlug, $title, $desc, $isActive, $nextSort]);
                logAudit($pdo, $user, 'CREATE_ALUMNI_TOPIC', 'AlumniTopic', $title);
                $msg = 'Discussion topic created: ' . $title;
            } else {
                cmsQueueDeferredCreate($pdo, $user, 'alumni_discussion_topics', $title, [
                    'slug'        => $fullSlug,
                    'title'       => $title,
                    'description' => $desc,
                    'is_active'   => $isActive,
                    'sort_order'  => $nextSort,
                ]);
                $msg = 'New discussion topic submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'toggle_topic') {
        $subTab = 'discussions';
        $tid = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('UPDATE alumni_discussion_topics SET is_active = NOT is_active WHERE id = ?')->execute([$tid]);
            $msg = 'Discussion topic visibility updated.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_discussion_topics WHERE id = ? LIMIT 1');
            $stCur->execute([$tid]);
            $cur = $stCur->fetch();
            if ($cur) {
                $nextActive = empty($cur['is_active']) ? 1 : 0;
                cmsQueuePendingUpdate($pdo, $user, 'alumni_discussion_topics', $tid, (string)($cur['title'] ?? "Topic #$tid"), $cur, ['is_active' => $nextActive]);
                $msg = 'Discussion topic visibility change submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'delete_topic') {
        $subTab = 'discussions';
        $tid = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_discussion_posts WHERE topic_id = ?')->execute([$tid]);
            $pdo->prepare('DELETE FROM alumni_discussion_topics WHERE id = ?')->execute([$tid]);
            logAudit($pdo, $user, 'DELETE_ALUMNI_TOPIC', 'AlumniTopic', "#$tid");
            $msg = 'Discussion topic deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_discussion_topics WHERE id = ? LIMIT 1');
            $stCur->execute([$tid]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'alumni_discussion_topics', $tid, (string)($cur['title'] ?? "Topic #$tid"), $cur);
                $msg = 'Discussion topic deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'moderate_post') {
        $subTab = 'discussions';
        $pid = (int)($_POST['id'] ?? 0);
        $modOp = $_POST['mod_op'] ?? '';
        if ($isSuper) {
            if ($modOp === 'approve') {
                $pdo->prepare("UPDATE alumni_discussion_posts SET status = 'approved' WHERE id = ?")->execute([$pid]);
                $msg = 'Discussion article approved.';
            } elseif ($modOp === 'reject') {
                $pdo->prepare("UPDATE alumni_discussion_posts SET status = 'rejected' WHERE id = ?")->execute([$pid]);
                $msg = 'Discussion article hidden.';
            } elseif ($modOp === 'pin') {
                $pdo->prepare('UPDATE alumni_discussion_posts SET is_pinned = NOT is_pinned WHERE id = ?')->execute([$pid]);
                $msg = 'Pin state toggled.';
            } elseif ($modOp === 'delete') {
                $pdo->prepare('DELETE FROM alumni_discussion_comments WHERE post_id = ?')->execute([$pid]);
                $pdo->prepare('DELETE FROM alumni_discussion_posts WHERE id = ?')->execute([$pid]);
                logAudit($pdo, $user, 'DELETE_ALUMNI_POST', 'AlumniDiscussion', "#$pid");
                $msg = 'Discussion article deleted.';
            }
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_discussion_posts WHERE id = ? LIMIT 1');
            $stCur->execute([$pid]);
            $cur = $stCur->fetch();
            if ($cur) {
                $pTitle = (string)($cur['title'] ?? "Post #$pid");
                if ($modOp === 'approve') {
                    cmsQueuePendingUpdate($pdo, $user, 'alumni_discussion_posts', $pid, $pTitle, $cur, ['status' => 'approved']);
                    $msg = 'Discussion article approval submitted for Super Admin approval.';
                } elseif ($modOp === 'reject') {
                    cmsQueuePendingUpdate($pdo, $user, 'alumni_discussion_posts', $pid, $pTitle, $cur, ['status' => 'rejected']);
                    $msg = 'Discussion article hide action submitted for Super Admin approval.';
                } elseif ($modOp === 'pin') {
                    $nextPin = empty($cur['is_pinned']) ? 1 : 0;
                    cmsQueuePendingUpdate($pdo, $user, 'alumni_discussion_posts', $pid, $pTitle, $cur, ['is_pinned' => $nextPin]);
                    $msg = 'Discussion article pin toggle submitted for Super Admin approval.';
                } elseif ($modOp === 'delete') {
                    cmsQueuePendingDelete($pdo, $user, 'alumni_discussion_posts', $pid, $pTitle, $cur);
                    $msg = 'Discussion article deletion submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'delete_comment') {
        $subTab = 'discussions';
        $cid = (int)($_POST['comment_id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_discussion_comments WHERE id = ?')->execute([$cid]);
            $msg = 'Reply deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_discussion_comments WHERE id = ? LIMIT 1');
            $stCur->execute([$cid]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'alumni_discussion_comments', $cid, 'Reply by ' . (string)($cur['author_name'] ?? "#$cid"), $cur);
                $msg = 'Reply deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'save_alumni_settings') {
        $subTab = 'settings';
        $newSettings = [
            'heroTitle'                 => trim((string)($_POST['hero_title'] ?? '')),
            'heroSubtitle'              => trim((string)($_POST['hero_subtitle'] ?? '')),
            'associationRegNo'          => trim((string)($_POST['assoc_reg_no'] ?? '')),
            'coordinatorName'           => trim((string)($_POST['coordinator_name'] ?? '')),
            'coordinatorEmail'          => trim((string)($_POST['coordinator_email'] ?? '')),
            'allowSelfRegistration'     => isset($_POST['allow_self_reg']),
            'allowPublicJobPosting'     => isset($_POST['allow_public_jobs']),
            'enableDiscussions'         => isset($_POST['enable_discussions']),
            'requireDiscussionApproval' => isset($_POST['require_discussion_approval']),
        ];
        if ($isSuper) {
            kvSet($pdo, 'alumni_settings', $newSettings);
            logAudit($pdo, $user, 'UPDATE_ALUMNI_SETTINGS', 'AlumniSettings', 'Portal settings saved');
            $msg = 'Alumni portal settings updated.';
        } else {
            cmsQueueKvConfigRevision($pdo, $user, 'alumni_settings', 'Alumni Portal Settings', getAlumniSettings($pdo), $newSettings);
            $msg = 'Alumni portal settings update submitted for Super Admin approval.';
        }
    } elseif ($action === 'save_achiever') {
        $subTab = 'achievers';
        $editId = (int)($_POST['edit_achiever_id'] ?? 0);
        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $batchYear = (int)($_POST['batch_year'] ?? 2016);
        $deptCode = strtoupper(trim((string)($_POST['department_code'] ?? 'CSE'))) ?: 'CSE';
        $designation = trim((string)($_POST['designation'] ?? ''));
        $org = trim((string)($_POST['organization'] ?? ''));
        $awardTitle = trim((string)($_POST['award_title'] ?? ''));
        $citation = trim((string)($_POST['citation'] ?? ''));
        $linkedin = trim((string)($_POST['linkedin_url'] ?? ''));
        $photoUrl = trim((string)($_POST['existing_photo_url'] ?? 'assets/images/principal.jpg')) ?: 'assets/images/principal.jpg';

        if (!empty($_FILES['photo']['name'])) {
            $up = handleCmsUpload($pdo, $_FILES['photo'], __DIR__ . '/../uploads', 'photo');
            if (!$up['ok']) {
                $err = $up['error'];
            } else {
                $photoUrl = $up['file_url'];
            }
        }
        if ($err === '') {
            if ($fullName === '' || $awardTitle === '') {
                $err = 'Achiever full name and award title are required.';
            } elseif ($editId > 0) {
                $achPayload = [
                    'full_name'       => $fullName,
                    'batch_year'      => $batchYear,
                    'department_code' => $deptCode,
                    'designation'     => $designation,
                    'organization'    => $org,
                    'award_title'     => $awardTitle,
                    'citation'        => $citation,
                    'photo_url'       => $photoUrl,
                    'linkedin_url'    => $linkedin ?: null,
                ];
                if ($isSuper) {
                    $pdo->prepare(
                        'UPDATE alumni_achievers SET full_name=?, batch_year=?, department_code=?, designation=?, organization=?, award_title=?, citation=?, photo_url=?, linkedin_url=? WHERE id=?'
                    )->execute([$fullName, $batchYear, $deptCode, $designation, $org, $awardTitle, $citation, $photoUrl, $linkedin ?: null, $editId]);
                    logAudit($pdo, $user, 'UPDATE_ALUMNI_ACHIEVER', 'AlumniAchiever', $fullName);
                    $msg = 'Distinguished achiever updated: ' . $fullName;
                } else {
                    $stCur = $pdo->prepare('SELECT * FROM alumni_achievers WHERE id = ? LIMIT 1');
                    $stCur->execute([$editId]);
                    $cur = $stCur->fetch() ?: [];
                    cmsQueuePendingUpdate($pdo, $user, 'alumni_achievers', $editId, $fullName, $cur, $achPayload);
                    $msg = 'Distinguished achiever update "' . $fullName . '" submitted for Super Admin approval.';
                }
            } else {
                $nextSort = ((int)$pdo->query('SELECT COALESCE(MAX(sort_order),0) FROM alumni_achievers')->fetchColumn()) + 1;
                $achPayload = [
                    'full_name'       => $fullName,
                    'batch_year'      => $batchYear,
                    'department_code' => $deptCode,
                    'designation'     => $designation,
                    'organization'    => $org,
                    'award_title'     => $awardTitle,
                    'citation'        => $citation,
                    'photo_url'       => $photoUrl,
                    'linkedin_url'    => $linkedin ?: null,
                    'sort_order'      => $nextSort,
                ];
                if ($isSuper) {
                    $pdo->prepare(
                        'INSERT INTO alumni_achievers (full_name, batch_year, department_code, designation, organization, award_title, citation, photo_url, linkedin_url, sort_order) VALUES (?,?,?,?,?,?,?,?,?,?)'
                    )->execute([$fullName, $batchYear, $deptCode, $designation, $org, $awardTitle, $citation, $photoUrl, $linkedin ?: null, $nextSort]);
                    logAudit($pdo, $user, 'CREATE_ALUMNI_ACHIEVER', 'AlumniAchiever', $fullName);
                    $msg = 'Distinguished achiever added: ' . $fullName;
                } else {
                    cmsQueueDeferredCreate($pdo, $user, 'alumni_achievers', $fullName, $achPayload);
                    $msg = 'Distinguished achiever "' . $fullName . '" submitted for Super Admin approval.';
                }
            }
        }
    } elseif ($action === 'delete_achiever') {
        $subTab = 'achievers';
        $id = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_achievers WHERE id = ?')->execute([$id]);
            logAudit($pdo, $user, 'DELETE_ALUMNI_ACHIEVER', 'AlumniAchiever', "#$id");
            $msg = 'Achiever card deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_achievers WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'alumni_achievers', $id, (string)($cur['full_name'] ?? "Achiever #$id"), $cur);
                $msg = 'Achiever deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'set_pledge_status') {
        $subTab = 'pledges';
        $id = (int)($_POST['id'] ?? 0);
        $st = in_array($_POST['status'] ?? '', ['pending', 'acknowledged', 'fulfilled'], true) ? $_POST['status'] : 'acknowledged';
        if ($isSuper) {
            $pdo->prepare('UPDATE alumni_pledges SET status = ? WHERE id = ?')->execute([$st, $id]);
            logAudit($pdo, $user, 'UPDATE_ALUMNI_PLEDGE', 'AlumniPledge', "#$id -> $st");
            $msg = "Pledge #$id marked as $st.";
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_pledges WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingUpdate($pdo, $user, 'alumni_pledges', $id, (string)($cur['full_name'] ?? "Pledge #$id"), $cur, ['status' => $st]);
                $msg = "Pledge #$id status change submitted for Super Admin approval.";
            }
        }
    } elseif ($action === 'delete_pledge') {
        $subTab = 'pledges';
        $id = (int)($_POST['id'] ?? 0);
        if ($isSuper) {
            $pdo->prepare('DELETE FROM alumni_pledges WHERE id = ?')->execute([$id]);
            logAudit($pdo, $user, 'DELETE_ALUMNI_PLEDGE', 'AlumniPledge', "#$id");
            $msg = 'Pledge record deleted.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM alumni_pledges WHERE id = ? LIMIT 1');
            $stCur->execute([$id]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'alumni_pledges', $id, (string)($cur['full_name'] ?? "Pledge #$id"), $cur);
                $msg = 'Pledge deletion submitted for Super Admin approval.';
            }
        }
    }
}

$profiles = $pdo->query('SELECT * FROM alumni_profiles ORDER BY sort_order ASC, id ASC')->fetchAll();
$jobs = $pdo->query('SELECT * FROM alumni_jobs ORDER BY sort_order ASC, id DESC')->fetchAll();
$events = $pdo->query('SELECT * FROM alumni_events ORDER BY sort_order ASC, event_date ASC')->fetchAll();
$achievers = $pdo->query('SELECT * FROM alumni_achievers ORDER BY sort_order ASC, id DESC')->fetchAll();
$pledges = $pdo->query('SELECT * FROM alumni_pledges ORDER BY id DESC')->fetchAll();
$discussionTopics = $pdo->query('SELECT * FROM alumni_discussion_topics ORDER BY sort_order ASC, id ASC')->fetchAll();
$discussionPosts = $pdo->query('SELECT * FROM alumni_discussion_posts ORDER BY is_pinned DESC, id DESC')->fetchAll();
$discussionComments = $pdo->query('SELECT * FROM alumni_discussion_comments ORDER BY id ASC')->fetchAll();
$commentsByPost = [];
foreach ($discussionComments as $dc) {
    $commentsByPost[(int)$dc['post_id']][] = $dc;
}
$departmentsList = $pdo->query('SELECT code, name FROM departments ORDER BY sort_order ASC, id ASC')->fetchAll();
$alumniSettings = getAlumniSettings($pdo);

$editAchiever = null;
if (!empty($_GET['edit_achiever'])) {
    $eaId = (int)$_GET['edit_achiever'];
    foreach ($achievers as $ac) {
        if ((int)$ac['id'] === $eaId) { $editAchiever = $ac; break; }
    }
}

$editProfile = null;
if (!empty($_GET['edit_profile'])) {
    $epId = (int)$_GET['edit_profile'];
    foreach ($profiles as $pr) {
        if ((int)$pr['id'] === $epId) { $editProfile = $pr; break; }
    }
}
$editJob = null;
if (!empty($_GET['edit_job'])) {
    $ejId = (int)$_GET['edit_job'];
    foreach ($jobs as $jb) {
        if ((int)$jb['id'] === $ejId) { $editJob = $jb; break; }
    }
}
$editEvent = null;
if (!empty($_GET['edit_event'])) {
    $eeId = (int)$_GET['edit_event'];
    foreach ($events as $ev) {
        if ((int)$ev['id'] === $eeId) { $editEvent = $ev; break; }
    }
}
$editTopic = null;
if (!empty($_GET['edit_topic'])) {
    $etId = (int)$_GET['edit_topic'];
    foreach ($discussionTopics as $tp) {
        if ((int)$tp['id'] === $etId) { $editTopic = $tp; break; }
    }
}

$pendingProfilesCount = count(array_filter($profiles, static fn($r) => ($r['status'] ?? '') === 'pending'));
$pendingJobsCount = count(array_filter($jobs, static fn($r) => ($r['status'] ?? '') === 'pending'));
$pendingPostsCount = count(array_filter($discussionPosts, static fn($r) => ($r['status'] ?? '') === 'pending'));
$pendingPledgesCount = count(array_filter($pledges, static fn($r) => ($r['status'] ?? '') === 'pending'));

$adminPageTitle = 'Alumni Network, Achievers, Pledges & Discussions';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>

<datalist id="alumni-degree-presets">
  <?php foreach (alumniDegreePresets() as $dp): ?><option value="<?= e($dp) ?>"><?php endforeach; ?>
</datalist>
<datalist id="alumni-chapter-presets">
  <?php foreach (alumniChapterPresets() as $cp): ?><option value="<?= e($cp) ?>"><?php endforeach; ?>
</datalist>
<datalist id="alumni-jobtype-presets">
  <?php foreach (alumniJobTypePresets() as $jp): ?><option value="<?= e($jp) ?>"><?php endforeach; ?>
</datalist>

<div class="admin-subtabs">
  <a href="?sub=profiles" class="admin-subtab <?= $subTab === 'profiles' ? 'is-active' : '' ?>">
    Alumni Directory &amp; Queue (<?= count($profiles) ?><?= $pendingProfilesCount > 0 ? " · {$pendingProfilesCount} Pending" : '' ?>)
  </a>
  <a href="?sub=achievers" class="admin-subtab <?= $subTab === 'achievers' ? 'is-active' : '' ?>">
    Distinguished Achievers (<?= count($achievers) ?>)
  </a>
  <a href="?sub=jobs" class="admin-subtab <?= $subTab === 'jobs' ? 'is-active' : '' ?>">
    Jobs &amp; Referrals (<?= count($jobs) ?><?= $pendingJobsCount > 0 ? " · {$pendingJobsCount} Pending" : '' ?>)
  </a>
  <a href="?sub=events" class="admin-subtab <?= $subTab === 'events' ? 'is-active' : '' ?>">
    Chapters &amp; Reunions (<?= count($events) ?>)
  </a>
  <a href="?sub=pledges" class="admin-subtab <?= $subTab === 'pledges' ? 'is-active' : '' ?>">
    Endowment Pledges (<?= count($pledges) ?><?= $pendingPledgesCount > 0 ? " · {$pendingPledgesCount} New" : '' ?>)
  </a>
  <a href="?sub=discussions" class="admin-subtab <?= $subTab === 'discussions' ? 'is-active' : '' ?>">
    Discussions &amp; Topics (<?= count($discussionPosts) ?><?= $pendingPostsCount > 0 ? " · {$pendingPostsCount} Pending" : '' ?>)
  </a>
  <a href="?sub=settings" class="admin-subtab <?= $subTab === 'settings' ? 'is-active' : '' ?>">
    Portal Settings
  </a>
</div>

<?php if ($subTab === 'profiles'): ?>
  <form method="post" enctype="multipart/form-data" class="card" style="margin-bottom:1.5rem;">
    <h2 style="margin-top:0;"><?= $editProfile ? 'Edit Alumni Profile: ' . e($editProfile['full_name']) : 'Add Verified Alumni Profile' ?></h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_profile">
    <input type="hidden" name="edit_id" value="<?= (int)($editProfile['id'] ?? 0) ?>">
    <input type="hidden" name="existing_photo_url" value="<?= e($editProfile['photo_url'] ?? 'assets/images/principal.jpg') ?>">

    <div class="grid-3" style="margin-bottom:0.75rem;">
      <label>Full Name *<input type="text" name="full_name" required value="<?= e($editProfile['full_name'] ?? '') ?>" style="width:100%;"></label>
      <label>Email *<input type="email" name="email" required value="<?= e($editProfile['email'] ?? '') ?>" style="width:100%;"></label>
      <label>Phone<input type="text" name="phone" value="<?= e($editProfile['phone'] ?? '') ?>" style="width:100%;"></label>
      <label>Graduation Year<input type="number" name="graduation_year" min="1998" max="2035" value="<?= (int)($editProfile['graduation_year'] ?? 2020) ?>" style="width:100%;"></label>
      <label>Department Code
        <select name="department_code" style="width:100%;">
          <?php foreach ($departmentsList as $dl): ?>
            <option value="<?= e($dl['code']) ?>" <?= ($editProfile['department_code'] ?? '') === $dl['code'] ? 'selected' : '' ?>><?= e($dl['code']) ?> — <?= e($dl['name']) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <label>Department Full Name<input type="text" name="department_name" value="<?= e($editProfile['department_name'] ?? 'Computer Science & Engineering') ?>" style="width:100%;"></label>
      <label>Degree (Select or Type Custom)<input type="text" name="degree" list="alumni-degree-presets" value="<?= e($editProfile['degree'] ?? 'B.Tech') ?>" style="width:100%;"></label>
      <label>Current Company<input type="text" name="current_company" value="<?= e($editProfile['current_company'] ?? '') ?>" style="width:100%;"></label>
      <label>Designation<input type="text" name="designation" value="<?= e($editProfile['designation'] ?? '') ?>" style="width:100%;"></label>
      <label>Location<input type="text" name="location" value="<?= e($editProfile['location'] ?? '') ?>" style="width:100%;"></label>
      <label>Chapter (Select or Type Custom)<input type="text" name="chapter" list="alumni-chapter-presets" value="<?= e($editProfile['chapter'] ?? 'Pune Chapter') ?>" style="width:100%;"></label>
      <label>Status
        <select name="status" style="width:100%;">
          <?php foreach (['approved', 'pending', 'rejected'] as $st): ?>
            <option value="<?= $st ?>" <?= ($editProfile['status'] ?? 'approved') === $st ? 'selected' : '' ?>><?= ucfirst($st) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <label>LinkedIn URL<input type="url" name="linkedin_url" value="<?= e($editProfile['linkedin_url'] ?? '') ?>" style="width:100%;"></label>
      <label><?= $editProfile ? 'Reset Portal Password (Optional)' : 'Portal Login Password (Default: Alumni@123)' ?><input type="password" name="portal_password" minlength="6" placeholder="Min 6 characters" style="width:100%;"></label>
      <label>Profile Photo (1:1 Auto-Crop)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" data-aspect="1:1" style="display:block;margin-top:4px;"></label>
    </div>
    <label style="display:block;margin-bottom:0.75rem;">Bio
      <textarea name="bio" rows="2" style="width:100%;"><?= e($editProfile['bio'] ?? '') ?></textarea>
    </label>
    <div style="display:flex;gap:1.25rem;flex-wrap:wrap;align-items:center;margin-bottom:0.85rem;">
      <label><input type="checkbox" name="open_to_mentorship" <?= !isset($editProfile) || !empty($editProfile['open_to_mentorship']) ? 'checked' : '' ?>> Open to Mentorship</label>
      <label><input type="checkbox" name="is_featured" <?= !empty($editProfile['is_featured']) ? 'checked' : '' ?>> Featured Alumni</label>
    </div>
    <div style="display:flex;gap:0.5rem;">
      <button type="submit" class="btn-primary"><?= $editProfile ? 'Update Profile' : 'Save Alumni Profile' ?></button>
      <?php if ($editProfile): ?><a href="?sub=profiles" class="btn-outline">Cancel</a><?php endif; ?>
    </div>
  </form>

  <div class="card">
    <h2 style="margin-top:0;">Alumni Directory &amp; Approval Queue (<?= count($profiles) ?>)</h2>
    <?php foreach ($profiles as $idx => $p):
      $st = $p['status'] ?? 'pending';
      $badgeCls = $st === 'approved' ? 'badge-ok' : ($st === 'pending' ? 'badge-warn' : 'badge-err');
    ?>
      <div class="admin-list-row">
        <div style="display:flex;gap:0.85rem;align-items:center;flex:1;min-width:240px;">
          <img src="<?= e(mediaUrl($p['photo_url'] ?? '', 'assets/images/principal.jpg')) ?>" alt="" style="width:46px;height:46px;border-radius:10px;object-fit:cover;">
          <div>
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
              <strong>#<?= (int)$idx + 1 ?> · <?= e($p['full_name']) ?></strong>
              <span class="badge <?= $badgeCls ?>"><?= strtoupper(e($st)) ?></span>
              <?php if (!empty($p['is_featured'])): ?><span class="badge badge-warn">Featured</span><?php endif; ?>
            </div>
            <div style="font-size:0.78rem;color:#57534E;">
              <?= e($p['department_code']) ?> <?= (int)$p['graduation_year'] ?> · <?= e($p['designation'] ?: $p['degree']) ?> <?= !empty($p['current_company']) ? '@ ' . e($p['current_company']) : '' ?> · <?= e($p['chapter']) ?>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:0.35rem;align-items:center;">
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_alumni"><input type="hidden" name="table" value="alumni_profiles"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><input type="hidden" name="dir" value="up"><button type="submit" class="btn-outline btn-sm">&uarr;</button></form>
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_alumni"><input type="hidden" name="table" value="alumni_profiles"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><input type="hidden" name="dir" value="down"><button type="submit" class="btn-outline btn-sm">&darr;</button></form>
          <?php if ($st !== 'approved'): ?>
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_profile_status"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><input type="hidden" name="status" value="approved"><button type="submit" class="btn-primary btn-sm">Approve</button></form>
          <?php endif; ?>
          <?php if ($st !== 'rejected'): ?>
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_profile_status"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><input type="hidden" name="status" value="rejected"><button type="submit" class="btn-outline btn-sm">Reject</button></form>
          <?php endif; ?>
          <a href="?sub=profiles&edit_profile=<?= (int)$p['id'] ?>" class="btn-outline btn-sm">Edit</a>
          <form method="post" style="display:inline;" onsubmit="return confirm('Delete this alumni profile?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_profile"><input type="hidden" name="id" value="<?= (int)$p['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<?php elseif ($subTab === 'jobs'): ?>
  <form method="post" class="card" style="margin-bottom:1.5rem;">
    <h2 style="margin-top:0;"><?= $editJob ? 'Edit Job Posting: ' . e($editJob['title']) : 'Add Alumni Job / Internship Referral' ?></h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_job">
    <input type="hidden" name="edit_job_id" value="<?= (int)($editJob['id'] ?? 0) ?>">
    <div class="grid-3" style="margin-bottom:0.75rem;">
      <label>Title *<input type="text" name="title" required value="<?= e($editJob['title'] ?? '') ?>" style="width:100%;"></label>
      <label>Company *<input type="text" name="company" required value="<?= e($editJob['company'] ?? '') ?>" style="width:100%;"></label>
      <label>Location *<input type="text" name="location" required value="<?= e($editJob['location'] ?? '') ?>" style="width:100%;"></label>
      <label>Job Type (Select or Type Custom)
        <input type="text" name="job_type" list="alumni-jobtype-presets" value="<?= e($editJob['job_type'] ?? 'Full-Time') ?>" style="width:100%;">
      </label>
      <label>Department Focus
        <select name="department_focus" style="width:100%;">
          <option value="ALL">ALL</option>
          <?php foreach ($departmentsList as $dl): ?><option value="<?= e($dl['code']) ?>" <?= ($editJob['department_focus'] ?? '') === $dl['code'] ? 'selected' : '' ?>><?= e($dl['code']) ?></option><?php endforeach; ?>
        </select>
      </label>
      <label>Status
        <select name="status" style="width:100%;">
          <?php foreach (['open', 'pending', 'closed'] as $jst): ?><option value="<?= $jst ?>" <?= ($editJob['status'] ?? 'open') === $jst ? 'selected' : '' ?>><?= ucfirst($jst) ?></option><?php endforeach; ?>
        </select>
      </label>
      <label>Experience Range<input type="text" name="experience_range" value="<?= e($editJob['experience_range'] ?? '0-2 Years') ?>" style="width:100%;"></label>
      <label>Compensation<input type="text" name="compensation" value="<?= e($editJob['compensation'] ?? '') ?>" style="width:100%;"></label>
      <label>Deadline<input type="date" name="deadline_date" value="<?= e($editJob['deadline_date'] ?? '') ?>" style="width:100%;"></label>
      <label>Apply URL or Email *<input type="text" name="apply_url_or_email" required value="<?= e($editJob['apply_url_or_email'] ?? '') ?>" style="width:100%;"></label>
      <label>Posted By Alumni<input type="text" name="posted_by_alumni_name" value="<?= e($editJob['posted_by_alumni_name'] ?? $user['full_name']) ?>" style="width:100%;"></label>
      <label>Batch<input type="text" name="posted_by_batch" value="<?= e($editJob['posted_by_batch'] ?? 'Alumni Cell') ?>" style="width:100%;"></label>
    </div>
    <label style="display:block;margin-bottom:0.8rem;">Description *
      <textarea name="description" rows="2" required style="width:100%;"><?= e($editJob['description'] ?? '') ?></textarea>
    </label>
    <div style="display:flex;gap:0.5rem;">
      <button type="submit" class="btn-primary"><?= $editJob ? 'Update Job' : 'Publish Job Posting' ?></button>
      <?php if ($editJob): ?><a href="?sub=jobs" class="btn-outline">Cancel</a><?php endif; ?>
    </div>
  </form>

  <div class="card">
    <h2 style="margin-top:0;">Job &amp; Referral Listings (<?= count($jobs) ?>)</h2>
    <?php foreach ($jobs as $j):
      $st = $j['status'] ?? 'pending';
      $badgeCls = $st === 'open' ? 'badge-ok' : ($st === 'pending' ? 'badge-warn' : 'badge-err');
    ?>
      <div class="admin-list-row">
        <div>
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
            <strong><?= e($j['title']) ?></strong>
            <span class="badge <?= $badgeCls ?>"><?= strtoupper(e($st)) ?></span>
            <span class="alumni-pill"><?= e($j['job_type']) ?> · <?= e($j['department_focus']) ?></span>
          </div>
          <div style="font-size:0.78rem;color:#57534E;"><?= e($j['company']) ?> · <?= e($j['location']) ?> · By <?= e($j['posted_by_alumni_name']) ?> (<?= e($j['posted_by_batch']) ?>)</div>
        </div>
        <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
          <?php if ($st !== 'open'): ?>
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_job_status"><input type="hidden" name="id" value="<?= (int)$j['id'] ?>"><input type="hidden" name="status" value="open"><button type="submit" class="btn-primary btn-sm">Approve / Open</button></form>
          <?php endif; ?>
          <?php if ($st !== 'closed'): ?>
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_job_status"><input type="hidden" name="id" value="<?= (int)$j['id'] ?>"><input type="hidden" name="status" value="closed"><button type="submit" class="btn-outline btn-sm">Close</button></form>
          <?php endif; ?>
          <a href="?sub=jobs&edit_job=<?= (int)$j['id'] ?>" class="btn-outline btn-sm">Edit</a>
          <form method="post" style="display:inline;" onsubmit="return confirm('Delete this job posting?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_job"><input type="hidden" name="id" value="<?= (int)$j['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<?php elseif ($subTab === 'events'): ?>
  <form method="post" enctype="multipart/form-data" class="card" style="margin-bottom:1.5rem;">
    <h2 style="margin-top:0;"><?= $editEvent ? 'Edit Chapter Event: ' . e($editEvent['title']) : 'Add Alumni Chapter Meet / Reunion' ?></h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_event">
    <input type="hidden" name="edit_event_id" value="<?= (int)($editEvent['id'] ?? 0) ?>">
    <input type="hidden" name="existing_banner_url" value="<?= e($editEvent['banner_url'] ?? 'assets/images/convocation.jpg') ?>">
    <div class="grid-3" style="margin-bottom:0.75rem;">
      <label>Event Title *<input type="text" name="title" required value="<?= e($editEvent['title'] ?? '') ?>" style="width:100%;"></label>
      <label>Chapter<input type="text" name="chapter" value="<?= e($editEvent['chapter'] ?? 'Pandharpur Home Chapter') ?>" style="width:100%;"></label>
      <label>Event Date *<input type="date" name="event_date" required value="<?= e($editEvent['event_date'] ?? date('Y-m-d')) ?>" style="width:100%;"></label>
      <label>Venue *<input type="text" name="venue" required value="<?= e($editEvent['venue'] ?? '') ?>" style="width:100%;"></label>
      <label>Organizer<input type="text" name="organizer" value="<?= e($editEvent['organizer'] ?? 'SVERI Alumni Association') ?>" style="width:100%;"></label>
      <label>RSVP Count<input type="number" name="rsvp_count" min="0" value="<?= (int)($editEvent['rsvp_count'] ?? 0) ?>" style="width:100%;"></label>
      <label>External Registration URL (Optional)<input type="url" name="registration_url" value="<?= e($editEvent['registration_url'] ?? '') ?>" style="width:100%;"></label>
      <label>Banner Image (16:9 Auto-Crop)<input type="file" name="slide_image" accept="image/jpeg,image/png,image/webp" data-aspect="16:9" style="display:block;margin-top:4px;"></label>
    </div>
    <label style="display:block;margin-bottom:0.75rem;">Description
      <textarea name="description" rows="2" style="width:100%;"><?= e($editEvent['description'] ?? '') ?></textarea>
    </label>
    <label style="display:block;margin-bottom:0.85rem;">
      <input type="checkbox" name="is_active" <?= !isset($editEvent) || !empty($editEvent['is_active']) ? 'checked' : '' ?>> Visible on Public Alumni Portal
    </label>
    <div style="display:flex;gap:0.5rem;">
      <button type="submit" class="btn-primary"><?= $editEvent ? 'Update Event' : 'Save Chapter Event' ?></button>
      <?php if ($editEvent): ?><a href="?sub=events" class="btn-outline">Cancel</a><?php endif; ?>
    </div>
  </form>

  <div class="card">
    <h2 style="margin-top:0;">Chapters &amp; Reunions (<?= count($events) ?>)</h2>
    <?php foreach ($events as $ev): ?>
      <div class="admin-list-row">
        <div style="display:flex;gap:0.85rem;align-items:center;">
          <img src="<?= e(mediaUrl($ev['banner_url'] ?? '', 'assets/images/convocation.jpg')) ?>" alt="" style="width:74px;height:44px;border-radius:6px;object-fit:cover;">
          <div>
            <strong><?= e($ev['title']) ?></strong>
            <span class="badge <?= !empty($ev['is_active']) ? 'badge-ok' : 'badge-warn' ?>"><?= !empty($ev['is_active']) ? 'Active' : 'Hidden' ?></span>
            <div style="font-size:0.78rem;color:#57534E;"><?= e($ev['chapter']) ?> · <?= e($ev['event_date']) ?> · <?= (int)$ev['rsvp_count'] ?> RSVPs</div>
          </div>
        </div>
        <div style="display:flex;gap:0.35rem;">
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_alumni"><input type="hidden" name="table" value="alumni_events"><input type="hidden" name="id" value="<?= (int)$ev['id'] ?>"><input type="hidden" name="dir" value="up"><button type="submit" class="btn-outline btn-sm">&uarr;</button></form>
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_alumni"><input type="hidden" name="table" value="alumni_events"><input type="hidden" name="id" value="<?= (int)$ev['id'] ?>"><input type="hidden" name="dir" value="down"><button type="submit" class="btn-outline btn-sm">&darr;</button></form>
          <a href="?sub=events&edit_event=<?= (int)$ev['id'] ?>" class="btn-outline btn-sm">Edit</a>
          <form method="post" style="display:inline;" onsubmit="return confirm('Delete this event?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_event"><input type="hidden" name="id" value="<?= (int)$ev['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<?php elseif ($subTab === 'achievers'): ?>
  <form method="post" enctype="multipart/form-data" class="card" style="margin-bottom:1.5rem;">
    <h2 style="margin-top:0;"><?= $editAchiever ? 'Edit Distinguished Achiever: ' . e($editAchiever['full_name']) : 'Add Distinguished Alumni Achiever' ?></h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_achiever">
    <input type="hidden" name="edit_achiever_id" value="<?= (int)($editAchiever['id'] ?? 0) ?>">
    <input type="hidden" name="existing_photo_url" value="<?= e($editAchiever['photo_url'] ?? 'assets/images/principal.jpg') ?>">
    <div class="grid-3" style="margin-bottom:0.75rem;">
      <label>Achiever Full Name *<input type="text" name="full_name" required value="<?= e($editAchiever['full_name'] ?? '') ?>" style="width:100%;"></label>
      <label>Batch Year *<input type="number" name="batch_year" min="1998" max="2035" required value="<?= (int)($editAchiever['batch_year'] ?? 2016) ?>" style="width:100%;"></label>
      <label>Department
        <select name="department_code" style="width:100%;">
          <?php foreach ($departmentsList as $dl): ?><option value="<?= e($dl['code']) ?>" <?= ($editAchiever['department_code'] ?? '') === $dl['code'] ? 'selected' : '' ?>><?= e($dl['code']) ?> — <?= e($dl['name']) ?></option><?php endforeach; ?>
        </select>
      </label>
      <label>Current Role / Title<input type="text" name="designation" value="<?= e($editAchiever['designation'] ?? '') ?>" style="width:100%;"></label>
      <label>Organization<input type="text" name="organization" value="<?= e($editAchiever['organization'] ?? '') ?>" style="width:100%;"></label>
      <label>Award / Honor Title *<input type="text" name="award_title" required value="<?= e($editAchiever['award_title'] ?? '') ?>" placeholder="Distinguished Young Engineer Alumni Award" style="width:100%;"></label>
      <label>LinkedIn URL (Optional)<input type="url" name="linkedin_url" value="<?= e($editAchiever['linkedin_url'] ?? '') ?>" style="width:100%;"></label>
      <label>Achiever Photo (1:1 Auto-Crop)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" data-aspect="1:1" style="display:block;margin-top:4px;"></label>
    </div>
    <label style="display:block;margin-bottom:0.75rem;">Achievement Citation
      <textarea name="citation" rows="2" style="width:100%;"><?= e($editAchiever['citation'] ?? '') ?></textarea>
    </label>
    <div style="display:flex;gap:0.5rem;">
      <button type="submit" class="btn-primary"><?= $editAchiever ? 'Update Achiever Card' : 'Add Achiever Card' ?></button>
      <?php if ($editAchiever): ?><a href="?sub=achievers" class="btn-outline">Cancel</a><?php endif; ?>
    </div>
  </form>

  <div class="card">
    <h2 style="margin-top:0;">Distinguished Achievers Hall of Pride (<?= count($achievers) ?>)</h2>
    <?php foreach ($achievers as $ach): ?>
      <div class="admin-list-row">
        <div style="display:flex;gap:0.85rem;align-items:center;flex:1;min-width:240px;">
          <img src="<?= e(mediaUrl($ach['photo_url'] ?? '', 'assets/images/principal.jpg')) ?>" alt="" style="width:48px;height:48px;border-radius:10px;object-fit:cover;">
          <div>
            <strong><?= e($ach['full_name']) ?> (<?= (int)$ach['batch_year'] ?> <?= e($ach['department_code']) ?>)</strong>
            <div style="font-size:0.78rem;font-weight:700;color:#B45309;"><?= e($ach['award_title']) ?></div>
            <div style="font-size:0.78rem;color:#57534E;"><?= e($ach['designation'] ?: '') ?><?= !empty($ach['organization']) ? ' · ' . e($ach['organization']) : '' ?></div>
          </div>
        </div>
        <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_alumni"><input type="hidden" name="table" value="alumni_achievers"><input type="hidden" name="id" value="<?= (int)$ach['id'] ?>"><input type="hidden" name="dir" value="up"><button type="submit" class="btn-outline btn-sm">&uarr;</button></form>
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_alumni"><input type="hidden" name="table" value="alumni_achievers"><input type="hidden" name="id" value="<?= (int)$ach['id'] ?>"><input type="hidden" name="dir" value="down"><button type="submit" class="btn-outline btn-sm">&darr;</button></form>
          <a href="?sub=achievers&edit_achiever=<?= (int)$ach['id'] ?>" class="btn-outline btn-sm">Edit</a>
          <form method="post" style="display:inline;" onsubmit="return confirm('Delete this achiever card?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_achiever"><input type="hidden" name="id" value="<?= (int)$ach['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
        </div>
      </div>
    <?php endforeach; ?>
    <?php if (empty($achievers)): ?><p style="color:var(--text-muted);margin:0;">No achiever cards added yet.</p><?php endif; ?>
  </div>

<?php elseif ($subTab === 'pledges'): ?>
  <div class="card">
    <h2 style="margin-top:0;">Alumni Endowment &amp; Lab Support Pledges (<?= count($pledges) ?>)</h2>
    <?php if (empty($pledges)): ?>
      <p style="color:var(--text-muted);margin:0;">No alumni pledges received yet.</p>
    <?php else: ?>
      <?php foreach ($pledges as $pl):
        $pst = $pl['status'] ?? 'pending';
        $pBadge = $pst === 'fulfilled' ? 'badge-ok' : ($pst === 'acknowledged' ? 'badge-warn' : 'badge-err');
      ?>
        <div class="admin-list-row">
          <div style="flex:1;min-width:250px;">
            <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
              <strong><?= e($pl['full_name']) ?> (<?= (int)$pl['batch_year'] ?> <?= e($pl['department_code']) ?>)</strong>
              <span class="badge <?= $pBadge ?>"><?= strtoupper(e($pst)) ?></span>
              <span class="alumni-pill"><?= e($pl['pledge_type']) ?></span>
            </div>
            <div style="font-size:0.84rem;font-weight:700;margin-top:3px;"><?= e($pl['amount_or_support']) ?></div>
            <div style="font-size:0.78rem;color:#57534E;"><?= e($pl['email']) ?><?= !empty($pl['phone']) ? ' · ' . e($pl['phone']) : '' ?> · Submitted <?= e($pl['submitted_at']) ?></div>
            <?php if (!empty($pl['message'])): ?><div style="font-size:0.8rem;color:#44403C;margin-top:4px;"><?= e($pl['message']) ?></div><?php endif; ?>
          </div>
          <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
            <?php if ($pst !== 'acknowledged'): ?>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_pledge_status"><input type="hidden" name="id" value="<?= (int)$pl['id'] ?>"><input type="hidden" name="status" value="acknowledged"><button type="submit" class="btn-primary btn-sm">Acknowledge</button></form>
            <?php endif; ?>
            <?php if ($pst !== 'fulfilled'): ?>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_pledge_status"><input type="hidden" name="id" value="<?= (int)$pl['id'] ?>"><input type="hidden" name="status" value="fulfilled"><button type="submit" class="btn-outline btn-sm">Mark Fulfilled</button></form>
            <?php endif; ?>
            <form method="post" style="display:inline;" onsubmit="return confirm('Delete this pledge record?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_pledge"><input type="hidden" name="id" value="<?= (int)$pl['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
          </div>
        </div>
      <?php endforeach; ?>
    <?php endif; ?>
  </div>

<?php elseif ($subTab === 'discussions'): ?>
  <div class="grid-2" style="margin-bottom:1.5rem;align-items:start;">
    <form method="post" class="card">
      <h2 style="margin-top:0;"><?= $editTopic ? 'Edit Discussion Topic' : 'Create Discussion Topic' ?></h2>
      <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
      <input type="hidden" name="action" value="save_topic">
      <input type="hidden" name="edit_topic_id" value="<?= (int)($editTopic['id'] ?? 0) ?>">
      <label style="display:block;margin-bottom:0.65rem;">Topic Title *
        <input type="text" name="topic_title" required value="<?= e($editTopic['title'] ?? '') ?>" placeholder="e.g., AI &amp; Cloud System Design" style="width:100%;">
      </label>
      <label style="display:block;margin-bottom:0.65rem;">Description &amp; Guidelines
        <textarea name="topic_description" rows="2" style="width:100%;"><?= e($editTopic['description'] ?? '') ?></textarea>
      </label>
      <label style="display:block;margin-bottom:0.8rem;">
        <input type="checkbox" name="topic_active" <?= !isset($editTopic) || !empty($editTopic['is_active']) ? 'checked' : '' ?>> Active (Visible to Logged-In Alumni)
      </label>
      <div style="display:flex;gap:0.5rem;">
        <button type="submit" class="btn-primary"><?= $editTopic ? 'Update Topic' : 'Add Discussion Topic' ?></button>
        <?php if ($editTopic): ?><a href="?sub=discussions" class="btn-outline">Cancel</a><?php endif; ?>
      </div>
    </form>

    <div class="card">
      <h2 style="margin-top:0;">Discussion Topics (<?= count($discussionTopics) ?>)</h2>
      <?php foreach ($discussionTopics as $tp): ?>
        <div class="admin-list-row">
          <div>
            <strong><?= e($tp['title']) ?></strong>
            <span class="badge <?= !empty($tp['is_active']) ? 'badge-ok' : 'badge-warn' ?>"><?= !empty($tp['is_active']) ? 'Active' : 'Hidden' ?></span>
            <?php if (!empty($tp['description'])): ?><div style="font-size:0.78rem;color:#57534E;"><?= e($tp['description']) ?></div><?php endif; ?>
          </div>
          <div style="display:flex;gap:0.35rem;">
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="toggle_topic"><input type="hidden" name="id" value="<?= (int)$tp['id'] ?>"><button type="submit" class="btn-outline btn-sm"><?= !empty($tp['is_active']) ? 'Hide' : 'Show' ?></button></form>
            <a href="?sub=discussions&edit_topic=<?= (int)$tp['id'] ?>" class="btn-outline btn-sm">Edit</a>
            <form method="post" style="display:inline;" onsubmit="return confirm('Delete this topic and its articles?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_topic"><input type="hidden" name="id" value="<?= (int)$tp['id'] ?>"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>

  <div class="card">
    <h2 style="margin-top:0;">Members-Only Blogger Articles &amp; Thread Moderation (<?= count($discussionPosts) ?>)</h2>
    <?php foreach ($discussionPosts as $dp):
      $st = $dp['status'] ?? 'approved';
      $badgeCls = $st === 'approved' ? 'badge-ok' : ($st === 'pending' ? 'badge-warn' : 'badge-err');
      $postComments = $commentsByPost[(int)$dp['id']] ?? [];
    ?>
      <div class="card" style="margin-bottom:0.85rem;background:#FAFAF9;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.75rem;">
          <div style="flex:1;min-width:250px;">
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.35rem;">
              <?php if (!empty($dp['is_pinned'])): ?><span class="badge badge-warn">PINNED</span><?php endif; ?>
              <span class="badge <?= $badgeCls ?>"><?= strtoupper(e($st)) ?></span>
            </div>
            <h3 style="margin:0 0 0.25rem;"><?= e($dp['title']) ?></h3>
            <div style="font-size:0.76rem;color:#57534E;margin-bottom:0.4rem;">By <?= e($dp['author_name']) ?> (<?= e($dp['author_batch']) ?>) · <?= e($dp['created_at']) ?></div>
            <p style="font-size:0.84rem;margin:0;white-space:pre-line;"><?= e($dp['content']) ?></p>
          </div>
          <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
            <?php if ($st !== 'approved'): ?>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_post"><input type="hidden" name="id" value="<?= (int)$dp['id'] ?>"><input type="hidden" name="mod_op" value="approve"><button type="submit" class="btn-primary btn-sm">Approve</button></form>
            <?php endif; ?>
            <?php if ($st !== 'rejected'): ?>
              <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_post"><input type="hidden" name="id" value="<?= (int)$dp['id'] ?>"><input type="hidden" name="mod_op" value="reject"><button type="submit" class="btn-outline btn-sm">Hide</button></form>
            <?php endif; ?>
            <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_post"><input type="hidden" name="id" value="<?= (int)$dp['id'] ?>"><input type="hidden" name="mod_op" value="pin"><button type="submit" class="btn-outline btn-sm"><?= !empty($dp['is_pinned']) ? 'Unpin' : 'Pin' ?></button></form>
            <form method="post" style="display:inline;" onsubmit="return confirm('Delete this discussion post?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="moderate_post"><input type="hidden" name="id" value="<?= (int)$dp['id'] ?>"><input type="hidden" name="mod_op" value="delete"><button type="submit" class="btn-danger btn-sm">Delete</button></form>
          </div>
        </div>
        <?php if (!empty($postComments)): ?>
          <div style="margin-top:0.75rem;padding-top:0.6rem;border-top:1px solid #E7E5E4;display:grid;gap:0.4rem;">
            <strong style="font-size:0.75rem;">Replies (<?= count($postComments) ?>)</strong>
            <?php foreach ($postComments as $cm): ?>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;background:#fff;padding:0.4rem 0.6rem;border-radius:6px;border:1px solid #E7E5E4;font-size:0.78rem;">
                <div><strong><?= e($cm['author_name']) ?> (<?= e($cm['author_batch']) ?>):</strong> <?= e($cm['body']) ?></div>
                <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_comment"><input type="hidden" name="comment_id" value="<?= (int)$cm['id'] ?>"><button type="submit" class="btn-danger btn-sm">Remove</button></form>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    <?php endforeach; ?>
  </div>

<?php else: ?>
  <form method="post" class="card" style="max-width:780px;">
    <h2 style="margin-top:0;">Alumni Portal Governance &amp; Intake Settings</h2>
    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
    <input type="hidden" name="action" value="save_alumni_settings">
    <div style="display:grid;gap:0.85rem;">
      <label>Hero Banner Title<input type="text" name="hero_title" value="<?= e($alumniSettings['heroTitle']) ?>" style="width:100%;"></label>
      <label>Hero Banner Subtitle<textarea name="hero_subtitle" rows="2" style="width:100%;"><?= e($alumniSettings['heroSubtitle']) ?></textarea></label>
      <div class="grid-3">
        <label>Association Reg. No.<input type="text" name="assoc_reg_no" value="<?= e($alumniSettings['associationRegNo']) ?>" style="width:100%;"></label>
        <label>Coordinator Name<input type="text" name="coordinator_name" value="<?= e($alumniSettings['coordinatorName']) ?>" style="width:100%;"></label>
        <label>Coordinator Email<input type="email" name="coordinator_email" value="<?= e($alumniSettings['coordinatorEmail']) ?>" style="width:100%;"></label>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:0.65rem;">
        <label><input type="checkbox" name="allow_self_reg" <?= !empty($alumniSettings['allowSelfRegistration']) ? 'checked' : '' ?>> Allow Self-Service Alumni Registration</label>
        <label><input type="checkbox" name="allow_public_jobs" <?= !empty($alumniSettings['allowPublicJobPosting']) ? 'checked' : '' ?>> Allow Logged-In Alumni to Post Jobs</label>
        <label><input type="checkbox" name="enable_discussions" <?= !isset($alumniSettings['enableDiscussions']) || !empty($alumniSettings['enableDiscussions']) ? 'checked' : '' ?>> Enable Members-Only Discussion Panel</label>
        <label><input type="checkbox" name="require_discussion_approval" <?= !empty($alumniSettings['requireDiscussionApproval']) ? 'checked' : '' ?>> Require Admin Approval for Discussion Posts</label>
      </div>
      <div><button type="submit" class="btn-primary">Save Portal Settings</button></div>
    </div>
  </form>
<?php endif; ?>

<script src="<?= e(assetUrl('assets/js/upload_guard.js')) ?>"></script>
<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>
