const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/** Asks for a name and an email, and whether to share them with the client. */
export function consentPage(params: URLSearchParams): string {
  const hidden = ["client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "scope"]
    .map((name) => `<input type="hidden" name="${name}" value="${escapeHtml(params.get(name) ?? "")}">`)
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Demo OIDC provider</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f4f7;color:#1c1c28;display:grid;place-items:center;min-height:100vh;margin:0}
form{background:#fff;border-radius:12px;padding:28px;box-shadow:0 2px 12px #0002;width:min(360px,90vw);display:grid;gap:12px}
h1{font-size:1.2rem;margin:0}p{margin:0;color:#555;font-size:.9rem}label{display:grid;gap:4px;font-size:.9rem}
input{padding:8px;border:1px solid #ccc;border-radius:6px;font:inherit}.row{display:flex;gap:8px;justify-content:flex-end}
button{padding:8px 14px;border-radius:6px;border:1px solid #888;background:#fff;font:inherit;cursor:pointer}
button[value=allow]{background:#3b5bdb;color:#fff;border-color:#3b5bdb}</style></head>
<body><form method="post" action="/idp/authorize">
<h1>Demo OIDC provider</h1>
<p><strong>${escapeHtml(params.get("client_id") ?? "")}</strong> asks for your profile and email (scope: ${escapeHtml(params.get("scope") ?? "")}).</p>
${hidden}
<label>Name <input name="name" data-testid="idp-name" required value="Ada Lovelace"></label>
<label>Email <input name="email" type="email" data-testid="idp-email" required value="ada@example.test"></label>
<div class="row"><button name="decision" value="deny" data-testid="idp-deny" formnovalidate>Deny</button>
<button name="decision" value="allow" data-testid="idp-allow">Allow</button></div>
</form></body></html>`;
}
