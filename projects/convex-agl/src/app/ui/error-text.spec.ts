import { ConvexError } from 'convex/values';
import { errorText } from './error-text';
import { submitCall } from './submit-call';

describe('errorText', () => {
  it.each([
    ['nothing', undefined, ''],
    ['the message of a ConvexError', new ConvexError({ code: 'TOO_BIG', message: 'Too big.' }), 'Too big.'],
    ['the code of a ConvexError without a message', new ConvexError({ code: 'TOO_BIG' }), 'TOO_BIG'],
    ['the text of a ConvexError', new ConvexError('Refused'), 'Refused'],
    ['any other error', new Error('Offline'), 'Offline'],
    ['a Convex Auth code', { error: 'INVALID_CREDENTIALS' }, 'invalid credentials'],
    ['the cause of a Convex Auth error', { error: 'OTHER_ERROR', cause: new Error('Offline') }, 'Offline'],
  ])('reads %s', (_case, error, text) => expect(errorText(error)).toBe(text));
});

describe('submitCall', () => {
  it('has nothing to report for a call that succeeds', async () => {
    expect(await submitCall(Promise.resolve({ success: true }))).toBeUndefined();
    expect(await submitCall(Promise.resolve(null))).toBeUndefined();
  });

  it('reports a returned and a thrown failure the same way', async () => {
    const failure = { kind: 'server', message: 'expired' };
    expect(await submitCall(Promise.resolve({ success: false, userError: { error: 'EXPIRED' } }))).toEqual(failure);
    expect(await submitCall(Promise.reject(new Error('expired')))).toEqual(failure);
  });
});
