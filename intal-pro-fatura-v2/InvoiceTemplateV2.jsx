// INTAL PRO – mbështjellës React për template-in "Intal v2".
// Përdorim:  <InvoiceTemplateV2 invoice={inv} />
import "./invoice-template-v2.css";
import logoWhite from "./assets/intal-logo-white.png";
import { renderInvoiceV2 } from "./invoice-template-v2.js";

export default function InvoiceTemplateV2({ invoice, company, watermark }) {
  const html = renderInvoiceV2(invoice, {
    watermark,
    company: { logoUrl: logoWhite, ...(company || {}) },
  });
  // renderInvoiceV2 escapon të gjitha të dhënat (klient, artikuj, kode).
  return <div className="iv2-root" dangerouslySetInnerHTML={{ __html: html }} />;
}
