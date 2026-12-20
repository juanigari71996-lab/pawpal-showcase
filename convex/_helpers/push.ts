import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";

/**
 * Sends a push notification to every device of a user (Android via FCM, iPhone via APNs).
 * Fire-and-forget: scheduled right after the mutation commits, never blocks or fails it.
 * `grupo` collapses repeated pushes (e.g. one per chat) so the phone shows the latest only.
 */
export async function programarPush(
  ctx: MutationCtx,
  args: { userId: Id<"users">; title: string; body: string; link?: string; grupo?: string }
) {
  try {
    await ctx.scheduler.runAfter(0, internal.pushEnvio.enviar, args);
  } catch (err) {
    console.error("programarPush:", err);
  }
}
