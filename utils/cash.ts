import { CashEntry, StockEntry } from '../types';
import { normalize } from './storage';

export const STOCK_PAYMENT_PREFIX = 'fh-';
export const isStockPayment = (e: CashEntry) => e.id.startsWith(STOCK_PAYMENT_PREFIX);

/**
 * Çdo fletëhyrje është faturë që paguhet nga arka. Veprimet nxirren nga fletëhyrjet (nuk ruhen).
 * Nëse ekziston një pagesë e regjistruar me dorë me të njëjtin furnitor, datë dhe shumë, fletëhyrja nuk numërohet dy herë.
 */
export const getStockPayments = (stockEntries: StockEntry[], cashEntries: CashEntry[]): CashEntry[] => {
  const used = new Set<string>();
  const result: CashEntry[] = [];
  stockEntries.forEach(s => {
    const amount = s.totalPurchaseValue || 0;
    if (amount <= 0) return;
    const date = s.date.slice(0, 10);
    const origin = (s.origin || '').trim();
    const manual = cashEntries.find(c =>
      !used.has(c.id) && c.type === 'pagese' && c.date === date &&
      normalize(c.description.trim()) === normalize(origin) &&
      Math.abs((c.invoiceAmount ?? c.amount) - amount) < 1);
    if (manual) { used.add(manual.id); return; }
    result.push({
      id: STOCK_PAYMENT_PREFIX + s.id,
      date,
      type: 'pagese',
      description: origin || 'Fletëhyrje',
      amount,
      note: `Fletëhyrje Nr. ${s.entryNumber}`,
    });
  });
  return result;
};
