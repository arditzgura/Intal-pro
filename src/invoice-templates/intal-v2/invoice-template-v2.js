/* ==========================================================================
   INTAL PRO – Template fature "Intal v2"
   renderInvoiceV2(invoice, options) -> string HTML (një faqe A4)

   Nuk varet nga asnjë framework: punon në React (dangerouslySetInnerHTML),
   në një dritare printimi, ose në gjenerim PDF (html2pdf, Puppeteer etj.).
   Kërkon që invoice-template-v2.css të jetë i ngarkuar.
   ========================================================================== */

/**
 * @typedef {Object} InvoiceItemV2
 * @property {string|number} code     Kodi i artikullit (p.sh. 320)
 * @property {string}        name     Emri i artikullit
 * @property {number}        qty      Sasia
 * @property {number}        price    Çmimi për njësi
 * @property {number=}       total    Opsional; nëse mungon = qty * price
 */

/**
 * @typedef {Object} InvoiceV2
 * @property {string|number} number           Nr. i faturës
 * @property {string|Date}   date             Data (Date ose "DD/MM/YYYY")
 * @property {string=}       time             Ora "HH:MM" (opsionale nëse date është Date)
 * @property {{name:string, city?:string}} client
 * @property {number=}       loyaltyPoints    Pikë besnikërie (gjendja)
 * @property {InvoiceItemV2[]} items
 * @property {number=}       subtotal         Shuma e faturës; nëse mungon llogaritet nga artikujt
 * @property {number=}       previousBalance  Gjendja e mëparshme e klientit (borxhi para kësaj fature)
 * @property {number=}       paid             Paguar në këtë faturë
 * @property {number=}       due              Detyrimi; nëse mungon = subtotal + previousBalance - paid
 * @property {"LEK"|"EUR"|"USD"=} currency    Parazgjedhje: LEK
 */

const CURRENCIES = {
  LEK: { short: "L", long: "LEKË" },
  EUR: { short: "€", long: "EUR" },
  USD: { short: "$", long: "USD" },
};

