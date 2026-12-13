package handler

import (
	"net/http/httptest"
	"testing"

	"goth/internal/content"
)

func TestSwitchURLsTranslatesBlogSlugs(t *testing.T) {
	r := httptest.NewRequest("GET", "/en/blog/go-htmx-vs-nextjs-hetzner", nil)
	en, fi := switchURLs(r, "en")

	if en != "/en/blog/go-htmx-vs-nextjs-hetzner" {
		t.Errorf("English switch URL = %q", en)
	}
	if fi != "/fi/blog/go-htmx-nextjs-vertailu-hetzner" {
		t.Errorf("Finnish switch URL = %q", fi)
	}

	r = httptest.NewRequest("GET", "/fi/blog/go-htmx-nextjs-vertailu-hetzner", nil)
	en, fi = switchURLs(r, "fi")
	if en != "/en/blog/go-htmx-vs-nextjs-hetzner" {
		t.Errorf("English reverse switch URL = %q", en)
	}
	if fi != "/fi/blog/go-htmx-nextjs-vertailu-hetzner" {
		t.Errorf("Finnish reverse switch URL = %q", fi)
	}
}

// TestEveryPublishedPostHasLanguagePair: the language switch on a published
// post must land on its published translation, never on a 404.
func TestEveryPublishedPostHasLanguagePair(t *testing.T) {
	slugs := map[string]map[string]bool{}
	for _, loc := range []string{"en", "fi"} {
		posts, err := content.GetAllBlogPosts(loc)
		if err != nil {
			t.Fatalf("GetAllBlogPosts(%s): %v", loc, err)
		}
		slugs[loc] = map[string]bool{}
		for _, p := range posts {
			slugs[loc][p.Slug] = true
		}
	}
	for from, to := range map[string]string{"en": "fi", "fi": "en"} {
		for slug := range slugs[from] {
			if got := translatedBlogSlug(from, to, slug); !slugs[to][got] {
				t.Errorf("%s post %q switches to %s slug %q, which is not a published post", from, slug, to, got)
			}
		}
	}
}
