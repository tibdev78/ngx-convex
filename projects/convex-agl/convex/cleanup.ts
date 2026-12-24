/** Daily purges, run by ./crons.ts. Each works in batches and schedules the next one. */
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { isReferenced } from "./uploads";

const DAY = 24 * 60 * 60 * 1000;
const FILES_PER_BATCH = 100;

/**
 * Deletes the blobs no document points at, once they are a day old: refused or
 * abandoned uploads, and the files written by the Lab page. The delay leaves an
 * upload in progress the time to be recorded.
 */
export const purgeOrphanFiles = internalMutation({
  args: { before: v.optional(v.number()), cursor: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { before = Date.now() - DAY, cursor = null }) => {
    const { page, isDone, continueCursor } = await ctx.db.system
      .query("_storage")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", before))
      .paginate({ cursor, numItems: FILES_PER_BATCH });
    for (const { _id } of page) {
      if (!(await isReferenced(ctx, _id))) await ctx.storage.delete(_id);
    }
    if (!isDone) await ctx.scheduler.runAfter(0, internal.cleanup.purgeOrphanFiles, { before, cursor: continueCursor });
    return null;
  },
});

/** Deletes the sign-in requests, codes, tokens and tickets that expired unclaimed. */
export const purgeExpiredSignIns = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const { hasMore } = await ctx.runMutation(components.demoAuth.lib.purgeExpired, {});
    if (hasMore) await ctx.scheduler.runAfter(0, internal.cleanup.purgeExpiredSignIns, {});
    return null;
  },
});
