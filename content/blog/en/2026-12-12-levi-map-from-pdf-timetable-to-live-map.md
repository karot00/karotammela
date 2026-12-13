---
title: "Tired of Levi's ski-bus PDF timetable — so I built my own live map in a single Go binary"
description: "Figuring out the next ski bus in Levi always meant squinting at a PDF table in the cold. I built map.levifinland.fi to fix it: one Go binary combining in-browser Dijkstra walking routing, self-hosted 2 m Finnish elevation maps, server-side live aurora, and MCP + GTFS surfaces — with zero third-party browser requests."
publishedAt: "2026-12-12"
slug: "levi-map-from-pdf-timetable-to-live-map"
draft: false
tags: ["Go", "maps", "MapLibre", "PMTiles", "MCP", "GEO", "AI", "architecture"]
---

If you have ever stood in Levi in ski boots trying to figure out on your phone when the next ski bus actually reaches the nearest stop, you know the routine. The official timetable is a PDF table listing mostly the main timing points. You hunt for your stop name, check whether route R1 or R2 serves it, do mental maths from Zero Point to your junction — and realise the bus left two minutes ago.

After doing that one too many times, I decided to solve it properly. The result is [Levi Map (map.levifinland.fi)](https://map.levifinland.fi/en/): a fast, bilingual (EN/FI) map app that immediately shows your nearest stop, walking time to it, the next departures, and moving buses on the map — alongside which shops, pharmacy, Alko, base-station car parks, and EV chargers are open right now.

![Levi Map in kaamos theme: saved accommodation, nearest ski-bus stop with walking minutes, live buses, and aurora](/media/levi-map-kaamos-yleiskuva.png)

Here is a look under the hood at the architecture and a few engineering details that make this more interesting than embedding Google Maps on a page.

---

### 1. One Go binary, no frontend build step, zero third-party requests

The service runs on the same Hetzner CX23 VPS as the Go version of this site (port 8087 behind Caddy). A few constraints shaped everything from day one:

- **One static Go binary:** templates, locales, JSON data, and the entire `web/` frontend are embedded directly in the binary. The read path performs zero database queries and zero outbound HTTP calls per request.
- **No npm and no bundler for the app:** browser ES modules and CSS ship as written under an immutable `/static/<version>/` prefix. Node is used strictly as a dev test runner (`node --test`).
- **Strictly first-party browser:** production enforces `default-src 'self'` and `connect-src 'self'`. The browser never contacts Google Maps, Google Fonts, CDNs, or external weather APIs. Cookieless Umami analytics is proxied on our own host (`/s`, `/api/s`).

| Area | Implementation / measured figure |
|---|---|
| Server | Single Go binary (`levimap`), in-memory snapshot, no DB on read path |
| Vector basemap | Self-hosted `levi.pmtiles` (Planetiler), **3.1 MB**, HTTP Range requests |
| Terrain relief (hillshade + 3D) | Finnish National Land Survey (MML) 2 m DEM `relief.pmtiles`, **51.7 MB** |
| Walking graph | OSM winter streets and footpaths, **4,415 nodes / 4,897 edges (43 KB gz)** |
| Performance (Fast 4G, 4× CPU) | First UI render **0.68 s**, basemap **2.32 s** (budget 1.5 s / 3 s) |
| Automated verification | Go `-race` tests, 87 JS unit tests, **711 Playwright + axe E2E checks** |

---

### 2. Highlight #1: One timetable, two engines — verified by shared test vectors

The entire 2026–27 ski-bus season lives in a single JSON file (`skibus.json`: routes R1 and R2, 38 stops, 77 daily trips, 1,502 stop times).

To animate buses smoothly in the browser without polling the server **and** render identical departure times on server-rendered pages for search engines and AI agents, the timetable compiler exists in both places:

1. **In the browser (`web/static/js/lib.js`):** computes live bus positions, bearings, and distance-interpolated arrival estimates (`≈ 10:16`) along the route geometry. The UI states clearly that positions are timetable-based, not GPS.
2. **On the server (`internal/skibus`):** compiles the exact same `skibus.json` at startup to power HTML pages, the JSON API, MCP tools, and the GTFS zip feed.

Whenever logic exists in two languages, drift is the enemy. The safeguard is **shared test vectors** (`testdata/skibus-cases.json`, over 4,200 lines, plus `testdata/hours-cases.json` for opening hours). Both `go test` and `node --test` assert identical outputs on every commit.

Another subtle detail is **time zones**. Most visitors to Levi come from abroad, and their phone may still be set to UK, CET, or US time — or they may be planning ahead from home. Every opening-hour and bus calculation therefore runs strictly in Levi local time (`Europe/Helsinki`), never the device clock.

![Levi Map in day theme: Zero Point stop sheet listing the next ski-bus departures cleanly](/media/levi-map-paiva-pysakki.png)

![Mobile view in kaamos theme: live R2 ski-bus card with estimated arrival times per stop](/media/levi-map-mobiili-skibussi.png)

---

### 3. Highlight #2: In-browser Dijkstra — nearest stop along real paths, not as the crow flies

Once a visitor marks their cabin on the map, the most useful answer is: *which ski-bus stop is closest, and how many minutes does it take to walk there?*

Straight-line distance lies in Lapland: a stop 250 metres away may sit across a river or ski piste, turning into a 1 km detour. At the same time, I did not want to maintain a routing server or send anyone's accommodation coordinates to a third-party routing API.

Instead, an offline build step extracts a winter walking graph from OpenStreetMap (`tools/places/walk.py`): streets, footways, and lit paths around the stops, excluding downhill pistes. The result is a single connected network (**4,415 nodes, 4,897 edges**) that compresses to **43 KB gzipped** (`walk.json`).

The file lazy-loads only when a visitor sets their accommodation, and a pure-JS Dijkstra solver (`web/static/js/walk.js`) computes the real walking minutes in milliseconds right inside the browser.

Privacy stays equally simple: your accommodation lives only in browser `localStorage` (expiring after 14 days of inactivity) and is never sent to the server or analytics. Even the *"Share as link"* feature encodes the coordinate after `#`, which browsers never transmit to the server.

---

### 4. Highlight #3: Self-hosted cartography and Finland's 2 m elevation model

Most web maps rely on metered third-party tile APIs. Because Levi is a bounded geographic area, hosting everything ourselves turns out to be remarkably compact:

- **Vector basemap (`levi.pmtiles`, 3.1 MB):** built from OpenStreetMap via Planetiler into a single PMTiles archive, including ski lifts (`class=aerialway`) straight from the basemap.
- **Terrain relief (`relief.pmtiles`, 51.7 MB):** built from Finland's National Land Survey (MML) 2 m elevation model into Terrarium tiles (z8–14), driving both multidirectional hillshade and 3D panorama mode.
- **Self-hosted typography:** Figtree WOFF2 (21 KB) and map label SDF glyphs (164 KB) served from our own static bundle.

PMTiles fits a single Go binary effortlessly: the server exposes the archives with standard `http.ServeContent`, and the browser's `pmtiles` protocol fetches individual tiles via HTTP `Range` requests. No dedicated tile server required.

For speed, **MapLibre loads lazily**. Rather than blocking first paint behind 300+ KB of WebGL map library, the interface, search bar, and *"Next ski bus"* strip render first — and MapLibre boots right afterwards. On throttled Fast 4G + 4× CPU, the UI renders in **0.68 s** and the basemap finishes in **2.32 s**.

---

### 5. Highlight #4: Server-side live sky (`/api/v1/sky`), kaamos, and aurora

I wanted the map to carry a touch of Lapland's atmosphere — but only when it reflects reality, never at the expense of readability. Solar elevation at Levi's coordinates (67.80°N, 24.80°E) automatically switches between the dark *kaamos* theme and the bright *day* theme.

Most recently, I wired up real weather and aurora conditions without breaking the first-party rule:

- A background Go worker (`internal/sky`) polls **MET Norway** (cloud cover, snowfall, air temperature) and **NOAA SWPC** (planetary Kp index) every 15 minutes with a 2-hour stale-while-error window, never blocking startup or user requests.
- The browser fetches only our own `GET /api/v1/sky` endpoint (5-minute cache).
- The HTML5 Canvas aurora band appears automatically only when **all three conditions** hold: genuinely dark sky (sun below −6°), cloud cover ≤ 40 %, and Kp ≥ 3.0 (`medium`, boosted at Kp ≥ 5.0 `high`). Snowfall follows the forecast at any hour, respects `prefers-reduced-motion`, and pauses during map movement.

---

### 6. Built for both humans and AI agents

Following the same playbook from my [Chalet Nulkka GEO case study](/en/blog/chatgpt-recommends-our-cabin-first-case-experiencelevi), the Go binary publishes parallel machine-readable surfaces from the exact same timetable and place data:

| Surface | Example | Audience |
|---|---|---|
| Server-rendered HTML | `/en/ski-bus/`, `/en/ski-bus/stops/zero-point/`, `/en/places/...` | Humans without JS, Google, Bing |
| Markdown twins | `/en/ski-bus.md`, `/llms.txt`, `/llms-full.txt` | Language models and AI crawlers |
| REST API + OpenAPI 3.1 | `/api/v1/skibus/next`, `/api/v1/places`, `/api/v1/sky`, `/openapi.json` | Programmatic integrations |
| MCP server | `POST /mcp` (5 read-only tools) | AI assistants directly |
| GTFS feed | `/gtfs/levi-skibus.zip` | Transit planners |
| Embed mode (`?embed=1`) | Cabin + its nearest stop + next 2 buses | `experiencelevi.fi`, `hiihtogreeni.fi` |

![Server-rendered ski-bus page with zero JavaScript: the same live departures and stop lists for humans, search engines, and AI agents](/media/levi-map-skibussi-sivu.png)

---

### 7. Verification and production hardening: 711 E2E checks

Even for a focused single-binary project, verification stays strict:

- **Playwright + axe-core E2E (`make e2e` and `make e2e-prod`):** **711 automated checks** covering EN + FI, both themes, mobile (390 px) and desktop, accessibility (≥ 44 px glove-friendly touch targets, contrast), and asserting `third-party hosts contacted: none` on every run.
- **Production hardening:** a bounded background worker pool for server-side analytics, a strict production `Origin` check plus salted per-source rate limiting on `POST /api/client-error` (never logging or storing raw IPs), full security headers, and checksum-verified CI deploys with automatic rollback.

---

### Summary

The project started from a simple winter annoyance: decoding a PDF ski-bus timetable in the cold. Building the fix cleanly on a single Go binary, self-hosted PMTiles cartography, and one shared data model produced a fast map for visitors, a drop-in embed for our cabin websites, and a structured transit surface for AI agents — with zero third-party map bills.

**Try it yourself:**
- Interactive map: [map.levifinland.fi](https://map.levifinland.fi/en/)
- Zero-JS ski-bus timetables & stops: [map.levifinland.fi/en/ski-bus/](https://map.levifinland.fi/en/ski-bus/)
- For AI agents: [map.levifinland.fi/llms.txt](https://map.levifinland.fi/llms.txt) and [map.levifinland.fi/openapi.json](https://map.levifinland.fi/openapi.json)
