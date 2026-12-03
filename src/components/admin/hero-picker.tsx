"use client";
import { useState, useTransition } from "react";
import { saveHeroPhotos } from "@/app/admin/actions/settings";
import { Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Item = { id: string; name: string; event: string; published: boolean; thumb: string };

export function HeroPicker({ items, initial }: { items: Item[]; initial: string[] }) {
  const [chosen, setChosen] = useState<string[]>(initial.filter((id) => items.some((i) => i.id === id)));
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!items.length) return <p className="text-sm text-muted">No featured photos yet. Feature some in the Photo Library first.</p>;
  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {items.map((it) => {
          const pos = chosen.indexOf(it.id);
          return (
            <li key={it.id}>
              <button type="button" aria-pressed={pos >= 0} onClick={() => setChosen(pos >= 0 ? chosen.filter((x) => x !== it.id) : [...chosen, it.id].slice(0, 12))}
                className={cn("relative block aspect-square w-full overflow-hidden border-2", pos >= 0 ? "border-accent" : "border-transparent")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {it.thumb && <img src={it.thumb} alt={it.name} className={cn("size-full object-cover", !it.published && "opacity-40")} />}
                {pos >= 0 && <span className="absolute left-1 top-1 grid size-6 place-items-center bg-accent text-xs font-bold text-[#101010]">{pos + 1}</span>}
              </button>
              <p className="mt-1 truncate text-[10px] text-muted">{it.event}{!it.published && " · unpublished"}</p>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-3">
        <Button variant="primary" disabled={pending} onClick={() => start(async () => { const r = await saveHeroPhotos({ heroPhotoIds: chosen }); setMsg(r.message); })}>
          {pending ? "Saving…" : `Save hero selection (${chosen.length})`}
        </Button>
        {msg && <span role="status" className="text-sm text-emerald-300">{msg}</span>}
      </div>
    </div>
  );
}
