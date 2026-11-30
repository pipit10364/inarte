// Pengaman bersama untuk endpoint /api/* (file berawalan "_" tidak menjadi route di Vercel)
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://dcolcdwybmwkpovmorse.supabase.co';
const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjb2xjZHd5Ym13a3Bvdm1vcnNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2MzU5ODAsImV4cCI6MjA5MTIxMTk4MH0.sh3WgGi95qM0Q5XUKjJcwfUy36NCJKbMV5cH70iyhxE';

const buckets = new Map();
const tokenCache = new Map();

export function rateHit(key, { max, windowMs }) {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count++;
  return { ok: b.count <= max, retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
}

export function clientIp(req) {
  const xf = req.headers.get('x-forwarded-for');
  return (xf ? xf.split(',')[0].trim() : req.headers.get('x-real-ip')) || 'unknown';
}

export function originAllowed(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    const host = req.headers.get('host') || new URL(req.url).host;
    if (new URL(origin).host === host) return true;
    const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    return extra.includes(origin);
  } catch { return false; }
}

export async function verifyUser(req) {
  const m = (req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const token = m[1];
  const hit = tokenCache.get(token);
  if (hit && hit.exp > Date.now()) return hit.uid;
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u || !u.id) return null;
    if (tokenCache.size > 2000) tokenCache.clear();
    tokenCache.set(token, { uid: u.id, exp: Date.now() + 5 * 60 * 1000 });
    return u.id;
  } catch { return null; }
}

export function json(body, status, headers, extra) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, ...(extra || {}) } });
}
