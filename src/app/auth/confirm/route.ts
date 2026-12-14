const appScheme = "com.example.eduethiopia://auth/confirm";

type Lang = "en" | "am";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  }[character]!));
}

function initialLanguage(request: Request, params: URLSearchParams): Lang {
  const queryLang = params.get("lang");
  if (queryLang === "am" || queryLang === "en") return queryLang;
  const cookieHeader = request.headers.get("cookie") ?? "";
  if (/(?:^|;\s*)eduethiopia_lang=am(?:;|$)/.test(cookieHeader)) return "am";
  return "en";
}

const copy = {
  en: {
    pageTitle: "Email confirmation · Edu Ethiopia",
    toggleLabel: "አማርኛ",
    toggleAria: "Switch to Amharic",
    initialTitle: "Verify your email address",
    validCopy: "Your email is not confirmed yet. Choose to open the app or verify securely on this page. If the link has already been used or expired, return to the app and request another verification email.",
    missingTitle: "We could not verify this link",
    missingCopy: "This confirmation link is missing or invalid. Request a new link from the Edu Ethiopia app.",
    openApp: "Open Edu Ethiopia App",
    verifyBtn: "Verify on this page",
    initialHint: "If the app does not open, verify on this page, then return to the app and sign in.",
    verifyingTitle: "Verifying your email address…",
    verifyingHint: "Please wait while we securely check the confirmation link.",
    successTitle: "Email verified successfully!",
    successCopy: "Your Edu Ethiopia account has been confirmed. You can now sign in to the Edu Ethiopia app.",
    successHint: "Open the app above. If it does not open, return to the app and sign in.",
    tempTitle: "Temporary verification problem",
    tempCopy: "We could not complete verification right now. Please try again.",
    tempHint: "You can retry here or open the app to verify the link there.",
    netHint: "Check your internet connection and retry.",
    expiredTitle: "This verification link has expired or was already used",
    expiredCopy: "Request a new verification email from the Edu Ethiopia app, or return to the app and try signing in if you already confirmed your address.",
    expiredHint: "Supabase did not accept this confirmation link.",
  },
  am: {
    pageTitle: "የኢሜይል ማረጋገጫ · Edu Ethiopia",
    toggleLabel: "English",
    toggleAria: "ወደ እንግሊዝኛ ቀይር",
    initialTitle: "የኢሜይል አድራሻዎን ያረጋግጡ",
    validCopy: "ኢሜይልዎ ገና አልተረጋገጠም። መተግበሪያውን መክፈት ወይም በዚህ ገጽ ላይ በደህንነት ማረጋገጥ ይችላሉ። አገናኙ ቀድሞውኑ ጥቅም ላይ ከዋለ ወይም ጊዜው ካለፈበት፣ ወደ መተግበሪያው ተመልሰው ሌላ የማረጋገጫ ኢሜይል ይጠይቁ።",
    missingTitle: "ይህን አገናኝ ማረጋገጥ አልቻልንም",
    missingCopy: "ይህ የማረጋገጫ አገናኝ ጎድሏል ወይም ልክ አይደለም። ከEdu Ethiopia መተግበሪያ አዲስ አገናኝ ይጠይቁ።",
    openApp: "የEdu Ethiopia መተግበሪያን ክፈት",
    verifyBtn: "በዚህ ገጽ ላይ ያረጋግጡ",
    initialHint: "መተግበሪያው ካልተከፈተ በዚህ ገጽ ላይ ያረጋግጡ፣ ከዚያ ወደ መተግበሪያው ተመልሰው ይግቡ።",
    verifyingTitle: "የኢሜይል አድራሻዎ በመረጋገጥ ላይ ነው…",
    verifyingHint: "የማረጋገጫ አገናኙን በደህንነት እስክንፈትሽ ድረስ እባክዎ ይጠብቁ።",
    successTitle: "ኢሜይልዎ በተሳካ ሁኔታ ተረጋግጧል!",
    successCopy: "የEdu Ethiopia መለያዎ ተረጋግጧል። አሁን ወደ Edu Ethiopia መተግበሪያ መግባት ይችላሉ።",
    successHint: "ከላይ ያለውን ቁልፍ በመጫን መተግበሪያውን ይክፈቱ። ካልተከፈተ ወደ መተግበሪያው ተመልሰው ይግቡ።",
    tempTitle: "ጊዜያዊ የማረጋገጫ ችግር",
    tempCopy: "አሁን ማረጋገጡን ማጠናቀቅ አልቻልንም። እባክዎ እንደገና ይሞክሩ።",
    tempHint: "እዚህ እንደገና መሞከር ወይም መተግበሪያውን ከፍተው ማረጋገጥ ይችላሉ።",
    netHint: "የኢንተርኔት ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    expiredTitle: "ይህ የማረጋገጫ አገናኝ ጊዜው አልፎበታል ወይም ቀድሞውኑ ጥቅም ላይ ውሏል",
    expiredCopy: "ከEdu Ethiopia መተግበሪያ አዲስ የማረጋገጫ ኢሜይል ይጠይቁ፣ ወይም ቀድሞውኑ ካረጋገጡ ወደ መተግበሪያው ተመልሰው ለመግባት ይሞክሩ።",
    expiredHint: "አገናኙ ሊረጋገጥ አልቻለም።",
  },
} as const;

