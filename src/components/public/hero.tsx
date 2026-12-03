"use client";
import { useEffect, useState } from "react";
import type { PhotoDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Fullscreen hero. With several photos it crossfades (rotating mode), pausing for reduced motion. */
export function HeroImages({ photos }: { photos: PhotoDTO[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (photos.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((x) => (x + 1) % photos.length), 6500);
    return () => clearInterval(id);
  }, [photos.length]);
  return (
    <div className="absolute inset-0" aria-hidden>
      {photos.map((p, idx) => (
        <picture key={p.id}>
          {p.avifSrcSet && <source type="image/avif" srcSet={p.avifSrcSet} sizes="100vw" />}
          { }
          <img
            src={p.full || p.src}
            srcSet={p.srcSet}
            sizes="100vw"
            alt=""
            loading={idx === 0 ? "eager" : "lazy"}
            fetchPriority={idx === 0 ? "high" : "low"}
            className={cn("absolute inset-0 size-full object-cover transition-opacity duration-[1600ms] ease-out", idx === i ? "opacity-100" : "opacity-0")}
            style={{ backgroundColor: p.color }}
          />
        </picture>
      ))}
    </div>
  );
}
