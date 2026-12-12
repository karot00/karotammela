import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getDashboardViewPath,
  INDEXED_DASHBOARD_VIEWS,
  normalizeDashboardView,
} from "./dashboard-views";

describe("dashboard views", () => {
  it("keeps known views and falls back to the overview", () => {
    assert.equal(normalizeDashboardView("projects"), "projects");
    assert.equal(normalizeDashboardView("settings"), "settings");
    assert.equal(normalizeDashboardView(undefined), "overview");
    assert.equal(normalizeDashboardView("blog"), "overview");
    assert.equal(normalizeDashboardView("nope"), "overview");
  });

  it("gives indexed views their own address and the rest the dashboard's", () => {
    for (const view of INDEXED_DASHBOARD_VIEWS) {
      assert.equal(getDashboardViewPath(view), `dashboard?view=${view}`);
    }
    assert.equal(getDashboardViewPath("overview"), "dashboard");
    assert.equal(getDashboardViewPath("settings"), "dashboard");
  });

  it("matches the Go build's indexed views", () => {
    assert.deepEqual(
      [...INDEXED_DASHBOARD_VIEWS],
      ["projects", "tech", "changelog", "ai-pulse"],
    );
  });
});
