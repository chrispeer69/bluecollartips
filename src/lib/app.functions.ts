// Server functions for the phone app (/app). Totals are computed in SQL in the
// viewer's own time zone so "today" and "this week" match the driver's clock.
import { createServerFn } from "@tanstack/react-start";
import { requireAuth } from "@/auth/middleware";
import { z } from "zod";

const tzSchema = z
  .string()
  .max(64)
  .optional()
  .transform((tz) => {
    if (!tz) return "America/New_York";
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return tz;
    } catch {
      return "America/New_York";
    }
  });

function publicOrigin() {
  return (process.env.APP_PUBLIC_URL ?? "https://bluecollartips.app").replace(/\/$/, "");
}

function companyOf(driver: any) {
  return Array.isArray(driver?.companies) ? driver.companies[0] : driver?.companies;
}

async function loadDriver(userId: string, driverId?: string) {
  const { resolveAccessibleDriver } = await import("./driver.functions");
  return resolveAccessibleDriver(userId, driverId);
}

/** Everything the Home screen needs in one round trip. */
export const getAppHome = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z.object({ driverId: z.string().uuid().optional(), tz: tzSchema }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { db, sql: getSql } = await import("@/db/client.server");
    const sql = getSql();
    const { data: account } = await db
      .from("users")
      .select("email, full_name")
      .eq("id", userId)
      .maybeSingle();
    if (account?.email) {
      const { acceptPendingEmailInvites } = await import("@/auth/email-invites.server");
      await acceptPendingEmailInvites(userId, account.email);
    }
    const resolved = await loadDriver(userId, data.driverId);
    const { roles, accessibleDrivers } = resolved;
    // An owner with no employee profile of their own lands on the Team screen
    // rather than on whichever employee happens to sort first.
    const driver =
      !data.driverId && resolved.driver && resolved.driver.user_id !== userId
        ? null
        : resolved.driver;
    const adminCompanyIds = roles
      .filter((r: any) => r.role === "company_admin" && r.company_id)
      .map((r: any) => r.company_id as string);
    const isSuper = roles.some((r: any) => r.role === "super_admin");
    let adminCompanies: { id: string; name: string; slug: string; logo_url: string | null }[] = [];
    if (adminCompanyIds.length) {
      adminCompanies =
        (await sql`SELECT id, name, slug, logo_url FROM companies WHERE id IN ${sql(adminCompanyIds)} ORDER BY name`) as any;
    }
    const account_ = {
      email: account?.email ?? null,
      name: account?.full_name ?? null,
      isSuper,
      adminCompanies,
    };

    if (!driver) {
      return {
        driver: null,
        account: account_,
        accessibleDrivers,
        viewingAsAdmin: false,
        tipUrl: null,
        totals: null,
        rating: null,
        latestReview: null,
        recentTips: [],
      };
    }
    const tz = data.tz;
    const [totals] = await sql`
      SELECT
        COALESCE(SUM(driver_amount_cents) FILTER (WHERE (created_at AT TIME ZONE ${tz})::date = (now() AT TIME ZONE ${tz})::date), 0)::int AS today,
        COALESCE(SUM(driver_amount_cents) FILTER (WHERE created_at AT TIME ZONE ${tz} >= date_trunc('week', now() AT TIME ZONE ${tz})), 0)::int AS week,
        COALESCE(SUM(driver_amount_cents) FILTER (WHERE created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz})), 0)::int AS month,
        COALESCE(SUM(driver_amount_cents), 0)::int AS all_time,
        COUNT(*) FILTER (WHERE created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz}))::int AS month_count,
        COUNT(*)::int AS all_count
      FROM tips
      WHERE driver_id = ${driver.id} AND refunded_at IS NULL`;
    const [rating] = await sql`
      SELECT
        ROUND(AVG(stars)::numeric, 2)::float AS avg,
        COUNT(*)::int AS count,
        COUNT(*) FILTER (WHERE created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz}))::int AS month_count,
        COUNT(*) FILTER (WHERE stars = 5)::int AS five_star
      FROM ratings WHERE driver_id = ${driver.id}`;
    const [latestReview] = await sql`
      SELECT id, stars, feedback, customer_name, created_at FROM ratings
      WHERE driver_id = ${driver.id} ORDER BY created_at DESC LIMIT 1`;
    const recentTips = await sql`
      SELECT id, amount_cents, driver_amount_cents, source, customer_name, created_at FROM tips
      WHERE driver_id = ${driver.id} AND refunded_at IS NULL ORDER BY created_at DESC LIMIT 3`;
    const company = companyOf(driver);
    const viewingAsAdmin = driver.user_id !== userId && (isSuper || adminCompanyIds.length > 0);
    return {
      driver: {
        id: driver.id,
        company_id: driver.company_id,
        display_name: driver.display_name,
        photo_url: driver.photo_url,
        status: driver.status,
        notify_sms: !!driver.notify_sms,
        phone: driver.phone ?? null,
        company: company
          ? {
              name: company.name,
              slug: company.slug,
              logo_url: company.logo_url,
              primary_color: company.primary_color,
            }
          : null,
      },
      account: account_,
      accessibleDrivers: accessibleDrivers.map((d: any) => ({
        id: d.id,
        display_name: d.display_name,
        own: d.user_id === userId,
        company: companyOf(d)?.name ?? null,
      })),
      viewingAsAdmin,
      tipUrl: company?.slug ? `${publicOrigin()}/${company.slug}/d/${driver.slug}` : null,
      totals: totals ?? null,
      rating: rating
        ? {
            avg: rating.count ? Number(rating.avg) : null,
            count: rating.count,
            monthCount: rating.month_count,
            fiveStar: rating.five_star,
          }
        : null,
      latestReview: latestReview ?? null,
      recentTips: recentTips as any[],
    };
  });

