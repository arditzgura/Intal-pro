import { CashEntry, Invoice, Item, StockEntry } from '../types';
import { normalize } from './storage';
import { getInvoicePayments } from './payments';
import { CASH_START } from './cash';

export const NO_SUPPLIER = 'PA FURNITOR';
export const OTHER_OUT = 'TË TJERA (PA FURNITOR)';

export interface SupplierRow { name: string; sales: number; collected: number; profit: number; out: number; oldOut: number; balance: number; supplierBalance: number }

/** Zëra transporti/zbritjeje (paguar nga të tretë): nuk kanë hyrje, dalje apo fitim dhe nuk llogariten në arkë. */
const PASS_THROUGH = new Set(['arti', 'zbritje', 'zbritje 3% genci', 'posta', 'corape', 'taksi'].map(n => normalize(n)));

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
    if (!rows.has(name)) rows.set(name, { name, sales: 0, collected: 0, profit: 0, out: 0, oldOut: 0, balance: 0, supplierBalance: 0 });
    return rows.get(name)!;
  };

  // Faturat dhe pagesat e çdo klienti në rend kohor: pagesa mbyll fillimisht faturat më të vjetra
  type Line = { supplier: string; value: number; cost: number; skip: boolean };
  type Ev = { date: string; order: number; lines?: Line[]; paid?: number };
  const clients = new Map<string, Ev[]>();

  invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
    const lines = inv.items.map(it => {
      const key = normalize((it.name || '').trim());
      const item = itemById.get(it.itemId) || itemByName.get(key);
      return {
        supplier: byId.get(it.itemId) || byName.get(key) || (item && byId.get(item.id)) || NO_SUPPLIER,
        value: Number(it.quantity) * conv(Number(it.price), inv.currency),
        cost: Number(it.quantity) * Number(item?.purchasePrice || 0),
        skip: PASS_THROUGH.has(key.replace(/\s+/g, ' ')),
      };
    });

    if (inv.date.slice(0, 10) >= CASH_START && matches(inv.date.slice(0, 10))) lines.filter(l => !l.skip).forEach(l => {
      row(l.supplier).sales += l.value;
      row(l.supplier).profit += l.value - l.cost;
    });

    // Njësoj si Historia: kodi i klientit, pastaj id, përndryshe emri + qyteti
    const client = inv.clientCode ? `code|${inv.clientCode}`
      : inv.clientId && inv.clientId !== 'manual' ? inv.clientId
      : `manual|${normalize((inv.clientName || '').trim())}|${normalize((inv.clientCity || '').trim())}`;
    if (!clients.has(client)) clients.set(client, []);
    const events = clients.get(client)!;
    events.push({ date: inv.date.slice(0, 10), order: 0, lines });
    getInvoicePayments(inv).forEach(p => events.push({ date: p.date, order: 1, paid: conv(p.amount, inv.currency) }));
  });

  clients.forEach(events => {
    events.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
    const open: { lines: Line[]; total: number; goods: number; share: number; left: number }[] = [];
    const credit: { date: string; amount: number }[] = [];
    const settle = (date: string, amount: number) => {
      let rest = amount;
      while (rest > 0.001 && open.length) {
        const inv = open[0];
        const part = Math.min(rest, inv.left);
        if (matches(date) && inv.goods > 0) inv.lines.forEach(l => { row(l.supplier).collected += part * inv.share * l.value / inv.goods; });
        inv.left -= part; rest -= part;
        if (inv.left <= 0.001) open.shift();
      }
      return rest;
    };
    events.forEach(ev => {
      if (ev.lines) {
        const total = ev.lines.reduce((s, l) => s + l.value, 0);
        if (total <= 0) return;
        // share = pjesa e pagesës që i takon mallit (pa transportin e të tretëve)
        const lines = ev.lines.filter(l => !l.skip);
        const goods = lines.reduce((s, l) => s + l.value, 0);
        const pass = ev.lines.reduce((s, l) => s + (l.skip && l.value > 0 ? l.value : 0), 0);
        open.push({ lines, total, goods, share: Math.max(0, total - pass) / total, left: total });
        while (credit.length && open.length) {
          const c = credit.shift()!;
          const rest = settle(c.date, c.amount);
          if (rest > 0.001) credit.unshift({ date: c.date, amount: rest });
        }
      } else {
        const rest = settle(ev.date, ev.paid!);
        if (rest > 0.001) credit.push({ date: ev.date, amount: rest });
      }
    });
    // Paratë që nuk i përkasin asnjë fature (borxh i vjetër, parapagim)
    credit.forEach(c => { if (matches(c.date)) row(NO_SUPPLIER).collected += c.amount; });
  });

  const names = new Map(Array.from(suppliers).map(s => [normalize(s), s]));
  outEntries.filter(e => matches(e.date)).forEach(e => {
    const r = row(names.get(normalize(e.description.trim())) || OTHER_OUT);
    if (e.date.slice(0, 10) >= CASH_START) r.out += e.amount; else r.oldOut += e.amount;
  });

  const last = (n: string) => (n === OTHER_OUT ? 2 : n === NO_SUPPLIER ? 1 : 0);
  return Array.from(rows.values())
    // balance = paratë reale (kartat e Arkës dhe Paneli); supplierBalance = shitje − blerje, pa marrë parasysh nëse është paguar
    .map(r => ({ ...r, balance: r.collected - r.out - r.oldOut, supplierBalance: r.sales - r.out }))
    .filter(r => r.sales || r.collected || r.profit || r.out || r.oldOut)
    .sort((a, b) => last(a.name) - last(b.name) || a.name.localeCompare(b.name));
};
