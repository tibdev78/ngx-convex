import { flush, setup } from '../../test/helpers';
import { fakeMutation } from '../../../testing/src/fake-convex-client';
import { injectFileUpload } from './inject-file-upload';

const generateUploadUrl = fakeMutation<string>('files:generateUploadUrl');
const FILE = new Blob(['hello'], { type: 'text/plain' });

/** Stands in for the browser's XHR: the test decides when a request ends. */
class FakeXhr {
  static sent: FakeXhr[] = [];
  status = 0;
  responseText = '';
  upload: { onprogress?: (e: { lengthComputable: boolean; loaded: number; total: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  onloadend?: () => void;
  readonly open = vi.fn();
  readonly setRequestHeader = vi.fn();
  readonly abort = vi.fn(() => {
    this.onabort?.();
    this.onloadend?.();
  });
  send(): void {
    FakeXhr.sent.push(this);
  }
  respond(status: number, body: string): void {
    this.status = status;
    this.responseText = body;
    this.onload?.();
    this.onloadend?.();
  }
}

function uploadSetup() {
  const { convex, injector } = setup();
  convex.onMutation(generateUploadUrl, () => 'https://upload.test');
  return { convex, files: injectFileUpload(generateUploadUrl, { injector }) };
}

describe('injectFileUpload', () => {
  beforeEach(() => {
    FakeXhr.sent = [];
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('uploads a file, with progress', async () => {
    const { files } = uploadSetup();
    const done = files.upload(FILE);
    await flush();
    const [xhr] = FakeXhr.sent;
    expect(xhr.open).toHaveBeenCalledWith('POST', 'https://upload.test');
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
    expect(files.progress()).toBe(0.25);
    expect(files.isUploading()).toBe(true);
    xhr.respond(200, '{"storageId":"s1"}');
    expect(await done).toBe('s1');
    expect(files.status()).toBe('success');
    expect(files.storageId()).toBe('s1');
  });

  it('reports an HTTP failure and an answer without storageId', async () => {
    const { files } = uploadSetup();
    for (const [status, body, message] of [[500, 'no', 'HTTP 500'], [200, '{}', 'no storageId']] as const) {
      const failed = expect(files.upload(FILE)).rejects.toThrow(message);
      await flush();
      FakeXhr.sent.at(-1)?.respond(status, body);
      await failed;
      expect(files.status()).toBe('error');
    }
  });

  it('sends nothing when the signal is already aborted', async () => {
    const { convex, files } = uploadSetup();
    void files.upload(FILE, { signal: AbortSignal.abort() }).catch(() => undefined);
    await flush();
    expect(convex.calls).toEqual([]);
    expect(FakeXhr.sent).toEqual([]);
    expect(files.error()?.message).toBe('Upload aborted');
  });

  it('sends nothing when aborted while the upload URL is requested', async () => {
    const { convex, files } = uploadSetup();
    const controller = new AbortController();
    convex.onMutation(generateUploadUrl, () => {
      controller.abort();
      return 'https://upload.test';
    });
    void files.upload(FILE, { signal: controller.signal }).catch(() => undefined);
    await flush();
    expect(FakeXhr.sent).toEqual([]);
    expect(files.status()).toBe('error');
  });

  it('aborts the request in flight, and lets go of the signal afterwards', async () => {
    const { files } = uploadSetup();
    const controller = new AbortController();
    const aborted = expect(files.upload(FILE, { signal: controller.signal })).rejects.toThrow('Upload aborted');
    await flush();
    controller.abort();
    await aborted;

    const other = new AbortController();
    const done = files.upload(FILE, { signal: other.signal });
    await flush();
    const xhr = FakeXhr.sent[1];
    xhr.respond(200, '{"storageId":"s2"}');
    await done;
    other.abort();
    expect(xhr.abort).not.toHaveBeenCalled();
  });

  it('reflects the latest upload when two overlap', async () => {
    const { files } = uploadSetup();
    const first = files.upload(FILE);
    const second = files.upload(FILE);
    await flush();
    const [a, b] = FakeXhr.sent;
    b.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
    a.respond(200, '{"storageId":"first"}');
    expect(await first).toBe('first');
    expect(files.isUploading()).toBe(true);
    expect(files.progress()).toBe(0.5);
    b.respond(200, '{"storageId":"second"}');
    await second;
    expect(files.storageId()).toBe('second');
  });
});
