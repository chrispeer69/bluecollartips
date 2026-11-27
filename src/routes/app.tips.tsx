import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, CreditCard, Plus, Receipt, X } from "lucide-react";
import { getAppTips } from "@/lib/app.functions";
import { logManualTip } from "@/lib/driver.functions";
import {
  AdminViewBanner,
  Card,
  Chips,
  EmptyState,
  Field,
  ScreenHeader,
  Skeleton,
  dayLabel,
  money,
  sourceLabel,
  useApp,
} from "@/components/app/AppKit";
import { haptic } from "@/lib/native";

export const Route = createFileRoute("/app/tips")({ component: TipsScreen });

type Filter = "all" | "card" | "cash";

function TipsScreen() {
  const { home, driverId } = useApp();
  const fetchTips = useServerFn(getAppTips);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);

  const q = useInfiniteQuery({
    queryKey: ["app-tips", driverId, filter],
    enabled: !!driverId && !!home?.driver,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      fetchTips({ data: { driverId: driverId!, before: pageParam, source: filter } }),
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });
  const tips = q.data?.pages.flatMap((p) => p.tips) ?? [];
  const groups: { day: string; items: typeof tips; total: number }[] = [];
  for (const t of tips) {
    const day = dayLabel(t.created_at);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) groups.push((g = { day, items: [], total: 0 }));
    g.items.push(t);
    g.total += t.driver_amount_cents;
  }
  const totals = home?.totals;

  return (
    <div>
      <AdminViewBanner />
      <ScreenHeader
        title="Tips"
        subtitle={home?.driver?.company?.name}
        right={
          home?.driver?.status === "active" && (
            <button
              onClick={() => {
                haptic();
                setLogging(true);
              }}
              className="flex items-center gap-1.5 rounded-full bg-[#0b2545] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Plus size={16} /> Cash tip
            </button>
          )
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <Summary label="This week" value={money(totals?.week, { whole: true })} />
        <Summary label="This month" value={money(totals?.month, { whole: true })} />
        <Summary label="All time" value={money(totals?.all_time, { whole: true })} />
      </div>

      <div className="mt-5">
        <Chips<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All tips" },
            { id: "card", label: "Card" },
            { id: "cash", label: "Cash & apps" },
          ]}
        />
      </div>

      {q.isLoading ? (
        <div className="mt-5 space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-40" />
        </div>
      ) : tips.length === 0 ? (
        <EmptyState
          icon={<Receipt size={26} />}
          title="No tips yet"
          body={
            filter === "all"
              ? "Show your QR code at the end of each job. Card tips appear here instantly."
              : "Nothing in this filter yet."
          }
        />
      ) : (
        <>
          {groups.map((g) => (
            <section key={g.day} className="mt-5">
              <div className="mb-2 flex items-baseline justify-between px-1">
                <h2 className="text-[13px] font-semibold uppercase tracking-wider text-slate-500">
                  {g.day}
                </h2>
                <span className="text-[13px] font-semibold text-slate-600">{money(g.total)}</span>
              </div>
              <Card>
                <ul className="divide-y divide-slate-100">
                  {g.items.map((t) => {
                    const card = t.source === "stripe";
                    const expanded = open === t.id;
                    return (
                      <li key={t.id}>
                        <button
                          className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
                          onClick={() => setOpen(expanded ? null : t.id)}
                        >
                          <div
                            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${card ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"}`}
                          >
                            {card ? <CreditCard size={18} /> : <Banknote size={18} />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-medium">
                              {t.customer_name || "Customer"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {sourceLabel(t.source)} ·{" "}
                              {new Date(t.created_at).toLocaleTimeString("en-US", {
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                              {!card && !t.verified && " · Unverified"}
                              {t.disputed && " · Disputed"}
                            </p>
                          </div>
                          <span className="text-[15px] font-semibold text-emerald-700">
                            +{money(t.driver_amount_cents)}
                          </span>
                        </button>
                        {expanded && (
                          <div className="space-y-1.5 bg-slate-50 px-4 py-3 text-[13px]">
                            <Line label="Customer paid" value={money(t.amount_cents)} />
                            {card && (
                              <Line
                                label="Service fee"
                                value={`−${money(t.platform_amount_cents)}`}
                              />
                            )}
                            <Line label="You keep" value={money(t.driver_amount_cents)} bold />
                            {!card && (
                              <p className="pt-1 text-xs text-slate-500">
                                Logged for your records only. Cash and app tips are not withdrawn
                                through Blue Tips.
                              </p>
                            )}
                            {t.note && <p className="pt-1 text-slate-600">Note: {t.note}</p>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
          {q.hasNextPage && (
            <button
              onClick={() => q.fetchNextPage()}
              disabled={q.isFetchingNextPage}
              className="mt-4 w-full rounded-2xl bg-white py-3.5 text-sm font-semibold text-[#0b2545] ring-1 ring-slate-200"
            >
              {q.isFetchingNextPage ? "Loading…" : "Load older tips"}
            </button>
          )}
        </>
      )}

      {logging && driverId && <LogTipSheet driverId={driverId} onClose={() => setLogging(false)} />}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <Card className="px-3 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="display mt-1 text-lg font-bold">{value}</p>
    </Card>
  );
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div
      className={`flex justify-between ${bold ? "font-semibold text-slate-900" : "text-slate-600"}`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

const QUICK = [5, 10, 20, 50];
const SOURCES = [
  { id: "cash", label: "Cash" },
  { id: "venmo", label: "Venmo" },
  { id: "cashapp", label: "Cash App" },
  { id: "zelle", label: "Zelle" },
  { id: "paypal", label: "PayPal" },
  { id: "other", label: "Other" },
] as const;

function LogTipSheet({ driverId, onClose }: { driverId: string; onClose: () => void }) {
  const log = useServerFn(logManualTip);
  const { refresh } = useApp();
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState<(typeof SOURCES)[number]["id"]>("cash");
  const [customer, setCustomer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cents = Math.round(parseFloat(amount || "0") * 100);

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white px-5 pt-3"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200" />
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Log a cash or app tip</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-slate-500"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mt-1 text-[13px] text-slate-500">
          For your records, so your totals are complete.
        </p>
        <form
          className="mt-4 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (!(cents >= 100)) return setError("Enter at least $1.00.");
            setBusy(true);
            try {
              await log({
                data: { driverId, amountCents: cents, source, customerName: customer || null },
              });
              haptic("MEDIUM");
              await refresh();
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div>
            <div className="flex items-center rounded-2xl border border-slate-200 px-4">
              <span className="text-3xl font-bold text-slate-400">$</span>
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                inputMode="decimal"
                placeholder="0"
                autoFocus
                className="w-full bg-transparent py-3 pl-2 text-3xl font-bold outline-none"
              />
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {QUICK.map((v) => (
                <button
                  type="button"
                  key={v}
                  onClick={() => setAmount(String(v))}
                  className="rounded-xl bg-slate-100 py-2.5 text-sm font-semibold"
                >
                  ${v}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold text-slate-600">Paid with</span>
            <div className="flex flex-wrap gap-2">
              {SOURCES.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => setSource(s.id)}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${source === s.id ? "bg-[#0b2545] text-white" : "bg-slate-100 text-slate-700"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <Field label="Customer name (optional)">
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              className="app-input"
              autoComplete="off"
            />
          </Field>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            disabled={busy}
            className="w-full rounded-2xl bg-[#0b2545] py-4 text-base font-bold text-white disabled:opacity-50"
          >
            {busy ? "Saving…" : cents >= 100 ? `Save ${money(cents)} tip` : "Save tip"}
          </button>
        </form>
      </div>
    </div>
  );
}
