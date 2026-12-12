import { authenticateBerreXRequest, type BerreXIdentity } from "../_shared/berrex-auth";

type D1Statement = {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
};
type D1Database = { prepare(sql: string): D1Statement };
type Env = { BERREX_AUTH_DB?: D1Database };

const AI_WORKER_GIFTCARD = "https://berrex-ai.squashberrypay.workers.dev/giftcard";
const TABLES = new WeakMap<object, Promise<void>>();
const SETTINGS_FIELDS = [
  "theme", "watch", "alerts", "notifs", "holdings", "plans", "sample", "hideBalance",
  "haptics", "tips", "lessons", "brokerUrl", "lastTip", "autoSignal",
];
const DEMO_FIELDS = ["balance", "start", "deposits", "positions", "pending", "history", "curve", "lev", "xp"];
const CHART_FIELDS = ["type", "tf", "inds", "grid", "lastLine", "bidAsk", "dayRange", "showAlerts", "showTrades", "lines"];

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function pick(source: Record<string, unknown>, keys: string[]) {
  const result: Record<string, unknown> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) result[key] = source[key];
  }
  return result;
}

async function ensureWorkspaceTable(db: D1Database) {
  const key = db as object;
  let pending = TABLES.get(key);
  if (!pending) {
    pending = db.prepare(`CREATE TABLE IF NOT EXISTS berrex_user_workspace (
      user_id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      schema_version INTEGER NOT NULL DEFAULT 1
    )`).run().then(() => undefined);
    TABLES.set(key, pending);
  }
  try {
    await pending;
  } catch (error) {
    TABLES.delete(key);
    throw error;
  }
}

async function hasActiveProPlus(identity: BerreXIdentity): Promise<boolean> {
  const response = await fetch(AI_WORKER_GIFTCARD, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${identity.token}`,
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Origin": identity.origin,
    },
    body: JSON.stringify({ action: "status", installationId: identity.userId }),
  });
  const result = await response.json().catch(() => null) as {
    ok?: boolean;
    subscription?: { plan?: string; period?: string; expiresAt?: number | string } | null;
  } | null;
  if (!response.ok || !result?.ok || !result.subscription) return false;
  const subscription = result.subscription;
  const expiresAt = Number(subscription.expiresAt);
  return subscription.plan === "plus" &&
    (subscription.period === "monthly" || subscription.period === "yearly") &&
    Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function sanitizeWorkspace(value: unknown) {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.settings) ||
      !isRecord(value.demo) || !isRecord(value.chart)) return null;
  return {
    version: 1,
    settings: pick(value.settings, SETTINGS_FIELDS),
    demo: pick(value.demo, DEMO_FIELDS),
    chart: pick(value.chart, CHART_FIELDS),
  };
}

export async function onRequest(context: { request: Request; env: Env }) {
  const { request, env } = context;
  if (request.method !== "GET" && request.method !== "PUT") {
    return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  }

  const auth = await authenticateBerreXRequest(request);
  if (!auth.ok) return auth.response;

  if (!env.BERREX_AUTH_DB) {
    return json({ error: "WORKSPACE_DATABASE_UNAVAILABLE", message: "BerreX cloud workspace is not configured." }, 503);
  }
  try {
    if (!await hasActiveProPlus(auth.identity)) {
      return json({ error: "PRO_PLUS_REQUIRED", message: "Cloud workspace is available with an active Pro Plus subscription." }, 403);
    }

    const db = env.BERREX_AUTH_DB;
    await ensureWorkspaceTable(db);

    if (request.method === "GET") {
      const row = await db.prepare(
        "SELECT payload_json, updated_at FROM berrex_user_workspace WHERE user_id = ?1",
      ).bind(auth.identity.userId).first<{ payload_json: string; updated_at: number }>();
      if (!row) return json({ ok: true, workspace: null, updatedAt: null });
      try {
        return json({ ok: true, workspace: JSON.parse(row.payload_json), updatedAt: row.updated_at });
      } catch {
        return json({ error: "WORKSPACE_DATA_INVALID", message: "Saved workspace data could not be read." }, 500);
      }
    }

    const declaredLength = Number(request.headers.get("Content-Length") || 0);
    if (declaredLength > 500 * 1024) return json({ error: "WORKSPACE_TOO_LARGE" }, 413);
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 500 * 1024) return json({ error: "WORKSPACE_TOO_LARGE" }, 413);
    let body: unknown;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return json({ error: "INVALID_JSON_BODY" }, 400); }
    const payload = isRecord(body) ? sanitizeWorkspace(body.workspace) : null;
    if (!payload) return json({ error: "INVALID_WORKSPACE" }, 400);

    const updatedAt = Date.now();
    await db.prepare(`INSERT INTO berrex_user_workspace (user_id, payload_json, updated_at, schema_version)
      VALUES (?1, ?2, ?3, 1)
      ON CONFLICT(user_id) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_at = excluded.updated_at,
        schema_version = 1`).bind(
        auth.identity.userId,
        JSON.stringify(payload),
        updatedAt,
      ).run();

    return json({ ok: true, updatedAt });
  } catch {
    return json({ error: "WORKSPACE_SERVICE_UNAVAILABLE", message: "BerreX cloud workspace is temporarily unavailable." }, 503);
  }
}
