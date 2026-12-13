---
title: "ChatGPT recommends our cabin first: what happened when I built a site agents-first"
description: "In my last post I went through what llms.txt and GEO can do. Then I put the same principles into practice and built a cabin website for AI agents: 32 visitors from ChatGPT in 36 hours, one booking request, and the top spot in its answers. The numbers, the reasons and how it is measured."
publishedAt: "2026-10-27"
slug: "chatgpt-recommends-our-cabin-first-case-experiencelevi"
draft: false
tags: ["AI", "GEO", "llms.txt", "agents", "MCP", "analytics", "Go", "HTMX"]
---

In my previous post on [llms.txt and GEO](/en/blog/agentic-shopping-and-ai-web-browsing) I went through what these techniques can and cannot do. The example was my UTM tool Kanavoi, which I brought up to date with the basics of the AI era while writing it.

This post picks up where that one left off. This time the example is a cabin website that already has its first measured results. In September I built a new website for our family's cabin in Levi, Chalet Nulkka, at [experiencelevi.fi](https://experiencelevi.fi), from scratch, on the assumption that its most important visitor might be a language model acting for a traveller. On 24 October I switched analytics on. In the first 36 hours the site had 51 visitors from sixteen countries, and **32 of them came from ChatGPT.** One of them sent a booking request. When I asked ChatGPT myself for a cabin in Levi, it recommended Nulkka first and quoted the price and the free dates. For the other properties it suggested asking the owners for prices and availability.

This post covers what was built, what the data shows, why I think the top spot happens, and how all of it is measured without cookies.

---

### 1. What "agents-first" meant in practice

The site is one Go binary that serves HTML to people and the same facts in machine-readable form to agents. Everything comes from one place: the owner's booking system database, from which the site reads prices, seasons and bookings every 90 seconds. So the prices page, the calendar, the JSON API, llms.txt and the structured data cannot disagree.

| Surface | Path | For |
|---|---|---|
| HTML pages, calendar with prices | `/en/book/`, `/fi/varaa/` | people, and bots that do not run JavaScript |
| llms.txt and llms-full.txt | `/llms.txt` | orientation for a model: facts, live prices, how to book |
| JSON API | `/api/v1/availability`, `/quote`, `/inquiries` | agents checking availability and sending a request |
| OpenAPI document | `/openapi.json` | the contract |
| MCP server | `/mcp` | tools `get_availability`, `get_quote`, `submit_booking_request` |
| JSON-LD | every page | `VacationRental`, `AggregateOffer` (live range), `FAQPage` |
| robots.txt | `/robots.txt` | names and allows GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and others |

The single most important decision was that **the calendar is rendered on the server.** Every day is an ordinary link whose text carries the price and the status. htmx makes it smooth for people, but without JavaScript everything still works, and a bot sees exactly what a person sees.

