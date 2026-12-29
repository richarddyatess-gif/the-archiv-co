# Development guide

## Status

The overall architectural direction was approved on
29 December 2026: one application and domain, a shared parent identity with
distinct divisions, initial repository-managed content, and manual enquiries
and payment links without integrated checkout. The public pages and a Sanity
Studio integration are implemented; the studio must be configured for each
deployment, and enquiry workflows are still to come.

## Company and scope

- **PRINTS:** original artwork, collections, editions and framing options.
  Visitors enquire to purchase; payment links are sent manually.
- **STUDIOS:** photography and visual stories, presented as a gallery.
- **DESIGNS:** primarily logo design, plus visual branding and web design,
  with case studies explaining the creative process.

One company identity should connect the divisions. Integrated checkout is not
part of the current scope.

## Proposed architecture

One application and domain with shared navigation, typography and design
tokens, and restrained division-specific accents. Proposed routes:

| Route | Purpose |
| --- | --- |
| `/` | Company introduction and division gateways |
| `/prints` | Artwork and featured collections |
| `/prints/collections` | Curated print collections |
| `/prints/collections/[slug]` | Individual collection (proposed) |
| `/prints/artwork/[slug]` | Artwork details, options and enquiry |
| `/studios` | Photography gallery |
| `/studios/portfolio` | Photography portfolio (proposed) |
| `/studios/portfolio/[slug]` | Individual photography story (proposed) |
| `/designs` | Branding services and projects |
| `/designs/projects/[slug]` | Brand identity case study |
| `/about`, `/journal`, `/contact` | Shared company content |

Routes and individual portfolio URLs remain open to review. Content should
have separate structures for artwork, photography and brand case
studies. Artwork options and prices may differ by work; enquiries should
carry the visitor's selection for manual confirmation. Existing collection
names include Turquoise Time Capsule, Cobbled Colours and Golden Horizon.

## Proposed technology

- Next.js and TypeScript for a single application, with Vercel hosting.
- Sanity Studio manages public print collections and artwork, photographs,
  and design case studies. Sanity's image CDN supplies responsive images.
  Consider Neon PostgreSQL when persistent enquiry management warrants it.
- A transactional email provider for enquiries. Design delivery failures,
  spam controls and secure upload handling before forms go live.
- The design uses plain CSS and shared design tokens. Motion supplies
  viewport-triggered reveals, with a reduced-motion alternative; CSS handles
  simpler transitions. No other animation or styling library is installed.
- Accessible semantic UI, search metadata, performance monitoring and
  privacy-conscious analytics. Authentication can be introduced with a
  future private administration area.

Email, private upload and analytics providers remain open. Do not add services
until their purpose is agreed.

## Design direction

Premium, minimal and editorial rather than a generic shop or SaaS template.
The site is dark only, with pure-black page backgrounds. The selected logo's
pink, yellow and blue distinguish the divisions: pink for PRINTS, yellow for
STUDIOS and blue for DESIGNS.

The homepage has no logo, header or footer: it presents three large
Gallery-style division links. Colour reveals respond to hover, keyboard focus
and touch. Pointer-reactive sparkles run only while needed and stop in hidden
tabs or when reduced motion is requested. Links navigate immediately without
an artificial delay. PRINTS has a collection-led shop layout, STUDIOS a
photographic contact sheet, and DESIGNS a typographic portfolio. Their
placeholder visuals are labelled; they are not actual artwork, photographs,
client work or products. Published Sanity content replaces the placeholders
for each section. No prices or purchase/enquiry functionality are invented.

The [transparent colour logo](./public/brand/the-archiv-co-transparent.png)
and [white logo](./public/brand/the-archiv-co-white.png) are available.
A standalone monogram remains open for discussion. Division navigation and
interactions must work with touch and keyboard as well as hover.

## Content studio

The embedded Sanity Studio is at `/admin`. Sanity handles sign-in and only
project members with editing privileges can manage content. Set these public
configuration values in `.env.local` locally and in Vercel for each intended
deployment, then restart or redeploy:

```
NEXT_PUBLIC_SANITY_PROJECT_ID=your-project-id
NEXT_PUBLIC_SANITY_DATASET=production
```

In Sanity Manage, add the exact local origin (such as
`http://localhost:3000`) and the exact production website origin to the
project's CORS origins, with credentials enabled for Studio sign-in. Do not
add broad wildcard origins. The project ID and dataset name are public; do not
put API tokens or passwords in `NEXT_PUBLIC_` variables or in the repository.

Create and publish entries in **Print collections**, **Print artwork**,
**Photography** and **Design projects**. Required image descriptions support
screen readers. Lower display-order numbers appear first. Design projects
have individual pages and can include a brief, creative direction and
additional images. Studio drafts are excluded from public queries; published
changes normally appear within about a minute. Requests use the public
published perspective without a secret token; failed content requests are
surfaced rather than silently presented as empty galleries.

Sanity's free plan has public datasets and uploaded asset URLs may be public
even before an entry is published. Never put private client material,
customer enquiry uploads, passwords or other sensitive information there.
Keep original high-resolution work backed up separately and upload
display-sized copies. Check current storage, bandwidth and request limits in
Sanity Manage. When both configuration values are absent, the site intentionally
shows its initial placeholders and `/admin` explains that setup is needed.
Supplying only one value is a configuration error, not an empty gallery.
The current galleries fetch all published entries; add pagination before
the portfolio grows large enough for response size or rendering to become a
problem.

## Enquiries and privacy

Enquiries are reviewed manually; payment links are sent separately. Before
implementing reference uploads, agree the storage provider, access controls,
file size and type limits, retention period and privacy notices. Do not expose
customer uploads publicly by default. Consider delivery reliability and
abuse prevention for all enquiry forms.

## Roadmap

1. Establish the repository and technical foundation (initial version done).
2. Develop brand concepts and the global design system (initial version done).
3. Build the homepage and division navigation (initial version done).
4. Populate PRINTS with artwork, collection details and confirmed prices.
5. Populate the STUDIOS photography gallery.
6. Populate DESIGNS with logo projects and case studies.
7. Add enquiry and email functionality, including safe uploads.
8. Configure Sanity for production and evaluate further administration needs.
9. Complete SEO, performance, accessibility and testing checks.
10. Configure deployment and launch.

Consider accessibility, security and testing throughout development, not only
at the final review.

Use focused commits at meaningful milestones. Defer customer accounts and
automated checkout until requirements justify them. Curated collections,
project stories and behind-the-scenes articles
are promising early additions; testimonials require permission.

## Decisions awaiting approval

- Detailed content-management choices.
- Standalone monogram, typography and exact accent shades.
- Initial content, launch scope and final URL structure.
- Accessibility targets and further design refinement.
- Enquiry workflows, email provider, upload handling and retention.
- Analytics, hosting configuration and any future administration needs.
