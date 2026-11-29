// Cart for tomorrow's lunch (spec §21.4): may hold several chefs' dishes; checkout makes one order per chef.
// Display totals only: the server re-prices everything in quote_checkout / place_checkout.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

export type CartLine = { menuItemId: string; name: string; category: 'veg' | 'non_veg'; unit: number; qty: number; chefId: string; chefName: string };

type CartState = {
  date: string | null;
  lines: CartLine[];
  meals: number;
  itemsTotal: number;
  chefs: number;
  qtyOf: (menuItemId: string) => number;
  setQty: (date: string, line: Omit<CartLine, 'qty'>, qty: number) => void;
  clear: () => void;
  addressId: string | null;
  setAddressId: (id: string | null) => void;
  windowStart: string | null;
  setWindowStart: (t: string | null) => void;
};

const Ctx = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<{ date: string | null; byId: Record<string, CartLine> }>({ date: null, byId: {} });
  const [addressId, setAddressId] = useState<string | null>(null);
  const [windowStart, setWindowStart] = useState<string | null>(null);
  const { date, byId } = cart;

  const setQty = useCallback((d: string, line: Omit<CartLine, 'qty'>, qty: number) => {
    setCart((prev) => {
      const next = { ...(prev.date === d ? prev.byId : {}) }; // a new service day starts a fresh cart
      if (qty <= 0) delete next[line.menuItemId];
      else next[line.menuItemId] = { ...line, qty };
      return { date: d, byId: next };
    });
  }, []);
  const clear = useCallback(() => setCart((prev) => ({ date: prev.date, byId: {} })), []);

  const value = useMemo<CartState>(() => {
    const lines = Object.values(byId);
    return {
      date, lines,
      meals: lines.reduce((a, l) => a + l.qty, 0),
      itemsTotal: lines.reduce((a, l) => a + l.qty * l.unit, 0),
      chefs: new Set(lines.map((l) => l.chefId)).size,
      qtyOf: (id) => byId[id]?.qty ?? 0,
      setQty, clear, addressId, setAddressId, windowStart, setWindowStart,
    };
  }, [byId, date, setQty, clear, addressId, windowStart]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCart must be used inside <CartProvider>');
  return v;
}
