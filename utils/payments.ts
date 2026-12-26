import { Invoice, Payment } from '../types';

/**
 * Pagesat e një fature sipas datës.
 * RREGULL I FORTË: çdo lek numërohet vetëm një herë dhe vetëm në datën kur u pagua.
 * Një pagesë e regjistruar nuk e merr kurrë shumën e gjithë faturës.
 */
export const getInvoicePayments = (inv: Invoice): { date: string; amount: number }[] => {
  const paid = inv.amountPaid || 0;
  if (paid <= 0) return [];
  const payDate = inv.paymentDate?.slice(0, 10);
  const list = (inv.payments || []).filter(p => p.amount > 0).map(p => ({ date: p.date.slice(0, 10), amount: p.amount }));
  if (list.length === 0) return [{ date: payDate || inv.date.slice(0, 10), amount: paid }];

  const rest = paid - list.reduce((s, p) => s + p.amount, 0);
  if (Math.abs(rest) < 0.01) {
    // "Data e pagesës" vlen për pagesën e fundit
    if (payDate) list[list.length - 1].date = payDate;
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

/** Anulon vetëm një arkëtim (indeksi sipas getInvoicePayments); shitja mbetet. */
export const removePayment = (inv: Invoice, index: number): Invoice => {
  const left = getInvoicePayments(inv).filter((_, i) => i !== index);
  return {
    ...inv,
    amountPaid: left.reduce((s, p) => s + p.amount, 0),
    paymentDate: left.length ? left[left.length - 1].date : undefined,
    payments: left.map((p, i) => ({ id: `p${i}-${p.date}`, date: p.date, amount: p.amount })),
  };
};

/** Për editimin e shpejtë të faturës: ruan historikun kur ndryshon shuma e paguar. */
export const withPaymentHistory = (prev: Invoice | undefined, next: Invoice): Invoice => {
  if (!prev || (prev.amountPaid || 0) === (next.amountPaid || 0)) return next;
  const increased = (next.amountPaid || 0) > (prev.amountPaid || 0);
  const userDate = next.paymentDate && next.paymentDate !== prev.paymentDate ? next.paymentDate : undefined;
  const today = new Date().toLocaleDateString('en-CA');
  const payments = buildPayments(prev, next.amountPaid || 0, userDate || today);
  const last = payments[payments.length - 1]?.date;
  return { ...next, payments, paymentDate: userDate || (increased ? today : last) };
};
