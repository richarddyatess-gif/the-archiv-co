# Development guide

## Status

Planning only. The proposals below are starting points for discussion, not
approved implementation decisions. This document should be updated as
decisions are made and work progresses.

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
| `/prints/artwork/[slug]` | Artwork details, options and enquiry |
| `/studios` | Commission introduction |
| `/studios/portfolio` | Commission portfolio and individual projects |
| `/studios/commissions` | Process and enquiry |
| `/designs` | Branding services and projects |
| `/designs/projects/[slug]` | Brand identity case study |
| `/about`, `/journal`, `/contact` | Shared company content |

Routes and individual portfolio URLs remain open to review. Content should
have separate structures for artwork, commission projects and brand case
studies. Existing collection names include Turquoise Time Capsule, Cobbled
Colours and Golden Horizon.

## Proposed technology

- Next.js and TypeScript for a single application, with Vercel hosting.
- Typed, repository-managed content initially; a database is not required for
  static content. Consider Neon PostgreSQL when persistent enquiry management
  or administration warrants it.
- Optimised images, with managed object storage considered when asset volume
  or private uploads require it.
- A transactional email provider for enquiries. Design delivery failures,
  spam controls and secure upload handling before forms go live.
- Tailwind CSS is an option, not a requirement; choose the styling approach
  alongside the design system.
- Accessible semantic UI, search metadata, performance monitoring and
  privacy-conscious analytics. Authentication can be introduced with a
  future private administration area.

Provider selection, content management and operational costs remain open.
Do not add dependencies or services until their purpose is agreed.

## Design direction

Premium, minimal and editorial rather than a generic shop or SaaS template.
The neutral parent identity uses charcoal, warm off-white and generous
negative space. Proposed subtle accents are muted terracotta for PRINTS,
dusty lavender for STUDIOS and slate blue for DESIGNS.

The homepage should introduce the company and provide three distinctive but
related division gateways. The wordmark and standalone monogram require
concept discussions before a final logo is created.

Proposed theme behaviour: respect the visitor's system preference on their
first visit, fall back to dark when no preference is available, and persist
subsequent choices. Both themes need accessible contrast, a global toggle and
no initial theme flash. Confirm this interpretation before implementation.

## Enquiries and privacy

Enquiries are reviewed manually; payment links are sent separately. Before
implementing reference uploads, agree the storage provider, access controls,
file size and type limits, retention period and privacy notices. Do not expose
customer uploads publicly by default. Consider delivery reliability and
abuse prevention for all enquiry forms.

## Roadmap

1. Establish the repository and agree the technical and creative direction.
2. Build the technical foundation and global design system.
3. Build the homepage and division navigation.
4. Develop PRINTS, STUDIOS and DESIGNS with their respective content.
5. Add enquiry and email functionality.
6. Evaluate administration and content management based on actual needs.
7. Complete SEO, performance, accessibility and testing.
8. Configure deployment and launch.

Use focused commits at meaningful milestones. Defer customer accounts,
automated checkout and the photography division until requirements justify
them. Curated collections, project stories and behind-the-scenes articles
are promising early additions; testimonials require permission.

## Decisions awaiting approval

- Technology, styling and content-management approach.
- Logo concepts, typography, art direction and division accents.
- Initial content, launch scope and final URL structure.
- Theme precedence and accessibility targets.
- Enquiry workflows, email provider, upload handling and retention.
- Analytics, hosting configuration and any future administration needs.
