# Development guide

## New direction and implementation plan

On 31 December 2026, the owner chose to reposition THE ARCHIV CO. as a
standalone contemporary art brand, replacing the three-division experience.
The intended visual direction is a light, editorial gallery. The initial
market is the UK, with international sales possible. The existing site below
describes the **currently deployed implementation**, not the new design.

The approved technical direction is to retain Next.js, Vercel and Sanity for
public editorial content and images, add Supabase PostgreSQL and authentication
for private business data, and use Stripe-hosted checkout. A local authentication
foundation has been connected to a test Supabase project. Signup, email
confirmation, sign-in, sign-out and password reset have been checked. The owner
has a Stripe account; production purchasing, referrals and live Stripe payments
are not implemented.
Do not put customer, order or commission information in the public Sanity
dataset. Preserve existing content until its migration or retirement has
been agreed.

### Planned milestones

1. Define product and collection content and migrate existing artwork
   deliberately. Redesign the site as an accessible light gallery with an
   artwork collection and clearly labelled sold work, without presenting
   unavailable account, checkout or referral features as operational.
2. Connect Supabase and Stripe. Implement private customer accounts,
   server-validated prices, inventory, shipping, order history and secure
   checkout. Keep monetary amounts as integer minor units with an explicit
   currency. Define shipping, tax and international-selling rules before
   enabling sales.
3. Implement referral links, attribution and commission administration
   server-side. The owner wants configurable default and individual partner
   rates; the starting rate is undecided. Partner links remain active until
   disabled by the owner, with referral clicks attributed for 30 days. Only
   one partner is credited per order. A valid code entered at checkout takes
   priority over a tracked link; otherwise the most recently clicked eligible
   link wins. An affiliate may earn on multiple separate
   orders by the same customer, but no more than once for the same order.
   The commission basis is the artwork amount after discounts, excluding
   shipping and taxes. Commission becomes eligible after 28 days from
   delivery, provided the order remains eligible; any partial or full refund
   cancels commission for the order. Payments to partners will be made manually by
   BACS, with the account showing earnings and payment
   status; do not collect bank details in the site without a separate
   security and privacy design. Confirm eligible order amounts and privacy
   disclosures before launch. The owner wants individual accounts for people
   or businesses and administrator-controlled dashboard colour, profile
   image and welcome message; these features are not implemented yet.
   Affiliate access is invitation-only: an authorised administrator sends
   invitations directly by email, and unused invitations expire after seven
   days. Each partner uses the same login for customer and affiliate
   experiences. Customer registration alone must not grant affiliate access.
   The invitation implementation has been tested on a protected preview;
   the affiliate dashboard and commission tracking are not implemented.
   Confirm how paid commission reversals are handled and other exceptional
   cases before implementation.
4. Test customer and administrator journeys, including authorization,
   concurrent purchases, payment failures, webhook retries, refunds,
   cancellation, commission reversals and mobile accessibility. Deploy only
   after service configuration and end-to-end testing.

Supabase should hold authoritative product inventory, orders, referrals and
commission records, while Sanity holds public editorial material. A
one-of-one sale needs an atomic stock reservation with an expiry and a
reliable release process, as well as verified, idempotent Stripe webhook
handling and reconciliation for delayed, duplicate or out-of-order events.
Do not treat a checkout redirect or a browser event as proof of payment.
Specify safe handling for late or asynchronous payments before enabling them.
Never rely on cached Sanity content alone to authorize a purchase or decide
whether an item is sold.

Referral records must retain the attributed partner, qualifying order,
rate and commission basis used at the time of sale. Approvals must follow the
agreed refund period; cancellations and full or partial refunds must be
handled according to the agreed policy, including reversals after approval or
payout. Partner suspension, self-referral checks, access controls, audit
history, secure cookies and consent requirements need explicit design and
testing. No financial or referral feature should be presented as complete
until its end-to-end behavior is verified.

The Sanity Studio remains an authenticated editor for public content, not a
commerce administration system. An initial access-controlled `/manage` page
and administrator database migration are in development; customer data access,
purchasing and commission management still need implementation. Inventory
preparation has been built locally and is not yet connected to sales.

