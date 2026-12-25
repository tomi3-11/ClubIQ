# F01 — Design system and theme

**Depends on:** backend 01; no domain UI.  
**Work packages:** F01a tokens + typography; F01b component primitives; F01c dev component states and responsive verification.

## Visual direction: Maker Studio, translated

The supplied design relies on generous editorial typography, warm off-white/green-tinted canvas, dark green ink, subtle grey-green lines, minimal depth, and electric chartreuse as a restrained highlight. It pairs candid collaborative photography with oversized display headings and a system of rounded rectangular panels and pill controls. Use that visual logic for ClubIQ; don't turn it into a neon startup dashboard or repeatedly add decorative badges, numbers, slogans, photos or cards without a user need.

Public: broad margins, expressive display type, narrative sections, grounded photos if supplied, big quiet areas, a feature lime callout or forest panel when it directs users. Private: same canvas/ink, tighter grid, pale sage surfaces, forest sidebar accents, readable tables, compact page titles, clear hierarchy. No gradient-filled cards, glassmorphism, heavy shadows, gratuitous icons, emoji icons or endless metric tiles.

## Palette / theme tokens

Core colours were sampled from the supplied 1720x1440 home screenshot: dominant background #F8FBF5, approximate headline #183C30, button forest #184D3B, lime #D5F26B (lossy WebP and antialiasing cause slight variations). Other tokens are proposed accessible companions, not exact CSS extraction.

| Semantic token | Hex | Usage |
|---|---|---|
| --canvas | #F8FBF5 | Main shell/public canvas |
| --surface | #FFFFFF | Work panels, dialogs, editor surfaces |
| --surface-subtle | #EAF1E8 | Active week, cards, selected rows, inset notices |
| --surface-raised | #F0F4EE | Hover/skeleton/muted panels |
| --ink | #183C30 | Headings, primary text, icons |
| --primary | #184D3B | Primary app actions, selected nav, forest sections |
| --primary-hover | #123F30 | Hover/pressed primary |
| --on-primary | #F8FBF5 | Text on forest |
| --inverse-muted | #D5E2D9 | Secondary text on forest |
| --accent | #D5F26B | Lime public CTA, important next action/active highlights |
| --accent-hover | #C5E75B | Hover lime |
| --on-accent | #183C30 | Dark ink on lime; never white |
| --muted | #53645C | Secondary text, timestamps, metadata |
| --border | #D2DCD2 | Decorative dividers, cards |
| --control-border | #778C7D | Input boundaries and interactive outlines |
| --focus | #206B52 | High-contrast focus outline on light/lime; use accent on forest |
| --success / --success-bg | #216442 / #E4F4E8 | Approved, passed, graded |
| --warning / --warning-bg | #795016 / #FFF1D4 | Pending, overdue, capacity warning |
| --danger / --danger-bg | #9A302C / #FBE9E7 | Rejected, failed, destructive |
| --info / --info-bg | #315779 / #E8F1F9 | Queued/running, information |
| --neutral / --neutral-bg | #53645C / #EAF1E8 | Draft, archived, closed, unrecorded |

Use semantic CSS custom properties in a central theme file; map them to Tailwind utilities if existing stack uses Tailwind. Do not repeatedly use hardcoded page hex values. Forest and lime are brand accents, not substitutes for semantic error/success. Example measured sRGB contrast: ink/canvas 11.64:1, muted/canvas 6.01:1, ink/lime 9.69:1, on-primary/primary 9.29:1, control-border/sage 3.13:1. Validate actual rendered combinations, especially hover/disabled states and editor syntax. Light theme first.

## Typography

Use `'Space Grotesk', Arial, sans-serif` throughout the public site, including body copy, captions, navigation, buttons and forms. Apply `.public-type` to the public layout. Use Space Grotesk for workspace headings, Inter for workspace body text and controls, and system monospace for technical identifiers and code. Both variable fonts are self-hosted.

| Style | Size/line height (desktop) | Mobile / usage |
|---|---|---|
| Public display | 40–80px / 1.09, tracking -0.045em | 40–48px, wrap naturally |
| Public section H2 | 40–52px / 1.15 | 28–36px |
| Workspace page H1 | 30–36px / 1.2; -0.025em | 26–30px |
| Section H2 | 22–26px / 1.3 | 20–22px |
| Card H3 | 18–21px / 1.35 | 17–20px |
| Body | 16px / 1.6 public/reading | 15–16px |
| UI/body compact | 14px / 1.5 | 14–15px |
| Metadata | 12–13px / 1.5 | minimum 12px; never critical action text |
| Code | 13–15px / 1.5 | 14px default |
| Mono label | 11–12px, tracking .08em, uppercase optional | Only meaningful week/track/section identifiers |

Use true headings in logical hierarchy; one page H1; tabular numbers for scores/counts and dates. Text measure for reports 65–75 characters (max 760px). No hard-wrapped headings based on desktop screenshot. Prefer descriptive page titles over marketing slogans in private screens.

