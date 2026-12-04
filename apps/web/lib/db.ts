import postgres from 'postgres';

// The server's read access to the database (Supabase's transaction pooler, so no prepared statements). Server only: it needs
// DATABASE_URL, which must never reach the browser (§10). One small pool per server instance, made when first used.
let client: ReturnType<typeof postgres> | undefined;

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  client ??= postgres(url, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 });
  return client;
}
