"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bulkPhotoAction, updatePhotoMeta } from "@/app/admin/actions/photos";
import { Button, Checkbox, Field, Input, Select, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Initial = {
  id: string; title: string; caption: string; alt_text: string; photographer_id: string;
  is_published: boolean; is_featured: boolean; status: string; tags: string;
};

export function PhotoEditor({ initial, photographers, canFeature }: { initial: Initial; photographers: { id: string; name: string }[]; canFeature: boolean }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updatePhotoMeta({ ...v });
          setMsg({ ok: r.ok, text: r.message });
          router.refresh();
        });
      }}
    >
      <Field label="Title"><Input value={v.title} maxLength={200} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
      <Field label="Caption"><Textarea value={v.caption} rows={2} maxLength={2000} onChange={(e) => setV({ ...v, caption: e.target.value })} /></Field>
      <Field label="Alt text" hint="Describes the photo for screen readers and search engines."><Input value={v.alt_text} maxLength={500} onChange={(e) => setV({ ...v, alt_text: e.target.value })} /></Field>
      <Field label="Photographer">
        <Select value={v.photographer_id} onChange={(e) => setV({ ...v, photographer_id: e.target.value })}>
          <option value="">— None —</option>
          {photographers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </Field>
      {canFeature && <Field label="Tags" hint="Comma separated."><Input value={v.tags} onChange={(e) => setV({ ...v, tags: e.target.value })} /></Field>}
      <Checkbox label="Published" checked={v.is_published} disabled={v.status !== "ready"} onChange={(e) => setV({ ...v, is_published: e.target.checked })} />
      {canFeature && <Checkbox label="Featured on the homepage" checked={v.is_featured} onChange={(e) => setV({ ...v, is_featured: e.target.checked })} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        {v.status === "failed" && (
          <Button type="button" disabled={pending} onClick={() => start(async () => {
            const r = await bulkPhotoAction({ ids: [v.id], action: "retry" });
            setMsg({ ok: r.ok, text: r.message });
            router.refresh();
          })}>Retry processing</Button>
        )}
        {canFeature && (
          <Button type="button" disabled={pending} onClick={() => start(async () => {
            const r = await bulkPhotoAction({ ids: [v.id], action: "set_cover" });
            setMsg({ ok: r.ok, text: r.message });
          })}>Use as event cover</Button>
        )}
      </div>
      {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-emerald-300" : "text-red-300")}>{msg.text}</p>}
    </form>
  );
}
