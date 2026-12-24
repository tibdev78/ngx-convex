import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { signIn, startBackend, upload } from "./test.setup";

describe("uploaded images", () => {
  it("records an image and serves it to its owner", async () => {
    const t = startBackend();
    const alice = await signIn(t);
    await alice.mutation(api.files.saveImage, { storageId: await upload(t), name: "a.png" });
    expect(await alice.query(api.files.list, {})).toMatchObject([{ name: "a.png", contentType: "image/png" }]);
  });

  it("refuses a file that is not an image, in the gallery and in the chat", async () => {
    const t = startBackend();
    const alice = await signIn(t);
    const storageId = await upload(t, "hello", "text/plain");
    await expect(alice.mutation(api.files.saveImage, { storageId, name: "a.txt" })).rejects.toThrow("INVALID_IMAGE");
    await expect(alice.mutation(api.messages.send, { channel: "general", body: "", imageId: storageId })).rejects.toThrow("INVALID_IMAGE");
  });

  it("refuses an image over 5 MB", async () => {
    const t = startBackend();
    const alice = await signIn(t);
    const storageId = await upload(t, "x".repeat(5 * 1024 * 1024 + 1));
    await expect(alice.mutation(api.files.saveImage, { storageId, name: "big.png" })).rejects.toThrow("INVALID_IMAGE");
  });

  it("does not let a user take, then delete, the file of someone else", async () => {
    const t = startBackend();
    const [alice, mallory] = [await signIn(t), await signIn(t)];
    const inGallery = await upload(t);
    const inChat = await upload(t);
    await alice.mutation(api.files.saveImage, { storageId: inGallery, name: "a.png" });
    await alice.mutation(api.messages.send, { channel: "general", body: "look", imageId: inChat });

    for (const storageId of [inGallery, inChat]) {
      await expect(mallory.mutation(api.files.saveImage, { storageId, name: "mine.png" })).rejects.toThrow("UPLOAD_ALREADY_USED");
      await expect(mallory.mutation(api.messages.send, { channel: "general", body: "", imageId: storageId })).rejects.toThrow("UPLOAD_ALREADY_USED");
    }
  });
});
