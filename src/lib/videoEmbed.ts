import type { GalleryVideoSource } from '../types/cms';

export interface ParsedVideoEmbedResult {
  valid: boolean;
  reason?: string;
  renderMode: 'iframe' | 'native_video';
  source: GalleryVideoSource;
  providerLabel: string;
  embedUrl: string;
  watchUrl: string;
  autoThumbnailUrl?: string;
  videoId?: string;
}

const DIRECT_VIDEO_EXT_RE = /\.(?:mp4|webm|ogg|ogv|mov|m4v)(?:[?#].*)?$/i;

export function extractIframeEmbedSrc(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/<iframe\b/i.test(trimmed)) {
    const doubleMatch = trimmed.match(/\bsrc\s*=\s*"([^"]+)"/i);
    if (doubleMatch?.[1]) return doubleMatch[1].trim();
    const singleMatch = trimmed.match(/\bsrc\s*=\s*'([^']+)'/i);
    if (singleMatch?.[1]) return singleMatch[1].trim();
  }
  return trimmed;
}

function parseStartSeconds(raw: string | null): number {
  if (!raw) return 0;
  const val = raw.trim().toLowerCase();
  if (/^\d+$/.test(val)) return Math.max(0, Number(val));
  let total = 0;
  const h = val.match(/(\d+)h/);
  const m = val.match(/(\d+)m/);
  const s = val.match(/(\d+)s/);
  if (h) total += Number(h[1]) * 3600;
  if (m) total += Number(m[1]) * 60;
  if (s) total += Number(s[1]);
  return total;
}

export function getVideoSourceLabel(source?: string): string {
  switch (source) {
    case 'youtube':
      return 'YouTube';
    case 'vimeo':
      return 'Vimeo';
    case 'dailymotion':
      return 'Dailymotion';
    case 'google_drive':
      return 'Google Drive';
    case 'streamable':
      return 'Streamable';
    case 'loom':
      return 'Loom';
    case 'facebook':
      return 'Facebook Video';
    case 'ted':
      return 'TED Talk';
    case 'wistia':
      return 'Wistia';
    case 'archive':
      return 'Archive.org';
    case 'twitch':
      return 'Twitch';
    case 'instagram':
      return 'Instagram';
    case 'rumble':
      return 'Rumble';
    case 'upload':
      return 'Uploaded Video';
    case 'external_mp4':
      return 'Direct Video';
    case 'embed_url':
      return 'Embedded Video';
    default:
      return 'Video';
  }
}

