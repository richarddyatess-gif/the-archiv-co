"use client";

import { useState, type ReactNode } from "react";
import { filterAndSortProducts, type ProductListItem, type ProductSort } from "@/lib/artwork/product-list";

type GridProduct = ProductListItem & { key: string; content: ReactNode };
const pageSize = 12;

export function ManageProductGrid({ products, categories }: {
  products: GridProduct[];
  categories: { value: string; label: string }[];
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<ProductSort>("recent");
  const [page, setPage] = useState(1);
  const filtered = filterAndSortProducts(products, search, category, sort);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (products.length === 0) return <p className="manage-empty">No product drafts yet. Select “Add product” to get started.</p>;

  return <section className="manage-catalogue" aria-label="Product drafts">
    <div className="manage-product-controls">
      <label>Search products
        <input type="search" value={search} placeholder="Search by name" onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }} />
      </label>
      <label>Product type
        <select value={category} onChange={(event) => {
          setCategory(event.target.value);
          setPage(1);
        }}>
          <option value="all">All types</option>
          {categories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label>Sort by
        <select value={sort} onChange={(event) => {
          const value = event.target.value;
          if (value === "recent" || value === "a-z" || value === "z-a" || value === "category") setSort(value);
          setPage(1);
        }}>
          <option value="recent">Recently saved details</option>
          <option value="a-z">Name: A to Z</option>
          <option value="z-a">Name: Z to A</option>
          <option value="category">Product type</option>
        </select>
      </label>
    </div>
    <p className="manage-product-count" aria-live="polite">
      {filtered.length} {filtered.length === 1 ? "product" : "products"}{filtered.length !== products.length ? ` of ${products.length}` : ""}
    </p>
    {visible.length === 0 ? <p className="manage-empty">No products match your search and filters.</p> :
      <div className="manage-products">{visible.map((product) => <div key={product.key}>{product.content}</div>)}</div>}
    {pageCount > 1 && <nav className="manage-pagination" aria-label="Product pages">
      <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
      <span>Page {currentPage} of {pageCount}</span>
      <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button>
    </nav>}
  </section>;
}
