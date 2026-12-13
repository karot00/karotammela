import type { BlogLocale } from "@/lib/blog";

const translatedSlugs: Record<BlogLocale, Record<string, string>> = {
  en: {
    "levi-map-from-pdf-timetable-to-live-map":
      "levi-map-pdf-aikataulusta-live-karttaan",
    "chatgpt-recommends-our-cabin-first-case-experiencelevi": "chatgpt-suosittelee-mokkia-ykkosena-case-experiencelevi",
    "how-ai-unlocked-my-coding": "tekoaly-avasi-koodaukseni-lukot",
    "mcp-bridging-the-knowledge-gap":
      "mcp-bridgin-the-knowledge-gap",
    "whatsapp-chaos-to-automated-process-levi-golf":
      "whatsapp-kaoottisuudesta-automatisoituun-prosessiin-levi-golf",
    "agentic-ai-era-blogs-in-mdx": "agenttisen-tekoalyn-aikakausi-blogit-markdownilla",
    "modern-ai-era-blog-in-md-or-mdx": "moderni-seo-blogi-markdown-vai-mdx",
    "go-htmx-vs-nextjs-hetzner": "go-htmx-nextjs-vertailu-hetzner",
    "how-i-moved-wordpress-site-to-next-js":
      "miten-siirsin-wordpress-sivuston-next-js-teknologiaan",
    "home-ai-lab-qwen-3-8-27b": "kotilabra-ja-qwen-3-8-27b",
    "agentic-shopping-and-ai-web-browsing":
      "agenttinen-shoppailu-ja-tekoalyn-nettiselaus",
  },
  fi: {
    "levi-map-pdf-aikataulusta-live-karttaan":
      "levi-map-from-pdf-timetable-to-live-map",
    "chatgpt-suosittelee-mokkia-ykkosena-case-experiencelevi": "chatgpt-recommends-our-cabin-first-case-experiencelevi",
    "tekoaly-avasi-koodaukseni-lukot": "how-ai-unlocked-my-coding",
    "mcp-bridgin-the-knowledge-gap":
      "mcp-bridging-the-knowledge-gap",
    "whatsapp-kaoottisuudesta-automatisoituun-prosessiin-levi-golf":
      "whatsapp-chaos-to-automated-process-levi-golf",
    "agenttisen-tekoalyn-aikakausi-blogit-markdownilla":
      "agentic-ai-era-blogs-in-mdx",
    "moderni-seo-blogi-markdown-vai-mdx": "modern-ai-era-blog-in-md-or-mdx",
    "go-htmx-nextjs-vertailu-hetzner": "go-htmx-vs-nextjs-hetzner",
    "miten-siirsin-wordpress-sivuston-next-js-teknologiaan":
      "how-i-moved-wordpress-site-to-next-js",
    "kotilabra-ja-qwen-3-8-27b": "home-ai-lab-qwen-3-8-27b",
    "agenttinen-shoppailu-ja-tekoalyn-nettiselaus":
      "agentic-shopping-and-ai-web-browsing",
  },
};

export function getTranslatedBlogSlug(locale: BlogLocale, slug: string): string {
  return translatedSlugs[locale][slug] ?? slug;
}
