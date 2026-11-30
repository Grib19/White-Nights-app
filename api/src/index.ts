// API РїСЂРёР»РѕР¶РµРЅРёСЏ White Nights: СЂРµРіРёСЃС‚СЂР°С†РёСЏ, РІС…РѕРґ, РїРѕРґС‚РІРµСЂР¶РґРµРЅРёРµ РєРѕРјСЃРѕСЃС‚Р°РІР°.
// Р’СЃС‘ СЂР°Р±РѕС‚Р°РµС‚ РЅР° Cloudflare Workers, Р±Р°Р·Р° вЂ” D1, Р±РµР· СЃС‚РѕСЂРѕРЅРЅРёС… СЃРµСЂРІРёСЃРѕРІ.

export interface Env {
  DB: D1Database;
  FILES: KVNamespace;
  // РџРѕР»РЅС‹Р№ РєР»СЋС‡ Ably (appId.keyId:secret), Р·Р°РґР°С‘С‚СЃСЏ РєРѕРјР°РЅРґРѕР№ wrangler secret put ABLY_API_KEY
  ABLY_API_KEY?: string;
  // Cloudflare Calls TURN: id РєР»СЋС‡Р° Рё API-С‚РѕРєРµРЅ (wrangler secret put TURN_KEY_ID / TURN_KEY_API_TOKEN)
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  // РљР»СЋС‡Рё РґР»СЏ push-СѓРІРµРґРѕРјР»РµРЅРёР№: РїСѓР±Р»РёС‡РЅС‹Р№ Рё РїСЂРёРІР°С‚РЅС‹Р№ (wrangler secret put)
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  // РЇРЅРґРµРєСЃ Р”РёСЃРє (РіР°Р»РµСЂРµСЏ): OAuth-С‚РѕРєРµРЅ РїСЂРёР»РѕР¶РµРЅРёСЏ
  YANDEX_TOKEN?: string;
  // РђРґРјРёРЅ-РїР°РЅРµР»СЊ: id Р°РєРєР°СѓРЅС‚Р°, РєРѕС‚РѕСЂС‹Р№ РµС‘ РІРёРґРёС‚
  ADMIN_USER_ID?: string;
  // Cloudflare API: С‡С‚РѕР±С‹ РїРѕРєР°Р·С‹РІР°С‚СЊ СЂРµР°Р»СЊРЅС‹Р№ СЂР°Р·РјРµСЂ Р±Р°Р·С‹ D1
  CF_ACCOUNT_ID?: string;
  CF_API_TOKEN?: string;
  CF_D1_ID?: string;
  // Workers AI (СЂР°СЃС€РёС„СЂРѕРІРєР° РіРѕР»РѕСЃРѕРІС‹С…), РїСЂРёРІСЏР·РєР° Р·Р°РґР°С‘С‚СЃСЏ РІ wrangler.toml
  AI: Ai;
}

type Role = "candidate" | "fighter" | "master" | "commissar" | "commander" | "press" | "ex_commander" | "ex_commissar" | "ex_master";
type Status = "pending" | "approved" | "rejected";

const ROLES: Role[] = ["candidate", "fighter", "master", "commissar", "commander", "press", "ex_commander", "ex_commissar", "ex_master"];
// Р РѕР»Рё, РєРѕС‚РѕСЂС‹Рµ РјРѕР¶РµС‚ РЅР°Р·РЅР°С‡Р°С‚СЊ С‚РѕР»СЊРєРѕ РєРѕРјР°РЅРґРёСЂ РёР»Рё РєРѕРјРёСЃСЃР°СЂ
const SENIOR_ROLES: Role[] = ["master", "commissar", "commander"];
// Р РѕР»Рё, РєРѕС‚РѕСЂС‹Рµ РјРѕРіСѓС‚ РїРѕРґС‚РІРµСЂР¶РґР°С‚СЊ СЂРµРіРёСЃС‚СЂР°С†РёСЋ
const COMMITTEE: Role[] = ["master", "commissar", "commander"];

const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100000; // РјР°РєСЃРёРјСѓРј, РєРѕС‚РѕСЂС‹Р№ РїРѕРґРґРµСЂР¶РёРІР°РµС‚ Workers

// ---------- СѓС‚РёР»РёС‚С‹ ----------

const enc = new TextEncoder();

// Р Р°Р·СЂРµС€Р°РµРј РѕР±СЂР°С‰РµРЅРёСЏ РёР· Р±СЂР°СѓР·РµСЂР° (СЃР°Р№С‚ РјРѕР¶РµС‚ РѕС‚РєСЂС‹РІР°С‚СЊСЃСЏ СЃ РґСЂСѓРіРѕРіРѕ Р°РґСЂРµСЃР°).
// РђРІС‚РѕСЂРёР·Р°С†РёСЏ РёРґС‘С‚ С‡РµСЂРµР· Р·Р°РіРѕР»РѕРІРѕРє Authorization, РЅРµ С‡РµСЂРµР· cookie, РїРѕСЌС‚РѕРјСѓ С‚Р°Рє Р±РµР·РѕРїР°СЃРЅРѕ.
const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, x-song-title, x-song-author, x-file-name, x-caption",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS },
  });
}

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

function randomToken(bytes = 32): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return toBase64Url(b);
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function derivePassword(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { hash: await derivePassword(password, salt), salt: toBase64(salt) };
}

async function verifyPassword(password: string, hash: string, saltB64: string): Promise<boolean> {
  const candidate = await derivePassword(password, fromBase64(saltB64));
  // РЎСЂР°РІРЅРµРЅРёРµ Р±РµР· СЂР°РЅРЅРµРіРѕ РІС‹С…РѕРґР°, С‡С‚РѕР±С‹ РЅРµ СѓС‚РµРєР°Р»Р° РёРЅС„РѕСЂРјР°С†РёСЏ РїРѕ РІСЂРµРјРµРЅРё
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function str(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

// ---------- РїРѕР»СЊР·РѕРІР°С‚РµР»Рё Рё СЃРµСЃСЃРёРё ----------

interface UserRow {
  banned_until?: string | null;
  ban_reason?: string | null;
  id: number;
  email: string;
  phone: string;
  full_name: string;
  role: Role;
  status: Status;
  created_at: string;
}

function publicUser(u: UserRow) {
  return {
    id: u.id,
    email: u.email,
    phone: u.phone,
    full_name: u.full_name,
    role: u.role,
    status: u.status,
    created_at: u.created_at,
  };
}

// Р’РѕР·РІСЂР°С‰Р°РµС‚ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ РїРѕ С‚РѕРєРµРЅСѓ РёР· Р·Р°РіРѕР»РѕРІРєР° Authorization: Bearer <token>
async function currentUser(request: Request, env: Env): Promise<UserRow | null> {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  const tokenHash = await sha256Hex(match[1]);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.status, u.created_at, u.banned_until, u.ban_reason, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<UserRow & { expires_at: string }>();

  if (!row) return null;
  if (row.expires_at <= new Date().toISOString()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return row;
}

// ---------- РѕР±СЂР°Р±РѕС‚С‡РёРєРё ----------

// Р”Р°С‚Р° СЂРѕР¶РґРµРЅРёСЏ РІ С„РѕСЂРјР°С‚Рµ Р“Р“Р“Р“-РњРњ-Р”Р”, РЅРµ РІ Р±СѓРґСѓС‰РµРј Рё РЅРµ СЂР°РЅСЊС€Рµ 1900 РіРѕРґР°
function isValidBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  return value >= "1900-01-01" && date.getTime() <= Date.now();
}

async function register(request: Request, env: Env): Promise<Response> {
  if ((await appSetting(env, "registration_open", "1")) !== "1") {
    return json({ error: "Р РµРіРёСЃС‚СЂР°С†РёСЏ РІСЂРµРјРµРЅРЅРѕ Р·Р°РєСЂС‹С‚Р°" }, 403);
  }
  const body = await readJson(request);
  const email = str(body.email, 254).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = str(body.full_name, 200);
  const phone = str(body.phone, 30);
  const birthDate = str(body.birth_date, 10);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "РќРµРєРѕСЂСЂРµРєС‚РЅР°СЏ РїРѕС‡С‚Р°" }, 400);
  if (password.length < 8) return json({ error: "РџР°СЂРѕР»СЊ РґРѕР»Р¶РµРЅ Р±С‹С‚СЊ РЅРµ РєРѕСЂРѕС‡Рµ 8 СЃРёРјРІРѕР»РѕРІ" }, 400);
  if (fullName.length < 2) return json({ error: "Укажите ФИО" }, 400);
  if (phone.length < 5) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅРѕРјРµСЂ С‚РµР»РµС„РѕРЅР°" }, 400);
  if (!isValidBirthDate(birthDate)) return json({ error: "РЈРєР°Р¶РёС‚Рµ РґР°С‚Сѓ СЂРѕР¶РґРµРЅРёСЏ" }, 400);

  const { hash, salt } = await hashPassword(password);
  try {
    await env.DB.prepare(
      `INSERT INTO users (email, phone, full_name, password_hash, password_salt)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(email, phone, fullName, hash, salt)
      .run();
  } catch {
    return json({ error: "РџРѕР»СЊР·РѕРІР°С‚РµР»СЊ СЃ С‚Р°РєРѕР№ РїРѕС‡С‚РѕР№ СѓР¶Рµ Р·Р°СЂРµРіРёСЃС‚СЂРёСЂРѕРІР°РЅ" }, 409);
  }

  // Р”Р°С‚Р° СЂРѕР¶РґРµРЅРёСЏ СЃСЂР°Р·Сѓ РїРѕРїР°РґР°РµС‚ РІ РїСЂРѕС„РёР»СЊ
  await env.DB.prepare(
    `INSERT INTO profiles (user_id, birth_date)
     SELECT id, ? FROM users WHERE email = ?`,
  )
    .bind(birthDate, email)
    .run();

  // РќРѕРІР°СЏ Р·Р°СЏРІРєР°: push-СѓРІРµРґРѕРјР»РµРЅРёРµ РІСЃРµРјСѓ РєРѕРјСЃРѕСЃС‚Р°РІСѓ
  try {
    const committeeIds = (
      await env.DB.prepare(
        `SELECT id FROM users WHERE status = 'approved' AND role IN (${COMMITTEE.map(() => "?").join(",")})`,
      )
        .bind(...COMMITTEE)
        .all<{ id: number }>()
    ).results.map((r) => r.id);
    if (committeeIds.length) await notifyUsers(env, committeeIds);
  } catch (e) {
    console.error("Push register", e);
  }

  return json({ status: "pending", message: "Р РµРіРёСЃС‚СЂР°С†РёСЏ РѕС‚РїСЂР°РІР»РµРЅР° РєРѕРјСЃРѕСЃС‚Р°РІСѓ РЅР° РїРѕРґС‚РІРµСЂР¶РґРµРЅРёРµ" }, 201);
}

async function login(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const email = str(body.email, 254).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  const row = await env.DB.prepare(
    `SELECT id, email, phone, full_name, role, status, created_at, banned_until, ban_reason, password_hash, password_salt
       FROM users WHERE email = ?`,
  )
    .bind(email)
    .first<UserRow & { password_hash: string; password_salt: string }>();

  // РћРґРёРЅР°РєРѕРІС‹Р№ РѕС‚РІРµС‚ РґР»СЏ РЅРµРІРµСЂРЅРѕР№ РїРѕС‡С‚С‹ Рё РЅРµРІРµСЂРЅРѕРіРѕ РїР°СЂРѕР»СЏ
  const ok = row ? await verifyPassword(password, row.password_hash, row.password_salt) : false;
  if (!row || !ok) return json({ error: "РќРµРІРµСЂРЅР°СЏ РїРѕС‡С‚Р° РёР»Рё РїР°СЂРѕР»СЊ" }, 401);

  if (row.status !== "approved") {
    return json(
      { error: "РђРєРєР°СѓРЅС‚ РµС‰С‘ РЅРµ РїРѕРґС‚РІРµСЂР¶РґС‘РЅ РєРѕРјСЃРѕСЃС‚Р°РІРѕРј", status: row.status },
      403,
    );
  }
  if (row.banned_until && new Date(row.banned_until).getTime() > Date.now()) {
    const until = row.banned_until.slice(0, 16).replace("T", " ");
    return json({ error: `Р”РѕСЃС‚СѓРї Р·Р°РєСЂС‹С‚ РґРѕ ${until}`, reason: row.ban_reason ?? "" }, 403);
  }

  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256Hex(token), row.id, expires)
    .run();
  await env.DB.prepare("INSERT INTO login_events (user_id, device) VALUES (?, ?)")
    .bind(row.id, deviceLabel(request.headers.get("user-agent") ?? ""))
    .run();

  return json({ token, user: { ...publicUser(row), is_admin: isAdminUser(env, row), permissions: await userPermissions(env, row), features: await viewerFlags(env, row) } });
}

async function logout(request: Request, env: Env): Promise<Response> {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (match) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256Hex(match[1]))
      .run();
  }
  return json({ ok: true });
}

async function me(request: Request, env: Env): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  return json({ user: { ...publicUser(user), is_admin: isAdminUser(env, user), permissions: await userPermissions(env, user), features: await viewerFlags(env, user) } });
}

// РљР°СЂС‚Р° СЂР°Р·СЂРµС€РµРЅРёР№ СЂРѕР»Рё: РєР»РёРµРЅС‚ РїРѕРєР°Р·С‹РІР°РµС‚ С‚РѕР»СЊРєРѕ РґРѕСЃС‚СѓРїРЅС‹Рµ РґРµР№СЃС‚РІРёСЏ
async function userPermissions(env: Env, user: UserRow): Promise<Record<string, boolean>> {
  const out: Record<string, boolean> = {};
  for (const feature of FEATURES) out[feature.id] = await allowed(env, user, feature.id);
  return out;
}

async function listPending(request: Request, env: Env): Promise<Response> {
  const user = await currentUser(request, env);
  if (!user || user.status !== "approved" || !(await allowed(env, user, "users_approve"))) {
    return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  }
  const rows = await env.DB.prepare(
    `SELECT id, email, phone, full_name, role, status, created_at
       FROM users WHERE status = 'pending' ORDER BY created_at`,
  ).all<UserRow>();
  return json({ users: rows.results.map(publicUser) });
}

async function decide(
  request: Request,
  env: Env,
  userId: number,
  action: "approve" | "reject",
): Promise<Response> {
  const admin = await currentUser(request, env);
  if (!admin || admin.status !== "approved" || !(await allowed(env, admin, "users_approve"))) {
    return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  }

  const body = await readJson(request);
  const requestedRole = typeof body.role === "string" ? (body.role as Role) : "candidate";
  if (!ROLES.includes(requestedRole)) return json({ error: "РќРµРёР·РІРµСЃС‚РЅР°СЏ СЂРѕР»СЊ" }, 400);

  // РќР°Р·РЅР°С‡Р°С‚СЊ СЃС‚Р°СЂС€РёРµ СЂРѕР»Рё РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ РєРѕРјР°РЅРґРёСЂ РёР»Рё РєРѕРјРёСЃСЃР°СЂ
  const canAssignSenior = admin.role === "commander" || admin.role === "commissar";
  if (action === "approve" && SENIOR_ROLES.includes(requestedRole) && !canAssignSenior) {
    return json({ error: "РќР°Р·РЅР°С‡Р°С‚СЊ СЌС‚Сѓ СЂРѕР»СЊ РјРѕРіСѓС‚ С‚РѕР»СЊРєРѕ РєРѕРјР°РЅРґРёСЂ РёР»Рё РєРѕРјРёСЃСЃР°СЂ" }, 403);
  }

  if (action === "approve") {
    await env.DB.prepare("UPDATE users SET status = 'approved', role = ? WHERE id = ?")
      .bind(requestedRole, userId)
      .run();
  } else {
    await env.DB.prepare("UPDATE users SET status = 'rejected' WHERE id = ?").bind(userId).run();
  }
  return json({ ok: true });
}

// ---------- РїСЂРѕС„РёР»Рё ----------

const USERNAME_RE = /^[\p{L}\p{N}_]{3,32}$/u;
const MAX_UPLOAD = 5 * 1024 * 1024; // 5 РњР‘ РЅР° С„Р°Р№Р»
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];

// РўРѕР»СЊРєРѕ РїРѕРґС‚РІРµСЂР¶РґС‘РЅРЅС‹Рµ СѓС‡Р°СЃС‚РЅРёРєРё
async function approvedUser(request: Request, env: Env): Promise<UserRow | null> {
  const user = await currentUser(request, env);
  if (!user || user.status !== "approved") return null;
  if (user.banned_until && new Date(user.banned_until).getTime() > Date.now()) return null;
  return user;
}

function isCommittee(user: UserRow): boolean {
  return COMMITTEE.includes(user.role);
}

// РџРѕР»СЏ, РєРѕС‚РѕСЂС‹Рµ СѓС‡Р°СЃС‚РЅРёРє Р·Р°РїРѕР»РЅСЏРµС‚ СЃР°Рј Рё РєРѕС‚РѕСЂС‹Рµ РІРёРґСЏС‚ РІСЃРµ
const PUBLIC_FIELDS = [
  "username",
  "position",
  "study_place",
  "course",
  "specialty",
  "birth_date",
  "sizes",
  "achievements",
  "photo_id",
] as const;

// Р—Р°РєСЂС‹С‚С‹Рµ РїРѕР»СЏ: РІРёРґРЅС‹ С‚РѕР»СЊРєРѕ СЃРµР±Рµ Рё РєРѕРјСЃРѕСЃС‚Р°РІСѓ
const PRIVATE_FIELDS = ["passport", "inn", "snils", "address", "parent_name", "parent_phone", "extra"] as const;

function cleanField(value: unknown, max = 300): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function listProfiles(request: Request, env: Env): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);

  const rows = await env.DB.prepare(
    `SELECT u.id, u.full_name, u.role, p.username, p.position, p.photo_id
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.status = 'approved' AND u.hidden = 0
      ORDER BY u.full_name`,
  ).all();
  return json({ users: rows.results });
}

async function getProfile(request: Request, env: Env, userId: number): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);

  const row = await env.DB.prepare(
    `SELECT u.id, u.full_name, u.phone, u.role, u.status,
            p.username, p.position, p.study_place, p.course, p.specialty,
            p.birth_date, p.sizes, p.achievements, p.photo_id
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.id = ? AND u.status = 'approved'`,
  )
    .bind(userId)
    .first();
  if (!row) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  return json({ profile: row });
}

async function getProfileByUsername(request: Request, env: Env, name: string): Promise<Response> {
  const found = await env.DB.prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?)")
    .bind(name)
    .first<{ user_id: number }>();
  if (!found) return json({ error: "РџРѕР»СЊР·РѕРІР°С‚РµР»СЊ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  return await getProfile(request, env, found.user_id);
}

async function getPrivateProfile(request: Request, env: Env, userId: number): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (viewer.id !== userId && !(await allowed(env, viewer, "profile_private"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);

  const row = await env.DB.prepare(
    `SELECT passport, inn, snils, address, parent_name, parent_phone, extra
       FROM private_profiles WHERE user_id = ?`,
  )
    .bind(userId)
    .first();
  return json({ private: row ?? Object.fromEntries(PRIVATE_FIELDS.map((f) => [f, ""])) });
}

async function updateMyProfile(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);

  const username = cleanField(body.username, 32);
  if (username && !USERNAME_RE.test(username)) {
    return json({ error: "Имя пользователя: от 3 до 32 букв, цифр или _" }, 400);
  }
  if (username) {
    if (username.toLowerCase() === "all") return json({ error: "Р­С‚Рѕ РёРјСЏ Р·Р°СЂРµР·РµСЂРІРёСЂРѕРІР°РЅРѕ" }, 400);
    const taken = await env.DB.prepare("SELECT user_id FROM profiles WHERE lower(username) = lower(?) AND user_id <> ?")
      .bind(username, user.id)
      .first();
    if (taken) return json({ error: "Р­С‚Рѕ РёРјСЏ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ СѓР¶Рµ Р·Р°РЅСЏС‚Рѕ" }, 400);
  }
  const photoId = cleanField(body.photo_id, 64);
  if (photoId) {
    const file = await env.FILES.getWithMetadata<{ uploadedBy: number }>(`file:${photoId}`);
    if (!file.value || file.metadata?.uploadedBy !== user.id) {
      return json({ error: "Р¤РѕС‚Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 400);
    }
  }

  const v = Object.fromEntries(PUBLIC_FIELDS.map((f) => [f, cleanField(body[f], 300)]));
  v.username = username || null;
  v.photo_id = photoId || null;

  try {
    await env.DB.prepare(
      `INSERT INTO profiles (user_id, username, position, study_place, course, specialty,
                             birth_date, sizes, achievements, photo_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT(user_id) DO UPDATE SET
         username = excluded.username, position = excluded.position,
         study_place = excluded.study_place, course = excluded.course,
         specialty = excluded.specialty, birth_date = excluded.birth_date,
         sizes = excluded.sizes, achievements = excluded.achievements,
         photo_id = excluded.photo_id, updated_at = excluded.updated_at`,
    )
      .bind(
        user.id,
        v.username,
        v.position,
        v.study_place,
        v.course,
        v.specialty,
        v.birth_date,
        v.sizes,
        v.achievements,
        v.photo_id,
      )
      .run();
  } catch {
    // РџРѕС‡С‚Рё РІСЃРµРіРґР° СЌС‚Рѕ Р·Р°РЅСЏС‚РѕРµ РёРјСЏ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ
    return json({ error: "Р­С‚Рѕ РёРјСЏ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ СѓР¶Рµ Р·Р°РЅСЏС‚Рѕ" }, 409);
  }
  return json({ ok: true });
}

async function updateMyPrivate(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const v = Object.fromEntries(PRIVATE_FIELDS.map((f) => [f, cleanField(body[f], 300)]));

  await env.DB.prepare(
    `INSERT INTO private_profiles (user_id, passport, inn, snils, address, parent_name, parent_phone, extra)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         passport = excluded.passport, inn = excluded.inn, snils = excluded.snils,
         address = excluded.address, parent_name = excluded.parent_name,
         parent_phone = excluded.parent_phone, extra = excluded.extra`,
  )
    .bind(user.id, v.passport, v.inn, v.snils, v.address, v.parent_name, v.parent_phone, v.extra)
    .run();
  return json({ ok: true });
}

// ---------- РѕР±С‰Р°СЏ РёРЅС„РѕСЂРјР°С†РёСЏ ----------

async function listInfo(request: Request, env: Env): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const rows = await env.DB.prepare("SELECT slug, title, updated_at FROM info_docs ORDER BY sort_order, rowid").all();
  return json({ docs: rows.results });
}

async function getInfo(request: Request, env: Env, slug: string): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT slug, title, body, updated_at FROM info_docs WHERE slug = ?")
    .bind(slug)
    .first();
  if (!row) return json({ error: "Р Р°Р·РґРµР» РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  return json({ doc: row });
}

async function updateInfo(request: Request, env: Env, slug: string): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user || !(await allowed(env, user, "info_edit"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const text = typeof body.body === "string" ? body.body.slice(0, 100000) : null;
  if (text === null) return json({ error: "РџСѓСЃС‚РѕР№ С‚РµРєСЃС‚" }, 400);

  const result = await env.DB.prepare(
    `UPDATE info_docs SET body = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_by = ?
      WHERE slug = ?`,
  )
    .bind(text, user.id, slug)
    .run();
  if (result.meta?.changes === 0) return json({ error: "Р Р°Р·РґРµР» РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  return json({ ok: true });
}

// ---------- С„Р°Р№Р»С‹ (С„РѕС‚Рѕ Рё РґРѕРєСѓРјРµРЅС‚С‹) ----------

// РЈС‡С‘С‚ Р·Р°РЅСЏС‚РѕРіРѕ РјРµСЃС‚Р° РІ KV: СЂР°Р·РјРµСЂ РєР°Р¶РґРѕРіРѕ С„Р°Р№Р»Р° С…СЂР°РЅРёРј РІ D1
async function trackFile(env: Env, key: string, kind: string, bytes: number): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO storage_files (key, kind, bytes) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET kind = excluded.kind, bytes = excluded.bytes`,
  )
    .bind(key, kind, bytes)
    .run();
}

async function untrackFile(env: Env, key: string): Promise<void> {
  await env.DB.prepare("DELETE FROM storage_files WHERE key = ?").bind(key).run();
}

async function uploadFile(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);

  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_TYPES.includes(type)) return json({ error: "РњРѕР¶РЅРѕ Р·Р°РіСЂСѓР¶Р°С‚СЊ С‚РѕР»СЊРєРѕ С„РѕС‚Рѕ Рё PDF" }, 400);

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return json({ error: "РџСѓСЃС‚РѕР№ С„Р°Р№Р»" }, 400);
  if (bytes.byteLength > MAX_UPLOAD) return json({ error: "Р¤Р°Р№Р» Р±РѕР»СЊС€Рµ 5 РњР‘" }, 413);

  const id = randomToken(16);
  await env.FILES.put(`file:${id}`, bytes, {
    metadata: { contentType: type, uploadedBy: user.id },
  });
  await trackFile(env, `file:${id}`, "file", bytes.byteLength);
  return json({ id, url: `/api/files/${id}` }, 201);
}

async function getFile(request: Request, env: Env, id: string): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(id)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);

  const file = await env.FILES.getWithMetadata<{ contentType: string }>(`file:${id}`, "arrayBuffer");
  if (!file.value) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  return new Response(file.value, {
    headers: {
      "content-type": file.metadata?.contentType ?? "application/octet-stream",
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      ...CORS,
    },
  });
}

// РџРёСЃР°С‚СЊ РІ В«Р’Р°Р¶РЅРѕРµВ» РјРѕРіСѓС‚ РєРѕРјСЃРѕСЃС‚Р°РІ Рё СѓС‡Р°СЃС‚РЅРёРєРё, РєРѕС‚РѕСЂС‹Рј РєРѕРјСЃРѕСЃС‚Р°РІ СЂР°Р·СЂРµС€РёР»
async function canPostImportant(env: Env, user: UserRow): Promise<boolean> {
  if (await allowed(env, user, "important_posts")) return true;
  const row = await env.DB.prepare("SELECT can_post_important FROM users WHERE id = ?")
    .bind(user.id)
    .first<{ can_post_important: number }>();
  return !!row?.can_post_important;
}

// РЎРїРёСЃРѕРє РїРѕРґС‚РІРµСЂР¶РґС‘РЅРЅС‹С… СѓС‡Р°СЃС‚РЅРёРєРѕРІ СЃ РїСЂР°РІРѕРј РїРёСЃР°С‚СЊ РІ В«Р’Р°Р¶РЅРѕРµВ» (С‚РѕР»СЊРєРѕ РєРѕРјСЃРѕСЃС‚Р°РІ)
async function listMembersAccess(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user || !(await allowed(env, user, "important_grant"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare(
    "SELECT id, full_name, role, can_post_important FROM users WHERE status = 'approved' ORDER BY full_name",
  ).all();
  return json({ members: rows.results });
}

async function setImportantAccess(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user || !(await allowed(env, user, "important_grant"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const allow = body.allow === true ? 1 : 0;
  const result = await env.DB.prepare("UPDATE users SET can_post_important = ? WHERE id = ? AND status = 'approved'")
    .bind(allow, id)
    .run();
  if (result.meta?.changes === 0) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  return json({ ok: true });
}

// ---------- Р»РµРЅС‚Р° РЅРѕРІРѕСЃС‚РµР№ ----------
// Р›СЋР±РѕР№ РїРѕРґС‚РІРµСЂР¶РґС‘РЅРЅС‹Р№ СѓС‡Р°СЃС‚РЅРёРє РїРёС€РµС‚ РїРѕСЃС‚: С‚РµРєСЃС‚, С„РѕС‚Рѕ, Р»СЋР±РѕР№ С„Р°Р№Р» Рё/РёР»Рё РѕРїСЂРѕСЃ.
// РЈРґР°Р»РёС‚СЊ РјРѕР¶РµС‚ Р°РІС‚РѕСЂ РёР»Рё РєРѕРјСЃРѕСЃС‚Р°РІ.

const MAX_ATTACHMENT = 20 * 1024 * 1024;
const MAX_POLL_OPTIONS = 10;

interface PollRow {
  id: number;
  post_id: number;
  question: string;
  multiple: number;
  lock_vote: number;
  anonymous: number;
  ends_at: string | null;
}

// РћРїСЂРѕСЃС‹ РґР»СЏ СЃРїРёСЃРєР° РїРѕСЃС‚РѕРІ: РІР°СЂРёР°РЅС‚С‹, С‡РёСЃР»Рѕ РіРѕР»РѕСЃРѕРІ Рё РіРѕР»РѕСЃР° СЃР°РјРѕРіРѕ СѓС‡Р°СЃС‚РЅРёРєР°
async function loadPolls(env: Env, postIds: number[], userId: number): Promise<Map<number, unknown>> {
  const result = new Map<number, unknown>();
  if (postIds.length === 0) return result;
  const marks = postIds.map(() => "?").join(",");
  const pollRows = (
    await env.DB.prepare(
      `SELECT id, post_id, question, multiple, lock_vote, anonymous, ends_at FROM polls WHERE post_id IN (${marks})`,
    )
      .bind(...postIds)
      .all<PollRow>()
  ).results;
  if (pollRows.length === 0) return result;

  const pollIds = pollRows.map((p) => p.id);
  const pMarks = pollIds.map(() => "?").join(",");
  const optRows = (
    await env.DB.prepare(
      `SELECT o.id, o.poll_id, o.text,
              (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id) AS votes
         FROM poll_options o WHERE o.poll_id IN (${pMarks}) ORDER BY o.poll_id, o.position, o.id`,
    )
      .bind(...pollIds)
      .all<{ id: number; poll_id: number; text: string; votes: number }>()
  ).results;
  const myRows = (
    await env.DB.prepare(`SELECT poll_id, option_id FROM poll_votes WHERE user_id = ? AND poll_id IN (${pMarks})`)
      .bind(userId, ...pollIds)
      .all<{ poll_id: number; option_id: number }>()
  ).results;
  // РљС‚Рѕ РїСЂРѕРіРѕР»РѕСЃРѕРІР°Р» вЂ” С‚РѕР»СЊРєРѕ РІ РЅРµР°РЅРѕРЅРёРјРЅС‹С… РѕРїСЂРѕСЃР°С…
  const voterRows = (
    await env.DB.prepare(
      `SELECT v.poll_id, v.option_id, u.full_name
         FROM poll_votes v JOIN users u ON u.id = v.user_id
        WHERE v.poll_id IN (${pMarks})
        ORDER BY u.full_name`,
    )
      .bind(...pollIds)
      .all<{ poll_id: number; option_id: number; full_name: string }>()
  ).results;

  const now = Date.now();
  for (const p of pollRows) {
    const anonymous = !!p.anonymous;
    result.set(p.post_id, {
      id: p.id,
      question: p.question,
      multiple: !!p.multiple,
      lock_vote: !!p.lock_vote,
      anonymous,
      ends_at: p.ends_at,
      ended: !!p.ends_at && new Date(p.ends_at).getTime() <= now,
      options: optRows
        .filter((o) => o.poll_id === p.id)
        .map((o) => ({
          id: o.id,
          text: o.text,
          votes: o.votes,
          ...(anonymous
            ? {}
            : { voters: voterRows.filter((v) => v.poll_id === p.id && v.option_id === o.id).map((v) => v.full_name) }),
        })),
      my_votes: myRows.filter((m) => m.poll_id === p.id).map((m) => m.option_id),
    });
  }
  return result;
}

async function listPosts(request: Request, env: Env): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const url = new URL(request.url);
  const section = url.searchParams.get("section") === "important" ? "important" : "posts";
  // РџРѕСЃС‚СЂР°РЅРёС‡РЅР°СЏ Р·Р°РіСЂСѓР·РєР°: before вЂ” id РїРѕСЃР»РµРґРЅРµРіРѕ РїРѕСЃС‚Р°, РєРѕС‚РѕСЂС‹Р№ СѓР¶Рµ РЅР° СЌРєСЂР°РЅРµ; limit вЂ” СЃРєРѕР»СЊРєРѕ РґР°С‚СЊ
  const before = Math.max(0, parseInt(url.searchParams.get("before") ?? "0", 10) || 0);
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") ?? "20", 10) || 20));
  const fetched = (
    await env.DB.prepare(
      `SELECT p.id, p.body, p.photo_id, p.text_position, p.attachment_id, p.attachment_name,
              p.created_at, p.author_id, u.full_name AS author_name,
              (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count
         FROM posts p JOIN users u ON u.id = p.author_id
        WHERE p.section = ? AND p.hidden = 0 AND (? = 0 OR p.id < ?)
        ORDER BY p.id DESC LIMIT ?`,
    )
      .bind(section, before, before, limit + 1)
      .all()
  ).results as Array<{ id: number }>;
  // Р›РёС€РЅСЏСЏ Р·Р°РїРёСЃСЊ РЅСѓР¶РЅР° С‚РѕР»СЊРєРѕ С‡С‚РѕР±С‹ РїРѕРЅСЏС‚СЊ, РµСЃС‚СЊ Р»Рё РµС‰С‘ РїРѕСЃС‚С‹
  const hasMore = fetched.length > limit;
  const rows = hasMore ? fetched.slice(0, limit) : fetched;
  const polls = await loadPolls(
    env,
    rows.map((r) => r.id),
    viewer.id,
  );
  const reactions = await loadReactions(
    env,
    "post",
    rows.map((r) => r.id),
    viewer.id,
  );
  return json({
    posts: rows.map((r) => ({ ...r, poll: polls.get(r.id) ?? null, reactions: reactions.get(r.id) ?? [] })),
    viewer_id: viewer.id,
    viewer_committee: isCommittee(viewer),
    can_post_important: await canPostImportant(env, viewer),
    has_more: hasMore,
  });
}

async function addPost(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const text = str(body.body, 2000);
  const photoId = str(body.photo_id, 64);
  const attachmentId = str(body.attachment_id, 64);
  const textPosition = body.text_position === "bottom" ? "bottom" : "top";
  const section = body.section === "important" ? "important" : "posts";
  if (section === "important" && !(await canPostImportant(env, user))) {
    return json({ error: "Р’ В«Р’Р°Р¶РЅРѕРµВ» РјРѕР¶РµС‚ РїРёСЃР°С‚СЊ С‚РѕР»СЊРєРѕ РєРѕРјСЃРѕСЃС‚Р°РІ Рё РѕС‚РјРµС‡РµРЅРЅС‹Рµ РёРј СѓС‡Р°СЃС‚РЅРёРєРё" }, 403);
  }

  let poll: {
    question: string;
    options: string[];
    multiple: boolean;
    lock: boolean;
    anonymous: boolean;
    endsAt: string | null;
  } | null = null;
  if (body.poll && typeof body.poll === "object") {
    const p = body.poll as Record<string, unknown>;
    const question = str(p.question, 300);
    const options = Array.isArray(p.options) ? p.options.map((o) => str(o, 200)).filter(Boolean) : [];
    if (!question) return json({ error: "РќР°РїРёС€РёС‚Рµ С‚РµРјСѓ РѕРїСЂРѕСЃР°" }, 400);
    if (options.length < 2) return json({ error: "Р’ РѕРїСЂРѕСЃРµ РґРѕР»Р¶РЅРѕ Р±С‹С‚СЊ РЅРµ РјРµРЅСЊС€Рµ РґРІСѓС… РІР°СЂРёР°РЅС‚РѕРІ" }, 400);
    if (options.length > MAX_POLL_OPTIONS) return json({ error: "Р’ РѕРїСЂРѕСЃРµ РЅРµ Р±РѕР»СЊС€Рµ 10 РІР°СЂРёР°РЅС‚РѕРІ" }, 400);
    let endsAt: string | null = null;
    if (p.ends_at) {
      const t = Date.parse(String(p.ends_at));
      if (Number.isNaN(t) || t <= Date.now()) return json({ error: "Р’СЂРµРјСЏ РѕРєРѕРЅС‡Р°РЅРёСЏ РѕРїСЂРѕСЃР° РґРѕР»Р¶РЅРѕ Р±С‹С‚СЊ РІ Р±СѓРґСѓС‰РµРј" }, 400);
      endsAt = new Date(t).toISOString();
    }
    poll = {
      question,
      options,
      multiple: p.multiple === true,
      lock: p.lock === true,
      anonymous: p.anonymous === true,
      endsAt,
    };
  }
  if (!text && !photoId && !attachmentId && !poll) {
    return json({ error: "РќР°РїРёС€РёС‚Рµ С‚РµРєСЃС‚, РґРѕР±Р°РІСЊС‚Рµ С„Р°Р№Р» РёР»Рё РѕРїСЂРѕСЃ" }, 400);
  }

  if (photoId) {
    const file = await env.FILES.getWithMetadata<{ uploadedBy: number; contentType: string }>(`file:${photoId}`);
    if (!file.value || file.metadata?.uploadedBy !== user.id || !file.metadata?.contentType?.startsWith("image/")) {
      return json({ error: "Р¤РѕС‚Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 400);
    }
  }

  let attachmentName: string | null = null;
  if (attachmentId) {
    if (!/^[A-Za-z0-9_-]{10,64}$/.test(attachmentId)) return json({ error: "Р¤Р°Р№Р» РЅРµ РЅР°Р№РґРµРЅ" }, 400);
    const att = await env.FILES.getWithMetadata<{ uploadedBy: number; name: string }>(`att:${attachmentId}`);
    if (!att.value || att.metadata?.uploadedBy !== user.id) return json({ error: "Р¤Р°Р№Р» РЅРµ РЅР°Р№РґРµРЅ" }, 400);
    attachmentName = att.metadata.name;
  }

  const result = await env.DB.prepare(
    `INSERT INTO posts (author_id, body, photo_id, text_position, attachment_id, attachment_name, section)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(user.id, text, photoId || null, textPosition, attachmentId || null, attachmentName, section)
    .run();
  const postId = result.meta?.last_row_id;

  if (poll && postId) {
    const pollResult = await env.DB.prepare(
      "INSERT INTO polls (post_id, question, multiple, lock_vote, anonymous, ends_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(postId, poll.question, poll.multiple ? 1 : 0, poll.lock ? 1 : 0, poll.anonymous ? 1 : 0, poll.endsAt)
      .run();
    const pollId = pollResult.meta?.last_row_id;
    await env.DB.batch(
      poll.options.map((optText, i) =>
        env.DB.prepare("INSERT INTO poll_options (poll_id, text, position) VALUES (?, ?, ?)").bind(pollId, optText, i),
      ),
    );
  }
  return json({ ok: true, id: postId }, 201);
}

async function deletePost(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const post = await env.DB.prepare("SELECT author_id, attachment_id FROM posts WHERE id = ?")
    .bind(id)
    .first<{ author_id: number; attachment_id: string | null }>();
  if (!post) return json({ error: "РџРѕСЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (post.author_id !== user.id && !(await allowed(env, user, "feed_delete_others"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);

  await env.DB.prepare("DELETE FROM poll_votes WHERE poll_id IN (SELECT id FROM polls WHERE post_id = ?)").bind(id).run();
  await env.DB.prepare("DELETE FROM poll_options WHERE poll_id IN (SELECT id FROM polls WHERE post_id = ?)").bind(id).run();
  await env.DB.prepare("DELETE FROM polls WHERE post_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'comment' AND target_id IN (SELECT id FROM comments WHERE post_id = ?)").bind(id).run();
  await env.DB.prepare("DELETE FROM comments WHERE post_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'post' AND target_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
  if (post.attachment_id) {
    await env.FILES.delete(`att:${post.attachment_id}`);
    await untrackFile(env, `att:${post.attachment_id}`);
  }
  return json({ ok: true });
}

// Р“РѕР»РѕСЃ РІ РѕРїСЂРѕСЃРµ: РѕРґРёРЅРѕС‡РЅС‹Р№ РІС‹Р±РѕСЂ Р·Р°РјРµРЅСЏРµС‚ РїСЂРѕС€Р»С‹Р№ РіРѕР»РѕСЃ, РјРЅРѕР¶РµСЃС‚РІРµРЅРЅС‹Р№ вЂ” РїРµСЂРµРєР»СЋС‡Р°РµС‚ РІР°СЂРёР°РЅС‚.
// В«Р—Р°РїСЂРµС‚РёС‚СЊ РѕС‚РјРµРЅСѓ РіРѕР»РѕСЃР°В»: РїРѕСЃР»Рµ РіРѕР»РѕСЃР° РёР·РјРµРЅРёС‚СЊ РµРіРѕ РЅРµР»СЊР·СЏ.
async function votePoll(request: Request, env: Env, pollId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const optionId = Number(body.option_id);

  const poll = await env.DB.prepare("SELECT id, multiple, lock_vote, ends_at FROM polls WHERE id = ?")
    .bind(pollId)
    .first<{ id: number; multiple: number; lock_vote: number; ends_at: string | null }>();
  if (!poll) return json({ error: "РћРїСЂРѕСЃ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (poll.ends_at && new Date(poll.ends_at).getTime() <= Date.now()) {
    return json({ error: "Р“РѕР»РѕСЃРѕРІР°РЅРёРµ Р·Р°РІРµСЂС€РµРЅРѕ" }, 400);
  }
  const option = await env.DB.prepare("SELECT id FROM poll_options WHERE id = ? AND poll_id = ?")
    .bind(optionId, pollId)
    .first();
  if (!option) return json({ error: "Р’Р°СЂРёР°РЅС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 400);

  const mine = (
    await env.DB.prepare("SELECT option_id FROM poll_votes WHERE poll_id = ? AND user_id = ?")
      .bind(pollId, user.id)
      .all<{ option_id: number }>()
  ).results;
  const has = mine.some((m) => m.option_id === optionId);

  if (poll.lock_vote) {
    // РћС‚РјРµРЅР° РіРѕР»РѕСЃР° Р·Р°РїСЂРµС‰РµРЅР°; РїСЂРё РѕРґРёРЅРѕС‡РЅРѕРј РІС‹Р±РѕСЂРµ СЃРјРµРЅР° РІР°СЂРёР°РЅС‚Р° вЂ” С‚РѕР¶Рµ РѕС‚РјРµРЅР° РїСЂРѕС€Р»РѕРіРѕ
    if (has) return json({ error: "Р“РѕР»РѕСЃ РЅРµР»СЊР·СЏ РѕС‚РјРµРЅРёС‚СЊ" }, 403);
    if (!poll.multiple && mine.length > 0) return json({ error: "Р“РѕР»РѕСЃ РЅРµР»СЊР·СЏ РёР·РјРµРЅРёС‚СЊ" }, 403);
  }

  if (has) {
    await env.DB.prepare("DELETE FROM poll_votes WHERE poll_id = ? AND user_id = ? AND option_id = ?")
      .bind(pollId, user.id, optionId)
      .run();
  } else {
    if (!poll.multiple) {
      await env.DB.prepare("DELETE FROM poll_votes WHERE poll_id = ? AND user_id = ?").bind(pollId, user.id).run();
    }
    await env.DB.prepare("INSERT OR IGNORE INTO poll_votes (poll_id, option_id, user_id) VALUES (?, ?, ?)")
      .bind(pollId, optionId, user.id)
      .run();
  }
  return json({ ok: true });
}

// Р›СЋР±РѕР№ С„Р°Р№Р» РґР»СЏ РїРѕСЃС‚Р°: РґРѕ 20 РњР‘, С…СЂР°РЅРёС‚СЃСЏ РІ KV, СЃРєР°С‡РёРІР°РµС‚СЃСЏ РїРѕ СЃСЃС‹Р»РєРµ
async function uploadAttachment(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const name = decodeHeader(request.headers.get("x-file-name"), 200);
  if (!name) return json({ error: "РќРµ СѓРєР°Р·Р°РЅРѕ РёРјСЏ С„Р°Р№Р»Р°" }, 400);
  const type =
    (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() || "application/octet-stream";
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return json({ error: "РџСѓСЃС‚РѕР№ С„Р°Р№Р»" }, 400);
  if (bytes.byteLength > MAX_ATTACHMENT) return json({ error: "Р¤Р°Р№Р» Р±РѕР»СЊС€Рµ 20 РњР‘" }, 413);

  const id = randomToken(16);
  await env.FILES.put(`att:${id}`, bytes, { metadata: { contentType: type, name, uploadedBy: user.id } });
  await trackFile(env, `att:${id}`, "attachment", bytes.byteLength);
  return json({ id, name }, 201);
}

async function getAttachment(request: Request, env: Env, id: string): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(id)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const file = await env.FILES.getWithMetadata<{ contentType: string; name: string }>(`att:${id}`, "arrayBuffer");
  if (!file.value) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const name = file.metadata?.name ?? "file";
  return new Response(file.value, {
    headers: {
      "content-type": file.metadata?.contentType ?? "application/octet-stream",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      ...CORS,
    },
  });
}

// ---------- СЂРµР°РєС†РёРё Рё РєРѕРјРјРµРЅС‚Р°СЂРёРё ----------

const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🙏"];

interface ReactionSummary {
  emoji: string;
  count: number;
  mine: boolean;
  users: string[];
}

// Р РµР°РєС†РёРё РґР»СЏ РЅР°Р±РѕСЂР° РїРѕСЃС‚РѕРІ РёР»Рё РєРѕРјРјРµРЅС‚Р°СЂРёРµРІ: СЃРєРѕР»СЊРєРѕ РєР°Р¶РґРѕРіРѕ СЌРјРѕРґР·Рё Рё РїРѕСЃС‚Р°РІРёР» Р»Рё РёС… СЃР°Рј СѓС‡Р°СЃС‚РЅРёРє
async function loadReactions(
  env: Env,
  type: "post" | "comment" | "message",
  ids: number[],
  userId: number,
): Promise<Map<number, ReactionSummary[]>> {
  const result = new Map<number, ReactionSummary[]>();
  if (ids.length === 0) return result;
  const marks = ids.map(() => "?").join(",");
  const rows = (
    await env.DB.prepare(
      `SELECT target_id, emoji, COUNT(*) AS count,
              SUM(CASE WHEN user_id = ? THEN 1 ELSE 0 END) AS mine
         FROM reactions WHERE target_type = ? AND target_id IN (${marks})
        GROUP BY target_id, emoji ORDER BY count DESC`,
    )
      .bind(userId, type, ...ids)
      .all<{ target_id: number; emoji: string; count: number; mine: number }>()
  ).results;
  for (const r of rows) {
    const list = result.get(r.target_id) ?? [];
    list.push({ emoji: r.emoji, count: r.count, mine: r.mine > 0, users: [] });
    result.set(r.target_id, list);
  }
  // Имена тех, кто поставил реакцию (для подсказки при наведении)
  const who = (
    await env.DB.prepare(
      `SELECT r.target_id, r.emoji, u.full_name
         FROM reactions r JOIN users u ON u.id = r.user_id
        WHERE r.target_type = ? AND r.target_id IN (${marks})
        ORDER BY u.full_name`,
    )
      .bind(type, ...ids)
      .all<{ target_id: number; emoji: string; full_name: string }>()
  ).results;
  for (const w of who) {
    const item = result.get(w.target_id)?.find((x) => x.emoji === w.emoji);
    if (item) item.users.push(w.full_name);
  }
  return result;
}

// РџРѕСЃС‚Р°РІРёС‚СЊ СЌРјРѕРґР·Рё: РїРѕРІС‚РѕСЂРЅС‹Р№ РЅР°Р¶Р°С‚РёРµ РЅР° С‚РѕС‚ Р¶Рµ СЌРјРѕРґР·Рё СѓР±РёСЂР°РµС‚ СЂРµР°РєС†РёСЋ, РґСЂСѓРіРѕР№ вЂ” Р·Р°РјРµРЅСЏРµС‚
async function toggleReaction(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const type =
    body.target_type === "post" ? "post" : body.target_type === "comment" ? "comment" : body.target_type === "message" ? "message" : null;
  const id = Number(body.target_id);
  const emoji = typeof body.emoji === "string" ? body.emoji : "";
  if (!type || !Number.isInteger(id) || id <= 0) return json({ error: "РќРµРІРµСЂРЅС‹Р№ РѕР±СЉРµРєС‚" }, 400);
  if (!EMOJIS.includes(emoji)) return json({ error: "РўР°РєРѕР№ СЂРµР°РєС†РёРё РЅРµС‚" }, 400);

  const table = type === "post" ? "posts" : type === "comment" ? "comments" : "messages";
  // chat_id РµСЃС‚СЊ С‚РѕР»СЊРєРѕ Сѓ СЃРѕРѕР±С‰РµРЅРёР№; Сѓ РїРѕСЃС‚РѕРІ Рё РєРѕРјРјРµРЅС‚Р°СЂРёРµРІ С‚Р°РєРѕР№ РєРѕР»РѕРЅРєРё РЅРµС‚
  const exists = await env.DB.prepare(`SELECT id${type === "message" ? ", chat_id" : ""} FROM ${table} WHERE id = ?`)
    .bind(id)
    .first<{ id: number; chat_id?: number }>();
  if (!exists) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  let chatIdForEvent: number | null = null;
  if (type === "message") {
    const chat = await chatById(env, exists.chat_id ?? 0);
    if (!chat || !(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
    chatIdForEvent = chat.id;
  }

  const current = await env.DB.prepare(
    "SELECT emoji FROM reactions WHERE target_type = ? AND target_id = ? AND user_id = ?",
  )
    .bind(type, id, user.id)
    .first<{ emoji: string }>();
  if (current?.emoji === emoji) {
    await env.DB.prepare("DELETE FROM reactions WHERE target_type = ? AND target_id = ? AND user_id = ?")
      .bind(type, id, user.id)
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO reactions (target_type, target_id, user_id, emoji) VALUES (?, ?, ?, ?)
       ON CONFLICT(target_type, target_id, user_id) DO UPDATE SET emoji = excluded.emoji`,
    )
      .bind(type, id, user.id, emoji)
      .run();
  }
  if (chatIdForEvent !== null) await ablyPublish(env, chatIdForEvent, "react", { id, chat_id: chatIdForEvent });
  return json({ ok: true });
}

async function listComments(request: Request, env: Env, postId: number): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const rows = (
    await env.DB.prepare(
      `SELECT c.id, c.body, c.created_at, c.author_id, u.full_name AS author_name
         FROM comments c JOIN users u ON u.id = c.author_id
        WHERE c.post_id = ? ORDER BY c.created_at, c.id`,
    )
      .bind(postId)
      .all()
  ).results as Array<{ id: number }>;
  const reactions = await loadReactions(
    env,
    "comment",
    rows.map((r) => r.id),
    viewer.id,
  );
  return json({
    comments: rows.map((r) => ({ ...r, reactions: reactions.get(r.id) ?? [] })),
    viewer_id: viewer.id,
    viewer_committee: isCommittee(viewer),
  });
}

async function addComment(request: Request, env: Env, postId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const text = str(body.body, 1000);
  if (!text) return json({ error: "РќР°РїРёС€РёС‚Рµ РєРѕРјРјРµРЅС‚Р°СЂРёР№" }, 400);
  const post = await env.DB.prepare("SELECT id FROM posts WHERE id = ?").bind(postId).first();
  if (!post) return json({ error: "РџРѕСЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await env.DB.prepare("INSERT INTO comments (post_id, author_id, body) VALUES (?, ?, ?)")
    .bind(postId, user.id, text)
    .run();
  return json({ ok: true }, 201);
}

async function deleteComment(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT author_id FROM comments WHERE id = ?")
    .bind(id)
    .first<{ author_id: number }>();
  if (!row) return json({ error: "РљРѕРјРјРµРЅС‚Р°СЂРёР№ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (row.author_id !== user.id && !(await allowed(env, user, "feed_delete_others"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'comment' AND target_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

// ---------- РїРµСЃРЅРё ----------
// РђСѓРґРёРѕ С…СЂР°РЅРёС‚СЃСЏ РІ KV (РєР»СЋС‡ song:<id>), СЃРїРёСЃРѕРє Рё РїРѕСЂСЏРґРѕРє вЂ” РІ С‚Р°Р±Р»РёС†Рµ songs.
// Р—Р°РіСЂСѓР¶Р°С‚СЊ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ РєРѕРјСЃРѕСЃС‚Р°РІ.

const ALLOWED_AUDIO = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/wav", "audio/ogg"];
const MAX_AUDIO = 20 * 1024 * 1024;

// Р—Р°РіРѕР»РѕРІРєРё HTTP РїРµСЂРµРґР°СЋС‚СЃСЏ С‚РѕР»СЊРєРѕ Р»Р°С‚РёРЅРёС†РµР№, РїРѕСЌС‚РѕРјСѓ РЅР°Р·РІР°РЅРёРµ Рё Р°РІС‚РѕСЂ РїСЂРёС…РѕРґСЏС‚ РІ URL-РєРѕРґРёСЂРѕРІРєРµ
function decodeHeader(value: string | null, max: number): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value).trim().slice(0, max);
  } catch {
    return "";
  }
}

async function listSongs(request: Request, env: Env): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const rows = await env.DB.prepare(
    "SELECT id, title, author, created_at FROM songs ORDER BY position, created_at",
  ).all();
  return json({ songs: rows.results });
}

async function addSong(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user || !(await allowed(env, user, "music_upload"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);

  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO.includes(type)) return json({ error: "РњРѕР¶РЅРѕ Р·Р°РіСЂСѓР¶Р°С‚СЊ С‚РѕР»СЊРєРѕ Р°СѓРґРёРѕ: mp3, m4a, wav, ogg" }, 400);

  const title = decodeHeader(request.headers.get("x-song-title"), 200);
  const author = decodeHeader(request.headers.get("x-song-author"), 200);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ РїРµСЃРЅРё" }, 400);

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return json({ error: "РџСѓСЃС‚РѕР№ С„Р°Р№Р»" }, 400);
  if (bytes.byteLength > MAX_AUDIO) return json({ error: "Р¤Р°Р№Р» Р±РѕР»СЊС€Рµ 20 РњР‘" }, 413);

  const id = randomToken(16);
  await env.FILES.put(`song:${id}`, bytes, { metadata: { contentType: type } });
  await trackFile(env, `song:${id}`, "song", bytes.byteLength);
  await env.DB.prepare(
    `INSERT INTO songs (id, title, author, content_type, position, uploaded_by)
     VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM songs), ?)`,
  )
    .bind(id, title, author, type, user.id)
    .run();
  return json({ ok: true, id }, 201);
}

async function getSongAudio(request: Request, env: Env, id: string): Promise<Response> {
  const viewer = await approvedUser(request, env);
  if (!viewer) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(id)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);

  const file = await env.FILES.getWithMetadata<{ contentType: string }>(`song:${id}`, "arrayBuffer");
  if (!file.value) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  return new Response(file.value, {
    headers: {
      "content-type": file.metadata?.contentType ?? "audio/mpeg",
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
      ...CORS,
    },
  });
}

async function deleteSong(request: Request, env: Env, id: string): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user || !(await allowed(env, user, "music_upload"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const result = await env.DB.prepare("DELETE FROM songs WHERE id = ?").bind(id).run();
  if (result.meta?.changes === 0) return json({ error: "РџРµСЃРЅСЏ РЅРµ РЅР°Р№РґРµРЅР°" }, 404);
  await env.FILES.delete(`song:${id}`);
  await untrackFile(env, `song:${id}`);
  return json({ ok: true });
}

// ---------- РјР°СЂС€СЂСѓС‚РёР·Р°С†РёСЏ ----------

// ---------- С‡Р°С‚С‹ ----------
// РЎРѕРѕР±С‰РµРЅРёСЏ С…СЂР°РЅСЏС‚СЃСЏ РІ D1, Р° РґРѕСЃС‚Р°РІР»СЏСЋС‚СЃСЏ РІ СЂРµР°Р»СЊРЅРѕРј РІСЂРµРјРµРЅРё С‡РµСЂРµР· Ably.
// Р‘СЂР°СѓР·РµСЂ РїРѕР»СѓС‡Р°РµС‚ С‚РѕРєРµРЅ С‚РѕР»СЊРєРѕ СЃ РїСЂР°РІРѕРј РїРѕРґРїРёСЃРєРё РЅР° С‡Р°С‚С‹, РєРѕС‚РѕСЂС‹Рµ РµРјСѓ РґРѕСЃС‚СѓРїРЅС‹.

const CHAT_MESSAGE_MAX = 2000;

interface ChatRow {
  id: number;
  kind: string;
}

interface MessageRow {
  canvas_id?: number | null;
  canvas_mode?: string | null;
  canvas_until?: string | null;
  transcript?: string | null;
  author_photo_id?: string | null;
  id: number;
  chat_id: number;
  author_id: number;
  author_name: string;
  body: string;
  attachment_id: string | null;
  attachment_name: string | null;
  attachment_kind: string | null;
  created_at: string;
  edited_at: string | null;
  deleted: number;
  reply_to_id: number | null;
  reply_author: string | null;
  reply_body: string | null;
  forwarded_from: string | null;
}

async function chatById(env: Env, id: number): Promise<ChatRow | null> {
  return await env.DB.prepare("SELECT id, kind FROM chats WHERE id = ?").bind(id).first<ChatRow>();
}

async function canAccessChat(env: Env, user: UserRow, chat: ChatRow): Promise<boolean> {
  if (chat.kind === "general") return true;
  if (chat.kind === "committee") return isCommittee(user);
  const member = await env.DB.prepare("SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ?")
    .bind(chat.id, user.id)
    .first();
  return !!member;
}

async function accessibleChatIds(env: Env, user: UserRow): Promise<number[]> {
  const rows = await env.DB.prepare(
    `SELECT c.id FROM chats c LEFT JOIN chat_members m ON m.chat_id = c.id AND m.user_id = ?
      WHERE c.kind = 'general' OR (c.kind = 'committee' AND ? = 1) OR m.user_id IS NOT NULL`,
  )
    .bind(user.id, isCommittee(user) ? 1 : 0)
    .all<{ id: number }>();
  return rows.results.map((r) => r.id);
}

// РћС‚РїСЂР°РІРєР° СЃРѕР±С‹С‚РёСЏ РІ РєР°РЅР°Р» С‡Р°С‚Р°. РћС€РёР±РєР° РґРѕСЃС‚Р°РІРєРё РЅРµ Р»РѕРјР°РµС‚ СЃРѕС…СЂР°РЅРµРЅРёРµ СЃРѕРѕР±С‰РµРЅРёСЏ.
async function ablyPublish(env: Env, chatId: number, name: string, data: unknown): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  try {
    await fetch(`https://rest.ably.io/channels/${encodeURIComponent(`chat:${chatId}`)}/messages`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(env.ABLY_API_KEY)}`, "content-type": "application/json" },
      body: JSON.stringify({ name, data: JSON.stringify(data) }),
    });
  } catch {
    // РљР»РёРµРЅС‚С‹ РїСЂРё СЃР»РµРґСѓСЋС‰РµРј РѕС‚РєСЂС‹С‚РёРё С‡Р°С‚Р° Р·Р°РіСЂСѓР·СЏС‚ СЃРѕРѕР±С‰РµРЅРёСЏ СЃР°РјРё
  }
}

// РўРѕРєРµРЅ Ably: РїСЂР°РІРѕ РїРѕРґРїРёСЃРєРё С‚РѕР»СЊРєРѕ РЅР° РґРѕСЃС‚СѓРїРЅС‹Рµ СЌС‚РѕРјСѓ СѓС‡Р°СЃС‚РЅРёРєСѓ С‡Р°С‚С‹ (Р¶РёРІС‘С‚ С‡Р°СЃ)
async function ablyToken(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (!env.ABLY_API_KEY) return json({ error: "Р§Р°С‚С‹ РµС‰С‘ РЅРµ РїРѕРґРєР»СЋС‡РµРЅС‹" }, 503);
  const capability: Record<string, string[]> = {};
  const chatIds = await accessibleChatIds(env, user);
  for (const id of chatIds) capability[`chat:${id}`] = ["subscribe"];
  if (chatIds.length > 0 && chatIds.length <= 90) {
    const calls = await env.DB.prepare(
      `SELECT id FROM calls WHERE ended_at IS NULL AND chat_id IN (${chatIds.map(() => "?").join(",")})`,
    )
      .bind(...chatIds)
      .all<{ id: number }>();
    for (const c of calls.results) capability[`call:${c.id}`] = ["subscribe"];
  }
  const keyName = env.ABLY_API_KEY.split(":")[0];
  const res = await fetch(`https://rest.ably.io/keys/${encodeURIComponent(keyName)}/requestToken`, {
    method: "POST",
    headers: { authorization: `Basic ${btoa(env.ABLY_API_KEY)}`, "content-type": "application/json" },
    body: JSON.stringify({ capability: JSON.stringify(capability), ttl: 3600 * 1000 }),
  });
  if (!res.ok) return json({ error: "РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕРґРєР»СЋС‡РёС‚СЊ С‡Р°С‚" }, 502);
  return new Response(await res.text(), {
    headers: { "content-type": "application/json; charset=utf-8", ...CORS },
  });
}

async function listChats(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  // «Избранное» — личный чат самого пользователя: создаём, если его ещё нет
  await env.DB.prepare(
  "INSERT OR IGNORE INTO chats (kind, title, personal_key, created_by) VALUES ('favorites', 'Избранное', ?, ?)",
  )
    .bind(`fav:${user.id}`, user.id)
    .run();
  await env.DB.prepare(
    "INSERT OR IGNORE INTO chat_members (chat_id, user_id, last_read_id) SELECT id, ?, 0 FROM chats WHERE personal_key = ?",
  )
    .bind(user.id, `fav:${user.id}`)
    .run();
  // Р”Р»СЏ РѕР±С‰РµРіРѕ С‡Р°С‚Р° Рё С‡Р°С‚Р° РєРѕРјСЃРѕСЃС‚Р°РІР° СЃРѕР·РґР°С‘Рј Р·Р°РїРёСЃСЊ Рѕ С‡Р»РµРЅСЃС‚РІРµ: РІ РЅРµР№ С…СЂР°РЅРёС‚СЃСЏ, С‡С‚Рѕ РїСЂРѕС‡РёС‚Р°РЅРѕ.
  // РЎС‚Р°СЂС‹Рµ СЃРѕРѕР±С‰РµРЅРёСЏ РЅРµ СЃС‡РёС‚Р°СЋС‚СЃСЏ РЅРµРїСЂРѕС‡РёС‚Р°РЅРЅС‹РјРё.
  await env.DB.prepare(
    `INSERT OR IGNORE INTO chat_members (chat_id, user_id, last_read_id)
     SELECT c.id, ?, COALESCE((SELECT MAX(id) FROM messages WHERE chat_id = c.id), 0)
       FROM chats c WHERE c.kind = 'general' OR (c.kind = 'committee' AND ? = 1)`,
  )
    .bind(user.id, isCommittee(user) ? 1 : 0)
    .run();

  const rows = await env.DB.prepare(
    `SELECT c.id, c.kind, c.title, c.photo_id, c.description, c.invite_mode, c.edit_mode, c.mention_mode, c.created_by,
            (SELECT p.photo_id FROM chat_members x LEFT JOIN profiles p ON p.user_id = x.user_id
              WHERE x.chat_id = c.id AND x.user_id <> ? LIMIT 1) AS other_photo,
            (SELECT body FROM messages WHERE chat_id = c.id AND deleted = 0 ORDER BY id DESC LIMIT 1) AS last_body,
            (SELECT attachment_kind FROM messages WHERE chat_id = c.id AND deleted = 0 ORDER BY id DESC LIMIT 1) AS last_kind,
            (SELECT created_at FROM messages WHERE chat_id = c.id ORDER BY id DESC LIMIT 1) AS last_at,
            (SELECT u.full_name FROM chat_members x JOIN users u ON u.id = x.user_id
              WHERE x.chat_id = c.id AND x.user_id <> ? LIMIT 1) AS other_name,
            (SELECT COUNT(*) FROM messages WHERE chat_id = c.id AND deleted = 0 AND author_id <> ?
              AND id > COALESCE(m.last_read_id, 0)) AS unread
       FROM chats c
       JOIN chat_members m ON m.chat_id = c.id AND m.user_id = ?
      ORDER BY COALESCE((SELECT created_at FROM messages WHERE chat_id = c.id ORDER BY id DESC LIMIT 1), c.created_at) DESC`,
  )
    .bind(user.id, user.id, user.id, user.id)
    .all<{
      id: number;
      kind: string;
      title: string | null;
      photo_id: string | null;
      description: string | null;
      invite_mode: string;
      edit_mode: string;
      mention_mode: string;
      created_by: number | null;
      other_photo: string | null;
      last_body: string | null;
      last_kind: string | null;
      last_at: string | null;
      other_name: string | null;
      unread: number;
    }>();

  const chats = rows.results.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.kind === "personal" ? r.other_name ?? "Р›РёС‡РЅС‹Р№ С‡Р°С‚" : r.title ?? "",
    photo_id: r.kind === "personal" ? r.other_photo : r.photo_id,
    description: r.description,
    invite_mode: r.invite_mode,
    edit_mode: r.edit_mode,
    mention_mode: r.mention_mode,
    created_by: r.created_by,
    last_body: r.last_body,
    last_kind: r.last_kind,
    last_at: r.last_at,
    unread: r.unread,
  }));
  return json({ chats });
}

async function createChat(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);

  if (body.kind === "personal") {
    const otherId = Number(body.user_id);
    if (!Number.isInteger(otherId) || otherId === user.id) return json({ error: "Р’С‹Р±РµСЂРёС‚Рµ СЃРѕР±РµСЃРµРґРЅРёРєР°" }, 400);
    const other = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'approved'")
      .bind(otherId)
      .first();
    if (!other) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
    const key = `${Math.min(user.id, otherId)}:${Math.max(user.id, otherId)}`;
    const existing = await env.DB.prepare("SELECT id FROM chats WHERE personal_key = ?")
      .bind(key)
      .first<{ id: number }>();
    if (existing) return json({ id: existing.id });
    const res = await env.DB.prepare("INSERT INTO chats (kind, personal_key, created_by) VALUES ('personal', ?, ?)")
      .bind(key, user.id)
      .run();
    const id = Number(res.meta.last_row_id);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)").bind(id, user.id),
      env.DB.prepare("INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)").bind(id, otherId),
    ]);
    return json({ id }, 201);
  }

  if (body.kind === "group") {
    const title = str(body.title, 60);
    if (!title) return json({ error: "Р’РІРµРґРёС‚Рµ РЅР°Р·РІР°РЅРёРµ РіСЂСѓРїРїС‹" }, 400);
    const wanted = new Set<number>([user.id]);
    if (Array.isArray(body.member_ids)) {
      for (const v of body.member_ids) {
        const n = Number(v);
        if (Number.isInteger(n) && n > 0) wanted.add(n);
      }
    }
    const members: number[] = [];
    for (const id of wanted) {
      const ok = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'approved'").bind(id).first();
      if (ok) members.push(id);
    }
    if (members.length < 2) return json({ error: "Р”РѕР±Р°РІСЊС‚Рµ С…РѕС‚СЏ Р±С‹ РѕРґРЅРѕРіРѕ СѓС‡Р°СЃС‚РЅРёРєР°" }, 400);
    const res = await env.DB.prepare("INSERT INTO chats (kind, title, created_by) VALUES ('group', ?, ?)")
      .bind(title, user.id)
      .run();
    const id = Number(res.meta.last_row_id);
    await env.DB.batch(
      members.map((m) => env.DB.prepare("INSERT INTO chat_members (chat_id, user_id) VALUES (?, ?)").bind(id, m)),
    );
    return json({ id }, 201);
  }

  return json({ error: "РќРµРёР·РІРµСЃС‚РЅС‹Р№ С‚РёРї С‡Р°С‚Р°" }, 400);
}

function publicMessage(r: MessageRow): Record<string, unknown> {
  const deleted = !!r.deleted;
  return {
    id: r.id,
    chat_id: r.chat_id,
    author_id: r.author_id,
    author_name: r.author_name,
    author_photo_id: r.author_photo_id ?? null,
    body: deleted ? "" : r.body,
    attachment_id: deleted ? null : r.attachment_id,
    attachment_name: deleted ? null : r.attachment_name,
    attachment_kind: deleted ? null : r.attachment_kind,
    created_at: r.created_at,
    edited_at: r.edited_at,
    deleted,
    reply_to: r.reply_to_id ? { id: r.reply_to_id, author_name: r.reply_author ?? "", body: r.reply_body ?? "" } : null,
    forwarded_from: r.forwarded_from ?? null,
    transcript: deleted ? null : r.transcript ?? null,
    canvas_id: deleted ? null : r.canvas_id ?? null,
    canvas_mode: deleted ? null : r.canvas_mode ?? null,
    canvas_until: deleted ? null : r.canvas_until ?? null,
  };
}

const MESSAGE_SELECT = `SELECT m.id, m.chat_id, m.author_id, u.full_name AS author_name, m.body,
       m.attachment_id, m.attachment_name, m.attachment_kind, m.created_at, m.edited_at, m.deleted,
       m.reply_to_id, m.forwarded_from, m.transcript, m.canvas_id,
       (SELECT cv.mode FROM canvases cv WHERE cv.id = m.canvas_id) AS canvas_mode,
       (SELECT cv.edit_until FROM canvases cv WHERE cv.id = m.canvas_id) AS canvas_until,
       (SELECT p.photo_id FROM profiles p WHERE p.user_id = m.author_id) AS author_photo_id,
       (SELECT u2.full_name FROM messages x JOIN users u2 ON u2.id = x.author_id WHERE x.id = m.reply_to_id) AS reply_author,
       (SELECT CASE WHEN x.deleted = 0 THEN x.body ELSE '' END FROM messages x WHERE x.id = m.reply_to_id) AS reply_body
  FROM messages m JOIN users u ON u.id = m.author_id`;

async function listMessages(request: Request, env: Env, chatId: number, url: URL): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);

  const after = Number(url.searchParams.get("after") ?? 0);
  const before = Number(url.searchParams.get("before") ?? 0);
  let rows: MessageRow[];
  if (after > 0) {
    rows = (
      await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.chat_id = ? AND m.id > ? AND m.deleted = 0 ORDER BY m.id ASC LIMIT 100`)
        .bind(chatId, after)
        .all<MessageRow>()
    ).results;
  } else {
    const limit = 50;
    const sql = before > 0
      ? `${MESSAGE_SELECT} WHERE m.chat_id = ? AND m.id < ? AND m.deleted = 0 ORDER BY m.id DESC LIMIT ${limit}`
      : `${MESSAGE_SELECT} WHERE m.chat_id = ? AND m.deleted = 0 ORDER BY m.id DESC LIMIT ${limit}`;
    const stmt = before > 0 ? env.DB.prepare(sql).bind(chatId, before) : env.DB.prepare(sql).bind(chatId);
    rows = (await stmt.all<MessageRow>()).results.reverse();
  }

  const reactions = await loadReactions(
    env,
    "message",
    rows.map((r) => r.id),
    user.id,
  );
  const pinned = await env.DB.prepare(
    `SELECT m.id, m.body, m.attachment_kind, u.full_name AS author_name FROM chats c
       JOIN messages m ON m.id = c.pinned_message_id AND m.deleted = 0
       JOIN users u ON u.id = m.author_id
      WHERE c.id = ?`,
  )
    .bind(chatId)
    .first<{ id: number; body: string; attachment_kind: string | null; author_name: string }>();
  return json({
    messages: rows.map((r) => ({ ...publicMessage(r), reactions: reactions.get(r.id) ?? [] })),
    pinned: pinned ?? null,
    viewer_id: user.id,
    viewer_committee: isCommittee(user),
  });
}

// Base64 Р±РµР· РїРµСЂРµРїРѕР»РЅРµРЅРёСЏ СЃС‚РµРєР° РЅР° РґР»РёРЅРЅС‹С… С„Р°Р№Р»Р°С…
function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

// Р Р°СЃС€РёС„СЂРѕРІРєР° РіРѕР»РѕСЃРѕРІРѕРіРѕ С‡РµСЂРµР· Whisper. РћС€РёР±РєР° (РЅР°РїСЂРёРјРµСЂ, РёСЃС‡РµСЂРїР°РЅ Р±РµСЃРїР»Р°С‚РЅС‹Р№ Р»РёРјРёС‚) РЅРµ Р»РѕРјР°РµС‚ РѕС‚РїСЂР°РІРєСѓ:
// РІ РїРѕР»Рµ transcript РѕСЃС‚Р°С‘С‚СЃСЏ РїСѓСЃС‚Р°СЏ СЃС‚СЂРѕРєР°, Рё РєР»РёРµРЅС‚ РїРѕРєР°Р¶РµС‚ В«РЅРµ СѓРґР°Р»РѕСЃСЊ СЂР°СЃС€РёС„СЂРѕРІР°С‚СЊВ».
async function transcribeMessage(env: Env, messageId: number, chatId: number, attachmentId: string): Promise<void> {
  let transcript = "";
  try {
    const file = await env.FILES.getWithMetadata(`att:${attachmentId}`, "arrayBuffer");
    if (!file.value) throw new Error("Р¤Р°Р№Р» РЅРµ РЅР°Р№РґРµРЅ");
    const res = (await env.AI.run("@cf/openai/whisper-large-v3-turbo", {
      audio: bytesToBase64(new Uint8Array(file.value)),
    })) as { text?: string };
    transcript = String(res.text ?? "").trim().slice(0, 4000);
  } catch (e) {
    console.error("Transcribe", e);
  }
  await env.DB.prepare("UPDATE messages SET transcript = ? WHERE id = ?").bind(transcript, messageId).run();
  await ablyPublish(env, chatId, "transcript", { id: messageId, chat_id: chatId, transcript });
}

async function sendMessage(request: Request, env: Env, chatId: number, ctx: ExecutionContext): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);

  const body = await readJson(request);
  const text = str(body.body, CHAT_MESSAGE_MAX);
  const attachmentId = str(body.attachment_id, 64);
  const attachmentName = str(body.attachment_name, 200) || null;
  const attachmentKind =
    body.attachment_kind === "image"
      ? "image"
      : body.attachment_kind === "audio" && attachmentId
        ? "audio"
        : body.attachment_kind === "video" && attachmentId
          ? "video"
          : body.attachment_kind === "video_note" && attachmentId
            ? "video_note"
            : attachmentId
            ? "file"
            : null;
  if (attachmentId && !/^[A-Za-z0-9_-]{10,64}$/.test(attachmentId)) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С„Р°Р№Р»" }, 400);
  if (!text && !attachmentId) return json({ error: "РќР°РїРёС€РёС‚Рµ СЃРѕРѕР±С‰РµРЅРёРµ РёР»Рё РїСЂРёРєСЂРµРїРёС‚Рµ С„Р°Р№Р»" }, 400);
  const linkCanvasId = Number(body.canvas_id) || 0;
  if (linkCanvasId > 0) {
    const own = await env.DB.prepare("SELECT id FROM canvases WHERE id = ? AND chat_id = ? AND author_id = ?")
      .bind(linkCanvasId, chatId, user.id)
      .first();
    if (!own) return json({ error: "РҐРѕР»СЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 400);
    // РџРѕРІС‚РѕСЂРЅР°СЏ РѕС‚РїСЂР°РІРєР° С‚РѕРіРѕ Р¶Рµ С…РѕР»СЃС‚Р° Р·Р°РјРµРЅСЏРµС‚ РµРіРѕ РїСЂРѕС€Р»СѓСЋ РєР°СЂС‚РёРЅРєСѓ РІ С‡Р°С‚Рµ
    if (attachmentId && attachmentKind === "image") {
      const prev = await env.DB.prepare(
        "SELECT id FROM messages WHERE chat_id = ? AND canvas_id = ? AND author_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 1",
      )
        .bind(chatId, linkCanvasId, user.id)
        .first<{ id: number }>();
      if (prev) {
        await env.DB.prepare("UPDATE messages SET attachment_id = ?, attachment_name = ?, attachment_kind = 'image' WHERE id = ?")
          .bind(attachmentId, attachmentName, prev.id)
          .run();
        const replaced = await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.id = ?`).bind(prev.id).first<MessageRow>();
        if (!replaced) return json({ error: "РќРµ СѓРґР°Р»РѕСЃСЊ РѕР±РЅРѕРІРёС‚СЊ С…РѕР»СЃС‚" }, 500);
        const updated = { ...publicMessage(replaced), reactions: [] };
        await ablyPublish(env, chatId, "message", updated);
        return json({ message: updated, replaced: true }, 200);
      }
    }
  }
  const replyId = Number(body.reply_to_id) || 0;
  if (replyId > 0) {
    const target = await env.DB.prepare("SELECT id FROM messages WHERE id = ? AND chat_id = ? AND deleted = 0")
      .bind(replyId, chatId)
      .first();
    if (!target) return json({ error: "РЎРѕРѕР±С‰РµРЅРёРµ, РЅР° РєРѕС‚РѕСЂРѕРµ РІС‹ РѕС‚РІРµС‡Р°РµС‚Рµ, РЅРµ РЅР°Р№РґРµРЅРѕ" }, 400);
  }

  const res = await env.DB.prepare(
    `INSERT INTO messages (chat_id, author_id, body, attachment_id, attachment_name, attachment_kind, reply_to_id, canvas_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(chatId, user.id, text, attachmentId || null, attachmentName, attachmentKind, replyId > 0 ? replyId : null, linkCanvasId > 0 ? linkCanvasId : null)
    .run();
  const messageId = Number(res.meta.last_row_id);
  const row = await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.id = ?`).bind(messageId).first<MessageRow>();
  if (!row) return json({ error: "РќРµ СѓРґР°Р»РѕСЃСЊ СЃРѕС…СЂР°РЅРёС‚СЊ" }, 500);
  const message = { ...publicMessage(row), reactions: [] };
  await ablyPublish(env, chatId, "message", message);
  if ((attachmentKind === "audio" || attachmentKind === "video_note") && attachmentId) {
    ctx.waitUntil(transcribeMessage(env, messageId, chatId, attachmentId));
  }
  if (await wantsMentionAll(env, chatId, user, text, chat.kind)) {
    try {
      ctx.waitUntil(notifyUsers(env, await audienceIdsExcept(env, chatId, chat.kind, user.id)));
    } catch (e) {
      console.error("Push all", e);
    }
  } else {
    try {
      await notifyChatMembers(request, env, chat, user.id);
    } catch (e) {
      console.error("Push", e);
    }
  }
  ctx.waitUntil(notifyMentioned(env, chatId, chat.kind, user, text).catch((e) => console.error("Mention", e)));
  return json({ message }, 201);
}

// @all: СѓРїРѕРјРёРЅР°РЅРёРµ РІСЃРµС… СѓС‡Р°СЃС‚РЅРёРєРѕРІ; "creator" РІ mention_mode вЂ” С‚РѕР»СЊРєРѕ СѓРїСЂР°РІР»СЏСЋС‰РёРј
const ALL_MENTION_RE = /(^|[^\p{L}\p{N}_])@all(?![\p{L}\p{N}_])/iu;

async function wantsMentionAll(env: Env, chatId: number, author: UserRow, text: string, kind: string): Promise<boolean> {
  if (!ALL_MENTION_RE.test(text)) return false;
  const row = await env.DB.prepare("SELECT mention_mode FROM chats WHERE id = ?")
    .bind(chatId)
    .first<{ mention_mode: string }>();
  if (!row) return false;
  if (row.mention_mode !== "creator") return true;
  if (kind === "group") return await isGroupAdmin(env, chatId, author.id);
  return isCommittee(author);
}

// РљС‚Рѕ РїРѕР»СѓС‡Р°РµС‚ СѓРІРµРґРѕРјР»РµРЅРёРµ Рѕ @all (Рё Рѕ Р»РёС‡РЅС‹С… СѓРїРѕРјРёРЅР°РЅРёСЏС…): СѓС‡Р°СЃС‚РЅРёРєРё С‡Р°С‚Р° Р±РµР· Р°РІС‚РѕСЂР°
async function audienceIdsExcept(env: Env, chatId: number, kind: string, userId: number): Promise<number[]> {
  let rows;
  if (kind === "general") {
    rows = await env.DB.prepare("SELECT id FROM users WHERE status = 'approved' AND id <> ? LIMIT 500")
      .bind(userId)
      .all<{ id: number }>();
  } else if (kind === "committee") {
    rows = await env.DB.prepare(
      `SELECT id FROM users WHERE status = 'approved' AND role IN (${COMMITTEE.map(() => "?").join(",")}) AND id <> ? LIMIT 500`,
    )
      .bind(...COMMITTEE, userId)
      .all<{ id: number }>();
  } else {
    rows = await env.DB.prepare("SELECT user_id AS id FROM chat_members WHERE chat_id = ? AND user_id <> ? LIMIT 500")
      .bind(chatId, userId)
      .all<{ id: number }>();
  }
  return rows.results.map((r) => r.id);
}

// Р›РёС‡РЅС‹Рµ СѓРїРѕРјРёРЅР°РЅРёСЏ РІРёРґР° @РёРјСЏ: СѓРІРµРґРѕРјР»РµРЅРёРµ С‚РѕР»СЊРєРѕ С‚РµРј, РєС‚Рѕ СЃРѕСЃС‚РѕРёС‚ РІ С‡Р°С‚Рµ
async function notifyMentioned(env: Env, chatId: number, kind: string, author: UserRow, text: string): Promise<void> {
  const names = [...text.matchAll(/(^|[^\p{L}\p{N}_])@([\p{L}\p{N}_]{3,32})/gu)]
    .map((m) => m[2].toLowerCase())
    .filter((n) => n !== "all");
  if (names.length === 0) return;
  const uniq = [...new Set(names)].slice(0, 20);
  const marks = uniq.map(() => "?").join(",");
  const rows = await env.DB.prepare(`SELECT user_id AS id FROM profiles WHERE lower(username) IN (${marks}) AND user_id <> ? LIMIT 50`)
    .bind(...uniq, author.id)
    .all<{ id: number }>();
  const allowed = new Set(await audienceIdsExcept(env, chatId, kind, author.id));
  const ids = rows.results.map((r) => r.id).filter((id) => allowed.has(id));
  if (ids.length > 0) await notifyUsers(env, ids);
}

// РњРµРґРёР° С‡Р°С‚Р°: С„РѕС‚Рѕ, РІРёРґРµРѕ, С„Р°Р№Р»С‹ РёР»Рё СЃСЃС‹Р»РєРё РёР· С‚РµРєСЃС‚Р° СЃРѕРѕР±С‰РµРЅРёР№
async function chatMedia(request: Request, env: Env, chatId: number, url: URL): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const kind = url.searchParams.get("kind") ?? "";
  if (kind === "link") {
    const rows = await env.DB.prepare(
      `SELECT m.id, m.body, m.created_at, u.full_name AS author_name FROM messages m
       JOIN users u ON u.id = m.author_id
       WHERE m.chat_id = ? AND m.deleted = 0 AND m.body LIKE '%http%'
       ORDER BY m.id DESC LIMIT 300`,
    )
      .bind(chatId)
      .all<{ id: number; body: string; created_at: string; author_name: string }>();
    const items: { id: number; url: string; author_name: string; created_at: string }[] = [];
    for (const r of rows.results) {
      for (const m of r.body.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
        items.push({ id: r.id, url: m[0], author_name: r.author_name, created_at: r.created_at });
      }
    }
    return json({ items: items.slice(0, 200) });
  }
  if (kind !== "image" && kind !== "video" && kind !== "file") return json({ error: "РќРµРІРµСЂРЅС‹Р№ СЂР°Р·РґРµР»" }, 400);
  // Р’РёРґРµРѕ РІ СЂР°Р·РґРµР»Рµ В«Р’РёРґРµРѕВ» вЂ” С‚РѕР»СЊРєРѕ РІРёРґРµРѕРєСЂСѓР¶РєРё; РїСЂРёРєСЂРµРїР»С‘РЅРЅС‹Рµ РІРёРґРµРѕС„Р°Р№Р»С‹ вЂ” РІ В«Р¤Р°Р№Р»С‹В»
  const kinds = kind === "video" ? ["video_note"] : kind === "file" ? ["file", "video"] : ["image"];
  const rows = await env.DB.prepare(
    `SELECT m.id, m.attachment_id, m.attachment_name, m.created_at, u.full_name AS author_name FROM messages m
     JOIN users u ON u.id = m.author_id
     WHERE m.chat_id = ? AND m.deleted = 0 AND m.attachment_kind IN (${kinds.map(() => "?").join(",")})
     ORDER BY m.id DESC LIMIT 200`,
  )
    .bind(chatId, ...kinds)
    .all();
  return json({ items: rows.results });
}

// РџРѕРёСЃРє РїРѕ СЃРѕРѕР±С‰РµРЅРёСЏРј С‡Р°С‚Р° (Р±РµР· СѓС‡С‘С‚Р° СЂРµРіРёСЃС‚СЂР° РїРѕ LIKE, СЃРїРµС†СЃРёРјРІРѕР»С‹ СЌРєСЂР°РЅРёСЂСѓСЋС‚СЃСЏ)
async function searchMessages(request: Request, env: Env, chatId: number, url: URL): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (!q) return json({ items: [] });
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const rows = await env.DB.prepare(
    `SELECT m.id, m.body, m.created_at, u.full_name AS author_name FROM messages m
     JOIN users u ON u.id = m.author_id
     WHERE m.chat_id = ? AND m.deleted = 0 AND m.body LIKE ? ESCAPE '\\'
     ORDER BY m.id DESC LIMIT 50`,
  )
    .bind(chatId, like)
    .all();
  return json({ items: rows.results });
}

async function createCanvas(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const mode = body.mode === "personal" ? "personal" : "shared";
  const editors = body.editors === "managers" ? "managers" : body.editors === "author" ? "author" : "all";
  let editUntil: string | null = null;
  if (mode === "shared" && typeof body.edit_until === "string" && body.edit_until) {
    const t = Date.parse(body.edit_until);
    if (!isFinite(t) || t <= Date.now()) return json({ error: "РЈРєР°Р¶РёС‚Рµ СЃСЂРѕРє РІ Р±СѓРґСѓС‰РµРј" }, 400);
    editUntil = new Date(t).toISOString();
  }
  const created = await env.DB.prepare("INSERT INTO canvases (chat_id, author_id, mode, editors, edit_until) VALUES (?, ?, ?, ?, ?)")
    .bind(chatId, user.id, mode, mode === "personal" ? "author" : editors, editUntil)
    .run();
  return json({ canvas: { id: Number(created.meta.last_row_id), mode, editors, edit_until: editUntil } }, 201);
}

// ---------- Р—РІРѕРЅРєРё (1 РЅР° 1 Рё РіСЂСѓРїРїС‹ РґРѕ 10 СѓС‡Р°СЃС‚РЅРёРєРѕРІ). РЎРёРіРЅР°Р»РёР·Р°С†РёСЏ РёРґС‘С‚ С‡РµСЂРµР· Ably, РјРµРґРёР° вЂ” РЅР°РїСЂСЏРјСѓСЋ WebRTC ----------
const CALL_MAX_PARTICIPANTS = 10;

interface CallRow {
  id: number;
  chat_id: number;
  video: number;
  created_by: number;
  ended_at: string | null;
}

async function callRow(env: Env, id: number): Promise<CallRow | null> {
  return await env.DB.prepare("SELECT id, chat_id, video, created_by, ended_at FROM calls WHERE id = ?")
    .bind(id)
    .first<CallRow>();
}

// РЈС‡Р°СЃС‚РЅРёРє СЃС‡РёС‚Р°РµС‚СЃСЏ РІ Р·РІРѕРЅРєРµ, РїРѕРєР° РїСЂРёСЃС‹Р»Р°РµС‚ heartbeat (СЂР°Р· РІ 20 СЃРµРєСѓРЅРґ); РёРЅР°С‡Рµ РѕРЅ В«Р·Р°РІРёСЃВ» РїРѕСЃР»Рµ Р·Р°РєСЂС‹С‚РёСЏ РІРєР»Р°РґРєРё
const CALL_STALE_MS = 60_000;
function callStaleCutoff(): string {
  return new Date(Date.now() - CALL_STALE_MS).toISOString();
}

async function activeParticipants(env: Env, callId: number): Promise<{ user_id: number; full_name: string; photo_id: string | null }[]> {
  const rows = await env.DB.prepare(
    `SELECT p.user_id, u.full_name, (SELECT pr.photo_id FROM profiles pr WHERE pr.user_id = p.user_id) AS photo_id
     FROM call_participants p JOIN users u ON u.id = p.user_id
     WHERE p.call_id = ? AND p.left_at IS NULL AND p.last_seen >= ? ORDER BY p.joined_at`,
  )
    .bind(callId, callStaleCutoff())
    .all<{ user_id: number; full_name: string; photo_id: string | null }>();
  return rows.results;
}

async function ablyPublishCall(env: Env, callId: number, name: string, data: unknown): Promise<void> {
  if (!env.ABLY_API_KEY) return;
  try {
    await fetch(`https://rest.ably.io/channels/${encodeURIComponent(`call:${callId}`)}/messages`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(env.ABLY_API_KEY)}`, "content-type": "application/json" },
      body: JSON.stringify({ name, data: JSON.stringify(data) }),
    });
  } catch {
    // РЈС‡Р°СЃС‚РЅРёРєРё РїРµСЂРµРїРѕРґРєР»СЋС‡Р°С‚СЃСЏ СЃР°РјРё
  }
}

async function startCall(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const video = body.video === true ? 1 : 0;
  let call = await env.DB.prepare("SELECT id, chat_id, video, created_by, ended_at FROM calls WHERE chat_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1")
    .bind(chatId)
    .first<CallRow>();
  if (call && (await activeParticipants(env, call.id)).length === 0) {
    await env.DB.prepare("UPDATE calls SET ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(call.id).run();
    await ablyPublish(env, chatId, "call", { kind: "end", call_id: call.id });
    call = null;
  }
  if (!call) {
    const res = await env.DB.prepare("INSERT INTO calls (chat_id, created_by, video) VALUES (?, ?, ?)").bind(chatId, user.id, video).run();
    call = { id: Number(res.meta.last_row_id), chat_id: chatId, video, created_by: user.id, ended_at: null };
    await ablyPublish(env, chatId, "call", {
      kind: "start",
      call_id: call.id,
      chat_id: chatId,
      video: !!video,
      from_id: user.id,
      from_name: user.full_name,
    });
    try {
      await notifyChatMembers(request, env, chat, user.id);
    } catch (e) {
      console.error("Push call", e);
    }
  }
  return json({ call_id: call.id, video: !!call.video }, 201);
}

async function joinCall(request: Request, env: Env, callId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await callRow(env, callId);
  if (!c || c.ended_at) return json({ error: "Р—РІРѕРЅРѕРє СѓР¶Рµ Р·Р°РІРµСЂС€С‘РЅ" }, 410);
  const chat = await chatById(env, c.chat_id);
  if (!chat || !(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const current = await activeParticipants(env, callId);
  const already = current.some((p) => p.user_id === user.id);
  if (!already && current.length >= CALL_MAX_PARTICIPANTS) {
    return json({ error: `Р’ Р·РІРѕРЅРєРµ СѓР¶Рµ ${CALL_MAX_PARTICIPANTS} СѓС‡Р°СЃС‚РЅРёРєРѕРІ` }, 400);
  }
  await env.DB.prepare(
    `INSERT INTO call_participants (call_id, user_id, left_at, last_seen) VALUES (?, ?, NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     ON CONFLICT(call_id, user_id) DO UPDATE SET left_at = NULL, joined_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), last_seen = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  )
    .bind(callId, user.id)
    .run();
  const participants = await activeParticipants(env, callId);
  const me = participants.find((p) => p.user_id === user.id);
  if (!already) {
    await ablyPublishCall(env, callId, "member", { kind: "join", user_id: user.id, full_name: user.full_name, photo_id: me?.photo_id ?? null });
  }
  return json({ call: { id: c.id, chat_id: c.chat_id, video: !!c.video }, participants, me: user.id });
}

async function pingCall(request: Request, env: Env, callId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await callRow(env, callId);
  if (!c || c.ended_at) return json({ error: "Р—РІРѕРЅРѕРє СѓР¶Рµ Р·Р°РІРµСЂС€С‘РЅ" }, 410);
  const res = await env.DB.prepare(
    "UPDATE call_participants SET last_seen = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE call_id = ? AND user_id = ? AND left_at IS NULL",
  )
    .bind(callId, user.id)
    .run();
  if (!res.meta.changes) return json({ error: "Р’С‹ РЅРµ РІ Р·РІРѕРЅРєРµ" }, 403);
  return json({ ok: true });
}

async function leaveCall(request: Request, env: Env, callId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await callRow(env, callId);
  if (!c) return json({ error: "Р—РІРѕРЅРѕРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await env.DB.prepare(
    "UPDATE call_participants SET left_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE call_id = ? AND user_id = ? AND left_at IS NULL",
  )
    .bind(callId, user.id)
    .run();
  await ablyPublishCall(env, callId, "member", { kind: "leave", user_id: user.id });
  const left = await activeParticipants(env, callId);
  if (left.length === 0 && !c.ended_at) {
    await env.DB.prepare("UPDATE calls SET ended_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(callId).run();
    await ablyPublish(env, c.chat_id, "call", { kind: "end", call_id: callId });
  }
  return json({ ok: true });
}

async function signalCall(request: Request, env: Env, callId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const to = Number(body.to) || 0;
  const data = body.data;
  if (!to || !data || typeof data !== "object") return json({ error: "РќРµРІРµСЂРЅС‹Р№ СЃРёРіРЅР°Р»" }, 400);
  if (JSON.stringify(data).length > 20000) return json({ error: "РЎР»РёС€РєРѕРј Р±РѕР»СЊС€РѕР№ СЃРёРіРЅР°Р»" }, 400);
  const participants = await activeParticipants(env, callId);
  if (!participants.some((p) => p.user_id === user.id) || !participants.some((p) => p.user_id === to)) {
    return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РІ Р·РІРѕРЅРєРµ" }, 403);
  }
  await ablyPublishCall(env, callId, "signal", { from: user.id, to, data });
  return json({ ok: true });
}

async function callIce(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const fallback = [{ urls: ["stun:stun.l.google.com:19302"] }];
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ iceServers: fallback, turn: false });
  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
      },
    );
    if (!res.ok) return json({ iceServers: fallback, turn: false });
    const data = (await res.json()) as { iceServers?: unknown };
    const list = Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : fallback;
    return json({ iceServers: list, turn: true });
  } catch {
    return json({ iceServers: fallback, turn: false });
  }
}

const CANVAS_MAX_STROKES = 3000;
const CANVAS_MAX_POINTS = 1000;

interface CanvasRow {
  id: number;
  chat_id: number;
  author_id: number;
  mode: string;
  editors: string;
  edit_until: string | null;
}

async function canvasRow(env: Env, id: number): Promise<CanvasRow | null> {
  return await env.DB.prepare("SELECT id, chat_id, author_id, mode, editors, edit_until FROM canvases WHERE id = ?")
    .bind(id)
    .first<CanvasRow>();
}

// РљС‚Рѕ РјРѕР¶РµС‚ СЂРёСЃРѕРІР°С‚СЊ: Р»РёС‡РЅС‹Р№ С…РѕР»СЃС‚ вЂ” С‚РѕР»СЊРєРѕ Р°РІС‚РѕСЂ; РѕР±С‰РёР№ вЂ” РїРѕ РЅР°СЃС‚СЂРѕР№РєРµ editors Рё РґРѕ СЃСЂРѕРєР° edit_until
async function canEditCanvas(env: Env, user: UserRow, c: CanvasRow, chat: ChatRow): Promise<boolean> {
  if (c.mode === "personal") return c.author_id === user.id;
  if (c.edit_until && Date.now() > Date.parse(c.edit_until)) return false;
  if (c.author_id === user.id) return true;
  if (c.editors === "author") return false;
  if (c.editors === "managers") {
    return chat.kind === "group" ? await isGroupAdmin(env, chat.id, user.id) : isCommittee(user);
  }
  return true;
}

// История холста: штрихи по порядку, подряд идущие штрихи одного автора (с перерывом до 10 минут) — одна запись
async function canvasHistory(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await canvasRow(env, id);
  if (!c) return json({ error: "РҐРѕР»СЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const chat = await chatById(env, c.chat_id);
  if (!chat || !(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare(
    `SELECT s.id, s.author_id, s.data, s.created_at, u.full_name AS author_name,
            (SELECT p.photo_id FROM profiles p WHERE p.user_id = s.author_id) AS author_photo_id
     FROM canvas_strokes s JOIN users u ON u.id = s.author_id
     WHERE s.canvas_id = ? ORDER BY s.id LIMIT ?`,
  )
    .bind(id, CANVAS_MAX_STROKES)
    .all<{ id: number; author_id: number; data: string; created_at: string; author_name: string; author_photo_id: string | null }>();
  const groups: {
    author_id: number;
    author_name: string;
    author_photo_id: string | null;
    started_at: string;
    ended_at: string;
    strokes: { color: string; width: number; points: [number, number][] }[];
  }[] = [];
  let last: (typeof groups)[number] | null = null;
  for (const r of rows.results) {
    const stroke = JSON.parse(r.data) as { color: string; width: number; points: [number, number][] };
    const gap = last ? Date.parse(r.created_at) - Date.parse(last.ended_at) : 0;
    if (!last || last.author_id !== r.author_id || gap > 10 * 60 * 1000) {
      last = {
        author_id: r.author_id,
        author_name: r.author_name,
        author_photo_id: r.author_photo_id ?? null,
        started_at: r.created_at,
        ended_at: r.created_at,
        strokes: [],
      };
      groups.push(last);
    }
    last.ended_at = r.created_at;
    last.strokes.push({ color: stroke.color, width: stroke.width, points: stroke.points });
  }
  return json({ items: groups });
}

async function getCanvas(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await canvasRow(env, id);
  if (!c) return json({ error: "РҐРѕР»СЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const chat = await chatById(env, c.chat_id);
  if (!chat || !(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare("SELECT id, author_id, data FROM canvas_strokes WHERE canvas_id = ? ORDER BY id LIMIT ?")
    .bind(id, CANVAS_MAX_STROKES)
    .all<{ id: number; author_id: number; data: string }>();
  const strokes = rows.results.map((r) => ({ id: r.id, author_id: r.author_id, ...JSON.parse(r.data) }));
  return json({
    canvas: {
      id: c.id,
      mode: c.mode,
      author_id: c.author_id,
      can_draw: await canEditCanvas(env, user, c, chat),
      editors: c.editors,
      edit_until: c.edit_until,
      can_clear: c.author_id === user.id,
      strokes,
    },
  });
}

async function addStroke(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await canvasRow(env, id);
  if (!c) return json({ error: "РҐРѕР»СЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const chat = await chatById(env, c.chat_id);
  if (!chat || !(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (!(await canEditCanvas(env, user, c, chat))) return json({ error: "Р РµРґР°РєС‚РёСЂРѕРІР°С‚СЊ С…РѕР»СЃС‚ СЃРµР№С‡Р°СЃ РЅРµР»СЊР·СЏ" }, 403);

  const body = await readJson(request);
  const color = typeof body.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : null;
  if (!color) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С†РІРµС‚" }, 400);
  const width = Number(body.width);
  if (!(width >= 1 && width <= 40)) return json({ error: "РќРµРІРµСЂРЅР°СЏ С‚РѕР»С‰РёРЅР°" }, 400);
  if (!Array.isArray(body.points) || body.points.length < 1 || body.points.length > CANVAS_MAX_POINTS) {
    return json({ error: "РќРµРІРµСЂРЅС‹Р№ С€С‚СЂРёС…" }, 400);
  }
  const clamp = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
  const points: [number, number][] = [];
  for (const p of body.points as unknown[]) {
    if (!Array.isArray(p) || typeof p[0] !== "number" || typeof p[1] !== "number" || !isFinite(p[0]) || !isFinite(p[1])) {
      return json({ error: "РќРµРІРµСЂРЅР°СЏ С‚РѕС‡РєР°" }, 400);
    }
    points.push([clamp(p[0]), clamp(p[1])]);
  }
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM canvas_strokes WHERE canvas_id = ?")
    .bind(id)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= CANVAS_MAX_STROKES) return json({ error: "РҐРѕР»СЃС‚ Р·Р°РїРѕР»РЅРµРЅ" }, 400);

  const data = JSON.stringify({ color, width, points });
  const res = await env.DB.prepare("INSERT INTO canvas_strokes (canvas_id, author_id, data) VALUES (?, ?, ?)")
    .bind(id, user.id, data)
    .run();
  const stroke = { id: Number(res.meta.last_row_id), author_id: user.id, color, width, points };
  await ablyPublish(env, c.chat_id, "canvas", { id, stroke });
  return json({ stroke }, 201);
}

async function clearCanvas(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const c = await canvasRow(env, id);
  if (!c) return json({ error: "РҐРѕР»СЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (c.author_id !== user.id) return json({ error: "РћС‡РёСЃС‚РёС‚СЊ С…РѕР»СЃС‚ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ Р°РІС‚РѕСЂ" }, 403);
  await env.DB.prepare("DELETE FROM canvas_strokes WHERE canvas_id = ?").bind(id).run();
  await ablyPublish(env, c.chat_id, "canvas", { id, cleared: true });
  return json({ ok: true });
}

async function editMessage(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT author_id, chat_id, deleted FROM messages WHERE id = ?")
    .bind(id)
    .first<{ author_id: number; chat_id: number; deleted: number }>();
  if (!row) return json({ error: "РЎРѕРѕР±С‰РµРЅРёРµ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (row.author_id !== user.id) return json({ error: "Р РµРґР°РєС‚РёСЂРѕРІР°С‚СЊ РјРѕР¶РЅРѕ С‚РѕР»СЊРєРѕ СЃРІРѕРё СЃРѕРѕР±С‰РµРЅРёСЏ" }, 403);
  if (row.deleted) return json({ error: "РЎРѕРѕР±С‰РµРЅРёРµ СѓРґР°Р»РµРЅРѕ" }, 400);
  const text = str((await readJson(request)).body, CHAT_MESSAGE_MAX);
  if (!text) return json({ error: "РўРµРєСЃС‚ РЅРµ РјРѕР¶РµС‚ Р±С‹С‚СЊ РїСѓСЃС‚С‹Рј" }, 400);
  const editedAt = new Date().toISOString();
  await env.DB.prepare("UPDATE messages SET body = ?, edited_at = ? WHERE id = ?").bind(text, editedAt, id).run();
  await ablyPublish(env, row.chat_id, "edit", { id, chat_id: row.chat_id, body: text, edited_at: editedAt });
  return json({ ok: true });
}

async function deleteMessage(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT author_id, chat_id FROM messages WHERE id = ?")
    .bind(id)
    .first<{ author_id: number; chat_id: number }>();
  if (!row) return json({ error: "РЎРѕРѕР±С‰РµРЅРёРµ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (row.author_id !== user.id) {
    // РљРѕРјСЃРѕСЃС‚Р°РІ РјРѕР¶РµС‚ СѓРґР°Р»СЏС‚СЊ С‡СѓР¶РёРµ СЃРѕРѕР±С‰РµРЅРёСЏ С‚РѕР»СЊРєРѕ РІ РѕР±С‰РµРј С‡Р°С‚Рµ Рё РІ С‡Р°С‚Рµ РєРѕРјСЃРѕСЃС‚Р°РІР°
    const chat = await chatById(env, row.chat_id);
    const moderated = chat?.kind === "general" || chat?.kind === "committee";
    if (!((await allowed(env, user, "chats_delete_others")) && moderated)) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  }
  const attachment = await env.DB.prepare("SELECT attachment_id FROM messages WHERE id = ?")
    .bind(id)
    .first<{ attachment_id: string | null }>();
  await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'message' AND target_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
  await env.DB.prepare("UPDATE chats SET pinned_message_id = NULL WHERE pinned_message_id = ?").bind(id).run();
  // Р¤Р°Р№Р» СѓРґР°Р»СЏРµРј, С‚РѕР»СЊРєРѕ РµСЃР»Рё РµРіРѕ РЅРµ РѕСЃС‚Р°Р»РѕСЃСЊ РІ РїРµСЂРµСЃР»Р°РЅРЅС‹С… РєРѕРїРёСЏС…
  if (attachment?.attachment_id) {
    const left = await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE attachment_id = ?")
      .bind(attachment.attachment_id)
      .first<{ n: number }>();
    if (!left || left.n === 0) {
    await env.FILES.delete(`att:${attachment.attachment_id}`);
    await untrackFile(env, `att:${attachment.attachment_id}`);
  }
  }
  await ablyPublish(env, row.chat_id, "delete", { id, chat_id: row.chat_id });
  return json({ ok: true });
}

// Р—Р°РєСЂРµРїРёС‚СЊ РёР»Рё РѕС‚РєСЂРµРїРёС‚СЊ СЃРѕРѕР±С‰РµРЅРёРµ. Р’ РіСЂСѓРїРїРµ вЂ” РєРѕРјСѓ СЂР°Р·СЂРµС€РµРЅРѕ РјРµРЅСЏС‚СЊ РёРЅС„РѕСЂРјР°С†РёСЋ, РІ РѕР±С‰РёС… С‡Р°С‚Р°С… вЂ” РєРѕРјСЃРѕСЃС‚Р°РІСѓ
async function pinMessage(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const msg = await env.DB.prepare("SELECT chat_id, deleted FROM messages WHERE id = ?")
    .bind(id)
    .first<{ chat_id: number; deleted: number }>();
  if (!msg || msg.deleted) return json({ error: "РЎРѕРѕР±С‰РµРЅРёРµ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const chat = await env.DB.prepare("SELECT id, kind, created_by, edit_mode FROM chats WHERE id = ?")
    .bind(msg.chat_id)
    .first<{ id: number; kind: string; created_by: number | null; edit_mode: string }>();
  if (!chat || !(await canAccessChat(env, user, { id: chat.id, kind: chat.kind }))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (chat.kind === "group" && !(chat.created_by === user.id || chat.edit_mode === "all")) {
    return json({ error: "Р—Р°РєСЂРµРїР»СЏС‚СЊ СЃРѕРѕР±С‰РµРЅРёСЏ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ РіСЂСѓРїРїС‹" }, 403);
  }
  if ((chat.kind === "general" || chat.kind === "committee") && !(await allowed(env, user, "chats_manage_general"))) {
    return json({ error: "Р—Р°РєСЂРµРїР»СЏС‚СЊ СЃРѕРѕР±С‰РµРЅРёСЏ РІ СЌС‚РѕРј С‡Р°С‚Рµ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
  }
  const body = await readJson(request);
  const pin = body.pinned !== false;
  await env.DB.prepare("UPDATE chats SET pinned_message_id = ? WHERE id = ?").bind(pin ? id : null, chat.id).run();
  await ablyPublish(env, chat.id, "pin", { chat_id: chat.id });
  return json({ ok: true });
}

// РџРµСЂРµСЃР»Р°С‚СЊ СЃРѕРѕР±С‰РµРЅРёРµ РІ РґСЂСѓРіРѕР№ С‡Р°С‚. Р’Р»РѕР¶РµРЅРёРµ РЅРµ РєРѕРїРёСЂСѓРµС‚СЃСЏ, Р° СЃСЃС‹Р»Р°РµС‚СЃСЏ РЅР° С‚РѕС‚ Р¶Рµ С„Р°Р№Р».
async function forwardMessage(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const src = await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.id = ? AND m.deleted = 0`).bind(id).first<MessageRow>();
  if (!src) return json({ error: "РЎРѕРѕР±С‰РµРЅРёРµ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const srcChat = await chatById(env, src.chat_id);
  if (!srcChat || !(await canAccessChat(env, user, srcChat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const targetId = Number(body.chat_id);
  const target = Number.isInteger(targetId) && targetId > 0 ? await chatById(env, targetId) : null;
  if (!target) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, target))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const res = await env.DB.prepare(
    `INSERT INTO messages (chat_id, author_id, body, attachment_id, attachment_name, attachment_kind, forwarded_from)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      target.id,
      user.id,
      src.body,
      src.attachment_id,
      src.attachment_name,
      src.attachment_kind,
      src.forwarded_from ?? src.author_name,
    )
    .run();
  const row = await env.DB.prepare(`${MESSAGE_SELECT} WHERE m.id = ?`)
    .bind(Number(res.meta.last_row_id))
    .first<MessageRow>();
  if (row) await ablyPublish(env, target.id, "message", { ...publicMessage(row), reactions: [] });
  return json({ ok: true, chat_id: target.id }, 201);
}

async function markRead(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const lastId = Number((await readJson(request)).last_id);
  if (!Number.isInteger(lastId) || lastId < 0) return json({ error: "РќРµРІРµСЂРЅС‹Р№ РЅРѕРјРµСЂ СЃРѕРѕР±С‰РµРЅРёСЏ" }, 400);
  await env.DB.prepare(
    `INSERT INTO chat_members (chat_id, user_id, last_read_id) VALUES (?, ?, ?)
     ON CONFLICT (chat_id, user_id) DO UPDATE SET last_read_id = MAX(last_read_id, excluded.last_read_id)`,
  )
    .bind(chatId, user.id, lastId)
    .run();
  return json({ ok: true });
}

// Р¤РѕС‚Рѕ С‡Р°С‚Р°: РІ РіСЂСѓРїРїРѕРІРѕРј С‡Р°С‚Рµ РјРѕР¶РµС‚ РјРµРЅСЏС‚СЊ Р»СЋР±РѕР№ СѓС‡Р°СЃС‚РЅРёРє, РІ РѕР±С‰РёС… С‡Р°С‚Р°С… вЂ” С‚РѕР»СЊРєРѕ РєРѕРјСЃРѕСЃС‚Р°РІ
async function setChatPhoto(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (chat.kind === "personal" || chat.kind === "favorites") return json({ error: "РЈ СЌС‚РѕРіРѕ С‡Р°С‚Р° РЅРµС‚ СЃРІРѕРµРіРѕ С„РѕС‚Рѕ" }, 400);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if ((chat.kind === "general" || chat.kind === "committee") && !(await allowed(env, user, "chats_manage_general"))) {
    return json({ error: "Р¤РѕС‚Рѕ СЌС‚РѕРіРѕ С‡Р°С‚Р° РјРµРЅСЏРµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
  }
  const photoId = str((await readJson(request)).photo_id, 64);
  if (photoId && !/^[A-Za-z0-9_-]{10,64}$/.test(photoId)) return json({ error: "РќРµРІРµСЂРЅРѕРµ С„РѕС‚Рѕ" }, 400);
  await env.DB.prepare("UPDATE chats SET photo_id = ? WHERE id = ?").bind(photoId || null, chatId).run();
  return json({ ok: true });
}

// РЈС‡Р°СЃС‚РЅРёРєРё С‡Р°С‚Р°: РІ РіСЂСѓРїРїР°С… Рё Р»РёС‡РЅС‹С… вЂ” РєС‚Рѕ РІ С‡Р°С‚Рµ, РІ РѕР±С‰РёС… С‡Р°С‚Р°С… вЂ” РІСЃРµ СѓС‡Р°СЃС‚РЅРёРєРё РѕС‚СЂСЏРґР° (РёР»Рё РєРѕРјСЃРѕСЃС‚Р°РІ)
// РђРґРјРёРЅ РіСЂСѓРїРїС‹: РµС‘ СЃРѕР·РґР°С‚РµР»СЊ РёР»Рё СѓС‡Р°СЃС‚РЅРёРє, РєРѕС‚РѕСЂРѕРіРѕ РѕРЅ РЅР°Р·РЅР°С‡РёР» Р°РґРјРёРЅРѕРј
async function isGroupAdmin(env: Env, chatId: number, userId: number): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT 1 AS ok FROM chats c
      WHERE c.id = ? AND c.kind = 'group'
        AND (c.created_by = ? OR EXISTS (SELECT 1 FROM chat_members m WHERE m.chat_id = c.id AND m.user_id = ? AND m.is_admin = 1))`,
  )
    .bind(chatId, userId, userId)
    .first();
  return !!row;
}

async function isGroupMember(env: Env, chatId: number, userId: number): Promise<boolean> {
  const row = await env.DB.prepare("SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ?").bind(chatId, userId).first();
  return !!row;
}

// РЈС‡Р°СЃС‚РЅРёРєРё РіСЂСѓРїРїС‹, РіРґРµ РїРѕР»СЊР·РѕРІР°С‚РµР»СЊ Р°РґРјРёРЅ: РґР»СЏ РїРѕСЃС‚Р°РЅРѕРІРєРё Р·Р°РґР°С‡ СѓС‡Р°СЃС‚РЅРёРєР°Рј С‡Р°С‚Р°
async function listAdminChats(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chats = (
    await env.DB.prepare(
      `SELECT c.id, c.title FROM chats c
        WHERE c.kind = 'group' AND (c.created_by = ? OR EXISTS (SELECT 1 FROM chat_members m WHERE m.chat_id = c.id AND m.user_id = ? AND m.is_admin = 1))
        ORDER BY c.title`,
    )
      .bind(user.id, user.id)
      .all<{ id: number; title: string }>()
  ).results;
  const out = [];
  for (const c of chats) {
    const members = (
      await env.DB.prepare(
        `SELECT u.id, u.full_name FROM chat_members m JOIN users u ON u.id = m.user_id
          WHERE m.chat_id = ? AND u.status = 'approved' AND u.id != ? ORDER BY u.full_name`,
      )
        .bind(c.id, user.id)
        .all()
    ).results;
    out.push({ id: c.id, title: c.title, members });
  }
  return json({ chats: out });
}

// РќР°Р·РЅР°С‡РёС‚СЊ РёР»Рё СЃРЅСЏС‚СЊ Р°РґРјРёРЅР° РіСЂСѓРїРїС‹: С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ РіСЂСѓРїРїС‹
async function setChatAdmin(request: Request, env: Env, chatId: number, targetId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await env.DB.prepare("SELECT id, kind, created_by FROM chats WHERE id = ?")
    .bind(chatId)
    .first<{ id: number; kind: string; created_by: number | null }>();
  if (!chat || chat.kind !== "group") return json({ error: "РђРґРјРёРЅРѕРІ РЅР°Р·РЅР°С‡Р°СЋС‚ С‚РѕР»СЊРєРѕ РІ РіСЂСѓРїРїРµ" }, 400);
  if (chat.created_by !== user.id) return json({ error: "РђРґРјРёРЅРѕРІ РЅР°Р·РЅР°С‡Р°РµС‚ СЃРѕР·РґР°С‚РµР»СЊ РіСЂСѓРїРїС‹" }, 403);
  if (targetId === user.id) return json({ error: "РЎРѕР·РґР°С‚РµР»СЊ Рё С‚Р°Рє Р°РґРјРёРЅ" }, 400);
  if (!(await isGroupMember(env, chatId, targetId))) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РІ РіСЂСѓРїРїРµ" }, 400);
  const body = await readJson(request);
  await env.DB.prepare("UPDATE chat_members SET is_admin = ? WHERE chat_id = ? AND user_id = ?")
    .bind(body.admin === true ? 1 : 0, chatId, targetId)
    .run();
  return json({ ok: true });
}

async function listChatMembers(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!(await canAccessChat(env, user, chat))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const base = `SELECT u.id, u.full_name, u.role, p.photo_id FROM users u LEFT JOIN profiles p ON p.user_id = u.id`;
  let rows;
  if (chat.kind === "general") {
    rows = await env.DB.prepare(`${base} WHERE u.status = 'approved' ORDER BY u.full_name`).all();
  } else if (chat.kind === "committee") {
    rows = await env.DB.prepare(
      `${base} WHERE u.status = 'approved' AND u.role IN ('master', 'commissar', 'commander') ORDER BY u.full_name`,
    ).all();
  } else {
    rows = await env.DB.prepare(
      `${base} JOIN chat_members m ON m.user_id = u.id WHERE m.chat_id = ? AND u.status = 'approved' ORDER BY u.full_name`,
    )
      .bind(chatId)
      .all();
  }
  const adminIds = new Set<number>();
  const creatorRow = await env.DB.prepare("SELECT created_by FROM chats WHERE id = ?").bind(chatId).first<{ created_by: number | null }>();
  const creatorId = creatorRow?.created_by ?? null;
  if (chat.kind === "group") {
    const flags = (await env.DB.prepare("SELECT user_id FROM chat_members WHERE chat_id = ? AND is_admin = 1").bind(chatId).all<{ user_id: number }>()).results;
    for (const f of flags) adminIds.add(f.user_id);
    if (creatorId !== null) adminIds.add(creatorId);
  }
  const members = rows.results.map((m: Record<string, unknown>) => ({
    ...m,
    is_admin: adminIds.has(Number(m.id)) ? 1 : 0,
    is_creator: creatorId === Number(m.id) ? 1 : 0,
  }));
  return json({ members, viewer_id: user.id });
}

// Р”РѕР±Р°РІРёС‚СЊ Р»СЋРґРµР№ РІ РіСЂСѓРїРїРѕРІРѕР№ С‡Р°С‚: РґРѕР±Р°РІР»СЏС‚СЊ РјРѕР¶РµС‚ Р»СЋР±РѕР№ СѓС‡Р°СЃС‚РЅРёРє РіСЂСѓРїРїС‹
async function addChatMembers(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await env.DB.prepare("SELECT id, kind, created_by, invite_mode FROM chats WHERE id = ?")
    .bind(chatId)
    .first<{ id: number; kind: string; created_by: number | null; invite_mode: string }>();
  if (!chat || chat.kind !== "group") return json({ error: "Р”РѕР±Р°РІР»СЏС‚СЊ РјРѕР¶РЅРѕ С‚РѕР»СЊРєРѕ РІ РіСЂСѓРїРїСѓ" }, 400);
  if (!(await canAccessChat(env, user, { id: chat.id, kind: chat.kind }))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (chat.invite_mode === "creator" && chat.created_by !== user.id) {
    return json({ error: "РџСЂРёРіР»Р°С€Р°С‚СЊ СѓС‡Р°СЃС‚РЅРёРєРѕРІ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ РіСЂСѓРїРїС‹" }, 403);
  }
  const body = await readJson(request);
  const ids = Array.isArray(body.user_ids) ? body.user_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  for (const id of new Set(ids)) {
    const ok = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'approved'").bind(id).first();
    if (ok) {
      await env.DB.prepare("INSERT OR IGNORE INTO chat_members (chat_id, user_id) VALUES (?, ?)").bind(chatId, id).run();
    }
  }
  return json({ ok: true });
}

// Р’С‹Р№С‚Рё РёР· РіСЂСѓРїРїС‹ (Р»РёС‡РЅС‹Рµ Рё РѕР±С‰РёРµ С‡Р°С‚С‹ РїРѕРєРёРЅСѓС‚СЊ РЅРµР»СЊР·СЏ)
async function leaveChat(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await chatById(env, chatId);
  if (!chat || chat.kind !== "group") return json({ error: "Из этого чата нельзя выйти" }, 400);
  await env.DB.prepare("DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?").bind(chatId, user.id).run();
  return json({ ok: true });
}


// ---------- Р·Р°РґР°С‡Рё ----------

const TASK_TITLE_MAX = 200;
const TASK_DESC_MAX = 4000;
const TASK_COMMENT_MAX = 1000;
const TASK_SUBTASK_MAX = 200;
const TASK_REMINDERS_MAX = 10;
const TASK_LIMIT = 500;
const REMIND_BATCH = 20; // РЅР°РїРѕРјРёРЅР°РЅРёР№ Р·Р° РѕРґРЅСѓ РјРёРЅСѓС‚Сѓ (Р±РµСЂРµР¶С‘Рј Р»РёРјРёС‚ РїРѕРґР·Р°РїСЂРѕСЃРѕРІ Workers)
const API_ORIGIN = "https://white-nights-api.white-nights.workers.dev";

interface TaskRow {
  id: number;
  title: string;
  color: string | null;
  description: string;
  due_date: string | null;
  importance: number;
  creator_id: number;
  creator_name: string;
  assignee_id: number;
  assignee_name: string;
  assigned_by_committee: number;
  assigned_by_admin: number;
  attachment_id: string | null;
  attachment_name: string | null;
  status: string;
  done_at: string | null;
  created_at: string;
  edited_at: string | null;
  comments_count: number;
  reminders_raw: string | null;
  for_all: number;
  done_count: number;
  members_total: number;
  viewers_json: string | null;
  needs_confirm: number;
  confirm_condition: string | null;
}

interface SubtaskRow {
  id: number;
  task_id?: number;
  title: string;
  done: number;
  importance: number;
  assignee_id: number | null;
  assignee_name: string | null;
}

// РџРѕРґРїСѓРЅРєС‚ РјРѕР¶РµС‚ РїРѕР»СѓС‡РёС‚СЊ РёСЃРїРѕР»РЅРёС‚РµР»СЏ С‚РѕР»СЊРєРѕ РёР· С‚РµС…, РєС‚Рѕ РІРёРґРёС‚ Р·Р°РґР°С‡Сѓ
function cleanAssignee(task: TaskRow, raw: unknown): number | null | "bad" {
  if (raw === undefined || raw === null || raw === "") return null;
  const uid = Number(raw);
  if (!Number.isInteger(uid) || uid <= 0) return "bad";
  const allowed = uid === task.creator_id || uid === task.assignee_id || parseViewers(task.viewers_json).some((v) => v.user_id === uid);
  return allowed ? uid : "bad";
}

const TASK_SELECT = `SELECT t.id, t.title, t.description, t.due_date, t.importance, t.creator_id, cu.full_name AS creator_name,
  t.assignee_id, au.full_name AS assignee_name, t.assigned_by_committee, t.assigned_by_admin, t.attachment_id, t.attachment_name,
  t.for_all, t.needs_confirm, t.confirm_condition, t.color,
  CASE WHEN t.for_all = 1 THEN (CASE WHEN EXISTS (SELECT 1 FROM task_done d WHERE d.task_id = t.id AND d.user_id = ?) THEN 'done' ELSE 'open' END) ELSE t.status END AS status,
  CASE WHEN t.for_all = 1 THEN (SELECT d.done_at FROM task_done d WHERE d.task_id = t.id AND d.user_id = ?) ELSE t.done_at END AS done_at,
  t.created_at, t.edited_at,
  (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comments_count,
  (SELECT COUNT(*) FROM task_done d WHERE d.task_id = t.id) AS done_count,
  (SELECT COUNT(*) FROM users WHERE status = 'approved') AS members_total,
  (SELECT group_concat(r.remind_at, '|') FROM task_reminders r WHERE r.task_id = t.id) AS reminders_raw,
  (SELECT json_group_array(json_object('user_id', a.user_id, 'can_edit', a.can_edit, 'is_executor', a.is_executor, 'name', vu.full_name))
     FROM task_access a JOIN users vu ON vu.id = a.user_id WHERE a.task_id = t.id) AS viewers_json
  FROM tasks t JOIN users cu ON cu.id = t.creator_id JOIN users au ON au.id = t.assignee_id`;

// Р—Р°РґР°С‡Сѓ РІРёРґСЏС‚: РµС‘ СЃРѕР·РґР°С‚РµР»СЊ Рё РёСЃРїРѕР»РЅРёС‚РµР»СЊ, Р° С‚Р°РєР¶Рµ РІРµСЃСЊ РєРѕРјСЃРѕСЃС‚Р°РІ вЂ” РµСЃР»Рё Р·Р°РґР°С‡Сѓ РЅР°Р·РЅР°С‡РёР» РєРѕРјСЃРѕСЃС‚Р°РІ
function canSeeTask(user: UserRow, t: TaskAccessFields): boolean {
  if (t.for_all === 1) return true;
  return (
    t.creator_id === user.id ||
    t.assignee_id === user.id ||
    (isCommittee(user) && t.assigned_by_committee === 1) ||
    viewerAccess(user, t) !== null
  );
}

interface TaskAccessFields {
  creator_id: number;
  assignee_id: number;
  assigned_by_committee: number;
  assigned_by_admin?: number;
  for_all?: number;
  viewers_json?: string | null;
  needs_confirm?: number;
}

// Исполнители — видящие, отмеченные как исполнитель (если никого нет — исполнитель создатель/назначенный)
function executorCount(t: { viewers_json?: string | null }): number {
  return parseViewers(t.viewers_json).filter((v) => v.is_executor === 1).length;
}

function isExecutorOf(user: UserRow, t: TaskAccessFields): boolean {
  return t.assignee_id === user.id || parseViewers(t.viewers_json).some((v) => v.user_id === user.id && v.is_executor === 1);
}

// Р’С‹РїРѕР»РЅРµРЅРёРµ РЅСѓР¶РЅРѕ РїРѕРґС‚РІРµСЂРґРёС‚СЊ: РєРѕРјСЃРѕСЃС‚Р°РІ РїРѕСЃС‚Р°РІРёР» Р·Р°РґР°С‡Сѓ, СЃС‚РѕРёС‚ РіР°Р»РѕС‡РєР° РёР»Рё РёСЃРїРѕР»РЅРёС‚РµР»РµР№ РЅРµСЃРєРѕР»СЊРєРѕ
function requiresConfirm(t: TaskAccessFields): boolean {
  return t.needs_confirm === 1 || t.assigned_by_committee === 1 || t.assigned_by_admin === 1 || executorCount(t) > 1;
}

// РџРѕРґС‚РІРµСЂР¶РґР°РµС‚ РІС‹РїРѕР»РЅРµРЅРёРµ: РїСЂРё РЅРµСЃРєРѕР»СЊРєРёС… РёСЃРїРѕР»РЅРёС‚РµР»СЏС… вЂ” С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ, РёРЅР°С‡Рµ вЂ” РєРѕРјСЃРѕСЃС‚Р°РІ
async function canConfirm(env: Env, user: UserRow, t: TaskAccessFields & { creator_id: number }): Promise<boolean> {
  // Р—Р°РґР°С‡Сѓ, РєРѕС‚РѕСЂСѓСЋ РїРѕСЃС‚Р°РІРёР» Р°РґРјРёРЅ С‡Р°С‚Р°, РїРѕРґС‚РІРµСЂР¶РґР°РµС‚ СЃР°Рј Р°РґРјРёРЅ
  if (t.assigned_by_admin === 1) return t.creator_id === user.id;
  if (executorCount(t) > 1) return t.creator_id === user.id;
  return (t.assigned_by_committee === 1 || t.needs_confirm === 1) && (await allowed(env, user, "tasks_confirm"));
}

interface ViewerItem {
  user_id: number;
  can_edit: number;
  is_executor?: number;
  name?: string;
}

function parseViewers(raw: string | null | undefined): ViewerItem[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as ViewerItem[];
  } catch {
    return [];
  }
}

// null вЂ” Р·Р°РґР°С‡Р° РЅРµ РІС‹РґРµР»РµРЅР° РїРѕР»СЊР·РѕРІР°С‚РµР»СЋ; 1 вЂ” РјРѕР¶РµС‚ СЂРµРґР°РєС‚РёСЂРѕРІР°С‚СЊ; 0 вЂ” С‚РѕР»СЊРєРѕ РІРёРґРёС‚
function viewerAccess(user: UserRow, t: { viewers_json?: string | null }): number | null {
  const found = parseViewers(t.viewers_json).find((v) => v.user_id === user.id);
  return found ? found.can_edit : null;
}

// РњРµРЅСЏС‚СЊ РїРѕРґРїСѓРЅРєС‚С‹ Рё Р·Р°РєСЂС‹РІР°С‚СЊ Р·Р°РґР°С‡Сѓ РјРѕРіСѓС‚ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ Рё РёСЃРїРѕР»РЅРёС‚РµР»СЊ
// Р’С‹РїРѕР»РЅРµРЅРЅСѓСЋ Р·Р°РґР°С‡Сѓ РЅРµР»СЊР·СЏ СЂРµРґР°РєС‚РёСЂРѕРІР°С‚СЊ: РѕР±С‹С‡РЅСѓСЋ вЂ” РєРѕРіРґР° РѕС‚РјРµС‡РµРЅР°, Сѓ В«Р’РµСЃСЊ РѕС‚СЂСЏРґВ» вЂ” РєРѕРіРґР° РІС‹РїРѕР»РЅРёР»Рё РІСЃРµ
function isLocked(t: TaskRow): boolean {
  if (t.for_all === 1) return t.members_total > 0 && t.done_count >= t.members_total;
  return t.status === "done";
}

// РЎРѕР·РґР°С‚РµР»СЊ, РёСЃРїРѕР»РЅРёС‚РµР»СЊ Рё РІРёРґСЏС‰РёРµ СЃ РїСЂР°РІРѕРј СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёСЏ
function isTaskParty(user: UserRow, t: TaskAccessFields & { creator_id: number }): boolean {
  return t.creator_id === user.id || isExecutorOf(user, t) || viewerAccess(user, t) === 1;
}

async function taskById(env: Env, id: number, viewerId: number): Promise<TaskRow | null> {
  return env.DB.prepare(`${TASK_SELECT} WHERE t.id = ?`).bind(viewerId, viewerId, id).first<TaskRow>();
}

function shapeTask(row: TaskRow, subtasks: SubtaskRow[]) {
  const { reminders_raw, viewers_json, ...rest } = row;
  const reminders = reminders_raw ? reminders_raw.split("|").sort() : [];
  return {
    ...rest,
    reminders,
    viewers: parseViewers(viewers_json).map((v) => ({ user_id: v.user_id, can_edit: v.can_edit, is_executor: v.is_executor ?? 0, name: v.name ?? "" })),
    subtasks: subtasks.map((s) => ({
      id: s.id,
      title: s.title,
      done: s.done,
      importance: s.importance ?? 3,
      assignee_id: s.assignee_id ?? null,
      assignee_name: s.assignee_name ?? null,
    })),
  };
}

async function loadTaskOut(env: Env, id: number, viewerId: number) {
  const row = await taskById(env, id, viewerId);
  if (!row) return null;
  const subs = (
    await env.DB.prepare(
      `SELECT s.id, s.title, s.done, s.importance, s.assignee_id, u.full_name AS assignee_name
         FROM task_subtasks s LEFT JOIN users u ON u.id = s.assignee_id
        WHERE s.task_id = ? ORDER BY s.importance DESC, s.position, s.id`,
    )
      .bind(id)
      .all<SubtaskRow>()
  ).results;
  return shapeTask(row, subs);
}

function cleanDate(value: unknown): string | null {
  const s = str(value, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

// РЎР°РјР°СЏ СЂР°РЅРЅСЏСЏ РґРѕРїСѓСЃС‚РёРјР°СЏ РґР°С‚Р° СЃСЂРѕРєР°: РІС‡РµСЂР° РїРѕ UTC (РЅРµР±РѕР»СЊС€РѕР№ Р·Р°РїР°СЃ РЅР° С‡Р°СЃРѕРІРѕР№ РїРѕСЏСЃ)
function minDueDate(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Р’СЂРµРјСЏ РЅР°РїРѕРјРёРЅР°РЅРёСЏ РїСЂРёС…РѕРґРёС‚ РєР°Рє ISO-СЃС‚СЂРѕРєР° СЃ С‡Р°СЃРѕРІС‹Рј РїРѕСЏСЃРѕРј Рё С…СЂР°РЅРёС‚СЃСЏ РІ UTC
function cleanRemind(value: unknown): string | null {
  const s = str(value, 40);
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

// РЎРїРёСЃРѕРє РЅР°РїРѕРјРёРЅР°РЅРёР№ РёР· Р·Р°РїСЂРѕСЃР°: СѓРЅРёРєР°Р»СЊРЅС‹Рµ РјРѕРјРµРЅС‚С‹ РІСЂРµРјРµРЅРё, РѕС‚СЃРѕСЂС‚РёСЂРѕРІР°РЅРЅС‹Рµ
function parseReminders(raw: unknown): string[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) return null;
  const list = raw
    .slice(0, TASK_REMINDERS_MAX)
    .map((v) => cleanRemind(v))
    .filter((v): v is string => v !== null);
  return [...new Set(list)].sort();
}

function cleanImportance(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : fallback;
}

// РџСЂРѕРІРµСЂСЏРµС‚, С‡С‚Рѕ РІР»РѕР¶РµРЅРёРµ Р·Р°РіСЂСѓР¶РµРЅРѕ; РІРѕР·РІСЂР°С‰Р°РµС‚ РµРіРѕ РёРјСЏ РёР»Рё null
async function attachmentName(env: Env, id: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{10,64}$/.test(id)) return null;
  const att = await env.FILES.getWithMetadata<{ uploadedBy: number; name: string }>(`att:${id}`);
  if (!att.value) return null;
  return att.metadata?.name ?? "file";
}

// РџСѓС€-СѓРІРµРґРѕРјР»РµРЅРёСЏ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏРј (С‚РµРєСЃС‚ РЅРµ РїРµСЂРµРґР°С‘С‚СЃСЏ, РІ Р±СЂР°СѓР·РµСЂРµ РїРѕРєР°Р·С‹РІР°РµС‚СЃСЏ РѕР±С‰РёР№ Р·Р°РіРѕР»РѕРІРѕРє)
async function notifyUsers(env: Env, userIds: number[], payload?: { title: string; body: string }): Promise<void> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || userIds.length === 0) return;
  const marks = userIds.map(() => "?").join(",");
  const rows = (
    await env.DB.prepare(`SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id IN (${marks}) LIMIT ?`)
      .bind(...userIds, PUSH_MAX_SENDS)
      .all<{ id: number; endpoint: string; p256dh: string; auth: string }>()
  ).results;
  await Promise.allSettled(rows.map((r) => sendPush(env, r, API_ORIGIN, payload)));
}

// Р’С‹Р·С‹РІР°РµС‚СЃСЏ РїРѕ СЂР°СЃРїРёСЃР°РЅРёСЋ: С€Р»С‘С‚ РЅР°РїРѕРјРёРЅР°РЅРёСЏ, Сѓ РєРѕС‚РѕСЂС‹С… РїРѕРґРѕС€Р»Рѕ РІСЂРµРјСЏ
async function notifyAllApproved(env: Env, exceptId: number): Promise<void> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
  const rows = (
    await env.DB.prepare(
      "SELECT s.id, s.endpoint FROM push_subscriptions s JOIN users u ON u.id = s.user_id WHERE u.status = 'approved' AND s.user_id <> ? LIMIT ?",
    )
      .bind(exceptId, PUSH_MAX_SENDS)
      .all<{ id: number; endpoint: string }>()
  ).results;
  await Promise.allSettled(rows.map((r) => sendPush(env, r, API_ORIGIN)));
}

// Р’С‹Р·С‹РІР°РµС‚СЃСЏ РїРѕ СЂР°СЃРїРёСЃР°РЅРёСЋ: С€Р»С‘С‚ РЅР°РїРѕРјРёРЅР°РЅРёСЏ, Сѓ РєРѕС‚РѕСЂС‹С… РїРѕРґРѕС€Р»Рѕ РІСЂРµРјСЏ
async function sendDueReminders(env: Env): Promise<void> {
  const due = (
    await env.DB.prepare(
      `SELECT r.id, t.assignee_id, t.status, t.for_all FROM task_reminders r JOIN tasks t ON t.id = r.task_id
       WHERE r.sent = 0 AND r.remind_at <= ? ORDER BY r.remind_at LIMIT ?`,
    )
      .bind(new Date().toISOString(), REMIND_BATCH)
      .all<{ id: number; assignee_id: number; status: string; for_all: number }>()
  ).results;
  let allSent = false;
  for (const r of due) {
    // Р Р°СЃСЃС‹Р»РєР° РІСЃРµРјСѓ РѕС‚СЂСЏРґСѓ Р·Р°РЅРёРјР°РµС‚ РјРЅРѕРіРѕ Р·Р°РїСЂРѕСЃРѕРІ: РѕРґРЅСѓ С‚Р°РєСѓСЋ Р·Р° РјРёРЅСѓС‚Сѓ, РѕСЃС‚Р°Р»СЊРЅРѕРµ РІ СЃР»РµРґСѓСЋС‰СѓСЋ
    if (r.for_all === 1) {
      if (allSent) break;
      allSent = true;
    }
    // РЎРЅР°С‡Р°Р»Р° РѕС‚РјРµС‡Р°РµРј, С‡С‚РѕР±С‹ РїСЂРё СЃР±РѕРµ РЅР°РїРѕРјРёРЅР°РЅРёРµ РЅРµ СѓС€Р»Рѕ РґРІР°Р¶РґС‹
    await env.DB.prepare("UPDATE task_reminders SET sent = 1 WHERE id = ?").bind(r.id).run();
    if (r.for_all === 1) await notifyAllApproved(env, 0);
    else if (r.status === "open") await notifyUsers(env, [r.assignee_id]);
  }
}

// Р—Р°РјРµРЅСЏРµС‚ РЅР°РїРѕРјРёРЅР°РЅРёСЏ Р·Р°РґР°С‡Рё. РќРѕРІС‹Рµ РјРѕРјРµРЅС‚С‹ РЅРµ РґРѕР»Р¶РЅС‹ Р±С‹С‚СЊ РІ РїСЂРѕС€Р»РѕРј; СѓР¶Рµ СЃСѓС‰РµСЃС‚РІСѓСЋС‰РёРµ РЅРµ С‚СЂРѕРіР°РµРј.
type HistoryChange = { f: string; from: string | null; to: string | null };

// Р—Р°РїРёСЃСЊ РІ РёСЃС‚РѕСЂРёСЋ Рё РѕС‚РјРµС‚РєР° В«Р РµРґР°РєС‚РёСЂРѕРІР°РЅРѕВ»
async function recordHistory(env: Env, taskId: number, userId: number, changes: HistoryChange[]): Promise<void> {
  if (changes.length === 0) return;
  const now = new Date().toISOString();
  await env.DB.prepare("INSERT INTO task_history (task_id, user_id, changes, created_at) VALUES (?, ?, ?, ?)")
    .bind(taskId, userId, JSON.stringify(changes), now)
    .run();
  await env.DB.prepare("UPDATE tasks SET edited_at = ? WHERE id = ?").bind(now, taskId).run();
}

async function userName(env: Env, id: number): Promise<string> {
  const u = await env.DB.prepare("SELECT full_name FROM users WHERE id = ?").bind(id).first<{ full_name: string }>();
  return u?.full_name ?? "";
}

// РџСЂРѕРІРµСЂСЏРµС‚ РЅРѕРІС‹Рµ РЅР°РїРѕРјРёРЅР°РЅРёСЏ: РїСЂРѕС€Р»РѕРµ РІСЂРµРјСЏ РґР»СЏ СѓР¶Рµ СЃСѓС‰РµСЃС‚РІСѓСЋС‰РёС… РЅРµ СЃС‡РёС‚Р°РµРј РЅРѕРІС‹Рј
async function checkNewReminders(env: Env, taskId: number, list: string[]): Promise<string | null> {
  const known = new Set(
    (await env.DB.prepare("SELECT remind_at FROM task_reminders WHERE task_id = ?").bind(taskId).all<{ remind_at: string }>())
      .results.map((r) => r.remind_at),
  );
  const now = new Date().toISOString();
  return list.some((iso) => !known.has(iso) && iso <= now) ? "РќР°РїРѕРјРёРЅР°РЅРёРµ РЅРµ РјРѕР¶РµС‚ Р±С‹С‚СЊ РІ РїСЂРѕС€Р»РѕРј" : null;
}

// Р—Р°РјРµРЅСЏРµС‚ РЅР°РїРѕРјРёРЅР°РЅРёСЏ Р·Р°РґР°С‡Рё (РїСЂРѕРІРµСЂРєСѓ РґРµР»Р°РµС‚ РІС‹Р·С‹РІР°СЋС‰РёР№ РєРѕРґ РґРѕ Р·Р°РїРёСЃРё)
async function replaceReminders(env: Env, taskId: number, list: string[]): Promise<void> {
  const existing = (
    await env.DB.prepare("SELECT id, remind_at FROM task_reminders WHERE task_id = ?")
      .bind(taskId)
      .all<{ id: number; remind_at: string }>()
  ).results;
  const known = new Set(existing.map((e) => e.remind_at));
  for (const e of existing) {
    if (!list.includes(e.remind_at)) await env.DB.prepare("DELETE FROM task_reminders WHERE id = ?").bind(e.id).run();
  }
  for (const iso of list) {
    if (!known.has(iso)) await env.DB.prepare("INSERT INTO task_reminders (task_id, remind_at) VALUES (?, ?)").bind(taskId, iso).run();
  }
}

// ---- Р”РѕСЃРєРё РІ СЃС‚РёР»Рµ Trello: Сѓ РєР°Р¶РґРѕРіРѕ СѓС‡Р°СЃС‚РЅРёРєР° СЃРІРѕСЏ РґРѕСЃРєР°, СЃРІРѕРё РєРѕР»РѕРЅРєРё, РєР°СЂС‚РѕС‡РєРё вЂ” Р·Р°РґР°С‡Рё
type BoardRow = { id: number; title: string; color: string; creator_id: number };

const BOARD_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_BOARD_COLOR = "#4a8ef0";
function boardColor(raw: unknown): string | null {
  return typeof raw === "string" && BOARD_COLOR_RE.test(raw) ? raw : null;
}

async function boardAccess(env: Env, boardId: number, user: UserRow) {
  const board = await env.DB.prepare("SELECT id, title, color, creator_id FROM boards WHERE id = ?").bind(boardId).first<BoardRow>();
  if (!board) return { error: json({ error: "Р”РѕСЃРєР° РЅРµ РЅР°Р№РґРµРЅР°" }, 404) } as const;
  const isCreator = board.creator_id === user.id;
  const m = await env.DB.prepare("SELECT can_edit FROM board_members WHERE board_id = ? AND user_id = ?")
    .bind(boardId, user.id)
    .first<{ can_edit: number }>();
  if (!isCreator && !m) return { error: json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР° Рє РґРѕСЃРєРµ" }, 403) } as const;
  return { board, isCreator, canEdit: isCreator || (m?.can_edit ?? 0) === 1 } as const;
}

async function setBoardMembers(env: Env, boardId: number, creatorId: number, raw: unknown): Promise<void> {
  if (!Array.isArray(raw)) return;
  const stmts = [env.DB.prepare("DELETE FROM board_members WHERE board_id = ?").bind(boardId)];
  const seen = new Set<number>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const m = item as { user_id?: unknown; can_edit?: unknown };
    const uid = Number(m.user_id);
    if (!Number.isInteger(uid) || uid <= 0 || uid === creatorId || seen.has(uid)) continue;
    seen.add(uid);
    const canEdit = m.can_edit === true || m.can_edit === 1 ? 1 : 0;
    stmts.push(env.DB.prepare("INSERT INTO board_members (board_id, user_id, can_edit) VALUES (?, ?, ?)").bind(boardId, uid, canEdit));
  }
  await env.DB.batch(stmts);
}

async function listBoards(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const boards = (
    await env.DB.prepare(
      `SELECT b.id, b.title, b.color, b.creator_id, u.full_name AS creator_name,
              (SELECT COUNT(*) FROM board_cards c WHERE c.board_id = b.id) AS cards_count,
              (CASE WHEN b.creator_id = ? THEN 1
                    WHEN EXISTS (SELECT 1 FROM board_members m WHERE m.board_id = b.id AND m.user_id = ? AND m.can_edit = 1) THEN 1
                    ELSE 0 END) AS can_edit
         FROM boards b JOIN users u ON u.id = b.creator_id
        WHERE b.creator_id = ? OR EXISTS (SELECT 1 FROM board_members m WHERE m.board_id = b.id AND m.user_id = ?)
        ORDER BY b.id DESC`,
    )
      .bind(user.id, user.id, user.id, user.id)
      .all<{ id: number; title: string; color: string; creator_id: number; creator_name: string; cards_count: number; can_edit: number }>()
  ).results;
  if (boards.length === 0) return json({ boards: [] });
  const marks = boards.map(() => "?").join(",");
  const ids = boards.map((b) => b.id);
  const cols = (
    await env.DB.prepare(`SELECT id, board_id, title, color FROM board_columns WHERE board_id IN (${marks}) ORDER BY position, id`)
      .bind(...ids)
      .all<{ id: number; board_id: number; title: string; color: string | null }>()
  ).results;
  const cards = (
    await env.DB.prepare(`SELECT board_id, column_id, task_id, color FROM board_cards WHERE board_id IN (${marks}) ORDER BY position, task_id`)
      .bind(...ids)
      .all<{ board_id: number; column_id: number; task_id: number; color: string | null }>()
  ).results;
  return json({
    boards: boards.map((b) => ({
      ...b,
      columns: cols
        .filter((c) => c.board_id === b.id)
        .map((c) => ({
          id: c.id,
          title: c.title,
          color: c.color,
          cards: cards.filter((k) => k.column_id === c.id).map((k) => ({ task_id: k.task_id, color: k.color })),
        })),
    })),
  });
}

async function createBoard(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const title = str(body.title, 120);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ РґРѕСЃРєРё" }, 400);
  const color = boardColor(body.color) ?? DEFAULT_BOARD_COLOR;
  const res = await env.DB.prepare("INSERT INTO boards (title, creator_id, color) VALUES (?, ?, ?)").bind(title, user.id, color).run();
  const id = Number(res.meta.last_row_id);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO board_columns (board_id, title, position) VALUES (?, ?, 0)").bind(id, "Рљ РІС‹РїРѕР»РЅРµРЅРёСЋ"),
    env.DB.prepare("INSERT INTO board_columns (board_id, title, position) VALUES (?, ?, 1)").bind(id, "Р’ СЂР°Р±РѕС‚Рµ"),
  ]);
  await setBoardMembers(env, id, user.id, body.members);
  return json({ board: { id, title, color } }, 201);
}

async function getBoard(request: Request, env: Env, boardId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  const cols = (
    await env.DB.prepare("SELECT id, title, position, color FROM board_columns WHERE board_id = ? ORDER BY position, id")
      .bind(boardId)
      .all<{ id: number; title: string; position: number; color: string | null }>()
  ).results;
  const cards = (
    await env.DB.prepare("SELECT task_id, column_id, color FROM board_cards WHERE board_id = ? ORDER BY position, task_id")
      .bind(boardId)
      .all<{ task_id: number; column_id: number; color: string | null }>()
  ).results;
  const taskCache = new Map<number, Awaited<ReturnType<typeof loadTaskOut>>>();
  for (const c of cards) {
    if (!taskCache.has(c.task_id)) taskCache.set(c.task_id, await loadTaskOut(env, c.task_id, user.id));
  }
  const columns = cols.map((col) => ({
    id: col.id,
    title: col.title,
    color: col.color,
    cards: cards
      .filter((c) => c.column_id === col.id)
      .map((c) => {
        const t = taskCache.get(c.task_id);
        return t ? { ...t, card_color: c.color } : null;
      })
      .filter((t) => t !== null),
  }));
  const members = (
    await env.DB.prepare(
      "SELECT m.user_id, u.full_name, m.can_edit FROM board_members m JOIN users u ON u.id = m.user_id WHERE m.board_id = ? ORDER BY u.full_name",
    )
      .bind(boardId)
      .all()
  ).results;
  return json({
    board: { id: boardId, title: acc.board.title, color: acc.board.color, creator_id: acc.board.creator_id, is_creator: acc.isCreator, can_edit: acc.canEdit },
    columns,
    members,
  });
}

async function updateBoard(request: Request, env: Env, boardId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  const body = await readJson(request);
  if (body.title !== undefined) {
    if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
    const title = str(body.title, 120);
    if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ РґРѕСЃРєРё" }, 400);
    await env.DB.prepare("UPDATE boards SET title = ? WHERE id = ?").bind(title, boardId).run();
  }
  if (body.color !== undefined) {
    if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
    const color = boardColor(body.color);
    if (!color) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С†РІРµС‚" }, 400);
    await env.DB.prepare("UPDATE boards SET color = ? WHERE id = ?").bind(color, boardId).run();
  }
  if (body.members !== undefined) {
    if (!acc.isCreator) return json({ error: "РЈС‡Р°СЃС‚РЅРёРєРѕРІ РґРѕСЃРєРё РјРµРЅСЏРµС‚ РµС‘ СЃРѕР·РґР°С‚РµР»СЊ" }, 403);
    await setBoardMembers(env, boardId, acc.board.creator_id, body.members);
  }
  return json({ ok: true });
}

async function deleteBoard(request: Request, env: Env, boardId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.isCreator) return json({ error: "РЈРґР°Р»РёС‚СЊ РґРѕСЃРєСѓ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ РµС‘ СЃРѕР·РґР°С‚РµР»СЊ" }, 403);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM board_cards WHERE board_id = ?").bind(boardId),
    env.DB.prepare("DELETE FROM board_columns WHERE board_id = ?").bind(boardId),
    env.DB.prepare("DELETE FROM board_members WHERE board_id = ?").bind(boardId),
    env.DB.prepare("DELETE FROM boards WHERE id = ?").bind(boardId),
  ]);
  return json({ ok: true });
}

async function createBoardColumn(request: Request, env: Env, boardId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  const body = await readJson(request);
  const title = str(body.title, 60);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ РєРѕР»РѕРЅРєРё" }, 400);
  const pos = await env.DB.prepare("SELECT COALESCE(MAX(position), -1) + 1 AS p FROM board_columns WHERE board_id = ?")
    .bind(boardId)
    .first<{ p: number }>();
  const res = await env.DB.prepare("INSERT INTO board_columns (board_id, title, position) VALUES (?, ?, ?)")
    .bind(boardId, title, pos?.p ?? 0)
    .run();
  return json({ column: { id: Number(res.meta.last_row_id), title } }, 201);
}

async function updateBoardColumn(request: Request, env: Env, boardId: number, colId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  const body = await readJson(request);
  if (body.title !== undefined) {
    const title = str(body.title, 60);
    if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ РєРѕР»РѕРЅРєРё" }, 400);
    await env.DB.prepare("UPDATE board_columns SET title = ? WHERE id = ? AND board_id = ?").bind(title, colId, boardId).run();
  }
  if (body.color !== undefined) {
    // null вЂ” РІРµСЂРЅСѓС‚СЊ С†РІРµС‚ РґРѕСЃРєРё
    let color: string | null = null;
    if (body.color !== null) {
      color = boardColor(body.color);
      if (!color) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С†РІРµС‚" }, 400);
    }
    await env.DB.prepare("UPDATE board_columns SET color = ? WHERE id = ? AND board_id = ?").bind(color, colId, boardId).run();
  }
  return json({ ok: true });
}

async function deleteBoardColumn(request: Request, env: Env, boardId: number, colId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM board_cards WHERE board_id = ? AND column_id = ?").bind(boardId, colId),
    env.DB.prepare("DELETE FROM board_columns WHERE id = ? AND board_id = ?").bind(colId, boardId),
  ]);
  return json({ ok: true });
}

// РџРѕСЂСЏРґРѕРє РєР°СЂС‚РѕС‡РµРє РІРѕ РІСЃРµС… РєРѕР»РѕРЅРєР°С… СЃСЂР°Р·Сѓ: { columns: [{ column_id, task_ids: [...] }] }
async function saveBoardOrder(request: Request, env: Env, boardId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  const body = await readJson(request);
  if (!Array.isArray(body.columns)) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С„РѕСЂРјР°С‚" }, 400);
  const colIds = new Set(
    (await env.DB.prepare("SELECT id FROM board_columns WHERE board_id = ?").bind(boardId).all<{ id: number }>()).results.map((r) => r.id),
  );
  const stmts: D1PreparedStatement[] = [];
  for (const item of body.columns as { column_id?: unknown; task_ids?: unknown }[]) {
    const colId = Number(item.column_id);
    if (!colIds.has(colId) || !Array.isArray(item.task_ids)) continue;
    item.task_ids.forEach((raw, idx) => {
      const taskId = Number(raw);
      if (!Number.isInteger(taskId)) return;
      stmts.push(
        env.DB.prepare("UPDATE board_cards SET column_id = ?, position = ? WHERE board_id = ? AND task_id = ?").bind(colId, idx, boardId, taskId),
      );
    });
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true });
}

async function addBoardCard(request: Request, env: Env, boardId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  const body = await readJson(request);
  const taskId = Number(body.task_id);
  const colId = Number(body.column_id);
  const col = await env.DB.prepare("SELECT id FROM board_columns WHERE id = ? AND board_id = ?").bind(colId, boardId).first();
  if (!col) return json({ error: "РљРѕР»РѕРЅРєР° РЅРµ РЅР°Р№РґРµРЅР°" }, 404);
  const task = await loadTaskOut(env, taskId, user.id);
  if (!task) return json({ error: "Р—Р°РґР°С‡Р° РЅРµ РЅР°Р№РґРµРЅР°" }, 404);
  await env.DB.prepare(
    `INSERT OR IGNORE INTO board_cards (board_id, task_id, column_id, position)
     VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM board_cards WHERE column_id = ?))`,
  )
    .bind(boardId, taskId, colId, colId)
    .run();
  return json({ ok: true }, 201);
}

// Р¦РІРµС‚ РєР°СЂС‚РѕС‡РєРё РЅР° РєРѕРЅРєСЂРµС‚РЅРѕР№ РґРѕСЃРєРµ; null вЂ” РІРµСЂРЅСѓС‚СЊ С†РІРµС‚ РґРѕСЃРєРё
async function updateBoardCard(request: Request, env: Env, boardId: number, taskId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  const body = await readJson(request);
  let color: string | null = null;
  if (body.color !== null && body.color !== undefined) {
    color = boardColor(body.color);
    if (!color) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С†РІРµС‚" }, 400);
  }
  await env.DB.prepare("UPDATE board_cards SET color = ? WHERE board_id = ? AND task_id = ?").bind(color, boardId, taskId).run();
  return json({ ok: true });
}

async function removeBoardCard(request: Request, env: Env, boardId: number, taskId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const acc = await boardAccess(env, boardId, user);
  if ("error" in acc) return acc.error;
  if (!acc.canEdit) return json({ error: "РќРµС‚ РїСЂР°РІ РјРµРЅСЏС‚СЊ РґРѕСЃРєСѓ" }, 403);
  await env.DB.prepare("DELETE FROM board_cards WHERE board_id = ? AND task_id = ?").bind(boardId, taskId).run();
  return json({ ok: true });
}

async function listTasks(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const rows = (
    await env.DB.prepare(
      `${TASK_SELECT} WHERE t.creator_id = ? OR t.assignee_id = ? OR t.for_all = 1 OR (? = 1 AND t.assigned_by_committee = 1)
         OR EXISTS (SELECT 1 FROM task_access a WHERE a.task_id = t.id AND a.user_id = ?)
       ORDER BY ((t.for_all = 1 AND EXISTS (SELECT 1 FROM task_done d WHERE d.task_id = t.id AND d.user_id = ?)) OR (t.for_all = 0 AND t.status = 'done')),
         (t.due_date IS NULL), t.due_date, t.importance DESC, t.id DESC LIMIT ?`,
    )
      .bind(user.id, user.id, user.id, user.id, isCommittee(user) ? 1 : 0, user.id, user.id, TASK_LIMIT)
      .all<TaskRow>()
  ).results;
  const subs = (
    await env.DB.prepare(
      `SELECT s.id, s.task_id, s.title, s.done, s.importance, s.assignee_id, u.full_name AS assignee_name
         FROM task_subtasks s LEFT JOIN users u ON u.id = s.assignee_id
        ORDER BY s.importance DESC, s.position, s.id`,
    ).all<SubtaskRow>()
  ).results;
  const byTask = new Map<number, SubtaskRow[]>();
  for (const s of subs) byTask.set(s.task_id ?? 0, [...(byTask.get(s.task_id ?? 0) ?? []), s]);
  return json({ tasks: rows.map((r) => shapeTask(r, byTask.get(r.id) ?? [])), me: user.id });
}

// РЎС‡С‘С‚С‡РёРє РґР»СЏ Р·РЅР°С‡РєР° РІ РјРµРЅСЋ: РѕС‚РєСЂС‹С‚С‹Рµ Р·Р°РґР°С‡Рё, РєРѕС‚РѕСЂС‹Рµ Р¶РґСѓС‚ СЃР°РјРѕРіРѕ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ
async function taskBadge(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS open FROM tasks t WHERE (t.for_all = 0 AND t.assignee_id = ? AND t.status = 'open')
       OR (t.for_all = 1 AND NOT EXISTS (SELECT 1 FROM task_done d WHERE d.task_id = t.id AND d.user_id = ?))`,
  )
    .bind(user.id, user.id)
    .first<{ open: number }>();
  return json({ open: row?.open ?? 0 });
}

// РЎРїРёСЃРѕРє РІРёРґСЏС‰РёС…: С‚РѕР»СЊРєРѕ РѕРґРѕР±СЂРµРЅРЅС‹Рµ РїРѕР»СЊР·РѕРІР°С‚РµР»Рё, Р±РµР· СЃРѕР·РґР°С‚РµР»СЏ
async function cleanViewers(
  env: Env,
  raw: unknown,
  skip: number[],
): Promise<{ user_id: number; can_edit: number; is_executor: number }[] | string> {
  if (!Array.isArray(raw)) return "РќРµРІРµСЂРЅС‹Р№ СЃРїРёСЃРѕРє РІРёРґСЏС‰РёС…";
  const picked = new Map<number, { can_edit: number; is_executor: number }>();
  for (const item of raw.slice(0, 200)) {
    const v = item as { user_id?: unknown; can_edit?: unknown; is_executor?: unknown } | null;
    const uid = Number(v?.user_id);
    if (!Number.isInteger(uid) || uid <= 0) return "РќРµРІРµСЂРЅС‹Р№ СЃРїРёСЃРѕРє РІРёРґСЏС‰РёС…";
    if (skip.includes(uid)) continue;
    picked.set(uid, { can_edit: v?.can_edit === true ? 1 : 0, is_executor: v?.is_executor === true ? 1 : 0 });
  }
  for (const uid of picked.keys()) {
    const ok = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'approved'").bind(uid).first();
    if (!ok) return "РџРѕР»СЊР·РѕРІР°С‚РµР»СЊ РЅРµ РЅР°Р№РґРµРЅ";
  }
  return [...picked].map(([user_id, f]) => ({ user_id, ...f }));
}

async function replaceViewers(
  env: Env,
  taskId: number,
  list: { user_id: number; can_edit: number; is_executor: number }[],
): Promise<void> {
  await env.DB.prepare("DELETE FROM task_access WHERE task_id = ?").bind(taskId).run();
  for (const v of list) {
    await env.DB.prepare("INSERT INTO task_access (task_id, user_id, can_edit, is_executor) VALUES (?, ?, ?, ?)")
      .bind(taskId, v.user_id, v.can_edit, v.is_executor)
      .run();
  }
}

// РЈРІРµРґРѕРјР»СЏРµС‚ С‚РµС…, РєС‚Рѕ РґРѕР»Р¶РµРЅ РїРѕРґС‚РІРµСЂРґРёС‚СЊ РІС‹РїРѕР»РЅРµРЅРёРµ
async function notifyConfirmers(env: Env, t: TaskAccessFields & { creator_id: number }, exceptId: number): Promise<void> {
  if (executorCount(t) > 1) {
    if (t.creator_id !== exceptId) await notifyUsers(env, [t.creator_id]);
    return;
  }
  const ids = (
    await env.DB.prepare(
      `SELECT id FROM users WHERE status = 'approved' AND role IN (${COMMITTEE.map(() => "?").join(",")}) AND id <> ?`,
    )
      .bind(...COMMITTEE, exceptId)
      .all<{ id: number }>()
  ).results.map((r) => r.id);
  if (ids.length) await notifyUsers(env, ids);
}

// Р’СЃРµ РїРѕРґРїСѓРЅРєС‚С‹ РІС‹РїРѕР»РЅРµРЅС‹ вЂ” Р·Р°РґР°С‡Р° РІС‹РїРѕР»РЅСЏРµС‚СЃСЏ СЃР°РјР°; СЃРЅСЏС‚ С…РѕС‚СЏ Р±С‹ РѕРґРёРЅ вЂ” РѕС‚РєСЂС‹РІР°РµС‚СЃСЏ СЃРЅРѕРІР°
async function syncSubtaskStatus(env: Env, taskId: number): Promise<void> {
  const c = await env.DB.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(done), 0) AS done FROM task_subtasks WHERE task_id = ?")
    .bind(taskId)
    .first<{ total: number; done: number }>();
  if (!c || c.total === 0) return;
  const t = await taskById(env, taskId, 0);
  if (!t || t.for_all === 1) return;
  let next: string;
  if (c.done !== c.total) {
    if (t.status === "open") return;
    next = "open";
  } else {
    next = requiresConfirm(t) ? "waiting" : "done";
  }
  if (t.status === next) return;
  await env.DB.prepare("UPDATE tasks SET status = ?, done_at = ? WHERE id = ?")
    .bind(next, next === "done" ? new Date().toISOString() : null, taskId)
    .run();
  if (next === "waiting") await notifyConfirmers(env, t, 0);
}

async function createTask(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const title = str(body.title, TASK_TITLE_MAX);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ Р·Р°РґР°С‡Рё" }, 400);
  const forAll = body.assignee_id === "all";
  if (forAll && !(await allowed(env, user, "tasks_assign_all"))) return json({ error: "Р—Р°РґР°С‡Сѓ РІСЃРµРјСѓ РѕС‚СЂСЏРґСѓ СЃС‚Р°РІРёС‚ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
  let assigneeId = forAll || body.assignee_id === undefined ? user.id : Number(body.assignee_id);
  if (!Number.isInteger(assigneeId) || assigneeId <= 0) return json({ error: "РќРµРІРµСЂРЅС‹Р№ РёСЃРїРѕР»РЅРёС‚РµР»СЊ" }, 400);
  // Р”СЂСѓРіРёРј СѓС‡Р°СЃС‚РЅРёРєР°Рј Р·Р°РґР°С‡Сѓ СЃС‚Р°РІРёС‚ РєРѕРјСЃРѕСЃС‚Р°РІ РёР»Рё Р°РґРјРёРЅ РіСЂСѓРїРїС‹, РІ РєРѕС‚РѕСЂРѕР№ СЃРѕСЃС‚РѕРёС‚ РёСЃРїРѕР»РЅРёС‚РµР»СЊ
  const chatIdRaw = body.chat_id === undefined || body.chat_id === null ? null : Number(body.chat_id);
  let byAdmin = false;
  if (!forAll && assigneeId !== user.id && !(await allowed(env, user, "tasks_assign_others"))) {
    const adminMayAssign =
      chatIdRaw !== null &&
      Number.isInteger(chatIdRaw) &&
      (await isGroupAdmin(env, chatIdRaw, user.id)) &&
      (await isGroupMember(env, chatIdRaw, assigneeId));
    if (!adminMayAssign) return json({ error: "Р—Р°РґР°С‡Рё РґСЂСѓРіРёРј РЅР°Р·РЅР°С‡Р°РµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ РёР»Рё Р°РґРјРёРЅ С‡Р°С‚Р°" }, 403);
    byAdmin = true;
  }
  const assignee = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'approved'")
    .bind(assigneeId)
    .first<{ id: number }>();
  if (!assignee) return json({ error: "Исполнитель не найден" }, 400);

  const dueDate = cleanDate(body.due_date);
  if (dueDate && dueDate < minDueDate()) return json({ error: "РЎСЂРѕРє РЅРµ РјРѕР¶РµС‚ Р±С‹С‚СЊ РІ РїСЂРѕС€Р»РѕРј" }, 400);
  const reminders = parseReminders(body.reminders);
  if (!reminders) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С„РѕСЂРјР°С‚ РЅР°РїРѕРјРёРЅР°РЅРёР№" }, 400);
  const now = new Date().toISOString();
  if (reminders.some((iso) => iso <= now)) return json({ error: "РќР°РїРѕРјРёРЅР°РЅРёРµ РЅРµ РјРѕР¶РµС‚ Р±С‹С‚СЊ РІ РїСЂРѕС€Р»РѕРј" }, 400);

  const attachmentId = str(body.attachment_id, 64) || null;
  let attName: string | null = null;
  if (attachmentId) {
    attName = await attachmentName(env, attachmentId);
    if (!attName) return json({ error: "Р¤Р°Р№Р» РЅРµ РЅР°Р№РґРµРЅ" }, 400);
  }
  let viewers = body.viewers === undefined ? [] : await cleanViewers(env, body.viewers, [user.id]);
  if (typeof viewers === "string") return json({ error: viewers }, 400);
  if (forAll) viewers = viewers.map((v) => ({ ...v, is_executor: 0 }));
  const execs = viewers.filter((v) => v.is_executor === 1);
  if (!forAll && execs.length) {
    if (!(await allowed(env, user, "tasks_assign_others"))) return json({ error: "Р—Р°РґР°С‡Рё РґСЂСѓРіРёРј РЅР°Р·РЅР°С‡Р°РµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
    assigneeId = execs[0].user_id;
  }
  const needsConfirm = isCommittee(user) && body.needs_confirm === true ? 1 : 0;
  const confirmCondition = needsConfirm ? str(body.confirm_condition, 500) || null : null;
  const assignedByCommittee = isCommittee(user) && (forAll || assigneeId !== user.id) ? 1 : 0;
  const result = await env.DB.prepare(
    `INSERT INTO tasks (title, description, due_date, importance, creator_id, assignee_id, assigned_by_committee,
       attachment_id, attachment_name, for_all, needs_confirm, confirm_condition, assigned_by_admin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      title,
      str(body.description, TASK_DESC_MAX),
      dueDate,
      cleanImportance(body.importance, 3),
      user.id,
      assigneeId,
      assignedByCommittee,
      attachmentId,
      attName,
      forAll ? 1 : 0,
      needsConfirm,
      confirmCondition,
      byAdmin ? 1 : 0,
    )
    .run();
  const id = Number(result.meta.last_row_id);
  await replaceReminders(env, id, reminders);
  await replaceViewers(env, id, viewers);
  // РџРѕРґРїСѓРЅРєС‚С‹, Р·Р°РґР°РЅРЅС‹Рµ СЃСЂР°Р·Сѓ РїСЂРё СЃРѕР·РґР°РЅРёРё
  const subtaskTitles: string[] = [];
  if (Array.isArray(body.subtasks)) {
    for (const item of body.subtasks.slice(0, 50)) {
      const title = str(item, TASK_SUBTASK_MAX);
      if (title) subtaskTitles.push(title);
    }
  }
  for (let i = 0; i < subtaskTitles.length; i++) {
    await env.DB.prepare("INSERT INTO task_subtasks (task_id, title, position) VALUES (?, ?, ?)")
      .bind(id, subtaskTitles[i], i + 1)
      .run();
  }
  if (forAll) await notifyAllApproved(env, user.id);
  else {
    const notify = [...new Set([...viewers.map((v) => v.user_id), ...(assigneeId !== user.id ? [assigneeId] : [])])];
    if (notify.length) await notifyUsers(env, notify);
  }
  return json({ task: await loadTaskOut(env, id, user.id) }, 201);
}

// РЎРѕР·РґР°С‚РµР»СЊ РјРµРЅСЏРµС‚ РІСЃС‘, РёСЃРїРѕР»РЅРёС‚РµР»СЊ вЂ” С‚РѕР»СЊРєРѕ РЅР°РїРѕРјРёРЅР°РЅРёСЏ
async function updateTask(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const isCreator = task.creator_id === user.id;
  // РЎРѕР·РґР°С‚РµР»СЊ Рё РІРёРґСЏС‰РёРµ СЃ РїСЂР°РІРѕРј СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёСЏ РјРµРЅСЏСЋС‚ РІСЃС‘, РёСЃРїРѕР»РЅРёС‚РµР»СЊ вЂ” С‚РѕР»СЊРєРѕ РЅР°РїРѕРјРёРЅР°РЅРёСЏ
  const canEdit = isCreator || viewerAccess(user, task) === 1;
  if (!canEdit && task.assignee_id !== user.id) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (isLocked(task)) return json({ error: "Р’С‹РїРѕР»РЅРµРЅРЅСѓСЋ Р·Р°РґР°С‡Сѓ РЅРµР»СЊР·СЏ СЂРµРґР°РєС‚РёСЂРѕРІР°С‚СЊ" }, 403);
  const body = await readJson(request);

  let title = task.title;
  let description = task.description;
  let dueDate = task.due_date;
  let importance = task.importance;
  let assigneeId = task.assignee_id;
  let attachmentId = task.attachment_id;
  let attachmentLabel = task.attachment_name;
  if (canEdit) {
    if (body.title !== undefined) {
      title = str(body.title, TASK_TITLE_MAX);
      if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ Р·Р°РґР°С‡Рё" }, 400);
    }
    if (body.description !== undefined) description = str(body.description, TASK_DESC_MAX);
    if (body.due_date !== undefined) {
      dueDate = cleanDate(body.due_date);
      // РџСЂРѕС€Р»С‹Р№ СЃСЂРѕРє РЅРµ СЃС‚Р°РІРёРј, РЅРѕ СЃС‚Р°СЂСѓСЋ Р·Р°РґР°С‡Сѓ СЃ СѓР¶Рµ РїСЂРѕС€РµРґС€РёРј СЃСЂРѕРєРѕРј РјРѕР¶РЅРѕ РїСЂР°РІРёС‚СЊ
      if (dueDate && dueDate !== task.due_date && dueDate < minDueDate()) {
        return json({ error: "РЎСЂРѕРє РЅРµ РјРѕР¶РµС‚ Р±С‹С‚СЊ РІ РїСЂРѕС€Р»РѕРј" }, 400);
      }
    }
    if (body.importance !== undefined) importance = cleanImportance(body.importance, importance);
    if (body.assignee_id !== undefined) {
      const wantAll = body.assignee_id === "all";
      if (wantAll !== (task.for_all === 1)) return json({ error: "РўРёРї РёСЃРїРѕР»РЅРёС‚РµР»СЏ РјРµРЅСЏС‚СЊ РЅРµР»СЊР·СЏ" }, 400);
      const nid = Number(body.assignee_id);
      if (!wantAll && nid !== task.assignee_id) {
        if (!(await allowed(env, user, "tasks_assign_others"))) return json({ error: "Р—Р°РґР°С‡Рё РґСЂСѓРіРёРј РЅР°Р·РЅР°С‡Р°РµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
        const exists = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND status = 'approved'").bind(nid).first();
        if (!Number.isInteger(nid) || nid <= 0 || !exists) return json({ error: "Исполнитель не найден" }, 400);
        assigneeId = nid;
      }
    }
    if (body.attachment_id !== undefined) {
      attachmentId = str(body.attachment_id, 64) || null;
      attachmentLabel = null;
      if (attachmentId) {
        attachmentLabel = await attachmentName(env, attachmentId);
        if (!attachmentLabel) return json({ error: "Р¤Р°Р№Р» РЅРµ РЅР°Р№РґРµРЅ" }, 400);
      }
    }
  }
  // Р’РёРґСЏС‰РёС… РјРѕР¶РµС‚ РјРµРЅСЏС‚СЊ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ
  let newViewers: { user_id: number; can_edit: number; is_executor: number }[] | null = null;
  if (isCreator && body.viewers !== undefined) {
    const cleaned = await cleanViewers(env, body.viewers, [task.creator_id]);
    if (typeof cleaned === "string") return json({ error: cleaned }, 400);
    newViewers = task.for_all === 1 ? cleaned.map((v) => ({ ...v, is_executor: 0 })) : cleaned;
    const execs = newViewers.filter((v) => v.is_executor === 1);
    if (task.for_all !== 1) {
      if (execs.length && !(await allowed(env, user, "tasks_assign_others"))) return json({ error: "Р—Р°РґР°С‡Рё РґСЂСѓРіРёРј РЅР°Р·РЅР°С‡Р°РµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
      assigneeId = execs.length ? execs[0].user_id : task.creator_id;
    }
  }
  let needsConfirm = task.needs_confirm;
  let confirmCondition = task.confirm_condition;
  if (isCommittee(user) && body.needs_confirm !== undefined) needsConfirm = body.needs_confirm === true ? 1 : 0;
  if (isCommittee(user) && body.confirm_condition !== undefined) confirmCondition = str(body.confirm_condition, 500) || null;
  if (!needsConfirm) confirmCondition = null;
  // РќРѕРІС‹Рµ РЅР°РїРѕРјРёРЅР°РЅРёСЏ РїСЂРѕРІРµСЂСЏРµРј РґРѕ Р·Р°РїРёСЃРё, С‡С‚РѕР±С‹ РїСЂРё РѕС€РёР±РєРµ РЅРёС‡РµРіРѕ РЅРµ РјРµРЅСЏР»РѕСЃСЊ
  let reminderList: string[] | null = null;
  if (body.reminders !== undefined) {
    reminderList = parseReminders(body.reminders);
    if (!reminderList) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С„РѕСЂРјР°С‚ РЅР°РїРѕРјРёРЅР°РЅРёР№" }, 400);
    const err = await checkNewReminders(env, id, reminderList);
    if (err) return json({ error: err }, 400);
  }

  const changes: HistoryChange[] = [];
  if (title !== task.title) changes.push({ f: "title", from: task.title, to: title });
  if (description !== task.description) changes.push({ f: "description", from: task.description, to: description });
  if (dueDate !== task.due_date) changes.push({ f: "due_date", from: task.due_date, to: dueDate });
  if (importance !== task.importance) changes.push({ f: "importance", from: String(task.importance), to: String(importance) });
  if (assigneeId !== task.assignee_id) changes.push({ f: "assignee", from: task.assignee_name, to: await userName(env, assigneeId) });
  if (attachmentId !== task.attachment_id) changes.push({ f: "attachment", from: task.attachment_name, to: attachmentLabel });
  const oldViewers = parseViewers(task.viewers_json);
  if (newViewers) {
    const describe = (list: { user_id: number; can_edit: number; name?: string }[]) =>
      list.length ? list.map((v) => `${v.name ?? ""}${v.can_edit ? " (СЂРµРґ.)" : ""}`).join(", ") : null;
    const before = describe(oldViewers);
    const after = describe(await Promise.all(newViewers.map(async (v) => ({ ...v, name: await userName(env, v.user_id) }))));
    if (before !== after) changes.push({ f: "viewers", from: before, to: after });
  }

  const assignedByCommittee = isCommittee(user) && (task.for_all === 1 || assigneeId !== user.id) ? 1 : 0;
  await env.DB.prepare(
    `UPDATE tasks SET title = ?, description = ?, due_date = ?, importance = ?, assignee_id = ?,
       assigned_by_committee = ?, attachment_id = ?, attachment_name = ?, needs_confirm = ?, confirm_condition = ?
     WHERE id = ?`,
  )
    .bind(title, description, dueDate, importance, assigneeId, assignedByCommittee, attachmentId, attachmentLabel, needsConfirm, confirmCondition, id)
    .run();

  if (newViewers) {
    await replaceViewers(env, id, newViewers);
    const oldIds = oldViewers.map((v) => v.user_id);
    const added = newViewers.map((v) => v.user_id).filter((uid) => !oldIds.includes(uid));
    if (added.length) await notifyUsers(env, added);
  }

  if (reminderList) {
    const oldRem = (
      await env.DB.prepare("SELECT remind_at FROM task_reminders WHERE task_id = ?").bind(id).all<{ remind_at: string }>()
    ).results.map((r) => r.remind_at);
    for (const iso of reminderList) if (!oldRem.includes(iso)) changes.push({ f: "reminder_add", from: null, to: iso });
    for (const iso of oldRem) if (!reminderList.includes(iso)) changes.push({ f: "reminder_remove", from: iso, to: null });
    await replaceReminders(env, id, reminderList);
  }
  await recordHistory(env, id, user.id, changes);
  if (assigneeId !== task.assignee_id) await notifyUsers(env, [assigneeId]);
  return json({ task: await loadTaskOut(env, id, user.id) });
}

async function listTaskHistory(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const rows = (
    await env.DB.prepare(
      `SELECT h.id, h.changes, h.created_at, u.full_name AS user_name FROM task_history h
       JOIN users u ON u.id = h.user_id WHERE h.task_id = ? ORDER BY h.id DESC LIMIT 200`,
    )
      .bind(id)
      .all<{ id: number; changes: string; created_at: string; user_name: string }>()
  ).results;
  return json({
    history: rows.map((r) => ({ id: r.id, created_at: r.created_at, user_name: r.user_name, changes: JSON.parse(r.changes) as HistoryChange[] })),
  });
}

// РџРµСЂРµРЅРѕСЃ Р·Р°РґР°С‡Рё РЅР° РґСЂСѓРіРѕР№ РґРµРЅСЊ (СЃСЂРѕРє РјРµРЅСЏРµС‚СЃСЏ Сѓ РІСЃРµС…, РєС‚Рѕ РІРёРґРёС‚ Р·Р°РґР°С‡Сѓ)
async function setTaskDue(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (!isTaskParty(user, task)) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (task.status === "done") return json({ error: "Р’С‹РїРѕР»РЅРµРЅРЅСѓСЋ Р·Р°РґР°С‡Сѓ РЅРµР»СЊР·СЏ РїРµСЂРµРЅРѕСЃРёС‚СЊ" }, 400);
  const body = await readJson(request);
  const due = cleanDate(body.due_date);
  if (!due) return json({ error: "РќРµРІРµСЂРЅР°СЏ РґР°С‚Р°" }, 400);
  if (due < minDueDate()) return json({ error: "РЎСЂРѕРє РЅРµ РјРѕР¶РµС‚ Р±С‹С‚СЊ РІ РїСЂРѕС€Р»РѕРј" }, 400);
  await env.DB.prepare("UPDATE tasks SET due_date = ? WHERE id = ?").bind(due, id).run();
  return json({ ok: true });
}

// Р¦РІРµС‚ Р·Р°РґР°С‡Рё РІ СЃРїРёСЃРєРµ; null вЂ” Р±РµР· С†РІРµС‚Р°. РњРµРЅСЏСЋС‚ С‚Рµ, РєС‚Рѕ СѓС‡Р°СЃС‚РІСѓРµС‚ РІ Р·Р°РґР°С‡Рµ
async function setTaskColor(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (!isTaskParty(user, task)) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  let color: string | null = null;
  if (body.color !== null && body.color !== undefined) {
    color = boardColor(body.color);
    if (!color) return json({ error: "РќРµРІРµСЂРЅС‹Р№ С†РІРµС‚" }, 400);
  }
  await env.DB.prepare("UPDATE tasks SET color = ? WHERE id = ?").bind(color, id).run();
  return json({ ok: true });
}

async function setTaskStatus(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const body = await readJson(request);
  const done = body.done === true;
  if (task.for_all === 1) {
    // Р—Р°РґР°С‡Р° РІСЃРµРјСѓ РѕС‚СЂСЏРґСѓ: РѕС‚РјРµС‚РєР° С‚РѕР»СЊРєРѕ РґР»СЏ СЃР°РјРѕРіРѕ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ
    if (done) {
      await env.DB.prepare("INSERT OR REPLACE INTO task_done (task_id, user_id, done_at) VALUES (?, ?, ?)")
        .bind(id, user.id, new Date().toISOString())
        .run();
    } else {
      await env.DB.prepare("DELETE FROM task_done WHERE task_id = ? AND user_id = ?").bind(id, user.id).run();
    }
    return json({ task: await loadTaskOut(env, id, user.id) });
  }
  const confirmer = await canConfirm(env, user, task);
  const needs = requiresConfirm(task);
  let next: string;
  if (!done) {
    if (!isTaskParty(user, task) && !confirmer) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
    next = "open";
  } else if (confirmer) {
    next = "done";
  } else if (isExecutorOf(user, task)) {
    next = needs ? "waiting" : "done";
  } else if (task.creator_id === user.id && !needs) {
    next = "done";
  } else {
    return json({ error: "РћС‚РјРµС‚РёС‚СЊ РІС‹РїРѕР»РЅРµРЅРёРµ РјРѕР¶РµС‚ РёСЃРїРѕР»РЅРёС‚РµР»СЊ, Р° РїРѕРґС‚РІРµСЂРґРёС‚СЊ вЂ” РїСЂРѕРІРµСЂСЏСЋС‰РёР№" }, 403);
  }
  await env.DB.prepare("UPDATE tasks SET status = ?, done_at = ? WHERE id = ?")
    .bind(next, next === "done" ? new Date().toISOString() : null, id)
    .run();
  if (next === "waiting" && task.status !== "waiting") await notifyConfirmers(env, task, user.id);
  // Р—Р°РґР°С‡Р°, РєРѕС‚РѕСЂСѓСЋ РЅР°Р·РЅР°С‡РёР» РєРѕРјСЃРѕСЃС‚Р°РІ, РІС‹РїРѕР»РЅРµРЅР° вЂ” СѓРІРµРґРѕРјР»СЏРµРј РІРµСЃСЊ РєРѕРјСЃРѕСЃС‚Р°РІ
  if (next === "done" && task.status !== "done" && task.assigned_by_committee === 1) {
    const committeeIds = (
      await env.DB.prepare(
        `SELECT id FROM users WHERE status = 'approved' AND role IN (${COMMITTEE.map(() => "?").join(",")}) AND id <> ?`,
      )
        .bind(...COMMITTEE, user.id)
        .all<{ id: number }>()
    ).results.map((r) => r.id);
    await notifyUsers(env, committeeIds);
  }
  return json({ task: await loadTaskOut(env, id, user.id) });
}

async function deleteTask(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (task.creator_id !== user.id) return json({ error: "РЈРґР°Р»РёС‚СЊ Р·Р°РґР°С‡Сѓ РјРѕР¶РµС‚ РµС‘ СЃРѕР·РґР°С‚РµР»СЊ" }, 403);
  await env.DB.prepare("DELETE FROM task_reminders WHERE task_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM task_subtasks WHERE task_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM task_comments WHERE task_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM task_history WHERE task_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM task_done WHERE task_id = ?").bind(id).run();
  await env.DB.prepare("DELETE FROM tasks WHERE id = ?").bind(id).run();
  if (task.attachment_id) {
    await env.FILES.delete(`att:${task.attachment_id}`);
    await untrackFile(env, `att:${task.attachment_id}`);
  }
  return json({ ok: true });
}

async function listTaskComments(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const rows = (
    await env.DB.prepare(
      `SELECT c.id, c.body, c.created_at, c.author_id, u.full_name AS author_name
       FROM task_comments c JOIN users u ON u.id = c.author_id WHERE c.task_id = ? ORDER BY c.id LIMIT 300`,
    )
      .bind(id)
      .all()
  ).results;
  return json({ comments: rows });
}

async function addTaskComment(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, id, user.id);
  if (!task || !canSeeTask(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const body = await readJson(request);
  const text = str(body.body, TASK_COMMENT_MAX);
  if (!text) return json({ error: "РќР°РїРёС€РёС‚Рµ РєРѕРјРјРµРЅС‚Р°СЂРёР№" }, 400);
  await env.DB.prepare("INSERT INTO task_comments (task_id, author_id, body) VALUES (?, ?, ?)")
    .bind(id, user.id, text)
    .run();
  // РЈРІРµРґРѕРјР»СЏРµРј РґСЂСѓРіСѓСЋ СЃС‚РѕСЂРѕРЅСѓ: РµСЃР»Рё РїРёС€РµС‚ РёСЃРїРѕР»РЅРёС‚РµР»СЊ вЂ” СЃРѕР·РґР°С‚РµР»СЏ, Рё РЅР°РѕР±РѕСЂРѕС‚
  const other = user.id === task.creator_id ? task.assignee_id : task.creator_id;
  if (other !== user.id) await notifyUsers(env, [other]);
  return json({ ok: true }, 201);
}

// РџРѕРґРїСѓРЅРєС‚С‹: РґРѕР±Р°РІР»СЏС‚СЊ, РѕС‚РјРµС‡Р°С‚СЊ Рё СѓРґР°Р»СЏС‚СЊ РјРѕРіСѓС‚ СЃРѕР·РґР°С‚РµР»СЊ Рё РёСЃРїРѕР»РЅРёС‚РµР»СЊ
async function addSubtask(request: Request, env: Env, taskId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const task = await taskById(env, taskId, user.id);
  if (!task || !canSeeTask(user, task) || !isTaskParty(user, task)) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (isLocked(task)) return json({ error: "Р’С‹РїРѕР»РЅРµРЅРЅСѓСЋ Р·Р°РґР°С‡Сѓ РЅРµР»СЊР·СЏ СЂРµРґР°РєС‚РёСЂРѕРІР°С‚СЊ" }, 403);
  const body = await readJson(request);
  const title = str(body.title, TASK_SUBTASK_MAX);
  if (!title) return json({ error: "РќР°РїРёС€РёС‚Рµ РїСѓРЅРєС‚" }, 400);
  const assigneeId = cleanAssignee(task, body.assignee_id);
  if (assigneeId === "bad") return json({ error: "Исполнитель пункта — из тех, кто добавлен в задачу" }, 400);
  await env.DB.prepare(
    "INSERT INTO task_subtasks (task_id, title, position, importance, assignee_id) VALUES (?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM task_subtasks WHERE task_id = ?), ?, ?)",
  )
    .bind(taskId, title, taskId, cleanImportance(body.importance, 3), assigneeId)
    .run();
  if (assigneeId && assigneeId !== user.id) await notifyUsers(env, [assigneeId]);
  await syncSubtaskStatus(env, taskId);
  await recordHistory(env, taskId, user.id, [{ f: "subtask_add", from: null, to: title }]);
  return json({ task: await loadTaskOut(env, taskId, user.id) }, 201);
}

async function subtaskParent(
  env: Env,
  user: UserRow,
  subId: number,
  forDone = false,
): Promise<{ taskId: number; task: TaskRow; assigneeId: number | null } | null> {
  const sub = await env.DB.prepare("SELECT task_id, assignee_id FROM task_subtasks WHERE id = ?")
    .bind(subId)
    .first<{ task_id: number; assignee_id: number | null }>();
  if (!sub) return null;
  const task = await taskById(env, sub.task_id, user.id);
  if (!task || !canSeeTask(user, task)) return null;
  // РћС‚РјРµС‚РёС‚СЊ РїСѓРЅРєС‚ РјРѕР¶РµС‚ Рё РµРіРѕ РёСЃРїРѕР»РЅРёС‚РµР»СЊ, РґР°Р¶Рµ РµСЃР»Рё РѕРЅ РЅРµ РёСЃРїРѕР»РЅСЏРµС‚ Р·Р°РґР°С‡Сѓ
  if (!isTaskParty(user, task) && !(forDone && sub.assignee_id === user.id)) return null;
  return { taskId: sub.task_id, task, assigneeId: sub.assignee_id };
}

async function updateSubtask(request: Request, env: Env, subId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const onlyDone = body.done !== undefined && body.title === undefined && body.importance === undefined && body.assignee_id === undefined;
  const parent = await subtaskParent(env, user, subId, onlyDone);
  if (!parent) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (isLocked(parent.task)) return json({ error: "Р’С‹РїРѕР»РЅРµРЅРЅСѓСЋ Р·Р°РґР°С‡Сѓ РЅРµР»СЊР·СЏ СЂРµРґР°РєС‚РёСЂРѕРІР°С‚СЊ" }, 403);
  if (body.title !== undefined) {
    const title = str(body.title, TASK_SUBTASK_MAX);
    if (!title) return json({ error: "РќР°РїРёС€РёС‚Рµ РїСѓРЅРєС‚" }, 400);
    const prev = await env.DB.prepare("SELECT title FROM task_subtasks WHERE id = ?").bind(subId).first<{ title: string }>();
    await env.DB.prepare("UPDATE task_subtasks SET title = ? WHERE id = ?").bind(title, subId).run();
    if (prev && prev.title !== title) {
      await recordHistory(env, parent.taskId, user.id, [{ f: "subtask_rename", from: prev.title, to: title }]);
    }
  }
  if (body.importance !== undefined) {
    await env.DB.prepare("UPDATE task_subtasks SET importance = ? WHERE id = ?").bind(cleanImportance(body.importance, 3), subId).run();
  }
  if (body.assignee_id !== undefined) {
    const assigneeId = cleanAssignee(parent.task, body.assignee_id);
    if (assigneeId === "bad") return json({ error: "Исполнитель пункта — из тех, кто добавлен в задачу" }, 400);
    await env.DB.prepare("UPDATE task_subtasks SET assignee_id = ? WHERE id = ?").bind(assigneeId, subId).run();
    if (assigneeId && assigneeId !== parent.assigneeId && assigneeId !== user.id) await notifyUsers(env, [assigneeId]);
  }
  if (body.done !== undefined) {
    await env.DB.prepare("UPDATE task_subtasks SET done = ? WHERE id = ?").bind(body.done === true ? 1 : 0, subId).run();
    await syncSubtaskStatus(env, parent.taskId);
  }
  return json({ task: await loadTaskOut(env, parent.taskId, user.id) });
}

async function deleteSubtask(request: Request, env: Env, subId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const parent = await subtaskParent(env, user, subId);
  if (!parent) return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (isLocked(parent.task)) return json({ error: "Р’С‹РїРѕР»РЅРµРЅРЅСѓСЋ Р·Р°РґР°С‡Сѓ РЅРµР»СЊР·СЏ СЂРµРґР°РєС‚РёСЂРѕРІР°С‚СЊ" }, 403);
  const prev = await env.DB.prepare("SELECT title FROM task_subtasks WHERE id = ?").bind(subId).first<{ title: string }>();
  await env.DB.prepare("DELETE FROM task_subtasks WHERE id = ?").bind(subId).run();
  await syncSubtaskStatus(env, parent.taskId);
  if (prev) await recordHistory(env, parent.taskId, user.id, [{ f: "subtask_remove", from: prev.title, to: null }]);
  return json({ task: await loadTaskOut(env, parent.taskId, user.id) });
}

// ---- Push-СѓРІРµРґРѕРјР»РµРЅРёСЏ (Web Push СЃ РєР»СЋС‡Р°РјРё VAPID). РўРµРєСЃС‚ СЃРѕРѕР±С‰РµРЅРёСЏ РІ push РЅРµ РїРµСЂРµРґР°С‘С‚СЃСЏ. ----
const PUSH_MAX_SENDS = 45; // Workers СЂР°Р·СЂРµС€Р°РµС‚ РѕРіСЂР°РЅРёС‡РµРЅРЅРѕРµ С‡РёСЃР»Рѕ РїРѕРґР·Р°РїСЂРѕСЃРѕРІ РЅР° РѕРґРёРЅ Р·Р°РїСЂРѕСЃ

function b64urlToBytes(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function bytesToB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// Р—Р°РіРѕР»РѕРІРѕРє Authorization РґР»СЏ push-СЃРµСЂРІРёСЃР° Р±СЂР°СѓР·РµСЂР° (JWT, РїРѕРґРїРёСЃР°РЅРЅС‹Р№ РєР»СЋС‡РѕРј VAPID)
async function vapidAuthorization(env: Env, endpoint: string, origin: string): Promise<string | null> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null;
  const pub = b64urlToBytes(env.VAPID_PUBLIC_KEY);
  const key = await crypto.subtle.importKey(
    "jwk",
    {
      kty: "EC",
      crv: "P-256",
      d: env.VAPID_PRIVATE_KEY,
      x: bytesToB64url(pub.slice(1, 33)),
      y: bytesToB64url(pub.slice(33, 65)),
      ext: true,
    },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const enc = new TextEncoder();
  const head = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = bytesToB64url(
    enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: origin })),
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`)),
  );
  return `vapid t=${head}.${body}.${bytesToB64url(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

// ---------- РЁРёС„СЂРѕРІР°РЅРёРµ С‚РµРєСЃС‚Р° push (RFC 8291, aes128gcm) ----------
function b64uDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

async function encryptPushPayload(p256dh: string, auth: string, textValue: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const uaPublic = b64uDecode(p256dh);
  const authSecret = b64uDecode(auth);
  const eph = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const authInfo = concatBytes(encoder.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, shared, authInfo, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, encoder.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, encoder.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plaintext = concatBytes(encoder.encode(textValue), new Uint8Array([2]));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, plaintext));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concatBytes(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

async function sendPush(env: Env, sub: { id: number; endpoint: string; p256dh?: string; auth?: string }, origin: string, payload?: { title: string; body: string }): Promise<void> {
  const auth = await vapidAuthorization(env, sub.endpoint, origin);
  if (!auth) return;
  const headers: Record<string, string> = { TTL: "86400", Urgency: "normal", Authorization: auth };
  let body: Uint8Array | undefined;
  if (payload && sub.p256dh && sub.auth) {
    try {
      body = await encryptPushPayload(sub.p256dh, sub.auth, JSON.stringify(payload));
      headers["Content-Encoding"] = "aes128gcm";
      headers["Content-Type"] = "application/octet-stream";
    } catch (e) {
      console.error("Push encrypt", e);
    }
  }
  let res: Response;
  try {
    res = await fetch(sub.endpoint, { method: "POST", headers, body });
  } catch (e) {
    console.error("Push send", e);
    return;
  }
  // РџРѕРґРїРёСЃРєР° СѓСЃС‚Р°СЂРµР»Р° (Р±СЂР°СѓР·РµСЂ РµС‘ РѕС‚РѕР·РІР°Р») вЂ” СѓРґР°Р»СЏРµРј
  if (res.status === 404 || res.status === 410) {
    await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(sub.id).run();
    return;
  }
  if (!res.ok) console.error("Push send", res.status, await res.text());
}

// РЈРІРµРґРѕРјР»СЏРµРј СѓС‡Р°СЃС‚РЅРёРєРѕРІ С‡Р°С‚Р°, РєСЂРѕРјРµ Р°РІС‚РѕСЂР°. РўРµС…, РєРѕРјСѓ С‡Р°С‚ РЅРµРґРѕСЃС‚СѓРїРµРЅ, РЅРµ С‚СЂРѕРіР°РµРј.
async function notifyChatMembers(request: Request, env: Env, chat: ChatRow, authorId: number): Promise<void> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return;
  const cols = "SELECT s.id, s.endpoint FROM push_subscriptions s JOIN users u ON u.id = s.user_id";
  let stmt;
  if (chat.kind === "general") {
    stmt = env.DB.prepare(`${cols} WHERE u.status = 'approved' AND s.user_id <> ? LIMIT ?`).bind(authorId, PUSH_MAX_SENDS);
  } else if (chat.kind === "committee") {
    stmt = env.DB.prepare(
      `${cols} WHERE u.status = 'approved' AND u.role IN (${COMMITTEE.map(() => "?").join(",")}) AND s.user_id <> ? LIMIT ?`,
    ).bind(...COMMITTEE, authorId, PUSH_MAX_SENDS);
  } else {
    stmt = env.DB.prepare(
      `${cols} JOIN chat_members m ON m.user_id = s.user_id WHERE m.chat_id = ? AND s.user_id <> ? LIMIT ?`,
    ).bind(chat.id, authorId, PUSH_MAX_SENDS);
  }
  const rows = (await stmt.all<{ id: number; endpoint: string }>()).results;
  const origin = new URL(request.url).origin;
  await Promise.allSettled(rows.map((r) => sendPush(env, r, origin)));
}

// РўРµСЃС‚РѕРІРѕРµ СѓРІРµРґРѕРјР»РµРЅРёРµ: РѕС‚РїСЂР°РІР»СЏРµРј РЅР° РІСЃРµ РїРѕРґРїРёСЃРєРё С‚РµРєСѓС‰РµРіРѕ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ
async function pushTest(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    return json({ error: "Push-СѓРІРµРґРѕРјР»РµРЅРёСЏ РЅРµ РЅР°СЃС‚СЂРѕРµРЅС‹ РЅР° СЃРµСЂРІРµСЂРµ" }, 503);
  }
  const subs = (
    await env.DB.prepare("SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? LIMIT 20")
      .bind(user.id)
      .all<{ id: number; endpoint: string }>()
  ).results;
  if (subs.length === 0) return json({ error: "РќРµС‚ РїРѕРґРїРёСЃРєРё: РІРєР»СЋС‡РёС‚Рµ СѓРІРµРґРѕРјР»РµРЅРёСЏ РІ СЌС‚РѕРј Р±СЂР°СѓР·РµСЂРµ" }, 400);
  const origin = new URL(request.url).origin;
  for (const s of subs) await sendPush(env, s, origin, { title: "Р‘РµР»С‹Рµ РќРѕС‡Рё", body: "РџСЂРѕРІРµСЂРєР° СѓРІРµРґРѕРјР»РµРЅРёР№: РІСЃС‘ СЂР°Р±РѕС‚Р°РµС‚" });
  return json({ ok: true, subscriptions: subs.length });
}

async function pushKey(env: Env): Promise<Response> {
  return json({ key: env.VAPID_PUBLIC_KEY ?? null });
}

async function savePushSubscription(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const endpoint = str(body.endpoint, 2000);
  const keys = (body.keys ?? {}) as Record<string, unknown>;
  const p256dh = str(keys.p256dh, 200);
  const auth = str(keys.auth, 200);
  if (!endpoint.startsWith("https://") || !p256dh || !auth) return json({ error: "РќРµРІРµСЂРЅР°СЏ РїРѕРґРїРёСЃРєР°" }, 400);
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
  )
    .bind(user.id, endpoint, p256dh, auth)
    .run();
  return json({ ok: true }, 201);
}

async function removePushSubscription(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  await env.DB.prepare("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?")
    .bind(str(body.endpoint, 2000), user.id)
    .run();
  return json({ ok: true });
}

// РќР°СЃС‚СЂРѕР№РєРё С‡Р°С‚Р°. Р’ РіСЂСѓРїРїРµ РЅР°Р·РІР°РЅРёРµ Рё РѕРїРёСЃР°РЅРёРµ РјРµРЅСЏРµС‚ С‚РѕС‚, РєРѕРјСѓ СЂР°Р·СЂРµС€РµРЅРѕ (СЃРѕР·РґР°С‚РµР»СЊ РёР»Рё РІСЃРµ СѓС‡Р°СЃС‚РЅРёРєРё),
// Р° РїСЂР°РІР° РїСЂРёРіР»Р°С€РµРЅРёСЏ Рё СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёСЏ Р·Р°РґР°С‘С‚ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ. Р’ РѕР±С‰РёС… С‡Р°С‚Р°С… РјРµРЅСЏРµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ.
async function updateChatSettings(request: Request, env: Env, chatId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const chat = await env.DB.prepare(
    "SELECT id, kind, title, description, invite_mode, edit_mode, mention_mode, created_by FROM chats WHERE id = ?",
  )
    .bind(chatId)
    .first<{ id: number; kind: string; title: string; description: string | null; invite_mode: string; edit_mode: string; mention_mode: string; created_by: number | null }>();
  if (!chat) return json({ error: "Р§Р°С‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (chat.kind === "personal" || chat.kind === "favorites") return json({ error: "РЈ СЌС‚РѕРіРѕ С‡Р°С‚Р° РЅРµС‚ РЅР°СЃС‚СЂРѕРµРє" }, 400);

  const isCreator = chat.created_by === user.id;
  if (chat.kind === "group") {
    if (!(await canAccessChat(env, user, { id: chat.id, kind: chat.kind }))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
    if (!(isCreator || chat.edit_mode === "all")) return json({ error: "РњРµРЅСЏС‚СЊ РёРЅС„РѕСЂРјР°С†РёСЋ РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ" }, 403);
  } else if (!(await allowed(env, user, "chats_manage_general"))) {
    return json({ error: "РњРµРЅСЏС‚СЊ РЅР°СЃС‚СЂРѕР№РєРё СЌС‚РѕРіРѕ С‡Р°С‚Р° РјРѕР¶РµС‚ С‚РѕР»СЊРєРѕ РєРѕРјСЃРѕСЃС‚Р°РІ" }, 403);
  }

  const body = await readJson(request);
  // РќР°Р·РІР°РЅРёРµ РјРµРЅСЏРµС‚СЃСЏ РІ РіСЂСѓРїРїРµ Рё РІ РѕР±С‰РёС… С‡Р°С‚Р°С… (РѕР±С‰РёР№, РєРѕРјСЃРѕСЃС‚Р°РІ)
  const titleEditable = chat.kind === "group" || chat.kind === "general" || chat.kind === "committee";
  const title = titleEditable ? str(body.title, 60) || chat.title : chat.title;
  // РџСЂР°РІР°: РІ РіСЂСѓРїРїРµ вЂ” С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ, РІ РѕР±С‰РёС… С‡Р°С‚Р°С… вЂ” РєРѕРјСЃРѕСЃС‚Р°РІ (РїСЂРѕРІРµСЂРµРЅРѕ РІС‹С€Рµ)
  const manager = chat.kind === "group" ? isCreator : true;
  const description = str(body.description, 500) || null;
  // РџСЂР°РІР° РјРµРЅСЏРµС‚ С‚РѕР»СЊРєРѕ СЃРѕР·РґР°С‚РµР»СЊ РіСЂСѓРїРїС‹
  const inviteMode = manager && body.invite_mode === "creator" ? "creator" : manager && body.invite_mode === "all" ? "all" : chat.invite_mode;
  const editMode = manager && body.edit_mode === "creator" ? "creator" : manager && body.edit_mode === "all" ? "all" : chat.edit_mode;

  const mentionMode = manager && body.mention_mode === "creator" ? "creator" : manager && body.mention_mode === "all" ? "all" : chat.mention_mode;

  await env.DB.prepare("UPDATE chats SET title = ?, description = ?, invite_mode = ?, edit_mode = ?, mention_mode = ? WHERE id = ?")
    .bind(title, description, inviteMode, editMode, mentionMode, chatId)
    .run();
  return json({ ok: true });
}

// ---------- Р“Р°Р»РµСЂРµСЏ ----------
// РђР»СЊР±РѕРјС‹ Рё С„РѕС‚РѕРіСЂР°С„РёРё. РњРµС‚Р°РґР°РЅРЅС‹Рµ РІ D1, С„Р°Р№Р»С‹ вЂ” РЅР° РЇРЅРґРµРєСЃ Р”РёСЃРєРµ С‡РµСЂРµР· REST API,
// Р° РїРѕРєР° С‚РѕРєРµРЅ РЅРµ Р·Р°РґР°РЅ вЂ” РІРѕ РІСЃС‚СЂРѕРµРЅРЅРѕРј С…СЂР°РЅРёР»РёС‰Рµ (KV).

const GALLERY_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const GALLERY_MAX_PHOTO = 20 * 1024 * 1024;
const GALLERY_CAPTION_MAX = 500;

const YANDEX_API = "https://cloud-api.yandex.net/v1/disk";
const YANDEX_ROOT = "/Р‘РµР»С‹Рµ РќРѕС‡Рё/Р“Р°Р»РµСЂРµСЏ";

async function canCreateAlbum(env: Env, user: UserRow): Promise<boolean> {
  return allowed(env, user, "album_create");
}

async function canManageAlbum(env: Env, user: UserRow): Promise<boolean> {
  return allowed(env, user, "album_manage");
}

async function canUploadAnywhere(env: Env, user: UserRow): Promise<boolean> {
  return allowed(env, user, "photo_upload_all");
}

async function canDeleteOthers(env: Env, user: UserRow): Promise<boolean> {
  return allowed(env, user, "photo_delete_others");
}

interface AlbumRow {
  id: number;
  title: string;
  description: string;
  cover_photo_id: number | null;
  upload_scope: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
  photos_count: number;
  yandex_folder: string | null;
}

interface PhotoRow {
  id: number;
  album_id: number;
  drive_file_id: string;
  mime: string;
  name: string;
  caption: string;
  added_by: number;
  added_by_name: string;
  created_at: string;
}

// РЇРЅРґРµРєСЃ Р”РёСЃРє: OAuth-С‚РѕРєРµРЅ РїСЂРёР»РѕР¶РµРЅРёСЏ, Р·Р°РґР°С‘С‚СЃСЏ РєРѕРјР°РЅРґРѕР№ wrangler secret put YANDEX_TOKEN
function yandexReady(env: Env): boolean {
  return Boolean(env.YANDEX_TOKEN);
}

function yandexHeaders(env: Env): Record<string, string> {
  return { authorization: `OAuth ${env.YANDEX_TOKEN ?? ""}` };
}

function yandexDiskPath(path: string): string {
  return `disk:${path}`;
}

// РџР°РїРєСѓ РїСЂРёР»РѕР¶РµРЅРёСЏ СЃРѕР·РґР°С‘Рј РїРѕ С‡Р°СЃС‚СЏРј: 409 Р·РЅР°С‡РёС‚, С‡С‚Рѕ РѕРЅР° СѓР¶Рµ РµСЃС‚СЊ
async function yandexEnsureFolder(env: Env): Promise<void> {
  for (const path of ["/Р‘РµР»С‹Рµ РќРѕС‡Рё", YANDEX_ROOT]) {
    const res = await fetch(`${YANDEX_API}/resources?path=${encodeURIComponent(yandexDiskPath(path))}`, {
      method: "PUT",
      headers: yandexHeaders(env),
    });
    if (!res.ok && res.status !== 409) console.error("Yandex folder", res.status, await res.text());
  }
}

// Р—Р°РіСЂСѓР·РєР°: Р±РµСЂС‘Рј СЃСЃС‹Р»РєСѓ РЅР° Р·Р°РіСЂСѓР·РєСѓ Рё РѕС‚РїСЂР°РІР»СЏРµРј С„Р°Р№Р» РїРѕ РЅРµР№
async function yandexPut(env: Env, path: string, mime: string, bytes: ArrayBuffer): Promise<boolean> {
  await yandexEnsureFolder(env);
  const linkRes = await fetch(
    `${YANDEX_API}/resources/upload?path=${encodeURIComponent(yandexDiskPath(path))}&overwrite=true`,
    { headers: yandexHeaders(env) },
  );
  if (!linkRes.ok) {
    console.error("Yandex upload link", linkRes.status, await linkRes.text());
    return false;
  }
  const link = (await linkRes.json()) as { href?: string };
  if (!link.href) return false;
  const put = await fetch(link.href, { method: "PUT", headers: { "content-type": mime }, body: bytes });
  if (!put.ok) {
    console.error("Yandex upload", put.status, await put.text());
    return false;
  }
  return true;
}

// РЎСЃС‹Р»РєР° РЅР° СЃРєР°С‡РёРІР°РЅРёРµ С„Р°Р№Р»Р° (Р¶РёРІС‘С‚ РЅРµРґРѕР»РіРѕ)
async function yandexDownloadHref(env: Env, path: string): Promise<string | null> {
  const res = await fetch(`${YANDEX_API}/resources/download?path=${encodeURIComponent(yandexDiskPath(path))}`, {
    headers: yandexHeaders(env),
  });
  if (!res.ok) {
    console.error("Yandex download link", res.status, await res.text());
    return null;
  }
  const data = (await res.json()) as { href?: string };
  return data.href ?? null;
}

async function yandexDelete(env: Env, path: string): Promise<void> {
  const res = await fetch(
    `${YANDEX_API}/resources?path=${encodeURIComponent(yandexDiskPath(path))}&permanently=true`,
    { method: "DELETE", headers: yandexHeaders(env) },
  );
  if (!res.ok && res.status !== 404) console.error("Yandex delete", res.status, await res.text());
}

// Имя папки альбома: убираем символы, недопустимые в путях Яндекс Диска
function galleryFolderName(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "РђР»СЊР±РѕРј";
}

async function yandexFolderExists(env: Env, path: string): Promise<boolean> {
  const res = await fetch(`${YANDEX_API}/resources?path=${encodeURIComponent(yandexDiskPath(path))}&fields=name`, {
    headers: yandexHeaders(env),
  });
  return res.ok;
}

async function yandexCreateFolder(env: Env, path: string): Promise<boolean> {
  const res = await fetch(`${YANDEX_API}/resources?path=${encodeURIComponent(yandexDiskPath(path))}`, {
    method: "PUT",
    headers: yandexHeaders(env),
  });
  if (!res.ok && res.status !== 409) console.error("Yandex create folder", res.status, await res.text());
  return res.ok || res.status === 409;
}

async function yandexMove(env: Env, from: string, to: string): Promise<boolean> {
  const res = await fetch(
    `${YANDEX_API}/resources/move?from=${encodeURIComponent(yandexDiskPath(from))}&path=${encodeURIComponent(yandexDiskPath(to))}&overwrite=false`,
    { method: "POST", headers: yandexHeaders(env) },
  );
  if (!res.ok) {
    console.error("Yandex move", res.status, await res.text());
    return false;
  }
  return true;
}

// РџР°РїРєР° Р°Р»СЊР±РѕРјР° РЅР° Р”РёСЃРєРµ: РёРјСЏ РєР°Рє Сѓ Р°Р»СЊР±РѕРјР°, СЃРѕР·РґР°С‘Рј РїСЂРё РїРµСЂРІРѕРј РѕР±СЂР°С‰РµРЅРёРё
async function albumFolder(env: Env, album: AlbumRow): Promise<string> {
  if (album.yandex_folder) return album.yandex_folder;
  if (!yandexReady(env)) return YANDEX_ROOT;
  await yandexEnsureFolder(env);
  const base = galleryFolderName(album.title);
  let path = `${YANDEX_ROOT}/${base}`;
  if (await yandexFolderExists(env, path)) path = `${YANDEX_ROOT}/${base} (${album.id})`;
  if (!(await yandexCreateFolder(env, path))) return YANDEX_ROOT;
  await env.DB.prepare("UPDATE albums SET yandex_folder = ? WHERE id = ?").bind(path, album.id).run();
  return path;
}

// РЈРґР°Р»РµРЅРёРµ С„Р°Р№Р»Р° С„РѕС‚Рѕ: РЇРЅРґРµРєСЃ Р”РёСЃРє (yd:) РёР»Рё РІСЃС‚СЂРѕРµРЅРЅРѕРµ С…СЂР°РЅРёР»РёС‰Рµ (kv:)
async function removePhotoFile(env: Env, ref: string): Promise<void> {
  if (ref.startsWith("kv:")) {
    await env.FILES.delete(`gphoto:${ref.slice(3)}`);
    await untrackFile(env, `gphoto:${ref.slice(3)}`);
    return;
  }
  if (ref.startsWith("yd:")) await yandexDelete(env, ref.slice(3));
}

function galleryStorage(env: Env): "yandex" | "kv" {
  return yandexReady(env) ? "yandex" : "kv";
}

// РЎРїРёСЃРѕРє Р°Р»СЊР±РѕРјРѕРІ: РІРёРґСЏС‚ РІСЃРµ РїРѕРґС‚РІРµСЂР¶РґС‘РЅРЅС‹Рµ СѓС‡Р°СЃС‚РЅРёРєРё
async function listAlbums(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const rows = (
    await env.DB.prepare(
      `SELECT a.id, a.title, a.description, a.cover_photo_id, a.upload_scope, a.created_by, a.created_at,
              u.full_name AS created_by_name,
              (SELECT COUNT(*) FROM album_photos p WHERE p.album_id = a.id) AS photos_count
         FROM albums a JOIN users u ON u.id = a.created_by
        ORDER BY a.id DESC`,
    ).all<AlbumRow>()
  ).results;
  const manageAny = await canManageAlbum(env, user);
  const uploadAny = await canUploadAnywhere(env, user);
  const createAny = await canCreateAlbum(env, user);
  return json({
    albums: rows.map((r) => ({
      ...r,
      can_manage: manageAny || r.created_by === user.id,
      can_upload: uploadAny || r.created_by === user.id || r.upload_scope === "all",
    })),
    can_manage: createAny,
    storage: galleryStorage(env),
  });
}

async function albumRow(env: Env, id: number): Promise<AlbumRow | null> {
  return await env.DB.prepare(
    `SELECT a.id, a.title, a.description, a.cover_photo_id, a.upload_scope, a.created_by, a.created_at,
            a.yandex_folder,
            u.full_name AS created_by_name,
            (SELECT COUNT(*) FROM album_photos p WHERE p.album_id = a.id) AS photos_count
       FROM albums a JOIN users u ON u.id = a.created_by WHERE a.id = ?`,
  )
    .bind(id)
    .first<AlbumRow>();
}

async function createAlbum(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  if (!(await canCreateAlbum(env, user))) return json({ error: "РЎРѕР·РґР°РІР°С‚СЊ Р°Р»СЊР±РѕРјС‹ РјРѕР¶РµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ Рё РїСЂРµСЃСЂСѓРє" }, 403);
  const body = await readJson(request);
  const title = str(body.title, 120);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ Р°Р»СЊР±РѕРјР°" }, 400);
  const description = str(body.description, 1000);
  const scope = body.upload_scope === "all" ? "all" : "managers";
  const res = await env.DB.prepare("INSERT INTO albums (title, description, upload_scope, created_by) VALUES (?, ?, ?, ?)")
    .bind(title, description, scope, user.id)
    .run();
  const id = Number(res.meta.last_row_id);
  const created = await albumRow(env, id);
  // РќР° РЇРЅРґРµРєСЃ Р”РёСЃРєРµ СЃСЂР°Р·Сѓ РїРѕСЏРІР»СЏРµС‚СЃСЏ РїР°РїРєР° СЃ РЅР°Р·РІР°РЅРёРµРј Р°Р»СЊР±РѕРјР°
  if (created) await albumFolder(env, created);
  return json({ album: await albumRow(env, id) }, 201);
}

async function getAlbum(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const album = await albumRow(env, id);
  if (!album) return json({ error: "РђР»СЊР±РѕРј РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const photos = (
    await env.DB.prepare(
      `SELECT p.id, p.album_id, p.drive_file_id, p.mime, p.name, p.caption, p.added_by, p.created_at,
              u.full_name AS added_by_name
         FROM album_photos p JOIN users u ON u.id = p.added_by
        WHERE p.album_id = ? ORDER BY p.id`,
    )
      .bind(id)
      .all<PhotoRow>()
  ).results;
  const manageAny = await canManageAlbum(env, user);
  const uploadAny = await canUploadAnywhere(env, user);
  const canManageRow = manageAny || album.created_by === user.id;
  return json({
    album: { ...album, can_manage: canManageRow },
    photos: photos.map((p) => ({
      id: p.id,
      caption: p.caption,
      mime: p.mime,
      name: p.name,
      added_by: p.added_by,
      added_by_name: p.added_by_name,
      created_at: p.created_at,
      can_delete: canManageRow || p.added_by === user.id,
    })),
    can_upload: uploadAny || canManageRow || album.upload_scope === "all",
    storage: galleryStorage(env),
  });
}

async function updateAlbum(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const album = await albumRow(env, id);
  if (!album) return json({ error: "РђР»СЊР±РѕРј РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!((await canManageAlbum(env, user)) || album.created_by === user.id)) {
    return json({ error: "РњРµРЅСЏС‚СЊ Р°Р»СЊР±РѕРј РјРѕР¶РµС‚ СЃРѕР·РґР°С‚РµР»СЊ, РєРѕРјСЃРѕСЃС‚Р°РІ Рё РїСЂРµСЃСЂСѓРє" }, 403);
  }
  const body = await readJson(request);
  const title = body.title === undefined ? album.title : str(body.title, 120);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ Р°Р»СЊР±РѕРјР°" }, 400);
  const description = body.description === undefined ? album.description : str(body.description, 1000);
  const scope = body.upload_scope === undefined ? album.upload_scope : body.upload_scope === "all" ? "all" : "managers";
  await env.DB.prepare("UPDATE albums SET title = ?, description = ?, upload_scope = ? WHERE id = ?")
    .bind(title, description, scope, id)
    .run();
  if (album.yandex_folder && title !== album.title) {
    const base = galleryFolderName(title);
    let target = `${YANDEX_ROOT}/${base}`;
    if (target !== album.yandex_folder) {
      if (await yandexFolderExists(env, target)) target = `${YANDEX_ROOT}/${base} (${id})`;
      if (await yandexMove(env, album.yandex_folder, target)) {
        await env.DB.prepare("UPDATE albums SET yandex_folder = ? WHERE id = ?").bind(target, id).run();
      }
    }
  }
  return json({ album: await albumRow(env, id) });
}

async function deleteAlbum(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const album = await albumRow(env, id);
  if (!album) return json({ error: "РђР»СЊР±РѕРј РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (!((await canManageAlbum(env, user)) || album.created_by === user.id)) {
    return json({ error: "РЈРґР°Р»РёС‚СЊ Р°Р»СЊР±РѕРј РјРѕР¶РµС‚ СЃРѕР·РґР°С‚РµР»СЊ, РєРѕРјСЃРѕСЃС‚Р°РІ Рё РїСЂРµСЃСЂСѓРє" }, 403);
  }
  const photos = (
    await env.DB.prepare("SELECT id, drive_file_id FROM album_photos WHERE album_id = ?")
      .bind(id)
      .all<{ id: number; drive_file_id: string }>()
  ).results;
  for (const p of photos) await removePhotoFile(env, p.drive_file_id);
  if (album.yandex_folder) await yandexDelete(env, album.yandex_folder);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM album_photos WHERE album_id = ?").bind(id),
    env.DB.prepare("DELETE FROM albums WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
}

async function addAlbumPhoto(request: Request, env: Env, albumId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const album = await albumRow(env, albumId);
  if (!album) return json({ error: "РђР»СЊР±РѕРј РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const uploadAny = await canUploadAnywhere(env, user);
  if (!(uploadAny || album.created_by === user.id || album.upload_scope === "all")) {
    return json({ error: "Р’ СЌС‚РѕС‚ Р°Р»СЊР±РѕРј С„РѕС‚Рѕ РґРѕР±Р°РІР»СЏРµС‚ РєРѕРјСЃРѕСЃС‚Р°РІ Рё РїСЂРµСЃСЂСѓРє" }, 403);
  }
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!GALLERY_TYPES.includes(type)) return json({ error: "РњРѕР¶РЅРѕ Р·Р°РіСЂСѓР¶Р°С‚СЊ С‚РѕР»СЊРєРѕ С„РѕС‚Рѕ: jpg, png, webp, gif" }, 400);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return json({ error: "РџСѓСЃС‚РѕР№ С„Р°Р№Р»" }, 400);
  if (bytes.byteLength > GALLERY_MAX_PHOTO) return json({ error: "Р¤РѕС‚Рѕ Р±РѕР»СЊС€Рµ 20 РњР‘" }, 413);
  const name = decodeHeader(request.headers.get("x-file-name"), 200) || `Р¤РѕС‚Рѕ ${Date.now()}`;
  const caption = decodeHeader(request.headers.get("x-caption"), GALLERY_CAPTION_MAX);
  const key = randomToken(12);
  let storageRef: string;
  if (yandexReady(env)) {
    const ext = type === "image/png" ? ".png" : type === "image/webp" ? ".webp" : type === "image/gif" ? ".gif" : ".jpg";
    const folder = await albumFolder(env, album);
    const path = `${folder}/${key}${ext}`;
    if (!(await yandexPut(env, path, type, bytes))) {
      return json({ error: "РЇРЅРґРµРєСЃ Р”РёСЃРє РЅРµ РїСЂРёРЅСЏР» С„Р°Р№Р», РїРѕРїСЂРѕР±СѓР№С‚Рµ РµС‰С‘ СЂР°Р·" }, 502);
    }
    storageRef = `yd:${path}`;
  } else {
    await env.FILES.put(`gphoto:${key}`, bytes, { metadata: { contentType: type, name } });
    await trackFile(env, `gphoto:${key}`, "photo", bytes.byteLength);
    storageRef = `kv:${key}`;
  }
  const res = await env.DB.prepare(
    "INSERT INTO album_photos (album_id, drive_file_id, mime, name, caption, added_by) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(albumId, storageRef, type, name, caption, user.id)
    .run();
  const photoId = Number(res.meta.last_row_id);
  if (album.cover_photo_id === null) {
    await env.DB.prepare("UPDATE albums SET cover_photo_id = ? WHERE id = ?").bind(photoId, albumId).run();
  }
  return json({ photo: { id: photoId, caption } }, 201);
}

// РћС‚РґР°С‡Р° С„РѕС‚Рѕ: РёР· РІСЃС‚СЂРѕРµРЅРЅРѕРіРѕ С…СЂР°РЅРёР»РёС‰Р° РёР»Рё СЃ РЇРЅРґРµРєСЃ Р”РёСЃРєР° С‡РµСЂРµР· СЃРµСЂРІРµСЂ
async function getAlbumPhoto(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT drive_file_id, mime, name FROM album_photos WHERE id = ?")
    .bind(id)
    .first<{ drive_file_id: string; mime: string; name: string }>();
  if (!row) return json({ error: "Р¤РѕС‚Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (row.drive_file_id.startsWith("kv:")) {
    const file = await env.FILES.getWithMetadata<{ contentType: string }>(`gphoto:${row.drive_file_id.slice(3)}`, "arrayBuffer");
    if (!file.value) return json({ error: "Р¤РѕС‚Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
    return new Response(file.value, {
      headers: {
        "content-type": file.metadata?.contentType ?? row.mime,
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
        ...CORS,
      },
    });
  }
  if (row.drive_file_id.startsWith("yd:")) {
    const href = await yandexDownloadHref(env, row.drive_file_id.slice(3));
    if (!href) return json({ error: "РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕР»СѓС‡РёС‚СЊ С„РѕС‚Рѕ СЃ РЇРЅРґРµРєСЃ Р”РёСЃРєР°" }, 502);
    const res = await fetch(href);
    if (!res.ok || !res.body) {
      console.error("Yandex GET", res.status, await res.text());
      return json({ error: "РќРµ СѓРґР°Р»РѕСЃСЊ РѕС‚РєСЂС‹С‚СЊ С„РѕС‚Рѕ" }, 502);
    }
    return new Response(res.body, {
      headers: {
        "content-type": row.mime,
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
        ...CORS,
      },
    });
  }
  return json({ error: "Р¤РѕС‚Рѕ РЅРµРґРѕСЃС‚СѓРїРЅРѕ" }, 404);
}

async function updateAlbumPhoto(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT added_by FROM album_photos WHERE id = ?").bind(id).first<{ added_by: number }>();
  if (!row) return json({ error: "Р¤РѕС‚Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (!((await canDeleteOthers(env, user)) || row.added_by === user.id)) {
    return json({ error: "РњРµРЅСЏС‚СЊ РїРѕРґРїРёСЃСЊ РјРѕР¶РµС‚ Р·Р°РіСЂСѓР·РёРІС€РёР№, РєРѕРјСЃРѕСЃС‚Р°РІ Рё РїСЂРµСЃСЂСѓРє" }, 403);
  }
  const body = await readJson(request);
  const caption = str(body.caption, GALLERY_CAPTION_MAX);
  await env.DB.prepare("UPDATE album_photos SET caption = ? WHERE id = ?").bind(caption, id).run();
  return json({ ok: true });
}

async function deleteAlbumPhoto(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT album_id, drive_file_id, added_by FROM album_photos WHERE id = ?")
    .bind(id)
    .first<{ album_id: number; drive_file_id: string; added_by: number }>();
  if (!row) return json({ error: "Р¤РѕС‚Рѕ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  if (!((await canDeleteOthers(env, user)) || row.added_by === user.id)) {
    return json({ error: "РЈРґР°Р»РёС‚СЊ С„РѕС‚Рѕ РјРѕР¶РµС‚ Р·Р°РіСЂСѓР·РёРІС€РёР№, РєРѕРјСЃРѕСЃС‚Р°РІ Рё РїСЂРµСЃСЂСѓРє" }, 403);
  }
  await removePhotoFile(env, row.drive_file_id);
  await env.DB.prepare("DELETE FROM album_photos WHERE id = ?").bind(id).run();
  // РћР±Р»РѕР¶РєР° Р±С‹Р»Р° СЌС‚Р° С„РѕС‚РѕРіСЂР°С„РёСЏ вЂ” СЃС‚Р°РІРёРј СЃР»РµРґСѓСЋС‰СѓСЋ РїРѕ РїРѕСЂСЏРґРєСѓ
  const album = await env.DB.prepare("SELECT cover_photo_id FROM albums WHERE id = ?").bind(row.album_id).first<{ cover_photo_id: number | null }>();
  if (album?.cover_photo_id === id) {
    const next = await env.DB.prepare("SELECT MIN(id) AS id FROM album_photos WHERE album_id = ?")
      .bind(row.album_id)
      .first<{ id: number | null }>();
    await env.DB.prepare("UPDATE albums SET cover_photo_id = ? WHERE id = ?").bind(next?.id ?? null, row.album_id).run();
  }
  return json({ ok: true });
}

// ---------- РђРґРјРёРЅ-РїР°РЅРµР»СЊ ----------
// РџР°РЅРµР»СЊ РІРёРґРёС‚ С‚РѕР»СЊРєРѕ Р°РєРєР°СѓРЅС‚, СѓРєР°Р·Р°РЅРЅС‹Р№ РІ ADMIN_USER_ID. РџСЂР°РІР° СЂРѕР»РµР№ С…СЂР°РЅСЏС‚СЃСЏ
// РІ role_permissions (0/1) Рё РїСЂРѕРІРµСЂСЏСЋС‚СЃСЏ РЅР° СЃРµСЂРІРµСЂРµ; РїРѕ СѓРјРѕР»С‡Р°РЅРёСЋ вЂ” РєР°Рє СЂР°РЅСЊС€Рµ.

type FeatureId =
  | "important_posts"
  | "music_upload"
  | "album_create"
  | "album_manage"
  | "photo_upload_all"
  | "photo_delete_others"
  | "users_approve"
  | "info_edit"
  | "important_grant"
  | "profile_private"
  | "feed_delete_others"
  | "chats_delete_others"
  | "chats_manage_general"
  | "tasks_assign_others"
  | "tasks_assign_all"
  | "tasks_confirm"
  | "rating_edit"
  | "memories_edit";

interface FeatureDef {
  id: FeatureId;
  title: string;
  defaults: Record<Role, number>;
}

const FEATURES: FeatureDef[] = [
  {
    id: "important_posts",
    title: "Писать в «Важное»",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "music_upload",
    title: "Добавлять и удалять песни",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 1, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "album_create",
    title: "Создавать альбомы",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 1, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "album_manage",
    title: "Менять любые альбомы",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 1, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "photo_upload_all",
    title: "Добавлять фото в любой альбом",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 1, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "photo_delete_others",
    title: "Удалять чужие фото",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 1, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "users_approve",
    title: "Подтверждать заявки",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "info_edit",
    title: "Редактировать документы «Информации»",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "important_grant",
    title: "Выдавать право писать в «Важное»",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "profile_private",
    title: "Видеть закрытые данные профилей",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "feed_delete_others",
    title: "Удалять чужие посты и комментарии",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "chats_delete_others",
    title: "Удалять чужие сообщения в общих чатах",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "chats_manage_general",
    title: "Менять общие чаты: фото, название, закрепление",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "tasks_assign_all",
    title: "Ставить задачи всему отряду",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "tasks_assign_others",
    title: "Назначать задачи другим участникам",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "memories_edit",
    title: "Создавать и редактировать воспоминания",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "rating_edit",
    title: "Создавать и редактировать события статистики",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
  {
    id: "tasks_confirm",
    title: "Подтверждать выполнение задач",
    defaults: { candidate: 0, fighter: 0, master: 1, commissar: 1, commander: 1, press: 0, ex_commander: 0, ex_commissar: 0, ex_master: 0 },
  },
];

function isAdminUser(env: Env, user: UserRow): boolean {
  return Boolean(env.ADMIN_USER_ID) && String(user.id) === env.ADMIN_USER_ID;
}

// РџСЂР°РІРѕ СЂРѕР»Рё РЅР° С„СѓРЅРєС†РёСЋ: Р°РґРјРёРЅ РјРѕР¶РµС‚ РІСЃС‘, РґР°Р»СЊС€Рµ вЂ” РїРµСЂРµРѕРїСЂРµРґРµР»РµРЅРёРµ РёР· Р±Р°Р·С‹ РёР»Рё Р·РЅР°С‡РµРЅРёРµ РїРѕ СѓРјРѕР»С‡Р°РЅРёСЋ
async function allowed(env: Env, user: UserRow, feature: FeatureId): Promise<boolean> {
  if (isAdminUser(env, user)) return true;
  const personal = await env.DB.prepare("SELECT allowed FROM user_permissions WHERE user_id = ? AND feature = ?")
    .bind(user.id, feature)
    .first<{ allowed: number }>();
  if (personal) return personal.allowed === 1;
  const row = await env.DB.prepare("SELECT allowed FROM role_permissions WHERE role = ? AND feature = ?")
    .bind(user.role, feature)
    .first<{ allowed: number }>();
  if (row) return row.allowed === 1;
  const def = FEATURES.find((f) => f.id === feature);
  return (def?.defaults[user.role] ?? 0) === 1;
}

async function logAdmin(env: Env, userId: number, action: string, details: string): Promise<void> {
  await env.DB.prepare("INSERT INTO admin_log (user_id, action, details) VALUES (?, ?, ?)")
    .bind(userId, action, details)
    .run();
}

async function adminUser(request: Request, env: Env): Promise<UserRow | null> {
  const user = await approvedUser(request, env);
  if (!user || !isAdminUser(env, user)) return null;
  return user;
}

async function adminTestUsers(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const rows = (
    await env.DB.prepare("SELECT id, full_name, email, role, status FROM users WHERE hidden = 1 ORDER BY id").all()
  ).results;
  return json({ users: rows });
}

async function adminUserPermissions(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const target = await env.DB.prepare("SELECT id, full_name, role FROM users WHERE id = ?").bind(id).first();
  if (!target) return json({ error: "Участник не найден" }, 404);
  const rows = (await env.DB.prepare("SELECT feature, allowed FROM user_permissions WHERE user_id = ?").bind(id).all<{ feature: string; allowed: number }>()).results;
  const overrides: Record<string, number> = {};
  for (const row of rows) overrides[row.feature] = row.allowed;
  return json({ user: target, features: FEATURES.map((f) => ({ id: f.id, title: f.title })), overrides });
}

async function adminSetUserPermission(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const body = await readJson(request);
  const feature = String(body.feature ?? "");
  if (!FEATURES.some((f) => f.id === feature)) return json({ error: "Неизвестная функция" }, 400);
  if (body.allowed === null || body.allowed === undefined) {
    await env.DB.prepare("DELETE FROM user_permissions WHERE user_id = ? AND feature = ?").bind(id, feature).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO user_permissions (user_id, feature, allowed) VALUES (?, ?, ?) ON CONFLICT(user_id, feature) DO UPDATE SET allowed = excluded.allowed",
    )
      .bind(id, feature, body.allowed ? 1 : 0)
      .run();
  }
  await logAdmin(env, me.id, "permissions", `Личные права ${id}: ${feature}`);
  return json({ ok: true });
}

async function adminPanel(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);

  const users = (
    await env.DB.prepare("SELECT id, email, phone, full_name, role, status, created_at FROM users WHERE hidden = 0 ORDER BY id")
      .all<UserRow>()
  ).results;

  const overrides = (
    await env.DB.prepare("SELECT role, feature, allowed FROM role_permissions").all<{
      role: string;
      feature: string;
      allowed: number;
    }>()
  ).results;

  const matrix: Record<string, Record<string, number>> = {};
  for (const role of ROLES) {
    matrix[role] = {};
    for (const feature of FEATURES) {
      const found = overrides.find((o) => o.role === role && o.feature === feature.id);
      matrix[role][feature.id] = found ? found.allowed : feature.defaults[role];
    }
  }

  const count = async (sql: string): Promise<number> => {
    const row = await env.DB.prepare(sql).first<{ n: number }>();
    return row?.n ?? 0;
  };
  const stats = {
    users: users.length,
    approved: users.filter((u) => u.status === "approved").length,
    pending: users.filter((u) => u.status === "pending").length,
    posts: await count("SELECT COUNT(*) AS n FROM posts"),
    comments: await count("SELECT COUNT(*) AS n FROM comments"),
    messages: await count("SELECT COUNT(*) AS n FROM messages"),
    tasks: await count("SELECT COUNT(*) AS n FROM tasks"),
    albums: await count("SELECT COUNT(*) AS n FROM albums"),
    photos: await count("SELECT COUNT(*) AS n FROM album_photos"),
    songs: await count("SELECT COUNT(*) AS n FROM songs"),
  };

  const log = (
    await env.DB.prepare(
      `SELECT l.id, l.action, l.details, l.created_at, u.full_name AS user_name
         FROM admin_log l JOIN users u ON u.id = l.user_id
        ORDER BY l.id DESC LIMIT 100`,
    ).all<{ id: number; action: string; details: string; created_at: string; user_name: string }>()
  ).results;

  return json({
    users: users.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      full_name: u.full_name,
      role: u.role,
      status: u.status,
      created_at: u.created_at,
      is_admin: isAdminUser(env, u),
    })),
    roles: ROLES,
    features: FEATURES.map((f) => ({ id: f.id, title: f.title })),
    matrix,
    stats,
    log,
    settings: {
      admin_user_id: env.ADMIN_USER_ID ?? "",
      storage: galleryStorage(env),
      push: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
      api: "white-nights-api",
    },
  });
}

async function adminSetRole(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const role = typeof body.role === "string" ? (body.role as Role) : null;
  if (!role || !ROLES.includes(role)) return json({ error: "РќРµРёР·РІРµСЃС‚РЅР°СЏ СЂРѕР»СЊ" }, 400);
  const target = await env.DB.prepare("SELECT id, full_name, role FROM users WHERE id = ?").bind(id).first<{ id: number; full_name: string; role: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, id).run();
  await logAdmin(env, me.id, "role", `${target.full_name}: ${target.role} в†’ ${role}`);
  return json({ ok: true });
}

async function adminSetStatus(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const status = body.status === "approved" ? "approved" : body.status === "rejected" ? "rejected" : null;
  if (!status) return json({ error: "РќРµРІРµСЂРЅС‹Р№ СЃС‚Р°С‚СѓСЃ" }, 400);
  if (id === me.id && status === "rejected") return json({ error: "РќРµР»СЊР·СЏ Р·Р°Р±Р»РѕРєРёСЂРѕРІР°С‚СЊ СЃР°РјРѕРіРѕ СЃРµР±СЏ" }, 400);
  const target = await env.DB.prepare("SELECT id, full_name FROM users WHERE id = ?").bind(id).first<{ id: number; full_name: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await env.DB.prepare("UPDATE users SET status = ? WHERE id = ?").bind(status, id).run();
  await logAdmin(env, me.id, "status", `${target.full_name}: ${status}`);
  return json({ ok: true });
}

// РЎР±СЂРѕСЃ РїР°СЂРѕР»СЏ: РЅРѕРІС‹Р№ РїР°СЂРѕР»СЊ РїРѕРєР°Р·С‹РІР°РµРј РѕРґРёРЅ СЂР°Р·
async function adminResetPassword(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const target = await env.DB.prepare("SELECT id, full_name FROM users WHERE id = ?").bind(id).first<{ id: number; full_name: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const password = randomToken(9);
  const { hash, salt } = await hashPassword(password);
  await env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(hash, salt, id).run();
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  await logAdmin(env, me.id, "password", `${target.full_name}: РїР°СЂРѕР»СЊ СЃР±СЂРѕС€РµРЅ`);
  return json({ ok: true, password });
}

async function adminSetPermission(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const role = typeof body.role === "string" ? (body.role as Role) : null;
  const feature = typeof body.feature === "string" ? body.feature : "";
  if (!role || !ROLES.includes(role)) return json({ error: "РќРµРёР·РІРµСЃС‚РЅР°СЏ СЂРѕР»СЊ" }, 400);
  if (!FEATURES.some((f) => f.id === feature)) return json({ error: "РќРµРёР·РІРµСЃС‚РЅР°СЏ С„СѓРЅРєС†РёСЏ" }, 400);
  const allow = body.allowed === true || body.allowed === 1 ? 1 : 0;
  await env.DB.prepare(
    `INSERT INTO role_permissions (role, feature, allowed) VALUES (?, ?, ?)
     ON CONFLICT(role, feature) DO UPDATE SET allowed = excluded.allowed`,
  )
    .bind(role, feature, allow)
    .run();
  await logAdmin(env, me.id, "permission", `${role} / ${feature} = ${allow}`);
  return json({ ok: true });
}

// ---------- РђРєС‚РёРІРЅРѕСЃС‚СЊ: Р·Р°С…РѕРґС‹, СѓСЃС‚СЂРѕР№СЃС‚РІР°, РІСЂРµРјСЏ ----------
// Р’СЂРµРјСЏ СЃС‡РёС‚Р°РµРј РїРѕ СЃРёРіРЅР°Р»Сѓ РёР· РѕС‚РєСЂС‹С‚РѕР№ РІРєР»Р°РґРєРё СЂР°Р· РІ РјРёРЅСѓС‚Сѓ.
// Р”РµРЅСЊ вЂ” РїРѕ РІСЂРµРјРµРЅРё РўРѕРјСЃРєР° (UTC+7), РЅРµРґРµР»СЏ РЅР°С‡РёРЅР°РµС‚СЃСЏ СЃ РїРѕРЅРµРґРµР»СЊРЅРёРєР°.

const ACTIVITY_PING_MAX = 120;

function tomskDay(offsetMs = 0): string {
  return new Date(Date.now() + 7 * 3600 * 1000 + offsetMs).toISOString().slice(0, 10);
}

function activityWeekStart(): string {
  const now = new Date(Date.now() + 7 * 3600 * 1000);
  const dow = now.getUTCDay(); // 0 вЂ” РІРѕСЃРєСЂРµСЃРµРЅСЊРµ
  const shift = (dow + 6) % 7; // РїРѕРЅРµРґРµР»СЊРЅРёРє = 0
  return new Date(now.getTime() - shift * 86400000).toISOString().slice(0, 10);
}

function deviceLabel(ua: string): string {
  const s = ua.toLowerCase();
  let os = "РґСЂСѓРіР°СЏ";
  if (/iphone|ipod/.test(s)) os = "iOS";
  else if (/ipad/.test(s)) os = "iPadOS";
  else if (/android/.test(s)) os = "Android";
  else if (/windows/.test(s)) os = "Windows";
  else if (/mac os|macintosh/.test(s)) os = "macOS";
  else if (/linux/.test(s)) os = "Linux";
  let type = "РєРѕРјРїСЊСЋС‚РµСЂ";
  if (/ipad|tablet/.test(s) || (/android/.test(s) && !/mobile/.test(s))) type = "РїР»Р°РЅС€РµС‚";
  else if (/iphone|ipod|android|mobile/.test(s)) type = "С‚РµР»РµС„РѕРЅ";
  return `${type} В· ${os}`;
}

async function activityPing(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  let seconds = Number(body.seconds ?? 60);
  if (!Number.isFinite(seconds)) seconds = 60;
  seconds = Math.min(ACTIVITY_PING_MAX, Math.max(1, Math.round(seconds)));
  const day = tomskDay();
  const device = deviceLabel(request.headers.get("user-agent") ?? "");
  await env.DB.prepare(
    `INSERT INTO activity (user_id, day, device, seconds) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, day, device) DO UPDATE SET seconds = seconds + excluded.seconds`,
  )
    .bind(user.id, day, device, seconds)
    .run();
  return json({ ok: true });
}

interface ActivityRange {
  users: number;
  seconds: number;
  byUser: { name: string; n: number }[];
  devices: { name: string; n: number }[];
}

async function activityRange(env: Env, from: string, to: string): Promise<ActivityRange> {
  const users = (await env.DB.prepare("SELECT COUNT(DISTINCT user_id) AS n FROM activity WHERE day BETWEEN ? AND ?").bind(from, to).first<{ n: number }>())?.n ?? 0;
  const seconds = (await env.DB.prepare("SELECT COALESCE(SUM(seconds), 0) AS n FROM activity WHERE day BETWEEN ? AND ?").bind(from, to).first<{ n: number }>())?.n ?? 0;
  const byUser = (
    await env.DB.prepare(
      `SELECT u.full_name AS name, SUM(a.seconds) AS n
         FROM activity a JOIN users u ON u.id = a.user_id
        WHERE a.day BETWEEN ? AND ?
        GROUP BY a.user_id ORDER BY n DESC LIMIT 200`,
    )
      .bind(from, to)
      .all<{ name: string; n: number }>()
  ).results;
  const devices = (
    await env.DB.prepare(
      `SELECT device AS name, COUNT(DISTINCT user_id) AS n
         FROM activity WHERE day BETWEEN ? AND ?
        GROUP BY device ORDER BY n DESC`,
    )
      .bind(from, to)
      .all<{ name: string; n: number }>()
  ).results;
  return { users, seconds, byUser, devices };
}

async function activityDaily(env: Env, days: number): Promise<{ date: string; users: number; seconds: number }[]> {
  const list: string[] = [];
  for (let i = days - 1; i >= 0; i--) list.push(tomskDay(-i * 86400000));
  const rows = (
    await env.DB.prepare(
      `SELECT day, COUNT(DISTINCT user_id) AS users, SUM(seconds) AS seconds
         FROM activity WHERE day >= ? GROUP BY day`,
    )
      .bind(list[0])
      .all<{ day: string; users: number; seconds: number }>()
  ).results;
  const map = new Map(rows.map((r) => [r.day, r]));
  return list.map((date) => ({
    date,
    users: map.get(date)?.users ?? 0,
    seconds: map.get(date)?.seconds ?? 0,
  }));
}

// ---------- РќР°СЃС‚СЂРѕР№РєРё РїСЂРёР»РѕР¶РµРЅРёСЏ ----------
async function appSetting(env: Env, key: string, fallback = ""): Promise<string> {
  const row = await env.DB.prepare("SELECT value FROM app_settings WHERE key = ?").bind(key).first<{ value: string }>();
  return row?.value ?? fallback;
}

async function adminSettings(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const count = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0;
  const last = async (sql: string) => (await env.DB.prepare(sql).first<{ d: string | null }>())?.d ?? null;

  const byRoleRows = (
    await env.DB.prepare("SELECT role, status, COUNT(*) AS n FROM users GROUP BY role, status").all<{
      role: string;
      status: string;
      n: number;
    }>()
  ).results;
  const byRole: Record<string, { approved: number; pending: number; rejected: number }> = {};
  for (const role of ROLES) byRole[role] = { approved: 0, pending: 0, rejected: 0 };
  for (const row of byRoleRows) {
    if (!byRole[row.role]) byRole[row.role] = { approved: 0, pending: 0, rejected: 0 };
    if (row.status === "approved" || row.status === "pending" || row.status === "rejected") {
      byRole[row.role][row.status] = row.n;
    }
  }

  let yandex: { connected: boolean; used?: number; total?: number; error?: string } = { connected: yandexReady(env) };
  if (yandexReady(env)) {
    try {
      const res = await fetch("https://cloud-api.yandex.net/v1/disk/", {
        headers: { authorization: `OAuth ${env.YANDEX_TOKEN ?? ""}` },
      });
      if (res.ok) {
        const d = (await res.json()) as { used_space?: number; total_space?: number };
        yandex = { connected: true, used: d.used_space ?? 0, total: d.total_space ?? 0 };
      } else yandex = { connected: true, error: `Р”РёСЃРє РѕС‚РІРµС‚РёР» ${res.status}` };
    } catch {
      yandex = { connected: true, error: "РќРµС‚ СЃРІСЏР·Рё СЃ РЇРЅРґРµРєСЃРѕРј" };
    }
  }

  let d1: { size: number; reads: number; writes: number } | null = null;
  if (env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_D1_ID) {
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${env.CF_D1_ID}`, {
        headers: { authorization: `Bearer ${env.CF_API_TOKEN}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          result?: { file_size?: number; database_size?: number; read_queries_24h?: number; write_queries_24h?: number };
        };
        const r = data.result;
        if (r) d1 = { size: r.file_size ?? r.database_size ?? 0, reads: r.read_queries_24h ?? 0, writes: r.write_queries_24h ?? 0 };
      } else {
        console.error("D1 info", res.status, await res.text());
      }
    } catch (e) {
      console.error("D1 info", e);
    }
  }

  // Р•СЃР»Рё С‚РѕРєРµРЅР° Cloudflare РЅРµС‚, РїРѕРєР°Р·С‹РІР°РµРј РїРѕСЃР»РµРґРЅРёР№ Р·Р°РјРµСЂ, СЃРґРµР»Р°РЅРЅС‹Р№ Р»РѕРєР°Р»СЊРЅРѕ
  let d1Measure: { size: number; at: string } | null = null;
  const sizeRow = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'd1_size'").first<{ value: string }>();
  const atRow = await env.DB.prepare("SELECT value FROM app_settings WHERE key = 'd1_measured_at'").first<{ value: string }>();
  if (sizeRow) d1Measure = { size: Number(sizeRow.value) || 0, at: atRow?.value ?? "" };

  return json({
    d1,
    d1Measure,
    server: {
      api: "white-nights-api",
      admin_user_id: env.ADMIN_USER_ID ?? "",
      storage: galleryStorage(env),
      push: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
      ably: Boolean(env.ABLY_API_KEY),
      ai: Boolean(env.AI),
      turn: Boolean(env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN),
    },
    counts: {
      users: await count("SELECT COUNT(*) AS n FROM users"),
      kvPhotos: await count("SELECT COUNT(*) AS n FROM album_photos WHERE drive_file_id LIKE 'kv:%'"),
      drivePhotos: await count("SELECT COUNT(*) AS n FROM album_photos WHERE drive_file_id NOT LIKE 'kv:%'"),
      subscriptions: await count("SELECT COUNT(*) AS n FROM push_subscriptions"),
      subscribedUsers: await count("SELECT COUNT(DISTINCT user_id) AS n FROM push_subscriptions"),
      log: await count("SELECT COUNT(*) AS n FROM admin_log"),
      kvFiles: await count("SELECT COUNT(*) AS n FROM storage_files"),
      kvBytes: (await env.DB.prepare("SELECT COALESCE(SUM(bytes), 0) AS n FROM storage_files").first<{ n: number }>())?.n ?? 0,
      aiToday: await count(
        `SELECT COUNT(*) AS n FROM messages WHERE transcript IS NOT NULL AND transcript <> '' AND substr(created_at, 1, 10) = '${tomskDay()}'`,
      ),
    },
    byRole,
    yandex,
    last: {
      user: await last("SELECT MAX(created_at) AS d FROM users"),
      post: await last("SELECT MAX(created_at) AS d FROM posts"),
      message: await last("SELECT MAX(created_at) AS d FROM messages"),
    },
    app: {
      registration_open: (await appSetting(env, "registration_open", "1")) === "1",
    },
  });
}

async function adminSaveSettings(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  if (typeof body.app_version === "string" && /^\d+\.\d+/.test(body.app_version)) {
    await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES ('app_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(body.app_version)
      .run();
    await logAdmin(env, me.id, "settings", `Р’РµСЂСЃРёСЏ СЃР°Р№С‚Р°: ${body.app_version}`);
  }
  if (body.registration_open !== undefined) {
    const value = body.registration_open === true ? "1" : "0";
    await env.DB.prepare(
      "INSERT INTO app_settings (key, value) VALUES ('registration_open', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
      .bind(value)
      .run();
    await logAdmin(env, me.id, "settings", `Р РµРіРёСЃС‚СЂР°С†РёСЏ: ${value === "1" ? "РѕС‚РєСЂС‹С‚Р°" : "Р·Р°РєСЂС‹С‚Р°"}`);
  }
  return json({ ok: true });
}

async function adminCheckYandex(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (!yandexReady(env)) return json({ error: "РўРѕРєРµРЅ РЇРЅРґРµРєСЃ Р”РёСЃРєР° РЅРµ Р·Р°РґР°РЅ" }, 400);
  const res = await fetch("https://cloud-api.yandex.net/v1/disk/", {
    headers: { authorization: `OAuth ${env.YANDEX_TOKEN ?? ""}` },
  });
  if (!res.ok) return json({ error: `Р”РёСЃРє РѕС‚РІРµС‚РёР» ${res.status}` }, 502);
  const d = (await res.json()) as { used_space?: number; total_space?: number };
  return json({ ok: true, used: d.used_space ?? 0, total: d.total_space ?? 0 });
}

// РџРµСЂРµСЃС‡С‘С‚ Р·Р°РЅСЏС‚РѕРіРѕ РјРµСЃС‚Р° РІ KV: РїРµСЂРµС‡РёС‚С‹РІР°РµРј РІСЃРµ РєР»СЋС‡Рё Рё Р·Р°РїРѕРјРёРЅР°РµРј СЂР°Р·РјРµСЂС‹
async function adminRecalcStorage(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("DELETE FROM storage_files").run();
  let cursor: string | undefined;
  let files = 0;
  let total = 0;
  do {
    const page = await env.FILES.list(cursor ? { cursor, limit: 1000 } : { limit: 1000 });
    const rows: { key: string; kind: string; bytes: number }[] = [];
    for (const item of page.keys) {
      const value = await env.FILES.get(item.name, "arrayBuffer");
      const bytes = value ? value.byteLength : 0;
      const kind = item.name.startsWith("gphoto:")
        ? "photo"
        : item.name.startsWith("song:")
          ? "song"
          : item.name.startsWith("att:")
            ? "attachment"
            : "file";
      rows.push({ key: item.name, kind, bytes });
      files++;
      total += bytes;
    }
    for (let i = 0; i < rows.length; i += 40) {
      const chunk = rows.slice(i, i + 40);
      await env.DB.batch(
        chunk.map((r) =>
          env.DB.prepare("INSERT INTO storage_files (key, kind, bytes) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET kind = excluded.kind, bytes = excluded.bytes").bind(r.key, r.kind, r.bytes),
        ),
      );
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  await logAdmin(env, me.id, "storage", `РџРµСЂРµСЃС‡С‘С‚ С…СЂР°РЅРёР»РёС‰Р°: ${files} С„Р°Р№Р»РѕРІ`);
  return json({ ok: true, files, bytes: total });
}

async function adminLogins(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare(
    `SELECT l.id, l.created_at, l.device, u.full_name AS name, u.role
       FROM login_events l JOIN users u ON u.id = l.user_id
      ORDER BY l.id DESC LIMIT 200`,
  ).all();
  return json({ logins: rows.results });
}

async function adminErrors(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare(
    `SELECT e.id, e.message, e.stack, e.url, e.created_at, u.full_name AS name
       FROM client_errors e LEFT JOIN users u ON u.id = e.user_id
      ORDER BY e.id DESC LIMIT 200`,
  ).all();
  return json({ errors: rows.results });
}

async function adminClearErrors(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("DELETE FROM client_errors").run();
  return json({ ok: true });
}

async function clientError(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const message = str(body.message, 1000) || "РћС€РёР±РєР°";
  const stack = str(body.stack, 4000) || null;
  const url = str(body.url, 1000) || null;
  const viewer = await currentUser(request, env);
  await env.DB.prepare("INSERT INTO client_errors (user_id, message, stack, url) VALUES (?, ?, ?, ?)")
    .bind(viewer?.id ?? null, message, stack, url)
    .run();
  return json({ ok: true });
}

async function adminExportUsers(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare(
    `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.status, u.created_at, u.banned_until, u.ban_reason,
            (SELECT MAX(l.created_at) FROM login_events l WHERE l.user_id = u.id) AS last_login
       FROM users u WHERE u.hidden = 0 ORDER BY u.id`,
  ).all<{
    id: number;
    email: string;
    phone: string;
    full_name: string;
    role: string;
    status: string;
    created_at: string;
    banned_until: string | null;
    ban_reason: string | null;
    last_login: string | null;
  }>();

  const roleTitles: Record<string, string> = {
    candidate: "РљР°РЅРґРёРґР°С‚",
    fighter: "Р‘РѕРµС†",
    master: "РњР°СЃС‚РµСЂ",
    commissar: "РљРѕРјРёСЃСЃР°СЂ",
    commander: "РљРѕРјР°РЅРґРёСЂ",
    press: "РџСЂРµСЃСЂСѓРє",
    ex_commander: "Р­РєСЃ-РєРѕРјР°РЅРґРёСЂ",
    ex_commissar: "Р­РєСЃ-РєРѕРјРёСЃСЃР°СЂ",
    ex_master: "Р­РєСЃ-РјР°СЃС‚РµСЂ",
  };
  const statusTitles: Record<string, string> = {
    approved: "РџРѕРґС‚РІРµСЂР¶РґС‘РЅ",
    pending: "Р–РґС‘С‚ РїРѕРґС‚РІРµСЂР¶РґРµРЅРёСЏ",
    rejected: "Р—Р°Р±Р»РѕРєРёСЂРѕРІР°РЅ",
  };
  const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ru-RU") : "");

  const esc = (v: unknown) => {
    const text = String(v ?? "");
    return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ["ID", "ФИО", "Почта", "Телефон", "Роль", "Статус", "Регистрация", "Последний вход", "Бан до", "Причина бана"];
  const lines = [
    header.join(";"),
    ...rows.results.map((u) =>
      [
        u.id,
        u.full_name,
        u.email,
        u.phone,
        roleTitles[u.role] ?? u.role,
        statusTitles[u.status] ?? u.status,
        dateText(u.created_at),
        dateText(u.last_login),
        dateText(u.banned_until),
        u.ban_reason ?? "",
      ]
        .map(esc)
        .join(";"),
    ),
  ];
  return new Response("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="users.csv"',
      ...CORS,
    },
  });
}

async function adminCheckDb(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const started = Date.now();
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
  return json({ ok: true, users: row?.n ?? 0, ms: Date.now() - started });
}

// ---------- РџРѕРґСЂРѕР±РЅР°СЏ СЃС‚Р°С‚РёСЃС‚РёРєР° ----------
interface DayPoint {
  date: string;
  n: number;
}

function lastDays(days: number): string[] {
  const out: string[] = [];
  const now = Date.now();
  for (let i = days - 1; i >= 0; i--) out.push(new Date(now - i * 86400000).toISOString().slice(0, 10));
  return out;
}

async function dailySeries(env: Env, table: string, days: number): Promise<DayPoint[]> {
  const list = lastDays(days);
  const rows = (
    await env.DB.prepare(
      `SELECT substr(created_at, 1, 10) AS d, COUNT(*) AS n FROM ${table} WHERE substr(created_at, 1, 10) >= ? GROUP BY d`,
    )
      .bind(list[0])
      .all<{ d: string; n: number }>()
  ).results;
  const map = new Map(rows.map((r) => [r.d, r.n]));
  return list.map((date) => ({ date, n: map.get(date) ?? 0 }));
}

async function adminStats(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const count = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0;
  const summary = {
    users: await count("SELECT COUNT(*) AS n FROM users"),
    approved: await count("SELECT COUNT(*) AS n FROM users WHERE status = 'approved'"),
    pending: await count("SELECT COUNT(*) AS n FROM users WHERE status = 'pending'"),
    rejected: await count("SELECT COUNT(*) AS n FROM users WHERE status = 'rejected'"),
    posts: await count("SELECT COUNT(*) AS n FROM posts"),
    comments: await count("SELECT COUNT(*) AS n FROM comments"),
    messages: await count("SELECT COUNT(*) AS n FROM messages WHERE deleted = 0"),
    chats: await count("SELECT COUNT(*) AS n FROM chats"),
    tasks: await count("SELECT COUNT(*) AS n FROM tasks"),
    tasksOpen: await count("SELECT COUNT(*) AS n FROM tasks WHERE status = 'open'"),
    tasksWaiting: await count("SELECT COUNT(*) AS n FROM tasks WHERE status = 'waiting'"),
    tasksDone: await count("SELECT COUNT(*) AS n FROM tasks WHERE status = 'done'"),
    albums: await count("SELECT COUNT(*) AS n FROM albums"),
    photos: await count("SELECT COUNT(*) AS n FROM album_photos"),
    songs: await count("SELECT COUNT(*) AS n FROM songs"),
    reactions: await count("SELECT COUNT(*) AS n FROM reactions"),
    votes: await count("SELECT COUNT(*) AS n FROM poll_votes"),
    subtasks: await count("SELECT COUNT(*) AS n FROM task_subtasks"),
    taskComments: await count("SELECT COUNT(*) AS n FROM task_comments"),
    log: await count("SELECT COUNT(*) AS n FROM admin_log"),
  };
  const top = async (sql: string) => (await env.DB.prepare(sql).all<{ name: string; n: number }>()).results;
  const today = tomskDay();
  const weekStart = activityWeekStart();
  const monthStart = `${today.slice(0, 8)}01`;
  const prevFrom = tomskDay(-27 * 86400000);
  const prevTo = tomskDay(-14 * 86400000);
  const prevCount = async (table: string) =>
    (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE substr(created_at, 1, 10) BETWEEN ? AND ?`).bind(prevFrom, prevTo).first<{ n: number }>())?.n ?? 0;
  const prev = {
    users: await prevCount("users"),
    posts: await prevCount("posts"),
    messages: await prevCount("messages"),
    tasks: await prevCount("tasks"),
    photos: await prevCount("album_photos"),
  };
  const activity = {
    today: await activityRange(env, today, today),
    week: await activityRange(env, weekStart, today),
    month: await activityRange(env, monthStart, today),
    daily: await activityDaily(env, 14),
  };
  return json({
    activity,
    prev,
    summary,
    series: {
      users: await dailySeries(env, "users", 14),
      posts: await dailySeries(env, "posts", 14),
      messages: await dailySeries(env, "messages", 14),
      tasks: await dailySeries(env, "tasks", 14),
      photos: await dailySeries(env, "album_photos", 14),
    },
    top: {
      messages: await top(
        "SELECT u.full_name AS name, COUNT(*) AS n FROM messages m JOIN users u ON u.id = m.author_id WHERE m.deleted = 0 GROUP BY m.author_id ORDER BY n DESC LIMIT 5",
      ),
      posts: await top(
        "SELECT u.full_name AS name, COUNT(*) AS n FROM posts p JOIN users u ON u.id = p.author_id GROUP BY p.author_id ORDER BY n DESC LIMIT 5",
      ),
      tasksDone: await top(
        "SELECT u.full_name AS name, COUNT(*) AS n FROM tasks t JOIN users u ON u.id = t.assignee_id WHERE t.status = 'done' GROUP BY t.assignee_id ORDER BY n DESC LIMIT 5",
      ),
      reactions: await top(
        "SELECT emoji AS name, COUNT(*) AS n FROM reactions GROUP BY emoji ORDER BY n DESC LIMIT 20",
      ),
    },
  });
}

// ---------- РњРѕРґРµСЂР°С†РёСЏ, РёРЅСЃС‚СЂСѓРјРµРЅС‚С‹ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР° Рё РєРѕРјСЃРѕСЃС‚Р°РІР° ----------

async function moderator(request: Request, env: Env): Promise<UserRow | null> {
  const user = await approvedUser(request, env);
  if (!user) return null;
  if (isAdminUser(env, user) || isCommittee(user)) return user;
  return (await allowed(env, user, "users_approve")) ? user : null;
}

// РџРѕСЃС‚С‹ РґР»СЏ РјРѕРґРµСЂР°С†РёРё
async function adminPosts(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare(
    `SELECT p.id, p.body, p.section, p.hidden, p.created_at, u.full_name AS author_name
       FROM posts p JOIN users u ON u.id = p.author_id
      ORDER BY p.id DESC LIMIT 100`,
  ).all();
  return json({ posts: rows.results });
}

async function adminHidePost(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const hidden = body.hidden === false ? 0 : 1;
  const res = await env.DB.prepare("UPDATE posts SET hidden = ? WHERE id = ?").bind(hidden, id).run();
  if (!res.meta?.changes) return json({ error: "РџРѕСЃС‚ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await logAdmin(env, me.id, "posts", `РџРѕСЃС‚ ${id}: ${hidden ? "СЃРєСЂС‹С‚" : "РїРѕРєР°Р·Р°РЅ"}`);
  return json({ ok: true });
}

// Р’РѕР№С‚Рё РєР°Рє СѓС‡Р°СЃС‚РЅРёРє
async function adminImpersonate(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (id === me.id) return json({ error: "Р­С‚Рѕ РІР°С€ Р°РєРєР°СѓРЅС‚" }, 400);
  const target = await env.DB.prepare(
    "SELECT id, email, phone, full_name, role, status, created_at FROM users WHERE id = ?",
  )
    .bind(id)
    .first<UserRow & { created_at: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (target.status !== "approved") return json({ error: "РђРєРєР°СѓРЅС‚ РЅРµ РїРѕРґС‚РІРµСЂР¶РґС‘РЅ" }, 400);
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await sha256Hex(token), target.id, expires)
    .run();
  await env.DB.prepare("INSERT INTO impersonation_log (admin_id, user_id) VALUES (?, ?)").bind(me.id, target.id).run();
  await logAdmin(env, me.id, "impersonate", `${target.full_name} (id ${target.id})`);
  return json({ token, user: { ...publicUser(target), is_admin: false, permissions: await userPermissions(env, target) } });
}

// РЁР°Р±Р»РѕРЅС‹ РїСЂР°РІ
async function adminPresets(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare("SELECT id, name, data, created_at FROM permission_presets ORDER BY id DESC").all();
  return json({ presets: rows.results });
}

async function adminSavePreset(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const name = str((await readJson(request)).name, 100);
  if (!name) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ С€Р°Р±Р»РѕРЅР°" }, 400);
  const rows = await env.DB.prepare("SELECT role, feature, allowed FROM role_permissions").all<{ role: string; feature: string; allowed: number }>();
  await env.DB.prepare("INSERT INTO permission_presets (name, data) VALUES (?, ?)").bind(name, JSON.stringify(rows.results)).run();
  await logAdmin(env, me.id, "preset", `РЎРѕС…СЂР°РЅС‘РЅ С€Р°Р±Р»РѕРЅ ${name}`);
  return json({ ok: true });
}

async function adminApplyPreset(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const row = await env.DB.prepare("SELECT name, data FROM permission_presets WHERE id = ?").bind(id).first<{ name: string; data: string }>();
  if (!row) return json({ error: "РЁР°Р±Р»РѕРЅ РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  const list = JSON.parse(row.data) as { role: string; feature: string; allowed: number }[];
  await env.DB.batch(
    list.map((p) =>
      env.DB.prepare(
        "INSERT INTO role_permissions (role, feature, allowed) VALUES (?, ?, ?) ON CONFLICT(role, feature) DO UPDATE SET allowed = excluded.allowed",
      ).bind(p.role, p.feature, p.allowed),
    ),
  );
  await logAdmin(env, me.id, "preset", `РџСЂРёРјРµРЅС‘РЅ С€Р°Р±Р»РѕРЅ ${row.name}`);
  return json({ ok: true });
}

async function adminDeletePreset(request: Request, env: Env, id: number): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("DELETE FROM permission_presets WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

// Р РµР·РµСЂРІРЅР°СЏ РєРѕРїРёСЏ: РІС‹РіСЂСѓР·РєР° РѕСЃРЅРѕРІРЅС‹С… С‚Р°Р±Р»РёС† Рё РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёРµ РЅР°СЃС‚СЂРѕРµРє
async function adminBackup(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const all = async (sql: string) => (await env.DB.prepare(sql).all()).results;
  const data = {
    created_at: new Date().toISOString(),
    users: await all(
      "SELECT id, email, phone, full_name, role, status, created_at, password_hash, password_salt, banned_until, ban_reason FROM users ORDER BY id",
    ),
    posts: await all(
      "SELECT id, author_id, section, body, photo_id, text_position, attachment_id, attachment_name, created_at, hidden FROM posts ORDER BY id",
    ),
    comments: await all("SELECT id, post_id, author_id, body, created_at FROM comments ORDER BY id"),
    tasks: await all(
      "SELECT id, title, description, due_date, importance, creator_id, assignee_id, assigned_by_committee, attachment_id, attachment_name, status, done_at, created_at, for_all, needs_confirm, confirm_condition, assigned_by_admin FROM tasks ORDER BY id",
    ),
    albums: await all("SELECT id, title, description, cover_photo_id, upload_scope, created_by, created_at FROM albums ORDER BY id"),
    photos: await all("SELECT id, album_id, drive_file_id, mime, name, caption, added_by, created_at FROM album_photos ORDER BY id"),
    songs: await all("SELECT id, title, author, content_type, position, uploaded_by, created_at FROM songs ORDER BY position"),
    info: await all("SELECT slug, title, body, sort_order, updated_at, updated_by FROM info_docs ORDER BY slug"),
    settings: await all("SELECT key, value FROM app_settings"),
    permissions: await all("SELECT role, feature, allowed FROM role_permissions"),
  };
  await logAdmin(env, me.id, "backup", "Р’С‹РіСЂСѓР¶РµРЅР° СЂРµР·РµСЂРІРЅР°СЏ РєРѕРїРёСЏ");
  return json(data);
}

async function adminRestore(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  let restored = 0;
  if (Array.isArray(body.settings)) {
    for (const row of body.settings as { key: string; value: string }[]) {
      if (!row?.key) continue;
      await env.DB.prepare(
        "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).bind(row.key, String(row.value ?? "")).run();
      restored++;
    }
  }
  if (Array.isArray(body.permissions)) {
    for (const row of body.permissions as { role: string; feature: string; allowed: number }[]) {
      await env.DB.prepare(
        "INSERT INTO role_permissions (role, feature, allowed) VALUES (?, ?, ?) ON CONFLICT(role, feature) DO UPDATE SET allowed = excluded.allowed",
      ).bind(row.role, row.feature, row.allowed ? 1 : 0).run();
      restored++;
    }
  }
  if (Array.isArray(body.info)) {
    for (const row of body.info as { slug: string; title: string; body: string; sort_order?: number; updated_at?: string; updated_by?: number | null }[]) {
      await env.DB.prepare(
        `INSERT INTO info_docs (slug, title, body, sort_order, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(slug) DO UPDATE SET title = excluded.title, body = excluded.body, sort_order = excluded.sort_order`,
      )
        .bind(row.slug, row.title ?? row.slug, String(row.body ?? ""), row.sort_order ?? 0, row.updated_at ?? new Date().toISOString(), row.updated_by ?? null)
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.users)) {
    for (const u of body.users as Record<string, unknown>[]) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO users (id, email, phone, full_name, role, status, created_at, password_hash, password_salt, banned_until, ban_reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          u.id,
          u.email,
          u.phone,
          u.full_name,
          u.role,
          u.status,
          u.created_at,
          u.password_hash ?? "",
          u.password_salt ?? "",
          u.banned_until ?? null,
          u.ban_reason ?? null,
        )
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.posts)) {
    for (const p of body.posts as Record<string, unknown>[]) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO posts (id, author_id, section, body, photo_id, text_position, attachment_id, attachment_name, created_at, hidden)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(p.id, p.author_id, p.section ?? "posts", p.body ?? "", p.photo_id ?? null, p.text_position ?? "top", p.attachment_id ?? null, p.attachment_name ?? null, p.created_at, p.hidden ?? 0)
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.comments)) {
    for (const c of body.comments as Record<string, unknown>[]) {
      await env.DB.prepare("INSERT OR IGNORE INTO comments (id, post_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(c.id, c.post_id, c.author_id, c.body ?? "", c.created_at)
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.tasks)) {
    for (const t of body.tasks as Record<string, unknown>[]) {
      await env.DB.prepare(
        `INSERT OR IGNORE INTO tasks (id, title, description, due_date, importance, creator_id, assignee_id, assigned_by_committee, attachment_id, attachment_name, status, done_at, created_at, for_all, needs_confirm, confirm_condition, assigned_by_admin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          t.id,
          t.title,
          t.description ?? "",
          t.due_date ?? null,
          t.importance ?? 3,
          t.creator_id,
          t.assignee_id,
          t.assigned_by_committee ?? 0,
          t.attachment_id ?? null,
          t.attachment_name ?? null,
          t.status ?? "open",
          t.done_at ?? null,
          t.created_at,
          t.for_all ?? 0,
          t.needs_confirm ?? 0,
          t.confirm_condition ?? null,
          t.assigned_by_admin ?? 0,
        )
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.albums)) {
    for (const a of body.albums as Record<string, unknown>[]) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO albums (id, title, description, cover_photo_id, upload_scope, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(a.id, a.title, a.description ?? "", a.cover_photo_id ?? null, a.upload_scope ?? "managers", a.created_by, a.created_at)
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.photos)) {
    for (const ph of body.photos as Record<string, unknown>[]) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO album_photos (id, album_id, drive_file_id, mime, name, caption, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(ph.id, ph.album_id, ph.drive_file_id, ph.mime ?? "image/jpeg", ph.name ?? "", ph.caption ?? "", ph.added_by, ph.created_at)
        .run();
      restored++;
    }
  }

  if (Array.isArray(body.songs)) {
    for (const s of body.songs as Record<string, unknown>[]) {
      await env.DB.prepare(
        "INSERT OR IGNORE INTO songs (id, title, author, content_type, position, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(s.id, s.title, s.author ?? "", s.content_type ?? "audio/mpeg", s.position ?? 0, s.uploaded_by ?? null, s.created_at)
        .run();
      restored++;
    }
  }
  await logAdmin(env, me.id, "restore", `Р’РѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРѕ Р·Р°РїРёСЃРµР№: ${restored}`);
  return json({ ok: true, restored });
}

// РџРµСЂРµРёРјРµРЅРѕРІР°РЅРёРµ РїРµСЃРЅРё
async function updateSong(request: Request, env: Env, id: string): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user || !(await allowed(env, user, "music_upload"))) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const title = str(body.title, 200);
  const author = str(body.author, 200);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ" }, 400);
  await env.DB.prepare("UPDATE songs SET title = ?, author = ? WHERE id = ?").bind(title, author, id).run();
  return json({ ok: true });
}

// Р–Р°Р»РѕР±С‹
async function createReport(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const body = await readJson(request);
  const type = body.target_type === "comment" ? "comment" : body.target_type === "message" ? "message" : body.target_type === "photo" ? "photo" : "post";
  const targetId = Number(body.target_id);
  if (!Number.isInteger(targetId) || targetId <= 0) return json({ error: "РќРµРІРµСЂРЅР°СЏ С†РµР»СЊ" }, 400);
  await env.DB.prepare("INSERT INTO reports (target_type, target_id, reporter_id, reason) VALUES (?, ?, ?, ?)")
    .bind(type, targetId, user.id, str(body.reason, 500))
    .run();
  return json({ ok: true });
}

async function committeeReports(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = (
    await env.DB.prepare(
      `SELECT r.id, r.target_type, r.target_id, r.reason, r.status, r.created_at, u.full_name AS reporter
         FROM reports r JOIN users u ON u.id = r.reporter_id
        ORDER BY (r.status = 'open') DESC, r.id DESC LIMIT 100`,
    ).all<{ id: number; target_type: string; target_id: number }>()
  ).results;
  const out = [];
  for (const r of rows) {
    let preview = "";
    try {
      if (r.target_type === "post") {
        const t = await env.DB.prepare("SELECT p.body, u.full_name FROM posts p JOIN users u ON u.id = p.author_id WHERE p.id = ?").bind(r.target_id).first<{ body: string; full_name: string }>();
        if (t) preview = `${t.full_name}: ${(t.body || "(Р±РµР· С‚РµРєСЃС‚Р°)").slice(0, 120)}`;
      } else if (r.target_type === "comment") {
        const t = await env.DB.prepare("SELECT c.body, u.full_name FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = ?").bind(r.target_id).first<{ body: string; full_name: string }>();
        if (t) preview = `${t.full_name}: ${t.body.slice(0, 120)}`;
      } else if (r.target_type === "message") {
        const t = await env.DB.prepare("SELECT m.body, u.full_name FROM messages m JOIN users u ON u.id = m.author_id WHERE m.id = ?").bind(r.target_id).first<{ body: string; full_name: string }>();
        if (t) preview = `${t.full_name}: ${(t.body || "(РІР»РѕР¶РµРЅРёРµ)").slice(0, 120)}`;
      } else if (r.target_type === "photo") {
        const t = await env.DB.prepare("SELECT ph.caption, a.title FROM album_photos ph JOIN albums a ON a.id = ph.album_id WHERE ph.id = ?").bind(r.target_id).first<{ caption: string; title: string }>();
        if (t) preview = `${t.title}: ${(t.caption || "(Р±РµР· РїРѕРґРїРёСЃРё)").slice(0, 120)}`;
      }
    } catch {}
    out.push({ ...r, preview });
  }
  return json({ reports: out });
}

async function deleteModerated(env: Env, type: string, id: number): Promise<void> {
  if (type === "post") {
    await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'post' AND target_id = ?").bind(id).run();
    await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
  } else if (type === "comment") {
    await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'comment' AND target_id = ?").bind(id).run();
    await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  } else if (type === "message") {
    await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'message' AND target_id = ?").bind(id).run();
    await env.DB.prepare("DELETE FROM messages WHERE id = ?").bind(id).run();
    await env.DB.prepare("UPDATE chats SET pinned_message_id = NULL WHERE pinned_message_id = ?").bind(id).run();
  } else if (type === "photo") {
    const row = await env.DB.prepare("SELECT drive_file_id FROM album_photos WHERE id = ?").bind(id).first<{ drive_file_id: string }>();
    if (row?.drive_file_id) {
      await env.DB.prepare("DELETE FROM album_photos WHERE id = ?").bind(id).run();
      await env.DB.prepare("DELETE FROM reactions WHERE target_type = 'photo' AND target_id = ?").bind(id).run();
      try {
        await removePhotoFile(env, row.drive_file_id);
      } catch {
        // С„Р°Р№Р» РјРѕРі Р±С‹С‚СЊ СѓР¶Рµ СѓРґР°Р»С‘РЅ
      }
    }
  }
}

async function resolveReport(request: Request, env: Env, id: number): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const action = body.action === "delete" ? "delete" : "dismiss";
  const row = await env.DB.prepare("SELECT target_type, target_id FROM reports WHERE id = ?")
    .bind(id)
    .first<{ target_type: string; target_id: number }>();
  if (!row) return json({ error: "Р–Р°Р»РѕР±Р° РЅРµ РЅР°Р№РґРµРЅР°" }, 404);
  if (action === "delete") await deleteModerated(env, row.target_type, row.target_id);
  await env.DB.prepare("UPDATE reports SET status = 'resolved', resolved_by = ?, resolved_at = ? WHERE id = ?")
    .bind(me.id, new Date().toISOString(), id)
    .run();
  await logAdmin(env, me.id, "report", `Р–Р°Р»РѕР±Р° ${id}: ${action === "delete" ? "СѓРґР°Р»РµРЅРѕ" : "РѕС‚РєР»РѕРЅРµРЅРѕ"}`);
  return json({ ok: true });
}

// Р‘Р°РЅ РЅР° РІСЂРµРјСЏ
async function committeeBan(request: Request, env: Env, id: number): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  if (id === Number(env.ADMIN_USER_ID)) return json({ error: "РђРґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР° Р·Р°Р±Р°РЅРёС‚СЊ РЅРµР»СЊР·СЏ" }, 403);
  if (id === me.id) return json({ error: "РЎРµР±СЏ Р±Р°РЅРёС‚СЊ РЅРµ РЅСѓР¶РЅРѕ" }, 400);
  const body = await readJson(request);
  const hours = Math.min(24 * 30, Math.max(1, Number(body.hours) || 24));
  const reason = str(body.reason, 300);
  const until = new Date(Date.now() + hours * 3600 * 1000).toISOString();
  const res = await env.DB.prepare("UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?")
    .bind(until, reason, id)
    .run();
  if (!res.meta?.changes) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  await logAdmin(env, me.id, "ban", `id ${id} РґРѕ ${until} (${reason})`);
  return json({ ok: true, until });
}

async function committeeUnban(request: Request, env: Env, id: number): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("UPDATE users SET banned_until = NULL, ban_reason = NULL WHERE id = ?").bind(id).run();
  await logAdmin(env, me.id, "ban", `id ${id}: Р±Р°РЅ СЃРЅСЏС‚`);
  return json({ ok: true });
}

// Р Р°СЃСЃС‹Р»РєР° Рё С€Р°Р±Р»РѕРЅС‹
async function committeeBroadcast(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const title = str(body.title, 200);
  const message = str(body.body, 1000);
  if (!title || !message) return json({ error: "Р—Р°РїРѕР»РЅРёС‚Рµ Р·Р°РіРѕР»РѕРІРѕРє Рё С‚РµРєСЃС‚" }, 400);
  const audience = body.audience === "committee" ? "committee" : ROLES.includes(body.audience as Role) ? (body.audience as string) : "all";
  const ids = (
    await env.DB.prepare(
      audience === "all"
        ? "SELECT id FROM users WHERE status = 'approved'"
        : audience === "committee"
          ? `SELECT id FROM users WHERE status = 'approved' AND role IN (${COMMITTEE.map(() => "?").join(",")})`
          : "SELECT id FROM users WHERE status = 'approved' AND role = ?",
    )
      .bind(...(audience === "all" ? [] : audience === "committee" ? COMMITTEE : [audience]))
      .all<{ id: number }>()
  ).results.map((r) => r.id);
  await env.DB.prepare("INSERT INTO broadcasts (audience, title, body, created_by) VALUES (?, ?, ?, ?)")
    .bind(audience, title, message, me.id)
    .run();
  if (ids.length) await notifyUsers(env, ids, { title, body: message });
  await logAdmin(env, me.id, "broadcast", `${audience}: ${title}`);
  return json({ ok: true, sent: ids.length });
}

async function latestBroadcast(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare(
    `SELECT id, audience, title, body, created_at FROM broadcasts
      WHERE audience = 'all' OR audience = ? OR (? = 'committee' AND audience = 'committee')
      ORDER BY id DESC LIMIT 1`,
  )
    .bind(user.role, isCommittee(user) ? "committee" : "")
    .first();
  return json({ broadcast: row ?? null });
}

async function committeeTemplates(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const row = await env.DB.prepare("SELECT title, body FROM notification_templates WHERE key = 'broadcast'").first();
  return json({ template: row ?? { title: "", body: "" } });
}

async function saveTemplate(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const title = str(body.title, 200);
  const message = str(body.body, 1000);
  await env.DB.prepare(
    "INSERT INTO notification_templates (key, title, body) VALUES ('broadcast', ?, ?) ON CONFLICT(key) DO UPDATE SET title = excluded.title, body = excluded.body",
  )
    .bind(title, message)
    .run();
  return json({ ok: true });
}

// ---------- Р РµР¶РёРј С‚РµСЃС‚РёСЂРѕРІР°РЅРёСЏ: С„Р»Р°РіРё, С‚РµСЃС‚РёСЂРѕРІС‰РёРєРё, РІРµСЂСЃРёРё ----------

type FlagState = "off" | "testing" | "published";

interface ReleaseNote {
  text: string;
  audience: string;
}

// РљР°РєРёРµ С„СѓРЅРєС†РёРё РґРѕСЃС‚СѓРїРЅС‹ СѓС‡Р°СЃС‚РЅРёРєСѓ: РѕРїСѓР±Р»РёРєРѕРІР°РЅРЅС‹Рµ вЂ” РІСЃРµРј, С‚РµСЃС‚РѕРІС‹Рµ вЂ” С‚РѕР»СЊРєРѕ С‚РµСЃС‚РёСЂРѕРІС‰РёРєР°Рј
// ---------- Воспоминания: книга мероприятий ----------
const MEMORY_ROOT = "/Белые Ночи/Воспоминания";
const MEMORY_EMOJIS = ["😍", "🔥", "🎉", "😊", "👍", "❤️", "🤩", "😐"];

async function memoryEditor(request: Request, env: Env): Promise<UserRow | null> {
  const user = await approvedUser(request, env);
  if (!user) return null;
  if (await allowed(env, user, "memories_edit")) return user;
  const row = await env.DB.prepare("SELECT can_edit_memories FROM users WHERE id = ?").bind(user.id).first<{ can_edit_memories: number }>();
  return row?.can_edit_memories ? user : null;
}

async function memoryStyle(env: Env): Promise<Record<string, unknown>> {
  const raw = await appSetting(env, "memory_style", "");
  if (!raw) return { bg: "#f6f1e7", text: "#2b2b2b", font: "Georgia", accent: "#f0c96a" };
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function memorySpreads(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "Нужен вход" }, 401);
  const rows = (
    await env.DB.prepare(
      `SELECT s.id, s.event_id, s.data, s.created_at, e.date, e.title
         FROM memory_spreads s JOIN rating_events e ON e.id = s.event_id
        ORDER BY e.date, e.id`,
    ).all<{ id: number; event_id: number; data: string; created_at: string; date: string; title: string }>()
  ).results;
  const ratings = (
    await env.DB.prepare("SELECT event_id, score, emoji FROM memory_ratings").all<{ event_id: number; score: number; emoji: string }>()
  ).results;
  const out = rows.map((r, i) => {
    const list = ratings.filter((x) => x.event_id === r.event_id);
    const avg = list.length ? list.reduce((sum, x) => sum + x.score, 0) / list.length : null;
    const counts = new Map<string, number>();
    for (const x of list) counts.set(x.emoji, (counts.get(x.emoji) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return {
      id: r.id,
      event_id: r.event_id,
      date: r.date,
      title: r.title,
      page: 3 + i * 2,
      avg: avg === null ? null : Math.round(avg * 10) / 10,
      top_emoji: top,
      votes: list.length,
    };
  });
  const fonts = (await env.DB.prepare("SELECT name, ref, mime FROM memory_fonts ORDER BY name").all()).results;
  const templates = (await env.DB.prepare("SELECT id, name, data FROM memory_templates ORDER BY id DESC").all()).results;
  const editor = await memoryEditor(request, env);
  let cover: unknown = null;
  try {
    cover = JSON.parse(await appSetting(env, "memory_cover", "null"));
  } catch {
    cover = null;
  }
  return json({ spreads: out, style: await memoryStyle(env), fonts, templates, cover, can_edit: Boolean(editor) });
}

async function memoryEventList(request: Request, env: Env): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const rows = (
    await env.DB.prepare(
      `SELECT e.id, e.date, e.title,
              (SELECT COUNT(*) FROM memory_spreads s WHERE s.event_id = e.id) AS spread
         FROM rating_events e ORDER BY e.date DESC`,
    ).all()
  ).results;
  return json({ events: rows });
}

async function memoryCreateSpread(request: Request, env: Env): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const body = await readJson(request);
  const eventId = Number(body.event_id);
  const event = await env.DB.prepare("SELECT id, date, title FROM rating_events WHERE id = ?").bind(eventId).first<{ id: number; date: string; title: string }>();
  if (!event) return json({ error: "Мероприятие не найдено" }, 404);
  const exists = await env.DB.prepare("SELECT id FROM memory_spreads WHERE event_id = ?").bind(eventId).first();
  let id: number;
  if (exists) {
    id = (exists as { id: number }).id;
  } else {
    const res = await env.DB.prepare("INSERT INTO memory_spreads (event_id, data, created_by) VALUES (?, '{}', ?)").bind(eventId, me.id).run();
    id = Number(res.meta.last_row_id);
    const attendees = (
      await env.DB.prepare("SELECT user_id FROM rating_entries WHERE event_id = ? AND attendance IN ('present','late')").bind(eventId).all<{ user_id: number }>()
    ).results.map((r) => r.user_id);
    if (attendees.length) await notifyUsers(env, attendees, { title: "Новое воспоминание", body: `${event.title}: откройте раздел «Воспоминание»` });
  }
  return json({ id });
}

async function memoryGetSpread(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "Нужен вход" }, 401);
  const row = await env.DB.prepare(
    `SELECT s.id, s.data, s.event_id, e.date, e.title
       FROM memory_spreads s JOIN rating_events e ON e.id = s.event_id WHERE s.id = ?`,
  )
    .bind(id)
    .first();
  if (!row) return json({ error: "Разворот не найден" }, 404);
  const editor = await memoryEditor(request, env);
  return json({ spread: row, can_edit: Boolean(editor) });
}

async function memorySaveSpread(request: Request, env: Env, id: number): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const raw = await request.text();
  if (raw.length > 2_000_000) return json({ error: "Слишком большой разворот" }, 413);
  try {
    JSON.parse(raw);
  } catch {
    return json({ error: "Неверные данные" }, 400);
  }
  await env.DB.prepare("UPDATE memory_spreads SET data = ?, updated_at = ? WHERE id = ?").bind(raw, new Date().toISOString(), id).run();
  return json({ ok: true });
}

async function memoryDeleteSpread(request: Request, env: Env, id: number): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const row = await env.DB.prepare("SELECT event_id FROM memory_spreads WHERE id = ?").bind(id).first<{ event_id: number }>();
  if (row) {
    await env.DB.prepare("DELETE FROM memory_spreads WHERE id = ?").bind(id).run();
    await memoryDeleteFolder(env, row.event_id);
  }
  return json({ ok: true });
}

async function memoryDeleteFolder(env: Env, eventId: number): Promise<void> {
  const path = `${MEMORY_ROOT}/${eventId}`;
  await fetch(`${YANDEX_API}/resources?path=${encodeURIComponent(yandexDiskPath(path))}&permanently=true`, {
    method: "DELETE",
    headers: yandexHeaders(env),
  }).catch(() => undefined);
}

async function memoryMkdir(env: Env, path: string): Promise<void> {
  await fetch(`${YANDEX_API}/resources?path=${encodeURIComponent(yandexDiskPath(path))}`, {
    method: "PUT",
    headers: yandexHeaders(env),
  }).catch(() => undefined);
}

async function memoryUpload(request: Request, env: Env): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const name = (url.searchParams.get("name") ?? "file").replace(/[^\w.\-]+/g, "_").slice(0, 80);
  const spreadId = Number(url.searchParams.get("spread_id") ?? 0);
  const mime = (request.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim();
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) return json({ error: "Пустой файл" }, 400);

  if (kind === "font") {
    if (!/font|woff|ttf|otf/i.test(mime)) return json({ error: "Нужен файл шрифта" }, 400);
    await memoryMkdir(env, MEMORY_ROOT);
    await memoryMkdir(env, `${MEMORY_ROOT}/Шрифты`);
    const path = `${MEMORY_ROOT}/Шрифты/${Date.now()}_${name}`;
    if (!(await yandexPut(env, path, mime, bytes))) return json({ error: "Не удалось сохранить шрифт" }, 502);
    await env.DB.prepare("INSERT OR REPLACE INTO memory_fonts (name, ref, mime) VALUES (?, ?, ?)").bind(name, path, mime).run();
    return json({ ok: true, name, ref: path });
  }

  if (!spreadId) return json({ error: "Не указан разворот" }, 400);
  const spread = await env.DB.prepare("SELECT event_id FROM memory_spreads WHERE id = ?").bind(spreadId).first<{ event_id: number }>();
  if (!spread) return json({ error: "Разворот не найден" }, 404);
  const ext = (name.match(/\.[A-Za-z0-9]+$/)?.[0] ?? ".bin").toLowerCase();
  await memoryMkdir(env, MEMORY_ROOT);
  await memoryMkdir(env, `${MEMORY_ROOT}/${spread.event_id}`);
  const path = `${MEMORY_ROOT}/${spread.event_id}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
  if (!(await yandexPut(env, path, mime, bytes))) return json({ error: "Не удалось сохранить файл" }, 502);
  return json({ ok: true, ref: path, mime });
}

async function memoryFile(request: Request, env: Env): Promise<Response> {
  let user = await approvedUser(request, env);
  if (!user) {
    const token = new URL(request.url).searchParams.get("token") ?? "";
    if (token) {
      const row = await env.DB.prepare(
        "SELECT u.id, u.email, u.phone, u.full_name, u.role, u.status, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
      )
        .bind(await sha256Hex(token), new Date().toISOString())
        .first();
      user = (row as typeof user) ?? null;
    }
  }
  if (!user) return json({ error: "Нужен вход" }, 401);
  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!path.startsWith(MEMORY_ROOT)) return json({ error: "Неверный путь" }, 400);
  const href = await yandexDownloadHref(env, path);
  if (!href) return json({ error: "Не найдено" }, 404);
  const res = await fetch(href);
  if (!res.ok) return json({ error: "Не удалось скачать" }, 502);
  const ext = path.slice(path.lastIndexOf(".")).toLowerCase();
  const type = ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".woff2" ? "font/woff2" : ext === ".woff" ? "font/woff" : ext === ".ttf" ? "font/ttf" : ext === ".otf" ? "font/otf" : "application/octet-stream";
  return new Response(res.body, { headers: { "content-type": type, "cache-control": "private, max-age=86400", ...CORS } });
}

async function memorySaveStyle(request: Request, env: Env): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const body = await readJson(request);
  if (body.style && typeof body.style === "object") {
    await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES ('memory_style', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify(body.style)).run();
  }
  if (body.cover && typeof body.cover === "object") {
    await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES ('memory_cover', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(JSON.stringify(body.cover)).run();
  }
  if (body.template && typeof body.template === "object" && body.template.name) {
    await env.DB.prepare("INSERT INTO memory_templates (name, data) VALUES (?, ?)").bind(String(body.template.name).slice(0, 100), JSON.stringify(body.template)).run();
  }
  return json({ ok: true });
}

async function memoryDeleteTemplate(request: Request, env: Env, id: number): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  await env.DB.prepare("DELETE FROM memory_templates WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function memoryRate(request: Request, env: Env, eventId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "Нужен вход" }, 401);
  const attended = await env.DB.prepare("SELECT 1 AS ok FROM rating_entries WHERE event_id = ? AND user_id = ? AND attendance IN ('present','late')")
    .bind(eventId, user.id)
    .first();
  if (!attended) return json({ error: "Вы не были на этом мероприятии" }, 403);
  const body = await readJson(request);
  const score = Math.max(1, Math.min(10, Number(body.score) || 0));
  const emoji = MEMORY_EMOJIS.includes(String(body.emoji)) ? String(body.emoji) : MEMORY_EMOJIS[0];
  if (!score) return json({ error: "Поставьте оценку от 1 до 10" }, 400);
  await env.DB.prepare(
    `INSERT INTO memory_ratings (event_id, user_id, score, emoji, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(event_id, user_id) DO UPDATE SET score = excluded.score, emoji = excluded.emoji, updated_at = excluded.updated_at`,
  )
    .bind(eventId, user.id, score, emoji, new Date().toISOString())
    .run();
  return json({ ok: true });
}

async function memoryPending(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "Нужен вход" }, 401);
  const rows = (
    await env.DB.prepare(
      `SELECT e.id, e.date, e.title FROM rating_events e JOIN rating_entries en ON en.event_id = e.id
        WHERE en.user_id = ? AND en.attendance IN ('present','late')
          AND NOT EXISTS (SELECT 1 FROM memory_ratings r WHERE r.event_id = e.id AND r.user_id = ?)
        ORDER BY e.date DESC`,
    )
      .bind(user.id, user.id)
      .all()
  ).results;
  return json({ events: rows });
}

async function memoryRatingsList(request: Request, env: Env, eventId: number): Promise<Response> {
  const me = await memoryEditor(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const rows = (
    await env.DB.prepare(
      `SELECT r.score, r.emoji, r.updated_at, u.full_name FROM memory_ratings r JOIN users u ON u.id = r.user_id
        WHERE r.event_id = ? ORDER BY r.updated_at DESC`,
    )
      .bind(eventId)
      .all()
  ).results;
  return json({ ratings: rows, emojis: MEMORY_EMOJIS });
}

async function memoryEditors(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const rows = (await env.DB.prepare("SELECT id, full_name, can_edit_memories FROM users WHERE status = 'approved' ORDER BY full_name").all()).results;
  return json({ users: rows });
}

async function memorySetEditor(request: Request, env: Env, id: number): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "Нет доступа" }, 403);
  const body = await readJson(request);
  await env.DB.prepare("UPDATE users SET can_edit_memories = ? WHERE id = ?").bind(body.allow === true ? 1 : 0, id).run();
  return json({ ok: true });
}

async function viewerFlags(env: Env, user: UserRow): Promise<Record<string, string>> {
  const rows = (await env.DB.prepare("SELECT id, state FROM feature_flags").all<{ id: string; state: FlagState }>()).results;
  const out: Record<string, string> = {};
  for (const flag of rows) {
    if (isAdminUser(env, user)) {
      out[flag.id] = flag.state;
      continue;
    }
    if (flag.state === "published") {
      out[flag.id] = flag.state;
      continue;
    }
    if (flag.state === "testing") {
      const tester = await env.DB.prepare("SELECT 1 AS ok FROM flag_testers WHERE flag_id = ? AND user_id = ?")
        .bind(flag.id, user.id)
        .first();
      if (tester) out[flag.id] = flag.state;
    }
  }
  return out;
}

async function currentVersion(env: Env): Promise<string> {
  return appSetting(env, "app_version", "0.6.5");
}

async function nextVersion(env: Env): Promise<string> {
  const cur = await currentVersion(env);
  const m = cur.match(/^(\d+)\.(\d+)/);
  if (!m) return "0.8";
  let major = Number(m[1]);
  let minor = Number(m[2]) + 1;
  if (minor >= 10) {
    major += 1;
    minor = 0;
  }
  return `${major}.${minor}`;
}

async function adminFlags(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const flags = (await env.DB.prepare("SELECT id, title, state, created_at FROM feature_flags ORDER BY created_at, id").all()).results;
  const testers = (await env.DB.prepare("SELECT flag_id, user_id FROM flag_testers").all<{ flag_id: string; user_id: number }>()).results;
  return json({ flags, testers, version: await currentVersion(env) });
}

async function adminCreateFlag(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const id = str(body.id, 60).replace(/[^a-z0-9_]/gi, "_").toLowerCase();
  const title = str(body.title, 120);
  if (!id || !title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РєРѕРґ Рё РЅР°Р·РІР°РЅРёРµ" }, 400);
  const exists = await env.DB.prepare("SELECT 1 AS ok FROM feature_flags WHERE id = ?").bind(id).first();
  if (exists) return json({ error: "РўР°РєРѕР№ РєРѕРґ СѓР¶Рµ РµСЃС‚СЊ" }, 409);
  await env.DB.prepare("INSERT INTO feature_flags (id, title, state) VALUES (?, ?, 'off')").bind(id, title).run();
  await logAdmin(env, me.id, "flag", `РЎРѕР·РґР°РЅ С„Р»Р°Рі ${id}`);
  return json({ ok: true });
}

async function adminSetFlag(request: Request, env: Env, id: string): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const state = (await readJson(request)).state as FlagState;
  if (!["off", "testing", "published"].includes(state)) return json({ error: "РќРµРІРµСЂРЅРѕРµ СЃРѕСЃС‚РѕСЏРЅРёРµ" }, 400);
  const res = await env.DB.prepare("UPDATE feature_flags SET state = ? WHERE id = ?").bind(state, id).run();
  if (!res.meta?.changes) return json({ error: "Р¤Р»Р°Рі РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  await logAdmin(env, me.id, "flag", `${id}: ${state}`);
  return json({ ok: true });
}

async function adminSetTester(request: Request, env: Env, id: string): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const userId = Number(body.user_id);
  if (!Number.isInteger(userId) || userId <= 0) return json({ error: "РќРµРІРµСЂРЅС‹Р№ СѓС‡Р°СЃС‚РЅРёРє" }, 400);
  if (body.enabled === false) {
    await env.DB.prepare("DELETE FROM flag_testers WHERE flag_id = ? AND user_id = ?").bind(id, userId).run();
  } else {
    await env.DB.prepare("INSERT OR IGNORE INTO flag_testers (flag_id, user_id) VALUES (?, ?)").bind(id, userId).run();
  }
  return json({ ok: true });
}

async function adminPublishRelease(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const title = str(body.title, 200);
  const notes = Array.isArray(body.notes) ? (body.notes as ReleaseNote[]).map((n) => ({ text: str(n.text, 300), audience: str(n.audience, 40) || "all" })).filter((n) => n.text) : [];
  const flagIds = Array.isArray(body.flag_ids) ? (body.flag_ids as string[]).filter((x) => typeof x === "string") : [];
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ Р·Р°РіРѕР»РѕРІРѕРє РІРµСЂСЃРёРё" }, 400);
  if (notes.length === 0) return json({ error: "Р”РѕР±Р°РІСЊС‚Рµ С…РѕС‚СЏ Р±С‹ РѕРґРёРЅ РїСѓРЅРєС‚ В«Р§С‚Рѕ РЅРѕРІРѕРіРѕВ»" }, 400);
  const version = str(body.version, 20) || (await nextVersion(env));
  for (const flagId of flagIds) {
    await env.DB.prepare("UPDATE feature_flags SET state = 'published' WHERE id = ?").bind(flagId).run();
  }
  await env.DB.prepare("INSERT INTO releases (version, title, notes, flags) VALUES (?, ?, ?, ?)")
    .bind(version, title, JSON.stringify(notes), JSON.stringify(flagIds))
    .run();
  await env.DB.prepare("INSERT INTO app_settings (key, value) VALUES ('app_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(version)
    .run();
  await logAdmin(env, me.id, "release", `${version}: ${title}`);
  return json({ ok: true, version });
}

async function adminReleases(request: Request, env: Env): Promise<Response> {
  const me = await adminUser(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = await env.DB.prepare("SELECT id, version, title, notes, flags, created_at FROM releases ORDER BY id DESC LIMIT 100").all();
  return json({ releases: rows.results });
}

async function releaseByVersion(request: Request, env: Env, version: string): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "Нужен вход" }, 401);
  const row = await env.DB.prepare("SELECT id, version, title, notes, created_at FROM releases WHERE version = ? ORDER BY id DESC LIMIT 1")
    .bind(version)
    .first<{ id: number; version: string; title: string; notes: string; created_at: string }>();
  if (!row) return json({ release: null });
  let notes: ReleaseNote[] = [];
  try {
    notes = JSON.parse(row.notes) as ReleaseNote[];
  } catch {
    notes = [];
  }
  const visible = notes.filter((n) => {
    if (!n.audience || n.audience === "all") return true;
    if (n.audience === "committee") return isCommittee(user);
    return n.audience === user.role;
  });
  return json({ release: { id: row.id, version: row.version, title: row.title, created_at: row.created_at, notes: visible } });
}

async function latestRelease(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const row = await env.DB.prepare("SELECT id, version, title, notes, created_at FROM releases ORDER BY id DESC LIMIT 1").first<{
    id: number;
    version: string;
    title: string;
    notes: string;
    created_at: string;
  }>();
  if (!row) return json({ release: null });
  const seen = await env.DB.prepare("SELECT 1 AS ok FROM release_seen WHERE user_id = ? AND release_id = ?").bind(user.id, row.id).first();
  if (seen) return json({ release: null });
  let notes: ReleaseNote[] = [];
  try {
    notes = JSON.parse(row.notes) as ReleaseNote[];
  } catch {
    notes = [];
  }
  const visible = notes.filter((n) => {
    if (!n.audience || n.audience === "all") return true;
    if (n.audience === "committee") return isCommittee(user);
    return n.audience === user.role;
  });
  if (visible.length === 0) return json({ release: null });
  return json({ release: { id: row.id, version: row.version, title: row.title, created_at: row.created_at, notes: visible } });
}

async function markReleaseSeen(request: Request, env: Env, id: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  await env.DB.prepare("INSERT OR IGNORE INTO release_seen (user_id, release_id) VALUES (?, ?)").bind(user.id, id).run();
  return json({ ok: true });
}

async function myFlags(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  return json({ flags: await viewerFlags(env, user) });
}

// ---------- РЎС‚Р°С‚РёСЃС‚РёРєР° РѕС‚СЂСЏРґР°: СЃРѕР±С‹С‚РёСЏ Рё Р±Р°Р»Р»С‹ ----------

interface RatingWeights {
  present: number;
  late: number;
  excused: number;
  absent: number;
  activity: number;
  help: number;
  rules: number;
  communication: number;
}

const DEFAULT_WEIGHTS: RatingWeights = {
  present: 2,
  late: 1,
  excused: 0,
  absent: -1,
  activity: 1,
  help: 1,
  rules: 1,
  communication: 1,
};

function ratingScore(entry: { attendance: string; activity: number; help: number; rules: number; communication: number }, w: RatingWeights): number {
  const att = entry.attendance === "late" ? w.late : entry.attendance === "excused" ? w.excused : entry.attendance === "absent" ? w.absent : w.present;
  const score = att + entry.activity * w.activity + entry.help * w.help + entry.rules * w.rules + entry.communication * w.communication;
  // РњР°РєСЃРёРјСѓРј Р·Р° РѕРґРЅРѕ СЃРѕР±С‹С‚РёРµ вЂ” 10 Р±Р°Р»Р»РѕРІ, РѕС‚СЂРёС†Р°С‚РµР»СЊРЅС‹Рµ Р·РЅР°С‡РµРЅРёСЏ СЂР°Р·СЂРµС€РµРЅС‹
  return Math.min(10, Math.round(score * 10) / 10);
}

function ratingRange(mode: string, year: number, month: number, quarter: number): { from: string; to: string; startMonth: number; endMonth: number } {
  const y = String(year);
  if (mode === "month") {
    const m = Math.min(12, Math.max(1, month));
    const from = `${y}-${String(m).padStart(2, "0")}-01`;
    const to = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
    return { from, to, startMonth: m, endMonth: m };
  }
  if (mode === "quarter") {
    const q = Math.min(3, Math.max(1, quarter));
    const start = (q - 1) * 4 + 1;
    const end = start + 3;
    const from = `${y}-${String(start).padStart(2, "0")}-01`;
    const to = new Date(Date.UTC(year, end, 0)).toISOString().slice(0, 10);
    return { from, to, startMonth: start, endMonth: end };
  }
  return { from: `${y}-01-01`, to: `${y}-12-31`, startMonth: 1, endMonth: 12 };
}

async function getRating(request: Request, env: Env): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "quarter" ? "quarter" : url.searchParams.get("mode") === "year" ? "year" : "month";
  const year = Number(url.searchParams.get("year")) || new Date().getFullYear();
  const month = Number(url.searchParams.get("month")) || new Date().getMonth() + 1;
  const quarter = Number(url.searchParams.get("quarter")) || 1;
  const range = ratingRange(mode, year, month, quarter);
  const weights = DEFAULT_WEIGHTS;

  const rows = (
    await env.DB.prepare(
      `SELECT e.user_id, e.attendance, e.activity, e.help, e.rules, e.communication, ev.date, u.full_name, u.role
         FROM rating_entries e
         JOIN rating_events ev ON ev.id = e.event_id
         JOIN users u ON u.id = e.user_id
        WHERE ev.date BETWEEN ? AND ?
        ORDER BY ev.date`,
    )
      .bind(range.from, range.to)
      .all<{
        user_id: number;
        attendance: string;
        activity: number;
        help: number;
        rules: number;
        communication: number;
        date: string;
        full_name: string;
        role: string;
      }>()
  ).results;

  const byUser = new Map<number, {
    user_id: number;
    name: string;
    role: string;
    points: number;
    events: number;
    present: number;
    late: number;
    excused: number;
    absent: number;
  }>();
  let total = 0;
  const monthly = Array.from({ length: 12 }, () => 0);
  for (const row of rows) {
    const points = ratingScore(row, weights);
    total += points;
    const m = Number(row.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthly[m] += points;
    const item = byUser.get(row.user_id) ?? {
      user_id: row.user_id,
      name: row.full_name,
      role: row.role,
      points: 0,
      events: 0,
      present: 0,
      late: 0,
      excused: 0,
      absent: 0,
    };
    item.points += points;
    item.events += 1;
    if (row.attendance === "late") item.late += 1;
    else if (row.attendance === "excused") item.excused += 1;
    else if (row.attendance === "absent") item.absent += 1;
    else item.present += 1;
    byUser.set(row.user_id, item);
  }

  const rating = [...byUser.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  const eventsCount = (
    await env.DB.prepare("SELECT COUNT(*) AS n FROM rating_events WHERE date BETWEEN ? AND ?")
      .bind(range.from, range.to)
      .first<{ n: number }>()
  )?.n ?? 0;
  const attended = rows.filter((r) => r.attendance !== "absent").length;
  const attendancePct = rows.length ? Math.round((attended / rows.length) * 100) : 0;

  return json({
    mode,
    year,
    month,
    quarter,
    from: range.from,
    to: range.to,
    total: Math.round(total * 10) / 10,
    events: eventsCount,
    attendance_pct: attendancePct,
    best: rating.slice(0, 3).map((r) => ({ name: r.name, points: r.points })),
    rating: rating.map((r) => ({ ...r, points: Math.round(r.points * 10) / 10 })),
    monthly: monthly.map((v) => Math.round(v * 10) / 10),
  });
}

async function getRatingUser(request: Request, env: Env, userId: number): Promise<Response> {
  const user = await approvedUser(request, env);
  if (!user) return json({ error: "РќСѓР¶РµРЅ РІС…РѕРґ" }, 401);
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "quarter" ? "quarter" : url.searchParams.get("mode") === "year" ? "year" : "month";
  const year = Number(url.searchParams.get("year")) || new Date().getFullYear();
  const month = Number(url.searchParams.get("month")) || new Date().getMonth() + 1;
  const quarter = Number(url.searchParams.get("quarter")) || 1;
  const range = ratingRange(mode, year, month, quarter);
  const weights = DEFAULT_WEIGHTS;

  const target = await env.DB.prepare("SELECT id, full_name, role FROM users WHERE id = ? AND status = 'approved'")
    .bind(userId)
    .first<{ id: number; full_name: string; role: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);

  const rows = (
    await env.DB.prepare(
      `SELECT ev.date, ev.title, e.attendance, e.activity, e.help, e.rules, e.communication
         FROM rating_entries e JOIN rating_events ev ON ev.id = e.event_id
        WHERE e.user_id = ? AND ev.date BETWEEN ? AND ?
        ORDER BY ev.date DESC`,
    )
      .bind(userId, range.from, range.to)
      .all<{ date: string; title: string; attendance: string; activity: number; help: number; rules: number; communication: number }>()
  ).results;

  const monthly = Array.from({ length: 12 }, () => 0);
  const counts = { present: 0, late: 0, excused: 0, absent: 0 };
  const sums = { activity: 0, help: 0, rules: 0, communication: 0 };
  let total = 0;
  const list = rows.map((row) => {
    const points = ratingScore(row, weights);
    total += points;
    const m = Number(row.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) monthly[m] += points;
    if (row.attendance === "late") counts.late++;
    else if (row.attendance === "excused") counts.excused++;
    else if (row.attendance === "absent") counts.absent++;
    else counts.present++;
    sums.activity += row.activity;
    sums.help += row.help;
    sums.rules += row.rules;
    sums.communication += row.communication;
    return {
      date: row.date,
      title: row.title,
      attendance: row.attendance,
      activity: row.activity,
      help: row.help,
      rules: row.rules,
      communication: row.communication,
      points: Math.round(points * 10) / 10,
    };
  });

  const all = (
    await env.DB.prepare(
      `SELECT e.user_id, e.attendance, e.activity, e.help, e.rules, e.communication
         FROM rating_entries e JOIN rating_events ev ON ev.id = e.event_id
        WHERE ev.date BETWEEN ? AND ?`,
    )
      .bind(range.from, range.to)
      .all<{ user_id: number; attendance: string; activity: number; help: number; rules: number; communication: number }>()
  ).results;
  const totals = new Map<number, number>();
  for (const row of all) totals.set(row.user_id, (totals.get(row.user_id) ?? 0) + ratingScore(row, weights));
  const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const rank = sorted.findIndex(([id]) => id === userId) + 1;
  const attended = rows.filter((r) => r.attendance !== "absent").length;

  return json({
    user: { id: target.id, name: target.full_name, role: target.role },
    mode,
    year,
    month,
    quarter,
    from: range.from,
    to: range.to,
    total: Math.round(total * 10) / 10,
    events: rows.length,
    rank,
    participants: sorted.length,
    attendance_pct: rows.length ? Math.round((attended / rows.length) * 100) : 0,
    counts,
    sums,
    monthly: monthly.map((v) => Math.round(v * 10) / 10),
    list,
  });
}

async function getRatingEvent(request: Request, env: Env, id: number): Promise<Response> {
  const me = await ratingEditor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const event = await env.DB.prepare("SELECT id, date, title FROM rating_events WHERE id = ?").bind(id).first();
  if (!event) return json({ error: "РЎРѕР±С‹С‚РёРµ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  const entries = (
    await env.DB.prepare(
      "SELECT user_id, attendance, activity, help, rules, communication FROM rating_entries WHERE event_id = ?",
    )
      .bind(id)
      .all()
  ).results;
  return json({ event: { ...event, entries } });
}

async function updateRatingEvent(request: Request, env: Env, id: number): Promise<Response> {
  const me = await ratingEditor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const date = str(body.date, 10);
  const title = str(body.title, 200);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: "РЈРєР°Р¶РёС‚Рµ РґР°С‚Сѓ" }, 400);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ СЃРѕР±С‹С‚РёСЏ" }, 400);
  const exists = await env.DB.prepare("SELECT 1 AS ok FROM rating_events WHERE id = ?").bind(id).first();
  if (!exists) return json({ error: "РЎРѕР±С‹С‚РёРµ РЅРµ РЅР°Р№РґРµРЅРѕ" }, 404);
  await env.DB.prepare("UPDATE rating_events SET date = ?, title = ? WHERE id = ?").bind(date, title, id).run();
  await env.DB.prepare("DELETE FROM rating_entries WHERE event_id = ?").bind(id).run();
  const entries = Array.isArray(body.entries) ? (body.entries as Record<string, unknown>[]) : [];
  const attendanceOk = ["present", "late", "excused", "absent"];
  for (const entry of entries) {
    const userId = Number(entry.user_id);
    if (!Number.isInteger(userId) || userId <= 0) continue;
    const attendance = attendanceOk.includes(String(entry.attendance)) ? String(entry.attendance) : "present";
    const num = (v: unknown) => Math.max(-10, Math.min(10, Number(v) || 0));
    await env.DB.prepare(
      `INSERT OR REPLACE INTO rating_entries (event_id, user_id, attendance, activity, help, rules, communication)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, userId, attendance, num(entry.activity), num(entry.help), num(entry.rules), num(entry.communication))
      .run();
  }
  await logAdmin(env, me.id, "rating", `Изменено событие ${id}: ${date} ${title}`);
  return json({ ok: true, id });
}

async function listRatingEvents(request: Request, env: Env): Promise<Response> {
  const me = await ratingEditor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = (
    await env.DB.prepare(
      `SELECT ev.id, ev.date, ev.title, COUNT(e.id) AS entries
         FROM rating_events ev LEFT JOIN rating_entries e ON e.event_id = ev.id
        GROUP BY ev.id ORDER BY ev.date DESC, ev.id DESC LIMIT 60`,
    ).all()
  ).results;
  return json({ events: rows });
}

async function saveRatingEvent(request: Request, env: Env): Promise<Response> {
  const me = await ratingEditor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const date = str(body.date, 10);
  const title = str(body.title, 200);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: "РЈРєР°Р¶РёС‚Рµ РґР°С‚Сѓ" }, 400);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РІР°РЅРёРµ СЃРѕР±С‹С‚РёСЏ" }, 400);
  const entries = Array.isArray(body.entries) ? (body.entries as Record<string, unknown>[]) : [];
  if (entries.length === 0) return json({ error: "РћС‚РјРµС‚СЊС‚Рµ С…РѕС‚СЏ Р±С‹ РѕРґРЅРѕРіРѕ СѓС‡Р°СЃС‚РЅРёРєР°" }, 400);
  const res = await env.DB.prepare("INSERT INTO rating_events (date, title, created_by) VALUES (?, ?, ?)")
    .bind(date, title, me.id)
    .run();
  const eventId = Number(res.meta.last_row_id);
  const attendanceOk = ["present", "late", "excused", "absent"];
  for (const entry of entries) {
    const userId = Number(entry.user_id);
    if (!Number.isInteger(userId) || userId <= 0) continue;
    const attendance = attendanceOk.includes(String(entry.attendance)) ? String(entry.attendance) : "present";
    const num = (v: unknown) => Math.max(-10, Math.min(10, Number(v) || 0));
    await env.DB.prepare(
      `INSERT OR REPLACE INTO rating_entries (event_id, user_id, attendance, activity, help, rules, communication)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(eventId, userId, attendance, num(entry.activity), num(entry.help), num(entry.rules), num(entry.communication))
      .run();
  }
  await logAdmin(env, me.id, "rating", `${date}: ${title} (${entries.length})`);
  return json({ ok: true, id: eventId });
}

async function deleteRatingEvent(request: Request, env: Env, id: number): Promise<Response> {
  const me = await ratingEditor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("DELETE FROM rating_entries WHERE event_id = ?").bind(id).run();
  const spread = await env.DB.prepare("SELECT id FROM memory_spreads WHERE event_id = ?").bind(id).first<{ id: number }>();
  if (spread) {
    await env.DB.prepare("DELETE FROM memory_spreads WHERE id = ?").bind(spread.id).run();
    await memoryDeleteFolder(env, id);
  }
  await env.DB.prepare("DELETE FROM rating_events WHERE id = ?").bind(id).run();
  await logAdmin(env, me.id, "rating", `РЈРґР°Р»РµРЅРѕ СЃРѕР±С‹С‚РёРµ ${id}`);
  return json({ ok: true });
}

// ---------- РљР°Р·РЅР° РѕС‚СЂСЏРґР° ----------
async function ratingEditor(request: Request, env: Env): Promise<UserRow | null> {
  const user = await approvedUser(request, env);
  if (!user) return null;
  return (await allowed(env, user, "rating_edit")) ? user : null;
}

async function listTreasury(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = (
    await env.DB.prepare(
      `SELECT t.id, t.date, t.type, t.amount, t.title, t.comment, t.created_at, u.full_name AS author
         FROM treasury_ops t JOIN users u ON u.id = t.created_by
        ORDER BY t.date DESC, t.id DESC LIMIT 200`,
    ).all()
  ).results;
  let income = 0;
  let expense = 0;
  let debt = 0;
  let paid = 0;
  for (const row of rows as { type: string; amount: number }[]) {
    if (row.type === "income") income += row.amount;
    else if (row.type === "expense") expense += row.amount;
    else if (row.type === "debt") debt += row.amount;
    else if (row.type === "paid") {
      paid += row.amount;
      // РћС‚РґР°РЅРЅС‹Рµ РґРѕР»РіРё СЃС‡РёС‚Р°СЋС‚СЃСЏ СЂР°СЃС…РѕРґРѕРј
      expense += row.amount;
    }
  }
  return json({ ops: rows, income, expense, balance: income - expense, debt, paid, owed: debt - paid });
}

async function addTreasury(request: Request, env: Env): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const type = ["expense", "debt", "paid"].includes(String(body.type)) ? String(body.type) : "income";
  const amount = Math.round(Number(body.amount) * 100) / 100;
  const title = str(body.title, 200);
  const comment = str(body.comment, 500);
  const date = str(body.date, 10) || new Date().toISOString().slice(0, 10);
  if (!Number.isFinite(amount) || amount <= 0) return json({ error: "РЈРєР°Р¶РёС‚Рµ СЃСѓРјРјСѓ Р±РѕР»СЊС€Рµ РЅСѓР»СЏ" }, 400);
  if (!title) return json({ error: "РЈРєР°Р¶РёС‚Рµ РЅР°Р·РЅР°С‡РµРЅРёРµ" }, 400);
  await env.DB.prepare(
    "INSERT INTO treasury_ops (date, type, amount, title, comment, created_by) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(date, type, amount, title, comment, me.id)
    .run();
  await logAdmin(env, me.id, "treasury", `${type} ${amount}: ${title}`);
  return json({ ok: true });
}

async function deleteTreasury(request: Request, env: Env, id: number): Promise<Response> {
  const me = await moderator(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  await env.DB.prepare("DELETE FROM treasury_ops WHERE id = ?").bind(id).run();
  await logAdmin(env, me.id, "treasury", `РЈРґР°Р»РµРЅР° РѕРїРµСЂР°С†РёСЏ ${id}`);
  return json({ ok: true });
}

async function publicVersion(env: Env): Promise<Response> {
  return json({ version: await appSetting(env, "app_version", "0.6.5") });
}


// ---------- РЈС‡Р°СЃС‚РЅРёРєРё Рё СЂРѕР»Рё (РєРѕРјСЃРѕСЃС‚Р°РІ) ----------
// РўРѕС‚ Р¶Рµ СЃРїРёСЃРѕРє, С‡С‚Рѕ РІ Р°РґРјРёРЅ-РїР°РЅРµР»Рё: РґРѕСЃС‚СѓРїРµРЅ РєРѕРјСЃРѕСЃС‚Р°РІСѓ СЃ РїСЂР°РІРѕРј В«РџРѕРґС‚РІРµСЂР¶РґР°С‚СЊ Р·Р°СЏРІРєРёВ».

async function committeeActor(request: Request, env: Env): Promise<UserRow | null> {
  const user = await approvedUser(request, env);
  if (!user) return null;
  if (isAdminUser(env, user)) return user;
  return (await allowed(env, user, "users_approve")) ? user : null;
}

async function committeeBadge(request: Request, env: Env): Promise<Response> {
  const me = await committeeActor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE status = 'pending'").first<{ n: number }>();
  return json({ pending: row?.n ?? 0 });
}

async function committeeUsers(request: Request, env: Env): Promise<Response> {
  const me = await committeeActor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const rows = (
    await env.DB.prepare("SELECT id, email, phone, full_name, role, status, created_at, banned_until, ban_reason FROM users WHERE hidden = 0 ORDER BY id").all<UserRow>()
  ).results;
  return json({
    users: rows.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      full_name: u.full_name,
      role: u.role,
      status: u.status,
      created_at: u.created_at,
      is_admin: isAdminUser(env, u),
      banned_until: u.banned_until ?? null,
      ban_reason: u.ban_reason ?? null,
    })),
    roles: ROLES,
  });
}

async function committeeSetRole(request: Request, env: Env, id: number): Promise<Response> {
  const me = await committeeActor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const role = typeof body.role === "string" ? (body.role as Role) : null;
  if (!role || !ROLES.includes(role)) return json({ error: "РќРµРёР·РІРµСЃС‚РЅР°СЏ СЂРѕР»СЊ" }, 400);
  const target = await env.DB.prepare("SELECT id, full_name, role FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; full_name: string; role: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (target.id === me.id) return json({ error: "РЎРІРѕСЋ СЂРѕР»СЊ РјРµРЅСЏС‚СЊ РЅРµР»СЊР·СЏ" }, 403);
  if (target.id === Number(env.ADMIN_USER_ID)) return json({ error: "РђРєРєР°СѓРЅС‚ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР° РјРµРЅСЏС‚СЊ РЅРµР»СЊР·СЏ" }, 403);
  const seniorAllowed = isAdminUser(env, me) || me.role === "commander" || me.role === "commissar";
  if (SENIOR_ROLES.includes(role) && !seniorAllowed) {
    return json({ error: "РќР°Р·РЅР°С‡Р°С‚СЊ СЌС‚Сѓ СЂРѕР»СЊ РјРѕРіСѓС‚ С‚РѕР»СЊРєРѕ РєРѕРјР°РЅРґРёСЂ РёР»Рё РєРѕРјРёСЃСЃР°СЂ" }, 403);
  }
  await env.DB.prepare("UPDATE users SET role = ? WHERE id = ?").bind(role, id).run();
  await logAdmin(env, me.id, "role", `${target.full_name}: ${target.role} в†’ ${role}`);
  return json({ ok: true });
}

async function committeeSetStatus(request: Request, env: Env, id: number): Promise<Response> {
  const me = await committeeActor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const body = await readJson(request);
  const status = body.status === "approved" ? "approved" : body.status === "rejected" ? "rejected" : null;
  if (!status) return json({ error: "РќРµРІРµСЂРЅС‹Р№ СЃС‚Р°С‚СѓСЃ" }, 400);
  const target = await env.DB.prepare("SELECT id, full_name FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; full_name: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (target.id === me.id) return json({ error: "РќРµР»СЊР·СЏ Р·Р°Р±Р»РѕРєРёСЂРѕРІР°С‚СЊ СЃР°РјРѕРіРѕ СЃРµР±СЏ" }, 400);
  if (target.id === Number(env.ADMIN_USER_ID)) return json({ error: "РђРєРєР°СѓРЅС‚ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР° РјРµРЅСЏС‚СЊ РЅРµР»СЊР·СЏ" }, 403);
  await env.DB.prepare("UPDATE users SET status = ? WHERE id = ?").bind(status, id).run();
  await logAdmin(env, me.id, "status", `${target.full_name}: ${status}`);
  return json({ ok: true });
}

async function committeeResetPassword(request: Request, env: Env, id: number): Promise<Response> {
  const me = await committeeActor(request, env);
  if (!me) return json({ error: "РќРµС‚ РґРѕСЃС‚СѓРїР°" }, 403);
  const target = await env.DB.prepare("SELECT id, full_name FROM users WHERE id = ?")
    .bind(id)
    .first<{ id: number; full_name: string }>();
  if (!target) return json({ error: "РЈС‡Р°СЃС‚РЅРёРє РЅРµ РЅР°Р№РґРµРЅ" }, 404);
  if (target.id === Number(env.ADMIN_USER_ID) && target.id !== me.id) {
    return json({ error: "РџР°СЂРѕР»СЊ Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂР° РјРѕР¶РµС‚ СЃР±СЂРѕСЃРёС‚СЊ С‚РѕР»СЊРєРѕ РѕРЅ СЃР°Рј" }, 403);
  }
  const password = randomToken(9);
  const { hash, salt } = await hashPassword(password);
  await env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?").bind(hash, salt, id).run();
  await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(id).run();
  await logAdmin(env, me.id, "password", `${target.full_name}: РїР°СЂРѕР»СЊ СЃР±СЂРѕС€РµРЅ`);
  return json({ ok: true, password });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    try {
      if (method === "POST" && path === "/api/register") return await register(request, env);
      if (method === "POST" && path === "/api/login") return await login(request, env);
      if (method === "POST" && path === "/api/logout") return await logout(request, env);
      if (method === "GET" && path === "/api/me") return await me(request, env);
      if (method === "GET" && path === "/api/admin/pending") return await listPending(request, env);

      if (method === "GET" && path === "/api/profiles") return await listProfiles(request, env);
      if (method === "PUT" && path === "/api/profiles/me") return await updateMyProfile(request, env);
      if (method === "PUT" && path === "/api/profiles/me/private") return await updateMyPrivate(request, env);
      const usernameMatch = path.match(/^\/api\/profiles\/by-username\/([^/]+)$/);
      if (method === "GET" && usernameMatch) return await getProfileByUsername(request, env, decodeURIComponent(usernameMatch[1]));
      const profileMatch = path.match(/^\/api\/profiles\/(\d+)(\/private)?$/);
      if (method === "GET" && profileMatch) {
        const id = Number(profileMatch[1]);
        return profileMatch[2]
          ? await getPrivateProfile(request, env, id)
          : await getProfile(request, env, id);
      }

      if (method === "GET" && path === "/api/ably/token") return await ablyToken(request, env);
      if (method === "GET" && path === "/api/chats") return await listChats(request, env);
      if (method === "POST" && path === "/api/chats") return await createChat(request, env);
      const chatMessagesMatch = path.match(/^\/api\/chats\/(\d+)\/messages$/);
      if (chatMessagesMatch && method === "GET") return await listMessages(request, env, Number(chatMessagesMatch[1]), url);
      if (chatMessagesMatch && method === "POST") return await sendMessage(request, env, Number(chatMessagesMatch[1]), ctx);
      const chatCanvasMatch = path.match(/^\/api\/chats\/(\d+)\/canvases$/);
      if (chatCanvasMatch && method === "POST") return await createCanvas(request, env, Number(chatCanvasMatch[1]));
      const canvasMatch = path.match(/^\/api\/canvases\/(\d+)$/);
      if (canvasMatch && method === "GET") return await getCanvas(request, env, Number(canvasMatch[1]));
      if (method === "GET" && path === "/api/calls/ice") return await callIce(request, env);
      const chatCallMatch = path.match(/^\/api\/chats\/(\d+)\/calls$/);
      if (chatCallMatch && method === "POST") return await startCall(request, env, Number(chatCallMatch[1]));
      const callActionMatch = path.match(/^\/api\/calls\/(\d+)\/(join|leave|signal|ping)$/);
      if (callActionMatch && method === "POST") {
        const cid = Number(callActionMatch[1]);
        if (callActionMatch[2] === "join") return await joinCall(request, env, cid);
        if (callActionMatch[2] === "leave") return await leaveCall(request, env, cid);
        if (callActionMatch[2] === "ping") return await pingCall(request, env, cid);
        return await signalCall(request, env, cid);
      }
      const canvasHistoryMatch = path.match(/^\/api\/canvases\/(\d+)\/history$/);
      if (canvasHistoryMatch && method === "GET") return await canvasHistory(request, env, Number(canvasHistoryMatch[1]));
      const canvasStrokeMatch = path.match(/^\/api\/canvases\/(\d+)\/strokes$/);
      if (canvasStrokeMatch && method === "POST") return await addStroke(request, env, Number(canvasStrokeMatch[1]));
      if (canvasStrokeMatch && method === "DELETE") return await clearCanvas(request, env, Number(canvasStrokeMatch[1]));
      const chatMediaMatch = path.match(/^\/api\/chats\/(\d+)\/media$/);
      if (chatMediaMatch && method === "GET") return await chatMedia(request, env, Number(chatMediaMatch[1]), url);
      const chatSearchMatch = path.match(/^\/api\/chats\/(\d+)\/search$/);
      if (chatSearchMatch && method === "GET") return await searchMessages(request, env, Number(chatSearchMatch[1]), url);
      const chatMembersMatch = path.match(/^\/api\/chats\/(\d+)\/members$/);
      if (chatMembersMatch && method === "GET") return await listChatMembers(request, env, Number(chatMembersMatch[1]));
      if (chatMembersMatch && method === "POST") return await addChatMembers(request, env, Number(chatMembersMatch[1]));
      const chatAdminMatch = path.match(/^\/api\/chats\/(\d+)\/members\/(\d+)\/admin$/);
      if (chatAdminMatch && method === "PUT") return await setChatAdmin(request, env, Number(chatAdminMatch[1]), Number(chatAdminMatch[2]));
      if (method === "GET" && path === "/api/chat-admin-targets") return await listAdminChats(request, env);
      const chatLeaveMatch = path.match(/^\/api\/chats\/(\d+)\/members\/me$/);
      if (chatLeaveMatch && method === "DELETE") return await leaveChat(request, env, Number(chatLeaveMatch[1]));
      if (method === "GET" && path === "/api/push/key") return await pushKey(env);
      if (method === "POST" && path === "/api/push/subscribe") return await savePushSubscription(request, env);
      if (method === "POST" && path === "/api/push/test") return await pushTest(request, env);
      if (method === "DELETE" && path === "/api/push/subscribe") return await removePushSubscription(request, env);
      const chatSettingsMatch = path.match(/^\/api\/chats\/(\d+)\/settings$/);
      if (chatSettingsMatch && method === "PUT") return await updateChatSettings(request, env, Number(chatSettingsMatch[1]));
      const chatPhotoMatch = path.match(/^\/api\/chats\/(\d+)\/photo$/);
      if (chatPhotoMatch && method === "PUT") return await setChatPhoto(request, env, Number(chatPhotoMatch[1]));
      const chatReadMatch = path.match(/^\/api\/chats\/(\d+)\/read$/);
      if (chatReadMatch && method === "POST") return await markRead(request, env, Number(chatReadMatch[1]));
      const messageMatch = path.match(/^\/api\/messages\/(\d+)$/);
      if (messageMatch && method === "PUT") return await editMessage(request, env, Number(messageMatch[1]));
      if (messageMatch && method === "DELETE") return await deleteMessage(request, env, Number(messageMatch[1]));
      const messagePinMatch = path.match(/^\/api\/messages\/(\d+)\/pin$/);
      if (messagePinMatch && method === "PUT") return await pinMessage(request, env, Number(messagePinMatch[1]));
      const messageForwardMatch = path.match(/^\/api\/messages\/(\d+)\/forward$/);
      if (messageForwardMatch && method === "POST") return await forwardMessage(request, env, Number(messageForwardMatch[1]));

      if (method === "GET" && path === "/api/info") return await listInfo(request, env);
      const infoMatch = path.match(/^\/api\/info\/([a-z0-9-]{1,40})$/);
      if (infoMatch && method === "GET") return await getInfo(request, env, infoMatch[1]);
      if (infoMatch && method === "PUT") return await updateInfo(request, env, infoMatch[1]);

      if (method === "POST" && path === "/api/files") return await uploadFile(request, env);
      const fileMatch = path.match(/^\/api\/files\/([A-Za-z0-9_-]+)$/);
      if (method === "GET" && fileMatch) return await getFile(request, env, fileMatch[1]);

      if (method === "GET" && path === "/api/songs") return await listSongs(request, env);
      if (method === "POST" && path === "/api/songs") return await addSong(request, env);
      if (method === "GET" && path === "/api/posts") return await listPosts(request, env);
      if (method === "POST" && path === "/api/posts") return await addPost(request, env);
      if (method === "POST" && path === "/api/reactions") return await toggleReaction(request, env);

      if (method === "GET" && path === "/api/boards") return await listBoards(request, env);
      if (method === "POST" && path === "/api/boards") return await createBoard(request, env);
      const boardMatch = path.match(/^\/api\/boards\/(\d+)$/);
      if (boardMatch && method === "GET") return await getBoard(request, env, Number(boardMatch[1]));
      if (boardMatch && method === "PUT") return await updateBoard(request, env, Number(boardMatch[1]));
      if (boardMatch && method === "DELETE") return await deleteBoard(request, env, Number(boardMatch[1]));
      const boardColsMatch = path.match(/^\/api\/boards\/(\d+)\/columns$/);
      if (boardColsMatch && method === "POST") return await createBoardColumn(request, env, Number(boardColsMatch[1]));
      const boardColMatch = path.match(/^\/api\/boards\/(\d+)\/columns\/(\d+)$/);
      if (boardColMatch && method === "PUT") return await updateBoardColumn(request, env, Number(boardColMatch[1]), Number(boardColMatch[2]));
      if (boardColMatch && method === "DELETE") return await deleteBoardColumn(request, env, Number(boardColMatch[1]), Number(boardColMatch[2]));
      const boardOrderMatch = path.match(/^\/api\/boards\/(\d+)\/order$/);
      if (boardOrderMatch && method === "PUT") return await saveBoardOrder(request, env, Number(boardOrderMatch[1]));
      const boardCardsMatch = path.match(/^\/api\/boards\/(\d+)\/cards$/);
      if (boardCardsMatch && method === "POST") return await addBoardCard(request, env, Number(boardCardsMatch[1]));
      const boardCardMatch = path.match(/^\/api\/boards\/(\d+)\/cards\/(\d+)$/);
      if (boardCardMatch && method === "PUT") return await updateBoardCard(request, env, Number(boardCardMatch[1]), Number(boardCardMatch[2]));
      if (boardCardMatch && method === "DELETE") return await removeBoardCard(request, env, Number(boardCardMatch[1]), Number(boardCardMatch[2]));
      if (method === "GET" && path === "/api/tasks") return await listTasks(request, env);
      if (method === "POST" && path === "/api/tasks") return await createTask(request, env);
      if (method === "GET" && path === "/api/tasks/badge") return await taskBadge(request, env);
      const taskMatch = path.match(/^\/api\/tasks\/(\d+)$/);
      if (taskMatch && method === "PUT") return await updateTask(request, env, Number(taskMatch[1]));
      if (taskMatch && method === "DELETE") return await deleteTask(request, env, Number(taskMatch[1]));
      const taskStatusMatch = path.match(/^\/api\/tasks\/(\d+)\/status$/);
      if (taskStatusMatch && method === "PUT") return await setTaskStatus(request, env, Number(taskStatusMatch[1]));
      const taskColorMatch = path.match(/^\/api\/tasks\/(\d+)\/color$/);
      if (taskColorMatch && method === "PUT") return await setTaskColor(request, env, Number(taskColorMatch[1]));
      const taskDueMatch = path.match(/^\/api\/tasks\/(\d+)\/due$/);
      if (taskDueMatch && method === "PUT") return await setTaskDue(request, env, Number(taskDueMatch[1]));
      const taskCommentsMatch = path.match(/^\/api\/tasks\/(\d+)\/comments$/);
      if (taskCommentsMatch && method === "GET") return await listTaskComments(request, env, Number(taskCommentsMatch[1]));
      if (taskCommentsMatch && method === "POST") return await addTaskComment(request, env, Number(taskCommentsMatch[1]));
      const taskHistoryMatch = path.match(/^\/api\/tasks\/(\d+)\/history$/);
      if (taskHistoryMatch && method === "GET") return await listTaskHistory(request, env, Number(taskHistoryMatch[1]));
      const taskSubtasksMatch = path.match(/^\/api\/tasks\/(\d+)\/subtasks$/);
      if (taskSubtasksMatch && method === "POST") return await addSubtask(request, env, Number(taskSubtasksMatch[1]));
      const subtaskMatch = path.match(/^\/api\/subtasks\/(\d+)$/);
      if (subtaskMatch && method === "PUT") return await updateSubtask(request, env, Number(subtaskMatch[1]));
      if (subtaskMatch && method === "DELETE") return await deleteSubtask(request, env, Number(subtaskMatch[1]));
      const commentsMatch = path.match(/^\/api\/posts\/(\d+)\/comments$/);
      if (method === "GET" && commentsMatch) return await listComments(request, env, Number(commentsMatch[1]));
      if (method === "POST" && commentsMatch) return await addComment(request, env, Number(commentsMatch[1]));
      const commentMatch = path.match(/^\/api\/comments\/(\d+)$/);
      if (method === "DELETE" && commentMatch) return await deleteComment(request, env, Number(commentMatch[1]));
      const postMatch = path.match(/^\/api\/posts\/(\d+)$/);
      if (method === "DELETE" && postMatch) return await deletePost(request, env, Number(postMatch[1]));
      const voteMatch = path.match(/^\/api\/polls\/(\d+)\/vote$/);
      if (method === "POST" && voteMatch) return await votePoll(request, env, Number(voteMatch[1]));
      if (method === "POST" && path === "/api/attachments") return await uploadAttachment(request, env);
      const attMatch = path.match(/^\/api\/attachments\/([A-Za-z0-9_-]+)$/);
      if (method === "GET" && attMatch) return await getAttachment(request, env, attMatch[1]);

      const songAudioMatch = path.match(/^\/api\/songs\/([A-Za-z0-9_-]+)\/audio$/);
      if (method === "GET" && songAudioMatch) return await getSongAudio(request, env, songAudioMatch[1]);
      const songMatch = path.match(/^\/api\/songs\/([A-Za-z0-9_-]+)$/);
      if (method === "DELETE" && songMatch) return await deleteSong(request, env, songMatch[1]);
      if (method === "PATCH" && songMatch) return await updateSong(request, env, songMatch[1]);

      if (method === "GET" && path === "/api/admin/members") return await listMembersAccess(request, env);
      const importantMatch = path.match(/^\/api\/admin\/users\/(\d+)\/important$/);
      if (method === "POST" && importantMatch) return await setImportantAccess(request, env, Number(importantMatch[1]));

      const adminMatch = path.match(/^\/api\/admin\/users\/(\d+)\/(approve|reject)$/);
      if (method === "POST" && adminMatch) {
        return await decide(request, env, Number(adminMatch[1]), adminMatch[2] as "approve" | "reject");
      }

      if (method === "GET" && path === "/api/gallery/albums") return await listAlbums(request, env);
      if (method === "POST" && path === "/api/gallery/albums") return await createAlbum(request, env);
      const albumMatch = path.match(/^\/api\/gallery\/albums\/(\d+)$/);
      if (albumMatch && method === "GET") return await getAlbum(request, env, Number(albumMatch[1]));
      if (albumMatch && method === "PUT") return await updateAlbum(request, env, Number(albumMatch[1]));
      if (albumMatch && method === "DELETE") return await deleteAlbum(request, env, Number(albumMatch[1]));
      const albumPhotosMatch = path.match(/^\/api\/gallery\/albums\/(\d+)\/photos$/);
      if (albumPhotosMatch && method === "POST") return await addAlbumPhoto(request, env, Number(albumPhotosMatch[1]));
      const galleryPhotoMatch = path.match(/^\/api\/gallery\/photos\/(\d+)$/);
      if (galleryPhotoMatch && method === "GET") return await getAlbumPhoto(request, env, Number(galleryPhotoMatch[1]));
      if (galleryPhotoMatch && method === "PUT") return await updateAlbumPhoto(request, env, Number(galleryPhotoMatch[1]));
      if (galleryPhotoMatch && method === "DELETE") return await deleteAlbumPhoto(request, env, Number(galleryPhotoMatch[1]));

      if (method === "GET" && path === "/api/admin/panel") return await adminPanel(request, env);
      if (method === "PUT" && path === "/api/admin/permissions") return await adminSetPermission(request, env);
      const adminUserMatch = path.match(/^\/api\/admin\/users\/(\d+)\/(role|status|password)$/);
      if (adminUserMatch && method === "POST") {
        const targetId = Number(adminUserMatch[1]);
        if (adminUserMatch[2] === "role") return await adminSetRole(request, env, targetId);
        if (adminUserMatch[2] === "status") return await adminSetStatus(request, env, targetId);
        return await adminResetPassword(request, env, targetId);
      }

      if (method === "GET" && path === "/api/committee/badge") return await committeeBadge(request, env);
      if (method === "GET" && path === "/api/committee/users") return await committeeUsers(request, env);
      const committeeUserMatch = path.match(/^\/api\/committee\/users\/(\d+)\/(role|status|password)$/);
      if (committeeUserMatch && method === "POST") {
        const targetId = Number(committeeUserMatch[1]);
        if (committeeUserMatch[2] === "role") return await committeeSetRole(request, env, targetId);
        if (committeeUserMatch[2] === "status") return await committeeSetStatus(request, env, targetId);
        return await committeeResetPassword(request, env, targetId);
      }

      if (method === "GET" && path === "/api/admin/stats") return await adminStats(request, env);
      if (method === "POST" && path === "/api/activity/ping") return await activityPing(request, env);
      if (method === "GET" && path === "/api/admin/settings") return await adminSettings(request, env);
      if (method === "PUT" && path === "/api/admin/settings") return await adminSaveSettings(request, env);
      if (method === "POST" && path === "/api/admin/settings/check-yandex") return await adminCheckYandex(request, env);
      if (method === "POST" && path === "/api/admin/settings/check-db") return await adminCheckDb(request, env);
      if (method === "POST" && path === "/api/admin/settings/recalc-storage") return await adminRecalcStorage(request, env);
      if (method === "GET" && path === "/api/admin/logins") return await adminLogins(request, env);
      if (method === "GET" && path === "/api/admin/errors") return await adminErrors(request, env);
      if (method === "DELETE" && path === "/api/admin/errors") return await adminClearErrors(request, env);
      if (method === "POST" && path === "/api/errors") return await clientError(request, env);
      if (method === "GET" && path === "/api/admin/export/users.csv") return await adminExportUsers(request, env);
      if (method === "GET" && path === "/api/admin/posts") return await adminPosts(request, env);
      const hidePostMatch = path.match(/^\/api\/admin\/posts\/(\d+)\/hide$/);
      if (method === "POST" && hidePostMatch) return await adminHidePost(request, env, Number(hidePostMatch[1]));
      const impersonateMatch = path.match(/^\/api\/admin\/impersonate\/(\d+)$/);
      if (method === "POST" && impersonateMatch) return await adminImpersonate(request, env, Number(impersonateMatch[1]));
      if (method === "GET" && path === "/api/admin/presets") return await adminPresets(request, env);
      if (method === "POST" && path === "/api/admin/presets") return await adminSavePreset(request, env);
      const presetApplyMatch = path.match(/^\/api\/admin\/presets\/(\d+)\/apply$/);
      if (method === "POST" && presetApplyMatch) return await adminApplyPreset(request, env, Number(presetApplyMatch[1]));
      const presetMatch = path.match(/^\/api\/admin\/presets\/(\d+)$/);
      if (method === "DELETE" && presetMatch) return await adminDeletePreset(request, env, Number(presetMatch[1]));
      if (method === "GET" && path === "/api/admin/backup") return await adminBackup(request, env);
      if (method === "POST" && path === "/api/admin/restore") return await adminRestore(request, env);
      if (method === "POST" && path === "/api/reports") return await createReport(request, env);
      if (method === "GET" && path === "/api/committee/reports") return await committeeReports(request, env);
      const resolveReportMatch = path.match(/^\/api\/reports\/(\d+)\/resolve$/);
      if (method === "POST" && resolveReportMatch) return await resolveReport(request, env, Number(resolveReportMatch[1]));
      const banMatch = path.match(/^\/api\/committee\/users\/(\d+)\/(ban|unban)$/);
      if (method === "POST" && banMatch) {
        return banMatch[2] === "ban" ? await committeeBan(request, env, Number(banMatch[1])) : await committeeUnban(request, env, Number(banMatch[1]));
      }
      if (method === "POST" && path === "/api/committee/broadcast") return await committeeBroadcast(request, env);
      if (method === "GET" && path === "/api/broadcast/latest") return await latestBroadcast(request, env);
      if (method === "GET" && path === "/api/committee/templates") return await committeeTemplates(request, env);
      if (method === "PUT" && path === "/api/committee/templates") return await saveTemplate(request, env);
      if (method === "GET" && path === "/api/features") return await myFlags(request, env);
      if (method === "GET" && path === "/api/releases/latest") return await latestRelease(request, env);
      const releaseVersionMatch = path.match(/^\/api\/releases\/version\/([0-9A-Za-z._-]+)$/);
      if (method === "GET" && releaseVersionMatch) return await releaseByVersion(request, env, releaseVersionMatch[1]);

      const seenReleaseMatch = path.match(/^\/api\/releases\/(\d+)\/seen$/);
      if (method === "POST" && seenReleaseMatch) return await markReleaseSeen(request, env, Number(seenReleaseMatch[1]));
      if (method === "GET" && path === "/api/admin/flags") return await adminFlags(request, env);
      if (method === "POST" && path === "/api/admin/flags") return await adminCreateFlag(request, env);
      const flagStateMatch = path.match(/^\/api\/admin\/flags\/([a-z0-9_]+)$/);
      if (method === "PUT" && flagStateMatch) return await adminSetFlag(request, env, flagStateMatch[1]);
      const flagTesterMatch = path.match(/^\/api\/admin\/flags\/([a-z0-9_]+)\/testers$/);
      if (method === "POST" && flagTesterMatch) return await adminSetTester(request, env, flagTesterMatch[1]);
      if (method === "POST" && path === "/api/admin/releases") return await adminPublishRelease(request, env);
      if (method === "GET" && path === "/api/admin/releases") return await adminReleases(request, env);
      if (method === "GET" && path === "/api/rating") return await getRating(request, env);
      const ratingUserMatch = path.match(/^\/api\/rating\/user\/(\d+)$/);
      if (method === "GET" && ratingUserMatch) return await getRatingUser(request, env, Number(ratingUserMatch[1]));
      if (method === "GET" && path === "/api/rating/events") return await listRatingEvents(request, env);
      if (method === "POST" && path === "/api/rating/events") return await saveRatingEvent(request, env);
      const ratingEventMatch = path.match(/^\/api\/rating\/events\/(\d+)$/);
      if (method === "GET" && ratingEventMatch) return await getRatingEvent(request, env, Number(ratingEventMatch[1]));
      if (method === "PUT" && ratingEventMatch) return await updateRatingEvent(request, env, Number(ratingEventMatch[1]));
      if (method === "DELETE" && ratingEventMatch) return await deleteRatingEvent(request, env, Number(ratingEventMatch[1]));
      if (method === "GET" && path === "/api/treasury") return await listTreasury(request, env);
      if (method === "POST" && path === "/api/treasury") return await addTreasury(request, env);
      const treasuryMatch = path.match(/^\/api\/treasury\/(\d+)$/);
      if (method === "DELETE" && treasuryMatch) return await deleteTreasury(request, env, Number(treasuryMatch[1]));
      if (method === "GET" && path === "/api/version") return await publicVersion(env);
      if (method === "GET" && path === "/api/memories") return await memorySpreads(request, env);
      if (method === "GET" && path === "/api/memories/events") return await memoryEventList(request, env);
      if (method === "POST" && path === "/api/memories/spreads") return await memoryCreateSpread(request, env);
      const memSpreadMatch = path.match(/^\/api\/memories\/spreads\/(\d+)$/);
      if (method === "GET" && memSpreadMatch) return await memoryGetSpread(request, env, Number(memSpreadMatch[1]));
      if (method === "PUT" && memSpreadMatch) return await memorySaveSpread(request, env, Number(memSpreadMatch[1]));
      if (method === "DELETE" && memSpreadMatch) return await memoryDeleteSpread(request, env, Number(memSpreadMatch[1]));
      if (method === "POST" && path === "/api/memories/upload") return await memoryUpload(request, env);
      if (method === "GET" && path === "/api/memories/file") return await memoryFile(request, env);
      if (method === "PUT" && path === "/api/memories/style") return await memorySaveStyle(request, env);
      const memRateMatch = path.match(/^\/api\/memories\/ratings\/(\d+)$/);
      if (method === "POST" && memRateMatch) return await memoryRate(request, env, Number(memRateMatch[1]));
      if (method === "GET" && memRateMatch) return await memoryRatingsList(request, env, Number(memRateMatch[1]));
      if (method === "GET" && path === "/api/memories/pending") return await memoryPending(request, env);
      if (method === "GET" && path === "/api/committee/memories-editors") return await memoryEditors(request, env);
      const memEditorMatch = path.match(/^\/api\/committee\/memories-editors\/(\d+)$/);
      if (method === "POST" && memEditorMatch) return await memorySetEditor(request, env, Number(memEditorMatch[1]));

      if (method === "GET" && path === "/api/admin/test-users") return await adminTestUsers(request, env);
      const userPermMatch = path.match(/^\/api\/admin\/user-permissions\/(\d+)$/);
      if (method === "GET" && userPermMatch) return await adminUserPermissions(request, env, Number(userPermMatch[1]));
      if (method === "PUT" && userPermMatch) return await adminSetUserPermission(request, env, Number(userPermMatch[1]));
      return json({ error: "РќРµ РЅР°Р№РґРµРЅРѕ" }, 404);
    } catch (err) {
      // РџРѕРґСЂРѕР±РЅРѕСЃС‚Рё РЅРµ РѕС‚РґР°С‘Рј РІ РѕС‚РІРµС‚Рµ, РЅРѕ РїРёС€РµРј РІ Р¶СѓСЂРЅР°Р» Cloudflare (npx wrangler tail)
      console.error("РћС€РёР±РєР°", method, path, err instanceof Error ? `${err.name}: ${err.message}` : String(err));
      return json({ error: "Р’РЅСѓС‚СЂРµРЅРЅСЏСЏ РѕС€РёР±РєР° СЃРµСЂРІРµСЂР°" }, 500);
    }
  },

  // Р Р°Р· РІ РјРёРЅСѓС‚Сѓ: РЅР°РїРѕРјРёРЅР°РЅРёСЏ Рѕ Р·Р°РґР°С‡Р°С…
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(sendDueReminders(env));
  },
};
