const appScheme = "com.example.eduethiopia://auth/recovery";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  }[character]!));
}

function recoveryBridgePage(tokenHash: string, hasError: boolean) {
  const valid = !hasError && tokenHash.length >= 20 && tokenHash.length <= 2048 && !/\s/.test(tokenHash);
  const appHref = valid ? `${appScheme}?token_hash=${encodeURIComponent(tokenHash)}&type=recovery` : "";
  const escapedHref = escapeHtml(appHref);
  const title = valid ? "Continue in Edu Ethiopia" : "Invalid or expired recovery link";
  const copy = valid
    ? "Tap the button below on your Android device to open the Edu Ethiopia app and set a new password."
    : "This password recovery link is missing or invalid. Open the Edu Ethiopia Android app and request a new password reset email.";
  const actionBlock = valid
    ? `<div class="actions"><a class="button" id="openApp" href="${escapedHref}">Open Edu Ethiopia App</a></div><p class="hint">Make sure Edu Ethiopia is installed on this Android device. This one-time link is verified inside the app before your password can be updated.</p>`
    : `<p class="hint">For your security, student password resets can only be completed inside the Edu Ethiopia Android app.</p>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Password recovery · Edu Ethiopia</title><style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f2e9;color:#0d2923;font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;padding:24px}.card{width:min(100%,480px);background:#fff;border:1px solid #e5e9e1;border-radius:24px;padding:38px 30px;text-align:center;box-shadow:0 18px 60px #173b2712}.logo{width:70px;height:70px;object-fit:contain;border-radius:50%}.brand{font-weight:750;font-size:20px;margin:8px 0 22px}.icon{width:58px;height:58px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;color:${valid ? "#153d32" : "#991b1b"};background:${valid ? "#e6f4ec" : "#fee2e2"};font-size:26px}.title{font-size:24px;line-height:1.25;margin:0 0 10px}.copy{color:#5d665b;margin:0 auto 22px}.actions{display:grid;gap:10px}.button{display:block;border:1px solid #c5a46d;border-radius:13px;background:#153d32;color:#fff;font-weight:700;text-decoration:none;padding:14px 18px;font:inherit}.hint{font-size:13px;color:#5d665b;margin-top:18px;min-height:24px}</style></head><body><main class="card"><img class="logo" src="/edu-ethiopia-logo.jpg" alt="Edu Ethiopia"><div class="brand">Edu Ethiopia</div><div class="icon">${valid ? "🔑" : "!"}</div><h1 class="title">${escapeHtml(title)}</h1><p class="copy">${escapeHtml(copy)}</p>${actionBlock}</main></body></html>`;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const tokenHash = params.get("token_hash") ?? "";
  const type = params.get("type");
  const hasError = params.has("error") || params.has("error_code") || type !== "recovery";
  const html = recoveryBridgePage(tokenHash, hasError);

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    },
  });
}
