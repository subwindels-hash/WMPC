import { getProduct } from "./products";
import { totalsFor } from "./cart";

export type OrderItem = {
  slug: string;
  name: string;
  image: string;
  vendor: string;
  price: number;
  qty: number;
};

export type Order = {
  id: string;
  createdAt: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
  customer: {
    email: string;
    name: string;
    address: string;
    city: string;
    postal: string;
    country: string;
  };
  cardLast4: string;
};

const ORDERS_KEY = "wmpc:orders";

export function getOrders(): Order[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

export function getOrder(id: string): Order | undefined {
  return getOrders().find((o) => o.id === id);
}

export function createOrder(input: {
  items: { slug: string; qty: number }[];
  customer: Order["customer"];
  cardLast4: string;
}): Order {
  const items: OrderItem[] = input.items.flatMap((line) => {
    const product = getProduct(line.slug);
    if (!product) return [];
    return [
      {
        slug: product.slug,
        name: product.name,
        image: product.image,
        vendor: product.vendor,
        price: product.price,
        qty: line.qty,
      },
    ];
  });

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const { shipping, tax, total } = totalsFor(subtotal);

  const order: Order = {
    id: makeOrderId(),
    createdAt: new Date().toISOString(),
    items,
    subtotal,
    shipping,
    tax,
    total,
    customer: input.customer,
    cardLast4: input.cardLast4,
  };

  if (typeof window !== "undefined") {
    try {
      const orders = getOrders();
      orders.unshift(order);
      window.localStorage.setItem(ORDERS_KEY, JSON.stringify(orders.slice(0, 20)));
    } catch {
      // ignore storage failures
    }
  }
  return order;
}

function makeOrderId(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `WMPC-${stamp}${rand}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