const PAGE = 30;

/** Tip history, newest first, paged by created_at cursor. */
export const getAppTips = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z
      .object({
        driverId: z.string().uuid(),
        before: z.string().datetime({ offset: true }).optional(),
        source: z.enum(["all", "card", "cash"]).default("all"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { driver } = await loadDriver(context.userId, data.driverId);
    if (!driver) throw new Error("Not found");
    const { sql: getSql } = await import("@/db/client.server");
    const sql = getSql();
    const rows = await sql`
      SELECT id, amount_cents, driver_amount_cents, platform_amount_cents, source, customer_name, note,
             verified, disputed, created_at, rating_id
      FROM tips
      WHERE driver_id = ${driver.id} AND refunded_at IS NULL
        ${data.before ? sql`AND created_at < ${data.before}` : sql``}
        ${data.source === "card" ? sql`AND source = 'stripe'` : data.source === "cash" ? sql`AND source <> 'stripe'` : sql``}
      ORDER BY created_at DESC
      LIMIT ${PAGE + 1}`;
    const more = rows.length > PAGE;
    const tips = (more ? rows.slice(0, PAGE) : rows).map((t: any) => ({
      ...t,
      created_at: new Date(t.created_at).toISOString(),
    }));
    return { tips, nextBefore: more ? tips[tips.length - 1].created_at : null };
  });

/** Reviews, newest first, with a star breakdown. */
export const getAppReviews = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z
      .object({
        driverId: z.string().uuid(),
        before: z.string().datetime({ offset: true }).optional(),
        filter: z.enum(["all", "5", "comments", "low"]).default("all"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { driver } = await loadDriver(context.userId, data.driverId);
    if (!driver) throw new Error("Not found");
    const { sql: getSql } = await import("@/db/client.server");
    const sql = getSql();
    const filter =
      data.filter === "5"
        ? sql`AND stars = 5`
        : data.filter === "comments"
          ? sql`AND COALESCE(btrim(feedback), '') <> ''`
          : data.filter === "low"
            ? sql`AND stars <= 2`
            : sql``;
    const rows = await sql`
      SELECT id, stars, feedback, customer_name, quality_badges, job_city, job_service, created_at
      FROM ratings
      WHERE driver_id = ${driver.id} ${filter}
        ${data.before ? sql`AND created_at < ${data.before}` : sql``}
      ORDER BY created_at DESC
      LIMIT ${PAGE + 1}`;
    const more = rows.length > PAGE;
    const reviews = (more ? rows.slice(0, PAGE) : rows).map((r: any) => ({
      ...r,
      created_at: new Date(r.created_at).toISOString(),
    }));
    let summary: {
      count: number;
      avg: number | null;
      distribution: Record<number, number>;
    } | null = null;
    if (!data.before) {
      const dist =
        await sql`SELECT stars, COUNT(*)::int AS n FROM ratings WHERE driver_id = ${driver.id} GROUP BY stars`;
      const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let count = 0,
        sum = 0;
      for (const row of dist as any[]) {
        distribution[row.stars] = row.n;
        count += row.n;
        sum += row.stars * row.n;
      }
      summary = { count, avg: count ? Math.round((sum / count) * 100) / 100 : null, distribution };
    }
    return { reviews, summary, nextBefore: more ? reviews[reviews.length - 1].created_at : null };
  });

/** Owner view: every employee in a company with this month's tips and rating. */
export const getAppTeam = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ companyId: z.string().uuid(), tz: tzSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { db, sql: getSql } = await import("@/db/client.server");
    const { data: roles } = await db
      .from("user_roles")
      .select("role, company_id")
      .eq("user_id", context.userId);
    const allowed = (roles ?? []).some(
      (r: any) =>
        r.role === "super_admin" || (r.role === "company_admin" && r.company_id === data.companyId),
    );
    if (!allowed) throw new Error("Not allowed");
    const sql = getSql();
    const tz = data.tz;
    const [company] =
      await sql`SELECT id, name, slug, logo_url FROM companies WHERE id = ${data.companyId}`;
    if (!company) throw new Error("Not found");
    const members = await sql`
      SELECT d.id, d.display_name, d.photo_url, d.status, d.slug,
        (SELECT COALESCE(SUM(t.driver_amount_cents), 0)::int FROM tips t
          WHERE t.driver_id = d.id AND t.refunded_at IS NULL
            AND t.created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz})) AS month_tips,
        (SELECT COUNT(*)::int FROM ratings r WHERE r.driver_id = d.id
            AND r.created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz})) AS month_reviews,
        (SELECT ROUND(AVG(r.stars)::numeric, 2)::float FROM ratings r WHERE r.driver_id = d.id) AS avg_rating,
        (SELECT COUNT(*)::int FROM ratings r WHERE r.driver_id = d.id) AS review_count
      FROM drivers d
      WHERE d.company_id = ${data.companyId} AND d.status <> 'deactivated'
      ORDER BY month_tips DESC, month_reviews DESC, d.display_name`;
    const [totals] = await sql`
      SELECT
        (SELECT COALESCE(SUM(amount_cents), 0)::int FROM tips WHERE company_id = ${data.companyId} AND refunded_at IS NULL
          AND created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz})) AS month_tips,
        (SELECT COUNT(*)::int FROM ratings WHERE company_id = ${data.companyId}
          AND created_at AT TIME ZONE ${tz} >= date_trunc('month', now() AT TIME ZONE ${tz})) AS month_reviews,
        (SELECT ROUND(AVG(stars)::numeric, 2)::float FROM ratings WHERE company_id = ${data.companyId}) AS avg_rating`;
    const recentReviews = await sql`
      SELECT r.id, r.stars, r.feedback, r.customer_name, r.created_at, d.display_name AS driver_name
      FROM ratings r LEFT JOIN drivers d ON d.id = r.driver_id
      WHERE r.company_id = ${data.companyId}
      ORDER BY r.created_at DESC LIMIT 10`;
    return {
      company,
      members: members as any[],
      totals,
      recentReviews: (recentReviews as any[]).map((r) => ({
        ...r,
        created_at: new Date(r.created_at).toISOString(),
      })),
      companyTipUrl: `${publicOrigin()}/${company.slug}`,
    };
  });

