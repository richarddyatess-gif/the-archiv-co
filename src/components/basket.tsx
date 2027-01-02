"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { changeAccountBasket, loadAccountBasket, mergeAccountBasket } from "@/app/basket-actions";
import { basketItemsSchema, basketOption, formatBasketTotal, stockInBasket, type BasketItem, type BasketVariant } from "@/lib/basket";
import type { NativePublication } from "@/lib/artwork/publication";
import { formatPounds } from "@/lib/money";

const storageKey = "archiv-guest-basket-v1";
const guestSchema = z.object({ batchId: z.string().uuid(), items: basketItemsSchema, pendingUserId: z.string().uuid().optional() });

async function guestLock<T>(callback: () => Promise<T>): Promise<T> {
  if (!navigator.locks) throw new Error("This browser cannot safely synchronize a guest basket across tabs.");
  return navigator.locks.request(storageKey, callback);
}

function readGuest() {
  const raw = localStorage.getItem(storageKey);
  return raw ? guestSchema.parse(JSON.parse(raw)) : null;
}

type BasketContextValue = {
  items: BasketItem[];
  products: NativePublication[];
  ready: boolean;
  busy: boolean;
  error: string;
  checkoutPreview: boolean;
  update: (artworkId: string, variant: BasketVariant, quantity: number) => Promise<void>;
  show: () => void;
};
const BasketContext = createContext<BasketContextValue | null>(null);

export function useBasket() {
  const value = useContext(BasketContext);
  if (!value) throw new Error("Basket controls require a basket provider.");
  return value;
}

