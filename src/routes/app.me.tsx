import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Bell,
  Building2,
  Check,
  ChevronRight,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Shield,
  Trash2,
  Wallet,
} from "lucide-react";
import { auth } from "@/auth/client";
import { getDriverWallet, requestWalletPayout } from "@/lib/wallet.functions";
import { updateNotifyPrefs } from "@/lib/driver.functions";
import { deleteMyAccount } from "@/lib/app.functions";
import {
  AdminViewBanner,
  Avatar,
  Card,
  ScreenHeader,
  SectionTitle,
  Skeleton,
  money,
  resetAppState,
  useApp,
} from "@/components/app/AppKit";
import { haptic } from "@/lib/native";

export const Route = createFileRoute("/app/me")({ component: MeScreen });

function MeScreen() {
  const { home, isOwner, selectDriver, refresh } = useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  if (!home) return <Skeleton className="mt-6 h-64" />;
  const { driver, account } = home;
  const ownProfiles = home.accessibleDrivers.filter((d) => d.own);

  return (
    <div>
      <AdminViewBanner />
      <ScreenHeader title="Account" />
      <Card className="flex items-center gap-4 p-4">
        <Avatar
          name={driver?.display_name ?? account.name ?? account.email ?? "?"}
          url={driver?.photo_url}
          size={56}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold">{driver?.display_name ?? account.name}</p>
          <p className="truncate text-sm text-slate-500">{account.email}</p>
          {driver?.company && (
            <p className="truncate text-sm font-medium text-slate-600">{driver.company.name}</p>
          )}
        </div>
      </Card>

      {driver && !home.viewingAsAdmin && <WalletCard driverId={driver.id} />}

      {ownProfiles.length > 1 && (
        <>
          <SectionTitle>My companies</SectionTitle>
          <Card>
            <ul className="divide-y divide-slate-100">
              {ownProfiles.map((p) => (
                <li key={p.id}>
                  <button
                    className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                    onClick={() => {
                      haptic();
                      selectDriver(p.id);
                      navigate({ to: "/app" });
                    }}
                  >
                    <Building2 size={20} className="text-slate-400" />
                    <span className="flex-1 truncate text-[15px] font-medium">
                      {p.company ?? "Company"}
                    </span>
                    {driver?.id === p.id && <Check size={18} className="text-emerald-600" />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      {driver && !home.viewingAsAdmin && (
        <NotifyRow
          driverId={driver.id}
          initial={driver.notify_sms}
          hasPhone={!!driver.phone}
          onSaved={refresh}
        />
      )}

      {isOwner && (
        <>
          <SectionTitle>Company</SectionTitle>
          <Card>
            <ul className="divide-y divide-slate-100">
              <MenuRow
                icon={<LayoutDashboard size={20} />}
                label="Full company dashboard"
                hint="Settings, payouts, reports"
                href="/dashboard/admin"
              />
            </ul>
          </Card>
        </>
      )}

      <SectionTitle>Help</SectionTitle>
      <Card>
        <ul className="divide-y divide-slate-100">
          {driver && !home.viewingAsAdmin && (
            <MenuRow
              icon={<Wallet size={20} />}
              label="Earnings, payout account & history"
              href="/dashboard/driver"
            />
          )}
          <MenuRow
            icon={<LifeBuoy size={20} />}
            label="Help & support"
            href={isOwner ? "/dashboard/admin" : "/dashboard/driver"}
          />
          <MenuRow icon={<Shield size={20} />} label="Privacy policy" href="/privacy" />
          <MenuRow icon={<FileText size={20} />} label="Terms of service" href="/terms" />
        </ul>
      </Card>

      <div className="mt-6 space-y-3">
        <button
          onClick={async () => {
            await auth.signOut();
            resetAppState(qc);
            navigate({ to: "/app/login", replace: true });
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-[15px] font-semibold text-slate-800 ring-1 ring-slate-200"
        >
          <LogOut size={18} /> Sign out
        </button>
        <button
          onClick={() => setDeleting(true)}
          className="flex w-full items-center justify-center gap-2 py-3 text-sm font-medium text-red-600"
        >
          <Trash2 size={16} /> Delete my account
        </button>
      </div>
      <p className="mt-2 text-center text-xs text-slate-400">
        Blue Tips · Blue Collar Tips &amp; Reviews
      </p>

      {deleting && <DeleteSheet onClose={() => setDeleting(false)} />}
    </div>
  );
}

function WalletCard({ driverId }: { driverId: string }) {
  const fetchWallet = useServerFn(getDriverWallet);
  const request = useServerFn(requestWalletPayout);
  const q = useQuery({
    queryKey: ["app-wallet", driverId],
    queryFn: () => fetchWallet({ data: { driverId } }),
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const w = q.data;
  return (
    <>
      <SectionTitle>Earnings</SectionTitle>
      <Card className="p-4">
        {!w ? (
          <Skeleton className="h-20" />
        ) : (
          <>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[13px] font-medium text-slate-500">Available to withdraw</p>
                <p className="display mt-0.5 text-3xl font-bold">{money(w.availableCents)}</p>
              </div>
              <div className="text-right text-xs text-slate-500">
                <p>Paid out</p>
                <p className="text-sm font-semibold text-slate-700">{money(w.paidCents)}</p>
              </div>
            </div>
            {w.openRequest ? (
              <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2.5 text-[13px] text-blue-900">
                Payout of {money(w.openRequest.amount_cents)} is {w.openRequest.status}. Usually
                paid within {w.processingDays} business days.
              </p>
            ) : !w.payoutDestination ? (
              <a
                href="/dashboard/driver"
                className="mt-3 flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] font-medium text-amber-900"
              >
                Add a payout account to withdraw <ChevronRight size={16} />
              </a>
            ) : (
              <button
                disabled={!canWithdraw(w) || busy}
                onClick={async () => {
                  setBusy(true);
                  setMsg(null);
                  try {
                    await request({ data: { driverId, amountCents: w.availableCents } });
                    haptic("MEDIUM");
                    setMsg("Payout requested. You'll be notified when it's sent.");
                    await q.refetch();
                  } catch (e) {
                    setMsg(e instanceof Error ? e.message : "Could not request payout");
                  } finally {
                    setBusy(false);
                  }
                }}
                className="mt-4 w-full rounded-2xl bg-[#0b2545] py-3.5 text-[15px] font-bold text-white disabled:bg-slate-200 disabled:text-slate-500"
              >
                {busy
                  ? "Requesting…"
                  : canWithdraw(w)
                    ? `Withdraw ${money(w.availableCents)}`
                    : `Withdraw available at ${money(w.minimumCents)}`}
              </button>
            )}
            {msg && <p className="mt-2 text-[13px] text-slate-600">{msg}</p>}
          </>
        )}
      </Card>
    </>
  );
}

function NotifyRow({
  driverId,
  initial,
  hasPhone,
  onSaved,
}: {
  driverId: string;
  initial: boolean;
  hasPhone: boolean;
  onSaved: () => Promise<void>;
}) {
  const save = useServerFn(updateNotifyPrefs);
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <SectionTitle>Notifications</SectionTitle>
      <Card>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Bell size={20} className="text-slate-400" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">Text me about new tips &amp; reviews</p>
            {!hasPhone && (
              <p className="text-xs text-slate-500">
                Add your phone number in your profile on the website first.
              </p>
            )}
          </div>
          <button
            role="switch"
            aria-checked={on}
            disabled={busy}
            onClick={async () => {
              const next = !on;
              setOn(next);
              setBusy(true);
              haptic();
              try {
                await save({ data: { driverId, notifySms: next } });
                await onSaved();
              } catch {
                setOn(!next);
              } finally {
                setBusy(false);
              }
            }}
            className={`relative h-8 w-[52px] shrink-0 rounded-full transition ${on ? "bg-emerald-500" : "bg-slate-300"}`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[24px]" : "left-1"}`}
            />
          </button>
        </div>
      </Card>
    </>
  );
}

function MenuRow({
  icon,
  label,
  hint,
  href,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  href: string;
}) {
  return (
    <li>
      <a href={href} className="flex items-center gap-3 px-4 py-3.5">
        <span className="text-slate-400">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{label}</span>
          {hint && <span className="block truncate text-xs text-slate-500">{hint}</span>}
        </span>
        {href.startsWith("/dashboard") ? (
          <ExternalLink size={16} className="text-slate-300" />
        ) : (
          <ChevronRight size={16} className="text-slate-300" />
        )}
      </a>
    </li>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const del = useServerFn(deleteMyAccount);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="w-full rounded-t-3xl bg-white px-5 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
        <h2 className="text-lg font-bold">Delete your account?</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          This permanently deletes your login and personal details. Tips and reviews you received
          stay in your company's records. Request any available payout first. This can't be undone.
        </p>
        <label className="mt-4 block text-[13px] font-semibold text-slate-600">
          Type DELETE to confirm
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoCapitalize="characters"
            className="app-input mt-1.5"
          />
        </label>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={onClose}
            className="rounded-2xl bg-slate-100 py-3.5 text-[15px] font-semibold"
          >
            Cancel
          </button>
          <button
            disabled={text !== "DELETE" || busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await del({ data: { confirm: "DELETE" } });
                resetAppState(qc);
                navigate({ to: "/app/login", replace: true });
              } catch (e) {
                setError(e instanceof Error ? e.message : "Could not delete account");
                setBusy(false);
              }
            }}
            className="rounded-2xl bg-red-600 py-3.5 text-[15px] font-bold text-white disabled:opacity-40"
          >
            {busy ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

function canWithdraw(w: { canRequest: boolean; availableCents: number; minimumCents: number }) {
  return w.canRequest && w.availableCents > 0 && w.availableCents >= w.minimumCents;
}