For analytics I chose self-hosted [Umami](https://umami.is) over GA4. It sets no cookies, so the site has no cookie banner. It understands UTM parameters and custom events, which is all this needed.

---

### 2. What the data shows

The first 36 hours from the morning of 24 October:

| Metric | Value |
|---|---|
| Sessions | 51 |
| Pageviews | 155 |
| Sessions from ChatGPT (`utm_source=chatgpt.com`) | 32 |
| Countries | 16 (Germany 10, United States 6, United Kingdom 6, Netherlands 5, Belgium 5, Switzerland 4) |
| Mobile devices | 33 of 51 |
| ChatGPT visitors who reached the booking page | 16 of 32 |
| Sessions that picked dates in the calendar | 14 |
| Booking requests from strangers | 1 |

Google sent three visitors and Facebook one. None of them reached the booking page.

ChatGPT appends `?utm_source=chatgpt.com` to the links it gives in its answers, so the source is visible without any work on my side. Visitors arriving from apps carry no referrer at all, so the UTM is the only reliable signal.

Individual sessions are instructive. A British iPhone user landed on the home page, tapped "Book" four seconds later, tried to book a longer stay than the maximum allows, got an error, tapped a booked date and left. Under 30 seconds, two rejections. Over the same day three visitors hit the same maximum-stay limit. That limit is a setting in the owner's dashboard, and it has since been changed.

A Belgian family arrived in the evening from a ChatGPT link, looked at the photos, the map and the prices, picked four nights for four guests in February and sent a request. It went into the same database and the same dashboard as the owner's own bookings, and the email said it came through the form, not from an agent.

---

### 3. Why ChatGPT puts this site first

Let me be honest first: I cannot see ChatGPT's ranking from the inside, the top spot varies with the wording of the question, and the sample is one cabin over a day and a half. But the mechanism is known. ChatGPT search picks candidates from its own index, fetches a few pages live at the moment of the question, and writes its answer from what it managed to read. It favours the source that lets it answer **the asker's question** concretely.

In order of importance:

1. **Bots are let in.** The site's robots.txt names and allows OpenAI's search and user bots. Not every site does: some block them fully or in part, and many show prices only through JavaScript.
2. **Prices and the calendar are in the HTML.** When a page shows a bot "€145–500 per night, 20–23 December free", ChatGPT can say so out loud. When a page shows an empty box that JavaScript would fill, it cannot.
3. **llms.txt states the facts directly** and says the data is live from the booking system.
4. **JSON-LD confirms the same in machine terms** and says this is one named property with its own address, not a listing page.
5. **One property, one domain, the same name everywhere.** The entity is unambiguous.
6. **Speed and freshness.** A Go server answers in milliseconds, the seasons are dated, and prices refresh every 90 seconds.

Notice what is not at the top of the list: llms.txt. It is item three, and it works only because items one and two are in place. This confirms the conclusion of my previous post: core facts clearly in one place, structured data, and measurement. This site is the same idea carried all the way through.

---

### 4. Human or agent?

The site has three doors for a booking request: the form, the JSON API and MCP. Only a browser can use the form; only software can use the other two. Every request carries a `channel` field into analytics and into the owner's email: `web`, `api` or `mcp`. An agent coming through the API can also give its name, and the request's user agent is stored.

One lesson stuck: Umami's bot filter drops server-side events whose user agent does not look like a browser. API and MCP requests are reported from the Go server, because agents do not run JavaScript, and they only got through once the server presented a browser-shaped user agent and put the agent's real identifier into the event data instead.

So far all three requests came through the form. That is expected: ChatGPT search sends a person to the site, it does not make bookings yet. When the first agent uses the API, it will show.

What this cannot tell apart: an AI agent driving a real browser. That looks like a human with an unusual browser.

---

### 5. What I learned about measuring

Two bugs were found only in real data, not in tests. First, events fired one htmx swap late because the code read an element that had already been replaced: date selection was recorded only at submit time, and a successful request never. Then events doubled whenever a visitor pressed the browser's Back button: htmx restores the page from its cache and re-executes the script tags at the end of the body. The fix was to move the scripts into `<head>`.

Both were visible in the data before anyone noticed them on the site. Analytics is also a test tool.

The third lesson is familiar from the previous post: UTM parameters are the only reliable way to see AI traffic, because apps send no referrer. ChatGPT adds them itself. For other sources, such as our sister sites and the Google Business profile, they are added by hand and must be consistent. That is what Kanavoi exists for.

---

### 6. What comes next

I am doing the same for three more of our family's sites: Levin Hiihtogreeni (two 14-guest apartments, Next.js), levifinland.fi and greenfee.levifinland.fi. They run on different stacks from Nulkka, so the same principle has to be implemented differently, and I will write about it when there are numbers.

I am also waiting for the first request to arrive through the API. On that day we will know that agentic booking has started in Finland too.

---

### Summary

- AI search has no list, it has one answer. The source that gets in is the one that lets the model answer the asker's question concretely: price, availability, terms.
- The important things are boring: let the bots in, put prices in the HTML, keep one truth behind every surface. llms.txt and JSON-LD confirm, they do not replace.
- Measure without cookies and with UTMs, and look at individual sessions. They tell you where the funnel breaks and why.
- 51 sessions and one request are not research. They are the first signal, and it points one way.

---

**Want to see your own site through an AI's eyes?** robots.txt, the prices in the source and llms.txt can be checked in an hour. I do this for companies through [Staffbite](https://staffbite.fi), and if you want to try first, send your own agent to [experiencelevi.fi/llms.txt](https://experiencelevi.fi/llms.txt) and ask it whether the cabin is free next February.

#### Sources

- OpenAI: [Overview of OpenAI crawlers](https://platform.openai.com/docs/bots) (OAI-SearchBot, ChatGPT-User, GPTBot)
- Umami: [Tracker functions](https://docs.umami.is/docs/tracker-functions) and [Sending stats](https://docs.umami.is/docs/api/sending-stats)
- Model Context Protocol: [modelcontextprotocol.io](https://modelcontextprotocol.io)
- Jeremy Howard / Answer.AI: [The /llms.txt file](https://llmstxt.org) (2024)
- My previous post: [llms.txt, GEO and the Agentic Web](/en/blog/agentic-shopping-and-ai-web-browsing) (2026)
