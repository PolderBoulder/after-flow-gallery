import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { APP_URL, need } from "./env";

/** Service-role client (bypasses RLS). CLI use only — never ship to the browser. */
export function adminClient() {
  return createClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("SUPABASE_SECRET_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * Sign in as a real staff user and return:
 *  - `supabase`: a client acting as that user (RLS + storage policies apply)
 *  - `api(path, body)`: POST to the running app with the same session cookies the browser would send.
 */
export async function signIn(email: string, password: string) {
  const jar = new Map<string, string>();
  const supabase = createServerClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

  async function api<T = unknown>(path: string, body?: unknown, method = "POST"): Promise<{ status: number; data: T }> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(`${APP_URL}${path}`, {
          method,
          headers: { "Content-Type": "application/json", Cookie: cookie(), Origin: APP_URL },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const text = await res.text();
        let data: unknown = text;
        try { data = JSON.parse(text); } catch { /* non-JSON */ }
        if (res.status >= 500 && attempt < 2) { await new Promise((r) => setTimeout(r, 500 * (attempt + 1))); continue; }
        return { status: res.status, data: data as T };
      } catch (e) {
        if (attempt >= 2) throw e;
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }
  return { supabase, api, cookie };
}

export function staffCredentials() {
  return { email: need("E2E_OWNER_EMAIL"), password: need("E2E_OWNER_PASSWORD") };
}