The migration `supabase/migrations/20261231193000_business_administrators.sql`
must be applied by a database administrator before business administration can
be accessed. It grants authenticated users read access only to their own
administrator record; application users cannot grant or revoke access.
Bootstrap a separately registered administrator account through a trusted
database administrator, not through user-editable metadata. The migration and
an initial admin grant were applied manually in the test project; administrator
access and customer denial were verified there. Manual SQL Editor execution
does not record migration history, which must be reconciled before using a
migration CLI. Do not apply the migration or grant production access without
review and authorization.
Signed-in administrators visiting the account page are sent to `/manage`,
where they can also sign out. Customer accounts remain on the account page.

### Gallery redesign in progress

The local gallery uses existing `printArtwork` records without modifying their
stored content. In Studio they appear under **Artwork**. Existing entries
remain visible in the collection; select Original artwork or Print to place
them in the corresponding category. Create independent categories under
**Additional artwork categories**, publish them, then associate them with
artwork under **Additional categories**. Each published category appears in
the navigation. Images, dimensions, medium, shipping, homepage featuring and
the sold flag can also be edited in Studio. Sold work remains in its
categories and displays SOLD. This is an editorial flag, not live inventory;
replace it with transactional inventory before enabling checkout. Existing
photography and design-project records are preserved in Sanity but are not
automatically represented as artwork. Published changes normally refresh
within about a minute.

The local routes are `/`, `/shop`, `/originals`, `/prints`, `/about`,
`/account`, `/categories/[id]`, `/collections/[id]` and `/artwork/[id]`;
previous Studios and Designs URLs temporarily redirect home and `/archive`
redirects to the collection. When Supabase is not configured, the account
page says accounts and referrals are not available. There is no checkout or
newsletter signup.
The gallery currently fetches all artwork and categories, so pagination and
navigation scaling are needed as they grow. The redesign is available on a
protected preview, but has not been deployed to production.

### Motion direction

