"use client";

import { useActionState } from "react";
import { calculateSandboxTax } from "@/app/manage/test-orders/tax-actions";
import { formatPounds } from "@/lib/money";

export function SandboxTaxCalculator() {
  const [result, action, pending] = useActionState(calculateSandboxTax, { error: "", calculation: null });
  return <section>
    <h2>Sandbox tax calculation</h2>
    <p>Fictional details only. Sales tax is added to the test price; import duties are paid by the customer.
      This calculation is separate from checkout and does not charge or record tax.</p>
    <p>Use a Stripe test product tax code and configure sandbox registrations first. A zero result does not confirm tax compliance.</p>
    <form action={action} autoComplete="off">
      <label>Country code (two letters) <input name="country" minLength={2} maxLength={2} required /></label>
      <label>Fictional address <input name="line1" maxLength={200} required /></label>
      <label>Fictional city <input name="city" maxLength={100} required /></label>
      <label>State or province, if required <input name="state" maxLength={100} /></label>
      <label>Fictional postcode or ZIP <input name="postcode" maxLength={32} required /></label>
      <label>Stripe product tax code <input name="productTaxCode" placeholder="txcd_00000000" required /></label>
      <label>Test product price in GBP <input name="productAmount" inputMode="decimal" required /></label>
      <label>Test shipping price in GBP <input name="shippingAmount" inputMode="decimal" defaultValue="0.00" required /></label>
      <button className="account-button" disabled={pending} type="submit">{pending ? "CALCULATING…" : "CALCULATE TEST TAX"}</button>
    </form>
    {result.error && <p className="checkout-error" role="alert">{result.error}</p>}
    {result.calculation && <div role="status">
      <p>Test product: £{formatPounds(result.calculation.subtotal)}</p>
      <p>Test shipping: £{formatPounds(result.calculation.shipping)}</p>
      <p>Test sales tax: £{formatPounds(result.calculation.tax)}</p>
      <p>Test total: £{formatPounds(result.calculation.total)}</p>
    </div>}
  </section>;
}
