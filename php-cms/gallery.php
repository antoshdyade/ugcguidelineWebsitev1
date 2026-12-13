<?php
declare(strict_types=1);
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/includes/auth.php';
$pdo = getDB();
ensureCmsSchemaUpgraded($pdo);

$albums = $pdo->query("SELECT * FROM gallery_albums WHERE status = 'published' ORDER BY sort_order ASC, event_date DESC, id DESC")->fetchAll();
$photosByAlbum = [];
$totalPhotos = 0;
$totalVideos = 0;
foreach ($pdo->query('SELECT * FROM gallery_photos ORDER BY sort_order ASC, id ASC')->fetchAll() as $ph) {
    $isVid = (($ph['media_type'] ?? 'photo') === 'video') || !empty($ph['video_url']);
    if ($isVid) {
        $totalVideos++;
    } else {
        $totalPhotos++;
    }
    $photosByAlbum[$ph['album_id']][] = $ph;
}

$activeCat   = trim((string)($_GET['cat'] ?? 'All'));
$activeType  = in_array($_GET['type'] ?? 'all', ['all', 'photos', 'videos'], true) ? (string)$_GET['type'] : 'all';
$searchQuery = trim((string)($_GET['q'] ?? ''));
$openAlbumId = (int)($_GET['album'] ?? 0);
$openItemId  = (int)($_GET['item'] ?? 0);

$categories = ['All'];
foreach ($albums as $alb) {
    $cat = trim((string)($alb['category'] ?? ''));
    if ($cat !== '' && !in_array($cat, $categories, true)) {
        $categories[] = $cat;
    }
}

$pageTitle = 'Picture & Video Gallery';
require_once __DIR__ . '/includes/header.php';

$albumMediaPayload = [];
$directVideos = [];
$visibleAlbums = [];

