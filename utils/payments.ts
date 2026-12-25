import { Invoice, Payment } from '../types';

/** Pagesat e një fature sipas datës. Përdor payments[] kur përputhet me amountPaid, përndryshe një pagesë e vetme (paymentDate || date). */
export const getInvoicePayments = (inv: Invoice): { date: string; amount: number }[] => {
  const paid = inv.amountPaid || 0;
  const list = (inv.payments || []).filter(p => p.amount > 0);
  const sum = list.reduce((s, p) => s + p.amount, 0);
  if (list.length > 0 && Math.abs(sum - paid) < 0.01) {
    const out = list.map(p => ({ date: p.date.slice(0, 10), amount: p.amount }));
    // "Data e pagesës" vlen për pagesën e fundit
    if (inv.paymentDate) out[out.length - 1].date = inv.paymentDate.slice(0, 10);
    return out;
  }
  if (paid > 0) return [{ date: (inv.paymentDate || inv.date).slice(0, 10), amount: paid }];
  return [];
};

/** Ndërton payments[] të ri kur ndryshon shuma e paguar (ruan datat e pagesave të mëparshme). */
export const buildPayments = (prev: Invoice | undefined, newPaid: number, newDate: string): Payment[] => {
  const base: Payment[] = prev
    ? getInvoicePayments(prev).map((p, i) => ({ id: `p${i}-${p.date}`, date: p.date, amount: p.amount }))
    : [];
  let sum = base.reduce((s, p) => s + p.amount, 0);
  const delta = newPaid - sum;
  if (delta > 0.0001) base.push({ id: `p${Date.now()}`, date: newDate.slice(0, 10), amount: delta });
  else if (delta < -0.0001) {
    let over = -delta;
    for (let i = base.length - 1; i >= 0 && over > 0; i--) {
      const cut = Math.min(base[i].amount, over);
      base[i] = { ...base[i], amount: base[i].amount - cut };
      over -= cut;
    }
  }
  return base.filter(p => p.amount > 0.0001);
};