export function BasketProvider({ userId, products, checkoutPreview, children }: { userId: string | null; products: NativePublication[]; checkoutPreview: boolean; children: ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const initialize = useCallback(async () => {
    try {
      const loaded = await guestLock(async () => {
        const guest = readGuest();
        if (!userId) {
          if (guest?.pendingUserId) throw new Error("Please sign back into the account that started your basket transfer.");
          return guest?.items ?? [];
        }
        if (!guest?.items.length) return loadAccountBasket(userId);
        if (guest.pendingUserId && guest.pendingUserId !== userId) {
          throw new Error("Please sign back into the account that started your basket transfer.");
        }
        localStorage.setItem(storageKey, JSON.stringify({ ...guest, pendingUserId: userId }));
        const result = await mergeAccountBasket(userId, guest.batchId, guest.items);
        localStorage.removeItem(storageKey);
        return result;
      });
      setItems(loaded);
      setError("");
      setReady(true);
    } catch (reason) {
      console.error("Basket initialization failed:", reason);
      setReady(false);
      setError(reason instanceof Error && (reason.message.startsWith("Please sign back") || reason.message.startsWith("This browser"))
        ? reason.message : "We couldn't load or merge your basket. Your guest items remain on this device. Please try again.");
    }
  }, [userId]);

  useEffect(() => {
    void Promise.resolve().then(initialize);
    const changed = (event: StorageEvent) => {
      if (event.key === storageKey && !userId) void initialize();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [initialize, userId]);

  const update = async (artworkId: string, variant: BasketVariant, quantity: number) => {
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      const current = items.find((item) => item.artwork_id === artworkId && item.variant === variant)?.quantity ?? 0;
      if (userId) {
        setItems(await changeAccountBasket(userId, artworkId, variant, quantity, current));
      } else {
        const next = await guestLock(async () => {
          const guest = readGuest();
          if (guest?.pendingUserId) throw new Error("Basket transfer is in progress.");
          const currentItems = guest?.items ?? [];
          const previous = currentItems.find((item) => item.artwork_id === artworkId && item.variant === variant)?.quantity ?? 0;
          if (previous !== current) throw new Error("Your basket changed in another tab. Please reload.");
          const updated = currentItems.filter((item) => item.artwork_id !== artworkId || item.variant !== variant);
          if (quantity > 0) updated.push({ artwork_id: artworkId, variant, quantity });
          const parsed = basketItemsSchema.parse(updated);
          if (parsed.length) localStorage.setItem(storageKey, JSON.stringify({ batchId: crypto.randomUUID(), items: parsed }));
          else localStorage.removeItem(storageKey);
          return parsed;
        });
        setItems(next);
      }
    } catch (reason) {
      console.error("Basket update failed:", reason);
      setError("We couldn't update your basket. Reload the page and try again.");
    } finally {
      setBusy(false);
    }
  };

  return <BasketContext.Provider value={{ items, products, ready, busy, error, checkoutPreview, update, show: () => setOpen(true) }}>
    {children}
    <BasketDialog open={open} close={() => setOpen(false)} retry={initialize} />
  </BasketContext.Provider>;
}

export function BasketButton() {
  const { items, show } = useBasket();
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  return <button className="header-icon basket-trigger" type="button" onClick={show} aria-label={`Open basket${count ? `, ${count} ${count === 1 ? "item" : "items"}` : ""}`}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <path d="M4 9h16l-1.5 11h-13L4 9Z" /><path d="m8 9 4-6 4 6M9 13v4m6-4v4" />
    </svg>
    {count > 0 && <span className="basket-count" aria-hidden="true">{count}</span>}
  </button>;
}

function BasketDialog({ open, close, retry }: { open: boolean; close: () => void; retry: () => Promise<void> }) {
  const { items, products, ready, busy, error, checkoutPreview, update } = useBasket();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  const total = items.reduce((sum, item) => {
    const product = products.find((entry) => entry.artwork_id === item.artwork_id);
    const option = product && basketOption(product, item.variant);
    return option ? sum + BigInt(option.price) * BigInt(item.quantity) : sum;
  }, BigInt(0));
  const unavailable = items.some((item) => {
    const product = products.find((entry) => entry.artwork_id === item.artwork_id);
    const option = product && basketOption(product, item.variant);
    return !product || !option || stockInBasket(items, product, item.variant) > option.stock;
  });
  return <dialog ref={dialog} className="basket-dialog" aria-labelledby="basket-title" onClose={close}
    onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dialog.current?.close();
      }
    }}>
    {open && <div className="basket-panel">
      <div className="basket-heading"><div><p className="gallery-eyebrow">THE ARCHIV CO. / YOUR SELECTION</p><h2 id="basket-title">Your <em>basket.</em></h2></div>
        <button type="button" className="basket-close" onClick={() => dialog.current?.close()} aria-label="Close basket">×</button></div>
      {error && <div className="basket-message" role="alert">{error} {!ready && <button type="button" onClick={() => void retry()}>Try again</button>}</div>}
      {!ready ? !error && <p>Loading your basket…</p> : items.length === 0 ? <div className="basket-empty"><p>Your basket is empty.</p><Link className="gallery-link" href="/shop" onClick={() => dialog.current?.close()}>EXPLORE THE COLLECTION <span aria-hidden="true">↗</span></Link></div> :
        <ul className="basket-items">{items.map((item) => {
          const product = products.find((entry) => entry.artwork_id === item.artwork_id);
          const option = product && basketOption(product, item.variant);
          const short = product && option && stockInBasket(items, product, item.variant) > option.stock;
          return <li key={`${item.artwork_id}:${item.variant}`} className="basket-item">
            {product && <Link href={`/products/${product.artwork_id}`} aria-label={`View ${product.title}`} onClick={() => dialog.current?.close()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/catalog-images/${product.image_names[0]}`} alt="" /></Link>}
            <div className="basket-item-info">
              <strong>{product?.title ?? "Unavailable product"}</strong>
              {option?.label && <p>{option.label}</p>}
              {option && <p>£{formatPounds(option.price)} each</p>}
              {(!option || short) && <p className="basket-warning">{option ? `Only ${option.stock} available${option.stockKey === "product" ? "" : " across this edition"}.` : "This product or option is no longer available."}</p>}
              <div className="basket-quantity">
                <button type="button" disabled={busy} onClick={() => void update(item.artwork_id, item.variant, item.quantity - 1)} aria-label={`Decrease ${product?.title ?? "product"}${option?.label ? `, ${option.label}` : ""} quantity`}>−</button>
                <span aria-label={`Quantity ${item.quantity}`}>{item.quantity}</span>
                <button type="button" disabled={busy || !product || !option || stockInBasket(items, product, item.variant) >= option.stock} onClick={() => void update(item.artwork_id, item.variant, item.quantity + 1)} aria-label={`Increase ${product?.title ?? "product"}${option?.label ? `, ${option.label}` : ""} quantity`}>+</button>
                <button className="basket-remove" type="button" disabled={busy} onClick={() => void update(item.artwork_id, item.variant, 0)} aria-label={`Remove ${product?.title ?? "product"}${option?.label ? `, ${option.label}` : ""}`}>Remove</button>
              </div>
            </div>
          </li>;
        })}</ul>}
      {ready && items.length > 0 && <div className="basket-summary">
        <div><strong>Subtotal{unavailable ? " (priced items)" : ""}</strong><strong>{formatBasketTotal(total)}</strong></div>
        <p>Prices and availability may change. Items in your basket are not reserved. Shipping is not included.</p>
        {checkoutPreview && !unavailable && <Link className="account-button basket-checkout-link" href="/checkout" onClick={() => dialog.current?.close()}>REVIEW CHECKOUT PREVIEW</Link>}
        <p>Checkout is coming soon.</p>
      </div>}
    </div>}
  </dialog>;
}

export function AddToBasket({ product }: { product: NativePublication }) {
  const { items, ready, busy, error, update, show } = useBasket();
  const variants: BasketVariant[] = product.category === "print"
    ? ["standard-unframed", "standard-framed", "collector-unframed", "collector-framed"]
    : ["product"];
  const options = variants.map((variant) => ({ variant, option: basketOption(product, variant) }))
    .filter((entry) => entry.option !== null);
  const [selected, setSelected] = useState<BasketVariant>(() => options.find((entry) => entry.option && entry.option.stock > 0)?.variant ?? options[0]?.variant ?? "product");
  const option = basketOption(product, selected);
  const current = items.find((item) => item.artwork_id === product.artwork_id && item.variant === selected)?.quantity ?? 0;
  const full = !option || stockInBasket(items, product, selected) >= option.stock;
  return <div className="add-to-basket">
    {product.category === "print" && options.length > 0 && <label>Edition and framing
      <select value={selected} disabled={!ready || busy} onChange={(event) => {
        const entry = options.find((item) => item.variant === event.target.value);
        if (entry) setSelected(entry.variant);
      }}>
        {options.map(({ variant, option }) => option && <option key={variant} value={variant} disabled={option.stock === 0}>
          {option.label} — £{formatPounds(option.price)}{option.stock === 0 ? " (sold out)" : ""}
        </option>)}
      </select>
    </label>}
    <button className="account-button" type="button" disabled={!ready || busy || full} onClick={async () => {
      await update(product.artwork_id, selected, current + 1);
      show();
    }}>{full ? option && option.stock > 0 ? "MAXIMUM IN BASKET" : "UNAVAILABLE" : "ADD TO BASKET"}</button>
    {!ready && error && <button className="basket-error-link" type="button" onClick={show}>Open basket to resolve the problem</button>}
    <p>Items are not reserved. Checkout is coming soon.</p>
  </div>;
}
