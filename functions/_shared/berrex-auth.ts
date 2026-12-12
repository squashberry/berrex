const JWKS_CACHE = new Map<string, { keys: JsonWebKey[]; expiresAt: number }>();

export type BerreXIdentity = {
  userId: string;
  email: string;
  token: string;
  origin: string;
};

type AuthResult = { ok: true; identity: BerreXIdentity } | { ok: false; response: Response };

function jsonError(error: string, message: string, status: number) {
  return new Response(JSON.stringify({ error, message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function decodeJwtPart(value: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as Record<string, unknown>;
}

function isBerreXHost(url: URL) {
  const host = url.hostname.toLowerCase();
  const secure = url.protocol === "https:";
  const local = (host === "localhost" || host === "127.0.0.1") && url.protocol === "http:";
  return (secure && (host === "berrex.pages.dev" || host.endsWith(".berrex.pages.dev"))) || local;
}

async function loadJwks(origin: string, refresh = false): Promise<JsonWebKey[]> {
  const cached = JWKS_CACHE.get(origin);
  if (!refresh && cached && cached.expiresAt > Date.now()) return cached.keys;

  const response = await fetch(origin + "/api/auth/jwks", {
    headers: { Accept: "application/json", "Cache-Control": "no-cache" },
  });
  if (!response.ok) throw new Error("BerreX signing keys are temporarily unavailable.");
  const document = await response.json() as { keys?: JsonWebKey[] };
  if (!Array.isArray(document.keys) || !document.keys.length) {
    throw new Error("BerreX signing keys are not available.");
  }
  JWKS_CACHE.set(origin, { keys: document.keys, expiresAt: Date.now() + 15 * 60 * 1000 });
  return document.keys;
}

export async function authenticateBerreXRequest(request: Request): Promise<AuthResult> {
  const url = new URL(request.url);
  if (!isBerreXHost(url)) {
    return { ok: false, response: jsonError("AUTH_ORIGIN_NOT_ALLOWED", "Use the official BerreX website.", 403) };
  }

  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, response: jsonError("UNAUTHORIZED", "Sign in to your BerreX account and try again.", 401) };
  }

  try {
    const token = match[1];
    const parts = token.split(".");
    if (parts.length !== 3) {
      return { ok: false, response: jsonError("UNAUTHORIZED", "Your BerreX session is invalid. Sign in again.", 401) };
    }
    const header = decodeJwtPart(parts[0]);
    const payload = decodeJwtPart(parts[1]);
    if (header.alg !== "EdDSA" || typeof header.kid !== "string") {
      return { ok: false, response: jsonError("UNAUTHORIZED", "Your BerreX session is invalid. Sign in again.", 401) };
    }

    let keys = await loadJwks(url.origin);
    let jwk = keys.find((key) => (key as JsonWebKey & { kid?: string }).kid === header.kid);
    if (!jwk) {
      keys = await loadJwks(url.origin, true);
      jwk = keys.find((key) => (key as JsonWebKey & { kid?: string }).kid === header.kid);
    }
    if (!jwk || jwk.kty !== "OKP" || (jwk as JsonWebKey & { crv?: string }).crv !== "Ed25519" || !jwk.x) {
      return { ok: false, response: jsonError("UNAUTHORIZED", "Your BerreX session could not be verified. Sign in again.", 401) };
    }

    const publicKey = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["verify"]);
    const signatureBytes = decodeBase64Url(parts[2]);
    const signature = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signature).set(signatureBytes);
    const verified = await crypto.subtle.verify(
      { name: "Ed25519" },
      publicKey,
      signature,
      new TextEncoder().encode(parts[0] + "." + parts[1]),
    );
    const now = Math.floor(Date.now() / 1000);
    const audience = payload.aud;
    const audienceValid = audience === url.origin || (Array.isArray(audience) && audience.includes(url.origin));
    const userId = typeof payload.sub === "string" ? payload.sub : "";
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId);
    if (!verified || payload.iss !== url.origin || !audienceValid ||
        !Number.isFinite(Number(payload.exp)) || Number(payload.exp) <= now ||
        (Number.isFinite(Number(payload.nbf)) && Number(payload.nbf) > now + 30) ||
        payload.app !== "berrex" || !isUuid) {
      return { ok: false, response: jsonError("UNAUTHORIZED", "Your BerreX session has expired. Sign in again.", 401) };
    }

    return {
      ok: true,
      identity: {
        userId,
        email: typeof payload.email === "string" ? payload.email : "",
        token,
        origin: url.origin,
      },
    };
  } catch {
    return { ok: false, response: jsonError("AUTH_UNAVAILABLE", "BerreX could not verify your session. Please try again.", 503) };
  }
}
