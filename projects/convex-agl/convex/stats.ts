import type { MutationCtx, QueryCtx } from "./_generated/server";

/** A named counter of the `stats` table; null until its first bump. */
export function getStat(ctx: QueryCtx, key: string) {
  return ctx.db.query("stats").withIndex("by_key", (q) => q.eq("key", key)).unique();
}

/** Adds `by` to a named counter, creating it when needed. */
export async function bumpStat(ctx: MutationCtx, key: string, by = 1): Promise<void> {
  const stat = await getStat(ctx, key);
  if (stat) await ctx.db.patch(stat._id, { value: stat.value + by, updatedAt: Date.now() });
  else await ctx.db.insert("stats", { key, value: by, updatedAt: Date.now() });
}
