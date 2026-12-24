import type { Type } from '@angular/core';
import type { Routes } from '@angular/router';
import { authGuard } from './sign-in/auth-guard';

const page = (title: string, loadComponent: () => Promise<Type<unknown>>) => ({ title, loadComponent });

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'todos' },
  // Public pages: sign-in, links from the auth emails, fake mailbox, diagnostics.
  { path: 'login', ...page('Sign in', () => import('./sign-in/login-page').then((m) => m.LoginPage)) },
  { path: 'auth/validate-email', ...page('Confirm email', () => import('./email-links/validate-email-page').then((m) => m.ValidateEmailPage)) },
  { path: 'auth/confirm-email-change', ...page('Confirm new email', () => import('./email-links/confirm-email-change-page').then((m) => m.ConfirmEmailChangePage)) },
  { path: 'auth/reset-password', ...page('Reset password', () => import('./email-links/reset-password-page').then((m) => m.ResetPasswordPage)) },
  { path: 'mail', ...page('Mail', () => import('./mail/mail-page').then((m) => m.MailPage)) },
  { path: 'system', ...page('System', () => import('./system/system-page').then((m) => m.SystemPage)) },
  // Signed-in pages.
  {
    path: '',
    canActivateChild: [authGuard],
    children: [
      { path: 'account', ...page('Account', () => import('./account/account-page').then((m) => m.AccountPage)) },
      { path: 'todos', ...page('Todos', () => import('./todos/todos-page').then((m) => m.TodosPage)) },
      { path: 'chat', ...page('Chat', () => import('./chat/chat-page').then((m) => m.ChatPage)) },
      { path: 'data', ...page('Data', () => import('./data/data-page').then((m) => m.DataPage)) },
      { path: 'files', ...page('Files', () => import('./files/files-page').then((m) => m.FilesPage)) },
      { path: 'notes', ...page('Notes', () => import('./notes/notes-page').then((m) => m.NotesPage)) },
      { path: 'jobs', ...page('Jobs', () => import('./jobs/jobs-page').then((m) => m.JobsPage)) },
      { path: 'lab', ...page('Lab', () => import('./lab/lab-page').then((m) => m.LabPage)) },
    ],
  },
];
