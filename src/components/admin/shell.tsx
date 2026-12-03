"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, X, ExternalLink, LogOut, UserCircle } from "lucide-react";
import { AdminNav } from "./nav";
import { Logo } from "@/components/brand/logo";

type Props = { user: { email: string; displayName: string; role: "owner" | "admin" | "photographer" | "viewer" }; logoText: string; children: React.ReactNode };

export function AdminShell({ user, logoText, children }: Props) {
  const [open, setOpen] = useState(false);
  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-5">
        <Link href="/admin" className="text-xl"><Logo text={logoText} /></Link>
        <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">CMS</span>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        <AdminNav role={user.role} onNavigate={() => setOpen(false)} />
      </div>
      <div className="border-t border-line p-4 text-sm">
        <p className="truncate font-medium">{user.displayName}</p>
        <p className="truncate text-xs text-muted">{user.email} · {user.role}</p>
        <div className="mt-3 flex flex-wrap gap-3 text-xs">
          <Link href="/" target="_blank" className="inline-flex items-center gap-1 text-muted hover:text-fg"><ExternalLink className="size-3.5" />View site</Link>
          <Link href="/account" className="inline-flex items-center gap-1 text-muted hover:text-fg"><UserCircle className="size-3.5" />Account</Link>
          <form action="/auth/signout" method="post">
            <button className="inline-flex items-center gap-1 text-muted hover:text-fg"><LogOut className="size-3.5" />Sign out</button>
          </form>
        </div>
      </div>
    </div>
  );
  return (
    <div className="admin-scope min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-line bg-bg lg:block">{sidebar}</aside>
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-line bg-bg/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/admin" className="text-lg"><Logo text={logoText} /></Link>
        <button aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)} className="p-2">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && <div className="fixed inset-0 z-30 bg-bg pt-14 lg:hidden">{sidebar}</div>}
      <main id="main" className="min-w-0 px-4 py-8 sm:px-8 lg:px-10 lg:py-10">{children}</main>
    </div>
  );
}
