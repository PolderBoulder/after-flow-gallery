"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Globe, Link2, Mail, MessageCircle, QrCode, Share2 } from "lucide-react";
import type { Messages } from "@/i18n/messages";
import { cn } from "@/lib/utils";

type ShareLabels = Pick<Messages, "share" | "share_copy" | "share_copied" | "share_whatsapp" | "share_facebook" | "share_email" | "share_native" | "share_qr">;

export function track(kind: "share" | "photo_view" | "event_view" | "page_view", data: { eventId?: string; photoId?: string; albumId?: string } = {}) {
  try {
    const body = JSON.stringify({ kind, ...data, path: location.pathname, referrer: document.referrer || undefined });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([body], { type: "application/json" }));
    else void fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
  } catch { /* analytics must never break the page */ }
}

const noopSubscribe = () => () => {};

/** Share popover: native share (mobile), copy link, WhatsApp, Facebook, email, QR. */
export function ShareMenu({ path, title, labels, eventId, photoId, className, align = "right", showQr = true }: {
  path: string; title: string; labels: ShareLabels; eventId?: string; photoId?: string; className?: string; align?: "left" | "right"; showQr?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const canNative = useSyncExternalStore(noopSubscribe, () => !!navigator.share, () => false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const url = () => `${window.location.origin}${path}`;
  const done = () => track("share", { eventId, photoId });
  const item = "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-fg/[0.06]";

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={async () => {
          if (canNative && window.matchMedia("(pointer: coarse)").matches) {
            try { await navigator.share({ title, url: url() }); done(); return; } catch { /* cancelled → fall back to menu */ }
          }
          setOpen((o) => !o);
        }}
        className="inline-flex h-10 items-center gap-2 border border-fg/25 px-4 text-sm font-semibold hover:border-fg"
      >
        <Share2 className="size-4" aria-hidden />{labels.share}
      </button>
      {open && (
        <div role="menu" className={cn("absolute z-50 mt-2 w-56 border border-line bg-surface py-1 shadow-2xl animate-fade", align === "right" ? "right-0" : "left-0")}>
          {canNative && <button role="menuitem" className={item} onClick={async () => { try { await navigator.share({ title, url: url() }); done(); } catch {} setOpen(false); }}><Share2 className="size-4" />{labels.share_native}</button>}
          <button role="menuitem" className={item} onClick={async () => {
            try { await navigator.clipboard.writeText(url()); } catch { window.prompt(labels.share_copy, url()); }
            setCopied(true); done(); setTimeout(() => { setCopied(false); setOpen(false); }, 1200);
          }}>{copied ? <Check className="size-4 text-accent" /> : <Link2 className="size-4" />}<span aria-live="polite">{copied ? labels.share_copied : labels.share_copy}</span></button>
          <a role="menuitem" className={item} target="_blank" rel="noopener noreferrer" onClick={done}
            href={`https://wa.me/?text=${encodeURIComponent(`${title} ${typeof window !== "undefined" ? url() : path}`)}`}><MessageCircle className="size-4" />{labels.share_whatsapp}</a>
          <a role="menuitem" className={item} target="_blank" rel="noopener noreferrer" onClick={done}
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(typeof window !== "undefined" ? url() : path)}`}><Globe className="size-4" />{labels.share_facebook}</a>
          <a role="menuitem" className={item} onClick={done}
            href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(typeof window !== "undefined" ? url() : path)}`}><Mail className="size-4" />{labels.share_email}</a>
          {showQr && <a role="menuitem" className={item} href={`/api/qr?path=${encodeURIComponent(path)}&theme=light&download=1`}><QrCode className="size-4" />{labels.share_qr}</a>}
        </div>
      )}
    </div>
  );
}