function confirmationPage(tokenHash: string, lang: Lang, hasExplicitQueryLang: boolean) {
  const valid = tokenHash.length > 0;
  const safeToken = JSON.stringify(tokenHash).replaceAll("<", "\\u003c");
  const appHref = valid ? `${appScheme}?token_hash=${encodeURIComponent(tokenHash)}&type=email` : "#";
  const t = copy[lang];
  const serializedCopy = JSON.stringify(copy).replaceAll("<", "\\u003c");

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${escapeHtml(t.pageTitle)}</title><style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f2e9;color:#0d2923;font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;padding:24px}.card{width:min(100%,480px);background:#fff;border:1px solid #e5e9e1;border-radius:28px;padding:26px 30px 38px;text-align:center;box-shadow:0 18px 60px #173b2712}.topbar{display:flex;justify-content:flex-end;margin-bottom:8px}.lang-btn{appearance:none;border:1px solid #c5a46d;background:#f5f2e9;color:#153d32;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer}.lang-btn:hover{background:#ece6d5}.logo{width:70px;height:70px;object-fit:contain;border-radius:50%}.brand{font-weight:750;font-size:20px;margin:8px 0 22px}.icon{width:58px;height:58px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;color:#153d32;background:#e6f4ec;font-size:28px}.title{font-size:25px;line-height:1.25;margin:0 0 10px}.copy{color:#5d665b;margin:0 auto 22px}.actions{display:grid;gap:10px}.button{display:block;border:1px solid #c5a46d;border-radius:13px;background:#153d32;color:white;font-weight:700;text-decoration:none;padding:13px 18px;cursor:pointer;font:inherit}.secondary{background:white;color:#153d32;border:1px solid #c5a46d}.hint{font-size:13px;color:#5d665b;margin-top:18px;min-height:24px}</style></head><body><main class="card"><div class="topbar"><button type="button" class="lang-btn" id="langToggle" aria-label="${escapeHtml(t.toggleAria)}">${escapeHtml(t.toggleLabel)}</button></div><img class="logo" src="/edu-ethiopia-logo.jpg" alt="Edu Ethiopia"><div class="brand">Edu Ethiopia</div><div class="icon" id="icon">✉</div><h1 class="title" id="title">${escapeHtml(valid ? t.initialTitle : t.missingTitle)}</h1><p class="copy" id="copy">${escapeHtml(valid ? t.validCopy : t.missingCopy)}</p><div class="actions"><a class="button" id="openApp" href="${escapeHtml(appHref)}"${valid ? "" : " hidden"}>${escapeHtml(t.openApp)}</a><button class="button secondary" id="verify"${valid ? "" : " disabled"}>${escapeHtml(t.verifyBtn)}</button></div><p class="hint" id="hint">${escapeHtml(t.initialHint)}</p></main><script>
const translations=${serializedCopy};const tokenHash=${safeToken};const hasQueryLang=${hasExplicitQueryLang ? "true" : "false"};let currentLang=${JSON.stringify(lang)};let phase=tokenHash?'initial':'missing';const button=document.getElementById('verify');const open=document.getElementById('openApp');const title=document.getElementById('title');const copy=document.getElementById('copy');const hint=document.getElementById('hint');const icon=document.getElementById('icon');const toggle=document.getElementById('langToggle');function renderState(){const t=translations[currentLang];document.documentElement.lang=currentLang;document.title=t.pageTitle;toggle.textContent=t.toggleLabel;toggle.setAttribute('aria-label',t.toggleAria);open.textContent=t.openApp;button.textContent=t.verifyBtn;if(phase==='missing'){button.disabled=true;open.hidden=true;title.textContent=t.missingTitle;copy.textContent=t.missingCopy;hint.textContent=t.initialHint;}else if(phase==='verifying'){title.textContent=t.verifyingTitle;hint.textContent=t.verifyingHint;}else if(phase==='success'){icon.textContent='✓';title.textContent=t.successTitle;copy.textContent=t.successCopy;open.href='com.example.eduethiopia://auth/signin';hint.textContent=t.successHint;button.hidden=true;}else if(phase==='temp'){title.textContent=t.tempTitle;copy.textContent=t.tempCopy;hint.textContent=t.tempHint;}else if(phase==='net'){title.textContent=t.tempTitle;copy.textContent=t.tempCopy;hint.textContent=t.netHint;}else if(phase==='expired'){title.textContent=t.expiredTitle;copy.textContent=t.expiredCopy;hint.textContent=t.expiredHint;button.hidden=true;}else{title.textContent=t.initialTitle;copy.textContent=t.validCopy;hint.textContent=t.initialHint;}}try{if(!hasQueryLang){const saved=localStorage.getItem('eduethiopia_lang');if(saved==='am'||saved==='en'){currentLang=saved;}}}catch{}renderState();toggle.addEventListener('click',()=>{currentLang=currentLang==='am'?'en':'am';renderState();try{localStorage.setItem('eduethiopia_lang',currentLang);}catch{}document.cookie='eduethiopia_lang='+currentLang+';path=/;max-age=31536000;SameSite=Lax';});button.addEventListener('click',async()=>{button.disabled=true;phase='verifying';renderState();try{const response=await fetch('/api/auth/email-confirm/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token_hash:tokenHash}),cache:'no-store'});if(response.ok){phase='success';renderState();}else if(response.status>=500){phase='temp';button.disabled=false;renderState();}else{phase='expired';renderState();}}catch{phase='net';button.disabled=false;renderState();}});
</script></body></html>`;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const tokenHash = params.get("token_hash") ?? "";
  const validShape = tokenHash.length >= 20 && tokenHash.length <= 2048;
  const lang = initialLanguage(request, params);
  const queryLang = params.get("lang");
  const hasExplicitQueryLang = queryLang === "am" || queryLang === "en";
  const html = confirmationPage(validShape ? tokenHash : "", lang, hasExplicitQueryLang);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
