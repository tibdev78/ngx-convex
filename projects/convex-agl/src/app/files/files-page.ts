import { DecimalPipe } from '@angular/common';
import { Component, computed } from '@angular/core';
import { injectMutation, injectQuery } from 'ngx-convex';
import { api } from '../convex';
import { ErrorMessage } from '../ui/error-message';
import { ImageUpload } from './image-upload';

@Component({
  selector: 'app-files-page',
  imports: [ImageUpload, ErrorMessage, DecimalPipe],
  template: `
    <h1>File storage</h1>
    <section class="card"><app-image-upload /></section>
    <app-error-message [error]="error()" />
    <section class="gallery" aria-label="Gallery" data-testid="gallery">
      @for (image of images(); track image._id) {
        <figure class="card" data-testid="gallery-item">
          @if (image.url) {
            <img [src]="image.url" [alt]="image.name" />
          }
          <figcaption>
            <strong>{{ image.name }}</strong>
            <p class="muted">{{ image.contentType }} · {{ image.size / 1024 | number: '1.0-1' }} KB</p>
          </figcaption>
          <button class="danger" type="button" (click)="remove({ id: image._id })" [attr.aria-label]="'Delete ' + image.name">Delete</button>
        </figure>
      } @empty {
        <p class="muted">No images yet.</p>
      }
    </section>
  `,
  styles: `
    .gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--tile-width), 1fr)); gap: var(--space-4); }
    figure { margin: 0; }
    img { width: 100%; height: var(--tile-height); object-fit: cover; border-radius: var(--radius); }
  `,
})
export class FilesPage {
  protected readonly images = injectQuery(api.files.list);
  protected readonly remove = injectMutation(api.files.remove);
  protected readonly error = computed(() => this.images.error() ?? this.remove.error());
}
