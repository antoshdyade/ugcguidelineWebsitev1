import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSeedDatabase } from '../data/seedDatabase';
import { searchCmsContent, validateUploadMeta } from './cmsLogic';
import { migrateDatabaseInPlace } from './collegeFeaturesLogic';
import { getUploadSizeLimitBytes, isVideoFileMeta } from './imageCrop';
import { buildMySqlDumpFromCmsDatabase } from './sqlDumpGenerator';
import { getVideoSourceLabel, parseGalleryVideoInput } from './videoEmbed';

describe('Picture & Video Gallery — video embed parser & security', () => {
  it('parses YouTube watch, short, Shorts, Live, Playlist, and start time URLs cleanly', () => {
    const ytWatch = parseGalleryVideoInput('https://www.youtube.com/watch?v=M7lc1UVf-VE&t=1m30s');
    assert.equal(ytWatch.valid, true);
    assert.equal(ytWatch.source, 'youtube');
    assert.equal(ytWatch.renderMode, 'iframe');
    assert.equal(ytWatch.embedUrl, 'https://www.youtube.com/embed/M7lc1UVf-VE?start=90&rel=0');
    assert.equal(ytWatch.autoThumbnailUrl, 'https://img.youtube.com/vi/M7lc1UVf-VE/hqdefault.jpg');

    const ytShort = parseGalleryVideoInput('https://youtu.be/dQw4w9WgXcQ');
    assert.equal(ytShort.valid, true);
    assert.equal(ytShort.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');

    const ytShorts = parseGalleryVideoInput('https://www.youtube.com/shorts/abcDEF12345');
    assert.equal(ytShorts.valid, true);
    assert.equal(ytShorts.embedUrl, 'https://www.youtube.com/embed/abcDEF12345?rel=0');

    const ytLive = parseGalleryVideoInput('https://www.youtube.com/live/xyz98765432');
    assert.equal(ytLive.valid, true);
    assert.equal(ytLive.embedUrl, 'https://www.youtube.com/embed/xyz98765432?rel=0');

    const ytList = parseGalleryVideoInput('https://www.youtube.com/playlist?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf');
    assert.equal(ytList.valid, true);
    assert.match(ytList.embedUrl, /videoseries\?list=PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf/);

    const ytHash = parseGalleryVideoInput('https://www.youtube.com/watch?v=M7lc1UVf-VE#t=2m10s');
    assert.equal(ytHash.valid, true);
    assert.equal(ytHash.embedUrl, 'https://www.youtube.com/embed/M7lc1UVf-VE?start=130&rel=0');
  });

  it('parses Vimeo, Dailymotion, Google Drive, Streamable, Loom, Facebook, TED, Wistia, Archive.org, Instagram, Twitch, Rumble, and iframe embeds', () => {
    const vimeo = parseGalleryVideoInput('https://vimeo.com/76979871');
    assert.equal(vimeo.valid, true);
    assert.equal(vimeo.source, 'vimeo');
    assert.equal(vimeo.embedUrl, 'https://player.vimeo.com/video/76979871');

    const vimeoUnlisted = parseGalleryVideoInput('https://vimeo.com/76979871/abcdef1234');
    assert.equal(vimeoUnlisted.valid, true);
    assert.equal(vimeoUnlisted.embedUrl, 'https://player.vimeo.com/video/76979871?h=abcdef1234');

    const dm = parseGalleryVideoInput('https://www.dailymotion.com/video/x84sh87');
    assert.equal(dm.valid, true);
    assert.equal(dm.source, 'dailymotion');
    assert.equal(dm.embedUrl, 'https://www.dailymotion.com/embed/video/x84sh87');
    assert.equal(dm.autoThumbnailUrl, 'https://www.dailymotion.com/thumbnail/video/x84sh87');

    const gdrive = parseGalleryVideoInput('https://drive.google.com/file/d/1A2B3C4D5E6F_gH/view?usp=sharing');
    assert.equal(gdrive.valid, true);
    assert.equal(gdrive.source, 'google_drive');
    assert.equal(gdrive.embedUrl, 'https://drive.google.com/file/d/1A2B3C4D5E6F_gH/preview');

    const streamable = parseGalleryVideoInput('https://streamable.com/abc123');
    assert.equal(streamable.valid, true);
    assert.equal(streamable.source, 'streamable');
    assert.equal(streamable.embedUrl, 'https://streamable.com/e/abc123');

    const loom = parseGalleryVideoInput('https://www.loom.com/share/7a8b9c0d1e2f');
    assert.equal(loom.valid, true);
    assert.equal(loom.source, 'loom');
    assert.equal(loom.embedUrl, 'https://www.loom.com/embed/7a8b9c0d1e2f');

    const fb = parseGalleryVideoInput('https://www.facebook.com/watch/?v=1234567890');
    assert.equal(fb.valid, true);
    assert.equal(fb.source, 'facebook');
    assert.match(fb.embedUrl, /^https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=/);

    const ted = parseGalleryVideoInput('https://www.ted.com/talks/sir_ken_robinson_do_schools_kill_creativity');
    assert.equal(ted.valid, true);
    assert.equal(ted.source, 'ted');
    assert.equal(ted.embedUrl, 'https://embed.ted.com/talks/sir_ken_robinson_do_schools_kill_creativity');

    const wistia = parseGalleryVideoInput('https://svcoer.wistia.com/medias/e4a27b971d');
    assert.equal(wistia.valid, true);
    assert.equal(wistia.source, 'wistia');
    assert.equal(wistia.embedUrl, 'https://fast.wistia.net/embed/iframe/e4a27b971d');

    const arch = parseGalleryVideoInput('https://archive.org/details/engineering_convocation_2026');
    assert.equal(arch.valid, true);
    assert.equal(arch.source, 'archive');
    assert.equal(arch.embedUrl, 'https://archive.org/embed/engineering_convocation_2026');

    const ig = parseGalleryVideoInput('https://www.instagram.com/reel/CxYZ123AbC/');
    assert.equal(ig.valid, true);
    assert.equal(ig.source, 'instagram');
    assert.equal(ig.embedUrl, 'https://www.instagram.com/reel/CxYZ123AbC/embed');

    const twitch = parseGalleryVideoInput('https://www.twitch.tv/videos/2049581723');
    assert.equal(twitch.valid, true);
    assert.equal(twitch.source, 'twitch');
    assert.equal(twitch.embedUrl, 'https://player.twitch.tv/?video=2049581723&autoplay=false');

    const rumble = parseGalleryVideoInput('https://rumble.com/embed/v3abcd1/');
    assert.equal(rumble.valid, true);
    assert.equal(rumble.source, 'rumble');

    const iframeSnippet = parseGalleryVideoInput(
      '<iframe width="560" height="315" src="https://media.university.edu/embed/convocation-2026" allowfullscreen></iframe>',
    );
    assert.equal(iframeSnippet.valid, true);
    assert.equal(iframeSnippet.source, 'embed_url');
    assert.equal(iframeSnippet.embedUrl, 'https://media.university.edu/embed/convocation-2026');
  });

  it('supports uploaded /uploads/ videos and direct external MP4/WebM streams', () => {
    const localUpload = parseGalleryVideoInput('/uploads/1700000000-campus-tour.mp4');
    assert.equal(localUpload.valid, true);
    assert.equal(localUpload.renderMode, 'native_video');
    assert.equal(localUpload.source, 'upload');
    assert.equal(getVideoSourceLabel(localUpload.source), 'Uploaded Video');

    const extMp4 = parseGalleryVideoInput('https://cdn.svcoer.edu.in/media/lab-demo.webm');
    assert.equal(extMp4.valid, true);
    assert.equal(extMp4.renderMode, 'native_video');
    assert.equal(extMp4.source, 'external_mp4');
  });

  it('blocks XSS schemes, path traversal, and loopback/private SSRF targets', () => {
    assert.equal(parseGalleryVideoInput('javascript:alert(1)').valid, false);
    assert.equal(parseGalleryVideoInput('data:text/html,<script>alert(1)</script>').valid, false);
    assert.equal(parseGalleryVideoInput('http://localhost:8080/internal.mp4').valid, false);
    assert.equal(parseGalleryVideoInput('http://127.0.0.1/admin').valid, false);
    assert.equal(parseGalleryVideoInput('https://192.168.1.50/stream.mp4').valid, false);
    assert.equal(parseGalleryVideoInput('/uploads/../secrets.mp4').valid, false);
    assert.equal(parseGalleryVideoInput('<iframe src="javascript:alert(1)"></iframe>').valid, false);
  });
});

describe('Video upload validation, migration, global search & SQL export', () => {
  it('enforces configurable video upload limit and rejects dangerous double extensions', () => {
    assert.equal(isVideoFileMeta('convocation.mp4', 'video/mp4'), true);
    assert.equal(isVideoFileMeta('robotics.mov', ''), true);

    const maxBytes = getUploadSizeLimitBytes({ maxVideoUploadMb: 25 }, 'video');
    assert.equal(maxBytes, 25 * 1024 * 1024);

    const ok = validateUploadMeta('campus-walkthrough.mp4', 'video/mp4', 8 * 1024 * 1024, maxBytes);
    assert.equal(ok.valid, true);

    const tooLarge = validateUploadMeta('giant-video.mp4', 'video/mp4', 30 * 1024 * 1024, maxBytes);
    assert.equal(tooLarge.valid, false);

    const doubleExt = validateUploadMeta('shell.php.mp4', 'video/mp4', 1024 * 1024, maxBytes);
    assert.equal(doubleExt.valid, false);
  });

  it('migrates legacy v17 database to v18 with Picture & Video Gallery labels, video limit, and seeded videos', () => {
    const seed = createSeedDatabase();
    const db = createSeedDatabase();
    db.schemaVersion = 17;
    delete db.settings.maxVideoUploadMb;
    if (db.settings.portalMenuItems) {
      db.settings.portalMenuItems = db.settings.portalMenuItems.map((m) =>
        m.url === '/gallery' ? { ...m, label: 'Picture Gallery' } : m,
      );
    }
    db.gallery = db.gallery.map((alb) => ({
      ...alb,
      photos: alb.photos.filter((p) => p.mediaType !== 'video' && !p.videoUrl),
    }));

    const { db: migrated, upgraded } = migrateDatabaseInPlace(db, seed);
    assert.equal(upgraded, true);
    assert.equal(migrated.settings.maxVideoUploadMb, 50);
    const galMenu = migrated.settings.portalMenuItems?.find((m) => m.url === '/gallery');
    assert.equal(galMenu?.label, 'Picture & Video Gallery');
    const totalVideos = migrated.gallery.reduce(
      (sum, alb) => sum + alb.photos.filter((p) => p.mediaType === 'video').length,
      0,
    );
    assert.ok(totalVideos >= 2);
  });

  it('indexes gallery albums and videos in global search and exports full video columns in MySQL dump', () => {
    const db = createSeedDatabase();
    const hits = searchCmsContent('Virtual Campus Tour', db);
    assert.ok(hits.some((h) => h.type === 'gallery' && h.url.includes('/gallery?album=1')));

    const sql = buildMySqlDumpFromCmsDatabase(db);
    assert.match(sql, /`media_type`/);
    assert.match(sql, /`video_url`/);
    assert.match(sql, /`video_source`/);
    assert.match(sql, /`duration_label`/);
    assert.match(sql, /https:\/\/www\.youtube\.com\/watch\?v=aqz-KE-bpKQ/);
    assert.match(sql, /https:\/\/vimeo\.com\/76979871/);
    assert.match(sql, /maxVideoUploadMb/);
    assert.match(sql, /max_video_mb/);
  });
});
