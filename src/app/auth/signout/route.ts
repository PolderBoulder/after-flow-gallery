import { NextResponse, type NextRequest } from "next/server";
import { createUserClient } from "@/lib/supabase/clients";

export async function POST(request: NextRequest) {
  const supabase = await createUserClient();
  await supabase.auth.signOut({ scope: "local" }); // this device only; other sessions stay valid
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url, { status: 303 });
}
