import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppDataProvider, TabBar, useApp } from "@/components/app/AppKit";

export const Route = createFileRoute("/app")({
  head: () => ({
    meta: [
      { title: "Blue Tips" },
      { name: "robots", content: "noindex" },
      { name: "theme-color", content: "#0b2545" },
    ],
  }),
  component: AppLayout,
});

function AppLayout() {
  return (
    <AppDataProvider>
      <AppFrame />
    </AppDataProvider>
  );
}

function AppFrame() {
  const { home, loading, error } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (error && /unauthorized|sign in/i.test(String((error as Error)?.message ?? error))) {
      navigate({ to: "/app/login", replace: true });
    }
  }, [error, navigate]);

  // Signed in but not attached to any company yet.
  const unlinked =
    home && !home.driver && !home.account.adminCompanies.length && !home.account.isSuper;

  return (
    <div className="min-h-[100dvh] bg-[#f3f5f9] text-slate-900 antialiased [-webkit-tap-highlight-color:transparent]">
      <div
        className="mx-auto max-w-lg px-4"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 12px)",
          paddingBottom: "calc(env(safe-area-inset-bottom) + 96px)",
        }}
      >
        {error && !/unauthorized|sign in/i.test(String((error as Error)?.message ?? error)) ? (
          <div className="mt-24 text-center">
            <p className="text-lg font-semibold">Can't reach Blue Tips</p>
            <p className="mt-1 text-sm text-slate-500">Check your connection and try again.</p>
            <button
              onClick={() => location.reload()}
              className="mt-5 rounded-xl bg-[#0b2545] px-5 py-3 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : unlinked ? (
          <Unlinked />
        ) : (
          <Outlet />
        )}
      </div>
      {!loading && home && !unlinked && <TabBar />}
    </div>
  );
}

function Unlinked() {
  return (
    <div className="mt-20 text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#0b2545] text-2xl font-bold text-white">
        Tip$
      </div>
      <h1 className="display mt-6 text-2xl font-bold">You're almost in</h1>
      <p className="mx-auto mt-2 max-w-xs text-sm text-slate-500">
        Your account isn't connected to a company yet. Enter the join code from your manager to get
        your QR code.
      </p>
      <a
        href="/dashboard"
        className="mt-6 inline-block rounded-xl bg-[#0b2545] px-6 py-3.5 text-sm font-semibold text-white"
      >
        Enter join code
      </a>
    </div>
  );
}