const DEFAULT_COMPANY = {
  logoUrl: "assets/intal-logo-white.png",
  address: 'Rr. "5 Maji" Tregu Industrial, Tiranë, Shqipëri',
  phone: "+355 69 27 76 636",
  web: "intalal.com",
  instagram: "@intalalbania",
  thanks: "FALEMINDERIT QË NA BESUAT!",
  loyaltyNote: "Blerjet grumbullojnë pikë që mund të përdoren si zbritje në të ardhmen.",
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 42600 -> "42,600" ; 12.5 -> "12.50" */
function fmt(n) {
  const num = Number(n) || 0;
  const hasDecimals = Math.round(num * 100) % 100 !== 0;
  return num.toLocaleString("en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

function pad2(n) { return String(n).padStart(2, "0"); }

function formatDateTime(date, time) {
  if (date instanceof Date && !isNaN(date)) {
    const d = `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
    const t = time || `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
    return { d, t };
  }
  if (typeof date === "string") {
    const m = date.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (m) {
      const hhmm = m[4] !== undefined && `${m[4]}:${m[5]}` !== "00:00" ? `${m[4]}:${m[5]}` : "";
      return { d: `${m[3]}/${m[2]}/${m[1]}`, t: time || hhmm };
    }
  }
  return { d: date || "", t: time || "" };
}

const WATERMARK_SVG =
  '<svg class="iv2-watermark" viewBox="0 0 200 140" aria-hidden="true">' +
  '<path d="M52 122 a32 32 0 0 1 -2 -64 a42 42 0 0 1 78 -14 a34 34 0 0 1 46 38 a26 26 0 0 1 -8 40 z" ' +
  'fill="none" stroke="#CB2030" stroke-width="9" stroke-linejoin="round"></path></svg>';

const INSTAGRAM_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1C1A1A" stroke-width="2" aria-hidden="true">' +
  '<rect x="3" y="3" width="18" height="18" rx="5"></rect><circle cx="12" cy="12" r="4"></circle>' +
  '<circle cx="17.5" cy="6.5" r="0.8" fill="#1C1A1A"></circle></svg>';

/**
 * @param {InvoiceV2} inv
 * @param {Object=} options
 * @param {Object=} options.company   Mbishkruan DEFAULT_COMPANY (logoUrl, address, phone, web, instagram...)
 * @param {boolean|string=} options.watermark  true = reja e parazgjedhur, false = pa watermark,
 *                                             string = markup SVG/IMG i yti
 * @param {number=}  options.itemFontSize  Madhësia e fontit për rreshtat e artikujve (px)
 * @param {string=}  options.itemFont      Familja e fontit për rreshtat e artikujve
 * @returns {string}
 */
export function renderInvoiceV2(inv, options = {}) {
  const company = { ...DEFAULT_COMPANY, ...(options.company || {}) };
  const itemFs = options.itemFontSize ? `${options.itemFontSize}px` : null;
  const itemFf = options.itemFont || null;
  const cur = CURRENCIES[inv.currency] || CURRENCIES.LEK;
  const items = Array.isArray(inv.items) ? inv.items : [];

  const lineTotal = (it) => (it.total ?? (Number(it.qty) || 0) * (Number(it.price) || 0));
  const subtotal = inv.subtotal ?? items.reduce((s, it) => s + lineTotal(it), 0);
  const previousBalance = Number(inv.previousBalance) || 0;
  const paid = Number(inv.paid) || 0;
  const due = inv.due ?? subtotal + previousBalance - paid;
  const isPaid = Math.round(due * 100) <= 0; // detyrimi 0 (ose tepricë) -> "E paguar"

  const { d, t } = formatDateTime(inv.date, inv.time);
  const meta = [`NR. ${esc(inv.number)}`, [esc(d), esc(t)].filter(Boolean).join("&nbsp;&nbsp;")].filter(Boolean).join(" · ");

  const watermark =
    options.watermark === false ? "" :
    typeof options.watermark === "string" ? options.watermark :
    WATERMARK_SVG;

  const itemStyle = (itemFs || itemFf) ? ` style="${itemFs ? `font-size:${itemFs};` : ""}${itemFf ? `font-family:${itemFf};` : ""}"` : "";
  const rows = items.map((it, i) => `
        <tr${itemStyle}>
          <td class="c-nr">${pad2(i + 1)}</td>
          <td class="c-code">${it.code !== undefined && it.code !== "" ? `<span class="iv2-code">${esc(it.code)}</span>` : ""}</td>
          <td class="c-name"${itemStyle}>${esc(it.name)}</td>
          <td class="c-qty"${itemStyle}>${fmt(it.qty)}</td>
          <td class="c-price"${itemStyle}>${fmt(it.price)}</td>
          <td class="c-total"${itemStyle}>${fmt(lineTotal(it))} ${cur.short}</td>
        </tr>`).join("");

  const dueText = `${fmt(Math.max(due, 0))} ${cur.long}`;

  return `
<div class="iv2-page${isPaid ? " is-paid" : ""}">
  ${watermark}

  <div class="iv2-header">
    <img class="iv2-logo" src="${esc(company.logoUrl)}" alt="Intal Underwear">
    <div class="iv2-title">
      <h1>FATURË</h1>
      <span class="iv2-meta">${meta}</span>
    </div>
  </div>
  <div class="iv2-strip">
    <span>${esc(company.address)}</span>
    <div class="iv2-strip-right">
      <span>Tel: ${esc(company.phone)}</span>
      <span class="iv2-strip-sep" aria-hidden="true"></span>
      <span>Web: ${esc(company.web)}</span>
    </div>
  </div>

  <div class="iv2-body">
    <div class="iv2-rule"></div>
    <div class="iv2-client-row">
      <div class="iv2-client">
        <span class="iv2-client-label">KLIENTI:</span>
        <span class="iv2-client-name">${esc(inv.client?.name)}</span>
        ${inv.client?.city ? `<span class="iv2-client-city">${esc(inv.client.city)}</span>` : ""}
      </div>
      <div class="iv2-status-col">
        <div class="iv2-due-box">
          <span class="iv2-due-label">DETYRIMI</span>
          <span class="iv2-due-value">${dueText}</span>
        </div>
        ${inv.loyaltyPoints != null ? `<span class="iv2-points">PIKË BESNIKËRIE: ${fmt(inv.loyaltyPoints)}</span>` : ""}
      </div>
    </div>

    <table class="iv2-table">
      <thead>
        <tr>
          <th class="c-nr">NR.</th>
          <th class="c-code">KODI</th>
          <th class="c-name">ARTIKULLI</th>
          <th class="c-qty">SASIA</th>
          <th class="c-price">ÇMIMI</th>
          <th class="c-total">SHUMA</th>
        </tr>
      </thead>
      <tbody>${rows}
      </tbody>
    </table>

    <div class="iv2-spacer"></div>

    <div class="iv2-totals-wrap">
      <div class="iv2-totals">
        <div class="iv2-trow sum"><span class="k">SHUMA</span><span class="v">${fmt(subtotal)} ${cur.short}</span></div>
        ${previousBalance > 0 ? `<div class="iv2-trow balance"><span class="k">GJENDJA</span><span class="v">${fmt(previousBalance)} ${cur.short}</span></div>` : ""}
        ${paid > 0 ? `<div class="iv2-trow paid"><span class="k">PAGUAR</span><span class="v">${fmt(paid)} ${cur.short}</span></div>` : ""}
        <div class="iv2-totals-rule"></div>
        <div class="iv2-due-bar">
          <span class="iv2-due-label">DETYRIMI</span>
          <span class="iv2-due-value">${dueText}</span>
        </div>
      </div>
    </div>
  </div>

  <div class="iv2-footer">
    <div class="iv2-thanks">
      <strong>${esc(company.thanks)}</strong>
      <span>${esc(company.loyaltyNote)}</span>
    </div>
    <span class="iv2-social">${INSTAGRAM_SVG}${esc(company.instagram)}</span>
  </div>
</div>`;
}

export default renderInvoiceV2;
