"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import type { Messages } from "@/i18n/messages";

export function UnlockForm({ eventId, t }: { eventId: string; t: Pick<Messages, "unlock_title" | "unlock_body" | "unlock_password" | "unlock_submit" | "unlock_error" | "unlock_rate"> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form
      className="mx-auto max-w-md py-24 text-center"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const password = String(new FormData(e.currentTarget).get("password") ?? "");
        const res = await fetch("/api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventId, password }) });
        setBusy(false);
        if (res.ok) router.refresh();
        else setError(res.status === 429 ? t.unlock_rate : t.unlock_error);
      }}
    >
      <Lock className="mx-auto size-8 text-accent" aria-hidden />
      <h2 className="mt-6 display-md">{t.unlock_title}</h2>
      <p className="mt-3 text-muted">{t.unlock_body}</p>
      <label className="mt-8 block text-left">
        <span className="eyebrow">{t.unlock_password}</span>
        <input name="password" type="password" required autoComplete="off" className="mt-2 h-12 w-full border border-line bg-bg px-4 text-lg focus:border-accent focus:outline-none" data-testid="unlock-password" />
      </label>
      {error && <p role="alert" className="mt-3 text-left text-sm text-red-300">{error}</p>}
      <button disabled={busy} className="mt-6 h-12 w-full bg-accent font-display text-sm font-bold uppercase tracking-[0.14em] text-[#101010] disabled:opacity-50" data-testid="unlock-submit">
        {t.unlock_submit}
      </button>
    </form>
  );
}