foreach ($albums as $alb) {
    $aid = (int)$alb['id'];
    $items = $photosByAlbum[$aid] ?? [];
    $mapped = [];
    $albPhotoCount = 0;
    $albVideoCount = 0;

    foreach ($items as $ph) {
        $isVid = (($ph['media_type'] ?? 'photo') === 'video') || !empty($ph['video_url']);
        if ($isVid) {
            $albVideoCount++;
        } else {
            $albPhotoCount++;
        }

        $parsedVid = $isVid ? parseCmsVideoEmbed((string)($ph['video_url'] ?? '')) : null;
        $posterRaw = (string)($ph['image_url'] ?? '');
        if ($posterRaw === '' && $isVid && !empty($parsedVid['auto_thumbnail'])) {
            $posterRaw = (string)$parsedVid['auto_thumbnail'];
        }
        if ($posterRaw === '') {
            $posterRaw = (string)($alb['cover_url'] ?? '');
        }
        $posterResolved = str_starts_with($posterRaw, 'http') ? $posterRaw : mediaUrl($posterRaw);
        $embedUrlResolved = '';
        $watchUrlResolved = '';
        $renderMode = 'image';
        $providerLabel = '';

        if ($isVid && !empty($parsedVid['valid'])) {
            $renderMode = (string)($parsedVid['render_mode'] ?? 'iframe');
            $rawEmbed = (string)($parsedVid['embed_url'] ?? '');
            $rawWatch = (string)($parsedVid['watch_url'] ?? '');
            $embedUrlResolved = $renderMode === 'native_video' && !str_starts_with($rawEmbed, 'http')
                ? mediaUrl($rawEmbed)
                : $rawEmbed;
            $watchUrlResolved = str_starts_with($rawWatch, 'http') ? $rawWatch : ($rawWatch !== '' ? mediaUrl($rawWatch) : '');
            $providerLabel = (string)($parsedVid['provider_label'] ?? cmsVideoSourceLabel((string)($ph['video_source'] ?? '')));
        }

        $entry = [
            'id'            => (int)$ph['id'],
            'mediaType'     => $isVid ? 'video' : 'photo',
            'renderMode'    => $renderMode,
            'thumbUrl'      => $posterResolved,
            'url'           => $posterResolved,
            'embedUrl'      => $embedUrlResolved,
            'watchUrl'      => $watchUrlResolved,
            'providerLabel' => $providerLabel,
            'durationLabel' => (string)($ph['duration_label'] ?? ''),
            'caption'       => (string)($ph['caption'] ?? $alb['title']),
        ];
        $mapped[] = $entry;

        if ($isVid) {
            $catOk = ($activeCat === 'All' || strcasecmp((string)$alb['category'], $activeCat) === 0);
            $qOk   = ($searchQuery === '' || stripos($entry['caption'] . ' ' . $alb['title'] . ' ' . $alb['category'], $searchQuery) !== false);
            if ($catOk && $qOk) {
                $directVideos[] = [
                    'album' => $alb,
                    'entry' => $entry,
                    'index' => count($mapped) - 1,
                ];
            }
        }
    }

    if (empty($mapped) && !empty($alb['cover_url'])) {
        $mapped[] = [
            'id'            => $aid * 1000 + 1,
            'mediaType'     => 'photo',
            'renderMode'    => 'image',
            'thumbUrl'      => mediaUrl($alb['cover_url']),
            'url'           => mediaUrl($alb['cover_url']),
            'embedUrl'      => '',
            'watchUrl'      => '',
            'providerLabel' => '',
            'durationLabel' => '',
            'caption'       => (string)$alb['title'],
        ];
        $albPhotoCount = 1;
    }

    $albumMediaPayload[$aid] = [
        'title' => (string)$alb['title'],
        'items' => $mapped,
    ];

    if ($activeCat !== 'All' && strcasecmp((string)$alb['category'], $activeCat) !== 0) {
        continue;
    }
    if ($activeType === 'videos' && $albVideoCount === 0) {
        continue;
    }
    if ($activeType === 'photos' && $albPhotoCount === 0) {
        continue;
    }
    if ($searchQuery !== '') {
        $hay = (string)$alb['title'] . ' ' . (string)($alb['description'] ?? '') . ' ' . (string)$alb['category'];
        foreach ($mapped as $m) {
            $hay .= ' ' . $m['caption'];
        }
        if (stripos($hay, $searchQuery) === false) {
            continue;
        }
    }

    $alb['_photo_count'] = $albPhotoCount;
    $alb['_video_count'] = $albVideoCount;
    $visibleAlbums[] = $alb;
}
?>
<div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:0.75rem;margin-bottom:0.85rem;padding-bottom:0.75rem;border-bottom:1px solid var(--border-color);">
  <div>
    <p style="margin:0 0 0.25rem;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);">
      UGC Section 5(i) · Campus Photo &amp; Video Archive
    </p>
    <h1 style="font-family:'Playfair Display',serif;margin:0;">Picture &amp; Video Gallery</h1>
    <small style="color:var(--text-muted);"><?= count($albums) ?> Albums · <?= $totalPhotos ?> Photos · <?= $totalVideos ?> Videos</small>
  </div>

  <form method="get" style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
    <input type="hidden" name="cat" value="<?= e($activeCat) ?>">
    <input type="hidden" name="type" value="<?= e($activeType) ?>">
    <input type="search" name="q" value="<?= e($searchQuery) ?>" placeholder="Search albums or videos..." style="padding:0.45rem 0.7rem;border:1px solid var(--border-color);border-radius:6px;">
    <button type="submit" class="btn-secondary" style="font-size:0.82rem;">Search</button>
  </form>
</div>

<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.65rem;margin-bottom:1.15rem;">
  <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
    <?php foreach ($categories as $cat):
      $href = 'gallery.php?cat=' . urlencode($cat) . '&type=' . urlencode($activeType) . ($searchQuery !== '' ? '&q=' . urlencode($searchQuery) : '');
      $isActive = (strcasecmp($activeCat, $cat) === 0);
    ?>
      <a href="<?= e(baseUrl($href)) ?>" class="<?= $isActive ? 'btn-primary' : 'btn-secondary' ?>" style="font-size:0.78rem;padding:0.35rem 0.7rem;text-decoration:none;white-space:nowrap;"><?= e($cat) ?></a>
    <?php endforeach; ?>
  </div>

  <div style="display:flex;flex-wrap:wrap;gap:0.35rem;">
    <?php foreach (['all' => 'All Media', 'photos' => 'Photos Only', 'videos' => "Videos ($totalVideos)"] as $tKey => $tLabel):
      $tHref = 'gallery.php?cat=' . urlencode($activeCat) . '&type=' . urlencode($tKey) . ($searchQuery !== '' ? '&q=' . urlencode($searchQuery) : '');
      $tActive = ($activeType === $tKey);
    ?>
      <a href="<?= e(baseUrl($tHref)) ?>" class="<?= $tActive ? 'btn-primary' : 'btn-secondary' ?>" style="font-size:0.78rem;padding:0.35rem 0.7rem;text-decoration:none;white-space:nowrap;"><?= e($tLabel) ?></a>
    <?php endforeach; ?>
  </div>
</div>

