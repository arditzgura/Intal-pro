import { Invoice, Payment } from '../types';

/**
 * Pagesat e një fature sipas datës.
 * RREGULL I FORTË: çdo lek numërohet vetëm një herë dhe vetëm në datën kur u pagua.
 * Një pagesë e regjistruar nuk e merr kurrë shumën e gjithë faturës.
 */
export type DatedPayment = { date: string; amount: number; manual?: boolean };

export const getInvoicePayments = (inv: Invoice): DatedPayment[] => {
  const paid = inv.amountPaid || 0;
  if (paid <= 0) return [];
  const payDate = inv.paymentDate?.slice(0, 10);
  const list = (inv.payments || []).filter(p => p.amount > 0).map((p): DatedPayment => ({ date: p.date.slice(0, 10), amount: p.amount, ...(p.manual ? { manual: true } : {}) }));
  if (list.length === 0) return [{ date: payDate || inv.date.slice(0, 10), amount: paid }];

  const rest = paid - list.reduce((s, p) => s + p.amount, 0);
  if (Math.abs(rest) < 0.01) {
    // "Data e pagesës" vlen për pagesën e fundit
    // Arkëtimet pa faturim e ruajnë gjithmonë datën e vet
    const lastOwn = [...list].reverse().find(p => !p.manual);
    if (payDate && lastOwn) lastOwn.date = payDate;
    return list;
  }
  if (rest > 0) {
    // Pjesa pa histori: pagesë e re nëse data e pagesës është më e vonë, përndryshe pagesë e mëparshme
    return payDate && payDate > list[list.length - 1].date
      ? [...list, { date: payDate, amount: rest }]
      : [{ date: inv.date.slice(0, 10), amount: rest }, ...list];
  }
  // Shuma e paguar u zvogëlua: hiqet nga pagesat e fundit
  let over = -rest;
  for (let i = list.length - 1; i >= 0 && over > 0; i--) {
    const cut = Math.min(list[i].amount, over);
    list[i].amount -= cut;
    over -= cut;
  }
  return list.filter(p => p.amount > 0.0001);
};

/** Ndërton payments[] të ri kur ndryshon shuma e paguar (ruan datat e pagesave të mëparshme). */
export const buildPayments = (prev: Invoice | undefined, newPaid: number, newDate: string): Payment[] => {
  const base: Payment[] = prev
    ? getInvoicePayments(prev).map((p, i) => ({ id: `p${i}-${p.date}`, ...p }))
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

/** Data e pagesës së fundit të lidhur me faturën (pa arkëtimet pa faturim). */
export const lastInvoicePaymentDate = (payments: Payment[]): string | undefined =>
  [...payments].reverse().find(p => !p.manual)?.date;

/** Arkëtim pa faturim: zbritet nga detyrimi, regjistrohet me datën e sotme. */
export const addReceipt = (inv: Invoice, amount: number): Invoice => {
  const paid = (inv.amountPaid || 0) + amount;
  const payments = buildPayments(inv, paid, new Date().toLocaleDateString('en-CA'));
  payments[payments.length - 1].manual = true;
  return { ...inv, amountPaid: paid, payments };
};

/** Anulon një arkëtim pa faturim (indeksi sipas getInvoicePayments). */
export const removeReceipt = (inv: Invoice, index: number): Invoice => {
  const all = getInvoicePayments(inv);
  const left = all.filter((_, i) => i !== index);
  return {
    ...inv,
    amountPaid: (inv.amountPaid || 0) - (all[index]?.amount || 0),
    payments: left.map((p, i) => ({ id: `p${i}-${p.date}`, ...p })),
  };
};

/** Për editimin e shpejtë të faturës: ruan historikun kur ndryshon shuma e paguar. */
export const withPaymentHistory = (prev: Invoice | undefined, next: Invoice): Invoice => {
  if (!prev || (prev.amountPaid || 0) === (next.amountPaid || 0)) return next;
  const increased = (next.amountPaid || 0) > (prev.amountPaid || 0);
  const userDate = next.paymentDate && next.paymentDate !== prev.paymentDate ? next.paymentDate : undefined;
  const today = new Date().toLocaleDateString('en-CA');
  const payments = buildPayments(prev, next.amountPaid || 0, userDate || today);
  const last = lastInvoicePaymentDate(payments);
  return { ...next, payments, paymentDate: userDate || (increased ? today : last) };
};
