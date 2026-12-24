import { TestBed } from '@angular/core/testing';
import { FakeConvexClient, provideConvexTesting } from 'ngx-convex/testing';
import { api } from '../convex';
import { JobForm } from './job-form';

async function render() {
  const convex = new FakeConvexClient();
  convex.onMutation(api.jobs.schedule, () => 'job');
  TestBed.configureTestingModule({ providers: [provideConvexTesting(convex)] });
  const fixture = TestBed.createComponent(JobForm);
  await fixture.whenStable();
  const get = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!;
  const schedule = async (delay: string) => {
    get('job-delay').value = delay;
    get('job-delay').dispatchEvent(new Event('input'));
    get('job-schedule').click();
    await fixture.whenStable();
  };
  return { convex, get, schedule };
}

describe('JobForm', () => {
  it('sends the delay in milliseconds', async () => {
    const { convex, schedule } = await render();
    await schedule('2');
    expect(convex.calls.at(-1)?.args).toEqual({ label: 'Say hello', delayMs: 2000 });
  });

  it.each([
    ['', 'A job needs a delay.'],
    ['-1', 'The delay cannot be negative.'],
  ])('refuses the delay "%s" and says why', async (delay, reason) => {
    const { convex, get, schedule } = await render();
    await schedule(delay);
    expect(convex.calls).toEqual([]);
    expect(get('job-error').textContent).toContain(reason);
  });
});
