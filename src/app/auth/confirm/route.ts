import { NextRequest, NextResponse } from "next/server";

const appScheme = "com.example.eduethiopia://auth/confirm";

function confirmationPage(tokenHash: string, initialCopy: string) {
  const safeToken = JSON.stringify(tokenHash).replaceAll("<", "\\u003c");
  const appHref = tokenHash ? `${appScheme}?token_hash=${encodeURIComponent(tokenHash)}&type=email` : "#";
  const safeCopy = initialCopy.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character]!));
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Email confirmation · Edu Ethiopia</title><style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f5ef;color:#1e3028;font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;padding:24px}.card{width:min(100%,480px);background:#fff;border:1px solid #e5e9e1;border-radius:28px;padding:38px 30px;text-align:center;box-shadow:0 18px 60px #173b2712}.logo{width:70px;height:70px;object-fit:contain;border-radius:50%}.brand{font-weight:750;font-size:20px;margin:8px 0 22px}.icon{width:58px;height:58px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;color:#087b50;background:#e6f4ec;font-size:28px}.title{font-size:25px;line-height:1.25;margin:0 0 10px}.copy{color:#65736a;margin:0 auto 22px}.actions{display:grid;gap:10px}.button{display:block;border:0;border-radius:13px;background:#087b50;color:white;font-weight:700;text-decoration:none;padding:13px 18px;cursor:pointer;font:inherit}.secondary{background:white;color:#087b50;border:1px solid #bdd6c8}.hint{font-size:13px;color:#7b857f;margin-top:18px;min-height:24px}</style></head><body><main class="card"><img class="logo" src="/edu-ethiopia-logo.jpg" alt="Edu Ethiopia"><div class="brand">Edu Ethiopia</div><div class="icon" id="icon">✉</div><h1 class="title" id="title">Verify your email address</h1><p class="copy" id="copy">${safeCopy} If the link has already been used or expired, return to the app and request another verification email.</p><div class="actions"><a class="button" id="openApp" href="${appHref}">Open Edu Ethiopia App</a><button class="button secondary" id="verify">Verify on this page</button></div><p class="hint" id="hint">If the app does not open, verify on this page, then return to the app and sign in.</p></main><script>
const tokenHash=${safeToken};const button=document.getElementById('verify');const open=document.getElementById('openApp');const title=document.getElementById('title');const copy=document.getElementById('copy');const hint=document.getElementById('hint');const icon=document.getElementById('icon');if(!tokenHash){button.disabled=true;open.hidden=true;title.textContent='We could not verify this link';copy.textContent='This confirmation link is missing or invalid. Request a new link from the Edu Ethiopia app.';}button.addEventListener('click',async()=>{button.disabled=true;title.textContent='Verifying your email address…';hint.textContent='Please wait while we securely check the confirmation link.';try{const response=await fetch('/api/auth/email-confirm/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token_hash:tokenHash}),cache:'no-store'});if(response.ok){icon.textContent='✓';title.textContent='Email verified successfully!';copy.textContent='Your Edu Ethiopia account has been confirmed. You can now sign in to the Edu Ethiopia app.';open.href='com.example.eduethiopia://auth/signin';hint.textContent='Open the app above. If it does not open, return to the app and sign in.';button.hidden=true;}else if(response.status>=500){title.textContent='Temporary verification problem';copy.textContent='We could not complete verification right now. Please try again.';hint.textContent='You can retry here or open the app to verify the link there.';button.disabled=false;}else{title.textContent='This verification link has expired or was already used';copy.textContent='Request a new verification email from the Edu Ethiopia app, or return to the app and try signing in if you already confirmed your address.';hint.textContent='Supabase did not accept this confirmation link.';button.hidden=true;}}catch{title.textContent='Temporary verification problem';copy.textContent='We could not complete verification right now. Please try again.';hint.textContent='Check your internet connection and retry.';button.disabled=false;}});
</script></body></html>`;
  return html;
}

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash") ?? "";
  const validShape = tokenHash.length >= 20 && tokenHash.length <= 2048;
  const html = confirmationPage(
    validShape ? tokenHash : "",
    validShape
      ? "Your email is not confirmed yet. Choose to open the app or verify securely on this page."
      : "This confirmation link is missing or invalid.",
  );
  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
