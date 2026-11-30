---
name: Velvet Folio
colors:
  surface: '#fef7ff'
  surface-dim: '#dfd7e7'
  surface-bright: '#fef7ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f9f1ff'
  surface-container: '#f3ebfb'
  surface-container-high: '#ede5f5'
  surface-container-highest: '#e7dff0'
  on-surface: '#1d1a25'
  on-surface-variant: '#49454d'
  inverse-surface: '#332e3b'
  inverse-on-surface: '#f6eefe'
  outline: '#7a757e'
  outline-variant: '#cac4ce'
  surface-tint: '#645880'
  primary: '#645880'
  on-primary: '#ffffff'
  primary-container: '#9b8eb9'
  on-primary-container: '#32274c'
  inverse-primary: '#cebfed'
  secondary: '#54634d'
  on-secondary: '#ffffff'
  secondary-container: '#d7e8cc'
  on-secondary-container: '#5a6952'
  tertiary: '#805441'
  on-tertiary: '#ffffff'
  tertiary-container: '#bd8973'
  on-tertiary-container: '#472414'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#e9ddff'
  primary-fixed-dim: '#cebfed'
  on-primary-fixed: '#1f1539'
  on-primary-fixed-variant: '#4c4167'
  secondary-fixed: '#d7e8cc'
  secondary-fixed-dim: '#bbcbb1'
  on-secondary-fixed: '#121f0e'
  on-secondary-fixed-variant: '#3d4b36'
  tertiary-fixed: '#ffdbcd'
  tertiary-fixed-dim: '#f4b9a2'
  on-tertiary-fixed: '#311305'
  on-tertiary-fixed-variant: '#653d2b'
  background: '#fef7ff'
  on-background: '#1d1a25'
  surface-variant: '#e7dff0'
typography:
  display-quote:
    fontFamily: Playfair Display
    fontSize: 1.375rem
    fontWeight: '500'
    lineHeight: 1.875rem
  headline-lg:
    fontFamily: Playfair Display
    fontSize: 1.75rem
    fontWeight: '600'
    lineHeight: 2.25rem
  headline-lg-mobile:
    fontFamily: Playfair Display
    fontSize: 1.5rem
    fontWeight: '600'
    lineHeight: 2rem
  headline-md:
    fontFamily: Playfair Display
    fontSize: 1.25rem
    fontWeight: '700'
    lineHeight: 1.625rem
  headline-sm:
    fontFamily: Nunito Sans
    fontSize: 1.125rem
    fontWeight: '700'
    lineHeight: 1.5rem
  title-book:
    fontFamily: Playfair Display
    fontSize: 1.125rem
    fontWeight: '700'
    lineHeight: 1.375rem
  body-md:
    fontFamily: Nunito Sans
    fontSize: 0.9375rem
    fontWeight: '400'
    lineHeight: 1.375rem
  body-sm:
    fontFamily: Nunito Sans
    fontSize: 0.8125rem
    fontWeight: '400'
    lineHeight: 1.1875rem
  label-lg:
    fontFamily: Nunito Sans
    fontSize: 0.875rem
    fontWeight: '700'
    lineHeight: 1.25rem
  label-md:
    fontFamily: Nunito Sans
    fontSize: 0.75rem
    fontWeight: '600'
    lineHeight: 1rem
  label-sm:
    fontFamily: Nunito Sans
    fontSize: 0.6875rem
    fontWeight: '700'
    lineHeight: 0.875rem
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1.25rem
  margin-desktop: 2.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.875rem
  space-lg: 1.25rem
  space-xl: 1.75rem
  space-2xl: 2.5rem
---

## Brand & Style

This design system channels an intimate, warm, and poetic reading sanctuary inspired by modern literary lifestyle aesthetics ("Cozy Reader" and book community visual culture). The interface creates a calm, welcoming ritual around books, personal libraries, and mindful reflection.

Key style pillars:
- **Atmospheric Warmth:** Organic cream and parchment foundational surfaces paired with soft botanical pastels—gentle lavender, muted sage, and warm apricot peach.
- **Editorial Elegance:** High-contrast pairing of an expressive literary serif for emotional resonance (quotes, book titles, greeting headers) and an ultra-legible, friendly sans-serif for UI utility and continuous reading snippets.
- **Tactile Softness:** Generously rounded pill cards, soft elevated paper containers, subtle organic backdrop shapes, and understated gold embellishments for ratings and milestones.

## Colors

The color palette translates the warmth of physical paper and curated pastel book journals into digital interfaces:

- **Primary (`#9B8EB9` - Muted Lavender):** Primary brand accent, active state indicator, reading progress fill, and interactive highlight.
- **Secondary (`#A8B89E` - Sage Moss):** Signifies completed reads, archive states, and secondary status badges.
- **Tertiary (`#E8AF98` - Muted Peach / Apricot):** Used for wishlists, "Want to Read" markers, and bookmarks.
- **Neutral Primary (`#2E2A36` - Deep Heather Charcoal):** High-contrast editorial body text, titles, and icons, preventing the harshness of pure black while ensuring WCAG AAA accessibility on cream surfaces.
- **Neutral Light Canvas (`#FAF6F0` - Warm Parchment):** The foundational backdrop evoking high-grade unbleached book paper.
- **Surface Elevation Container (`#FFFFFF`):** High-priority card surfaces and bottom bars, floating gently on the parchment backdrop.
- **Accent Gold (`#E5A93C`):** Dedicated exclusively to star ratings, quote highlights, and decorative sparkle motifs.

