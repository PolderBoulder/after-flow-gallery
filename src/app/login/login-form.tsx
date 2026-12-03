"use client";
import { useState } from "react";
import { getBrowserClient } from "@/lib/supabase/browser";
import { Button, Field, Input } from "@/components/ui/primitives";

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const supabase = getBrowserClient();
    if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/confirm?next=/account`,
      });
      setBusy(false);
      if (error) setError(error.message);
      else setInfo("If that address has an account, a reset link is on its way.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password: String(fd.get("password") ?? "") });
    if (error) {
      setBusy(false);
      setError(error.message === "Invalid login credentials" ? "Email or password is incorrect." : error.message);
      return;
    }
    window.location.assign(next);
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="username" required />
      </Field>
      {mode === "login" && (
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {info && <p role="status" className="text-sm text-emerald-300">{info}</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Send reset link"}
      </Button>
      <button type="button" className="text-xs text-muted underline-offset-4 hover:underline" onClick={() => setMode(mode === "login" ? "reset" : "login")}>
        {mode === "login" ? "Forgot your password?" : "Back to sign in"}
      </button>
    </form>
  );
}
