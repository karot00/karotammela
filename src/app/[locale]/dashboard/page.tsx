import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { permanentRedirect } from "next/navigation";

import { UnlockedDashboard } from "@/components/unlocked-dashboard";
import type { AiPulseData } from "@/components/ai-pulse/ai-pulse-shell";
import { getChangelog } from "@/lib/changelog";
import {
  getDashboardViewPath,
  normalizeDashboardView,
} from "@/lib/dashboard-views";
import { getCachedDashboardStats } from "@/lib/db/stats-cache";
import {
  getAvailableTickers,
  getLatestTrends,
  getLatestRepos,
  getStockHistory,
} from "@/lib/db/queries";
import { getLocaleFromSegment, getLocalizedAlternates } from "@/lib/seo";
import { trackServerEvent } from "@/lib/telemetry/events";
import { AI_TICKERS } from "@/lib/ai/stocks-fetcher";

type DashboardPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    view?: string;
    post?: string;
  }>;
};

type StatsResponse = {
  totalAttempts: number;
  unlockedCount: number;
  directUnlockCount: number;
  highestLevel: number;
  avgMessagesToUnlock: number;
  latestUnlockAt: string | null;
};

export async function generateMetadata({
  params,
  searchParams,
}: DashboardPageProps): Promise<Metadata> {
  const { locale } = await params;
  const { view } = await searchParams;
  const currentLocale = getLocaleFromSegment(locale);
  const t = await getTranslations({
    locale: currentLocale,
    namespace: "dashboard",
  });

  return {
    title: t("title"),
    description: t("description") || undefined,
    alternates: getLocalizedAlternates(
      getDashboardViewPath(normalizeDashboardView(view)),
    ),
  };
}

async function getStats(): Promise<StatsResponse | null> {
  if (!process.env.TURSO_DATABASE_URL) {
    console.warn(
      "[dashboard] TURSO_DATABASE_URL is missing; returning null stats.",
    );
    return null;
  }

  try {
    const stats = await getCachedDashboardStats();

    return {
      ...stats,
      latestUnlockAt: stats.latestUnlockAt
        ? stats.latestUnlockAt.toISOString()
        : null,
    };
  } catch (error) {
    console.error("[dashboard] Failed to read stats", error);
    return null;
  }
}

async function getAiPulseData(): Promise<AiPulseData | null> {
  if (!process.env.TURSO_DATABASE_URL) {
    return null;
  }

  try {
    const [trends, repos, availableTickers] = await Promise.all([
      getLatestTrends(),
      getLatestRepos(),
      getAvailableTickers(),
    ]);

    const initialTicker =
      availableTickers.length > 0 ? (availableTickers[0] ?? "NVDA") : "NVDA";
    const initialStockData = await getStockHistory(initialTicker, 365);

    // Map ticker strings back to { ticker, name } using AI_TICKERS as source of truth
    const tickerMap = new Map<string, string>(
      AI_TICKERS.map((t) => [t.ticker, t.name]),
    );
    const displayTickers =
      availableTickers.length > 0
        ? availableTickers.map((t) => ({
            ticker: t,
            name: tickerMap.get(t) ?? t,
          }))
        : AI_TICKERS.map((t) => ({ ticker: t.ticker, name: t.name }));

    return {
      trends,
      repos,
      initialTicker,
      initialStockData,
      availableTickers: displayTickers,
    };
  } catch (err) {
    console.error("[dashboard] Failed to fetch AI Pulse data", err);
    return null;
  }
}

