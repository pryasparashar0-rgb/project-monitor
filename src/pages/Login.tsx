import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useApp } from "../state/AppContext";
import { BrandMark } from "../components/Layout";

type Mode = "signin" | "signup" | "reset";

export function Login() {
  const app = useApp();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (app.session) return <Navigate to="/app" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setInfo(null);
    const mail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return setErr("Enter a valid email address.");
    if (mode !== "reset" && password.length < 8) return setErr("Password must be at least 8 characters.");
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) throw error;
        localStorage.removeItem("pm.mode");
        nav("/app");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: mail, password, options: { emailRedirectTo: `${location.origin}/app` } });
        if (error) throw error;
        if (data.session) {
          localStorage.removeItem("pm.mode");
          nav("/app");
        } else {
          setInfo("Almost done! Check your email and click the confirmation link, then sign in.");
          setMode("signin");
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${location.origin}/reset-password` });
        if (error) throw error;
        setInfo("If that email has an account, a reset link is on its way.");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong.";
      setErr(msg === "Invalid login credentials" ? "Wrong email or password." : msg);
    } finally {
      setBusy(false);
    }
  }

  const title = { signin: "Welcome back", signup: "Create your account", reset: "Reset password" }[mode];

  return (
    <div className="landing auth-wrap">
      <div className="auth-card stack" style={{ gap: 18 }}>
        <Link to="/" className="brand" style={{ justifyContent: "center", padding: 0 }}><BrandMark /> Project Monitor</Link>
        <form className="card stack" style={{ padding: 26, gap: 14 }} onSubmit={submit} noValidate>
          <div>
            <h1 style={{ fontSize: "1.4rem" }}>{title}</h1>
            <p className="muted small" style={{ marginTop: 4 }}>
              {mode === "signup" ? "Free. Your projects are private to you." : mode === "reset" ? "We'll email you a link." : "Sign in to your projects."}
            </p>
          </div>
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {mode !== "reset" && (
            <label className="field">
              <span>Password {mode === "signup" && <span className="hint">at least 8 characters</span>}</span>
              <input className="input" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          {err && <p className="form-error" role="alert">{err}</p>}
          {info && <p className="small" style={{ color: "var(--ok)" }} role="status">{info}</p>}
          <button className="btn primary lg" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </button>
          <div className="row between small wrap">
            {mode === "signin" ? (
              <>
                <button type="button" className="btn ghost sm" onClick={() => setMode("signup")}>New here? Create account</button>
                <button type="button" className="btn ghost sm" onClick={() => setMode("reset")}>Forgot password?</button>
              </>
            ) : (
              <button type="button" className="btn ghost sm" onClick={() => setMode("signin")}>Already have an account? Sign in</button>
            )}
          </div>
        </form>
        <button className="btn ghost" onClick={() => { app.startDemo(); nav("/app"); }}>Or explore the demo without an account →</button>
      </div>
    </div>
  );
}

export function ResetPassword() {
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="landing auth-wrap">
      <form
        className="card auth-card stack"
        style={{ padding: 26 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (pw.length < 8) return setErr("Password must be at least 8 characters.");
          setBusy(true);
          const { error } = await supabase.auth.updateUser({ password: pw });
          setBusy(false);
          if (error) return setErr(error.message);
          nav("/app");
        }}
      >
        <h1 style={{ fontSize: "1.4rem" }}>Choose a new password</h1>
        <label className="field">
          <span>New password</span>
          <input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        {err && <p className="form-error">{err}</p>}
        <button className="btn primary" disabled={busy}>Save password</button>
      </form>
    </div>
  );
}