## Typography

The type system blends literary tradition with modern mobile legibility:

- **Playfair Display** commands headlines, inspirational daily book quotes, section greetings, and book titles. It provides authentic literary charm and editorial distinction.
- **Nunito Sans** handles continuous text, metadata, authors, prices, and navigation labels. Its humanist proportions and gently rounded curves harmonize naturally with Playfair Display.
- Use italic styling specifically for literary quotes (`display-quote`) and book subtext to emphasize the narrative tone.

## Layout & Spacing

The layout is built around mobile-first PWA requirements with graceful desktop expansion:

- **Grid Architecture:** 
  - **Mobile:** Single-column layout with 20px (`1.25rem`) safe-area margins and 16px (`1rem`) card gutters.
  - **Tablet:** 2-column book card layout with 24px margins.
  - **Desktop:** Centered fluid reading canvas maxing out at 1080px to preserve intimate browsing feel without over-stretching book cover artwork.
- **Vertical Rhythm:** 20px to 28px gaps between main reading shelves/sections.
- **Safe Zones:** 80px bottom offset to ensure card content clears the fixed bottom navigation bar on handheld screens.

## Elevation & Depth

Visual hierarchy relies on soft, atmospheric paper layers rather than sharp mechanical drop shadows:

- **Level 0 (Canvas Base):** Background tint `#FAF6F0` (warm parchment) hosting organic illustration backdrops.
- **Level 1 (Card Surfaces):** Crisp `#FFFFFF` card layers elevated with an ambient multi-stop shadow:
  - `box-shadow: 0 4px 20px -2px rgba(46, 42, 54, 0.05), 0 2px 6px -1px rgba(46, 42, 54, 0.03);`
  - Creates a floating, weightless paper effect.
- **Level 2 (Active Overlays / Action Modals):**
  - `box-shadow: 0 12px 32px -4px rgba(46, 42, 54, 0.08);`
- **Level 3 (Fixed Bottom Navigation Bar):** Pure white container layered with frosted glass backdrop blur (`backdrop-filter: blur(12px)`) and a delicate top perimeter shadow (`0 -4px 16px rgba(46, 42, 54, 0.04)`).

## Shapes

The interface embraces organic, friendly softness:

- **Standard Containers & Cards:** Rounded with `1.25rem` to `1.5rem` (`rounded-2xl` equivalent) for an inviting handheld feel.
- **Action Tiles & Category Buttons:** Squircle-style pills with `1rem` to `1.25rem` radius.
- **Pills, Chips & Progress Bars:** Full capsule / circular ends (`rounded-full`).
- **Book Covers:** Gentle micro-rounding (`0.375rem`) along with subtle left-edge spine shadow simulations to replicate physical paperback books.

## Components

### Status Quick-Action Tiles
- Horizontally arranged cards representing the 3 primary reading states:
  - **Was ich gerade lese (Currently Reading):** Lavender background (`#9B8EB9`) with white text and line iconography.
  - **Gelesen (Finished):** Sage green background (`#A8B89E`) with checkmark badge.
  - **Lesen möchte (Want to Read):** Apricot background (`#E8AF98`) with bookmark ribbon icon.
- Height: 84px–96px; stacked icon and two-line typography with centered alignment.

### Book Cards
- **Structure:** Horizontal layout inside an elevated `#FFFFFF` card with `1rem` inner padding.
- **Cover Display:** Left-aligned aspect ratio ~1:1.5 with subtle border radius (`6px`) and gentle spine depth shading.
- **Metadata Column:** 
  - Book Title (`title-book` in Playfair Display).
  - Author and optional Price tag in muted charcoal.
  - 2-line truncated synopsis in `body-sm`.
- **Progress Track:** Full-width container in `#EFEAE2` with filled primary lavender track and trailing bold percentage label.
- **Action Strip:** Star rating row in `#E5A93C` alongside compact pill-action buttons (e.g. "Bewerten", "Merken").

### Chips & Badges
- Filter tags and metadata pills rendered with soft tinted backgrounds (`#F4EFEB`), deep neutral typography, and `rounded-full` styling.
- Compact padding: `0.375rem 0.875rem`.

### Progress Bars
- Height: 6px, track color `#EFEBE4`, fill color `#9B8EB9` with fully rounded cap ends.

### Bottom Navigation Bar (PWA Mobile)
- Height: 68px + device bottom safe-area inset.
- 4 navigation destinations: **Start**, **Meine Bücher**, **Favoriten**, **Profil**.
- Active destination enclosed in an oval pastel lavender capsule (`#E8E2F2`) with deep purple/charcoal icon and label.
- Inactive items rendered in muted gray-charcoal (`#8C8594`) without background highlight.

### Buttons & Inputs
- **Primary Action:** Rounded pill buttons (`rounded-full`) in primary lavender (`#9B8EB9`) with white bold text.
- **Secondary Action:** Tinted ghost button with 1px border (`#E4DCD3`) or soft fill (`#F0EBE3`).
- **Floating Action Button (Add Book):** Circular button (`56px × 56px`) with soft peach or lavender fill, placed seamlessly or docked in app bars.
