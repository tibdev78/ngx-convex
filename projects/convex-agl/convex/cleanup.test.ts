import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, components, internal } from "./_generated/api";
import { type Backend, signIn, startBackend, upload } from "./test.setup";

const HOUR = 60 * 60 * 1000;
const storedFiles = (t: Backend) => t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).map(({ _id }) => _id));

describe("daily purges", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("deletes only the old files no document points at", async () => {
    const t = startBackend();
    const alice = await signIn(t);
    const [inGallery, inChat, orphan] = [await upload(t), await upload(t), await upload(t)];
    await alice.mutation(api.files.saveImage, { storageId: inGallery, name: "a.png" });
    await alice.mutation(api.messages.send, { channel: "general", body: "", imageId: inChat });
    vi.advanceTimersByTime(25 * HOUR);
    const recent = await upload(t);

    await t.mutation(internal.cleanup.purgeOrphanFiles, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const left = await storedFiles(t);
    expect(left).not.toContain(orphan);
    expect(left).toEqual([inGallery, inChat, recent]);
  });

  it("goes through every batch of files", async () => {
    const t = startBackend();
    for (let i = 0; i < 250; i++) await upload(t, `file ${i}`);
    vi.advanceTimersByTime(25 * HOUR);
    await t.mutation(internal.cleanup.purgeOrphanFiles, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await storedFiles(t)).toEqual([]);
  });

  it("deletes the expired sign-in rows, over several batches, and keeps the live ones", async () => {
    const t = startBackend();
    const { createRequest, claimRequest, purgeExpired } = components.demoAuth.lib;
    const request = (stateHash: string) => ({ stateHash, redirectTo: "/", codeVerifier: "v" });
    for (let i = 0; i < 201; i++) await t.mutation(createRequest, request(`old ${i}`));
    vi.advanceTimersByTime(HOUR);
    await t.mutation(createRequest, request("live"));

    await t.mutation(internal.cleanup.purgeExpiredSignIns, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    expect(await t.mutation(purgeExpired, {})).toEqual({ hasMore: false });
    expect(await t.mutation(claimRequest, { stateHash: "live" })).toEqual({ redirectTo: "/", codeVerifier: "v" });
  });
});
