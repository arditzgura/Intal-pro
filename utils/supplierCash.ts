import { CashEntry, Invoice, Item, StockEntry } from '../types';
import { normalize } from './storage';
import { getInvoicePayments } from './payments';

export const NO_SUPPLIER = 'PA FURNITOR';
export const OTHER_OUT = 'TË TJERA (PA FURNITOR)';

export interface SupplierRow { name: string; collected: number; profit: number; out: number; balance: number }

const conv = (v: number, c?: string) => (c === 'EUR' ? v * 100 : v);

/**
 * Pasqyra e arkës sipas furnitorit.
 * Çdo pagesë fature ndahet mes furnitorëve sipas peshës së artikujve të tyre në faturë.
 * Furnitori i artikullit: item.supplier, përndryshe fletëhyrja e fundit ku ka hyrë.
 */
export const getSupplierRows = (
  invoices: Invoice[], items: Item[], stockEntries: StockEntry[], outEntries: CashEntry[],
  matches: (date: string) => boolean
): SupplierRow[] => {
  const byId = new Map<string, string>();
  const byName = new Map<string, string>();
  const suppliers = new Set<string>();
  [...stockEntries].sort((a, b) => a.date.localeCompare(b.date)).forEach(e => {
    const origin = (e.origin || '').trim().toUpperCase();
    if (!origin) return;
    suppliers.add(origin);
    e.items.forEach(it => { byId.set(it.itemId, origin); byName.set(normalize((it.name || '').trim()), origin); });
  });
  items.forEach(i => {
    const s = (i.supplier || '').trim().toUpperCase();
    if (!s) return;
    suppliers.add(s);
    byId.set(i.id, s); byName.set(normalize(i.name.trim()), s);
  });
  const itemById = new Map(items.map(i => [i.id, i]));
  const itemByName = new Map(items.map(i => [normalize(i.name.trim()), i]));

  const rows = new Map<string, SupplierRow>();
  const row = (name: string) => {
    if (!rows.has(name)) rows.set(name, { name, collected: 0, profit: 0, out: 0, balance: 0 });
    return rows.get(name)!;
  };

  invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
    const lines = inv.items.map(it => {
      const key = normalize((it.name || '').trim());
      const item = itemById.get(it.itemId) || itemByName.get(key);
      return {
        supplier: byId.get(it.itemId) || byName.get(key) || (item && byId.get(item.id)) || NO_SUPPLIER,
        value: Number(it.quantity) * conv(Number(it.price), inv.currency),
        cost: Number(it.quantity) * Number(item?.purchasePrice || 0),
      };
    });
    const total = lines.reduce((s, l) => s + l.value, 0);

    if (matches(inv.date.slice(0, 10))) lines.forEach(l => { row(l.supplier).profit += l.value - l.cost; });

    getInvoicePayments(inv).filter(p => matches(p.date)).forEach(p => {
      const paid = conv(p.amount, inv.currency);
      if (total <= 0) { row(NO_SUPPLIER).collected += paid; return; }
      lines.forEach(l => { row(l.supplier).collected += paid * l.value / total; });
    });
  });

  const names = new Map(Array.from(suppliers).map(s => [normalize(s), s]));
  outEntries.filter(e => matches(e.date)).forEach(e => {
    row(names.get(normalize(e.description.trim())) || OTHER_OUT).out += e.amount;
  });

  const last = (n: string) => (n === OTHER_OUT ? 2 : n === NO_SUPPLIER ? 1 : 0);
  return Array.from(rows.values())
    .map(r => ({ ...r, balance: r.collected - r.out }))
    .filter(r => r.collected || r.profit || r.out)
    .sort((a, b) => last(a.name) - last(b.name) || a.name.localeCompare(b.name));
};
