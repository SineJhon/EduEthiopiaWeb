const appScheme = "com.example.eduethiopia://auth/recovery";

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
    pageTitle: "Password recovery · Edu Ethiopia",
    toggleLabel: "አማርኛ",
    toggleAria: "Switch to Amharic",
    validTitle: "Continue in Edu Ethiopia",
    validCopy: "Tap the button below on your Android device to open the Edu Ethiopia app and set a new password.",
    openApp: "Open Edu Ethiopia App",
    validHint: "Make sure Edu Ethiopia is installed on this Android device. This one-time link is verified inside the app before your password can be updated.",
    invalidTitle: "Invalid or expired recovery link",
    invalidCopy: "This password recovery link is missing or invalid. Open the Edu Ethiopia Android app and request a new password reset email.",
    invalidHint: "For your security, student password resets can only be completed inside the Edu Ethiopia Android app.",
  },
  am: {
    pageTitle: "የይለፍ ቃል ማስመለሻ · Edu Ethiopia",
    toggleLabel: "English",
    toggleAria: "ወደ እንግሊዝኛ ቀይር",
    validTitle: "በEdu Ethiopia ይቀጥሉ",
    validCopy: "የEdu Ethiopia መተግበሪያን በAndroid መሣሪያዎ ላይ ለመክፈት እና አዲስ የይለፍ ቃል ለማዘጋጀት ከታች ያለውን ቁልፍ ይጫኑ።",
    openApp: "የEdu Ethiopia መተግበሪያን ክፈት",
    validHint: "በዚህ Android መሣሪያ ላይ Edu Ethiopia መጫኑን ያረጋግጡ። የይለፍ ቃልዎ ከመቀየሩ በፊት ይህ አንድ ጊዜ ብቻ የሚያገለግል አገናኝ በመተግበሪያው ውስጥ ይረጋገጣል።",
    invalidTitle: "የማስመለሻ አገናኙ ልክ ያልሆነ ወይም ጊዜው ያለፈበት ነው",
    invalidCopy: "ይህ የይለፍ ቃል ማስመለሻ አገናኝ ጎድሏል ወይም ልክ አይደለም። የEdu Ethiopia Android መተግበሪያን ይክፈቱ እና አዲስ የይለፍ ቃል ማስመለሻ ኢሜይል ይጠይቁ።",
    invalidHint: "ለደህንነትዎ ሲባል የተማሪ የይለፍ ቃል ዳግም ማዘጋጀት የሚቻለው በEdu Ethiopia Android መተግበሪያ ውስጥ ብቻ ነው።",
  },
} as const;

function recoveryBridgePage(tokenHash: string, hasError: boolean, lang: Lang, hasExplicitQueryLang: boolean) {
  const valid = !hasError && tokenHash.length >= 20 && tokenHash.length <= 2048 && !/\s/.test(tokenHash);
  const appHref = valid ? `${appScheme}?token_hash=${encodeURIComponent(tokenHash)}&type=recovery` : "";
  const escapedHref = escapeHtml(appHref);
  const t = copy[lang];
  const title = valid ? t.validTitle : t.invalidTitle;
  const bodyCopy = valid ? t.validCopy : t.invalidCopy;
  const hint = valid ? t.validHint : t.invalidHint;
  const actionBlock = valid
    ? `<div class="actions"><a class="button" id="openApp" href="${escapedHref}">${escapeHtml(t.openApp)}</a></div><p class="hint" id="hint">${escapeHtml(hint)}</p>`
    : `<p class="hint" id="hint">${escapeHtml(hint)}</p>`;
  const serializedCopy = JSON.stringify(copy).replaceAll("<", "\\u003c");

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${escapeHtml(t.pageTitle)}</title><style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f5f2e9;color:#0d2923;font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;padding:24px}.card{width:min(100%,480px);background:#fff;border:1px solid #e5e9e1;border-radius:24px;padding:26px 30px 36px;text-align:center;box-shadow:0 18px 60px #173b2712}.topbar{display:flex;justify-content:flex-end;margin-bottom:8px}.lang-btn{appearance:none;border:1px solid #c5a46d;background:#f5f2e9;color:#153d32;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer}.lang-btn:hover{background:#ece6d5}.logo{width:70px;height:70px;object-fit:contain;border-radius:50%}.brand{font-weight:750;font-size:20px;margin:8px 0 22px}.icon{width:58px;height:58px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;color:${valid ? "#153d32" : "#991b1b"};background:${valid ? "#e6f4ec" : "#fee2e2"};font-size:26px}.title{font-size:24px;line-height:1.25;margin:0 0 10px}.copy{color:#5d665b;margin:0 auto 22px}.actions{display:grid;gap:10px}.button{display:block;border:1px solid #c5a46d;border-radius:13px;background:#153d32;color:#fff;font-weight:700;text-decoration:none;padding:14px 18px;font:inherit}.hint{font-size:13px;color:#5d665b;margin-top:18px;min-height:24px}</style></head><body><main class="card"><div class="topbar"><button type="button" class="lang-btn" id="langToggle" aria-label="${escapeHtml(t.toggleAria)}">${escapeHtml(t.toggleLabel)}</button></div><img class="logo" src="/edu-ethiopia-logo.jpg" alt="Edu Ethiopia"><div class="brand">Edu Ethiopia</div><div class="icon">${valid ? "🔑" : "!"}</div><h1 class="title" id="title">${escapeHtml(title)}</h1><p class="copy" id="copy">${escapeHtml(bodyCopy)}</p>${actionBlock}</main><script>
const translations=${serializedCopy};const isValid=${valid ? "true" : "false"};const hasQueryLang=${hasExplicitQueryLang ? "true" : "false"};let currentLang=${JSON.stringify(lang)};const titleEl=document.getElementById('title');const copyEl=document.getElementById('copy');const hintEl=document.getElementById('hint');const openEl=document.getElementById('openApp');const toggleEl=document.getElementById('langToggle');function applyLang(next){currentLang=next==='am'?'am':'en';const t=translations[currentLang];document.documentElement.lang=currentLang;document.title=t.pageTitle;titleEl.textContent=isValid?t.validTitle:t.invalidTitle;copyEl.textContent=isValid?t.validCopy:t.invalidCopy;hintEl.textContent=isValid?t.validHint:t.invalidHint;if(openEl){openEl.textContent=t.openApp;}toggleEl.textContent=t.toggleLabel;toggleEl.setAttribute('aria-label',t.toggleAria);}try{if(!hasQueryLang){const saved=localStorage.getItem('eduethiopia_lang');if(saved==='am'||saved==='en'){applyLang(saved);}}}catch{}toggleEl.addEventListener('click',()=>{const next=currentLang==='am'?'en':'am';applyLang(next);try{localStorage.setItem('eduethiopia_lang',next);}catch{}document.cookie='eduethiopia_lang='+next+';path=/;max-age=31536000;SameSite=Lax';});
</script></body></html>`;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const tokenHash = params.get("token_hash") ?? "";
  const type = params.get("type");
  const hasError = params.has("error") || params.has("error_code") || type !== "recovery";
  const lang = initialLanguage(request, params);
  const hasExplicitQueryLang = params.get("lang") === "am" || params.get("lang") === "en";
  const html = recoveryBridgePage(tokenHash, hasError, lang, hasExplicitQueryLang);

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    },
  });
}
