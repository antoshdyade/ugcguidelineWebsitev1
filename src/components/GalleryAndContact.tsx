import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Mail,
  MapPin,
  Phone,
  Play,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { SocialIconLinks, SocialShareBar } from './SocialMediaWidgets';
import { sortByOrder } from '../lib/cmsLogic';
import { getVideoSourceLabel, parseGalleryVideoInput } from '../lib/videoEmbed';
import type { GalleryAlbum, GalleryMediaItem, SiteSettings, TelephoneEntry } from '../types/cms';

function resolveMediaType(item: GalleryMediaItem): 'photo' | 'video' {
  return item.mediaType === 'video' || Boolean(item.videoUrl) ? 'video' : 'photo';
}

function resolveMediaThumb(item: GalleryMediaItem, albumCover?: string): string {
  if (item.imageUrl && item.imageUrl.trim()) return item.imageUrl.trim();
  if (item.videoUrl) {
    const parsed = parseGalleryVideoInput(item.videoUrl);
    if (parsed.autoThumbnailUrl) return parsed.autoThumbnailUrl;
  }
  return albumCover || '';
}

export function GalleryView({
  albums,
  settings,
  initialAlbumId,
  initialMediaType,
  initialItemId,
}: {
  albums: GalleryAlbum[];
  settings?: SiteSettings;
  initialAlbumId?: string | number;
  initialMediaType?: string;
  initialItemId?: string | number;
}) {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photos' | 'videos'>(
    initialMediaType === 'videos' || initialMediaType === 'photos' ? initialMediaType : 'all',
  );
  const [query, setQuery] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightboxMediaTab, setLightboxMediaTab] = useState<'all' | 'photos' | 'videos'>('all');
  const [lightbox, setLightbox] = useState<{
    album: GalleryAlbum;
    items: GalleryMediaItem[];
    index: number;
  } | null>(null);

  const markImgFailed = (key: string) => {
    setFailedImages((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  useEffect(() => {
    if (initialMediaType === 'videos' || initialMediaType === 'photos' || initialMediaType === 'all') {
      setMediaFilter(initialMediaType);
    }
  }, [initialMediaType]);

  useEffect(() => {
    if (!initialAlbumId || albums.length === 0) return;
    const targetId = Number(initialAlbumId);
    const targetItemNum = initialItemId ? Number(initialItemId) : null;
    const found = albums.find((a) => a.id === targetId);
    if (found && found.photos.length > 0) {
      const sortedPhotos = sortByOrder(found.photos);
      const hasTargetItem =
        targetItemNum !== null && sortedPhotos.some((p) => p.id === targetItemNum);
      const baseList =
        hasTargetItem || mediaFilter === 'all'
          ? sortedPhotos
          : sortedPhotos.filter((p) =>
              mediaFilter === 'videos' ? resolveMediaType(p) === 'video' : resolveMediaType(p) === 'photo',
            );
      const list = baseList.length > 0 ? baseList : sortedPhotos;
      const startIndex = hasTargetItem
        ? Math.max(0, list.findIndex((p) => p.id === targetItemNum))
        : 0;
      setLightboxMediaTab(hasTargetItem ? 'all' : mediaFilter);
      setLightbox({ album: found, items: list, index: startIndex });
    }
  }, [initialAlbumId, initialItemId, albums]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      } else if (e.key === 'ArrowLeft' && lightbox.items.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null,
        );
      } else if (e.key === 'ArrowRight' && lightbox.items.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const totals = useMemo(() => {
    let photos = 0;
    let videos = 0;
    for (const a of albums) {
      for (const item of a.photos || []) {
        if (resolveMediaType(item) === 'video') videos += 1;
        else photos += 1;
      }
    }
    return { photos, videos };
  }, [albums]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(albums.map((a) => a.category).filter(Boolean)))],
    [albums],
  );

  const visibleAlbums = useMemo(() => {
    const q = query.trim().toLowerCase();
    return albums.filter((album) => {
      if (activeCategory !== 'All' && album.category !== activeCategory) return false;
      const items = album.photos || [];
      if (mediaFilter === 'videos' && !items.some((p) => resolveMediaType(p) === 'video')) return false;
      if (mediaFilter === 'photos' && !items.some((p) => resolveMediaType(p) === 'photo')) return false;
      if (!q) return true;
      return (
        album.title.toLowerCase().includes(q) ||
        (album.description || '').toLowerCase().includes(q) ||
        album.category.toLowerCase().includes(q) ||
        items.some((p) => p.caption.toLowerCase().includes(q) || p.altText.toLowerCase().includes(q))
      );
    });
  }, [albums, activeCategory, mediaFilter, query]);

  const directVideoEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{ album: GalleryAlbum; item: GalleryMediaItem; indexInVideos: number }> = [];
    for (const album of albums) {
      if (activeCategory !== 'All' && album.category !== activeCategory) continue;
      const sortedPhotos = sortByOrder(album.photos || []);
      const albumVideos = sortedPhotos.filter((p) => resolveMediaType(p) === 'video');
      albumVideos.forEach((item, idx) => {
        if (
          q &&
          !item.caption.toLowerCase().includes(q) &&
          !album.title.toLowerCase().includes(q) &&
          !album.category.toLowerCase().includes(q)
        ) {
          return;
        }
        out.push({ album: { ...album, photos: sortedPhotos }, item, indexInVideos: idx });
      });
    }
    return out;
  }, [albums, activeCategory, query]);

  const openAlbumLightbox = (
    album: GalleryAlbum,
    preferredIndex = 0,
    forcedType?: 'all' | 'photos' | 'videos',
  ) => {
    const allItems = sortByOrder(album.photos || []);
    if (allItems.length === 0) return;
    const filterMode = forcedType ?? mediaFilter;
    const filteredItems =
      filterMode === 'all'
        ? allItems
        : allItems.filter((p) =>
            filterMode === 'videos' ? resolveMediaType(p) === 'video' : resolveMediaType(p) === 'photo',
          );
    const items = filteredItems.length > 0 ? filteredItems : allItems;
    setLightboxMediaTab(filteredItems.length > 0 ? filterMode : 'all');
    setCopiedLink(false);
    setLightbox({
      album: { ...album, photos: allItems },
      items,
      index: Math.max(0, Math.min(preferredIndex, items.length - 1)),
    });
  };

  const activeItem = lightbox ? lightbox.items[lightbox.index] : null;
  const activeIsVideo = activeItem ? resolveMediaType(activeItem) === 'video' : false;
  const parsedActiveVideo = useMemo(() => {
    if (!activeItem || !activeIsVideo) return null;
    return parseGalleryVideoInput(activeItem.videoUrl || activeItem.imageUrl);
  }, [activeItem, activeIsVideo]);

  return (
    <div className="max-w-[1380px] mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-stone-200 dark:border-slate-800">
        <div className="space-y-1.5">
          <p className="text-xs uppercase tracking-widest text-stone-500 dark:text-slate-400">
            UGC Section 5(i) · Campus Photo &amp; Video Archive
          </p>
          <h1 className="font-display text-3xl font-bold text-stone-900 dark:text-white">
            Picture &amp; Video Gallery
          </h1>
          <p className="text-xs text-stone-500 dark:text-slate-400 tabular-nums">
            {albums.length} Albums · {totals.photos} Photos · {totals.videos} Videos
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-stone-400 dark:text-slate-500 absolute left-3 top-2.5" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search albums, photos, videos..."
              aria-label="Search gallery albums and videos"
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-stone-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Filter by media type">
            {(
              [
                { key: 'all', label: 'All Media' },
                { key: 'photos', label: 'Photos' },
                { key: 'videos', label: `Videos (${totals.videos})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMediaFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                  mediaFilter === tab.key
                    ? 'text-white border-transparent'
                    : 'bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:border-stone-400 dark:hover:border-slate-500'
                }`}
                style={mediaFilter === tab.key ? { backgroundColor: 'var(--primary-color)' } : undefined}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
              activeCategory === cat
                ? 'bg-stone-900 text-white border-stone-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                : 'bg-white dark:bg-slate-900 border-stone-200 dark:border-slate-700 text-stone-700 dark:text-slate-300 hover:border-stone-400 dark:hover:border-slate-500'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Direct Video Showcase (when Videos tab active or featured videos exist under All Media) */}
      {(mediaFilter === 'videos' || (mediaFilter === 'all' && directVideoEntries.length > 0)) && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
              <Film className="w-5 h-5 text-amber-700 dark:text-amber-400" />
              <span>Campus Videos &amp; Recorded Highlights</span>
            </h2>
            {mediaFilter === 'all' && directVideoEntries.length > 3 && (
              <button
                type="button"
                onClick={() => setMediaFilter('videos')}
                className="text-xs font-semibold hover:underline whitespace-nowrap shrink-0"
                style={{ color: 'var(--primary-color)' }}
              >
                View All {directVideoEntries.length} Videos
              </button>
            )}
          </div>

          {directVideoEntries.length === 0 ? (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-stone-500 dark:text-slate-400">
              No videos matched the selected category or search query.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(mediaFilter === 'videos' ? directVideoEntries : directVideoEntries.slice(0, 3)).map(
                ({ album, item, indexInVideos }) => {
                  const thumb = resolveMediaThumb(item, album.coverUrl);
                  const imgKey = `vid-${album.id}-${item.id}`;
                  const sourceLabel = getVideoSourceLabel(item.videoSource);
                  return (
                    <article
                      key={`${album.id}-${item.id}`}
                      className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const albumVideos = (album.photos || []).filter(
                            (p) => resolveMediaType(p) === 'video',
                          );
                          setLightbox({
                            album,
                            items: mediaFilter === 'videos' ? albumVideos : album.photos,
                            index:
                              mediaFilter === 'videos'
                                ? indexInVideos
                                : Math.max(0, album.photos.findIndex((p) => p.id === item.id)),
                          });
                        }}
                        className="w-full text-left group"
                      >
                        <div className="relative aspect-video overflow-hidden bg-slate-900">
                          {thumb && !failedImages[imgKey] ? (
                            <img
                              src={thumb}
                              alt={item.altText || item.caption}
                              referrerPolicy="no-referrer"
                              onError={() => markImgFailed(imgKey)}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-300 p-4 text-center">
                              <Film className="w-8 h-8 text-amber-400" />
                              <span className="text-xs font-medium line-clamp-2">{item.caption}</span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-slate-950/30 group-hover:bg-slate-950/45 transition-colors flex items-center justify-center">
                            <span className="w-12 h-12 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                              <Play className="w-5 h-5 fill-current ml-0.5" />
                            </span>
                          </div>
                        </div>
                        <div className="p-4 space-y-1">
                          <p className="text-xs text-stone-500 dark:text-slate-400 tabular-nums">
                            {sourceLabel}
                            {item.durationLabel ? ` · ${item.durationLabel}` : ''} · {album.category}
                          </p>
                          <h3 className="font-display text-base font-bold text-stone-900 dark:text-white group-hover:underline line-clamp-2">
                            {item.caption}
                          </h3>
                          <p className="text-xs text-stone-500 dark:text-slate-400 line-clamp-1">
                            Album: {album.title}
                          </p>
                        </div>
                      </button>
                    </article>
                  );
                },
              )}
            </div>
          )}
        </section>
      )}

      {/* Albums Grid */}
      {mediaFilter !== 'videos' && (
        <section className="space-y-4">
          {visibleAlbums.length === 0 ? (
            <div className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-stone-500 dark:text-slate-400">
              No gallery albums matched your filter criteria.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {visibleAlbums.map((album) => {
                const items = album.photos || [];
                const photoCount = items.filter((p) => resolveMediaType(p) === 'photo').length;
                const videoCount = items.filter((p) => resolveMediaType(p) === 'video').length;
                const coverKey = `alb-${album.id}`;
                return (
                  <article
                    key={album.id}
                    className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => openAlbumLightbox(album, 0)}
                      className="w-full text-left group block"
                    >
                      <div className="relative h-52 overflow-hidden bg-stone-200 dark:bg-slate-800">
                        {album.coverUrl && !failedImages[coverKey] ? (
                          <img
                            src={album.coverUrl}
                            alt={album.title}
                            referrerPolicy="no-referrer"
                            onError={() => markImgFailed(coverKey)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-stone-500 dark:text-slate-400 p-4 text-center">
                            <ImageIcon className="w-8 h-8" />
                            <span className="text-xs font-medium">{album.title}</span>
                          </div>
                        )}
                        {videoCount > 0 && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/80 text-white flex items-center justify-center"
                          >
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          </span>
                        )}
                      </div>
                    </button>
                    <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                      <button
                        type="button"
                        onClick={() => openAlbumLightbox(album, 0)}
                        className="w-full text-left group space-y-1.5"
                      >
                        <p className="text-xs text-stone-500 dark:text-slate-400 tabular-nums">
                          {album.category} · {album.eventDate} · {photoCount} Photos
                          {videoCount > 0 ? ` · ${videoCount} Videos` : ''}
                        </p>
                        <h2 className="font-display text-lg font-bold text-stone-900 dark:text-white group-hover:underline">
                          {album.title}
                        </h2>
                        {album.description && (
                          <p className="text-xs text-stone-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            {album.description}
                          </p>
                        )}
                      </button>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openAlbumLightbox(album, 0)}
                          className="flex-1 py-1.5 px-3 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-semibold text-stone-700 dark:text-slate-200 hover:border-stone-400 whitespace-nowrap"
                        >
                          Browse Album
                        </button>
                        {videoCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openAlbumLightbox(album, 0, 'videos')}
                            className="inline-flex items-center gap-1 py-1.5 px-3 rounded-lg text-xs font-semibold text-white whitespace-nowrap shrink-0"
                            style={{ backgroundColor: 'var(--primary-color)' }}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Videos ({videoCount})</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Dual Photo & Video Cinema Lightbox Modal */}
      {lightbox && activeItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.album.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightbox(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/92 flex items-center justify-center p-3 sm:p-5"
        >
          <div className="max-w-5xl w-full bg-slate-900 rounded-xl border border-slate-700 overflow-hidden text-white shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{lightbox.album.title}</h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  {activeIsVideo ? 'Video' : 'Photo'} {lightbox.index + 1} of {lightbox.items.length}
                  {activeIsVideo && parsedActiveVideo?.valid ? ` · ${parsedActiveVideo.providerLabel}` : ''}
                  {activeItem.durationLabel ? ` · ${activeItem.durationLabel}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(() => {
                  const albAll = lightbox.album.photos || [];
                  const albPhotos = albAll.filter((p) => resolveMediaType(p) === 'photo');
                  const albVideos = albAll.filter((p) => resolveMediaType(p) === 'video');
                  if (albPhotos.length > 0 && albVideos.length > 0) {
                    return (
                      <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
                        {(
                          [
                            ['all', `All (${albAll.length})`, albAll],
                            ['photos', `Photos (${albPhotos.length})`, albPhotos],
                            ['videos', `Videos (${albVideos.length})`, albVideos],
                          ] as const
                        ).map(([tKey, tLabel, subset]) => (
                          <button
                            key={tKey}
                            type="button"
                            onClick={() => {
                              setLightboxMediaTab(tKey);
                              setLightbox((prev) => (prev ? { ...prev, items: subset, index: 0 } : null));
                            }}
                            className={`px-2 py-1 rounded font-semibold whitespace-nowrap ${
                              lightboxMediaTab === tKey
                                ? 'bg-amber-500 text-slate-950'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {tLabel}
                          </button>
                        ))}
                      </div>
                    );
                  }
                  return null;
                })()}
                <button
                  type="button"
                  onClick={() => {
                    const url = `${window.location.origin}/gallery?album=${lightbox.album.id}&item=${activeItem.id}`;
                    navigator.clipboard?.writeText(url).then(() => {
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 2000);
                    }).catch(() => undefined);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
                {settings && (
                  <SocialShareBar
                    title={`${lightbox.album.title} - ${activeItem.caption}`}
                    summary={lightbox.album.description || activeItem.caption}
                    settings={settings}
                    location="portal"
                    isShareable={lightbox.album.isShareable !== false}
                    compact
                  />
                )}
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  aria-label="Close gallery lightbox"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="relative bg-black flex items-center justify-center min-h-[320px] max-h-[68vh]">
              {activeIsVideo && parsedActiveVideo?.valid ? (
                parsedActiveVideo.renderMode === 'native_video' ? (
                  <video
                    key={parsedActiveVideo.embedUrl}
                    src={parsedActiveVideo.embedUrl}
                    poster={resolveMediaThumb(activeItem, lightbox.album.coverUrl) || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-[65vh] bg-black"
                  >
                    Your browser does not support HTML5 video playback.
                  </video>
                ) : (
                  <div className="w-full aspect-video max-h-[65vh]">
                    <iframe
                      key={parsedActiveVideo.embedUrl}
                      src={parsedActiveVideo.embedUrl}
                      title={activeItem.caption || lightbox.album.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="w-full h-full border-0"
                    />
                  </div>
                )
              ) : (
                (() => {
                  const lbKey = `lb-${lightbox.album.id}-${activeItem.id}`;
                  if (activeItem.imageUrl && !failedImages[lbKey]) {
                    return (
                      <img
                        src={activeItem.imageUrl}
                        alt={activeItem.altText || activeItem.caption}
                        referrerPolicy="no-referrer"
                        onError={() => markImgFailed(lbKey)}
                        className="max-h-[65vh] w-auto object-contain"
                      />
                    );
                  }
                  return (
                    <div className="py-16 px-6 text-center text-slate-300 space-y-2">
                      <ImageIcon className="w-10 h-10 mx-auto text-slate-500" />
                      <p className="text-sm font-medium">{activeItem.caption}</p>
                    </div>
                  );
                })()
              )}

              {lightbox.items.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous media item"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index - 1 + prev.items.length) % prev.items.length,
                            }
                          : null,
                      )
                    }
                    className="absolute left-3 p-2 rounded-full bg-slate-900/85 hover:bg-slate-800 text-white border border-slate-700/70"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next media item"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null,
                      )
                    }
                    className="absolute right-3 p-2 rounded-full bg-slate-900/85 hover:bg-slate-800 text-white border border-slate-700/70"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-100">{activeItem.caption}</p>
              {activeIsVideo &&
                parsedActiveVideo?.valid &&
                parsedActiveVideo.watchUrl &&
                parsedActiveVideo.watchUrl.startsWith('http') && (
                  <a
                    href={parsedActiveVideo.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    <span>Open on {parsedActiveVideo.providerLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
            </div>

            {lightbox.items.length > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-800 bg-slate-950/70 flex items-center gap-2 overflow-x-auto">
                {lightbox.items.map((item, idx) => {
                  const isVid = resolveMediaType(item) === 'video';
                  const thumb = resolveMediaThumb(item, lightbox.album.coverUrl);
                  const stripKey = `strip-${lightbox.album.id}-${item.id}`;
                  const isActive = idx === lightbox.index;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLightbox((prev) => (prev ? { ...prev, index: idx } : null))}
                      aria-label={`View ${isVid ? 'video' : 'photo'}: ${item.caption}`}
                      className={`relative w-16 h-11 rounded overflow-hidden shrink-0 border-2 transition-all bg-slate-800 ${
                        isActive ? 'border-amber-400 opacity-100' : 'border-transparent opacity-60 hover:opacity-95'
                      }`}
                    >
                      {thumb && !failedImages[stripKey] ? (
                        <img
                          src={thumb}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(stripKey)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          {isVid ? <Film className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
                        </div>
                      )}
                      {isVid && (
                        <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 text-white fill-current" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


export function ContactView({
  settings,
  directory,
}: {
  settings: SiteSettings;
  directory: TelephoneEntry[];
}) {
  const [dirSearch, setDirSearch] = useState('');

  const filteredDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (row) =>
        row.section.toLowerCase().includes(q) ||
        row.officerName.toLowerCase().includes(q) ||
        row.designation.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q),
    );
  }, [directory, dirSearch]);

  return (
    <div className="max-w-[1380px] mx-auto px-4 py-8 space-y-8">
      <div className="pb-4 border-b border-stone-200 dark:border-slate-800">
        <p className="text-xs uppercase tracking-widest text-stone-500 dark:text-slate-400">
          UGC Section 5(j) · Official Institutional Contact &amp; Telephone Directory
        </p>
        <h1 className="font-display text-3xl font-bold text-stone-900 dark:text-white mt-1">
          Contact Us &amp; Campus Directory
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
            Campus Address &amp; Helplines
          </h2>
          <div className="space-y-3 text-sm text-stone-700 dark:text-slate-300">
            <p className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-1" />
              <span>{settings.address}</span>
            </p>
            <p className="flex items-center gap-2.5 tabular-nums">
              <Phone className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Main Board: {settings.phone}</span>
            </p>
            <p className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Official Email: {settings.email}</span>
            </p>
            <p className="flex items-center gap-2.5 tabular-nums">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                24x7 Emergency: {settings.emergencyHelpline} · Anti-Ragging: {settings.antiRaggingHelpline}
              </span>
            </p>
          </div>
          <SocialIconLinks settings={settings} variant="contact" />
        </div>

        <div className="lg:col-span-7 rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden min-h-[280px]">
          <iframe
            title={`${settings.shortCode || settings.institutionName || 'Campus'} Location Map`}
            src={`https://maps.google.com/maps?q=${encodeURIComponent(settings.mapEmbedQuery)}&t=&z=13&ie=UTF8&iwloc=&output=embed`}
            className="w-full h-full min-h-[280px] border-0"
            loading="lazy"
          />
        </div>
      </div>

      {/* Searchable Telephone Directory */}
      <section className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 border-b border-stone-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900 dark:text-white">
              Institutional Telephone Directory
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Direct extensions, office contacts, and official email addresses
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={dirSearch}
              onChange={(e) => setDirSearch(e.target.value)}
              placeholder="Search section, officer, email..."
              aria-label="Search telephone directory"
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-800/70 text-left text-xs uppercase tracking-wider text-stone-500 dark:text-slate-400">
                <th className="py-3 px-4">Office / Section</th>
                <th className="py-3 px-4">Officer Name</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4 tabular-nums">Ext.</th>
                <th className="py-3 px-4 tabular-nums">Direct Phone</th>
                <th className="py-3 px-4">Email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-slate-800">
              {filteredDirectory.map((row) => (
                <tr key={row.id}>
                  <td className="py-3 px-4 font-semibold text-stone-900 dark:text-white">{row.section}</td>
                  <td className="py-3 px-4">{row.officerName}</td>
                  <td className="py-3 px-4 text-stone-600 dark:text-slate-300">{row.designation}</td>
                  <td className="py-3 px-4 font-mono-tabular">{row.extension}</td>
                  <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">{row.directPhone}</td>
                  <td className="py-3 px-4 text-stone-600 dark:text-slate-300">{row.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