export function parseGalleryVideoInput(rawInput: string): ParsedVideoEmbedResult {
  const extracted = extractIframeEmbedSrc(rawInput);
  if (!extracted) {
    return {
      valid: false,
      reason: 'Video file upload, platform URL, or embed snippet is required.',
      renderMode: 'iframe',
      source: 'embed_url',
      providerLabel: 'Video',
      embedUrl: '',
      watchUrl: '',
    };
  }

  if (/^(?:javascript|data|vbscript|file):/i.test(extracted) || extracted.includes('..')) {
    return {
      valid: false,
      reason: 'Blocked unsafe video URL scheme or path.',
      renderMode: 'iframe',
      source: 'embed_url',
      providerLabel: 'Video',
      embedUrl: '',
      watchUrl: '',
    };
  }

  // Self-hosted uploaded video (/uploads/...)
  if (
    extracted.startsWith('/uploads/') ||
    extracted.startsWith('uploads/')
  ) {
    if (!DIRECT_VIDEO_EXT_RE.test(extracted)) {
      return {
        valid: false,
        reason: 'Uploaded video must be MP4, WebM, MOV, or M4V format.',
        renderMode: 'native_video',
        source: 'upload',
        providerLabel: 'Uploaded Video',
        embedUrl: '',
        watchUrl: '',
      };
    }
    const cleanLocal = extracted.startsWith('/') ? extracted : `/${extracted}`;
    return {
      valid: true,
      renderMode: 'native_video',
      source: 'upload',
      providerLabel: 'Uploaded Video',
      embedUrl: cleanLocal,
      watchUrl: cleanLocal,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(extracted);
  } catch {
    return {
      valid: false,
      reason: 'Please enter a valid https:// video URL, embed code, or upload an MP4/WebM video file.',
      renderMode: 'iframe',
      source: 'embed_url',
      providerLabel: 'Video',
      embedUrl: '',
      watchUrl: '',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: false,
      reason: 'Only http:// or https:// video links and /uploads/ files are allowed.',
      renderMode: 'iframe',
      source: 'embed_url',
      providerLabel: 'Video',
      embedUrl: '',
      watchUrl: '',
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(?:1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return {
      valid: false,
      reason: 'Private or loopback hostnames are not permitted in external video URLs.',
      renderMode: 'iframe',
      source: 'embed_url',
      providerLabel: 'Video',
      embedUrl: '',
      watchUrl: '',
    };
  }

  // Direct HTML5 Video File over HTTPS/HTTP
  if (DIRECT_VIDEO_EXT_RE.test(parsed.pathname)) {
    return {
      valid: true,
      renderMode: 'native_video',
      source: 'external_mp4',
      providerLabel: 'Direct Video',
      embedUrl: parsed.href,
      watchUrl: parsed.href,
    };
  }

  // 1. YouTube (watch, youtu.be, shorts, live, embed, /v/, /e/, youtube-nocookie)
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com'
  ) {
    let vid = '';
    if (host === 'youtu.be') {
      vid = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (
      parsed.pathname.startsWith('/shorts/') ||
      parsed.pathname.startsWith('/live/') ||
      parsed.pathname.startsWith('/embed/') ||
      parsed.pathname.startsWith('/v/') ||
      parsed.pathname.startsWith('/e/')
    ) {
      vid = parsed.pathname.split('/')[2] || '';
    } else {
      vid = parsed.searchParams.get('v') || '';
    }
    const cleanVid = vid.replace(/[^A-Za-z0-9_-]/g, '');
    if (cleanVid.length >= 6) {
      const hashTimeMatch = parsed.hash.match(/t=([^&]+)/i);
      const startSec = parseStartSeconds(
        parsed.searchParams.get('t') ||
          parsed.searchParams.get('start') ||
          hashTimeMatch?.[1] ||
          null,
      );
      const qs = startSec > 0 ? `?start=${startSec}&rel=0` : '?rel=0';
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'youtube',
        providerLabel: 'YouTube',
        videoId: cleanVid,
        embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(cleanVid)}${qs}`,
        watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(cleanVid)}`,
        autoThumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(cleanVid)}/hqdefault.jpg`,
      };
    }
    // YouTube playlist support (?list=PL...)
    const listId = (parsed.searchParams.get('list') || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (listId.length >= 6) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'youtube',
        providerLabel: 'YouTube Playlist',
        videoId: listId,
        embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}`,
        watchUrl: parsed.href,
      };
    }
  }

  // 2. Vimeo (including private/unlisted hash e.g. vimeo.com/123456789/abcdef1234)
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const segs = parsed.pathname.split('/').filter(Boolean);
    const numIdx = segs.findIndex((s) => /^\d+$/.test(s));
    const numericId = numIdx >= 0 ? segs[numIdx] : '';
    const nextSeg = numIdx >= 0 ? segs[numIdx + 1] : '';
    const unlistedHash =
      nextSeg && /^[a-f0-9]{6,}$/i.test(nextSeg)
        ? nextSeg
        : (parsed.searchParams.get('h') || '').replace(/[^A-Za-z0-9]/g, '');
    if (numericId) {
      const hashQs = unlistedHash ? `?h=${encodeURIComponent(unlistedHash)}` : '';
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'vimeo',
        providerLabel: 'Vimeo',
        videoId: numericId,
        embedUrl: `https://player.vimeo.com/video/${numericId}${hashQs}`,
        watchUrl: unlistedHash
          ? `https://vimeo.com/${numericId}/${unlistedHash}`
          : `https://vimeo.com/${numericId}`,
      };
    }
  }

  // 3. Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    let dmId = '';
    if (host === 'dai.ly') {
      dmId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.includes('/embed/video/')) {
      dmId = parsed.pathname.split('/embed/video/')[1]?.split('/')[0] || '';
    } else if (parsed.pathname.includes('/video/')) {
      dmId = parsed.pathname.split('/video/')[1]?.split('_')[0]?.split('/')[0] || '';
    }
    const cleanDm = dmId.replace(/[^A-Za-z0-9]/g, '');
    if (cleanDm) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'dailymotion',
        providerLabel: 'Dailymotion',
        videoId: cleanDm,
        embedUrl: `https://www.dailymotion.com/embed/video/${encodeURIComponent(cleanDm)}`,
        watchUrl: `https://www.dailymotion.com/video/${encodeURIComponent(cleanDm)}`,
        autoThumbnailUrl: `https://www.dailymotion.com/thumbnail/video/${encodeURIComponent(cleanDm)}`,
      };
    }
  }

  // 4. Google Drive Video
  if (host === 'drive.google.com') {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
    const driveId = (fileMatch?.[1] || parsed.searchParams.get('id') || '').replace(/[^A-Za-z0-9_-]/g, '');
    if (driveId) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'google_drive',
        providerLabel: 'Google Drive',
        videoId: driveId,
        embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
        watchUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`,
      };
    }
  }

  // 5. Streamable
  if (host === 'streamable.com') {
    const segs = parsed.pathname.split('/').filter(Boolean);
    const rawId = segs[0] === 'e' ? segs[1] : segs[0];
    const cleanId = (rawId || '').replace(/[^A-Za-z0-9]/g, '');
    if (cleanId) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'streamable',
        providerLabel: 'Streamable',
        videoId: cleanId,
        embedUrl: `https://streamable.com/e/${encodeURIComponent(cleanId)}`,
        watchUrl: `https://streamable.com/${encodeURIComponent(cleanId)}`,
      };
    }
  }

  // 6. Loom
  if (host === 'loom.com') {
    const segs = parsed.pathname.split('/').filter(Boolean);
    const id = (segs[0] === 'share' || segs[0] === 'embed' ? segs[1] : '').replace(/[^A-Za-z0-9]/g, '');
    if (id) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'loom',
        providerLabel: 'Loom',
        videoId: id,
        embedUrl: `https://www.loom.com/embed/${encodeURIComponent(id)}`,
        watchUrl: `https://www.loom.com/share/${encodeURIComponent(id)}`,
      };
    }
  }

  // 7. Facebook Video / Watch
  if (host === 'facebook.com' || host === 'fb.watch' || host === 'm.facebook.com') {
    const embedHref =
      parsed.pathname === '/plugins/video.php'
        ? parsed.href
        : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(parsed.href)}&show_text=0`;
    return {
      valid: true,
      renderMode: 'iframe',
      source: 'facebook',
      providerLabel: 'Facebook Video',
      embedUrl: embedHref,
      watchUrl: parsed.href,
    };
  }

  // 8. TED Talks
  if (host === 'ted.com' || host === 'embed.ted.com') {
    const cleanPath = parsed.pathname.replace(/^\/+/, '');
    if (cleanPath.startsWith('talks/')) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'ted',
        providerLabel: 'TED Talk',
        embedUrl: `https://embed.ted.com/${cleanPath}`,
        watchUrl: `https://www.ted.com/${cleanPath}`,
      };
    }
  }

  // 9. Wistia
  if (host.endsWith('wistia.com') || host === 'fast.wistia.net') {
    const match =
      parsed.pathname.match(/\/(?:medias|embed\/iframe|embed\/medias)\/([A-Za-z0-9]+)/i) ||
      parsed.searchParams.get('wvideo')?.match(/^([A-Za-z0-9]+)$/);
    const wistiaId = match?.[1];
    if (wistiaId) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'wistia',
        providerLabel: 'Wistia',
        videoId: wistiaId,
        embedUrl: `https://fast.wistia.net/embed/iframe/${encodeURIComponent(wistiaId)}`,
        watchUrl: parsed.href,
      };
    }
  }

  // 10. Internet Archive (archive.org)
  if (host === 'archive.org') {
    const segs = parsed.pathname.split('/').filter(Boolean);
    if ((segs[0] === 'details' || segs[0] === 'embed') && segs[1]) {
      const archId = segs[1].replace(/[^A-Za-z0-9._-]/g, '');
      if (archId) {
        return {
          valid: true,
          renderMode: 'iframe',
          source: 'archive',
          providerLabel: 'Archive.org',
          videoId: archId,
          embedUrl: `https://archive.org/embed/${encodeURIComponent(archId)}`,
          watchUrl: `https://archive.org/details/${encodeURIComponent(archId)}`,
        };
      }
    }
  }

  // 11. Instagram Reels / Video Posts
  if (host === 'instagram.com' || host === 'instagr.am') {
    const igMatch = parsed.pathname.match(/^\/(reel|reels|tv|p)\/([A-Za-z0-9_-]+)/);
    if (igMatch?.[2]) {
      const kind = igMatch[1] === 'reels' ? 'reel' : igMatch[1];
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'instagram',
        providerLabel: 'Instagram',
        videoId: igMatch[2],
        embedUrl: `https://www.instagram.com/${kind}/${encodeURIComponent(igMatch[2])}/embed`,
        watchUrl: `https://www.instagram.com/${kind}/${encodeURIComponent(igMatch[2])}/`,
      };
    }
  }

  // 12. Twitch VODs
  if (host === 'twitch.tv' || host === 'player.twitch.tv') {
    const vidMatch = parsed.pathname.match(/\/videos\/(\d+)/);
    const vodId = vidMatch?.[1] || parsed.searchParams.get('video')?.replace(/\D/g, '') || '';
    if (vodId) {
      return {
        valid: true,
        renderMode: 'iframe',
        source: 'twitch',
        providerLabel: 'Twitch',
        videoId: vodId,
        embedUrl: `https://player.twitch.tv/?video=${encodeURIComponent(vodId)}&autoplay=false`,
        watchUrl: `https://www.twitch.tv/videos/${encodeURIComponent(vodId)}`,
      };
    }
  }

  // 13. Rumble Embed
  if (host === 'rumble.com' && parsed.pathname.startsWith('/embed/')) {
    return {
      valid: true,
      renderMode: 'iframe',
      source: 'rumble',
      providerLabel: 'Rumble',
      embedUrl: parsed.href,
      watchUrl: parsed.href,
    };
  }

  // 14. Any other HTTPS embed / iframe URL (Microsoft Stream, OneDrive, SharePoint, Panopto, institutional server, etc.)
  return {
    valid: true,
    renderMode: 'iframe',
    source: 'embed_url',
    providerLabel: host,
    embedUrl: parsed.href,
    watchUrl: parsed.href,
  };
}
