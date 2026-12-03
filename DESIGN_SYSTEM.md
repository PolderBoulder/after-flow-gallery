# Design system

Direction: **editorial Swiss** — big confident type, strict grid, black canvas, photography first,
one electric accent used sparingly. The interface recedes; the photos are the content.

## Colour tokens

Defined in `src/app/globals.css` and overridden at runtime from **Admin → Website Appearance**
(the root layout injects the saved values as CSS variables, so changes need no redeploy).

| Token | Default | Tailwind | Use |
|---|---|---|---|
| `--af-bg` | `#101010` | `bg-bg` | Page background |
| `--af-surface` | `#1C1C1C` | `bg-surface` | Cards, panels, image placeholders |
| `--af-fg` | `#F5F5F5` | `text-fg` | Primary text |
| `--af-muted` | `#A0A0A0` | `text-muted` | Secondary text, metadata |
| `--af-accent` | `#D4FF00` | `bg-accent`, `text-accent` | Logo full stop, primary CTA, active state, focus ring, selection |
| `--af-line` | fg at 12 % | `border-line` | Hairlines and dividers |

Rules: accent appears at most once or twice per viewport (logo dot + one CTA/active state). Text on
accent is always `#101010`. Never put accent text on photos. Contrast: fg on bg 17.4:1, muted on bg
7.4:1, `#101010` on accent 16.6:1 (all ≥ WCAG AA).

## Typography

| Role | Font | Notes |
|---|---|---|
| Display (headlines, logo, numbers, buttons) | Space Grotesk 600–700 | tight tracking, uppercase only for `display-xl` |
| Body | Inter 400–600 | 16 px base, 1.6 line height |
| Alternative display | Montserrat | selectable in Appearance → Fonts |

Loaded with `next/font` (self-hosted, no Google request at runtime, `display: swap`).

Scale (fluid, `clamp`): `display-xl` 52→176 px · `display-lg` 40→104 px · `display-md` 28→48 px ·
`eyebrow` 11.5 px, 0.18 em tracking, uppercase, muted.

## Logo

Typographic: **AFTER-FLOW** + accent full stop (`<Logo />`, class `af-logo`). The text is editable;
an uploaded image logo (PNG/JPG/WebP/SVG) can replace it.

## Layout

- Max content width 1800 px, side padding 16 px (mobile) / 32 px (≥640 px).
- 12-column grid on large screens; sections separated by a 1 px `fg` rule with an eyebrow label.
- Generous vertical rhythm: 96–128 px between homepage sections.
- Galleries use a 6 px gap; images keep their natural ratio except in the square *grid* layout.

## Components

Public (`src/components/public`): header (transparent over hero, solid on scroll), footer, hero
(crossfade), event card (cover + meta, staggered in grids), gallery engine (justified, masonry, grid,
editorial, slideshow), lightbox, share menu, unlock form.

Admin (`src/components/ui/primitives.tsx`): Button (primary = accent, secondary, ghost, danger),
Input, Textarea, Select, Checkbox, Field (label + hint), Section, PageHeader, Badge (status tones),
EmptyState, Stat. Server-action forms use `ActionForm` with an `aria-live` result line.

## Motion

CSS only (`animate-fade`, `animate-fade-up`, image fade-in on load, 700 ms hover zoom on tiles,
1.6 s hero crossfade). Everything is disabled under `prefers-reduced-motion`.

## Imagery

- Blur-up placeholder (24 px WebP) + dominant colour background while loading.
- `srcset` widths 480 / 960 / 1600 / 2400; AVIF `<source>` when enabled.
- Empty states never show stock or fake photos — typographic artwork instead.

## Accessibility

Skip link, visible focus ring (accent), semantic landmarks, `aria-live` feedback, alt text editable
per photo (falls back to title/caption), keyboard-operable viewer (← → Esc, Z), 44 px touch targets.
