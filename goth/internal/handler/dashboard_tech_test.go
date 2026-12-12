package handler

import (
	"net/http"
	"strings"
	"testing"
)

// TestDashboardTechStackOrder: Go + HTMX is the primary stack, with HTMX,
// Alpine.js and Tailwind as its frontend and the shared tools, and Next.js the
// secondary one.
func TestDashboardTechStackOrder(t *testing.T) {
	w := dashboardRequest(t, "fi", "?view=tech")
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", w.Code)
	}
	out := w.Body.String()

	last := -1
	for _, want := range []string{
		"Pääasiallinen teknologia-stack",
		`<h4 class="text-base font-medium text-foreground">HTMX</h4>`,
		`<h4 class="text-base font-medium text-foreground">Alpine.js</h4>`,
		`<h4 class="text-base font-medium text-foreground">Tailwind CSS</h4>`,
		`<h4 class="text-base font-medium text-foreground">Go</h4>`,
		`<h4 class="text-base font-medium text-foreground">UpCloud Managed PostgreSQL</h4>`,
		`<h4 class="text-base font-medium text-foreground">Hetzner VPS</h4>`,
		`<h4 class="text-base font-medium text-foreground">UpCloud VPS</h4>`,
		`<h4 class="text-base font-medium text-foreground">GitHub</h4>`,
		`<h4 class="text-base font-medium text-foreground">VS Code</h4>`,
		`<h4 class="text-base font-medium text-foreground">Kilo Code</h4>`,
		"Toissijainen teknologia-stack",
		`<h4 class="text-base font-medium text-foreground">Next.js</h4>`,
		`<h4 class="text-base font-medium text-foreground">Vercel</h4>`,
	} {
		i := strings.Index(out, want)
		if i < 0 {
			t.Fatalf("tech view missing %q", want)
		}
		if i < last {
			t.Errorf("%q rendered out of order", want)
		}
		last = i
	}
}
