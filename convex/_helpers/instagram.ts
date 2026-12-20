import { internal } from "../_generated/api";

// Lo mínimo para hablar con la Graph API de Instagram desde acciones (aliados.ts). Mismo criterio que igBot.ts:
// con IG_ACCOUNT_ID, "Unified login" (graph.facebook.com + token de system user); si no, graph.instagram.com/me.

export const GRAPH_VERSION = "v26.0";

export function graphBase(): string {
  return process.env.IG_ACCOUNT_ID
    ? `https://graph.facebook.com/${GRAPH_VERSION}`
    : `https://graph.instagram.com/${GRAPH_VERSION}`;
}

/** Nuestra cuenta de Instagram en la Graph API. */
export function accountUrl(): string {
  const id = process.env.IG_ACCOUNT_ID;
  return id ? `${graphBase()}/${id}` : `${graphBase()}/me`;
}

export async function igToken(ctx: any): Promise<string | null> {
  return (await ctx.runQuery(internal.igBot.storedToken, {})) ?? process.env.IG_ACCESS_TOKEN ?? null;
}

/** Usuario y nombre de una cuenta que nos escribió ("" si no se pudo). */
export async function perfilIg(ctx: any, igsid: string): Promise<{ username: string; name: string }> {
  try {
    const token = await igToken(ctx);
    if (!token) return { username: "", name: "" };
    const res = await fetch(`${graphBase()}/${encodeURIComponent(igsid)}?fields=username,name&access_token=${encodeURIComponent(token)}`);
    if (!res.ok) {
      // Queda en los logs para saber por qué (el 12/11 un alta salió sin nombre). El token va en la URL, no se loguea.
      console.warn(`[perfilIg] ${igsid}: Instagram ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
      return { username: "", name: "" };
    }
    const p: any = await res.json();
    return { username: String(p.username ?? ""), name: String(p.name ?? "") };
  } catch (err) {
    console.warn(`[perfilIg] ${igsid}: ${(err as Error).message}`);
    return { username: "", name: "" };
  }
}

/** Manda un DM (texto o imagen por URL). Devuelve "" si salió, o el error. */
export async function mandarDm(
  ctx: any,
  igsid: string,
  mensaje: { text: string } | { imagenUrl: string }
): Promise<string> {
  const token = await igToken(ctx);
  if (!token) return "falta IG_ACCESS_TOKEN";
  const message =
    "text" in mensaje ? { text: mensaje.text } : { attachment: { type: "image", payload: { url: mensaje.imagenUrl } } };
  try {
    const res = await fetch(`${accountUrl()}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: igsid }, message }),
    });
    if (res.ok) return "";
    return `Instagram ${res.status}: ${(await res.text()).slice(0, 300)}`;
  } catch (err) {
    return (err as Error).message;
  }
}
