import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { AdminShell } from "@/components/admin/shell";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("photographer");
  const s = await getSettings();
  return (
    <AdminShell user={user} logoText={s.brand.logoText}>
      {children}
    </AdminShell>
  );
}
