import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ManageShell } from "@/components/manage-shell";
import { SandboxTaxCalculator } from "@/components/sandbox-tax-calculator";
import { createPublishingClient } from "@/lib/artwork/publication";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { formatBasketTotal } from "@/lib/basket";
import { deliverySchema } from "@/lib/checkout/delivery";
import { stripeTestCheckoutEnabled, stripeTestTaxEnabled } from "@/lib/checkout/stripe-config";
import { stripeTestRefundListSchema } from "@/lib/checkout/stripe-test-refund";
import { orderSchema } from "@/lib/checkout/test-order";
import { formatPounds } from "@/lib/money";
import { reconcileTestOrder, saveTestFulfilment, saveTestRefund } from "./actions";

export const metadata: Metadata = { title: "Sandbox orders", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const ordersSchema = z.array(z.object({
  id: z.string().uuid(),
  snapshot: orderSchema.extend({
    taxCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
    tax: z.number().int().min(0).optional(),
  }),
  details: deliverySchema,
  status: z.enum(["held", "sold", "released"]),
  fulfilment_status: z.enum(["unfulfilled", "preparing", "shipped"]),
  tracking: z.string().nullable(),
  revision: z.number().int().positive(),
}));
const notices: Record<string, string> = {
  saved: "Sandbox fulfilment saved.",
  invalid: "Check the test order status and tracking details. A shipped test order requires tracking.",
  conflict: "The test order changed. Review it and try again.",
  "reconcile-invalid": "The sandbox order could not be found.",
  "reconcile-settled": "The sandbox order has a confirmed final status. Review it below.",
  "reconcile-missing": "The Stripe test session reference is missing. Stock remains held for manual review.",
  "reconcile-pending": "Stripe has not confirmed a final outcome. Test stock remains held.",
  "reconcile-unavailable": "Stripe could not be reached. Test stock remains held; retry the status check.",
  "refund-invalid": "Check the test refund amount and order. The amount cannot exceed the remaining test total.",
  "refund-conflict": "Resolve the existing sandbox refund before starting another.",
  "refund-succeeded": "Stripe confirmed the sandbox refund. Stock has not been changed.",
  "refund-failed": "Stripe reports the sandbox refund failed or was canceled. Stock has not been changed.",
  "refund-pending": "The sandbox refund is pending. Check its status before starting another.",
  "refund-unknown": "The sandbox refund could not be confirmed. Retry the same request; do not start another.",
  "refund-review": "This sandbox refund needs manual review before any further attempt.",
};

export default async function SandboxOrdersPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireBusinessAdministrator();
  if (!stripeTestCheckoutEnabled()) notFound();
  const { data, error } = await createPublishingClient().rpc("list_experimental_stripe_deliveries");
  if (error) {
    console.error("Unable to load sandbox orders:", error.code);
    throw new Error("Unable to load sandbox orders.");
  }
  const orders = ordersSchema.parse(data);
  const refundResult = await createPublishingClient().rpc("list_experimental_stripe_refunds", {
    p_order_ids: orders.map((order) => order.id),
  });
  if (refundResult.error) {
    console.error("Unable to load sandbox refunds:", refundResult.error.code);
    throw new Error("Unable to load sandbox refunds.");
  }
  const refunds = stripeTestRefundListSchema.parse(refundResult.data);
  const { notice } = await searchParams;
  const message = typeof notice === "string" && Object.hasOwn(notices, notice) ? notices[notice] : undefined;
  return <ManageShell active="/manage/test-orders"><section className="gallery-section gallery-account">
    <p className="gallery-eyebrow">THE ARCHIV CO. / LOCAL TEST</p>
    <h1>Sandbox <em>orders.</em></h1>
    <p>Fictional test data only. This is not a production order or fulfilment system.</p>
    <p>Showing up to 100 recent sandbox orders with delivery details. Earlier test orders may not have them.</p>
    {stripeTestTaxEnabled() && <SandboxTaxCalculator />}
    {message && <p className="account-notice" role="status">{message}</p>}
    {orders.length === 0 ? <p>No sandbox orders with delivery details yet.</p> :
      <div className="inventory-list">{orders.map(({ id, snapshot, details, status, fulfilment_status, tracking, revision }) => {
        const orderRefunds = refunds.filter((refund) => refund.orderId === id);
        const unresolved = orderRefunds.some((refund) => refund.status === "requested" || refund.status === "pending");
        const allocated = orderRefunds.reduce((sum, refund) =>
          sum + (["requested", "pending", "succeeded"].includes(refund.status) ? refund.amount : 0), 0);
        const remaining = Number(snapshot.total) - allocated;
        return <article key={id}>
        <h2>Test order {id}</h2>
        <p>Payment and stock status: {status}</p>
        {status === "held" && <form action={reconcileTestOrder}>
          <input type="hidden" name="id" value={id} />
          <button className="account-button" type="submit">CHECK STRIPE TEST STATUS</button>
        </form>}
        <ul>{snapshot.lines.map((line) => <li key={`${line.artworkId}:${line.variant}`}>
          {line.title} — quantity {line.quantity}
        </li>)}</ul>
        <p>{snapshot.taxCountry && status === "held" ? "Test subtotal before tax" : "Test total"}: {formatBasketTotal(BigInt(snapshot.total))}</p>
        {snapshot.tax !== undefined && <p>Test tax included in total: {formatBasketTotal(BigInt(snapshot.tax))}</p>}
        <h3>Fictional delivery details</h3>
        <p>{details.name}<br />{details.address}{details.address2 && <><br />{details.address2}</>}<br />
          {details.city}<br />{details.postcode}<br />{details.country}</p>
        <p>{details.email}</p>
        <p>Test fulfilment: {fulfilment_status}</p>
        {status === "sold" && <form action={saveTestFulfilment}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={revision} />
          <label>Test fulfilment status
            <select name="status" defaultValue={fulfilment_status === "shipped" ? "shipped" : "preparing"}>
              {fulfilment_status !== "shipped" && <option value="preparing">Preparing</option>}
              <option value="shipped">Shipped</option>
            </select>
          </label>
          <label>Fictional tracking reference <input name="tracking" defaultValue={tracking ?? ""} maxLength={200} /></label>
          <button className="account-button" type="submit">SAVE TEST FULFILMENT</button>
        </form>}
        {status === "sold" && <section>
          <h3>Sandbox refunds</h3>
          <p>Test payments only. Refunds do not change stock; review stock separately.</p>
          {orderRefunds.map((refund) => <div key={refund.id}>
            <p>{formatBasketTotal(BigInt(refund.amount))} — {refund.status}</p>
            {(refund.status === "requested" || refund.status === "pending") && <form action={saveTestRefund}>
              <input type="hidden" name="id" value={refund.id} />
              <input type="hidden" name="orderId" value={id} />
              <input type="hidden" name="amount" value={formatPounds(refund.amount)} />
              <button className="account-button" type="submit">CHECK OR RETRY TEST REFUND</button>
            </form>}
          </div>)}
          {!unresolved && remaining > 0 && <form action={saveTestRefund}>
            <input type="hidden" name="id" value={randomUUID()} />
            <input type="hidden" name="orderId" value={id} />
            <label>Test refund amount in GBP
              <input name="amount" inputMode="decimal" defaultValue={formatPounds(remaining)} required />
            </label>
            <button className="account-button" type="submit">REFUND TEST PAYMENT</button>
          </form>}
          {!unresolved && remaining === 0 && <p>The recorded test total has been refunded.</p>}
        </section>}
      </article>;
      })}</div>}
  </section></ManageShell>;
}
