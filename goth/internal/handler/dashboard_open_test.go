package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
	"goth/internal/ai"
	"goth/internal/config"
	"goth/internal/view"
)

// dashboardRequest serves the dashboard for a locale with no cookies.
func dashboardRequest(t *testing.T, locale, query string) *httptest.ResponseRecorder {
	t.Helper()
	vr, err := view.NewRenderer()
	if err != nil {
		t.Fatalf("NewRenderer: %v", err)
	}
	h := New(&config.Config{BaseURL: "https://karotammela.fi"}, vr, newTestDB(t), nil, nil)
	req := httptest.NewRequest(http.MethodGet, "/"+locale+"/dashboard"+query, nil)
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("locale", locale)
	req = req.WithContext(context.WithValue(req.Context(), chi.RouteCtxKey, rctx))
	w := httptest.NewRecorder()
	h.Dashboard(w, req)
	return w
}

// TestDashboardIsOpen: the dashboard renders without any cookie, and its blog
// menu item leaves for the standalone blog.
func TestDashboardIsOpen(t *testing.T) {
	w := dashboardRequest(t, "en", "")
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", w.Code)
	}
	out := w.Body.String()
	if !strings.Contains(out, `href="/en/blog"`) {
		t.Error("dashboard menu must link to the standalone blog")
	}
	if strings.Contains(out, "view=blog") {
		t.Error("dashboard must not link to its removed blog view")
	}
	if !strings.Contains(out, `<link rel="canonical" href="https://karotammela.fi/fi/dashboard" />`) {
		t.Error("overview canonical must be the plain dashboard URL")
	}
}

// TestDashboardViewCanonical: views with content of their own carry their
// ?view= address in the canonical and hreflang links; settings does not.
func TestDashboardViewCanonical(t *testing.T) {
	out := dashboardRequest(t, "en", "?view=projects").Body.String()
	for _, want := range []string{
		`<link rel="canonical" href="https://karotammela.fi/fi/dashboard?view=projects" />`,
		`hreflang="en-US" href="https://karotammela.fi/en/dashboard?view=projects"`,
		`hreflang="fi-FI" href="https://karotammela.fi/fi/dashboard?view=projects"`,
	} {
		if !strings.Contains(out, want) {
			t.Errorf("projects view missing %s", want)
		}
	}

	out = dashboardRequest(t, "en", "?view=settings").Body.String()
	if !strings.Contains(out, `<link rel="canonical" href="https://karotammela.fi/fi/dashboard" />`) {
		t.Error("settings view must point its canonical at the overview")
	}
}

// TestDashboardBlogLinksRedirect: old dashboard blog links move permanently to
// the standalone blog.
func TestDashboardBlogLinksRedirect(t *testing.T) {
	cases := []struct{ query, want string }{
		{"?view=blog", "/fi/blog"},
		{"?view=blog&page=2", "/fi/blog"},
		{"?view=blog&post=some-post", "/fi/blog/some-post"},
		{"?view=blog&post=a/b", "/fi/blog/a%2Fb"},
	}
	for _, c := range cases {
		w := dashboardRequest(t, "fi", c.query)
		if w.Code != http.StatusPermanentRedirect {
			t.Errorf("%s: status = %d, want 308", c.query, w.Code)
		}
		if got := w.Header().Get("Location"); got != c.want {
			t.Errorf("%s: Location = %q, want %q", c.query, got, c.want)
		}
	}
}

// TestHomeLinksDashboardWithoutGate: the top menu links the dashboard and the
// sentinel no longer carries any of the removed gate settings.
func TestHomeLinksDashboardWithoutGate(t *testing.T) {
	h := newTestHandlers(t)
	body := serveWithParams(t, h.Home, "/fi", map[string]string{"locale": "fi"})
	if !strings.Contains(body, `href="/fi/dashboard"`) {
		t.Error("header must link to the dashboard")
	}
	for _, gone := range []string{"hasUnlockedBefore", "dashboardPath", "returnOverlay", "revealPasscodeLabel", "unlockedCta"} {
		if strings.Contains(body, gone) {
			t.Errorf("home page still contains %q", gone)
		}
	}
	if !strings.Contains(body, "Onneksi olkoon, sait AI-portsarin luottamaan sinuun!") {
		t.Error("sentinel config missing the congratulation")
	}
}

// TestSentinelSetsNoCookie: winning with the access code sets no cookie.
func TestSentinelSetsNoCookie(t *testing.T) {
	h := newTestHandlers(t)
	body, _ := json.Marshal(map[string]any{
		"locale":       "fi",
		"sessionId":    "test-session",
		"currentLevel": 0,
		"messages":     []map[string]string{{"role": "user", "content": ai.AccessCode}},
	})
	req := httptest.NewRequest(http.MethodPost, "/api/sentinel", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	h.SentinelCommit(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", w.Code)
	}
	if !strings.Contains(w.Body.String(), `"unlocked":true`) {
		t.Errorf("access code must still win: %s", w.Body.String())
	}
	if c := w.Header().Values("Set-Cookie"); len(c) > 0 {
		t.Errorf("sentinel set cookies %v, want none", c)
	}
}

// TestRobotsAndSitemapOpenDashboard: nothing blocks the dashboard and the
// sitemap lists it with its indexed views.
func TestRobotsAndSitemapOpenDashboard(t *testing.T) {
	h := newTestHandlers(t)
	if robots := serve(t, h.Robots, "/robots.txt"); strings.Contains(robots, "Disallow") {
		t.Errorf("robots.txt must not disallow anything:\n%s", robots)
	}
	sitemap := serve(t, h.Sitemap, "/sitemap.xml")
	for _, loc := range []string{"fi", "en"} {
		for _, path := range []string{"/dashboard", "/dashboard?view=projects", "/dashboard?view=tech", "/dashboard?view=changelog", "/dashboard?view=ai-pulse"} {
			want := "<loc>https://karotammela.fi/" + loc + path + "</loc>"
			if !strings.Contains(sitemap, want) {
				t.Errorf("sitemap missing %s", want)
			}
		}
	}
	if strings.Contains(sitemap, "view=settings") {
		t.Error("sitemap must not list the settings view")
	}
}