<?php if (($activeType === 'videos' || ($activeType === 'all' && !empty($directVideos)))): ?>
  <section style="margin-bottom:1.75rem;">
    <h2 style="font-family:'Playfair Display',serif;font-size:1.35rem;margin:0 0 0.75rem;">Campus Videos &amp; Recorded Highlights</h2>
    <?php if (empty($directVideos)): ?>
      <div class="card"><p style="margin:0;color:var(--text-muted);">No videos matched the selected filter.</p></div>
    <?php else: ?>
      <div class="grid-3">
        <?php foreach (($activeType === 'videos' ? $directVideos : array_slice($directVideos, 0, 3)) as $dv):
          $alb = $dv['album'];
          $ent = $dv['entry'];
        ?>
          <article class="card" style="padding:0.75rem;display:flex;flex-direction:column;justify-content:space-between;">
            <div>
              <div style="position:relative;border-radius:8px;overflow:hidden;background:#0F172A;aspect-ratio:16/9;">
                <img src="<?= e($ent['thumbUrl']) ?>" alt="<?= e($ent['caption']) ?>" style="width:100%;height:100%;object-fit:cover;display:block;opacity:0.9;">
                <button type="button" onclick="svcoerOpenAlbumLightbox(<?= (int)$alb['id'] ?>, <?= (int)$dv['index'] ?>)" aria-label="Play video <?= e($ent['caption']) ?>" style="position:absolute;inset:0;width:100%;height:100%;background:rgba(15,23,42,0.32);border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;">
                  <span style="width:46px;height:46px;border-radius:999px;background:#fff;color:#0F172A;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.05rem;">&#9654;</span>
                </button>
              </div>
              <small style="color:var(--text-muted);display:block;margin-top:0.55rem;">
                <?= e($ent['providerLabel']) ?><?= $ent['durationLabel'] !== '' ? ' · ' . e($ent['durationLabel']) : '' ?> · <?= e($alb['category']) ?>
              </small>
              <h3 style="margin:0.25rem 0;font-size:1rem;"><?= e($ent['caption']) ?></h3>
              <small style="color:var(--text-muted);">Album: <?= e($alb['title']) ?></small>
            </div>
            <button type="button" class="btn-secondary" style="width:100%;justify-content:center;font-size:0.8rem;margin-top:0.6rem;" onclick="svcoerOpenAlbumLightbox(<?= (int)$alb['id'] ?>, <?= (int)$dv['index'] ?>)">
              Play Video
            </button>
          </article>
        <?php endforeach; ?>
      </div>
    <?php endif; ?>
  </section>
<?php endif; ?>

