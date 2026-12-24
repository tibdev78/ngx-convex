import { fromBase64URL, toBase64URL } from './base64url';

const bytes = (...values: number[]): ArrayBuffer => new Uint8Array(values).buffer;

describe('base64url', () => {
  it('uses the URL-safe alphabet, without padding', () => {
    // "+/+/" and "+w==" in plain base64.
    expect(toBase64URL(bytes(0xfb, 0xff, 0xbf))).toBe('-_-_');
    expect(toBase64URL(bytes(0xfb))).toBe('-w');
  });

  it.each([[[]], [[0]], [[1, 2]], [[251, 255, 191]], [[0, 127, 128, 255]]])('reads back %j', (values) => {
    expect([...new Uint8Array(fromBase64URL(toBase64URL(bytes(...values))))]).toEqual(values);
  });
});
