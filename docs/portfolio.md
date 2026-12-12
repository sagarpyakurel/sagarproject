# Portfolio Site

The personal portfolio of **Sagar Pyakurel (DevOps / Cloud Engineer)** — a single static page (no build step) whose content matches `assets/resume.pdf`. The playable game lives in [`../game/web/`](../game/web/) and is documented in [Gameplay](gameplay.md) / [Multiplayer](multiplayer.md).

## Page structure (top to bottom)

| Section | What it shows |
| --- | --- |
| Hero | Name, role, portrait, quick links (including **Play Game**, which opens the racing game) |
| Experience | Horizontal timeline, newest → oldest left-to-right; details appear on hover/focus (stacked with details visible on mobile) |
| Projects | Project cards with images and links (cloud/DevOps work, APIs, full-stack apps) |
| Skills | Core-skill chips only — deliberately short |
| Awards | Awards and recognitions |
| Contact | Contact form (see below) plus email/social links |
| Footer | Compact footer with quick links in a single row |

Employer-first order is deliberate: Experience comes before Projects/Skills/Awards.

## Theme and behaviour

- **Dark mode by default**; a light/dark toggle persists the visitor's choice in `localStorage` (`theme`).
- The page always loads scrolled to the top on reload.
- Mobile menu, smooth scrolling, and scroll-reveal animations live in `assets/js/advanced-main.js`; all styling is in `assets/css/advanced-style.css`.

## Contact form

- Plain HTML form with Netlify Forms enabled (`name="contact"`, `method="POST"`, `netlify`, reCAPTCHA enabled) — no JavaScript submission code.
- **Email notifications are configured in the Netlify dashboard, not in code:** Site → Forms → Form notifications (add a notification *there*, not under Deploy notifications, or submissions arrive in Netlify but no email is sent).

## Analytics & the admin page

Two independent trackers are installed on the portfolio page **and** the game page:

| Tracker | ID | Where the numbers live |
| --- | --- | --- |
| Google Tag Manager | `GTM-NDV2B8FX` | Google Analytics 4 (behind your Google login) |
| Umami Cloud | website `80c90581-0c65-4e5a-8389-7a9d1180db99` | [cloud.umami.is](https://cloud.umami.is/analytics/us) dashboard |

- Umami needs no publishing step — it records as soon as the deploy is live. GTM needs its one-time container publish (see checklist below).
- **`/admin/`** (`admin/index.html`) is the traffic-control page: status pills for both trackers, one-click cards into every Google Analytics report, an Umami dashboard link, a tracked-pages table, and a persistent setup checklist (`localStorage`). The admin page itself is deliberately **not tracked**, and it contains no private data — all numbers stay behind the respective logins.
- One-time GTM setup: in Tag Manager, add a Google tag with your GA4 Measurement ID, trigger **All Pages**, Submit/Publish, then confirm yourself in Analytics → Realtime.

## Files

| File | Role |
| --- | --- |
| `index.html` (repo root) | The whole page: hero, experience, projects, skills, awards, contact form, footer |
| `assets/css/advanced-style.css` | All portfolio styling, dark/light themes, timeline, chips, layout |
| `assets/js/advanced-main.js` | Theme toggle, reload-to-top, navigation, reveal animations |
| `assets/resume.pdf` | Source of truth for names, roles, links, and dates |
| `images/profile/me.png`, `images/portfolio/*.png` | Portrait and project card images |
| `admin/index.html` | Visitor-analytics shortcut dashboard (see above) |

## Editing tips

- Keep content in sync with `assets/resume.pdf` (it wins over any older copy).
- Correct socials/email: LinkedIn `linkedin.com/in/sagarpyakurel`, email `pyakurelsagarofficial@gmail.com`.
- Preview locally with `python3 -m http.server 8000` from the repo root, then open `http://localhost:8000/`.


## Exact build details (rebuilding this page? use these verbatim)

- **Section ids in order:** `home` (hero) → `experience` → `portfolio` → `skills` → `awards` → `contact`. Nav links point at these ids.
- **Theme bootstrapping:** an inline `<script>` in `<head>` runs before CSS applies: reads `localStorage.getItem('theme')` (default `'dark'`), sets `document.documentElement` `data-theme`, and sets `history.scrollRestoration = 'manual'` so reloads land at the top. The toggle in `advanced-main.js` flips and re-saves the same key.
- **Contact form (exact attributes):** `<form class="contact-form" name="contact" method="POST" netlify>` with a `<div data-netlify-recaptcha="true">` inside. No JS submission — Netlify must detect this markup at deploy time. Email delivery is configured only in the Netlify dashboard (Forms → Form notifications).
- **Analytics placement:** GTM standard snippet as the first thing in `<head>` plus its `<noscript>` iframe immediately after `<body>`; Umami `<script defer src="https://cloud.umami.is/script.js" data-website-id="80c90581-0c65-4e5a-8389-7a9d1180db99">` also in `<head>`. The game page (`game/web/index.html`) carries the same two tags. The admin page carries neither (intentionally untracked).
- **Admin page:** single self-contained `admin/index.html` (inline CSS/JS). Setup checklist persists under `localStorage` key `adminSetupChecklist`. It contains no private data and no login of its own — all numbers are behind the Google/Umami logins it links to.
