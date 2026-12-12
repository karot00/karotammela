export const DASHBOARD_VIEWS = [
  "overview",
  "projects",
  "tech",
  "changelog",
  "ai-pulse",
  "settings",
] as const;

export type DashboardView = (typeof DASHBOARD_VIEWS)[number];

// Views with content of their own get their own address for search engines.
// The overview lives at /dashboard and settings points there too.
export const INDEXED_DASHBOARD_VIEWS = [
  "projects",
  "tech",
  "changelog",
  "ai-pulse",
] as const satisfies readonly DashboardView[];

export function normalizeDashboardView(value: string | undefined): DashboardView {
  return DASHBOARD_VIEWS.find((view) => view === value) ?? "overview";
}

// The path, without the locale, that search engines should treat as the
// view's own address.
export function getDashboardViewPath(view: DashboardView) {
  return INDEXED_DASHBOARD_VIEWS.some((indexed) => indexed === view)
    ? `dashboard?view=${view}`
    : "dashboard";
}
