# Development guide

## Status

Planning only. The overall architectural direction was approved on
29 December 2026: one application and domain, a shared parent identity with
distinct divisions, initial repository-managed content, and manual enquiries
and payment links without integrated checkout. Detailed design, provider and
implementation decisions remain open. The initial Next.js foundation,
homepage and introductory division pages are implemented; their portfolios
and enquiry workflows are still to come.

## Company and scope

- **PRINTS:** original artwork, collections, editions and framing options.
  Visitors enquire to purchase; payment links are sent manually.
- **STUDIOS:** digital artwork and bespoke commissions. Visitors submit a
  brief for review, including relevant requirements, budget, deadline and
  optional reference images.
- **DESIGNS:** logo design and visual branding, with case studies explaining
  the creative process and an enquiry route for prospective clients.

One company identity should connect the divisions. Photography may be added
later. Integrated checkout is not part of the current scope.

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
| `/studios` | Commission introduction |
| `/studios/portfolio` | Commission portfolio |
| `/studios/portfolio/[slug]` | Individual commission project (proposed) |
| `/studios/commissions` | Process and enquiry |
| `/designs` | Branding services and projects |
| `/designs/projects/[slug]` | Brand identity case study |
| `/about`, `/journal`, `/contact` | Shared company content |

Routes and individual portfolio URLs remain open to review. Content should
have separate structures for artwork, commission projects and brand case
studies. Artwork options and prices may differ by work; enquiries should
carry the visitor's selection for manual confirmation. Existing collection
names include Turquoise Time Capsule, Cobbled Colours and Golden Horizon.

## Proposed technology

- Next.js and TypeScript for a single application, with Vercel hosting.
- Typed, repository-managed content initially; a database is not required for
  static content. Consider Neon PostgreSQL when persistent enquiry management
  or administration warrants it.
- Optimised images, with managed object storage considered when asset volume
  or private uploads require it.
- A transactional email provider for enquiries. Design delivery failures,
  spam controls and secure upload handling before forms go live.
- The initial design uses plain CSS and shared design tokens to avoid an
  additional styling dependency. Tailwind or CSS modules can be reconsidered
  as the application grows.
- Accessible semantic UI, search metadata, performance monitoring and
  privacy-conscious analytics. Authentication can be introduced with a
  future private administration area.

Provider selection, content management and operational costs remain open.
Do not add dependencies or services until their purpose is agreed.

## Design direction

Premium, minimal and editorial rather than a generic shop or SaaS template.
The neutral parent identity uses charcoal, warm off-white and generous
negative space. The selected logo's pink, yellow and blue will distinguish
the divisions: pink for PRINTS, yellow for STUDIOS and blue for DESIGNS.
Exact shades and their accessible use in both themes remain to be established.

The homepage should introduce the company and provide three distinctive but
related division gateways. The supplied logo is the chosen primary logo; a
[transparent version](./public/brand/the-archiv-co-transparent.png) is
available. Its white lettering and frames require a suitable light-theme
treatment. A standalone monogram remains open for discussion. Division
navigation and interactions must work with touch and keyboard as well as
hover.

The initial theme respects the visitor's system preference on their first
visit, falls back to dark when no preference is available, and persists an
explicit choice locally. The global toggle and both colour schemes are in
place; continue checking contrast and behaviour as new components are added.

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
4. Develop PRINTS beyond its introductory page.
5. Develop STUDIOS beyond its introductory page.
6. Develop DESIGNS beyond its introductory page.
7. Add enquiry and email functionality, including safe uploads.
8. Evaluate administration and content management based on actual needs.
9. Complete SEO, performance, accessibility and testing checks.
10. Configure deployment and launch.

Consider accessibility, security and testing throughout development, not only
at the final review.

Use focused commits at meaningful milestones. Defer customer accounts,
automated checkout and the photography division until requirements justify
them. Curated collections, project stories and behind-the-scenes articles
are promising early additions; testimonials require permission.

## Decisions awaiting approval

- Detailed technology, styling and content-management choices.
- Standalone monogram, typography, exact accent shades and light-theme logo
  treatment.
- Initial content, launch scope and final URL structure.
- Accessibility targets and refinement of the theme system.
- Enquiry workflows, email provider, upload handling and retention.
- Analytics, hosting configuration and any future administration needs.
