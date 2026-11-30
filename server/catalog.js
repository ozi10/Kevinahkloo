// Single source of truth for products and prices. The browser only displays these;
// the server recomputes every order total from this list.
export const PRODUCTS = [
  {
    id: "kes-yeast-nats",
    name: "Kes Yeast Nats",
    meta: "Light roast · 48hr Cima yeast fermented naturals",
    notes: "Ruiru (Arabica) · Aldur, Chikmagalur · 1,200 MASL",
    price: 750,
    size: "200g",
    img: "images/products/kes-yeast-nats.jpg",
  },
  {
    id: "yellow-mellow",
    name: "Yellow Mellow",
    meta: "Light roast · 48hr Cima yeast fermented naturals",
    notes: "Yellow Catuai (Arabica) · Aldur, Chikmagalur · 1,200 MASL",
    price: 750,
    size: "200g",
    img: "images/products/yellow-mellow.jpg",
  },
  {
    id: "bright-sun",
    name: "Bright Sun",
    meta: "Medium Light roast · Washed",
    notes: "Chandragiri (Arabica) · Aldur, Chikmagalur · 1,200 MASL",
    price: 650,
    size: "200g",
    img: "images/products/bright-sun.jpg",
  },
];

export const byId = new Map(PRODUCTS.map((p) => [p.id, p]));