<?php if ($activeType !== 'videos'): ?>
  <h2 style="font-family:'Playfair Display',serif;font-size:1.35rem;margin:0 0 0.75rem;">Photo &amp; Video Albums</h2>
  <div class="grid-3">
    <?php foreach ($visibleAlbums as $alb): $aid = (int)$alb['id']; $pCount = (int)$alb['_photo_count']; $vCount = (int)$alb['_video_count']; ?>
      <article class="card" style="padding:0.75rem;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <img src="<?= e(mediaUrl($alb['cover_url'] ?? '')) ?>" alt="<?= e($alb['title']) ?>" style="width:100%;height:190px;object-fit:cover;border-radius:8px;display:block;">
          <small style="color:var(--text-muted);display:block;margin-top:0.55rem;">
            <?= e($alb['category']) ?> · <?= e($alb['event_date']) ?> · <?= $pCount ?> Photos<?= $vCount > 0 ? ' · ' . $vCount . ' Videos' : '' ?>
          </small>
          <h3 style="margin:0.25rem 0 0.4rem;font-size:1.05rem;"><?= e($alb['title']) ?></h3>
          <?php if (!empty($alb['description'])): ?>
            <p style="margin:0 0 0.6rem;font-size:0.82rem;color:var(--text-muted);line-height:1.45;"><?= e($alb['description']) ?></p>
          <?php endif; ?>
        </div>
        <button type="button" class="btn-secondary" style="width:100%;justify-content:center;font-size:0.8rem;" onclick="svcoerOpenAlbumLightbox(<?= $aid ?>, 0)">
          Open Album (<?= max(1, $pCount + $vCount) ?> Media)
        </button>
      </article>
    <?php endforeach; ?>
    <?php if (empty($visibleAlbums)): ?>
      <div class="card"><p style="margin:0;color:var(--text-muted);">No albums matched your selected category or search filter.</p></div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<div id="gallery-lightbox" style="display:none;position:fixed;inset:0;z-index:1200;background:rgba(15,23,42,0.9);padding:1.25rem;overflow-y:auto;align-items:center;justify-content:center;" role="dialog" aria-modal="true" aria-labelledby="gallery-lightbox-title">
  <div class="card" style="max-width:960px;width:100%;margin:auto;position:relative;background:#0F172A;color:#F8FAFC;border-color:#334155;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;border-bottom:1px solid #334155;padding-bottom:0.65rem;margin-bottom:0.85rem;">
      <div>
        <h2 id="gallery-lightbox-title" style="margin:0;font-family:'Playfair Display',serif;font-size:1.2rem;color:#fff;">Album Media</h2>
        <small id="gallery-lightbox-meta" style="color:#94A3B8;"></small>
      </div>
      <div style="display:flex;gap:0.4rem;align-items:center;">
        <button type="button" class="btn-secondary" id="gallery-lightbox-copy" onclick="svcoerCopyGalleryLink()">Copy Link</button>
        <button type="button" class="btn-secondary" onclick="svcoerStepLightbox(-1)" aria-label="Previous media">&larr; Prev</button>
        <button type="button" class="btn-secondary" onclick="svcoerStepLightbox(1)" aria-label="Next media">Next &rarr;</button>
        <button type="button" class="btn-secondary" onclick="svcoerCloseAlbumLightbox()" aria-label="Close gallery lightbox">Close &times;</button>
      </div>
    </div>
    <div id="gallery-lightbox-stage" style="background:#000;border-radius:8px;overflow:hidden;min-height:320px;display:flex;align-items:center;justify-content:center;"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;margin-top:0.75rem;">
      <p id="gallery-lightbox-caption" style="margin:0;font-size:0.9rem;color:#E2E8F0;"></p>
      <a id="gallery-lightbox-watch" href="#" target="_blank" rel="noopener noreferrer" style="display:none;color:#FCD34D;font-size:0.82rem;font-weight:600;text-decoration:none;">Open External Video &rarr;</a>
    </div>
    <div id="gallery-lightbox-strip" style="display:flex;gap:0.45rem;overflow-x:auto;padding-top:0.75rem;margin-top:0.75rem;border-top:1px solid #334155;"></div>
  </div>
</div>

