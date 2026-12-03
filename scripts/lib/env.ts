import { existsSync } from "node:fs";

/**
 * Load env files for CLI scripts. Default: .env.test.local + .env.local.
 * ENV_FILE=.env.production.local loads only that file (e.g. to create the owner in production).
 */
const files = process.env.ENV_FILE ? [process.env.ENV_FILE] : [".env.test.local", ".env.local"];
for (const f of files) {
  if (existsSync(f)) process.loadEnvFile(f);
  else if (process.env.ENV_FILE) throw new Error(`ENV_FILE ${f} not found`);
}

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const APP_URL = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0) return process.argv[i + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.split("=").slice(1).join("=") : fallback;
}
export const flag = (name: string) => process.argv.includes(`--${name}`);
