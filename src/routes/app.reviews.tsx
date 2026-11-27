import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MapPin, MessageSquareQuote } from "lucide-react";
import { getAppReviews } from "@/lib/app.functions";
import {
  AdminViewBanner,
  Card,
  Chips,
  EmptyState,
  ScreenHeader,
  Skeleton,
  Stars,
  shortName,
  timeAgo,
  useApp,
} from "@/components/app/AppKit";

export const Route = createFileRoute("/app/reviews")({ component: ReviewsScreen });

type Filter = "all" | "5" | "comments" | "low";

function ReviewsScreen() {
  const { home, driverId } = useApp();
  const fetchReviews = useServerFn(getAppReviews);
  const [filter, setFilter] = useState<Filter>("all");

  const q = useInfiniteQuery({
    queryKey: ["app-reviews", driverId, filter],
    enabled: !!driverId && !!home?.driver,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      fetchReviews({ data: { driverId: driverId!, before: pageParam, filter } }),
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });
  const reviews = q.data?.pages.flatMap((p) => p.reviews) ?? [];
  // The star breakdown covers all reviews whatever the filter.
  const s = q.data?.pages[0]?.summary;

  return (
    <div>
      <AdminViewBanner />
      <ScreenHeader title="Reviews" subtitle={home?.driver?.company?.name} />

      <Card className="p-4">
        {s ? (
          <div className="flex items-center gap-5">
            <div className="text-center">
              <p className="display text-5xl font-bold leading-none">
                {s.avg ? s.avg.toFixed(1) : "—"}
              </p>
              <div className="mt-2">
                <Stars value={s.avg ?? 0} size={14} />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {s.count} review{s.count === 1 ? "" : "s"}
              </p>
            </div>
            <div className="flex-1 space-y-1">
              {[5, 4, 3, 2, 1].map((n) => {
                const c = s.distribution[n] ?? 0;
                const pct = s.count ? (c / s.count) * 100 : 0;
                return (
                  <div key={n} className="flex items-center gap-2 text-xs">
                    <span className="w-2 text-slate-500">{n}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-right tabular-nums text-slate-500">{c}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <Skeleton className="h-24" />
        )}
      </Card>

      <div className="mt-5">
        <Chips<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { id: "all", label: "All" },
            { id: "5", label: "5 stars" },
            { id: "comments", label: "With comments" },
            { id: "low", label: "Needs attention" },
          ]}
        />
      </div>

      {q.isLoading ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<MessageSquareQuote size={26} />}
          title={filter === "all" ? "No reviews yet" : "Nothing here"}
          body={
            filter === "all"
              ? "Ask every customer to scan your QR before you leave. Most reviews come in within the hour."
              : "No reviews match this filter."
          }
        />
      ) : (
        <ul className="mt-4 space-y-3">
          {reviews.map((r) => (
            <li key={r.id}>
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <Stars value={r.stars} size={15} />
                  <span className="text-xs text-slate-400">{timeAgo(r.created_at)}</span>
                </div>
                {r.feedback ? (
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-800">“{r.feedback}”</p>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">
                    Rated you {r.stars} star{r.stars === 1 ? "" : "s"}, no comment.
                  </p>
                )}
                {Array.isArray(r.quality_badges) && r.quality_badges.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {r.quality_badges.map((b: string) => (
                      <span
                        key={b}
                        className="rounded-full bg-[#0b2545]/5 px-2.5 py-1 text-[11px] font-semibold text-[#13315c]"
                      >
                        {b.replace(/[_-]/g, " ")}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-600">{shortName(r.customer_name)}</span>
                  {(r.job_city || r.job_service) && (
                    <span className="flex items-center gap-1 truncate">
                      <MapPin size={12} />
                      {[r.job_service, r.job_city].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {q.hasNextPage && (
        <button
          onClick={() => q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
          className="mt-4 w-full rounded-2xl bg-white py-3.5 text-sm font-semibold text-[#0b2545] ring-1 ring-slate-200"
        >
          {q.isFetchingNextPage ? "Loading…" : "Load older reviews"}
        </button>
      )}
    </div>
  );
}
