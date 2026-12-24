import { Component, signal } from '@angular/core';
import { ProjectList } from './project-list';
import type { TodoFilter } from './todo';
import { TodoForm } from './todo-form';
import { TodoList } from './todo-list';
import { TodoSearch } from './todo-search';

@Component({
  selector: 'app-todos-page',
  imports: [TodoForm, TodoList, ProjectList, TodoSearch],
  template: `
    <h1>Todos</h1>
    <section class="card"><app-todo-form [filter]="filter()" /></section>
    <section class="card"><app-todo-list [(filter)]="filter" /></section>
    <section class="card"><app-project-list /></section>
    <section class="card"><app-todo-search /></section>
  `,
})
export class TodosPage {
  protected readonly filter = signal<TodoFilter>('all');
}
