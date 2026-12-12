import { authenticateBerreXRequest } from "../_shared/berrex-auth";

const AI_WORKER = "https://berrex-ai.squashberrypay.workers.dev/ai";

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
    if (bytes.byteLength > 220 * 1024) return Response.json({ error: "REQUEST_TOO_LARGE" }, { status: 413 });
    input = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid request");
  } catch {
    return Response.json({ error: "INVALID_JSON_BODY" }, { status: 400 });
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
      body: JSON.stringify({ ...input, installationId: auth.identity.userId }),
    });
    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") || "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json({ error: "AI_SERVICE_UNAVAILABLE", message: "BerreX AI is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
