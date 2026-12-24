export const redirect = (url: string) => new Response(null, { status: 302, headers: { Location: url } });

export function withParams(base: string, params: Record<string, string>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}
