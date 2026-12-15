"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, Check, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Moon, RotateCcw, ShieldCheck, Sun } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useTheme } from "next-themes";
import { useI18n } from "@/lib/i18n/provider";
import en from "@/lib/i18n/en";
import am from "@/lib/i18n/am";

type Lang = "en" | "am";
type View = "signin" | "forgot" | "sent" | "reset" | "done" | "invalid";
type Props = { next?: string; initialView?: "signin" | "forgot"; reset?: boolean; recovery?: boolean; callbackError?: boolean };

const copy = { en, am } as const;

function validEmail(value: string) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value); }
function strength(value: string) { return Number(value.length >= 8) + Number(/[a-z]/i.test(value) && /\d/.test(value)) + Number(/[^a-z\d]/i.test(value)) + Number(value.length >= 12); }
function errorCopy(message: string, t: { rate: string; network: string; invalidLogin: string }) {
  if (/rate|too many|429/i.test(message)) return t.rate;
  if (/fetch|network|failed to fetch/i.test(message)) return t.network;
  return t.invalidLogin;
}

export function AdminAuthExperience({ next = "/admin", initialView = "signin", reset = false, recovery = false, callbackError = false }: Props) {
  const router = useRouter();
  const safeNext = next.startsWith("/admin/") || next === "/admin" ? next : "/admin";
  const { lang, toggleLanguage } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const [view, setView] = useState<View>(reset ? "reset" : callbackError ? "invalid" : initialView);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(true);
  const [caps, setCaps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const t = copy[lang];

  useEffect(() => {
    if (!reset) return;
    if (!recovery) { setView("invalid"); return; }
    let active = true;
    void (async () => {
      try {
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        const { data: claims } = await supabase.auth.getClaims();
        const userId = claims?.claims?.sub;
        const { data: profile } = typeof userId === "string"
          ? await supabase.from("profiles").select("role").eq("id", userId).maybeSingle()
          : { data: null };
        if (active && (!sessionData.session || profile?.role !== "admin")) setView("invalid");
      } catch {
        if (active) setView("invalid");
      }
    })();
    return () => { active = false; };
  }, [recovery, reset]);

  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(""), 2600); return () => window.clearTimeout(timer); }, [toast]);

  const score = useMemo(() => strength(password), [password]);
  function changeLanguage() {
    toggleLanguage();
  }
  function changeTheme() {
    setTheme(dark ? "light" : "dark");
  }
  function capsKey(event: KeyboardEvent<HTMLInputElement>) { setCaps(event.getModifierState("CapsLock")); }
  function validateEmail() { const next = validEmail(email.trim()) ? {} : { email: t.eEmail }; setErrors((old) => ({ ...old, ...next, ...(next.email ? {} : { email: "" }) })); return !next.email; }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setErrors({});
    if ((view === "signin" || view === "forgot") && !validateEmail()) return;
    if (view === "signin" || view === "forgot") {
      const maxAge = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 4;
      document.cookie = `edu_remember=${remember ? "1" : "0"}; path=/; max-age=${maxAge}; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
    }
    const supabase = createClient(remember); setBusy(true);
    try {
      if (view === "signin") {
        if (!password) { setErrors({ password: t.ePw }); setBusy(false); return; }
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) { setToast(errorCopy(error.message, t)); setBusy(false); return; }
        const { data: claims } = await supabase.auth.getClaims();
        const userId = claims?.claims?.sub;
        const { data: profile, error: profileError } = typeof userId === "string"
          ? await supabase.from("profiles").select("role").eq("id", userId).maybeSingle()
          : { data: null, error: new Error("missing admin claims") };
        if (profileError || profile?.role !== "admin") {
          await supabase.auth.signOut(); setToast(t.noAdmin); setBusy(false); return;
        }
        setToast(t.welcome); router.replace(safeNext); router.refresh(); return;
      }
      if (view === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth/callback?next=%2Freset-password` });
        if (error && /rate|too many|429/i.test(error.message)) setToast(t.rate);
        else if (error && /fetch|network|failed to fetch/i.test(error.message)) setToast(t.network);
        setView("sent"); setBusy(false); return;
      }
      if (view === "reset") {
        const { data: session } = await supabase.auth.getSession();
        if (!session.session || password.length < 8 || password.length > 128) { setErrors({ password: t.hint }); setBusy(false); return; }
        if (password !== confirm) { setErrors({ confirm: t.ePw2 }); setBusy(false); return; }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          if (/token|session|expired|recovery/i.test(error.message)) setView("invalid");
          else setToast(errorCopy(error.message, t));
          setBusy(false); return;
        }
        await supabase.auth.signOut();
        setView("done"); setBusy(false); return;
      }
    } catch {
      setToast(t.network);
      if (view === "forgot") setView("sent");
    }
    setBusy(false);
  }

  const isCentered = view === "sent" || view === "done" || view === "invalid";
  const title = view === "signin" ? t.siT : view === "forgot" ? t.rfT : view === "sent" ? t.sentT : view === "reset" ? t.rsT : view === "done" ? t.doneT : t.invalid;
  const lede = view === "signin" ? t.siL : view === "forgot" ? t.rfL : view === "sent" ? t.sent : view === "reset" ? t.rsL : view === "done" ? t.doneP : t.invalid;

  return <main className="auth-shell">
    <aside className="auth-brand-panel" aria-label="Edu Ethiopia">
      <div className="auth-orb auth-orb-one"/><div className="auth-orb auth-orb-two"/><div className="auth-orb auth-orb-three"/><div className="auth-dots" aria-hidden="true"/>
      <div className="auth-brand-head"><Brand lang={lang}/></div>
      <i className="auth-mote mote-one" aria-hidden="true"/><i className="auth-mote mote-two" aria-hidden="true"/><i className="auth-mote mote-three" aria-hidden="true"/><i className="auth-mote mote-four" aria-hidden="true"/><i className="auth-mote mote-five" aria-hidden="true"/>
      <section className="auth-hero"><h1>{t.slogan}</h1><p>{t.pitch}</p></section>
      <p className="auth-copyright">© 2026 Edu Ethiopia</p>
    </aside>
    <section className="auth-main">
      <div className="auth-mobile-brand"><Brand lang={lang}/></div>
      <div className="auth-toggles">
        <div className="auth-language" role="group" aria-label={t.language}>
          <span className={`auth-language-thumb ${lang === "am" ? "is-am" : ""}`} aria-hidden="true"/>
          <button type="button" aria-pressed={lang === "en"} onClick={() => lang !== "en" && changeLanguage()}>EN</button>
          <button type="button" aria-pressed={lang === "am"} onClick={() => lang !== "am" && changeLanguage()}>አማ</button>
        </div>
        <button className="auth-theme-button" type="button" onClick={changeTheme} aria-label={t.theme}>{dark ? <Sun/> : <Moon/>}</button>
      </div>
      <div className="auth-card-wrap"><div className="auth-card-glow" aria-hidden="true"/><section className={`auth-card ${isCentered ? "is-centered" : ""}`} key={view} onPointerMove={(event) => { if (event.pointerType === "touch") return; const rect = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty("--mx", String((event.clientX - rect.left) / rect.width - .5)); event.currentTarget.style.setProperty("--my", String((event.clientY - rect.top) / rect.height - .5)); }} onPointerLeave={(event) => { event.currentTarget.style.setProperty("--mx", "0"); event.currentTarget.style.setProperty("--my", "0"); }}>
        {view === "sent" ? <div className="auth-result-icon"><Mail/></div> : view === "done" ? <div className="auth-result-icon is-done"><Check/></div> : view === "invalid" ? <div className="auth-badge"><ShieldCheck/></div> : <div className="auth-badge">{view === "signin" ? <LockKeyhole/> : view === "forgot" ? <RotateCcw/> : <ShieldCheck/>}</div>}
        <h2>{title}</h2><p className="auth-lede">{lede}</p>
        {view === "sent" && <button className="auth-link-button" type="button" onClick={() => setView("signin")}>{t.back}</button>}
        {view === "done" && <button className="auth-primary" type="button" onClick={() => { setView("signin"); router.replace("/login"); }}>{t.toSi}</button>}
        {view === "invalid" && <button className="auth-primary" type="button" onClick={() => { setView("forgot"); setEmail(""); }}>{t.newLink}</button>}
        {(view === "signin" || view === "forgot" || view === "reset") && <form className="auth-form" onSubmit={submit} noValidate>
          {view !== "reset" && <Field id="auth-email" icon={<Mail/>} label={t.email} value={email} error={errors.email} autoComplete="email" type="email" onChange={(v) => setEmail(v)} onBlur={validateEmail}/>}
          {view !== "forgot" && <>
            <Field id="auth-password" icon={<KeyRound/>} label={view === "reset" ? t.npw : t.pw} value={password} error={errors.password} autoComplete={view === "reset" ? "new-password" : "current-password"} type={visible ? "text" : "password"} onChange={setPassword} onKeyDown={capsKey} onKeyUp={capsKey} onFocus={() => setCaps(false)} onBlur={() => setCaps(false)} trailing={<button className="auth-eye" type="button" aria-label={visible ? t.hide : t.show} aria-pressed={visible} onClick={() => setVisible((value) => !value)}>{visible ? <EyeOff/> : <Eye/>}</button>}/>
            {caps && <p className="auth-caps">{t.caps}</p>}
            {view === "reset" && <><div className="auth-strength" aria-label={`${t.lv[Math.min(score, 4)]}`}><div className="auth-strength-segments">{[0,1,2,3].map((i) => <span key={i} className={score > i ? `strength-${score}` : ""}/>)}</div><small>{password ? t.lv[Math.min(score, 4)] : t.hint}</small></div><Field id="auth-confirm" icon={<KeyRound/>} label={t.pw2} value={confirm} error={errors.confirm} autoComplete="new-password" type={visible ? "text" : "password"} onChange={setConfirm}/></>}
          </>}
          {view === "signin" && <div className="auth-options"><label className="auth-checkbox"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)}/><span aria-hidden="true"><Check/></span>{t.rem}</label><button type="button" className="auth-inline-link" onClick={() => { setErrors({}); setView("forgot"); }}>{t.forgot}</button></div>}
          <button className="auth-primary" type="submit" disabled={busy}>{busy ? <span className="auth-spinner" aria-label={t.loading}/> : view === "signin" ? t.signin : view === "forgot" ? t.send : t.save}</button>
          {view === "signin" && <p className="auth-owner-note"><ShieldCheck/>{t.secure}</p>}
          {view === "forgot" && <button type="button" className="auth-link-button" onClick={() => setView("signin")}><ArrowLeft/>{t.back}</button>}
        </form>}
      </section></div>
    </section>
    {toast && <div className="auth-toast" role="status" aria-live="polite">{toast}</div>}
  </main>;
}

