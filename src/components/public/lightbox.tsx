"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Info, Pause, Play, X, ZoomIn, ZoomOut } from "lucide-react";
import type { PhotoDTO, DownloadPolicy } from "@/lib/types";
import type { Messages } from "@/i18n/messages";
import { ShareMenu, track } from "./share";
import { cn, formatDate } from "@/lib/utils";

type Props = {
  photos: PhotoDTO[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onNeedMore?: () => void;
  total: number;
  photoPath: (id: string) => string;
  title: string;
  t: Messages;
  locale: string;
  download: DownloadPolicy;
  canDownload: boolean;
  showExif: boolean;
  autoplay?: boolean;
};

const SLIDE_MS = 5000;

/**
 * Fullscreen viewer: keyboard (←/→/Esc/Space/I/Z), swipe, double-tap zoom with pan,
 * counter, slideshow, share, optional download and EXIF. Renders above the gallery,
 * so closing it returns to the exact scroll position.
 */
export function Lightbox(p: Props) {
  const { photos, index, onIndex, onClose, onNeedMore, total, t } = p;
  const photo = photos[index];
  const [playing, setPlaying] = useState(!!p.autoplay);
  const [info, setInfo] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const pointer = useRef<{ x: number; y: number; px: number; py: number; t: number; id: number } | null>(null);
  const lastTap = useRef(0);
  const dialog = useRef<HTMLDivElement>(null);

  const go = useCallback((dir: 1 | -1) => {
    const next = index + dir;
    if (next < 0 || next >= photos.length) return;
    setZoom(1); setPan({ x: 0, y: 0 }); setLoaded(false);
    onIndex(next);
  }, [index, photos.length, onIndex]);

  // Fetch the next page before the visitor reaches the end.
  useEffect(() => {
    if (index >= photos.length - 4 && photos.length < total) onNeedMore?.();
  }, [index, photos.length, total, onNeedMore]);

  // Preload neighbours for instant navigation.
  useEffect(() => {
    for (const i of [index + 1, index - 1, index + 2]) {
      const n = photos[i];
      if (n) { const img = new Image(); img.decoding = "async"; img.srcset = n.srcSet; img.sizes = "100vw"; img.src = n.src; }
    }
    if (photo) track("photo_view", { photoId: photo.id, eventId: photo.eventId });
  }, [index, photos, photo]);

  // Slideshow
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      if (index < photos.length - 1) go(1);
      else setPlaying(false);
    }, SLIDE_MS);
    return () => clearTimeout(id);
  }, [playing, index, photos.length, go]);

  // Keyboard + focus management + scroll lock
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " ") { e.preventDefault(); setPlaying((x) => !x); }
      else if (e.key.toLowerCase() === "i") setInfo((x) => !x);
      else if (e.key.toLowerCase() === "z") setZoom((z) => (z > 1 ? 1 : 2.5));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [go, onClose]);

  if (!photo) return null;

  function onPointerDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    pointer.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, t: Date.now(), id: e.pointerId };
  }
  function onPointerMove(e: React.PointerEvent) {
    const s = pointer.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (zoom > 1) setPan({ x: s.px + dx, y: s.py + dy });
    else setDragX(dx);
  }
  function onPointerUp(e: React.PointerEvent) {
    const s = pointer.current;
    pointer.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    const dt = Date.now() - s.t;
    setDragX(0);
    if (zoom === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { go(dx < 0 ? 1 : -1); return; }
    if (zoom === 1 && dy > 120 && Math.abs(dy) > Math.abs(dx)) { onClose(); return; } // swipe down to close
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && dt < 300) {
      const now = Date.now();
      if (now - lastTap.current < 300) { setZoom((z) => (z > 1 ? 1 : 2.5)); setPan({ x: 0, y: 0 }); lastTap.current = 0; }
      else lastTap.current = now;
    }
  }

  const btn = "grid size-11 place-items-center text-fg/80 hover:text-fg hover:bg-fg/10 transition-colors";
  const exif = photo.exif ?? {};
  const exifLine = [exif.camera, exif.lens, exif.focalLength, exif.aperture, exif.shutter, exif.iso ? `ISO ${exif.iso}` : ""].filter(Boolean).join(" · ");

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`${p.title} — ${index + 1} / ${total}`}
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex flex-col bg-[#0a0a0a] text-[#f5f5f5] outline-none animate-fade"
      data-testid="lightbox"
    >
      <div className="relative z-10 flex items-center justify-between gap-2 px-2 py-2 sm:px-4">
        <p className="px-2 font-display text-sm tabular-nums tracking-wider" aria-live="polite" data-testid="lightbox-counter">
          {index + 1} <span className="text-fg/50">/ {total}</span>
        </p>
        <div className="flex items-center gap-1">
          <button className={cn(btn, "hidden sm:grid")} aria-label={zoom > 1 ? t.lightbox_zoom : t.lightbox_zoom} onClick={() => { setZoom((z) => (z > 1 ? 1 : 2.5)); setPan({ x: 0, y: 0 }); }}>
            {zoom > 1 ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}
          </button>
          <button className={btn} aria-label={playing ? t.lightbox_pause : t.lightbox_play} aria-pressed={playing} onClick={() => setPlaying((x) => !x)}>
            {playing ? <Pause className="size-5" /> : <Play className="size-5" />}
          </button>
          <button className={btn} aria-label={t.lightbox_info} aria-pressed={info} onClick={() => setInfo((x) => !x)}><Info className="size-5" /></button>
          {p.canDownload && (
            <a className={btn} aria-label={t.download} href={`/api/download/photo/${photo.id}?size=${p.download.allowWeb ? "web" : "original"}`} data-testid="lightbox-download">
              <Download className="size-5" />
            </a>
          )}
          <ShareMenu path={p.photoPath(photo.id)} title={p.title} labels={t} eventId={photo.eventId} photoId={photo.id} showQr={false} className="mx-1 [&>button]:h-9 [&>button]:border-fg/20" />
          <button className={btn} aria-label={t.lightbox_close} onClick={onClose} data-testid="lightbox-close"><X className="size-6" /></button>
        </div>
      </div>

      <div
        className="relative flex-1 touch-none select-none overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { pointer.current = null; setDragX(0); }}
        onDoubleClick={() => { setZoom((z) => (z > 1 ? 1 : 2.5)); setPan({ x: 0, y: 0 }); }}
        data-testid="lightbox-stage"
      >
        <div className="absolute inset-0 grid place-items-center p-0 sm:px-16 sm:pb-6" style={{ transform: `translateX(${dragX}px)`, transition: dragX ? "none" : "transform .25s ease" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={photo.id}
            src={photo.full || photo.src}
            srcSet={photo.srcSet}
            sizes="100vw"
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            draggable={false}
            onLoad={() => setLoaded(true)}
            className="max-h-full max-w-full object-contain transition-[opacity,transform] duration-300"
            style={{
              opacity: loaded ? 1 : 0.35,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              cursor: zoom > 1 ? "grab" : "zoom-in",
              backgroundImage: photo.blur ? `url(${photo.blur})` : undefined,
              backgroundSize: "cover",
            }}
          />
        </div>
        {index > 0 && (
          <button className="absolute left-2 top-1/2 hidden -translate-y-1/2 sm:grid size-12 place-items-center bg-black/30 text-white hover:bg-black/60" aria-label={t.lightbox_prev} onClick={() => go(-1)} data-testid="lightbox-prev">
            <ChevronLeft className="size-7" />
          </button>
        )}
        {index < photos.length - 1 && (
          <button className="absolute right-2 top-1/2 hidden -translate-y-1/2 sm:grid size-12 place-items-center bg-black/30 text-white hover:bg-black/60" aria-label={t.lightbox_next} onClick={() => go(1)} data-testid="lightbox-next">
            <ChevronRight className="size-7" />
          </button>
        )}
      </div>

      {(info || photo.caption || photo.photographer) && (
        <div className={cn("relative z-10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 text-sm sm:px-6", info && "border-t border-white/10 bg-black/60")}>
          {photo.caption && <p className="max-w-3xl">{photo.caption}</p>}
          <p className="mt-1 text-xs text-white/60">
            {photo.photographer && <>{t.credit}: {photo.photographer}</>}
            {info && photo.takenAt && <> · {formatDate(photo.takenAt, p.locale, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}</>}
          </p>
          {info && p.showExif && exifLine && <p className="mt-1 font-mono text-[11px] text-white/60">{exifLine}</p>}
          {info && p.canDownload && (
            <p className="mt-2 flex gap-4 text-xs">
              {p.download.allowWeb && <a className="underline-offset-4 hover:underline" href={`/api/download/photo/${photo.id}?size=web`}>{t.download_web}</a>}
              {p.download.allowOriginal && <a className="underline-offset-4 hover:underline" href={`/api/download/photo/${photo.id}?size=original`}>{t.download_original}</a>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
