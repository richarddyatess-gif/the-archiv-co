"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { createTestOrder, getTestOrder, settleTestOrder } from "@/app/checkout/test-order-actions";
import { basketVariantLabel, formatBasketTotal } from "@/lib/basket";
import { quoteInputSchema, reviewedQuoteSchema } from "@/lib/checkout/quote";
import type { TestOrder } from "@/lib/checkout/test-order";

const storageKey = "archiv-local-test-order";
const storedSchema = quoteInputSchema.extend({ id: z.string().uuid(), reviewedQuote: reviewedQuoteSchema.optional() });
type StoredRequest = z.infer<typeof storedSchema>;
type TestRequest = StoredRequest & { reviewedQuote: z.infer<typeof reviewedQuoteSchema> };

export function CheckoutTestOrder({ request }: { request: Omit<TestRequest, "id"> | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState<StoredRequest | null>(null);
  const [order, setOrder] = useState<TestOrder | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(true);
  const [invalidStorage, setInvalidStorage] = useState(false);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const raw = sessionStorage.getItem(storageKey);
        if (!raw) return;
        const parsed = storedSchema.safeParse(JSON.parse(raw));
        if (!parsed.success) {
          if (active) {
            setInvalidStorage(true);
            setError("The saved test reference is invalid. Remove it to start again.");
          }
          return;
        }
        if (active) setSaved(parsed.data);
        const result = await getTestOrder(parsed.data.id);
        if (!active) return;
        if (result.error !== undefined) setError(result.error);
        else setOrder(result.order);
      } catch (reason) {
        console.error("Unable to restore the local test order:", reason);
        if (active) {
          setInvalidStorage(true);
          setError("Unable to restore the test order. Check that session storage is available.");
        }
      } finally {
        if (active) setPending(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  async function submit(candidate: TestRequest) {
    setPending(true);
    setError("");
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(candidate));
      setSaved(candidate);
      const result = await createTestOrder(candidate);
      if (result.error !== undefined) setError(result.error);
      else {
        setOrder(result.order);
        router.refresh();
      }
    } catch (reason) {
      console.error("Unable to create the local test order:", reason);
      setError("Unable to create the test order. Check your connection and session storage, then retry.");
    } finally {
      setPending(false);
    }
  }

  async function settle(outcome: "released" | "sold") {
    if (!order) return;
    setPending(true);
    setError("");
    try {
      const result = await settleTestOrder({ id: order.id, outcome });
      if (result.error !== undefined) setError(result.error);
      else {
        setOrder(result.order);
        router.refresh();
      }
    } catch (reason) {
      console.error("Unable to settle the local test order:", reason);
      setError("Unable to update the test order. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function clearReference() {
    if (!order && saved && !window.confirm("Remove this reference? A test hold may remain in the local database.")) return;
    try {
      sessionStorage.removeItem(storageKey);
      setSaved(null);
      setOrder(null);
      setInvalidStorage(false);
      setError("");
    } catch (reason) {
      console.error("Unable to remove the local test order reference:", reason);
      setError("Unable to remove the test reference from this browser.");
    }
  }

  return <section aria-label="Local test order">
    <h3>Local test order</h3>
    <p>Simulation only: no payment is taken and no delivery details are sent.</p>
    {error && <p className="checkout-error" role="alert">{error}</p>}
    {pending && <p>Working on the test order…</p>}
    {order && <>
      <p>Test status: <strong>{order.status === "held" ? "Stock held" : order.status === "sold" ? "Simulated sale" : "Hold released"}</strong></p>
      <ul>{order.lines.map((line) => <li key={`${line.artworkId}:${line.variant}`}>
        <div><strong>{line.title}</strong>{basketVariantLabel(line.variant) && <p>{basketVariantLabel(line.variant)}</p>}<p>Quantity {line.quantity}</p></div>
        <span>{formatBasketTotal(BigInt(line.unitPrice) * BigInt(line.quantity))}</span>
      </li>)}</ul>
      <div className="checkout-total"><span>{order.shippingName}</span><strong>{formatBasketTotal(BigInt(order.shippingPrice))}</strong></div>
      <div className="checkout-total checkout-grand-total"><span>Test total</span><strong>{formatBasketTotal(BigInt(order.total))}</strong></div>
      {order.status === "held" ? <>
        <p>Test deadline: {new Date(order.expiresAt).toLocaleString("en-GB")}. Test holds are not released automatically.</p>
        <button className="account-button" type="button" disabled={pending} onClick={() => settle("released")}>RELEASE TEST HOLD</button>{" "}
        <button className="account-button" type="button" disabled={pending} onClick={() => settle("sold")}>SIMULATE SALE</button>
      </> : <button className="account-button" type="button" disabled={pending} onClick={clearReference}>START ANOTHER TEST</button>}
    </>}
    {!order && saved && <>
      {saved.reviewedQuote
        ? <button className="account-button" type="button" disabled={pending}
          onClick={() => { if (saved.reviewedQuote) void submit({ ...saved, reviewedQuote: saved.reviewedQuote }); }}>RETRY TEST ORDER</button>
        : <p>This older test reference cannot be retried without a new review.</p>}{" "}
      <button className="account-button" type="button" disabled={pending} onClick={clearReference}>REMOVE TEST REFERENCE</button>
    </>}
    {!order && !saved && invalidStorage &&
      <button className="account-button" type="button" disabled={pending} onClick={clearReference}>REMOVE TEST REFERENCE</button>}
    {!order && !saved && !invalidStorage && <>
      <p>Review the test total above before reserving local test stock.</p>
      <button className="account-button" type="button" disabled={pending || !request}
        onClick={() => { if (request) void submit({ ...request, id: crypto.randomUUID() }); }}>RESERVE TEST STOCK</button>
    </>}
  </section>;
}