function Brand({ lang }: { lang: Lang }) {
  const remoteLogo = "https://www.image2url.com/r2/default/images/1797060521208-1fdd6b73-da84-4c1e-84c7-5a3cae8e566d.jpg";
  const [logo, setLogo] = useState(remoteLogo);
  return <div className="auth-brand"><span className="auth-logo-wrap"><Image src={logo} onError={() => setLogo("/edu-ethiopia-logo.jpg")} alt="Edu Ethiopia" width={48} height={48} preload/><i aria-hidden="true"/></span><span><strong>Edu Ethiopia</strong><small>{copy[lang].admin}</small></span></div>;
}

function Field({ id, icon, label, value, error, type, autoComplete, onChange, onBlur, onFocus, onKeyDown, onKeyUp, trailing }: { id: string; icon: React.ReactNode; label: string; value: string; error?: string; type: string; autoComplete: string; onChange: (value: string) => void; onBlur?: () => void; onFocus?: () => void; onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void; onKeyUp?: (event: KeyboardEvent<HTMLInputElement>) => void; trailing?: React.ReactNode }) {
  return <div className={`auth-field ${error ? "has-error" : ""}`}><div className="auth-input-wrap"><span className="auth-field-icon">{icon}</span><input id={id} name={id} type={type} placeholder=" " autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} onFocus={onFocus} onKeyDown={onKeyDown} onKeyUp={onKeyUp} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}/><label htmlFor={id}>{label}</label>{trailing}</div>{error && <p className="auth-field-error" id={`${id}-error`} aria-live="polite">{error}</p>}</div>;
}
