import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Trophy, Users } from "lucide-react";
import { getAppTeam } from "@/lib/app.functions";
import {
  Avatar,
  Card,
  Chips,
  EmptyState,
  ScreenHeader,
  SectionTitle,
  Skeleton,
  Stars,
  money,
  shortName,
  timeAgo,
  useApp,
  viewerTz,
} from "@/components/app/AppKit";
import { haptic } from "@/lib/native";

export const Route = createFileRoute("/app/team")({ component: TeamScreen });

function TeamScreen() {
  const { home, isOwner, selectDriver } = useApp();
  const navigate = useNavigate();
  const fetchTeam = useServerFn(getAppTeam);
  const companies = home?.account.adminCompanies ?? [];
  const [companyId, setCompanyId] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!companyId && companies.length) setCompanyId(companies[0].id);
  }, [companies, companyId]);
  useEffect(() => {
    if (home && !isOwner) navigate({ to: "/app", replace: true });
  }, [home, isOwner, navigate]);

  const q = useQuery({
    queryKey: ["app-team", companyId],
    enabled: !!companyId,
    queryFn: () => fetchTeam({ data: { companyId: companyId!, tz: viewerTz() } }),
  });
  const t = q.data;

  return (
    <div>
      <ScreenHeader title="Team" subtitle={t?.company.name ?? companies[0]?.name} />
      {companies.length > 1 && companyId && (
        <div className="mb-4">
          <Chips
            value={companyId}
            onChange={setCompanyId}
            options={companies.map((c) => ({ id: c.id, label: c.name }))}
          />
        </div>
      )}
      {!t ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-64" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Card className="px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Tips · month
              </p>
              <p className="display mt-1 text-lg font-bold">
                {money(t.totals?.month_tips, { whole: true })}
              </p>
            </Card>
            <Card className="px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Reviews · month
              </p>
              <p className="display mt-1 text-lg font-bold">{t.totals?.month_reviews ?? 0}</p>
            </Card>
            <Card className="px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Avg rating
              </p>
              <p className="display mt-1 text-lg font-bold">
                {t.totals?.avg_rating ? Number(t.totals.avg_rating).toFixed(1) : "—"}
              </p>
            </Card>
          </div>

          <SectionTitle>
            <span className="flex items-center gap-1.5">
              <Trophy size={14} /> This month's leaderboard
            </span>
          </SectionTitle>
          {t.members.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Users size={26} />}
                title="No employees yet"
                body="Invite your team from the company dashboard. They'll each get their own QR code."
              />
            </Card>
          ) : (
            <Card>
              <ul className="divide-y divide-slate-100">
                {t.members.map((m: any, i: number) => (
                  <li key={m.id}>
                    <button
                      className="flex w-full items-center gap-3 px-4 py-3 text-left"
                      onClick={() => {
                        haptic();
                        selectDriver(m.id);
                        navigate({ to: "/app" });
                      }}
                    >
                      <span
                        className={`w-5 text-center text-sm font-bold ${i < 3 ? "text-[#e07a1f]" : "text-slate-400"}`}
                      >
                        {i + 1}
                      </span>
                      <Avatar name={m.display_name} url={m.photo_url} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium">
                          {m.display_name}
                          {m.status === "pending" && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Pending
                            </span>
                          )}
                        </p>
                        <p className="flex items-center gap-1.5 text-xs text-slate-500">
                          {m.review_count ? (
                            <>
                              <Stars value={Number(m.avg_rating)} size={11} />{" "}
                              {Number(m.avg_rating).toFixed(1)} · {m.month_reviews} this month
                            </>
                          ) : (
                            "No reviews yet"
                          )}
                        </p>
                      </div>
                      <span className="text-[15px] font-semibold text-emerald-700">
                        {money(m.month_tips, { whole: true })}
                      </span>
                      <ChevronRight size={16} className="text-slate-300" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <SectionTitle>Latest reviews</SectionTitle>
          {t.recentReviews.length === 0 ? (
            <Card className="p-4 text-sm text-slate-500">No reviews yet.</Card>
          ) : (
            <ul className="space-y-3">
              {t.recentReviews.map((r: any) => (
                <li key={r.id}>
                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <Stars value={r.stars} size={13} />
                      <span className="text-xs text-slate-400">{timeAgo(r.created_at)}</span>
                    </div>
                    {r.feedback && (
                      <p className="mt-1.5 line-clamp-4 text-sm text-slate-800">“{r.feedback}”</p>
                    )}
                    <p className="mt-2 text-xs text-slate-500">
                      {shortName(r.customer_name)} →{" "}
                      <span className="font-semibold text-slate-700">
                        {r.driver_name ?? "Company"}
                      </span>
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