export default async function DashboardPage({
  params,
  searchParams,
}: DashboardPageProps) {
  const { locale } = await params;
  const query = await searchParams;

  // The blog moved out of the dashboard: send old links to the blog itself.
  if (query.view === "blog") {
    permanentRedirect(
      query.post
        ? `/${locale}/blog/${encodeURIComponent(query.post)}`
        : `/${locale}/blog`,
    );
  }

  const view = normalizeDashboardView(query.view);

  setRequestLocale(locale);
  trackServerEvent("dashboard.opened", { locale, view });

  const t = await getTranslations("dashboard");
  const stats = await getStats();
  const changelog = getChangelog(locale === "fi" ? "fi" : "en");
  const aiPulse = view === "ai-pulse" ? await getAiPulseData() : null;

  return (
    <UnlockedDashboard
      locale={locale}
      initialView={view}
      changelog={changelog}
      aiPulse={aiPulse}
      stats={
        stats
          ? {
              ...stats,
            }
          : null
      }
      copy={{
        badge: t("badge"),
        title: t("title"),
        description: t("description"),
        navigationLabel: t("navigationLabel"),
        navOverview: t("navOverview"),
        navProjects: t("navProjects"),
        navTech: t("navTech"),
        navBlog: t("navBlog"),
        navChangelog: t("navChangelog"),
        navSettings: t("navSettings"),
        menuLabel: t("menuLabel"),
        homeLinkLabel: t("homeLinkLabel"),
        aboutTitle: t("aboutTitle"),
        aboutBody: t("aboutBody"),
        profileImageAlt: t("profileImageAlt"),
        leaderboardTitle: t("leaderboardTitle"),
        leaderboardMainNote: t("leaderboardMainNote"),
        leaderboardLocalNote: t("leaderboardLocalNote"),
        analyticsTitle: t("analyticsTitle"),
        totalAttemptsLabel: t("totalAttemptsLabel"),
        unlockedCountLabel: t("unlockedCountLabel"),
        directUnlockCountLabel: t("directUnlockCountLabel"),
        avgMessagesToUnlockLabel: t("avgMessagesToUnlockLabel"),
        latestUnlockLabel: t("latestUnlockLabel"),
        latestUnlockNever: t("latestUnlockNever"),
        sourceOffline: t("sourceOffline"),
        contactTitle: t("contactTitle"),
        contactDescription: t("contactDescription"),
        contactAvailabilityEyebrow: t("contactAvailabilityEyebrow"),
        contactAvailabilityStatus: t("contactAvailabilityStatus"),
        contactConnectLabel: t("contactConnectLabel"),
        contactGithubLabel: t("contactGithubLabel"),
        contactLinkedinLabel: t("contactLinkedinLabel"),
        projectsTitle: t("projectsTitle"),
        projectsProductionSubtitle: t("projectsProductionSubtitle"),
        projectsShowcaseSubtitle: t("projectsShowcaseSubtitle"),
        projectOneTitle: t("projectOneTitle"),
        projectOneDescription: t("projectOneDescription"),
        projectTwoTitle: t("projectTwoTitle"),
        projectTwoDescription: t("projectTwoDescription"),
        projectThreeTitle: t("projectThreeTitle"),
        projectThreeDescription: t("projectThreeDescription"),
        projectFourTitle: t("projectFourTitle"),
        projectFourDescription: t("projectFourDescription"),
        projectExperienceLeviTitle: t("projectExperienceLeviTitle"),
        projectExperienceLeviDescription: t("projectExperienceLeviDescription"),
        projectHiihtogreeniTitle: t("projectHiihtogreeniTitle"),
        projectHiihtogreeniDescription: t("projectHiihtogreeniDescription"),
        projectLeviNowTitle: t("projectLeviNowTitle"),
        projectLeviNowDescription: t("projectLeviNowDescription"),
        projectKanavoiTitle: t("projectKanavoiTitle"),
        projectKanavoiDescription: t("projectKanavoiDescription"),
        projectChoreQuestTitle: t("projectChoreQuestTitle"),
        projectChoreQuestDescription: t("projectChoreQuestDescription"),
        projectProsessistudioTitle: t("projectProsessistudioTitle"),
        projectProsessistudioDescription: t("projectProsessistudioDescription"),
        projectSkibusRallyTitle: t("projectSkibusRallyTitle"),
        projectSkibusRallyDescription: t("projectSkibusRallyDescription"),
        projectGithubLabel: t("projectGithubLabel"),
         techTitle: t("techTitle"),
         techSecondaryTitle: t("techSecondaryTitle"),
        techCategories: {
          frontend: t("techCategories.frontend"),
          backendDb: t("techCategories.backendDb"),
          infrastructure: t("techCategories.infrastructure"),
          tools: t("techCategories.tools"),
        },
        techItems: {
          nextjs: {
            name: t("techItems.nextjs.name"),
            description: t("techItems.nextjs.description"),
          },
          tailwindCss: {
            name: t("techItems.tailwindCss.name"),
            description: t("techItems.tailwindCss.description"),
          },
          postgresql: {
            name: t("techItems.postgresql.name"),
            description: t("techItems.postgresql.description"),
          },
          sqlite: {
            name: t("techItems.sqlite.name"),
            description: t("techItems.sqlite.description"),
          },
          vercel: {
            name: t("techItems.vercel.name"),
            description: t("techItems.vercel.description"),
          },
          cloudflare: {
            name: t("techItems.cloudflare.name"),
            description: t("techItems.cloudflare.description"),
          },
          github: {
            name: t("techItems.github.name"),
            description: t("techItems.github.description"),
          },
          resend: {
            name: t("techItems.resend.name"),
            description: t("techItems.resend.description"),
          },
          vsCode: {
            name: t("techItems.vsCode.name"),
            description: t("techItems.vsCode.description"),
          },
          kiloCode: {
            name: t("techItems.kiloCode.name"),
            description: t("techItems.kiloCode.description"),
          },
          go: { name: t("techItems.go.name"), description: t("techItems.go.description") },
          chi: { name: t("techItems.chi.name"), description: t("techItems.chi.description") },
          htmx: { name: t("techItems.htmx.name"), description: t("techItems.htmx.description") },
          alpineJs: { name: t("techItems.alpineJs.name"), description: t("techItems.alpineJs.description") },
          sqliteWal: { name: t("techItems.sqliteWal.name"), description: t("techItems.sqliteWal.description") },
          upcloudPostgres: { name: t("techItems.upcloudPostgres.name"), description: t("techItems.upcloudPostgres.description") },
          upcloudVps: { name: t("techItems.upcloudVps.name"), description: t("techItems.upcloudVps.description") },
          hetzner: { name: t("techItems.hetzner.name"), description: t("techItems.hetzner.description") },
          caddy: { name: t("techItems.caddy.name"), description: t("techItems.caddy.description") },
          systemd: { name: t("techItems.systemd.name"), description: t("techItems.systemd.description") },
          letsEncrypt: { name: t("techItems.letsEncrypt.name"), description: t("techItems.letsEncrypt.description") },
          githubActions: { name: t("techItems.githubActions.name"), description: t("techItems.githubActions.description") },
          r2Rclone: { name: t("techItems.r2Rclone.name"), description: t("techItems.r2Rclone.description") },
        },
        settingsLanguageTitle: t("settingsLanguageTitle"),
        settingsLanguageDescription: t("settingsLanguageDescription"),
        settingsCookieTitle: t("settingsCookieTitle"),
        settingsCookieDescription: t("settingsCookieDescription"),
        settingsThemeTitle: t("settingsThemeTitle"),
        settingsThemeDescription: t("settingsThemeDescription"),
        privacyPolicyLink: t("privacyPolicyLink"),
        lightModeLabel: t("lightModeLabel"),
        darkModeLabel: t("darkModeLabel"),
        contactNameLabel: t("contactNameLabel"),
        contactEmailLabel: t("contactEmailLabel"),
        contactCompanyLabel: t("contactCompanyLabel"),
        contactMessageLabel: t("contactMessageLabel"),
        contactSubmitLabel: t("contactSubmitLabel"),
        contactPendingLabel: t("contactPendingLabel"),
        contactSuccessLabel: t("contactSuccessLabel"),
        contactErrorLabel: t("contactErrorLabel"),
        changelogTitle: t("changelogTitle"),
        changelogLead: t("changelogLead"),
        changelogEmptyLabel: t("changelogEmptyLabel"),
        changelogTypeAdded: t("changelogTypeAdded"),
        changelogTypeChanged: t("changelogTypeChanged"),
        changelogTypeFixed: t("changelogTypeFixed"),
        changelogTypeRemoved: t("changelogTypeRemoved"),
        navAiPulse: t("navAiPulse"),
        aiPulseTitle: t("aiPulseTitle"),
        aiPulseDescription: t("aiPulseDescription"),
        aiPulseTrendsTitle: t("aiPulseTrendsTitle"),
        aiPulseStocksTitle: t("aiPulseStocksTitle"),
        aiPulseTickerLabel: t("aiPulseTickerLabel"),
        aiPulseNoTrendsLabel: t("aiPulseNoTrendsLabel"),
        aiPulseLastUpdatedLabel: t("aiPulseLastUpdatedLabel"),
        aiPulseSourceLabel: t("aiPulseSourceLabel"),
        aiPulseLoadingLabel: t("aiPulseLoadingLabel"),
        aiPulseReposTitle: t("aiPulseReposTitle"),
        aiPulseNoReposLabel: t("aiPulseNoReposLabel"),
        aiPulseStarsTodayLabel: t("aiPulseStarsTodayLabel"),
      }}
    />
  );
}
