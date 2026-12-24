import { Component, signal } from '@angular/core';
import { injectFileUpload, injectMutation } from 'ngx-convex';
import { api, type Id } from '../convex';
import { ErrorMessage } from '../ui/error-message';

@Component({
  selector: 'app-image-upload',
  imports: [ErrorMessage],
  template: `
    <div class="row">
      <label class="field">
        Images
        <input #picker type="file" accept="image/*" multiple (change)="uploadAll(picker)" data-testid="file-input" />
      </label>
      @if (upload.isUploading()) {
        <span class="muted" data-testid="upload-progress">{{ upload.progress() }}%</span>
      }
    </div>
    <app-error-message [error]="error()" data-testid="upload-error" />
    <p class="muted">Upload URL → POST blob → <code>saveImage</code> checks <code>_storage</code> metadata (image, ≤ 5 MB).</p>
  `,
})
export class ImageUpload {
  protected readonly upload = injectFileUpload(api.files.generateUploadUrl);
  private readonly save = injectMutation(api.files.saveImage);
  protected readonly error = signal<unknown>(undefined);

  /** One refused file does not stop the others. */
  protected async uploadAll(picker: HTMLInputElement): Promise<void> {
    this.error.set(undefined);
    for (const file of picker.files ?? []) {
      try {
        const storageId = (await this.upload.upload(file)) as Id<'_storage'>;
        await this.save({ storageId, name: file.name });
      } catch (cause) {
        this.error.set(cause);
      }
    }
    picker.value = '';
  }
}
