"use node";

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { createSign, createPrivateKey, sign as cryptoSign } from "node:crypto";
import http2 from "node:http2";

/**
 * Push sender.
 * - Android: Firebase Cloud Messaging HTTP v1. Env FCM_SERVICE_ACCOUNT = the service-account JSON
 *   (Firebase console > Project settings > Service accounts, project pawpal-89d7a), raw or base64.
 * - iPhone: Apple Push Notification service, token auth. Env APNS_KEY (.p8 contents), APNS_KEY_ID,
 *   APNS_TEAM_ID; optional APNS_BUNDLE_ID (default lat.pawpal.app) and APNS_SANDBOX=true for dev builds.
 * Missing env = that platform is skipped (logged), nothing breaks.
 * Dead tokens (app uninstalled, permission removed) are deleted.
 */

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

// ---------- FCM ----------
let fcmCache: { token: string; exp: number; projectId: string } | null = null;

async function fcmAccess(): Promise<{ token: string; projectId: string } | null> {
  const raw = process.env.FCM_SERVICE_ACCOUNT;
  if (!raw) return null;
  if (fcmCache && fcmCache.exp > Date.now() + 60_000) return fcmCache;
  // Stored base64-encoded (the deploy script does that so the JSON survives the command line)
  const sa = JSON.parse(raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const jwt = `${header}.${claim}.${b64url(signer.sign(sa.private_key))}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!res.ok) throw new Error(`FCM auth ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j: any = await res.json();
  fcmCache = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000, projectId: sa.project_id };
  return fcmCache;
}

/** true = delivered, false = dead token, throws on other errors */
async function enviarFcm(token: string, msg: Msg): Promise<boolean> {
  const access = await fcmAccess();
  if (!access) {
    console.warn("push: FCM_SERVICE_ACCOUNT missing, Android skipped");
    return true;
  }
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${access.projectId}/messages:send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data: msg.link ? { link: msg.link } : {},
        android: {
          priority: "high",
          notification: { tag: msg.grupo, color: "#006B54", default_sound: true },
        },
      },
    }),
  });
  if (res.ok) return true;
  const text = await res.text();
  if (res.status === 404 || /UNREGISTERED|registration-token-not-registered/i.test(text)) return false;
  if (res.status === 400 && /INVALID_ARGUMENT/.test(text) && /token/i.test(text)) return false;
  throw new Error(`FCM ${res.status}: ${text.slice(0, 300)}`);
}

// ---------- APNs ----------
let apnsJwt: { jwt: string; iat: number } | null = null;

function apnsToken(): string | null {
  const key = process.env.APNS_KEY;
  const keyId = process.env.APNS_KEY_ID;
  const teamId = process.env.APNS_TEAM_ID;
  if (!key || !keyId || !teamId) return null;
  const now = Math.floor(Date.now() / 1000);
  // Apple wants the token refreshed between 20 and 60 minutes
  if (apnsJwt && now - apnsJwt.iat < 40 * 60) return apnsJwt.jwt;
  const header = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const claim = b64url(JSON.stringify({ iss: teamId, iat: now }));
  const pem = key.includes("BEGIN PRIVATE KEY") ? key.replace(/\\n/g, "\n") : `-----BEGIN PRIVATE KEY-----\n${key}\n-----END PRIVATE KEY-----`;
  const sig = cryptoSign("sha256", Buffer.from(`${header}.${claim}`), {
    key: createPrivateKey(pem),
    dsaEncoding: "ieee-p1363",
  });
  apnsJwt = { jwt: `${header}.${claim}.${b64url(sig)}`, iat: now };
  return apnsJwt.jwt;
}

function enviarApns(token: string, msg: Msg): Promise<boolean> {
  const jwt = apnsToken();
  if (!jwt) {
    console.warn("push: APNS_KEY / APNS_KEY_ID / APNS_TEAM_ID missing, iPhone skipped");
    return Promise.resolve(true);
  }
  const host = process.env.APNS_SANDBOX === "true" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
  const payload = JSON.stringify({
    aps: { alert: { title: msg.title, body: msg.body }, sound: "default", ...(msg.grupo ? { "thread-id": msg.grupo } : {}) },
    ...(msg.link ? { link: msg.link } : {}),
  });
  return new Promise((resolve, reject) => {
    const client = http2.connect(host);
    client.on("error", (e) => reject(e));
    const req = client.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      "apns-topic": process.env.APNS_BUNDLE_ID || "lat.pawpal.app",
      "apns-push-type": "alert",
      "apns-priority": "10",
      ...(msg.grupo ? { "apns-collapse-id": msg.grupo.slice(0, 64) } : {}),
      "content-type": "application/json",
    });
    let status = 0;
    let data = "";
    req.on("response", (h) => {
      status = Number(h[":status"]);
    });
    req.setEncoding("utf8");
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      client.close();
      if (status === 200) return resolve(true);
      if (status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(data)) return resolve(false);
      reject(new Error(`APNs ${status}: ${data.slice(0, 200)}`));
    });
    req.on("error", (e) => {
      client.close();
      reject(e);
    });
    req.end(payload);
  });
}

type Msg = { title: string; body: string; link?: string; grupo?: string };

export const enviar = internalAction({
  args: {
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    link: v.optional(v.string()),
    grupo: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const tokens = await ctx.runQuery(internal.pushTokens.getTokensForUser, { userId: args.userId });
    if (tokens.length === 0) return { enviados: 0 };
    const msg: Msg = {
      title: args.title.slice(0, 120),
      body: args.body.slice(0, 240),
      link: args.link,
      grupo: args.grupo,
    };
    let enviados = 0;
    for (const t of tokens) {
      try {
        const ok = t.platform === "ios" ? await enviarApns(t.token, msg) : await enviarFcm(t.token, msg);
        if (ok) enviados++;
        else await ctx.runMutation(internal.pushTokens.borrarTokenInvalido, { tokenId: t._id });
      } catch (err) {
        console.error(`push ${t.platform}:`, err instanceof Error ? err.message : err);
      }
    }
    return { enviados };
  },
});

/** Admin test from the dashboard/CLI: `npx convex run pushEnvio:probar '{"userId":"..."}'` */
export const probar = internalAction({
  args: { userId: v.id("users") },
  handler: async (ctx, args): Promise<{ enviados: number }> => {
    return await ctx.runAction(internal.pushEnvio.enviar, {
      userId: args.userId,
      title: "Prueba de PawPal",
      body: "Si ves esto, las notificaciones funcionan 🐾",
      link: "/explorar",
    });
  },
});
