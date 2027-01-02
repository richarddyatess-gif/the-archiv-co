export type ProductListItem = { title: string; category: string; categoryLabel: string };
export type ProductSort = "recent" | "a-z" | "z-a" | "category";

export function filterAndSortProducts<T extends ProductListItem>(
  products: T[], search: string, category: string, sort: ProductSort,
) {
  const query = search.trim().toLocaleLowerCase();
  const filtered = products.filter((product) =>
    (category === "all" || product.category === category) &&
    (!query || product.title.toLocaleLowerCase().includes(query)));

  if (sort === "recent") return filtered;
  return filtered.sort((a, b) => {
    const title = a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
    if (sort === "category") {
      return a.categoryLabel.localeCompare(b.categoryLabel, undefined, { sensitivity: "base" }) || title;
    }
    return sort === "z-a" ? -title : title;
  });
}
