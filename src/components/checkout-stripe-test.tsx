"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { cancelStripeTestCheckout, getStripeTestOrder, reconcileStripeTestOrder, startStripeTestCheckout } from "@/app/checkout/stripe-test-actions";
import { quoteInputSchema, reviewedQuoteSchema } from "@/lib/checkout/quote";
import { deliverySchema } from "@/lib/checkout/delivery";
import type { StripeTestOrder } from "@/lib/checkout/stripe-test-order";

const storageKey = "archiv-local-stripe-test-order";
const storedSchema = quoteInputSchema.extend({
  id: z.string().uuid(), reviewedQuote: reviewedQuoteSchema, delivery: deliverySchema.optional(),
  taxCountry: z.string().regex(/^[A-Z]{2}$/).optional(),
});
type Request = z.infer<typeof storedSchema>;

export function CheckoutStripeTest({ request, autoTaxEnabled }: { request: Omit<Request, "id"> | null; autoTaxEnabled: boolean }) {
  const [saved, setSaved] = useState<Request | null>(null);
  const [order, setOrder] = useState<StripeTestOrder | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(true);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const raw = sessionStorage.getItem(storageKey);
        if (!raw) return;
        const parsed = storedSchema.safeParse(JSON.parse(raw));
        if (!parsed.success) {
          if (active) { setInvalid(true); setError("The saved Stripe test reference is invalid."); }
          return;
        }
        if (active) setSaved(parsed.data);
        const result = await getStripeTestOrder(parsed.data.id);
        if (!active) return;
        if (result.error !== undefined) setError(result.error);
        else setOrder(result.order);
      } catch (reason) {
        console.error("Unable to restore the Stripe test order:", reason);
        if (active) {
          setInvalid(true);
          setError("Unable to restore the Stripe test order. Please retry or remove the reference.");
        }
      } finally {
        if (active) setPending(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  async function start(candidate: Request) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(candidate));
      setSaved(candidate);
      const result = await startStripeTestCheckout(candidate);
      if (result.error !== undefined) setError(result.error);
      else window.location.assign(result.url);
    } catch (reason) {
      console.error("Unable to start Stripe test checkout:", reason);
      setError("Unable to start Stripe test checkout. Retry the same test order.");
    } finally {
      setPending(false);
    }
  }

  function clearReference() {
    if ((!order || order.holdStatus === "held") &&
      !window.confirm("Remove this reference? Test stock may remain held until the payment is reconciled.")) return;
    try {
      sessionStorage.removeItem(storageKey);
      setSaved(null);
      setOrder(null);
      setInvalid(false);
      setError("");
      setMessage("");
    } catch (reason) {
      console.error("Unable to remove the Stripe test reference:", reason);
      setError("Unable to remove the test reference from this browser.");
    }
  }

  async function cancel() {
    if (!saved) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await cancelStripeTestCheckout(saved.id);
      if (result.error !== undefined) setError(result.error);
      else {
        const refreshed = await getStripeTestOrder(saved.id);
        if (refreshed.error !== undefined) setError(refreshed.error);
        else setOrder(refreshed.order);
      }
    } catch (reason) {
      console.error("Unable to cancel Stripe test checkout:", reason);
      setError("Unable to cancel the test checkout. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function checkStatus() {
    if (!saved) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await reconcileStripeTestOrder(saved.id);
      if (result.error !== undefined) setError(result.error);
      else {
        setOrder(result.order);
        if ("message" in result) setMessage(result.message);
      }
    } catch (reason) {
      console.error("Unable to check Stripe test status:", reason);
      setError("Unable to confirm the test payment or stock status. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <section aria-label="Stripe sandbox checkout">
    <h3>Stripe sandbox checkout</h3>
    <p>Test mode only. No real money is taken. Use fictional details and Stripe test cards. {autoTaxEnabled
      ? "Stripe will calculate tax and display the final test total before payment."
      : "Tax is not calculated."}</p>
    {error && <p className="checkout-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {pending && <p>Checking the test order…</p>}
    {order && <p>Test status: <strong>{order.holdStatus === "sold" ? "Test payment confirmed" :
      order.holdStatus === "released" ? "Test hold released" : "Awaiting payment or confirmation"}</strong></p>}
    {saved && (!order || order.holdStatus === "held") &&
      <>
        <button className="account-button" type="button" disabled={pending} onClick={() => void start(saved)}>OPEN OR RETRY STRIPE TEST</button>
        <button className="account-button" type="button" disabled={pending} onClick={() => void checkStatus()}>CHECK TEST PAYMENT STATUS</button>
        <button className="account-button" type="button" disabled={pending} onClick={() => void cancel()}>CANCEL STRIPE TEST</button>
      </>}
    {(saved || invalid) && <button className="account-button" type="button" disabled={pending} onClick={clearReference}>
      {order && order.holdStatus !== "held" ? "START ANOTHER STRIPE TEST" : "REMOVE TEST REFERENCE"}
    </button>}
    {!saved && !invalid && <button className="account-button" type="button" disabled={pending || !request}
      onClick={() => { if (request) void start({ ...request, id: crypto.randomUUID() }); }}>PAY WITH STRIPE TEST</button>}
    <p>Returning from Stripe does not confirm payment. A signed notification or a manual status check must verify the test payment.</p>
  </section>;
}
