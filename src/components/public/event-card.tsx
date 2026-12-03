import Link from "next/link";
import { Lock } from "lucide-react";
import type { EventCard as Card, PhotoDTO } from "@/lib/types";
import type { Messages } from "@/i18n/messages";
import { cn, formatDateRange } from "@/lib/utils";

export function Photo({ p, sizes, className, priority }: { p: PhotoDTO; sizes: string; className?: string; priority?: boolean }) {
  return (
    <picture>
      {p.avifSrcSet && <source type="image/avif" srcSet={p.avifSrcSet} sizes={sizes} />}
      { }
      <img src={p.src} srcSet={p.srcSet} sizes={sizes} alt={p.alt} width={p.width} height={p.height}
        loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async"
        className={cn("block size-full object-cover", className)} />
    </picture>
  );
}

export function EventCard({ e, t, locale, size = "md", priority }: { e: Card; t: Messages; locale: string; size?: "md" | "lg"; priority?: boolean }) {
  return (
    <Link href={`/events/${e.slug}`} className="group block" data-testid="event-card">
      <div className={cn("relative overflow-hidden bg-surface", size === "lg" ? "aspect-[4/5] sm:aspect-[16/10]" : "aspect-[4/5]")}
        style={e.cover ? { backgroundColor: e.cover.color, backgroundImage: e.cover.blur ? `url(${e.cover.blur})` : undefined, backgroundSize: "cover" } : undefined}>
        {e.cover ? (
          <Photo p={e.cover} sizes={size === "lg" ? "(max-width: 768px) 100vw, 66vw" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"}
            className="transition-transform duration-700 group-hover:scale-[1.03]" priority={priority} />
        ) : (
          <div className="grid size-full place-items-center"><span className="af-logo text-3xl text-fg/10">AF<span className="dot">.</span></span></div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
        <div className="absolute left-3 top-3 flex gap-2">
          {e.isFeatured && <span className="bg-accent px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#101010]">{t.featured}</span>}
          {e.isPasswordProtected && <span className="inline-flex items-center gap-1 bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white"><Lock className="size-3" />{t.protected}</span>}
        </div>
        <p className="absolute bottom-3 right-3 font-display text-xs font-semibold tabular-nums text-white/80">{e.photoCount} {e.photoCount === 1 ? t.photo : t.photos}</p>
      </div>
      <div className="mt-3">
        <p className="eyebrow">{[formatDateRange(e.date, e.endDate, locale), e.location].filter(Boolean).join(" — ")}</p>
        <h3 className={cn("mt-1 font-display font-bold leading-tight tracking-tight transition-colors group-hover:text-accent", size === "lg" ? "text-3xl sm:text-5xl" : "text-xl sm:text-2xl")}>{e.title}</h3>
        {e.categories.length > 0 && <p className="mt-1 text-xs text-muted">{e.categories.map((c) => c.name).join(" · ")}</p>}
      </div>
    </Link>
  );
}
