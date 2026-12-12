import { authenticateBerreXRequest } from "../_shared/berrex-auth";

const AI_WORKER = "https://berrex-ai.squashberrypay.workers.dev/giftcard";

export async function onRequest(context: { request: Request }) {
  const { request } = context;
  if (request.method !== "POST") {
    return Response.json({ error: "METHOD_NOT_ALLOWED" }, { status: 405, headers: { Allow: "POST" } });
  }

  const auth = await authenticateBerreXRequest(request);
  if (!auth.ok) return auth.response;

  let input: Record<string, unknown>;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 12 * 1024) return Response.json({ error: "REQUEST_TOO_LARGE" }, { status: 413 });
    input = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid request");
  } catch {
    return Response.json({ error: "INVALID_JSON_BODY" }, { status: 400 });
  }

  const action = input.action;
  if (action !== "status" && action !== "redeem") {
    return Response.json({ error: "INVALID_ACTION" }, { status: 400 });
  }
  const body: Record<string, unknown> = { action, installationId: auth.identity.userId };
  if (action === "redeem") {
    const code = typeof input.code === "string" ? input.code.trim() : "";
    if (!code || code.length > 80 || !["pro", "plus"].includes(String(input.plan)) ||
        !["monthly", "yearly"].includes(String(input.period))) {
      return Response.json({ error: "INVALID_REDEMPTION_REQUEST" }, { status: 400 });
    }
    body.code = code;
    body.plan = input.plan;
    body.period = input.period;
  }

  try {
    const upstream = await fetch(AI_WORKER, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${auth.identity.token}`,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Origin": auth.identity.origin,
      },
      body: JSON.stringify(body),
    });
    const responseBody = await upstream.arrayBuffer();
    return new Response(responseBody, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") || "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "GIFT_CARD_SERVICE_UNAVAILABLE", message: "The gift-card service is temporarily unavailable." }, { status: 503 });
  }
}
