import { internalMutation } from "./_generated/server";
import { v } from "convex/values";
import { Scrypt } from "lucia";
import { hashClave, verificarClave } from "./_helpers/clave";

/**
 * Diagnóstico de #100, solo con `npx convex run claveDiagnostico:probar`: calcula y revisa una contraseña al azar
 * dentro de una mutación, que es donde Convex Auth lo hace (límite de 1 s). No lee ni escribe nada en la base.
 * "wasm" = lo que usa la app desde el arreglo; "lucia" = lo de antes (si se corta por tiempo, la app no dejaba entrar).
 */
export const probar = internalMutation({
  args: { cual: v.union(v.literal("wasm"), v.literal("lucia")) },
  handler: async (_ctx, { cual }) => {
    const azar = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    if (cual === "lucia") {
      await new Scrypt().hash(azar);
      return { cual, ok: true };
    }
    const guardado = await hashClave(azar);
    const ok = (await verificarClave(azar, guardado)) && !(await verificarClave(azar + "x", guardado));
    return { cual, ok };
  },
});
