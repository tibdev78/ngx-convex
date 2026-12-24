import { computed, signal, type Signal } from '@angular/core';
import { CONVEX_CLIENT } from '../core/config';
import type { MutationReference, WithInjector } from '../core/types';
import { resolveInjector } from '../util/compat';
import { toError } from '../util/error';

export type UploadStatus = 'idle' | 'uploading' | 'success' | 'error';

export interface FileUpload {
  /** Uploads one file to Convex storage and resolves with its `Id<"_storage">`. */
  upload(file: Blob, options?: { signal?: AbortSignal }): Promise<string>;
  readonly status: Signal<UploadStatus>;
  /** 0 → 1 for the current upload. */
  readonly progress: Signal<number>;
  readonly error: Signal<Error | undefined>;
  readonly storageId: Signal<string | undefined>;
  readonly isUploading: Signal<boolean>;
}

interface UploadState {
  status: UploadStatus;
  progress: number;
  error?: Error;
  storageId?: string;
}

/**
 * Convex file storage upload (`generateUploadUrl` → POST → `storageId`), with
 * progress. `generateUploadUrl` is your mutation returning
 * `ctx.storage.generateUploadUrl()`; store the id with another mutation.
 */
export function injectFileUpload(
  generateUploadUrl: MutationReference,
  options: WithInjector = {},
): FileUpload {
  const injector = resolveInjector(options.injector);
  const client = injector.get(CONVEX_CLIENT);
  const state = signal<UploadState>({ status: 'idle', progress: 0 });
  let latest = 0;

  const upload = async (file: Blob, { signal: abort }: { signal?: AbortSignal } = {}): Promise<string> => {
    const id = ++latest;
    // The signals follow the latest upload; each promise follows its own.
    const patch = (next: Partial<UploadState>) => {
      if (id === latest) state.update((current) => ({ ...current, ...next }));
    };
    patch({ status: 'uploading', progress: 0, error: undefined });
    try {
      throwIfAborted(abort);
      const url = (await client.mutation(generateUploadUrl, {})) as string;
      throwIfAborted(abort);
      const storageId = await postFile(url, file, (progress) => patch({ progress }), abort);
      patch({ status: 'success', progress: 1, storageId });
      return storageId;
    } catch (e) {
      const error = toError(e);
      patch({ status: 'error', error });
      throw error;
    }
  };

  return {
    upload,
    status: computed(() => state().status),
    progress: computed(() => state().progress),
    error: computed(() => state().error),
    storageId: computed(() => state().storageId),
    isUploading: computed(() => state().status === 'uploading'),
  };
}

const ABORTED = 'Upload aborted';

function throwIfAborted(abort?: AbortSignal): void {
  if (abort?.aborted) throw new Error(ABORTED);
}

/** POSTs a file to a Convex upload URL. Uses XHR for progress events. */
function postFile(
  url: string,
  file: Blob,
  onProgress: (fraction: number) => void,
  abort?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    if (file.type) xhr.setRequestHeader('Content-Type', file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`Upload failed with HTTP ${xhr.status}: ${xhr.responseText}`));
        return;
      }
      try {
        const body: unknown = JSON.parse(xhr.responseText);
        if (typeof body !== 'object' || body === null || !('storageId' in body) || typeof body.storageId !== 'string') {
          throw new Error(`Upload response has no storageId: ${xhr.responseText}`);
        }
        resolve(body.storageId);
      } catch (e) {
        reject(toError(e));
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed: network error'));
    xhr.onabort = () => reject(new Error(ABORTED));
    const onAbort = () => xhr.abort();
    abort?.addEventListener('abort', onAbort);
    xhr.onloadend = () => abort?.removeEventListener('abort', onAbort);
    xhr.send(file);
  });
}