/**
 * In-app account deletion (required by Apple 5.1.1(v) and Google Play).
 * Removes the login and personal details. Tips and reviews stay with the
 * company's records but are no longer linked to this person's login.
 * Owners must close a company account through support so a company is never
 * left without an admin.
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ confirm: z.literal("DELETE") }).parse(d))
  .handler(async ({ context }) => {
    const { sql: getSql } = await import("@/db/client.server");
    const { destroySession } = await import("@/auth/session.server");
    const sql = getSql();
    const userId = context.userId;
    const roles = await sql`SELECT role FROM user_roles WHERE user_id = ${userId}`;
    if (roles.some((r: any) => r.role === "company_admin" || r.role === "super_admin")) {
      throw new Error(
        "Owner and admin accounts are closed by our support team so your company's records stay safe. Open Help & support in your company dashboard and ask us to close your account.",
      );
    }
    await destroySession();
    await sql.begin(async (tx: any) => {
      await tx`UPDATE drivers SET user_id = NULL WHERE user_id = ${userId}`;
      try {
        await tx.savepoint(async (sp: any) => {
          await sp`DELETE FROM users WHERE id = ${userId}`;
        });
      } catch (err: any) {
        // Payout history references the requester (ON DELETE RESTRICT), so
        // keep a scrubbed shell row instead of the person's details.
        if (err?.code !== "23503") throw err;
        await tx`DELETE FROM sessions WHERE user_id = ${userId}`;
        await tx`DELETE FROM oauth_accounts WHERE user_id = ${userId}`;
        await tx`DELETE FROM password_reset_tokens WHERE user_id = ${userId}`;
        await tx`DELETE FROM user_roles WHERE user_id = ${userId}`;
        await tx`DELETE FROM join_requests WHERE user_id = ${userId}`;
        await tx`DELETE FROM profiles WHERE id = ${userId}`;
        await tx`
          UPDATE users SET email = ${`deleted-${userId}@deleted.invalid`}, full_name = 'Deleted user',
            phone = NULL, photo_url = NULL, password_hash = NULL, updated_at = now()
          WHERE id = ${userId}`;
      }
    });
    return { ok: true };
  });
