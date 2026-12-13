<?php
declare(strict_types=1);
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../includes/auth.php';

$user = requireRoleAccess('gallery');
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);
$msg = '';
$err = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifyCsrfToken($_POST['csrf_token'] ?? null);
    $action = $_POST['action'] ?? '';
    if ($action === 'add_album' || $action === 'update_album') {
        $coverUrl = trim((string)($_POST['existing_cover'] ?? 'assets/images/hero_campus.jpg'));
        if (!empty($_FILES['cover_image']['name'])) {
            $up = handleCmsUpload($pdo, $_FILES['cover_image'], __DIR__ . '/../uploads', 'photo');
            if ($up['ok']) $coverUrl = $up['file_url'];
            else $err = $up['error'];
        }
        if ($err === '') {
            $title = trim((string)($_POST['title'] ?? ''));
            $category = trim((string)($_POST['category'] ?? 'Campus'));
            $eventDate = (string)($_POST['event_date'] ?? date('Y-m-d'));
            $description = trim((string)($_POST['description'] ?? ''));
            $isSuper = cmsIsSuperAdmin($user);
            if ($action === 'update_album' && !empty($_POST['album_id'])) {
                $albId = (int)$_POST['album_id'];
                $currStmt = $pdo->prepare('SELECT * FROM gallery_albums WHERE id = ? LIMIT 1');
                $currStmt->execute([$albId]);
                $curr = $currStmt->fetch();
                if (!$curr) {
                    $err = 'Gallery album not found.';
                } else {
                    $payload = [
                        'title' => $title,
                        'category' => $category,
                        'event_date' => $eventDate,
                        'cover_url' => $coverUrl,
                        'description' => $description,
                    ];
                    if ($isSuper) {
                        $pdo->prepare('UPDATE gallery_albums SET title = ?, category = ?, event_date = ?, cover_url = ?, description = ?, status = ? WHERE id = ?')
                            ->execute([$title, $category, $eventDate, $coverUrl, $description, 'published', $albId]);
                        logAudit($pdo, $user, 'UPDATE_ALBUM', 'Gallery', $title);
                        $msg = 'Gallery album updated and published.';
                    } else {
                        cmsQueuePendingUpdate($pdo, $user, 'gallery_albums', $albId, $title, $curr, $payload);
                        $msg = 'Changes to album "' . $title . '" submitted for Super Admin approval. Existing live album remains unchanged.';
                    }
                }
            } else {
                $insStatus = $isSuper ? 'published' : 'pending_approval';
                $pdo->prepare('INSERT INTO gallery_albums (title, category, event_date, cover_url, description, status) VALUES (?, ?, ?, ?, ?, ?)')
                    ->execute([$title, $category, $eventDate, $coverUrl, $description, $insStatus]);
                $newAlbId = (int)$pdo->lastInsertId();
                if ($isSuper) {
                    logAudit($pdo, $user, 'CREATE_ALBUM', 'Gallery', $title);
                    $msg = 'Gallery album created and published.';
                } else {
                    cmsQueuePendingCreate($pdo, $user, 'gallery_albums', $newAlbId, $title, [
                        'title' => $title,
                        'category' => $category,
                        'event_date' => $eventDate,
                        'cover_url' => $coverUrl,
                        'description' => $description,
                        'status' => 'pending_approval',
                    ]);
                    $msg = 'New gallery album "' . $title . '" submitted for Super Admin approval before going live.';
                }
            }
        }
    } elseif ($action === 'add_media' || $action === 'update_media') {
        $albId = (int)($_POST['album_id'] ?? 0);
        $mediaType = ($_POST['media_type'] ?? 'photo') === 'video' ? 'video' : 'photo';
        $cap = trim((string)($_POST['caption'] ?? ''));
        $alt = trim((string)($_POST['alt_text'] ?? ''));
        $duration = substr(trim((string)($_POST['duration_label'] ?? '')), 0, 24);
        $editId = (int)($_POST['media_id'] ?? 0);

        $existingMedia = null;
        if ($action === 'update_media' && $editId > 0) {
            $emStmt = $pdo->prepare('SELECT * FROM gallery_photos WHERE id = ? LIMIT 1');
            $emStmt->execute([$editId]);
            $existingMedia = $emStmt->fetch() ?: null;
            if (!$existingMedia) {
                $err = 'Target gallery item not found.';
            }
        }

        $albStmt = $pdo->prepare('SELECT * FROM gallery_albums WHERE id = ? LIMIT 1');
        $albStmt->execute([$albId]);
        $targetAlb = $albStmt->fetch() ?: null;
        if (!$targetAlb && $err === '') {
            $err = 'Please select a valid gallery album.';
        }

        $imgUrl = trim((string)($_POST['existing_image_url'] ?? ''));
        if ($err === '' && !empty($_FILES['photo']['name'])) {
            $up = handleCmsUpload($pdo, $_FILES['photo'], __DIR__ . '/../uploads', 'photo');
            if ($up['ok']) $imgUrl = $up['file_url'];
            else $err = $up['error'];
        }

        $videoUrl = '';
        $videoSource = '';
        if ($err === '' && $mediaType === 'video') {
            $rawVideoUrl = trim((string)($_POST['video_embed_input'] ?? ($existingMedia['video_url'] ?? '')));
            if (!empty($_FILES['video_file']['name'])) {
                $upVid = handleCmsUpload($pdo, $_FILES['video_file'], __DIR__ . '/../uploads', 'video');
                if ($upVid['ok']) {
                    $rawVideoUrl = $upVid['file_url'];
                } else {
                    $err = $upVid['error'];
                }
            }
            if ($err === '') {
                $parsedVid = parseCmsVideoEmbed($rawVideoUrl);
                if (empty($parsedVid['valid'])) {
                    $err = (string)($parsedVid['error'] ?? 'Invalid video file or platform embed URL.');
                } else {
                    $videoUrl = (string)$parsedVid['embed_url'];
                    $videoSource = (string)$parsedVid['source'];
                    if ($imgUrl === '' && !empty($parsedVid['auto_thumbnail'])) {
                        $imgUrl = (string)$parsedVid['auto_thumbnail'];
                    }
                    if ($imgUrl === '') {
                        $imgUrl = (string)($targetAlb['cover_url'] ?? 'assets/images/hero_campus.jpg');
                    }
                }
            }
        } elseif ($err === '' && $imgUrl === '') {
            $err = 'Please upload an image file for the gallery photo.';
        }

        if ($err === '' && ($imgUrl !== '' && !str_starts_with($imgUrl, 'http') && !isCmsSafeMediaAssetUrl($imgUrl))) {
            $err = 'Invalid image or thumbnail path.';
        }

        if ($err === '') {
            $finalCap = $cap !== '' ? $cap : (string)($targetAlb['title'] ?? 'Gallery Media');
            $finalAlt = $alt !== '' ? $alt : $finalCap;
            $payload = [
                'album_id'       => $albId,
                'media_type'     => $mediaType,
                'image_url'      => $imgUrl,
                'caption'        => $finalCap,
                'alt_text'       => $finalAlt,
                'video_url'      => $mediaType === 'video' ? $videoUrl : '',
                'video_source'   => $mediaType === 'video' ? $videoSource : '',
                'duration_label' => $mediaType === 'video' ? $duration : '',
            ];
            if (cmsIsSuperAdmin($user)) {
                if ($action === 'update_media' && $existingMedia) {
                    $pdo->prepare('UPDATE gallery_photos SET album_id = ?, media_type = ?, image_url = ?, caption = ?, alt_text = ?, video_url = ?, video_source = ?, duration_label = ? WHERE id = ?')
                        ->execute([
                            $payload['album_id'],
                            $payload['media_type'],
                            $payload['image_url'],
                            $payload['caption'],
                            $payload['alt_text'],
                            $payload['video_url'],
                            $payload['video_source'],
                            $payload['duration_label'],
                            $editId,
                        ]);
                    logAudit($pdo, $user, 'UPDATE_GALLERY_MEDIA', 'Gallery', $finalCap);
                    $msg = 'Gallery ' . $mediaType . ' updated and published.';
                } else {
                    $pdo->prepare('INSERT INTO gallery_photos (album_id, media_type, image_url, caption, alt_text, video_url, video_source, duration_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
                        ->execute([
                            $payload['album_id'],
                            $payload['media_type'],
                            $payload['image_url'],
                            $payload['caption'],
                            $payload['alt_text'],
                            $payload['video_url'],
                            $payload['video_source'],
                            $payload['duration_label'],
                        ]);
                    logAudit($pdo, $user, $mediaType === 'video' ? 'ADD_GALLERY_VIDEO' : 'ADD_GALLERY_PHOTO', 'Gallery', $finalCap);
                    $msg = ($mediaType === 'video' ? 'Video' : 'Photo') . ' added to album.';
                }
            } else {
                if ($action === 'update_media' && $existingMedia) {
                    cmsQueuePendingUpdate($pdo, $user, 'gallery_photos', $editId, $finalCap, $existingMedia, $payload);
                    $msg = 'Updates to "' . $finalCap . '" submitted for Super Admin approval.';
                } else {
                    cmsQueueDeferredCreate($pdo, $user, 'gallery_photos', $finalCap, $payload);
                    $msg = ucfirst($mediaType) . ' submission queued for Super Admin approval before appearing live.';
                }
            }
        }
    } elseif ($action === 'delete_photo' && !empty($_POST['photo_id'])) {
        $phId = (int)$_POST['photo_id'];
        if (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM gallery_photos WHERE id = ?')->execute([$phId]);
            logAudit($pdo, $user, 'DELETE_PHOTO', 'Gallery', 'Media #' . $phId);
            $msg = 'Media item removed from album.';
        } else {
            $stCur = $pdo->prepare('SELECT * FROM gallery_photos WHERE id = ? LIMIT 1');
            $stCur->execute([$phId]);
            $cur = $stCur->fetch();
            if ($cur) {
                cmsQueuePendingDelete($pdo, $user, 'gallery_photos', $phId, (string)($cur['caption'] ?: ('Media #' . $phId)), $cur);
                $msg = 'Media deletion submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'move_media' && !empty($_POST['photo_id']) && !empty($_POST['album_id'])) {
        $phId = (int)$_POST['photo_id'];
        $albId = (int)$_POST['album_id'];
        $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
        if (cmsIsSuperAdmin($user)) {
            if (swapSortOrder($pdo, 'gallery_photos', $phId, $dir, 'album_id = ?', [$albId], 'id ASC')) {
                $msg = 'Media item order inside album updated.';
            }
        } else {
            cmsQueueCollectionSwapRevision($pdo, $user, 'gallery_photos', $phId, $dir, 'Reorder Album Media #' . $phId, 'album_id = ?', [$albId], 'id ASC');
            $msg = 'Album media reorder submitted for Super Admin approval.';
        }
    } elseif ($action === 'set_album_cover' && !empty($_POST['album_id']) && !empty($_POST['cover_url'])) {
        $albId = (int)$_POST['album_id'];
        $newCover = trim((string)$_POST['cover_url']);
        $currStmt = $pdo->prepare('SELECT * FROM gallery_albums WHERE id = ? LIMIT 1');
        $currStmt->execute([$albId]);
        $curr = $currStmt->fetch();
        if ($curr && (str_starts_with($newCover, 'http') || isCmsSafeMediaAssetUrl($newCover))) {
            if (cmsIsSuperAdmin($user)) {
                $pdo->prepare('UPDATE gallery_albums SET cover_url = ? WHERE id = ?')->execute([$newCover, $albId]);
                logAudit($pdo, $user, 'UPDATE_ALBUM_COVER', 'Gallery', (string)$curr['title']);
                $msg = 'Album cover image updated.';
            } else {
                $payload = [
                    'title'       => (string)$curr['title'],
                    'category'    => (string)$curr['category'],
                    'event_date'  => (string)$curr['event_date'],
                    'cover_url'   => $newCover,
                    'description' => (string)($curr['description'] ?? ''),
                ];
                cmsQueuePendingUpdate($pdo, $user, 'gallery_albums', $albId, (string)$curr['title'], $curr, $payload);
                $msg = 'Album cover change submitted for Super Admin approval.';
            }
        }
    } elseif ($action === 'move_album' && !empty($_POST['id'])) {
        $albId = (int)$_POST['id'];
        $dir = ($_POST['dir'] ?? 'up') === 'down' ? 'down' : 'up';
        if (cmsIsSuperAdmin($user)) {
            if (swapSortOrder($pdo, 'gallery_albums', $albId, $dir, null, null, 'event_date DESC, id DESC')) {
                $msg = 'Gallery album order updated.';
            }
        } else {
            cmsQueueCollectionSwapRevision($pdo, $user, 'gallery_albums', $albId, $dir, 'Reorder Gallery Album #' . $albId, null, null, 'event_date DESC, id DESC');
            $msg = 'Gallery album reorder submitted for Super Admin approval.';
        }
    } elseif ($action === 'delete_album' && !empty($_POST['id'])) {
        $albId = (int)$_POST['id'];
        $currStmt = $pdo->prepare('SELECT * FROM gallery_albums WHERE id = ? LIMIT 1');
        $currStmt->execute([$albId]);
        $curr = $currStmt->fetch();
        if (!$curr) {
            $err = 'Gallery album not found.';
        } elseif (cmsIsSuperAdmin($user)) {
            $pdo->prepare('DELETE FROM gallery_photos WHERE album_id = ?')->execute([$albId]);
            $pdo->prepare('DELETE FROM gallery_albums WHERE id = ?')->execute([$albId]);
            logAudit($pdo, $user, 'DELETE_ALBUM', 'Gallery', (string)($curr['title'] ?? '#' . $albId));
            $msg = 'Album deleted.';
        } else {
            cmsQueuePendingDelete($pdo, $user, 'gallery_albums', $albId, (string)($curr['title'] ?? 'Album #' . $albId), $curr);
            $msg = 'Delete request for album "' . ($curr['title'] ?? '#' . $albId) . '" submitted for Super Admin approval.';
        }
    }
}

$editAlbum = null;
if (!empty($_GET['edit_album'])) {
    $st = $pdo->prepare('SELECT * FROM gallery_albums WHERE id = ? LIMIT 1');
    $st->execute([(int)$_GET['edit_album']]);
    $editAlbum = $st->fetch() ?: null;
}

$editMedia = null;
if (!empty($_GET['edit_media'])) {
    $stm = $pdo->prepare('SELECT * FROM gallery_photos WHERE id = ? LIMIT 1');
    $stm->execute([(int)$_GET['edit_media']]);
    $editMedia = $stm->fetch() ?: null;
}

$limits = function_exists('getUploadLimits') ? getUploadLimits($pdo) : ['max_video_mb' => 50];
$albums = $pdo->query('SELECT * FROM gallery_albums ORDER BY sort_order ASC, event_date DESC, id DESC')->fetchAll();
$photosStmt = $pdo->query('SELECT * FROM gallery_photos ORDER BY sort_order ASC, id DESC');
$photosByAlbum = [];
foreach ($photosStmt->fetchAll() as $ph) {
    $photosByAlbum[$ph['album_id']][] = $ph;
}
$adminPageTitle = 'Picture & Video Gallery Manager';
require_once __DIR__ . '/../includes/admin_layout_top.php';
?>
  <datalist id="gallery-cat-presets">
    <option value="Campus"></option>
    <option value="Convocation"></option>
    <option value="Technical Fest"></option>
    <option value="Cultural &amp; Sports"></option>
    <option value="Workshops &amp; Seminars"></option>
    <option value="Placements &amp; Alumni"></option>
  </datalist>

  <div class="grid-2" style="margin-bottom:1.5rem;">
    <form method="post" enctype="multipart/form-data" class="card" <?= $editAlbum ? 'style="border:2px solid var(--secondary-color);"' : '' ?>>
      <h2 style="margin-top:0;"><?= $editAlbum ? 'Edit Album: ' . e($editAlbum['title']) : 'Create Picture &amp; Video Album' ?></h2>
      <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
      <input type="hidden" name="action" value="<?= $editAlbum ? 'update_album' : 'add_album' ?>">
      <?php if ($editAlbum): ?><input type="hidden" name="album_id" value="<?= (int)$editAlbum['id'] ?>"><?php endif; ?>
      <input type="hidden" name="existing_cover" value="<?= e($editAlbum['cover_url'] ?? 'assets/images/hero_campus.jpg') ?>">
      <input type="text" name="title" required value="<?= e($editAlbum['title'] ?? '') ?>" placeholder="Album Title" style="width:100%;padding:0.5rem;margin-bottom:0.5rem;">
      <div class="grid-2" style="margin-bottom:0.5rem;">
        <input type="text" name="category" list="gallery-cat-presets" value="<?= e($editAlbum['category'] ?? 'Campus') ?>" required placeholder="Category" style="padding:0.5rem;">
        <input type="date" name="event_date" value="<?= e($editAlbum['event_date'] ?? date('Y-m-d')) ?>" required style="padding:0.5rem;">
      </div>
      <textarea name="description" rows="2" placeholder="Album description or highlights (optional)..." style="width:100%;padding:0.5rem;margin-bottom:0.5rem;"><?= e($editAlbum['description'] ?? '') ?></textarea>
      <label style="display:block;font-size:0.85rem;margin-bottom:0.75rem;">Cover Photo<?= $editAlbum ? ' (Optional to replace)' : '' ?>: <input type="file" name="cover_image" accept="image/jpeg,image/png,image/webp" data-aspect="4:3" <?= $editAlbum ? '' : 'required' ?>></label>
      <button type="submit" class="btn-primary"><?= $editAlbum ? 'Save Album Changes' : 'Create Album' ?></button>
      <?php if ($editAlbum): ?><a href="manage_gallery.php" class="btn-secondary" style="margin-left:0.4rem;">Cancel</a><?php endif; ?>
    </form>

    <?php
      $editIsVideo = $editMedia ? ((($editMedia['media_type'] ?? 'photo') === 'video') || !empty($editMedia['video_url'])) : false;
    ?>
    <form method="post" enctype="multipart/form-data" class="card" <?= $editMedia ? 'style="border:2px solid var(--secondary-color);"' : '' ?>>
      <h2 style="margin-top:0;"><?= $editMedia ? 'Edit Gallery Item' : 'Add Photo or Upload/Embed Video' ?></h2>
      <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
      <input type="hidden" name="action" value="<?= $editMedia ? 'update_media' : 'add_media' ?>">
      <?php if ($editMedia): ?>
        <input type="hidden" name="media_id" value="<?= (int)$editMedia['id'] ?>">
        <input type="hidden" name="existing_image_url" value="<?= e($editMedia['image_url'] ?? '') ?>">
      <?php endif; ?>

      <select name="album_id" required style="width:100%;padding:0.5rem;margin-bottom:0.5rem;">
        <?php foreach ($albums as $al): ?>
          <option value="<?= (int)$al['id'] ?>" <?= ($editMedia && (int)$editMedia['album_id'] === (int)$al['id']) ? 'selected' : '' ?>><?= e($al['title']) ?></option>
        <?php endforeach; ?>
      </select>

      <div style="display:flex;gap:1rem;margin-bottom:0.65rem;font-size:0.88rem;font-weight:600;">
        <label><input type="radio" name="media_type" value="photo" <?= !$editIsVideo ? 'checked' : '' ?> onchange="toggleGalleryMediaMode('photo')"> Photo Upload</label>
        <label><input type="radio" name="media_type" value="video" <?= $editIsVideo ? 'checked' : '' ?> onchange="toggleGalleryMediaMode('video')"> Video Upload / YouTube &amp; Platform Embed</label>
      </div>

      <input type="text" name="caption" required value="<?= e($editMedia['caption'] ?? '') ?>" placeholder="Photo / Video Title &amp; Caption" style="width:100%;padding:0.5rem;margin-bottom:0.5rem;">
      <input type="text" name="alt_text" value="<?= e($editMedia['alt_text'] ?? '') ?>" placeholder="Accessible Alt Text (optional)" style="width:100%;padding:0.5rem;margin-bottom:0.5rem;">

      <div id="gallery-video-fields" style="display:<?= $editIsVideo ? 'block' : 'none' ?>;padding:0.65rem;border:1px dashed var(--border-color);border-radius:8px;margin-bottom:0.6rem;background:#F8FAFC;">
        <label style="display:block;font-size:0.84rem;font-weight:600;margin-bottom:0.45rem;">
          Upload Video File (MP4, WebM, MOV, M4V — Max <?= e((string)($limits['max_video_mb'] ?? 50)) ?> MB):
          <input type="file" name="video_file" accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.webm,.mov,.m4v" style="margin-top:4px;">
        </label>
        <label style="display:block;font-size:0.84rem;font-weight:600;margin-bottom:0.45rem;">
          OR Paste YouTube, Vimeo, Dailymotion, Google Drive, Streamable, Loom, Facebook, Direct MP4 URL, or &lt;iframe&gt; Code:
          <textarea name="video_embed_input" rows="2" placeholder="https://www.youtube.com/watch?v=... or <iframe src='https://...'></iframe>" style="width:100%;padding:0.45rem;margin-top:4px;font-family:monospace;font-size:0.8rem;"><?= e($editMedia['video_url'] ?? '') ?></textarea>
        </label>
        <input type="text" name="duration_label" value="<?= e($editMedia['duration_label'] ?? '') ?>" placeholder="Optional Duration (e.g. 04:15)" style="width:100%;padding:0.45rem;">
      </div>

      <label style="display:block;font-size:0.84rem;margin-bottom:0.75rem;">
        <span id="gallery-photo-label"><?= $editIsVideo ? 'Custom Video Poster / Thumbnail (Optional — auto-uses YouTube thumbnail or Album Cover)' : 'Select Image (JPG/PNG/WEBP)' ?></span>:
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" data-aspect="4:3">
      </label>

      <button type="submit" class="btn-primary"><?= $editMedia ? 'Save Media Changes' : 'Save Photo / Video to Album' ?></button>
      <?php if ($editMedia): ?><a href="manage_gallery.php" class="btn-secondary" style="margin-left:0.4rem;">Cancel</a><?php endif; ?>
    </form>
  </div>

  <div class="grid-3">
    <?php foreach ($albums as $al): $phs = $photosByAlbum[$al['id']] ?? [];
      $pCount = 0; $vCount = 0;
      foreach ($phs as $p) {
        if ((($p['media_type'] ?? 'photo') === 'video') || !empty($p['video_url'])) $vCount++; else $pCount++;
      }
    ?>
      <div class="card">
        <img src="<?= e(mediaUrl($al['cover_url'] ?? '')) ?>" alt="<?= e($al['title']) ?>" style="width:100%;height:150px;object-fit:cover;border-radius:6px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;margin:0.5rem 0 0.2rem;flex-wrap:wrap;">
          <h3 style="margin:0;"><?= e($al['title']) ?></h3>
          <?= cmsModerationStatusBadge((string)($al['status'] ?? 'published')) ?>
        </div>
        <small style="color:var(--text-muted);"><?= e($al['category']) ?> · <?= $pCount ?> Photos · <?= $vCount ?> Videos</small>
        <?php if (!empty($phs)): ?>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0.35rem;margin-top:0.65rem;">
            <?php foreach ($phs as $ph):
              $isVid = (($ph['media_type'] ?? 'photo') === 'video') || !empty($ph['video_url']);
              $thumbSrc = !empty($ph['image_url']) ? $ph['image_url'] : ($al['cover_url'] ?? 'assets/images/hero_campus.jpg');
              $thumbUrl = str_starts_with((string)$thumbSrc, 'http') ? (string)$thumbSrc : mediaUrl((string)$thumbSrc);
            ?>
              <div style="border:1px solid var(--border-color);border-radius:6px;overflow:hidden;background:#FAF9F6;position:relative;">
                <img src="<?= e($thumbUrl) ?>" alt="<?= e($ph['caption'] ?? '') ?>" style="width:100%;height:54px;object-fit:cover;display:block;">
                <?php if ($isVid): ?>
                  <span style="position:absolute;top:2px;left:2px;background:rgba(15,23,42,0.85);color:#fff;font-size:0.62rem;padding:1px 4px;border-radius:3px;">&#9654; <?= e(cmsVideoSourceLabel($ph['video_source'] ?? '')) ?></span>
                <?php endif; ?>
                <div style="display:flex;gap:2px;padding:2px;flex-wrap:wrap;">
                  <form method="post" style="margin:0;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_media"><input type="hidden" name="album_id" value="<?= (int)$al['id'] ?>"><input type="hidden" name="photo_id" value="<?= (int)$ph['id'] ?>"><button type="submit" name="dir" value="up" class="btn-secondary" style="padding:2px 4px;font-size:0.62rem;" title="Move Earlier">&larr;</button><button type="submit" name="dir" value="down" class="btn-secondary" style="padding:2px 4px;font-size:0.62rem;" title="Move Later">&rarr;</button></form>
                  <a href="?edit_media=<?= (int)$ph['id'] ?>" class="btn-secondary" style="flex:1;padding:2px;font-size:0.64rem;text-align:center;text-decoration:none;">Edit</a>
                  <?php if ($thumbSrc !== ''): ?>
                    <form method="post" style="margin:0;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="set_album_cover"><input type="hidden" name="album_id" value="<?= (int)$al['id'] ?>"><input type="hidden" name="cover_url" value="<?= e((string)$thumbSrc) ?>"><button type="submit" class="btn-secondary" style="padding:2px 4px;font-size:0.62rem;" title="Set as Album Cover">Cover</button></form>
                  <?php endif; ?>
                  <form method="post" style="margin:0;" onsubmit="return confirm('Delete this item?');">
                    <input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>">
                    <input type="hidden" name="action" value="delete_photo">
                    <input type="hidden" name="photo_id" value="<?= (int)$ph['id'] ?>">
                    <button type="submit" class="btn-secondary" style="padding:2px 5px;font-size:0.66rem;">&times;</button>
                  </form>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
        <div style="display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap;margin-top:0.65rem;">
          <form method="post" style="display:inline;"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="move_album"><input type="hidden" name="id" value="<?= (int)$al['id'] ?>"><button type="submit" name="dir" value="up" class="btn-secondary" style="padding:2px 6px;">&uarr;</button><button type="submit" name="dir" value="down" class="btn-secondary" style="padding:2px 6px;">&darr;</button></form>
          <a href="?edit_album=<?= (int)$al['id'] ?>" class="btn-primary" style="padding:2px 8px;font-size:0.78rem;">Edit</a>
          <form method="post" style="display:inline;" onsubmit="return confirm('Delete this album and all its media?');"><input type="hidden" name="csrf_token" value="<?= e(csrfToken()) ?>"><input type="hidden" name="action" value="delete_album"><input type="hidden" name="id" value="<?= (int)$al['id'] ?>"><button type="submit" class="btn-secondary" style="padding:2px 8px;font-size:0.78rem;">Delete</button></form>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<script>
function toggleGalleryMediaMode(mode) {
  var vidBox = document.getElementById('gallery-video-fields');
  var lbl = document.getElementById('gallery-photo-label');
  if (vidBox) vidBox.style.display = (mode === 'video') ? 'block' : 'none';
  if (lbl) {
    lbl.textContent = (mode === 'video')
      ? 'Custom Video Poster / Thumbnail (Optional — auto-uses YouTube thumbnail or Album Cover)'
      : 'Select Image (JPG/PNG/WEBP)';
  }
}
</script>
<?php require_once __DIR__ . '/../includes/admin_layout_bottom.php'; ?>
