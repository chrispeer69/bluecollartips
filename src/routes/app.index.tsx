import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ChevronRight, MessageSquareQuote, QrCode, Share2, TrendingUp } from "lucide-react";
import {
  AdminViewBanner,
  Avatar,
  Card,
  SectionTitle,
  Skeleton,
  Stars,
  money,
  shortName,
  sourceLabel,
  timeAgo,
  useApp,
} from "@/components/app/AppKit";
import { haptic, shareLink } from "@/lib/native";

export const Route = createFileRoute("/app/")({ component: HomeScreen });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function HomeScreen() {
  const { home, loading } = useApp();
  const navigate = useNavigate();

  useEffect(() => {
    if (home && !home.driver) navigate({ to: "/app/team", replace: true });
  }, [home, navigate]);

  if (loading || !home?.driver) return <HomeSkeleton />;
  const { driver, totals, rating, latestReview, recentTips, tipUrl } = home;
  const firstName = driver.display_name.split(/\s+/)[0];

  return (
    <div>
      <AdminViewBanner />
      <header className="flex items-center gap-3 pb-4 pt-2">
        <Avatar name={driver.display_name} url={driver.photo_url} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-slate-500">{greeting()},</p>
          <h1 className="display truncate text-2xl font-bold leading-tight">{firstName}</h1>
        </div>
        {driver.company?.logo_url ? (
          <img
            src={driver.company.logo_url}
            alt={driver.company.name}
            className="h-10 max-w-[96px] object-contain"
          />
        ) : (
          <span className="max-w-[120px] truncate text-right text-xs font-semibold text-slate-500">
            {driver.company?.name}
          </span>
        )}
      </header>

      {/* Earnings hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2545] to-[#13315c] p-5 text-white shadow-xl shadow-[#0b2545]/20">
        <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/5" />
        <p className="text-[13px] font-medium text-white/70">Tips today</p>
        <p className="display mt-1 text-[44px] font-bold leading-none tracking-tight">
          {money(totals?.today, { whole: true })}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
          <MiniStat label="This week" value={money(totals?.week, { whole: true })} />
          <MiniStat label="This month" value={money(totals?.month, { whole: true })} />
          <MiniStat label="All time" value={money(totals?.all_time, { whole: true })} />
        </div>
      </div>

      {/* Primary action */}
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-3">
        <Link
          to="/app/qr"
          onClick={() => haptic("MEDIUM")}
          className="flex items-center justify-center gap-2.5 rounded-2xl bg-[#e07a1f] px-5 py-4 text-base font-bold text-white shadow-lg shadow-[#e07a1f]/30 active:scale-[0.98]"
        >
          <QrCode size={22} /> Show my QR code
        </Link>
        <button
          aria-label="Share my tip link"
          disabled={!tipUrl}
          onClick={() =>
            tipUrl &&
            shareLink({
              title: `Rate & tip ${firstName}`,
              text: `Thanks for choosing ${driver.company?.name ?? "us"}! If I did a great job, you can leave a review or a tip here:`,
              url: tipUrl,
            })
          }
          className="grid w-[60px] place-items-center rounded-2xl bg-white text-[#0b2545] shadow-[0_1px_2px_rgba(11,37,69,0.06),0_4px_16px_rgba(11,37,69,0.06)] active:scale-[0.98]"
        >
          <Share2 size={22} />
        </button>
      </div>

      {/* Rating */}
      <SectionTitle
        action={
          <Link to="/app/reviews" className="text-[13px] font-semibold text-[#13315c]">
            See all
          </Link>
        }
      >
        My rating
      </SectionTitle>
      <Card className="p-4">
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="display text-4xl font-bold leading-none">
              {rating?.avg ? rating.avg.toFixed(1) : "—"}
            </p>
            <div className="mt-1.5">
              <Stars value={rating?.avg ?? 0} size={13} />
            </div>
          </div>
          <div className="flex-1 border-l border-slate-100 pl-4 text-sm">
            <Row label="Reviews" value={String(rating?.count ?? 0)} />
            <Row label="This month" value={String(rating?.monthCount ?? 0)} />
            <Row label="5-star" value={String(rating?.fiveStar ?? 0)} />
          </div>
        </div>
        {latestReview && (
          <Link to="/app/reviews" className="mt-4 block rounded-xl bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <Stars value={latestReview.stars} size={12} />
              <span className="text-xs text-slate-400">{timeAgo(latestReview.created_at)}</span>
            </div>
            {latestReview.feedback ? (
              <p className="mt-1.5 line-clamp-3 text-sm text-slate-700">
                “{latestReview.feedback}”
              </p>
            ) : (
              <p className="mt-1.5 text-sm text-slate-500">
                Left a {latestReview.stars}-star rating
              </p>
            )}
            <p className="mt-1 text-xs font-medium text-slate-500">
              {shortName(latestReview.customer_name)}
            </p>
          </Link>
        )}
        {!latestReview && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-500">
            <MessageSquareQuote size={18} className="shrink-0" /> Show your QR at the end of a job
            to get your first review.
          </p>
        )}
      </Card>

      {/* Recent tips */}
      <SectionTitle
        action={
          <Link to="/app/tips" className="text-[13px] font-semibold text-[#13315c]">
            See all
          </Link>
        }
      >
        Recent tips
      </SectionTitle>
      <Card>
        {recentTips.length === 0 ? (
          <p className="flex items-center gap-2 p-4 text-sm text-slate-500">
            <TrendingUp size={18} className="shrink-0" /> Your tips will show up here the moment a
            customer sends one.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentTips.map((t: any) => (
              <li key={t.id}>
                <Link to="/app/tips" className="flex items-center gap-3 px-4 py-3.5">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-sm font-bold text-emerald-700">
                    $
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{shortName(t.customer_name)}</p>
                    <p className="text-xs text-slate-500">
                      {sourceLabel(t.source)} · {timeAgo(t.created_at)}
                    </p>
                  </div>
                  <span className="text-[15px] font-semibold text-emerald-700">
                    +{money(t.driver_amount_cents)}
                  </span>
                  <ChevronRight size={16} className="text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-white/60">{label}</p>
      <p className="mt-0.5 text-lg font-semibold">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-0.5">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="pt-2">
      <div className="flex items-center gap-3 pb-4">
        <Skeleton className="h-11 w-11 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-6 w-32" />
        </div>
      </div>
      <Skeleton className="h-44 rounded-3xl" />
      <Skeleton className="mt-4 h-14 rounded-2xl" />
      <Skeleton className="mt-8 h-40 rounded-2xl" />
      <Skeleton className="mt-8 h-48 rounded-2xl" />
    </div>
  );
}
