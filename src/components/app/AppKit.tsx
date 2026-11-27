// Shared pieces for the phone app (/app): data context, tab bar, cards.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Home, QrCode, Receipt, Star, UserRound, Users } from "lucide-react";
import { getAppHome } from "@/lib/app.functions";
import { haptic } from "@/lib/native";

export type AppHome = Awaited<ReturnType<typeof getAppHome>>;

const WORKSPACE_KEY = "employeeWorkspaceId";

export function viewerTz() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function readStored(key: string) {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}
function writeStored(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* private mode */
  }
}

type Ctx = {
  home: AppHome | undefined;
  loading: boolean;
  error: unknown;
  driverId: string | undefined;
  selectDriver: (id: string | undefined) => void;
  refresh: () => Promise<void>;
  isOwner: boolean;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const fetchHome = useServerFn(getAppHome);
  const qc = useQueryClient();
  const [driverId, setDriverId] = useState<string | undefined>(undefined);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setDriverId(readStored(WORKSPACE_KEY));
    setReady(true);
  }, []);

  const query = useQuery({
    queryKey: ["app-home", driverId ?? "default"],
    enabled: ready,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      let res = await fetchHome({ data: { driverId, tz: viewerTz() } });
      if (!res.driver && driverId) {
        writeStored(WORKSPACE_KEY, null);
        res = await fetchHome({ data: { tz: viewerTz() } });
      }
      return res;
    },
  });

  const selectDriver = useCallback((id: string | undefined) => {
    writeStored(WORKSPACE_KEY, id ?? null);
    setDriverId(id);
  }, []);

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ["app-home"] });
    await qc.invalidateQueries({ queryKey: ["app-tips"] });
    await qc.invalidateQueries({ queryKey: ["app-reviews"] });
    await qc.invalidateQueries({ queryKey: ["app-team"] });
  }, [qc]);

  const value = useMemo<Ctx>(
    () => ({
      home: query.data,
      loading: !ready || query.isLoading,
      error: query.error,
      driverId: query.data?.driver?.id ?? driverId,
      selectDriver,
      refresh,
      isOwner:
        !!query.data &&
        (query.data.account.adminCompanies.length > 0 || query.data.account.isSuper),
    }),
    [query.data, query.isLoading, query.error, ready, driverId, selectDriver, refresh],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp outside AppDataProvider");
  return ctx;
}

// ---------- formatting ----------
export function money(cents: number | null | undefined, opts: { whole?: boolean } = {}) {
  const v = (cents ?? 0) / 100;
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: opts.whole && Number.isInteger(v) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function timeAgo(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

export function sourceLabel(source: string) {
  const map: Record<string, string> = {
    stripe: "Card",
    cash: "Cash",
    venmo: "Venmo",
    cashapp: "Cash App",
    zelle: "Zelle",
    paypal: "PayPal",
    other: "Other",
  };
  return map[source] ?? source;
}

/** "Jane Doe" -> "Jane D." for compact lists. */
export function shortName(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Customer";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
}

// ---------- UI atoms ----------
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          className={
            i <= Math.round(value)
              ? "fill-amber-400 text-amber-400"
              : "fill-slate-200 text-slate-200"
          }
        />
      ))}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-2xl bg-white shadow-[0_1px_2px_rgba(11,37,69,0.06),0_4px_16px_rgba(11,37,69,0.06)] ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-end justify-between px-1">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500">
        {children}
      </h2>
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[#0b2545]/5 text-[#0b2545]">
        {icon}
      </div>
      <p className="mt-4 text-base font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-slate-500">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Chips<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => {
            haptic();
            onChange(o.id);
          }}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
            value === o.id
              ? "bg-[#0b2545] text-white"
              : "bg-white text-slate-700 ring-1 ring-slate-200"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Avatar({
  name,
  url,
  size = 40,
}: {
  name: string;
  url?: string | null;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  if (url)
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full bg-[#13315c] font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials || "?"}
    </div>
  );
}

/** Top bar used by every tab: large title, optional right-side action. */
export function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-3 px-1 pb-3 pt-2">
      <div className="min-w-0">
        {subtitle && <p className="truncate text-[13px] font-medium text-slate-500">{subtitle}</p>}
        <h1 className="display truncate text-[28px] font-bold leading-tight tracking-tight text-slate-900">
          {title}
        </h1>
      </div>
      {right}
    </header>
  );
}

