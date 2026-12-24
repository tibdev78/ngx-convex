const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/** Asks for a name and an email, and whether to share them with the client. */
export function consentPage(params: URLSearchParams): string {
  const hidden = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "scope"]
    .map((name) => `<input type="hidden" name="${name}" value="${escapeHtml(params.get(name) ?? "")}">`)
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Demo OIDC provider</title>
<style>
:root{--bg:#f4f4f7;--surface:#fff;--text:#1c1c28;--muted:#555;--control-border:#868c9e;--primary:#3b5bdb;--primary-text:#fff;--radius:6px;--space-1:4px;--space-2:8px;--space-3:12px;--space-6:28px;--form-width:360px;--text-sm:.9rem;--text-lg:1.2rem}
body{font-family:system-ui,sans-serif;background:var(--bg);color:var(--text);display:grid;place-items:center;min-height:100vh;margin:0}
form{background:var(--surface);border-radius:var(--radius);padding:var(--space-6);width:min(var(--form-width),90vw);display:grid;gap:var(--space-3)}
h1{font-size:var(--text-lg);margin:0}p{margin:0;color:var(--muted);font-size:var(--text-sm)}label{display:grid;gap:var(--space-1);font-size:var(--text-sm)}
input,button{padding:var(--space-2);border:1px solid var(--control-border);border-radius:var(--radius);background:var(--surface);font:inherit}
.row{display:flex;gap:var(--space-2);justify-content:flex-end}button{cursor:pointer}
button[value=allow]{background:var(--primary);color:var(--primary-text);border-color:var(--primary)}
</style></head>
<body><main><form method="post" action="/idp/authorize">
<h1>Demo OIDC provider</h1>
<p><strong>${escapeHtml(params.get("client_id") ?? "")}</strong> asks for your profile and email (scope: ${escapeHtml(params.get("scope") ?? "")}).</p>
${hidden}
<label>Name <input name="name" data-testid="idp-name" required value="Ada Lovelace"></label>
<label>Email <input name="email" type="email" data-testid="idp-email" required value="ada@example.test"></label>
<div class="row"><button name="decision" value="deny" data-testid="idp-deny" formnovalidate>Deny</button>
<button name="decision" value="allow" data-testid="idp-allow">Allow</button></div>
</form></main></body></html>`;
}
