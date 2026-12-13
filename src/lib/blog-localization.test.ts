import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getAllBlogPosts, type BlogLocale } from "./blog";
import { getTranslatedBlogSlug } from "./blog-localization";

describe("blog localization", () => {
  it("switches every published post to its published translation", async () => {
    const published: Record<BlogLocale, Set<string>> = { en: new Set(), fi: new Set() };
    for (const locale of ["en", "fi"] as const) {
      for (const post of await getAllBlogPosts(locale)) {
        if (!post.draft) published[locale].add(post.slug);
      }
    }

    for (const [from, to] of [["en", "fi"], ["fi", "en"]] as const) {
      for (const slug of published[from]) {
        const translated = getTranslatedBlogSlug(from, slug);
        assert.ok(
          published[to].has(translated),
          `${from} post "${slug}" switches to ${to} slug "${translated}", which is not a published post`,
        );
      }
    }
  });
});
