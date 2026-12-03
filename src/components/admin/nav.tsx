"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, CalendarDays, FolderOpen, Images, Upload, Star, Shapes, Tags, Camera, BarChart3,
  Users, Palette, Settings, HardDrive, ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, min: "photographer" },
  { href: "/admin/events", label: "Events", icon: CalendarDays, min: "admin" },
  { href: "/admin/albums", label: "Albums", icon: FolderOpen, min: "admin" },
  { href: "/admin/photos", label: "Photo Library", icon: Images, min: "photographer" },
  { href: "/admin/upload", label: "Upload Manager", icon: Upload, min: "photographer" },
  { href: "/admin/featured", label: "Featured Content", icon: Star, min: "admin" },
  { href: "/admin/categories", label: "Categories", icon: Shapes, min: "admin" },
  { href: "/admin/tags", label: "Tags", icon: Tags, min: "admin" },
  { href: "/admin/photographers", label: "Photographers", icon: Camera, min: "admin" },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, min: "admin" },
  { href: "/admin/users", label: "User Management", icon: Users, min: "owner" },
  { href: "/admin/appearance", label: "Website Appearance", icon: Palette, min: "admin" },
  { href: "/admin/settings", label: "Settings", icon: Settings, min: "admin" },
  { href: "/admin/storage", label: "Storage", icon: HardDrive, min: "admin" },
  { href: "/admin/privacy", label: "Privacy & Security", icon: ShieldCheck, min: "admin" },
] as const;

const RANK = { owner: 100, admin: 80, photographer: 40, viewer: 10 } as const;

export function AdminNav({ role, onNavigate }: { role: keyof typeof RANK; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="space-y-0.5">
      {ITEMS.filter((i) => RANK[role] >= RANK[i.min]).map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2 text-sm transition-colors",
              active ? "bg-fg/[0.07] text-fg" : "text-muted hover:text-fg hover:bg-fg/[0.04]",
            )}
          >
            <Icon className={cn("size-4", active && "text-accent")} aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