Use restrained, original gallery motion that keeps the work legible and
respects reduced-motion settings. The existing CSS handles entrance and hover
effects; Motion is already available where more complex interaction is needed.
React Bits' [component index](https://reactbits.dev/get-started/index)
includes image and text effects that can serve as inspiration. Its
[licence](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md) allows
commercial website use subject to its notice and Commons Clause restrictions;
it is not unrestricted MIT. No React Bits source has been copied into this
gallery. [GSAP](https://gsap.com/community/standard-license/) also permits
ordinary commercial website use under its separate licence, but is not
currently needed or installed.

### Customer authentication setup

The local account foundation uses Supabase email/password authentication,
verification links, password recovery and server-verified sessions. It is
disabled unless the following server environment variables are set:

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
SITE_URL=http://localhost:3000
```

Only a Supabase **publishable** key is accepted. Never put a secret or
service-role key in the application configuration. Set `SITE_URL` to the
exact site origin for each deployment; do not derive it from request headers.
In development, that configured origin is also trusted for Server Actions
behind a preview tunnel. If a browser uses a forwarded local address, set
`DEV_SERVER_ACTION_ORIGINS` to its exact host and port, for example
`localhost:3187`. Only explicit localhost or 127.0.0.1 hosts are accepted.
Production does not add a proxy-origin exception.
Add the corresponding exact `SITE_URL/auth/confirm` URL to the Supabase Auth
redirect allowlist. Enable email confirmation in Supabase Auth. Configure the
confirmation email to link to
`{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email` and the password
recovery email to link to
`{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`.
Branded test-project email templates are in `supabase/email-templates/` and
were applied manually to the test project. The branded reset email and reset
flow have been checked. The templates are not automatically deployed to
Supabase. Their public logo URL points to the test project and must be
replaced with a durable public asset before a production project is
configured.

The complete authentication and cross-user isolation flows must be tested
before launch. Supabase's default email service is restricted to authorised
team addresses and is not suitable for production; configure an approved SMTP
provider and verified sender domain before accepting public registrations.
Customer orders, referral codes, dashboards and commission records are not
implemented. Do not collect customer or affiliate financial details in this
foundation.

### Affiliate invitation setup

The invitation interface is disabled by default. The migration was applied
manually to the test Supabase project; anonymous RPC denial and the
administrator's invitation page were checked there. Database authorization
was also tested against isolated PostgreSQL, and email delivery was mocked.
On the protected Vercel preview, the administrator sent a test invitation,
delivery was confirmed, the wrong account was denied, the recipient accepted
and retried, a non-administrator received a 404, and the admin saw ACCEPTED.
Live-provider expiry and revocation tests remain outstanding. Database functions
remain available to authorised users if the migration has been applied; the
interface flag is not an authorization boundary. Before enabling the
interface in a test deployment:

1. Apply `supabase/migrations/20261231200000_affiliate_invitations.sql` to the
   intended test project using an authorised database administrator. Reconcile
   SQL Editor changes with migration history before adopting a migration CLI.
2. Provide `RESEND_API_KEY` as a server-only, sending-access key restricted to
   the verified sending domain, and set `AFFILIATE_SENDER_EMAIL` to a sender on
   that domain. Use the deployment provider's protected environment settings;
   do not put real API keys into source control, chat, or a shared development
   workspace.
3. Ensure `SITE_URL` is the exact publicly reachable test origin and the public
   `brand-assets/archiv-logo.png` object exists in that Supabase project.
   Private preview links require access to the preview and are unsuitable for
   real partners.
4. Set `AFFILIATE_INVITATIONS_ENABLED=true` only after the migration and email
   settings are ready. Verify the entire flow using test accounts before
   inviting actual partners.

Only a database-authorised administrator can create, list or revoke
invitations. An invitation can be accepted only by a signed-in user whose
confirmed email matches the recipient. If a recipient needs to register or
sign in, they must reopen the email link to accept it. The admin screen shows
the latest 100 invitations, and can revoke pending ones; suspension of accepted
partners is not yet implemented. Repeating an invitation for the same address
reuses the current unexpired invitation. Resend's idempotency window is 24
hours; a later retry can send another copy of the same invitation. Provider
acceptance is not proof of delivery, and the pending status records acceptance,
not email delivery. Delivery webhooks, invitation-specific rate limits, a
complete administrator audit trail and data-retention policies still need
implementation and review before production. Referral codes, attribution,
commissions and payouts are not yet implemented.

### Native artwork drafts

The business administration pages share a sidebar linking the available
management screens and the existing content studio. Inventory, shipping and
native artwork links appear only when their respective interface flags are
enabled; the existing administrator checks remain in force.

The native product-management editor at `/manage/artwork` uses dialogs to
create and manage private drafts for originals, prints, sculptures, figurines
and other products. The product grid offers name search, type filtering,
sorting and pages of twelve. These controls operate on the loaded drafts;
server-side catalogue pagination is still needed for larger catalogues.
It can edit and duplicate saved details with stale-edit protection.
Duplication does not copy images, prices or stock. Non-print
drafts can prepare a single GBP price and stock quantity; originals have a
maximum quantity of one. Print drafts can prepare standard and collector editions, including
open or limited edition size, shared framed/unframed quantity and GBP prices.
These settings can be published as a catalogue snapshot but are not connected to sales or orders. Limited
edition numbering will be assigned manually when order management exists.
Changing product type retains previously saved edition and single-product
pricing settings; switch back to the relevant type to review them. Reduce
single-product stock to one or fewer before changing the type to an original.
An independently disabled upload feature can store JPEG and PNG
originals up to 50 MB each in private storage, using resumable uploads.
Originals remain private. Live stock and image deletion are not implemented.
The existing content studio remains available for public artwork.

The editor is disabled by default. Before enabling it in an isolated test
deployment, review and apply
`supabase/migrations/20270101191500_native_artwork_drafts.sql` after the
business administrator migration, followed by
`supabase/migrations/20270101194500_duplicate_artwork_draft.sql`, then set
`NATIVE_ARTWORK_DRAFTS_ENABLED=true`. Apply
`supabase/migrations/20270101200000_native_print_editions.sql` and
`supabase/migrations/20270101201500_native_product_details.sql` before
enabling the editor as well. Apply all migrations in timestamp order. The flag hides the interface but is not
an authorization boundary; the database functions independently verify
administrator access. Do not apply it to production without approval.

To test private originals, additionally review and apply
`supabase/migrations/20270101193000_artwork_original_storage.sql` to the
isolated test project, verify that its storage file-size limit permits 50 MB,
and set `NATIVE_ARTWORK_UPLOADS_ENABLED=true`. The bucket is private and its
policies permit only business administrators to read or insert files belonging
to an existing draft. Review other existing Storage policies too, because
permissive policies can grant additional access. Neither feature flag is an
authorization boundary.
Client-side signature checks are a usability measure, not a trusted file
security scan; uploaded originals must remain private and must be safely
decoded and processed before any public derivative is published. Local
Supabase testing has covered account confirmation, administrator access,
drafts, edition settings and a private image upload. Hosted-project behavior,
backups and recovery still require verification. Use synthetic data only in
the local test stack; it is not a backup for original artwork.

Private dashboard thumbnails are independently disabled by default. To test
them, apply `supabase/migrations/20270101203000_private_artwork_previews.sql`
in an isolated project and set `NATIVE_ARTWORK_PREVIEWS_ENABLED=true` as well
as the draft and upload flags. Review other Storage policies before enabling
the feature: permissive policies can grant additional access. The browser
creates a small JPEG preview after each upload; the first uploaded original
is used on the product card. Existing originals can be processed using the
retry button in the product dialog. Images over 40 million pixels cannot be
prepared for this preview. Thumbnail generation is not a trusted security
scan and these client-generated files must never be treated as public-ready
derivatives. Originals and thumbnails stay in separate private buckets.

### Experimental native publishing

Native publishing is disabled by default and is not ready for production.
For isolated testing only, apply
`supabase/migrations/20270101204500_native_publications.sql` after the
preceding native product migrations, then enable `NATIVE_CATALOG_ENABLED` and
provide a server-only `SUPABASE_SECRET_KEY` for that same test project. Never
expose this key to the browser or commit it. The draft and upload flags must
also be enabled to manage products and originals.

Administrators can explicitly publish, republish and unpublish a product.
Edits remain private until republished. The first two originals are decoded
and re-encoded server-side as metadata-stripped WebP images, up to 1600 pixels
wide, and published alongside the existing Sanity gallery. Images above 50 MB
or 40 million pixels are rejected. Published stock and pricing are snapshots,
not live inventory; sold-out items remain visible. Purchasing, stock
reservation, checkout and orders are not implemented.

Before any hosted use, verify existing Storage policies and key permissions,
test the complete publishing workflow and agree how to avoid duplicates with
Sanity. Unpublish products before disabling the feature if public database and
Storage access must be revoked: the application flag alone does not revoke
those permissions. Previously downloaded public images cannot be recalled.
Republishing and unpublishing currently leave inaccessible processed images in
private storage; safe cleanup and retention procedures still need design.

### Experimental basket

The basket is disabled by default. For isolated local testing, apply
`supabase/migrations/20270101210000_customer_baskets.sql` after the native
catalogue migrations and set `BASKET_ENABLED=true` alongside
`NATIVE_CATALOG_ENABLED=true`. Do not apply these changes to production
without review. Products already published before print-edition snapshots
were added must be republished to expose their edition and framing choices.

Guests can add published native products, change quantities and remove items
in the basket drawer. Standard and collector print editions have separate
prices, with framed and unframed options sharing that edition's stock.
Existing Sanity listings remain view-only; future work must integrate their
verified prices and stock for purchasing. Guest basket references are saved in browser
storage and merged into the signed-in customer's account; an idempotency
record prevents a retried merge from adding the same items twice. A failed
transfer stays on the device and must be completed using the same account.
Guest storage needs browser local storage and the Web Locks API; browsers
without these cannot currently use the basket.

Displayed prices and availability come from the latest published snapshots.
Items are not reserved and account basket contents are not payment or stock
authorization. A future checkout must independently revalidate the current
product, option, price, stock and shipping, and safely reserve inventory.
There is no real checkout or payment yet. Review retention and cleanup of basket
and merge records before launch.

### Local checkout preview

The delivery and total preview is disabled by default and is restricted to
development with a local Supabase host and the native basket enabled. For
isolated local testing only, apply
`supabase/migrations/20270101211500_public_shipping_options.sql` after the
shipping and native catalogue migrations, configure fictional enabled UK and
international shipping rates in the local database, and set
`CHECKOUT_PREVIEW_ENABLED=true` with `BASKET_ENABLED=true` and
`NATIVE_CATALOG_ENABLED=true`. The local test rates used during development
were £5.50 for the UK and £15 internationally; they are not real delivery
prices. Do not use real customer details or production data for testing.

The form keeps the entered contact and delivery details in the browser. The
review request sends only basket references, quantities, region and the chosen
shipping option; the server recalculates totals using published catalogue
snapshots and enabled shipping rates. Quantities are snapshots unless the
local simulated-order integration described below is enabled.
The shipping-options RPC exposes enabled rates to anonymous and authenticated
clients independently of the application flag; review this exposure before
applying the migration to any hosted database.

By default the checkout preview does not create an order, payment, stock hold,
tax or duty calculation. An independently enabled local simulation is
described below. The owner chose a 30-minute stock hold. Before accepting
orders, build transactional authoritative inventory and reservations that
cannot be reset by republishing stale drafts; coordinate administrator edits,
shared print-edition stock, expiry and payment reconciliation. Implement and
test orders and verified, idempotent payment webhooks, including delayed and
duplicate events, without treating a checkout redirect as proof of payment.

### Experimental stock foundation

Unverified commerce inventory and order drafts are being developed in
`supabase/drafts/20270101213000_commerce_inventory_foundation.sql` and
`supabase/drafts/20270101214500_commerce_orders_foundation.sql`. They are not
migrations and must not be applied to hosted or production databases. They
propose separately maintained balances, explicit administrator initialization,
revision-checked adjustments with audit reasons, and order reservations using
server-calculated prices. Held quantities count against adjustments and stock
availability. Republishing does not reset balances. These balances are separate
from the existing experimental stock ledger.

The order draft also sketches sandbox session attachment, paid-order recording
and stock release, but these database functions **do not verify Stripe**. A
separate, unverified server verification layer and webhook now exist for this
draft. They are disabled by default; `COMMERCE_TEST_FOUNDATION_ENABLED=true`
also requires the existing local-only Stripe test checkout configuration.
They must not be enabled against hosted databases or used for real orders.

The separate webhook accepts signed test events marked with session metadata
`archiv_flow=commerce_foundation_v1`. It looks up the attached draft session
using a service-only function and retrieves the current Checkout Session and,
for paid sessions, PaymentIntent directly from Stripe. It checks the reserved
order, session, expiry, currency, amounts, test mode, card payment and collected
delivery before settlement; only an expired, unpaid session can release a
hold. Missing, mismatched or uncertain outcomes remain held. Failed lookups
and settlement errors cause webhook failure so Stripe can retry.

The optional account sandbox checkout is a separate section of the local
checkout preview. It requires a verified signed-in account and derives the
customer ID on the server for every action. It reserves against the draft
ledger using the reviewed quote, creates an idempotent Stripe test session,
and lets that account reopen, check or cancel its orders without browser
storage. The order list shows up to 50 entries, with held orders first. One
held draft order per account is permitted to avoid accidental duplicates.
Cancellation of a started session requires authoritative Stripe verification
before release. An order for which session creation was never started can
instead be released under a database lock.

This draft path **only supports UK delivery and zero-tax sessions with
automatic tax disabled**. The separately implemented international and tax
test checkouts are unchanged; tax-enabled commerce foundation orders require
further design and validation. Merely setting the flag is insufficient: the
unapplied SQL drafts, synthetic inventory and a separate local Stripe event
forwarder with `COMMERCE_TEST_WEBHOOK_SECRET` are also required. Do not apply
or configure them until isolated local testing is approved. If session
creation or attachment is uncertain, retries use the same order and Stripe
idempotency key only within the safe creation window. A missing session
reference after a creation attempt requires manual review if the safe retry
window has passed; it must never be released merely because a timer elapsed.

With the commerce foundation flag enabled, the local catalogue and quote
preview project availability from the draft ledger, subtracting held stock.
Uninitialized or incompatible balances fail closed. With the flag disabled,
the existing catalogue and legacy test-stock behavior are unchanged. The
administrator's legacy test-stock controls still edit the separate older
ledger. Separately labelled foundation controls let a local administrator
initialize each published product or edition with an explicitly entered
synthetic quantity, adjust it with a required reason and view the most recent
100 audit entries. The database checks administrator identity, publication
revision, stock revision, held quantities and edition limits; mismatched
published settings require reconciliation. These controls do not import
existing stock or change the legacy ledger. Legacy test checkout uses the
older ledger and may therefore reject a quote made against foundation
availability. These ledgers must not be used together for real sales.

Guest ownership/recovery, fulfilment integration and stock import remain missing.
Mocked application tests and synthetic, isolated local database tests cover the
draft stock projection, access checks, payment verification and selected
stock/cancellation races. A separate local sandbox browser journey also
verified administrator stock setup and audit, a UK quote, a Stripe test-card
payment, signed-webhook settlement, stock decrement and cancellation of an
unstarted order and an opened Stripe session. The returned checkout page
initially showed the hold until its order list was refreshed after the webhook;
returning alone is not payment confirmation. This does not establish production
readiness, tax, fulfilment, refunds or recovery of an uncertain started
session. Further integration testing and review remain necessary. No live stock
or customer data has been imported.

`tests/fixtures/experimental-native-stock.sql` is an isolated prototype,
**not ready for hosted or production use**. It is intentionally outside the
deployment migrations and has not been connected to production inventory,
live Stripe payments or real orders.

The prototype initializes a separate balance once from a published product;
reinitializing or republishing cannot restore a simulated sale. Holds lock
stock rows transactionally, share stock between framed and unframed prints,
record server-side prices, and have a 30-minute deadline. Retries with the
same hold ID and items are idempotent. Access to these functions is limited
to the server service role; customers cannot create or settle holds directly.
Initialize only against synthetic local data: importing existing real stock
requires an explicit reconciliation process.

The prototype also supports revision-checked stock adjustments. On-hand stock
includes held items; available stock excludes them. Adjustments cannot remove
held items, and simulated sales count against original and limited-edition
sale limits. A changed published category, edition type or size blocks
availability until reconciled. The local-only dashboard controls described
below use these rules; refunds, returns and audited adjustments still need a
defined lifecycle.

The deadline alone does not release a hold. This is intentional: payment could
still be processing or a confirmation could be delayed. The settlement
function does **not** verify payment status and must not be used for real
payments. A verified payment and expiry reconciliation workflow is required
before connecting Stripe, along with orders, secure guest ownership,
production-ready administrator controls and a safe transition from drafts to
live stock. Stripe Checkout's minimum
session expiry is 30 minutes from session creation, so the hold and session
timelines must be coordinated without releasing stock while payment is
possible. Design and test those flows before enabling any real checkout.

For local regression testing, `sh tests/experimental-native-stock-concurrency.sh`
creates and removes a dedicated temporary database in the local Supabase
container. It checks lifecycle behavior, stock adjustments and concurrent
attempts to reserve or remove the last item using synthetic data. Never point
these tests at hosted or production infrastructure.

### Local simulated orders

The optional `CHECKOUT_TEST_ORDERS_ENABLED=true` flag connects the local
checkout preview to the experimental stock fixture and
`tests/fixtures/experimental-test-orders.sql`. It is off by default and
requires the existing local-only checkout-preview configuration. Apply both
fixtures only to an isolated local database, initialize stock only for
fictional published products, and configure fictional shipping rates. The
fixtures are intentionally outside deployment migrations.

When enabled, the product dashboard offers administrator-only controls to
initialize and adjust local test stock for published products. These controls
do not change saved draft quantities. The local storefront and checkout
preview show available test stock after holds, and fail closed when stock has
not been initialized or published settings no longer match. Republished draft
quantities do not overwrite the test ledger. This is only a local simulation,
not a production inventory system.

The preview can create a simulated order, reserve test stock, release a hold,
or simulate a sale. Stock, published prices and enabled delivery rates are
checked in one database transaction; the simulated order retains those prices.
The reviewed item and delivery details must still match when a new test
reservation is created. If they change, the transaction rolls back without
holding stock and the customer must review the new test total. A retry of an
existing test order retains its original reviewed prices.
The browser stores an order reference and non-personal basket selections in
session storage; an HTTP-only local cookie is used to distinguish browsers.
Contact and delivery fields are not submitted. Reloading in the same browser
tab can restore the simulation, but losing the cookie or test reference can
leave test stock held. Simulated records and holds remain in the local database;
holds are not automatically released.

This is **not Stripe integration**, payment verification, an account order
history, automatic expiry or an order-fulfilment system. The simulated sale
button must never be treated as proof of payment. Real guest and account order
privacy, payment reconciliation, recovery, taxes, delivery rules, inventory
administration and safe expiry remain required before real orders.

### Stripe sandbox connection check

The optional `STRIPE_TEST_CONNECTION_ENABLED=true` flag adds an administrator-only
connection check to the local business dashboard. It requires the local simulated
checkout, a local site URL, and a sandbox secret or restricted key in the
server-only `STRIPE_TEST_SECRET_KEY` environment variable. It rejects live-mode
keys and is disabled by default. Put the key in an ignored local environment file
or another secure local secret store; never commit it or paste it into chat.
Restart the local server after changing environment variables.

The check requests the sandbox balance but displays neither the key nor the
balance. A restricted key needs permission to read the balance. A successful
check confirms only that the sandbox connection works: it does not create a
Checkout Session, verify webhooks, take payments or establish that the account
is ready for production.

### Experimental Stripe sandbox checkout

The optional `STRIPE_TEST_CHECKOUT_ENABLED=true` adds a separate local-only
hosted Stripe Checkout test. It requires the sandbox connection above, the
local simulated-order fixtures, `tests/fixtures/experimental-stripe-orders.sql`,
`tests/fixtures/experimental-stripe-refunds.sql`,
`tests/fixtures/experimental-stripe-admin-recovery.sql`, and a private
`STRIPE_TEST_WEBHOOK_SECRET` for a **real sandbox webhook
forwarder**. Keep the flag off if webhook forwarding is not configured.
The fixture must never be applied to a hosted or production database.

Use the Stripe CLI in the sandbox to forward events to
`http://127.0.0.1:3000/api/stripe-test-webhook`, and configure its signing
secret privately before starting the local preview. Do not reuse a synthetic
test signing secret for interactive checkout. Restart the preview if the
forwarder's secret changes. Use only fictional products and Stripe test cards.
New sandbox orders also store the fictional contact and delivery details in
the local test database and the checkout reference in the browser's session
storage. The local administrator can view them under Sandbox orders while the
test checkout is enabled. Confirmed test orders can be marked preparing or
shipped with a fictional tracking reference; this does not notify a customer or
ship anything. Earlier test orders may lack delivery details. This storage is
not designed for real customer data or production deployment.

Administrators can request full or partial sandbox refunds against confirmed
test payments. A local ledger reserves each amount before contacting Stripe;
only one unresolved request is allowed per order. A retry uses the same
idempotency key and verifies the returned refund. Unknown outcomes stay reserved;
requests without a Stripe refund reference stop retrying after 20 hours and need
manual investigation. A Stripe-dashboard refund is not imported automatically,
and refund status changes after a terminal result are not reconciled. Refunds
never adjust stock. Do not treat this prototype as a production refund system.
An independent sandbox PaymentIntent was partially refunded, retried with the
same idempotency key and refunded for the remainder. A fictional UK
checkout-to-admin journey also completed a partial refund and then a refund
of the remaining amount, without changing sold stock.

Set `STRIPE_TEST_TAX_ENABLED=true` only alongside the local sandbox checkout to
show an administrator-only Stripe Tax calculation form. Use fictional addresses,
a test product tax code and sandbox tax settings and registrations. Test product
and shipping prices are exclusive of sales tax. The tool does not calculate
import duties, which the customer is intended to pay on delivery. A zero result
does not establish that the business has no tax obligations.

The calculator itself is separate from checkout and does not create a tax
transaction. A standalone calculation with fictional UK details succeeded in
the sandbox; the administrator form has not yet been tested end to end.

An optional local-only hosted-checkout experiment additionally requires
`tests/fixtures/experimental-stripe-tax-checkout.sql`,
`STRIPE_TEST_AUTO_TAX_CHECKOUT_ENABLED=true`, and explicit sandbox product and
shipping tax codes in `STRIPE_TEST_AUTO_TAX_PRODUCT_CODE` and
`STRIPE_TEST_AUTO_TAX_SHIPPING_CODE`. Use codes suitable for fictional test
items, not as classifications for real artwork. The website shows the reviewed
pre-tax subtotal; Stripe collects the test delivery address again and displays
the final tax-inclusive total before payment. The destination country must match
the one selected for the local delivery option. Settlement verifies Stripe's
paid amount, tax and delivery country and records the final total and Stripe
delivery address atomically with the local stock sale. A fictional UK journey
was tested end to end with a Stripe test-card payment, signed webhook,
fulfilment tracking, partial refund and refund of the remainder. Stripe
calculated zero tax for that test; the sandbox had no active registrations.
This does not verify a non-zero tax payment or tax reversal. Automated tests
also use simulated Stripe responses.

Refunds use the tax-inclusive total as their limit, but do not create or
reconcile Stripe Tax reversals. Refund tax reporting must be designed and
verified separately.

This experiment is not production-ready. Confirm real product and shipping tax
classifications, registrations, supported countries, international duties,
address handling, tax reporting and refund reconciliation with qualified
advisers before enabling real sales. Keep all test flags off for hosted or live
deployments.

This prototype reserves stock at the reviewed server-side prices, creates a
test-mode hosted session and processes verified sandbox events idempotently.
The server retrieves the session from Stripe before confirming a simulated
sale or releasing stock. Returning from Stripe is not proof of payment.
The session is set to expire 35 minutes after reservation; unresolved payments
or failed notifications can leave stock held longer. Cancellation expires the
session with Stripe before releasing the hold. Unknown session-creation
outcomes remain held rather than risking an unsafe release.

For a saved test order with an attached session, the checkout's status check
retrieves its current state from Stripe and settles only a verified paid or
expired session. Open or unresolved sessions remain held. A missing session
reference still requires manual investigation; this is not automatic recovery.
An administrator can also check an unresolved order from Sandbox orders when
the customer's browser reference is unavailable. This check uses the same
verified Stripe outcome and cannot resolve missing session references.

An isolated sandbox test completed a test-card payment, received a genuine
forwarded webhook and confirmed that replaying the completion does not deduct
stock twice. This is not production-ready commerce: there is no automatic
recovery for lost references or unknown sessions. Production delivery handling,
taxes, duties, refunds, customer order history and fulfilment are not implemented.
Do not enable live payments or put real customer data into this prototype.

### Inventory preparation

The owner chose configurable print quantities, one-of-one originals, guest and
account checkout, and shipping options for the UK and worldwide. The protected inventory page
prepares GBP prices in integer pence and quantities for published Sanity
artwork; original quantity cannot exceed one. It does not enable purchasing,
update public prices or sold labels, reserve stock, or record sales.

The inventory migration has not been applied to the test Supabase project.
Review and apply `supabase/migrations/20261231210000_artwork_inventory.sql` to
the test project before setting `INVENTORY_MANAGEMENT_ENABLED=true` for a test
deployment. The flag only hides the web interface; database functions enforce
administrator access independently. Avoid enabling the feature in production.
Updates use revisions to reject stale edits. Sanity remains the source of
artwork identity and editorial content, not purchase authorization.

Before any checkout goes live, inventory edits and artwork category changes
must be coordinated with transactions and reservations, and sold originals
must not be restocked for another sale. Implement verified payments, safe
expiry and reconciliation, order and refund lifecycle, shipping, tax and
public availability before treating this preparation as a commerce system.

### Shipping preparation

The owner wants configurable flat shipping options charged once per order,
including UK and international delivery. The protected shipping settings page
prepares named GBP rates and can disable them; enabled rates are used only by
the local checkout preview, not a real checkout. Apply `supabase/migrations/20261231220000_shipping_rates.sql` to a
test project before setting `SHIPPING_MANAGEMENT_ENABLED=true` for a test
deployment. The interface flag is not an authorization boundary. Do not
enable this in production before the order and shipping lifecycle is ready.

International destinations, taxes, duties, exclusions, carrier restrictions
and order-specific delivery eligibility still require design before sales.
The owner would also like customers to track orders in the Shop app. Shopify's
[tracking guidance](https://help.shop.app/en/shop/delivery-tracking/track-orders)
describes optional tracking-email or manual-number methods for non-Shopify
stores; automatic account linking has not been implemented or verified.

The production dependency audit currently reports high-severity transitive
advisories in the existing Sanity/CLI dependency tree. Investigate and
remediate or document applicability before launch; do not run a forced
breaking dependency downgrade.

---

## Current implementation (previous direction)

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
changes normally appear within about a minute. On artwork cards, the main
image is shown first and the first additional image appears on hover or
keyboard focus; a single-image artwork keeps its main image. Requests use the public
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
