import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideConvexAuth } from 'ngx-convex';
import { FakeConvexClient, provideConvexTesting } from 'ngx-convex/testing';
import { authGuard } from './auth-guard';

@Component({ template: '' })
class Page {}

async function open(signedIn: boolean): Promise<string> {
  const convex = new FakeConvexClient();
  TestBed.configureTestingModule({
    providers: [
      provideConvexTesting(convex),
      provideConvexAuth({
        isLoading: signal(false),
        isAuthenticated: signal(signedIn),
        fetchAccessToken: () => Promise.resolve('token'),
      }),
      provideRouter([
        { path: 'login', component: Page },
        { path: 'todos', component: Page, canActivate: [authGuard] },
      ]),
    ],
  });
  const router = TestBed.inject(Router);
  const navigation = router.navigateByUrl('/todos');
  TestBed.tick();
  if (signedIn) await convex.resolveAuth(true);
  await navigation;
  return router.url;
}

describe('authGuard', () => {
  it('sends a visitor to the sign-in page, which comes back afterwards', async () => {
    expect(await open(false)).toBe('/login?next=%2Ftodos');
  });

  it('lets a signed-in user through', async () => {
    expect(await open(true)).toBe('/todos');
  });
});
