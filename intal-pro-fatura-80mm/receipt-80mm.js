/* ==========================================================================
   INTAL PRO – Fatura e printerit termik 80mm ("Intal 80mm")
   renderReceipt80(invoice, options) -> string HTML
   Kërkon që receipt-80mm.css të jetë i ngarkuar. Pa varësi nga framework-u.
   ========================================================================== */

/**
 * @typedef {Object} Receipt80
 * @property {string|number} number         Nr. i faturës
 * @property {string|Date}   date           Date ose "DD/MM/YYYY"
 * @property {{name:string, city?:string}} client
 * @property {number=}       loyaltyPoints  Pikë besnikërie (gjendja)
 * @property {{name:string, qty:number, price:number, total?:number}[]} items
 * @property {number=}       previousBalance GJENDJA – borxhi i papaguar i klientit para kësaj fature (0 nëse s'ka)
 * @property {number=}       grandTotal     GJITHËSEJ; nëse mungon = shuma e artikujve + previousBalance
 * @property {number}        paid           PAGUAR
 * @property {number=}       due            MBETJA; nëse mungon = grandTotal - paid
 * @property {"LEK"|"EUR"|"USD"=} currency
 */

const CUR = { LEK: "L", EUR: "€", USD: "$" };

const COMPANY = {
  logoUrl: "assets/intal-logo-black.png",
  address: 'Rr. "5 Maji" Tregu Industrial, Tiranë, Shqipëri',
  phone: "+355 69 27 76 636",
  web: "www.intalal.com",
  instagram: "@intalalbania",
  thanks: "FALEMINDERIT! JU MIRËPRESIM PËRSËRI!",
};

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function fmt(n) {
  const num = Number(n) || 0;
  const dec = Math.round(num * 100) % 100 !== 0;
  return num.toLocaleString("en-US", { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: 2 });
}

function fmtDate(d) {
  if (d instanceof Date && !isNaN(d)) {
    const p = (x) => String(x).padStart(2, "0");
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  }
  return d || "";
}

/**
 * @param {Receipt80} inv
 * @param {{company?: Object}=} options
 */
export function renderReceipt80(inv, options = {}) {
  const c = { ...COMPANY, ...(options.company || {}) };
  const cur = CUR[inv.currency] || CUR.LEK;
  const items = Array.isArray(inv.items) ? inv.items : [];
  const lineTotal = (it) => it.total ?? (Number(it.qty) || 0) * (Number(it.price) || 0);
  const previousBalance = Number(inv.previousBalance) || 0;
  const itemsTotal = items.reduce((s, it) => s + lineTotal(it), 0);
  const grandTotal = inv.grandTotal != null ? Number(inv.grandTotal) || 0 : itemsTotal + previousBalance;
  const paid = Number(inv.paid) || 0;
  const due = inv.due ?? grandTotal - paid;
  const isPaid = Math.round(due * 100) <= 0;

  const rows = items.map((it) => `
    <div class="r80-row">
      <span class="name">${esc(it.name)}</span>
      <span class="num">${fmt(it.qty)}</span>
      <span class="num">${fmt(it.price)}</span>
      <span class="num total">${fmt(lineTotal(it))} ${cur}</span>
    </div>`).join("");

  return `
<div class="r80${isPaid ? " is-paid" : ""}">
  <div class="r80-head">
    <img class="r80-logo" src="${esc(c.logoUrl)}" alt="Intal Underwear">
    <div class="r80-company">
      <span>${esc(c.address)}</span>
      <span>Tel: ${esc(c.phone)}</span>
      <span class="web">${esc(c.web)}</span>
    </div>
  </div>

  <div class="r80-rule-2"></div>

  <div class="r80-meta">
    <div><span class="k">FATURË NR.</span><span class="nr">${esc(inv.number)}</span></div>
    <div><span class="k">DATA</span><span class="date">${esc(fmtDate(inv.date))}</span></div>
  </div>

  <div class="r80-client">
    <div class="r80-client-left">
      <span class="r80-client-label">KLIENTI</span>
      <span class="r80-client-name">${esc(inv.client?.name)}${inv.client?.city ? ` <span class="r80-client-city">· ${esc(inv.client.city)}</span>` : ""}</span>
    </div>
    ${inv.loyaltyPoints != null ? `<div class="r80-points"><span class="k">PIKË</span><span class="v">${fmt(inv.loyaltyPoints)}</span></div>` : ""}
  </div>

  <div class="r80-thead">
    <span>ARTIKULLI</span><span class="num">SASIA</span><span class="num">ÇMIMI</span><span class="num">SHUMA</span>
  </div>
  <div class="r80-items">${rows}
  </div>

  <div class="r80-rule-2"></div>

  <div class="r80-totals">${
    isPaid
      // Rasti 3 – e paguar plotësisht: vetëm GJITHËSEJ (pa GJENDJA, PAGUAR, MBETJA)
      ? `
    <div class="r80-trow"><span class="k">GJITHËSEJ</span><span class="v">${fmt(grandTotal)} ${cur}</span></div>`
      // Rasti 1 (pa gjendje) dhe Rasti 2 (me gjendje të mëparshme)
      : `${previousBalance > 0 ? `
    <div class="r80-trow"><span class="k">GJENDJA</span><span class="v">${fmt(previousBalance)} ${cur}</span></div>` : ""}
    <div class="r80-trow"><span class="k">GJITHËSEJ</span><span class="v">${fmt(grandTotal)} ${cur}</span></div>
    <div class="r80-trow"><span class="k">PAGUAR</span><span class="v">${fmt(paid)} ${cur}</span></div>
    <div class="r80-rule-1"></div>
    <div class="r80-trow due"><span class="k">MBETJA</span><span class="v">${fmt(due)} ${cur}</span></div>`}
  </div>

  <div class="r80-status">
    ${isPaid
      ? '<span class="icon">✓</span>PAGUAR'
      : '<span class="icon">✕</span>PA PAGUAR'}
  </div>

  <div class="r80-foot">
    <strong>${esc(c.thanks)}</strong>
    <span>${esc(c.instagram)}</span>
  </div>
</div>`;
}

export default renderReceipt80;
