// Single source of truth for products and prices. The browser only displays these;
// the server recomputes every order total from this list.
export const PRODUCTS = [
  { id: "estate-250", name: "Estate Roast", meta: "Medium roast · whole bean", notes: "Chocolate, caramel, citrus", price: 550, size: "250g", img: "" },
  { id: "estate-1k", name: "Estate Roast", meta: "Medium roast · whole bean", notes: "Chocolate, caramel, citrus", price: 2000, size: "1 kg", img: "" },
  { id: "dark-250", name: "Dark Roast", meta: "Dark roast · whole bean", notes: "Cocoa, toasted nuts", price: 500, size: "250g", img: "" },
  { id: "filter-250", name: "Filter Grind", meta: "Medium roast · ground", notes: "Smooth, balanced", price: 550, size: "250g", img: "" },
];

export const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
