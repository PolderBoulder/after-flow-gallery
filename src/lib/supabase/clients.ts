import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { assertPublicEnv, publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

export type DB = Database;

/** Request-scoped client acting as the signed-in user (RLS enforced). */
export async function createUserClient() {
  assertPublicEnv();
  const cookieStore = await cookies();
  return createServerClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(toSet) {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

let publicClient: ReturnType<typeof createClient<Database>> | null = null;
/** Cookieless anonymous client for cacheable public reads (RLS: anon). */
export function getPublicClient() {
  assertPublicEnv();
  publicClient ??= createClient<Database>(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return publicClient;
}

let adminClient: ReturnType<typeof createClient<Database>> | null = null;
/**
 * Secret-key client. Bypasses RLS — only use AFTER the caller has been authorised
 * (requireRole / resolveEventAccess). Never import from client components.
 */
export function getAdminClient() {
  assertPublicEnv();
  adminClient ??= createClient<Database>(publicEnv.supabaseUrl, serverEnv.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return adminClient;
}
