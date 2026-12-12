# Blue Atoll — Maldives travel site

Scroll-driven video homepage (fly in → land → walk the island → surf → sunset) + regular pages, built with **Astro**, **GSAP ScrollTrigger** and **Lenis**.
(The earlier real-time Three.js version is kept in `archive/scene-3d/`.)

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # static site in dist/
npm run preview   # serve the build locally
```

## Homepage footage

The journey is defined in `src/data/journey.json`: chapter text, the rail readout (altitude or local time), the marker label, and one or more **scenes** per chapter.

To swap a clip or photo:
1. Put the new file in `Maldives Surf Chapters/<chapter folder>/`.
2. Point that scene's `source` at it in `journey.json` (adjust `trim` = [start, end] seconds, and `focus` = 0–1 horizontal point to keep in the phone crop).
3. Run `npm run media`. It writes small, fast-scrubbing web versions (desktop + portrait phone crop + poster images) to `public/journey/`.

Best footage: 10–20 s, one continuous shot, slow forward movement, 1080p or better. Scene types: `video` (scrubbed by scroll), `image` (slow zoom; set `zoom` and `origin`), `loop` (plays on its own, used behind the tour cards).
On Save-Data or slow connections, visitors get the poster images instead of video. Update `CREDITS.md` when you change media.

## Edit content (no code needed)

| What | File |
|---|---|
| Agency name, WhatsApp number + prefilled message, Instagram, email, phone, address, map pin, hours, form provider | `src/data/site.json` |
| Services (cards on /services, options in the booking form) | `src/data/services.json` |
| Featured journeys (chapter 06 on the homepage) | `src/data/tours.json` |
| Team (About page) | `src/data/team.json` |
| Monthly articles | `src/content/monthly/*.md` — one file per article |
| Destination guides | `src/content/guides/*.md` — one file per guide |

**New article:** copy any file in `src/content/monthly/`, change the frontmatter (`title`, `description`, `date`, `category`) and write Markdown below it. The filename becomes the URL (`/monthly/<filename>`).

**New guide:** copy a file in `src/content/guides/`. `lat`/`lon` place the pin on the map; `order` sets the list order.

**Photos:** add an image to `public/images/` and set `cover: /images/your-photo.jpg` in the frontmatter. Without `cover`, a generated illustration is used (pick one with `art: atoll | lagoon | villa | sunset | reef | manta | sandbank | island`). Export photos as WebP/JPEG at ~1600 px wide, under ~300 KB.

**Logo:** the square wordmark is generated from `name` in `site.json`. To use your own file, replace the SVG in `src/components/Logo.astro` and `public/favicon.svg`.

> Placeholder data to replace before launch: WhatsApp number (`9600000000`), email, phone, Instagram handle, the team, the statistics in `src/pages/about.astro`, and the sample prices.

## Forms

The booking, contact and newsletter forms work with **Netlify Forms** out of the box (`"provider": "netlify"`). Submissions appear in Netlify → *Forms*; turn on email notifications there.

To use **Formspree** instead (e.g. on Vercel), create a form at formspree.io and set:
```json
"forms": { "provider": "formspree", "formspreeEndpoint": "https://formspree.io/f/xxxxxxx" }
```
In `npm run dev`, forms simulate success and log the data to the console. Nothing is sent.

## Deploy

**Netlify (recommended, because forms work with no setup)**
1. Push this folder to a GitHub/GitLab repo.
2. Netlify → *Add new site → Import an existing project* → pick the repo. Build settings come from `netlify.toml` (`npm run build`, publish `dist`).
3. Set `url` in `site.json` to your domain (used for canonical/OG tags), then add the domain in Netlify → *Domain management*.
   (No Git? Run `npm run build` and drag the `dist/` folder onto app.netlify.com/drop.)

**Vercel**
1. Import the repo at vercel.com/new. The framework (Astro) is detected; `vercel.json` sets the output to `dist`.
2. Switch forms to Formspree (above). Netlify Forms don't work on Vercel.

## Performance & accessibility notes
- Clips load one at a time, nearest chapter first (about 1–4 MB each); phones get portrait crops (11 MB total vs 18 MB desktop). Homepage JavaScript is ~120 KB.
- `prefers-reduced-motion`: smooth scrolling is turned off, ambient animation is slowed, and reveal animations are skipped.
- All chapter text is real HTML. Ambient sound (wind → lagoon → surf → evening crickets) is generated in the browser and is off by default.
