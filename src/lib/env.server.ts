import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required server environment variable ${name}`);
  return value;
}

export const serverEnv = {
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY");
  },
  get accessTokenSecret() {
    const v = required("ACCESS_TOKEN_SECRET");
    if (v.length < 32) throw new Error("ACCESS_TOKEN_SECRET must be at least 32 characters");
    return v;
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
};
