"use server";

import Stripe from "stripe";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createPublishingClient } from "@/lib/artwork/publication";
import { requireBusinessAdministrator } from "@/lib/auth/admin";
import { stripeTestCheckoutEnabled } from "@/lib/checkout/stripe-config";
import { stripeTestClient, stripeTestOrderSchema, stripeTestOutcome, stripeTestSettlement } from "@/lib/checkout/stripe-test-order";
import { stripeTestRefundSchema } from "@/lib/checkout/stripe-test-refund";
import { parsePounds } from "@/lib/money";

export async function reconcileTestOrder(form: FormData) {
  await requireBusinessAdministrator();
  if (!stripeTestCheckoutEnabled()) notFound();
  const parsed = z.string().uuid().safeParse(form.get("id"));
  if (!parsed.success) redirect("/manage/test-orders?notice=reconcile-invalid");

  const client = createPublishingClient();
  const { data, error } = await client.rpc("get_experimental_stripe_admin_order", { p_order_id: parsed.data });
  if (error) {
    if (error.code === "42501") redirect("/manage/test-orders?notice=reconcile-invalid");
    console.error("Unable to load sandbox order for reconciliation:", error.code);
    throw new Error("Unable to load sandbox order for reconciliation.");
  }
  const order = stripeTestOrderSchema.parse(data);
  if (order.holdStatus !== "held") redirect("/manage/test-orders?notice=reconcile-settled");
  if (!order.sessionId) redirect("/manage/test-orders?notice=reconcile-missing");

  let notice = "reconcile-pending";
  try {
    const session = await stripeTestClient().checkout.sessions.retrieve(order.sessionId);
    const settlement = stripeTestSettlement(session, order);
    if (settlement) {
      const settled = await client.rpc(settlement.name, settlement.args);
      if (settled.error) {
        console.error("Unable to reconcile sandbox order:", settled.error.code);
        throw new Error("Unable to reconcile sandbox order.");
      }
      revalidatePath("/", "layout");
      notice = "reconcile-settled";
    }
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to retrieve sandbox session for reconciliation.");
    notice = "reconcile-unavailable";
  }
  redirect(`/manage/test-orders?notice=${notice}`);
}

export async function saveTestFulfilment(form: FormData) {
  await requireBusinessAdministrator();
  if (!stripeTestCheckoutEnabled()) notFound();
  const parsed = z.object({
    id: z.string().uuid(),
    status: z.enum(["preparing", "shipped"]),
    tracking: z.string().trim().max(200).refine((value) => !/[\u0000-\u001f\u007f]/.test(value)),
    revision: z.string().regex(/^[1-9]\d{0,8}$/).transform(Number),
  }).safeParse({
    id: form.get("id"), status: form.get("status"), tracking: form.get("tracking"), revision: form.get("revision"),
  });
  if (!parsed.success || (parsed.data.status === "shipped" && !parsed.data.tracking)) {
    redirect("/manage/test-orders?notice=invalid");
  }
  const { error } = await createPublishingClient().rpc("update_experimental_stripe_fulfilment", {
    p_order_id: parsed.data.id, p_status: parsed.data.status,
    p_tracking: parsed.data.tracking || null, p_expected_revision: parsed.data.revision,
  });
  if (error) {
    if (error.code === "40001") redirect("/manage/test-orders?notice=conflict");
    if (error.code === "22023") redirect("/manage/test-orders?notice=invalid");
    console.error("Unable to update sandbox fulfilment:", error.code);
    throw new Error("Unable to update sandbox fulfilment.");
  }
  redirect("/manage/test-orders?notice=saved");
}

export async function saveTestRefund(form: FormData) {
  await requireBusinessAdministrator();
  if (!stripeTestCheckoutEnabled()) notFound();
  const parsed = z.object({
    id: z.string().uuid(), orderId: z.string().uuid(), amount: z.string(),
  }).safeParse({ id: form.get("id"), orderId: form.get("orderId"), amount: form.get("amount") });
  if (!parsed.success) redirect("/manage/test-orders?notice=refund-invalid");
  const amount = parsePounds(parsed.data.amount);
  if (amount === null) redirect("/manage/test-orders?notice=refund-invalid");

  const client = createPublishingClient();
  const reserved = await client.rpc("reserve_experimental_stripe_refund", {
    p_id: parsed.data.id, p_order_id: parsed.data.orderId, p_amount: amount,
  });
  if (reserved.error) {
    if (reserved.error.code === "22023") redirect("/manage/test-orders?notice=refund-invalid");
    if (reserved.error.code === "40001") redirect("/manage/test-orders?notice=refund-conflict");
    console.error("Unable to reserve sandbox refund:", reserved.error.code);
    throw new Error("Unable to reserve sandbox refund.");
  }
  const request = stripeTestRefundSchema.parse(reserved.data);
  if (request.status === "succeeded") redirect("/manage/test-orders?notice=refund-succeeded");
  if (request.status === "failed" || request.status === "canceled") redirect("/manage/test-orders?notice=refund-failed");
  if (!request.order.sessionId || request.order.holdStatus !== "sold") throw new Error("Invalid sandbox refund order.");

  let notice = "refund-pending";
  try {
    const stripe = stripeTestClient();
    const session = await stripe.checkout.sessions.retrieve(request.order.sessionId);
    if (stripeTestOutcome(session, request.order) !== "sold") throw new Error("Sandbox payment is not confirmed.");
    const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
    if (!paymentIntent || !/^pi_[a-zA-Z0-9]+$/.test(paymentIntent)) throw new Error("Sandbox payment reference is missing.");

    if (!request.refundId && (Date.now() < (request.createdAt - 60) * 1000 ||
      Date.now() >= (request.createdAt + 20 * 60 * 60) * 1000)) {
      redirect("/manage/test-orders?notice=refund-review");
    }
    const refund = request.refundId
      ? await stripe.refunds.retrieve(request.refundId)
      : await stripe.refunds.create({
        payment_intent: paymentIntent, amount: request.amount,
        metadata: { archiv_test_order: request.orderId, archiv_test_refund: request.id },
      }, { idempotencyKey: `archiv-local-refund-${request.id}` });
    const refundPayment = typeof refund.payment_intent === "string" ? refund.payment_intent : refund.payment_intent?.id;
    if (!/^re_[a-zA-Z0-9]+$/.test(refund.id) || refundPayment !== paymentIntent ||
      refund.amount !== request.amount || refund.currency !== "gbp" ||
      refund.metadata?.archiv_test_order !== request.orderId || refund.metadata?.archiv_test_refund !== request.id) {
      throw new Error("Sandbox refund did not match the reserved request.");
    }
    const status = refund.status === "requires_action" ? "pending" : refund.status;
    if (status !== "pending" && status !== "succeeded" && status !== "failed" && status !== "canceled") {
      throw new Error("Sandbox refund has an unknown status.");
    }
    const updated = await client.rpc("update_experimental_stripe_refund", {
      p_id: request.id, p_refund_id: refund.id, p_status: status,
    });
    if (updated.error) {
      console.error("Unable to record sandbox refund:", updated.error.code);
      throw new Error("Unable to record sandbox refund.");
    }
    notice = status === "succeeded" ? "refund-succeeded" :
      status === "failed" || status === "canceled" ? "refund-failed" : "refund-pending";
  } catch (reason) {
    if (!(reason instanceof Stripe.errors.StripeError)) throw reason;
    console.error("Unable to confirm sandbox refund with Stripe.");
    notice = "refund-unknown";
  }
  redirect(`/manage/test-orders?notice=${notice}`);
}
