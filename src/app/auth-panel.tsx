"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Music2, Sparkles } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type AuthPanelProps = {
  configured: boolean;
};

export default function AuthPanel({ configured }: AuthPanelProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const supabase = createSupabaseBrowserClient();
      const result =
        mode === "signup"
          ? await supabase.auth.signUp({ email, password })
          : await supabase.auth.signInWithPassword({ email, password });

      if (result.error) {
        throw result.error;
      }

      if (mode === "signup" && !result.data.session) {
        setMessage("Check your inbox to confirm your email, then sign in.");
        return;
      }

      router.replace("/studio");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Authentication failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="brand brand-light">
          <span className="brand-mark"><Music2 size={20} /></span>
          <span>sonora<span className="brand-dot">.</span></span>
        </div>
        <div className="story-copy">
          <span className="eyebrow"><Sparkles size={14} /> YOUR CREATIVE CO-PILOT</span>
          <h1>Make room<br />for the <em>music.</em></h1>
          <p>Turn the ideas in your head into lyrics and music prompts worth hearing.</p>
        </div>
        <div className="story-note">
          <span className="note-line" />
          <span>Start with 10 free credits. No card required.</span>
        </div>
        <div className="story-orb story-orb-one" />
        <div className="story-orb story-orb-two" />
      </section>

      <section className="auth-form-wrap">
        <div className="auth-form-inner">
          <div className="auth-mobile-brand brand">
            <span className="brand-mark"><Music2 size={20} /></span>
            <span>sonora<span className="brand-dot">.</span></span>
          </div>
          <span className="eyebrow muted-eyebrow">YOUR NEXT SONG STARTS HERE</span>
          <h2>{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
          <p className="auth-subtitle">
            {mode === "signup"
              ? "A little spark is all you need."
              : "Pick up right where the music left off."}
          </p>

          <div className="auth-switch" role="tablist" aria-label="Account options">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={mode === "signup" ? "active" : ""}
              onClick={() => { setMode("signup"); setError(""); setMessage(""); }}
            >
              Create account
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={mode === "login" ? "active" : ""}
              onClick={() => { setMode("login"); setError(""); setMessage(""); }}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={submit} className="auth-form">
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                placeholder="At least 8 characters"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </label>
            {!configured && (
              <p className="inline-warning">
                Add your Supabase URL and public key to <code>.env.local</code> to enable accounts.
              </p>
            )}
            {message && <p className="inline-success" role="status">{message}</p>}
            {error && <p className="inline-error" role="alert">{error}</p>}
            <button className="button button-primary auth-submit" disabled={busy || !configured}>
              {busy ? "One moment..." : mode === "signup" ? "Create free account" : "Sign in"}
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>

          <p className="auth-footnote">
            By continuing, you agree to use original ideas and respect creators.
          </p>
        </div>
      </section>
    </main>
  );
}
