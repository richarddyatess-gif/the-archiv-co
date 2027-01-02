"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { z } from "zod";
import {
  cancelCommerceTestOrder, checkCommerceTestOrder, listCommerceTestOrders,
  openCommerceTestOrder, reserveCommerceTestOrder,
} from "@/app/checkout/commerce-test-actions";
import type { CommerceCustomerSummary } from "@/lib/checkout/commerce-test-customer";
import type { quoteInputSchema, reviewedQuoteSchema } from "@/lib/checkout/quote";
import { formatBasketTotal } from "@/lib/basket";

type Request = z.infer<typeof quoteInputSchema> & { reviewedQuote: z.infer<typeof reviewedQuoteSchema> };

export function CheckoutCommerceTest({ customerId, request }: { customerId: string | null; request: Request | null }) {
  const router = useRouter();
  const [orders, setOrders] = useState<CommerceCustomerSummary[]>([]);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    if (!customerId) return;
    setOrders(await listCommerceTestOrders(customerId));
  }, [customerId]);

  useEffect(() => {
    let active = true;
    const user = customerId;
    if (!user) {
      return () => { active = false; };
    }
    async function load(userId: string) {
      try {
        const found = await listCommerceTestOrders(userId);
        if (active) setOrders(found);
      } catch (reason) {
        console.error("Unable to load sandbox commerce orders:", reason);
        if (active) setError("Unable to load your test orders. Reload checkout and try again.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load(user);
    return () => { active = false; };
  }, [customerId]);

  async function reserve() {
    if (!customerId || !request || request.region !== "uk" || pending) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await reserveCommerceTestOrder({ ...request, id: crypto.randomUUID(), expectedUser: customerId });
      if (result.error !== undefined) setError(result.error);
      else setMessage("Test stock is held. Open the order below to continue to Stripe.");
      await refresh();
      router.refresh();
    } catch (reason) {
      console.error("Unable to reserve sandbox commerce order:", reason);
      setError("The reservation could not be confirmed. Refresh your test orders before trying again.");
    } finally {
      setPending(false);
    }
  }

  async function handleOrder(id: string, action: "open" | "check" | "cancel") {
    if (!customerId || pending) return;
    if (action === "cancel" && !window.confirm("Cancel this sandbox checkout? A started session must be confirmed by Stripe before stock is released.")) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (action === "open") {
        const result = await openCommerceTestOrder(customerId, id);
        if (result.error !== undefined) setError(result.error);
        else {
          window.location.assign(result.url);
          return;
        }
      } else {
        const result = action === "check"
          ? await checkCommerceTestOrder(customerId, id)
          : await cancelCommerceTestOrder(customerId, id);
        if (result.error !== undefined) setError(result.error);
        else setMessage(result.status === "paid" ? "Stripe confirmed the test payment."
          : result.status === "released" ? "The test hold was released."
          : "Stripe has not confirmed a final outcome. Test stock remains held.");
      }
      await refresh();
      router.refresh();
    } catch (reason) {
      console.error("Unable to update sandbox commerce order:", reason);
      setError("The test order could not be confirmed. Stock remains held until its status is verified.");
    } finally {
      setPending(false);
    }
  }

  if (!customerId) return <section aria-label="Account sandbox commerce">
    <h3>Account sandbox commerce</h3>
    <p><Link className="account-text-link" href="/account">Sign in</Link> to use this separate local test.</p>
  </section>;

  return <section aria-label="Account sandbox commerce">
    <h3>Account sandbox commerce</h3>
    <p>Separate experimental stock and Stripe test payments only. UK delivery, fictional details and zero tax only.
      One held test order per account; existing checkout tests are unaffected.</p>
    {error && <p className="checkout-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {loading && <p>Loading your account test orders…</p>}
    <button className="account-button" type="button" disabled={loading || pending || !request || request.region !== "uk" || orders.some((order) => order.status === "held")}
      onClick={() => void reserve()}>RESERVE UK TEST ORDER</button>
    <button className="account-button" type="button" disabled={pending || loading} onClick={() => {
      setPending(true);
      setError("");
      void refresh().then(() => router.refresh()).catch((reason) => {
        console.error("Unable to refresh sandbox commerce orders:", reason);
        setError("Unable to refresh your test orders.");
      }).finally(() => setPending(false));
    }}>REFRESH TEST ORDERS</button>
    <p>Showing up to 50 orders, with held orders first. Returning from Stripe does not confirm payment.</p>
    {orders.map((order) => <div key={order.id}>
      <p>Test order {order.id}<br />
        <strong>{order.status === "paid" ? "Payment confirmed" : order.status === "released" ? "Hold released" : "Held"}</strong>
        {" · "}{formatBasketTotal(BigInt(order.total))}
      </p>
      {order.status === "held" && <>
        <button className="account-button" type="button" disabled={pending} onClick={() => void handleOrder(order.id, "open")}>OPEN OR RETRY STRIPE TEST</button>
        <button className="account-button" type="button" disabled={pending} onClick={() => void handleOrder(order.id, "check")}>CHECK TEST PAYMENT</button>
        <button className="account-button" type="button" disabled={pending} onClick={() => void handleOrder(order.id, "cancel")}>CANCEL STRIPE TEST</button>
      </>}
    </div>)}
  </section>;
}