<script>
(function () {
  var albumsData = <?= json_encode($albumMediaPayload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?>;
  var activeAlbum = null;
  var activeIdx = 0;

  function renderLightboxSlide() {
    var modal = document.getElementById('gallery-lightbox');
    var titleEl = document.getElementById('gallery-lightbox-title');
    var metaEl = document.getElementById('gallery-lightbox-meta');
    var stageEl = document.getElementById('gallery-lightbox-stage');
    var capEl = document.getElementById('gallery-lightbox-caption');
    var watchEl = document.getElementById('gallery-lightbox-watch');
    var stripEl = document.getElementById('gallery-lightbox-strip');
    if (!activeAlbum || !activeAlbum.items.length || !stageEl) return;

    var item = activeAlbum.items[activeIdx] || activeAlbum.items[0];
    titleEl.textContent = activeAlbum.title;
    metaEl.textContent = (item.mediaType === 'video' ? 'Video ' : 'Photo ') + (activeIdx + 1) + ' of ' + activeAlbum.items.length
      + (item.providerLabel ? ' · ' + item.providerLabel : '')
      + (item.durationLabel ? ' · ' + item.durationLabel : '');
    capEl.textContent = item.caption || '';

    if (item.mediaType === 'video' && item.watchUrl && /^https?:\/\//i.test(item.watchUrl)) {
      watchEl.href = item.watchUrl;
      watchEl.textContent = 'Open on ' + (item.providerLabel || 'Video Platform') + ' ↗';
      watchEl.style.display = 'inline';
    } else {
      watchEl.style.display = 'none';
    }

    stageEl.innerHTML = '';
    if (item.mediaType === 'video' && item.embedUrl) {
      if (item.renderMode === 'native_video') {
        var vid = document.createElement('video');
        vid.src = item.embedUrl;
        if (item.thumbUrl) vid.poster = item.thumbUrl;
        vid.controls = true;
        vid.playsInline = true;
        vid.preload = 'metadata';
        vid.style.cssText = 'width:100%;max-height:65vh;background:#000;';
        stageEl.appendChild(vid);
      } else {
        var wrap = document.createElement('div');
        wrap.style.cssText = 'width:100%;aspect-ratio:16/9;max-height:65vh;';
        var ifr = document.createElement('iframe');
        ifr.src = item.embedUrl;
        ifr.title = item.caption || activeAlbum.title;
        ifr.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen');
        ifr.setAttribute('allowfullscreen', 'true');
        ifr.referrerPolicy = 'strict-origin-when-cross-origin';
        ifr.style.cssText = 'width:100%;height:100%;border:0;';
        wrap.appendChild(ifr);
        stageEl.appendChild(wrap);
      }
    } else {
      var img = document.createElement('img');
      img.src = item.url;
      img.alt = item.caption || activeAlbum.title;
      img.referrerPolicy = 'no-referrer';
      img.style.cssText = 'max-width:100%;max-height:65vh;object-fit:contain;display:block;';
      stageEl.appendChild(img);
    }

    stripEl.innerHTML = '';
    if (activeAlbum.items.length > 1) {
      activeAlbum.items.forEach(function (it, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = function () { activeIdx = idx; renderLightboxSlide(); };
        btn.style.cssText = 'position:relative;width:64px;height:44px;padding:0;border-radius:4px;overflow:hidden;flex-shrink:0;cursor:pointer;border:2px solid ' + (idx === activeIdx ? '#FBBF24' : '#334155') + ';opacity:' + (idx === activeIdx ? '1' : '0.65') + ';background:#1E293B;';
        var tImg = document.createElement('img');
        tImg.src = it.thumbUrl || it.url;
        tImg.alt = '';
        tImg.referrerPolicy = 'no-referrer';
        tImg.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
        btn.appendChild(tImg);
        if (it.mediaType === 'video') {
          var badge = document.createElement('span');
          badge.textContent = '▶';
          badge.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.4);color:#fff;font-size:0.75rem;';
          btn.appendChild(badge);
        }
        stripEl.appendChild(btn);
      });
    }
    modal.style.display = 'flex';
  }

  window.svcoerOpenAlbumLightbox = function (albumId, startIndex) {
    var info = albumsData[albumId];
    if (!info || !info.items || !info.items.length) return;
    info.albumId = albumId;
    activeAlbum = info;
    activeIdx = Math.max(0, Math.min(startIndex || 0, info.items.length - 1));
    renderLightboxSlide();
  };

  window.svcoerCopyGalleryLink = function () {
    if (!activeAlbum || !activeAlbum.items.length) return;
    var item = activeAlbum.items[activeIdx] || activeAlbum.items[0];
    var btn = document.getElementById('gallery-lightbox-copy');
    var url = window.location.origin + window.location.pathname + '?album=' + encodeURIComponent(activeAlbum.albumId || '') + '&item=' + encodeURIComponent(item.id || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        if (btn) {
          btn.textContent = 'Copied!';
          setTimeout(function () { btn.textContent = 'Copy Link'; }, 1800);
        }
      });
    }
  };

  window.svcoerStepLightbox = function (delta) {
    if (!activeAlbum || !activeAlbum.items.length) return;
    activeIdx = (activeIdx + delta + activeAlbum.items.length) % activeAlbum.items.length;
    renderLightboxSlide();
  };

  window.svcoerCloseAlbumLightbox = function () {
    var modal = document.getElementById('gallery-lightbox');
    var stageEl = document.getElementById('gallery-lightbox-stage');
    if (stageEl) stageEl.innerHTML = '';
    if (modal) modal.style.display = 'none';
  };

  document.addEventListener('keydown', function (ev) {
    var modal = document.getElementById('gallery-lightbox');
    if (!modal || modal.style.display !== 'flex') return;
    if (ev.key === 'Escape') window.svcoerCloseAlbumLightbox();
    else if (ev.key === 'ArrowLeft') window.svcoerStepLightbox(-1);
    else if (ev.key === 'ArrowRight') window.svcoerStepLightbox(1);
  });

  <?php if ($openAlbumId > 0): ?>
  if (albumsData[<?= $openAlbumId ?>]) {
    var targetItemId = <?= $openItemId ?>;
    var startAt = 0;
    if (targetItemId > 0 && albumsData[<?= $openAlbumId ?>].items) {
      for (var k = 0; k < albumsData[<?= $openAlbumId ?>].items.length; k++) {
        if (Number(albumsData[<?= $openAlbumId ?>].items[k].id) === targetItemId) {
          startAt = k;
          break;
        }
      }
    }
    window.svcoerOpenAlbumLightbox(<?= $openAlbumId ?>, startAt);
  }
  <?php endif; ?>
})();
</script>
<?php require_once __DIR__ . '/includes/footer.php'; ?>
