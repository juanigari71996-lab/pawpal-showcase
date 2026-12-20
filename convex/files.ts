import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { resolveUser, isAdmin } from "./_helpers/auth";

// Generate a signed URL so the client can upload a file directly to Convex Storage.
export const generateUploadUrl = mutation({
  handler: async (ctx) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId) throw new Error("Por favor iniciá sesión para continuar");
    return await ctx.storage.generateUploadUrl();
  },
});

// Resolve a storageId to a permanent CDN URL.
// Kept as mutation for frontend compatibility (useMutation call sites).
export const getStorageUrl = mutation({
  args: { storageId: v.string() },
  handler: async (ctx, args) => {
    const user = await resolveUser(ctx);
    if (!user) throw new Error("Por favor iniciá sesión para continuar");
    // Only resolves a file the caller just uploaded (upload flow) unless admin.
    // Older files (e.g. DNI photos of other users) can't be turned into links by id.
    const meta = await ctx.db.system.get(args.storageId as Id<"_storage">);
    if (!meta) throw new Error("No se pudo obtener la URL de la imagen");
    const TEN_MIN = 10 * 60 * 1000;
    if (!isAdmin(user) && Date.now() - meta._creationTime > TEN_MIN) {
      throw new Error("No se pudo obtener la URL de la imagen");
    }
    const url = await ctx.storage.getUrl(args.storageId as Id<"_storage">);
    if (!url) throw new Error("No se pudo obtener la URL de la imagen");
    return url;
  },
});
