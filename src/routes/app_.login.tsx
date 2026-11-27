import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { auth } from "@/auth/client";
import { useQueryClient } from "@tanstack/react-query";
import { Field, resetAppState } from "@/components/app/AppKit";
import { isNativeApp } from "@/lib/native";

export const Route = createFileRoute("/app_/login")({
  head: () => ({
    meta: [{ title: "Sign in — Blue Tips" }, { name: "robots", content: "noindex" }],
  }),
  component: AppLogin,
});

function AppLogin() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [native, setNative] = useState(false);

  useEffect(() => {
    setNative(isNativeApp());
    auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/app", replace: true });
    });
  }, [navigate]);

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-[#0b2545] via-[#0b2545] to-[#13315c] text-white">
      <div
        className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-6"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 24px)",
          paddingBottom: "max(env(safe-area-inset-bottom), 24px)",
        }}
      >
        <div className="flex flex-1 flex-col justify-center py-10">
          <div className="grid h-20 w-20 place-items-center rounded-[22px] bg-white text-2xl font-black tracking-tight text-[#0b2545] shadow-2xl">
            Tip$
          </div>
          <h1 className="display mt-7 text-[32px] font-bold leading-tight">Blue Tips</h1>
          <p className="mt-2 text-[15px] text-white/70">
            Your reviews, your tips and your QR code, all in your pocket.
          </p>
        </div>

        <form
          className="rounded-3xl bg-white p-5 text-slate-900 shadow-2xl"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            setInfo(null);
            const { error } = await auth.signInWithPassword({ email: email.trim(), password });
            if (error) {
              setError(error instanceof Error ? error.message : "Could not sign in");
              setBusy(false);
              return;
            }
            resetAppState(qc);
            navigate({ to: "/app", replace: true });
          }}
        >
          <div className="space-y-3">
            <Field label="Email">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                className="app-input"
              />
            </Field>
            <Field label="Password">
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="app-input pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 px-4 text-slate-400"
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </Field>
          </div>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
          {info && <p className="mt-3 text-sm text-emerald-700">{info}</p>}
          <button
            disabled={busy}
            className="mt-4 w-full rounded-2xl bg-[#0b2545] py-4 text-base font-bold text-white disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={async () => {
              setError(null);
              setInfo(null);
              if (!email.trim())
                return setError("Enter your email first, then tap Forgot password.");
              const { error } = await auth.resetPasswordForEmail(email.trim());
              if (error)
                setError(error instanceof Error ? error.message : "Could not send reset email");
              else setInfo("Check your email for a link to set your password.");
            }}
            className="mt-3 w-full py-2 text-sm font-semibold text-[#13315c]"
          >
            Forgot password?
          </button>
          {!native && (
            <a
              href="/api/auth/google?intent=signin"
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-semibold text-slate-700 ring-1 ring-slate-200"
            >
              Continue with Google
            </a>
          )}
          {native && (
            <p className="mt-1 text-center text-xs text-slate-500">
              Signed up with Google? Tap “Forgot password” to set a password for the app.
            </p>
          )}
        </form>

        <div className="mt-5 text-center text-sm text-white/80">
          New to your team?{" "}
          <a
            href="/auth?signup=employee"
            className="font-semibold text-white underline underline-offset-2"
          >
            Join with a company code
          </a>
        </div>
        {!native && (
          <div className="mt-2 text-center text-sm text-white/60">
            Business owner?{" "}
            <a
              href="/auth?signup=company"
              className="font-semibold text-white/90 underline underline-offset-2"
            >
              Set up your company
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
