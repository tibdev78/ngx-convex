import { ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** True when a document of the app points at this blob. */
export async function isReferenced(ctx: QueryCtx, storageId: Id<"_storage">): Promise<boolean> {
  const image = await ctx.db.query("images").withIndex("by_storage", (q) => q.eq("storageId", storageId)).first();
  if (image) return true;
  const message = await ctx.db.query("messages").withIndex("by_image", (q) => q.eq("imageId", storageId)).first();
  return message !== null;
}

/**
 * Throws unless the blob is an image that no document uses yet. Convex does not
 * record who uploaded a blob, so the first document to point at it owns it:
 * nobody can attach, then delete, the file of someone else.
 *
 * A refused blob is not deleted here: throwing rolls the whole mutation back,
 * `storage.delete` included. The daily purge collects it (see ./cleanup.ts).
 */
export async function assertNewImage(ctx: MutationCtx, storageId: Id<"_storage">): Promise<void> {
  const meta = await ctx.db.system.get("_storage", storageId);
  if (!meta) throw new ConvexError({ code: "UPLOAD_NOT_FOUND" });
  if (!meta.contentType?.startsWith("image/") || meta.size > MAX_IMAGE_BYTES) {
    throw new ConvexError({ code: "INVALID_IMAGE", message: "Images only, 5 MB max." });
  }
  if (await isReferenced(ctx, storageId)) throw new ConvexError({ code: "UPLOAD_ALREADY_USED" });
}
