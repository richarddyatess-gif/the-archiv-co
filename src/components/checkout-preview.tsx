"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import type { z } from "zod";
import { reviewCheckout } from "@/app/checkout/actions";
import { useBasket } from "@/components/basket";
import { CheckoutTestOrder } from "@/components/checkout-test-order";
import { CheckoutStripeTest } from "@/components/checkout-stripe-test";
import { CheckoutCommerceTest } from "@/components/checkout-commerce-test";
import { basketOption, formatBasketTotal } from "@/lib/basket";
import { deliverySchema } from "@/lib/checkout/delivery";
import type { ShippingOption } from "@/lib/checkout/quote";
import { formatPounds } from "@/lib/money";

type Quote = Awaited<ReturnType<typeof reviewCheckout>>;

export function CheckoutPreview({ rates, testOrdersEnabled, stripeTestEnabled, stripeAutoTaxEnabled, commerceTestEnabled, customerId }: {
  rates: ShippingOption[]; testOrdersEnabled: boolean; stripeTestEnabled: boolean; stripeAutoTaxEnabled: boolean;
  commerceTestEnabled: boolean; customerId: string | null;
}) {
  const { items, products, ready, error: basketError } = useBasket();
  const [region, setRegion] = useState<"uk" | "international">("uk");
  const [shippingId, setShippingId] = useState("");
  const [result, setResult] = useState<{ quote: Quote; signature: string; delivery: z.infer<typeof deliverySchema> } | null>(null);
  const [requestError, setRequestError] = useState("");
  const [pending, setPending] = useState(false);
  const formRevision = useRef(0);
  const options = rates.filter((rate) => rate.region === region);
  const stock = items.map((item) => {
    const product = products.find((entry) => entry.artwork_id === item.artwork_id);
    const option = product && basketOption(product, item.variant);
    return option ? { price: option.price, stock: option.stock } : null;
  });
  const signature = JSON.stringify({ items, region, shippingId, stock });
  const quote = result?.signature === signature ? result.quote : null;
  const reviewedRequest = quote && !("error" in quote) && result ? {
    items, region, shippingId,
    reviewedQuote: {
      lines: quote.lines.map(({ artworkId, variant, title, quantity, unitPrice }) => ({ artworkId, variant, title, quantity, unitPrice })),
      shippingName: quote.shipping.name, shippingPrice: quote.shipping.price,
      subtotal: quote.subtotal, total: quote.total,
    },
  } : null;
  const stripeRequest = reviewedRequest && result ? {
    ...reviewedRequest, delivery: result.delivery,
    ...(stripeAutoTaxEnabled ? { taxCountry: result.delivery.countryCode } : {}),
  } : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || !items.length || pending) return;
    const form = new FormData(event.currentTarget);
    const delivery = deliverySchema.safeParse({
      email: form.get("email"), name: form.get("name"), address: form.get("address"),
      address2: form.get("address2"), city: form.get("city"), postcode: form.get("postcode"),
      country: region === "uk" ? "United Kingdom" : form.get("country"),
      ...(stripeAutoTaxEnabled ? { countryCode: region === "uk" ? "GB" : String(form.get("countryCode") ?? "").trim().toUpperCase() } : {}),
    });
    if (!delivery.success || (stripeAutoTaxEnabled && region === "international" && delivery.data.countryCode === "GB")) {
      setRequestError("Check your fictional contact and delivery details.");
      return;
    }
    setPending(true);
    setRequestError("");
    try {
      const currentSignature = signature;
      const currentRevision = formRevision.current;
      const reviewed = await reviewCheckout({ items, region, shippingId });
      if (currentRevision === formRevision.current) {
        setResult({ quote: reviewed, signature: currentSignature, delivery: delivery.data });
      }
    } catch (reason) {
      console.error("Checkout preview failed:", reason);
      setRequestError("We couldn't review your delivery options. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <section className="gallery-section checkout-preview">
    <p className="gallery-eyebrow">THE ARCHIV CO. / LOCAL TEST</p>
    <h1>Delivery <em>details.</em></h1>
    <p className="account-notice">{testOrdersEnabled
      ? "Local test only. Use fictional details. Test orders and stock holds are simulated; no real payment is taken."
      : "Preview only. Use fictional details. No order, payment or stock reservation will be created."}</p>
    <p>{testOrdersEnabled
      ? stripeTestEnabled
        ? "Fictional delivery details are saved locally only when starting a Stripe test order. The review uses local test stock and published prices."
        : "Delivery details stay in this browser and are not submitted. The review uses local test stock and published prices."
      : "Delivery details stay in this browser and are not submitted. The preview checks published catalogue prices and quantities, not live stock."}</p>
    {basketError && <p className="checkout-error" role="alert">{basketError}</p>}
    {ready && !items.length && <p>Your basket is empty. <Link className="account-text-link" href="/shop">Explore the collection</Link>.</p>}
    {!ready && !basketError && <p>Loading your basket…</p>}
    <div className="checkout-layout">
      <form className="checkout-form" onSubmit={submit} onChange={() => { formRevision.current++; setResult(null); }} autoComplete="off">
        <h2>Contact and delivery</h2>
        <label>Email <input type="email" name="email" required maxLength={254} /></label>
        <label>Full name <input name="name" required maxLength={120} /></label>
        <label>Address <input name="address" required maxLength={200} /></label>
        <label>Address line 2 <input name="address2" maxLength={200} /></label>
        <div className="checkout-fields">
          <label>Town or city <input name="city" required maxLength={100} /></label>
          <label>Postcode or ZIP code <input name="postcode" required maxLength={32} /></label>
        </div>
        <label>Destination
          <select value={region} onChange={(event) => {
            setRegion(event.target.value === "international" ? "international" : "uk");
            setShippingId("");
          }}>
            <option value="uk">United Kingdom</option>
            <option value="international">International</option>
          </select>
        </label>
        {region === "international" && <label>Country <input name="country" required maxLength={100} /></label>}
        {region === "international" && stripeAutoTaxEnabled &&
          <label>Country code (two letters) <input name="countryCode" required minLength={2} maxLength={2} /></label>}
        <label>Delivery option
          <select value={shippingId} required onChange={(event) => setShippingId(event.target.value)}>
            <option value="">Choose a delivery option</option>
            {options.map((rate) => <option key={rate.id} value={rate.id}>{rate.name} — £{formatPounds(rate.price_pence)}</option>)}
          </select>
        </label>
        {options.length === 0 && <p>No delivery options are configured for this destination in the local test database.</p>}
        <button className="account-button" disabled={!ready || !items.length || pending || !options.length} type="submit">
          {pending ? "REVIEWING…" : "REVIEW TEST TOTAL"}
        </button>
      </form>
      <aside className="checkout-review" aria-live="polite">
        <h2>Your order preview</h2>
        {requestError && <p className="checkout-error" role="alert">{requestError}</p>}
        {quote && "error" in quote && <p className="checkout-error" role="alert">{quote.error}</p>}
        {quote && !("error" in quote) ? <>
          <ul>{quote.lines.map((line, index) => <li key={`${line.title}:${line.option}:${index}`}>
            <div><strong>{line.title}</strong>{line.option && <p>{line.option}</p>}<p>Quantity {line.quantity}</p></div>
            <span>{formatBasketTotal(BigInt(line.unitPrice) * BigInt(line.quantity))}</span>
          </li>)}</ul>
          <div className="checkout-total"><span>Subtotal</span><strong>{formatBasketTotal(BigInt(quote.subtotal))}</strong></div>
          <div className="checkout-total"><span>{quote.shipping.name}</span><strong>£{formatPounds(quote.shipping.price)}</strong></div>
          <div className="checkout-total checkout-grand-total"><span>{stripeAutoTaxEnabled ? "Test subtotal before tax" : "Test total"}</span><strong>{formatBasketTotal(BigInt(quote.total))}</strong></div>
          <p>Not a final price. {stripeAutoTaxEnabled
            ? "Enter the fictional delivery address again on Stripe to see the final test total including tax."
            : "Tax and international duties are not calculated."} {stripeTestEnabled
            ? "Only Stripe sandbox payments are available."
            : "Payment is not available."}</p>
          {region === "international" && <p>In this test, the customer would pay import duties on delivery.</p>}
        </> : <p>Enter fictional delivery details and choose an option to review a test total.</p>}
        {testOrdersEnabled && <CheckoutTestOrder request={reviewedRequest} />}
        {stripeTestEnabled && <CheckoutStripeTest request={stripeRequest} autoTaxEnabled={stripeAutoTaxEnabled} />}
        {commerceTestEnabled && <CheckoutCommerceTest key={customerId ?? "guest"} customerId={customerId} request={reviewedRequest} />}
      </aside>
    </div>
  </section>;
}
