import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { jwt } from "better-auth/plugins";

type Env = {
  BERREX_AUTH_DB: unknown;
  BETTER_AUTH_SECRET: string;
};

const migrations = new WeakMap<object, Promise<void>>();
const TRUSTED_ORIGINS = [
  "https://berrex.pages.dev",
  "https://*.berrex.pages.dev",
  "http://localhost:8788",
  "http://127.0.0.1:8788",
];

function createBerreXAuth(env: Env, baseURL: string) {
  if (!env.BERREX_AUTH_DB || !env.BETTER_AUTH_SECRET || !baseURL) {
    throw new Error("BerreX authentication is not fully configured.");
  }

  return betterAuth({
    appName: "BerreX",
    baseURL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: TRUSTED_ORIGINS,
    rateLimit: { enabled: true, window: 60, max: 10 },
    database: env.BERREX_AUTH_DB as never,
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        app: {
          type: "string",
          required: false,
          defaultValue: "berrex",
          input: false,
        },
      },
    },
    advanced: {
      database: { generateId: "uuid" },
    },
    plugins: [
      jwt({
        jwt: {
          expirationTime: "10m",
          definePayload: ({ user }) => ({
            app: (user as typeof user & { app?: string }).app || "berrex",
          }),
        },
        jwks: {
          keyPairConfig: { alg: "EdDSA", crv: "Ed25519" },
        },
      }),
    ],
  });
}

async function ensureMigrations(auth: ReturnType<typeof createBerreXAuth>, database: object) {
  let pending = migrations.get(database);
  if (!pending) {
    pending = (async () => {
      const { runMigrations } = await getMigrations(auth.options);
      await runMigrations();
    })();
    migrations.set(database, pending);
    pending.catch(() => migrations.delete(database));
  }
  await pending;
}

export async function onRequest(context: { request: Request; env: Env }) {
  try {
    const requestUrl = new URL(context.request.url);
    const host = requestUrl.hostname.toLowerCase();
    const trustedHost = host === "berrex.pages.dev" || host.endsWith(".berrex.pages.dev") || host === "localhost" || host === "127.0.0.1";
    if (!trustedHost) return new Response("Not found", { status: 404 });
    const auth = createBerreXAuth(context.env, requestUrl.origin);
    await ensureMigrations(auth, context.env.BERREX_AUTH_DB as object);
    return await auth.handler(context.request);
  } catch (error) {
    console.error("BerreX authentication request failed", error);
    return Response.json(
      { message: "BerreX account services are not ready. Please try again later." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
