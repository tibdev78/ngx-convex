import { Component } from '@angular/core';
import { NoteList } from './note-list';
import { NoteSearch } from './note-search';

@Component({
  selector: 'app-notes-page',
  imports: [NoteList, NoteSearch],
  template: `
    <h1>Vector search</h1>
    <section class="card"><app-note-list /></section>
    <section class="card"><app-note-search /></section>
  `,
})
export class NotesPage {}