// ---------- tab bar ----------
type Tab = { to: string; label: string; icon: typeof Home; center?: boolean };

export function TabBar() {
  const { home, isOwner } = useApp();
  const { pathname } = useLocation();
  const hasDriver = !!home?.driver;
  const tabs: Tab[] = !hasDriver
    ? [
        { to: "/app/team", label: "Team", icon: Users },
        { to: "/app/me", label: "Account", icon: UserRound },
      ]
    : isOwner
      ? [
          { to: "/app", label: "Home", icon: Home },
          { to: "/app/team", label: "Team", icon: Users },
          { to: "/app/qr", label: "My QR", icon: QrCode, center: true },
          { to: "/app/reviews", label: "Reviews", icon: Star },
          { to: "/app/me", label: "Account", icon: UserRound },
        ]
      : [
          { to: "/app", label: "Home", icon: Home },
          { to: "/app/tips", label: "Tips", icon: Receipt },
          { to: "/app/qr", label: "My QR", icon: QrCode, center: true },
          { to: "/app/reviews", label: "Reviews", icon: Star },
          { to: "/app/me", label: "Account", icon: UserRound },
        ];
  const current = (to: string) =>
    to === "/app" ? pathname === "/app" || pathname === "/app/" : pathname.startsWith(to);
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur-xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-around px-2">
        {tabs.map((t) => {
          const active = current(t.to);
          const Icon = t.icon;
          if (t.center) {
            return (
              <li key={t.to} className="flex flex-1 justify-center">
                <Link
                  to={t.to}
                  onClick={() => haptic("MEDIUM")}
                  className="-mt-5 flex flex-col items-center gap-1"
                  aria-current={active ? "page" : undefined}
                >
                  <span
                    className={`grid h-14 w-14 place-items-center rounded-2xl text-white shadow-lg shadow-[#0b2545]/30 ${active ? "bg-[#e07a1f]" : "bg-[#0b2545]"}`}
                  >
                    <Icon size={26} strokeWidth={2.2} />
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${active ? "text-[#0b2545]" : "text-slate-500"}`}
                  >
                    {t.label}
                  </span>
                </Link>
              </li>
            );
          }
          return (
            <li key={t.to} className="flex flex-1">
              <Link
                to={t.to}
                onClick={() => haptic()}
                className="flex flex-1 flex-col items-center gap-1 py-2.5"
                aria-current={active ? "page" : undefined}
              >
                <Icon
                  size={23}
                  strokeWidth={active ? 2.4 : 1.9}
                  className={active ? "text-[#0b2545]" : "text-slate-400"}
                />
                <span
                  className={`text-[11px] font-semibold ${active ? "text-[#0b2545]" : "text-slate-500"}`}
                >
                  {t.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function AdminViewBanner() {
  const { home, selectDriver } = useApp();
  if (!home?.viewingAsAdmin || !home.driver) return null;
  const own = home.accessibleDrivers.find((d) => d.own);
  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200">
      <span className="truncate">
        Viewing <b>{home.driver.display_name}</b> as owner
      </span>
      <button className="shrink-0 font-semibold underline" onClick={() => selectDriver(own?.id)}>
        {own ? "Back to me" : "Exit"}
      </button>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-slate-600">{label}</span>
      {children}
    </label>
  );
}

/** Forget everything about the previous user (call on sign in / out / delete). */
export function resetAppState(qc: { clear: () => void }) {
  qc.clear();
  writeStored(WORKSPACE_KEY, null);
}
