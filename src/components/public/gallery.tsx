"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Columns3, Film, Grid3x3, LayoutPanelTop, Pause, Play, Rows3 } from "lucide-react";
import type { DownloadPolicy, GalleryLayout, PhotoDTO } from "@/lib/types";
import type { Messages } from "@/i18n/messages";
import { columnsForWidth, justifiedLayout, masonryColumns, targetRowHeight } from "@/lib/layout/gallery-layout";
import { Lightbox } from "./lightbox";
import { cn } from "@/lib/utils";

type Props = {
  initial: { photos: PhotoDTO[]; nextOffset: number | null; total: number };
  eventSlug: string;
  albumSlug?: string | null;
  title: string;
  layout: GalleryLayout;
  t: Messages;
  locale: string;
  download: DownloadPolicy;
  canDownload: boolean;
  showExif: boolean;
  openPhotoId?: string | null;
};

const GAP = 6;

function Img({ p, sizes, className, style, eager }: { p: PhotoDTO; sizes: string; className?: string; style?: React.CSSProperties; eager?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <picture>
      {p.avifSrcSet && <source type="image/avif" srcSet={p.avifSrcSet} sizes={sizes} />}
      { }
      <img
        src={p.src}
        srcSet={p.srcSet}
        sizes={sizes}
        alt={p.alt}
        width={p.width}
        height={p.height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={eager ? "high" : "auto"}
        onLoad={() => setLoaded(true)}
        ref={(el) => { if (el?.complete && el.naturalWidth) setLoaded(true); }}
        data-loaded={loaded}
        className={cn("af-img af-zoom block size-full object-cover", className)}
        style={style}
      />
    </picture>
  );
}

/**
 * Gallery engine: justified / masonry / grid / editorial layouts, infinite scroll,
 * progressive loading, and a fullscreen viewer that updates the URL without navigation.
 */
export function Gallery(props: Props) {
  const { initial, eventSlug, albumSlug, t } = props;
  const [photos, setPhotos] = useState(initial.photos);
  const [nextOffset, setNextOffset] = useState(initial.nextOffset);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [layout, setLayout] = useState<GalleryLayout>(props.layout);
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState<number | null>(() => {
    const i = props.openPhotoId ? initial.photos.findIndex((x) => x.id === props.openPhotoId) : -1;
    return i >= 0 ? i : null;
  });
  const [autoplay, setAutoplay] = useState(false);
  const [slide, setSlide] = useState(0);
  const [slidePlaying, setSlidePlaying] = useState(true);
  const container = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const pushed = useRef(false);
  const galleryPath = `/events/${eventSlug}${albumSlug ? `/${albumSlug}` : ""}`;
  const photoPath = useCallback((id: string) => `/events/${eventSlug}/photos/${id}`, [eventSlug]);

  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const loadMore = useCallback(async () => {
    if (loading || nextOffset === null) return;
    setLoading(true);
    setError(false);
    try {
      const qs = new URLSearchParams({ event: eventSlug, offset: String(nextOffset) });
      if (albumSlug) qs.set("album", albumSlug);
      const res = await fetch(`/api/gallery?${qs}`);
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as { photos: PhotoDTO[]; nextOffset: number | null };
      setPhotos((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...page.photos.filter((x) => !seen.has(x.id))];
      });
      setNextOffset(page.nextOffset);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [loading, nextOffset, eventSlug, albumSlug]);

  // Infinite scroll
  useEffect(() => {
    const el = sentinel.current;
    if (!el || nextOffset === null) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && void loadMore(), { rootMargin: "1200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, nextOffset]);

  // Back button closes the viewer
  useEffect(() => {
    const onPop = () => { pushed.current = false; setOpen(null); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openAt = (i: number, play = false) => {
    setAutoplay(play);
    setOpen(i);
    const id = photos[i]?.id;
    if (id) { history.pushState({ lightbox: id }, "", photoPath(id)); pushed.current = true; }
  };
  const setIndex = (i: number) => {
    setOpen(i);
    const id = photos[i]?.id;
    if (id) history.replaceState({ lightbox: id }, "", photoPath(id));
  };
  const close = () => {
    setOpen(null);
    if (pushed.current) { pushed.current = false; history.back(); }
    else history.replaceState(null, "", galleryPath);
  };

  if (!photos.length) {
    return <p className="py-24 text-center text-muted">{t.gallery_empty}</p>;
  }

  const layoutButtons: [GalleryLayout, React.ElementType, string][] = [
    ["justified", Rows3, t.layout_justified], ["masonry", Columns3, t.layout_masonry],
    ["grid", Grid3x3, t.layout_grid], ["editorial", LayoutPanelTop, t.layout_editorial], ["slideshow", Film, t.slideshow],
  ];

  const tile = (p: PhotoDTO, i: number, style: React.CSSProperties, sizes: string, className?: string) => (
    <button
      key={p.id}
      type="button"
      onClick={() => openAt(i)}
      className={cn("group relative block overflow-hidden bg-surface focus-visible:z-10", className)}
      style={{ ...style, backgroundColor: p.color, backgroundImage: p.blur ? `url(${p.blur})` : undefined, backgroundSize: "cover" }}
      aria-label={p.alt || `${props.title} — ${i + 1}`}
      data-testid="gallery-photo"
    >
      <Img p={p} sizes={sizes} eager={i < 4} />
    </button>
  );

  // Server/no-JS fallback: CSS flex-grow justified rows (no layout maths needed).
  let body: React.ReactNode = (
    <div className="flex flex-wrap" style={{ gap: GAP }}>
      {photos.map((p, i) => {
        const r = p.width / p.height;
        return tile(p, i, { flexGrow: r, flexBasis: `${r * 240}px`, aspectRatio: `${p.width} / ${p.height}` }, "(max-width: 640px) 50vw, 25vw");
      })}
      <span style={{ flexGrow: 999999 }} />
    </div>
  );
  if (width > 0) {
    if (layout === "justified") {
      const rows = justifiedLayout(photos, width, targetRowHeight(width), GAP);
      body = (
        <div className="flex flex-col" style={{ gap: GAP }}>
          {rows.map((row, r) => (
            <div key={r} className="flex" style={{ gap: GAP, height: row.height }}>
              {row.items.map((it) => tile(photos[it.index], it.index, { width: it.width, height: it.height, flex: "none" }, `${Math.ceil(it.width)}px`))}
            </div>
          ))}
        </div>
      );
    } else if (layout === "masonry") {
      const cols = masonryColumns(photos, columnsForWidth(width));
      const colW = (width - GAP * (cols.length - 1)) / cols.length;
      body = (
        <div className="flex items-start" style={{ gap: GAP }}>
          {cols.map((col, c) => (
            <div key={c} className="flex flex-1 flex-col" style={{ gap: GAP }}>
              {col.map((i) => tile(photos[i], i, { aspectRatio: `${photos[i].width} / ${photos[i].height}` }, `${Math.ceil(colW)}px`))}
            </div>
          ))}
        </div>
      );
    } else if (layout === "grid") {
      const n = columnsForWidth(width) + (width > 1024 ? 1 : 0);
      body = (
        <div className="grid" style={{ gap: GAP, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {photos.map((p, i) => tile(p, i, { aspectRatio: "1 / 1" }, `${Math.ceil(width / n)}px`))}
        </div>
      );
    } else if (layout === "slideshow") {
      body = (
        <SlideshowStage
          photos={photos}
          index={Math.min(slide, photos.length - 1)}
          total={initial.total}
          playing={slidePlaying && open === null}
          onPlaying={setSlidePlaying}
          onIndex={(i) => { setSlide(i); if (i >= photos.length - 3) void loadMore(); }}
          onOpen={(i) => openAt(i)}
          t={t}
        />
      );
    } else {
      // Editorial: full-bleed landscape photos, portraits paired side by side.
      const blocks: React.ReactNode[] = [];
      for (let i = 0; i < photos.length; i++) {
        const p = photos[i];
        const portrait = p.height > p.width;
        const next = photos[i + 1];
        if (portrait && next && next.height > next.width && width >= 640) {
          blocks.push(
            <div key={p.id} className="grid grid-cols-2" style={{ gap: GAP }}>
              {tile(p, i, { aspectRatio: `${p.width} / ${p.height}` }, "50vw")}
              {tile(next, i + 1, { aspectRatio: `${next.width} / ${next.height}` }, "50vw")}
            </div>,
          );
          i++;
        } else {
          blocks.push(tile(p, i, { aspectRatio: `${p.width} / ${p.height}`, maxHeight: portrait ? "90vh" : undefined, marginInline: portrait ? "auto" : undefined, width: portrait ? "auto" : "100%" }, "100vw", portrait ? "mx-auto" : ""));
        }
      }
      body = <div className="flex flex-col" style={{ gap: GAP * 4 }}>{blocks}</div>;
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1" role="group" aria-label={t.gallery_layout}>
          {layoutButtons.map(([key, Icon, label]) => (
            <button key={key} type="button" onClick={() => setLayout(key)} aria-pressed={layout === key} title={label} aria-label={label}
              className={cn("grid size-10 place-items-center border transition-colors", layout === key ? "border-accent text-accent" : "border-transparent text-muted hover:text-fg")}>
              <Icon className="size-4" />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => openAt(0, true)} className="inline-flex h-10 items-center gap-2 px-3 text-sm font-semibold text-muted hover:text-fg">
          <Play className="size-4" />{t.lightbox_play}
        </button>
      </div>

      <div ref={container} className="min-h-[50vh]" data-testid="gallery" data-layout={layout}>{body}</div>

      <div ref={sentinel} aria-hidden className="h-px" />
      {nextOffset !== null && (
        <div className="mt-10 flex justify-center">
          <button type="button" onClick={() => void loadMore()} disabled={loading} className="h-11 border border-fg/25 px-6 text-sm font-semibold hover:border-fg disabled:opacity-50" data-testid="load-more">
            {loading ? t.gallery_loading : error ? `${t.gallery_load_more} ↻` : t.gallery_load_more}
          </button>
        </div>
      )}

      {open !== null && (
        <Lightbox
          photos={photos}
          index={open}
          onIndex={setIndex}
          onClose={close}
          onNeedMore={() => void loadMore()}
          total={initial.total}
          photoPath={photoPath}
          title={props.title}
          t={t}
          locale={props.locale}
          download={props.download}
          canDownload={props.canDownload}
          showExif={props.showExif}
          autoplay={autoplay}
        />
      )}
    </div>
  );
}

/**
 * Slideshow layout: one large photo at a time (natural proportions, never cropped), auto-advancing,
 * with a thumbnail strip. Pauses for reduced motion and while the fullscreen viewer is open.
 */
function SlideshowStage({ photos, index, total, playing, onPlaying, onIndex, onOpen, t }: {
  photos: PhotoDTO[]; index: number; total: number; playing: boolean; onPlaying: (v: boolean) => void;
  onIndex: (i: number) => void; onOpen: (i: number) => void; t: Messages;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const p = photos[index];
  const go = useCallback((d: number) => onIndex((index + d + photos.length) % photos.length), [index, onIndex, photos.length]);
  useEffect(() => {
    if (!playing || photos.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => go(1), 5000);
    return () => clearTimeout(id);
  }, [playing, go, photos.length]);
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [index]);
  if (!p) return null;
  return (
    <div data-testid="slideshow">
      <div className="relative flex h-[72svh] items-center justify-center bg-black/40">
        <button type="button" onClick={() => onOpen(index)} className="relative h-full w-full" aria-label={p.alt || `${index + 1} / ${total}`} data-testid="gallery-photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={p.id} src={p.full || p.src} srcSet={p.srcSet} sizes="100vw" alt={p.alt} className="mx-auto h-full w-full animate-fade object-contain" />
        </button>
        <button type="button" onClick={() => go(-1)} aria-label={t.lightbox_prev} className="absolute left-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center bg-black/50 text-white hover:bg-black/80"><ChevronLeft className="size-5" /></button>
        <button type="button" onClick={() => go(1)} aria-label={t.lightbox_next} className="absolute right-2 top-1/2 grid size-11 -translate-y-1/2 place-items-center bg-black/50 text-white hover:bg-black/80"><ChevronRight className="size-5" /></button>
        <div className="absolute bottom-3 left-3 flex items-center gap-3 bg-black/60 px-3 py-1.5 text-xs font-semibold tabular-nums text-white">
          <button type="button" onClick={() => onPlaying(!playing)} aria-label={playing ? t.lightbox_pause : t.lightbox_play}>
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </button>
          <span data-testid="slideshow-counter">{index + 1} / {total}</span>
        </div>
      </div>
      <div ref={strip} className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
        {photos.map((x, i) => (
          <button key={x.id} type="button" data-i={i} onClick={() => onIndex(i)} aria-label={`${i + 1}`} aria-current={i === index}
            className={cn("h-16 shrink-0 overflow-hidden border-2 sm:h-20", i === index ? "border-accent" : "border-transparent opacity-60 hover:opacity-100")}
            style={{ aspectRatio: `${x.width} / ${x.height}`, backgroundColor: x.color }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={x.thumb} alt="" loading="lazy" className="size-full object-cover" />
          </button>
        ))}
      </div>
    </div>
  );
}