## Spacing and layout

4px base: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 120. Use composable gap utilities not arbitrary nested margin fixes.

- Public content max 1200px (hero up to 1320px), center; outer padding 24px mobile, 40px tablet, 64px large desktop. Section gap 72–104px desktop, 48–64px mobile. Public grids 2–3 columns on wide views, 1 column when content would feel cramped.
- Workspace: 248px sidebar, 64px topbar, main padding 32px at >=1280, 24px tablet, 16px mobile. Content max 1440px for dashboards, tables may grow horizontally. Forms 680–900px with right context rail only if useful. Report reader 760px, editing 820–960px.
- Border radius: 8px inputs, 12px compact panels, 16px larger cards, 20px editorial blocks, full pill for public CTAs and filters. No over-rounded dashboard tables. Borders 1px; shadow only popovers, dialogs and resizable pane lift.
- Breakpoints: <640 small; 640–1023 tablet; >=1024 workspace sidebar; >=1280 large; test 360, 768, 1024 and 1440. Cards stack by content; no horizontal page scroll. Tables may scroll within labeled regions or become row cards; not on mobile body.
- Motion: 120–200ms state transitions, 200–300ms roadmap accordion expansion, no continuous or parallax animation. Respect prefers-reduced-motion.

## Shared components

| Component | Variants and required behaviour |
|---|---|
| Button | Forest solid primary, lime public primary, outline secondary, ghost, danger; 44px touch target; pending/disabled state, icon only with accessible name |
| Link | Forest underline within prose; top nav uses underline active indicator; real links, buttons for writes |
| TextField / TextArea / Select | Labels outside, help/error below, required semantics, version-preserving forms, min 44px height |
| FilterPills / Tabs | Forest selected + light text, outlined rest, actual filtering or content; keyboard support; not interchangeable if tabs vs filters |
| Status | Semantic label + icon/tone if useful; differentiate Pending, Approved, Rejected, Draft, Published, Closed, Completed, Failed, etc.; never colour alone |
| Card | Canvas or sage fill, thin border, 16–24px gap; use when grouping content; use dividers for long lists |
| DataTable | Sticky header if needed, sortable only when backed by contract, accessible column headers, row actions menu, cursor pagination, empty state |
| List/Timeline | Actual ordered weeks with labels and dot/line connections; native accordion button + aria-expanded, no ornamental numbering |
| Modal / Drawer | Focus trap, restore focus, ESC (unless noninterruptible), heading/description, cancel and explicit confirm; drawers become full-screen on phones |
| Alert / Toast | Inline actionable validation and persistent error; toast only for short success/event feedback, aria-live polite; destructive errors not toast-only |
| Skeleton / Empty | Match layout; empty explains why and shows one valid next action; no synthetic data |
| FileUpload | Accessible input/drop affordance, accepted types/limit, progress, verifying/quarantine, ready, error, removal; no upload success until READY |
| Pagination | Cursor-aware Load more or next/prev using cached prior cursors; no invented total page counts |
| Progress | Real numerator/denominator, accessible label; no percentage if no assignments; score out of maximum |
| FormActions | Save draft, publish/finalize as distinct buttons, dirty warning, conflict recovery; sticky only when useful |
| Breadcrumb / Sidebar | Route links, current page, collapsible nav groups; responsive, aria-current; omit unnecessary crumbs |

Use native HTML where appropriate, Lucide for consistent 16/20/24px line icons, accessible primitives from existing UI toolkit (Radix/headless if needed). Don't blindly adopt default shadcn styling—apply tokens. Public photography should depict collaboration/engineering in a Kenyan student context, ideally approved actual App Factory session photography; no stock people imagery as misleading membership evidence. Use image alt text, optimized responsive image sizes; no hero media on utilitarian admin pages. Brand mark: approved App Factory logo; ClubIQ as product name/subtitle, not invented mascot or redrawn logo.

## Local design review

Open `/design-system` on the Next.js development server to compare public and workspace typography and try the shared controls. The examples use local sample data. No form submission, file transfer or authentication is required. The gallery route is excluded from production builds.

Use `npm run test:ui -- tests/ui/design-system.spec.ts` with the local development server. Review the [desktop](ui-screenshots/phase-01/desktop.png), [laptop](ui-screenshots/phase-01/laptop.png), [tablet](ui-screenshots/phase-01/tablet.png) and [mobile](ui-screenshots/phase-01/mobile.png) captures alongside the live controls.

## Acceptance

- Central token set; no conflicting one-off palettes. Core button, input, table, tabs, accordion, dialog, file states and empty/error patterns support keyboard and screen readers.
- Typography and layouts preserve reference feel, maintain legibility and tested contrast; focus visible on both light and dark surfaces. Responsive at all widths, no clipped content or unreadably small actions.
- Component demo/stories local/dev only with clearly mock fixtures; no placeholder dashboards or fake data shipped. Component and accessibility tests installed where appropriate.
