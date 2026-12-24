import { TestBed } from '@angular/core/testing';
import { FakeConvexClient, provideConvexTesting } from 'ngx-convex/testing';
import { api } from '../convex';
import { SampleForm } from './sample-form';

async function insert(changes: Record<string, string> = {}) {
  const convex = new FakeConvexClient();
  convex.onMutation(api.lab.create, () => 'sample');
  TestBed.configureTestingModule({ providers: [provideConvexTesting(convex)] });
  const fixture = TestBed.createComponent(SampleForm);
  await fixture.whenStable();
  const get = (id: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!;
  for (const [id, value] of Object.entries(changes)) {
    get(id).value = value;
    get(id).dispatchEvent(new Event('input'));
  }
  get('lab-create').click();
  await fixture.whenStable();
  return { convex, error: get('lab-form-error').textContent.trim() };
}

describe('SampleForm', () => {
  it('turns the texts into Convex values', async () => {
    const { convex } = await insert({ 'lab-counts': 'a=1, wrong, b=2' });
    expect(convex.calls.at(-1)?.args).toMatchObject({ counts: { a: 1, b: 2 }, big: 9007199254740993n, note: null });
  });

  it.each([
    ['lab-big', 'not a number'],
    ['lab-extra', '{not json'],
  ])('shows why the text of %s is refused', async (id, text) => {
    const { convex, error } = await insert({ [id]: text });
    expect(convex.calls).toEqual([]);
    expect(error).not.toBe('');
  });
});
