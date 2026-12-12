import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { emailOTP, jwt } from "better-auth/plugins";

type ResendEmailResponse = { id?: string; message?: string };

type Env = {
  BERREX_AUTH_DB: unknown;
  BETTER_AUTH_SECRET: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
};

const migrations = new WeakMap<object, Promise<void>>();
const TRUSTED_ORIGINS = [
  "https://berrex.pages.dev",
  "https://*.berrex.pages.dev",
  "http://localhost:8788",
  "http://127.0.0.1:8788",
];

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char] ?? char);
}

async function sendOtpEmail(env: Env, email: string, otp: string, type: string) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) {
    throw new Error("BerreX email delivery is not configured. A verified sender address is required before account verification can be used.");
  }

  const subject = type === "forget-password"
    ? "Your BerreX password reset code"
    : type === "sign-in"
      ? "Your BerreX sign-in code"
      : "Verify your BerreX email";

  const purpose = type === "forget-password"
    ? "reset your password"
    : type === "sign-in"
      ? "sign in to your BerreX account"
      : "verify your BerreX email address";

  const code = escapeHtml(otp);
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7fb;font-family:Arial,sans-serif;color:#15243b;padding:32px 12px">
    <main style="max-width:480px;margin:auto;background:#fff;border-radius:16px;padding:32px">
      <p style="font-size:12px;font-weight:700;letter-spacing:2px;color:#2563eb">BERREX</p>
      <h1 style="font-size:22px;margin:18px 0 8px">Your verification code</h1>
      <p style="color:#526176;line-height:1.6">Use this code to ${purpose}. It expires in 5 minutes.</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:8px;background:#f1f5f9;border-radius:12px;padding:18px;text-align:center">${code}</div>
      <p style="font-size:12px;color:#748197;line-height:1.6">Never share this code. BerreX support will never ask you for it.</p>
    </main>
  </body></html>`;
  const text = `Your BerreX code is ${otp}. Use it to ${purpose}. It expires in 5 minutes. Never share this code.`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.RESEND_FROM,
      to: [email],
      subject,
      html,
      text,
    }),
  });

  const result = await response.json().catch(() => ({})) as ResendEmailResponse;
  if (!response.ok) {
    throw new Error(result.message || "BerreX could not deliver the verification email. Please try again later.");
  }
}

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
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    emailVerification: {
      autoSignInAfterVerification: true,
      expiresIn: 300,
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
      emailOTP({
        sendVerificationOnSignUp: true,
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 5,
        storeOTP: "hashed",
        overrideDefaultEmailVerification: true,
        async sendVerificationOTP({ email, otp, type }) {
          await sendOtpEmail(env, email, otp, type);
        },
      }),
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
