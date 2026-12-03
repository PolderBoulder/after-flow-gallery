import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/brand/logo";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/admin";
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="w-full max-w-sm animate-fade-up">
        <Link href="/" className="mb-10 block text-4xl"><Logo text={s.brand.logoText} /></Link>
        <h1 className="font-display text-2xl font-bold">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Content management for {s.brand.name}.</p>
        {sp.error && <p className="mt-4 text-sm text-red-300">{sp.error}</p>}
        <LoginForm next={next} />
      </div>
    </main>
  );
}
