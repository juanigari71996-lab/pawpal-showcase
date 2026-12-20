/**
 * #73 (versión 23/11): "Entraron en la semana" del mail semanal (feedbackDigest.metrics) daba siempre 0 porque
 * `users.lastLoginAt` estaba en el esquema pero nadie lo escribía. La app llama a registrarEntrada al abrir con sesión
 * y al volver a primer plano (src/components/auth/entrada-en-cuenta.tsx). Como la sesión dura semanas, "entrar" es
 * abrir la app con sesión, no solo escribir la contraseña.
 * Se escribe como mucho una vez cada 6 horas por persona, para no tocar el usuario (y recargar sus consultas) a cada rato.
 */
import { mutation } from "./_generated/server";
import { resolveUser } from "./_helpers/auth";

export const CADA_MS = 6 * 60 * 60 * 1000;

export const registrarEntrada = mutation({
  args: {},
  // true si la cuenta existe (la haya escrito o no); false si todavía no hay usuario (recién registrado) y conviene reintentar
  handler: async (ctx): Promise<boolean> => {
    const user = await resolveUser(ctx);
    if (!user || user.deletedAt) return false;
    const ahora = Date.now();
    if ((user.lastLoginAt ?? 0) > ahora - CADA_MS) return true;
    await ctx.db.patch(user._id, { lastLoginAt: ahora });
    return true;
  },
});
