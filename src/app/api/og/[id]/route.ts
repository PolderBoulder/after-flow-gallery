import { NextResponse } from "next/server";
import { getPublicClient } from "@/lib/supabase/clients";
import { signedOgImage } from "@/lib/media";
import { isUuid } from "@/lib/utils";

/** Stable OG image URL. Only photos that are openly visible (RLS-checked via the anon client) or event covers of listed events resolve. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse(null, { status: 404 });
  const db = getPublicClient();
  const { data: photo } = await db.from("photos").select("id").eq("id", id).maybeSingle();
  let ok = !!photo;
  if (!ok) {
    // Covers of published, non-private events are shown on cards even when password protected.
    const { data: ev } = await db.from("events").select("id").eq("cover_photo_id", id).limit(1);
    ok = !!ev?.length;
  }
  if (!ok) return new NextResponse(null, { status: 404 });
  const url = await signedOgImage(id);
  if (!url) return new NextResponse(null, { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "public, max-age=3600" } });
}
