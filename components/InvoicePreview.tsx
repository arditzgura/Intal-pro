
import React, { useState, useEffect, useRef } from 'react';
import { toPng, getFontEmbedCSS } from 'html-to-image';
import html2pdf from 'html2pdf.js';
import { Invoice, Client, BusinessConfig } from '../types';
import { renderInvoiceV2 } from '../src/invoice-templates/intal-v2/invoice-template-v2.js';
import '../src/invoice-templates/intal-v2/invoice-template-v2.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import '@fontsource/inter/900.css';
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/schibsted-grotesk/700.css';
import '@fontsource/schibsted-grotesk/800.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import intalLogoWhite from '../src/invoice-templates/intal-v2/assets/intal-logo-white.png';
import { X, Printer, FileCheck, Loader2, Star, Image as ImageIcon, Instagram, MapPin, Coins, Send, Pencil, Save, RotateCcw, ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react';

interface Props {
  invoice: Invoice;
  business: BusinessConfig;
  client?: Client;
  onClose: () => void;
  onEdit: (invoice: Invoice) => void;
  onSave?: (invoice: Invoice) => void;
  onPrev?: () => void;
  onNext?: () => void;
  currentIndex?: number;
  totalCount?: number;
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}/${m}/${y}`;
};

const formatTime = (dateStr: string) => {
  if (!dateStr || !dateStr.includes('T')) return new Date().toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
  try {
    const date = new Date(dateStr);
    return date.toLocaleTimeString('sq-AL', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return "00:00"; }
};

const Sep = () => <div className="w-px h-5 bg-slate-200 mx-0.5 flex-shrink-0"/>;

const colorMap: Record<string, string> = {
  emerald: 'bg-emerald-500 hover:bg-emerald-600 text-white',
  rose:    'bg-rose-500    hover:bg-rose-600    text-white',
  green:   'bg-[#25D366]   hover:bg-[#1db954]   text-white',
  dark:    'bg-slate-800   hover:bg-slate-900   text-white',
  slate:   'bg-slate-600   hover:bg-slate-700   text-white',
  indigo:  'bg-indigo-500  hover:bg-indigo-600  text-white',
  amber:   'bg-amber-400   hover:bg-amber-500   text-white',
  ghost:   'bg-slate-100   hover:bg-slate-200   text-slate-700',
};

const ToolBtn = ({ onClick, color, icon, label, disabled, title }: {
  onClick: () => void; color: string; icon: React.ReactNode;
  label: string; disabled?: boolean; title?: string;
}) => (
  <button onClick={onClick} disabled={disabled} title={title}
    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-bold tracking-wide transition-all active:scale-95 disabled:opacity-50 ${colorMap[color]}`}>
    {icon}<span>{label}</span>
  </button>
);

// Çmim me vizë — pa transform (html2canvas nuk i renderron transform saktë)
const StrikePrice = ({ orig, curr, style }: { orig: number; curr: string; style?: React.CSSProperties }) => (
  <span style={{ position: 'relative', display: 'inline-block', color: '#94a3b8', marginRight: '4px', lineHeight: 1.3, ...style }}>
    {orig.toLocaleString()} {curr}
    <span style={{ position: 'absolute', left: 0, right: 0, top: '42%', height: '1.5px', background: '#94a3b8', display: 'block' }} />
  </span>
);

const InvoicePreview: React.FC<Props> = ({ invoice, business, client, onClose, onEdit, onSave, onPrev, onNext, currentIndex, totalCount }) => {
  const [isPngExporting,  setIsPngExporting]  = useState(false);
  const [isPdfExporting,  setIsPdfExporting]  = useState(false);
  const [isSharing,       setIsSharing]       = useState(false);
  const [isCopying,       setIsCopying]       = useState(false);
  const [copyDone,        setCopyDone]        = useState(false);
  const [editMode,        setEditMode]        = useState(false);
  const [waModal,         setWaModal]         = useState<{ message: string } | null>(null);
  const [draft,           setDraft]           = useState<Invoice>(invoice);
  const [invoiceZoom,     setInvoiceZoom]     = useState(1);
  const scaleWrapRef = useRef<HTMLDivElement>(null);
  const clientFileName = invoice.clientName.trim().replace(/\s+/g, '_');

  // Lejo zoom-in/out me touch kur preview është hapur
  useEffect(() => {
    const vp = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
    const original = vp?.content || '';
    if (vp) vp.content = 'width=device-width, initial-scale=1.0';
    return () => { if (vp) vp.content = original; };
  }, []);

  // Shkallëzo faturën që të përshtahet me gjerësinë e ekranit
  useEffect(() => {
    const update = () => {
      if (!scaleWrapRef.current) return;
      const containerW = scaleWrapRef.current.offsetWidth;
      const invoiceW = 794; // 210mm @ 96dpi
      setInvoiceZoom(Math.min(1, containerW / invoiceW));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const enterEdit = () => { setDraft(invoice); setEditMode(true); };
  const cancelEdit = () => { setDraft(invoice); setEditMode(false); };

  const updateDraftItem = (idx: number, field: 'quantity' | 'price' | 'name', val: string | number) => {
    const newItems = draft.items.map((it, i) => {
      if (i !== idx) return it;
      const q = field === 'quantity' ? Number(val) : it.quantity;
      const p = field === 'price'    ? Number(val) : it.price;
      const n = field === 'name'     ? String(val) : it.name;
      return { ...it, name: n, quantity: q, price: p, total: q * p };
    });
    const newSubtotal = newItems.reduce((s, it) => s + it.total, 0);
    setDraft(d => ({ ...d, items: newItems, subtotal: newSubtotal, total: newSubtotal }));
  };

  const handleSaveDraft = () => {
    const balDue = draft.subtotal + (draft.previousBalance || 0) - (draft.amountPaid || 0);
    const status = balDue <= 0 ? 'E paguar' as const : 'Pa paguar' as const;
    const saved: Invoice = { ...draft, status };
    onSave?.(saved);
    setEditMode(false);
  };

  const inv = editMode ? draft : invoice;

  // ── Hap print preview (A4 ose 80mm) ──────────────────────────────────────
  const handlePrint = async (format: 'A4' | '80mm') => {
    document.body.classList.remove('format-80mm');

    let styleEl = document.getElementById('print-page-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'print-page-style';
      document.head.appendChild(styleEl);
    }

    const tw = business.thermalWidth ?? 80;

    if (format === '80mm') {
      styleEl.textContent = `@page { size: ${tw}mm auto !important; margin: 2mm !important; }`;
      document.body.classList.add('format-80mm');
    } else {
      styleEl.textContent = '@page { size: A4 portrait; margin: 0; }';
    }

    // Prit rirenderin e DOM
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    await new Promise(r => setTimeout(r, 400));

    const eAPI = (window as any).electronAPI;
    if (eAPI?.printWithDialog) {
      const opts: any = { silent: false, printBackground: true };
      if (format === '80mm') {
        const rollEl = document.querySelector<HTMLElement>('.roll-only');
        const h = rollEl ? Math.ceil(rollEl.scrollHeight * 0.2646) + 10 : 400;
        opts.pageSize = { width: tw * 1000, height: Math.max(h, 100) * 1000 };
      } else {
        opts.pageSize = 'A4';
      }
      await eAPI.printWithDialog(opts);
    } else {
      window.print();
    }

    setTimeout(() => {
      document.body.classList.remove('format-80mm');
      if (styleEl) styleEl.textContent = '';
    }, 2000);
  };

  // ── PNG → ruaj në Desktop ─────────────────────────────────────────────────
  const exportPNG = async () => {
    if (isPngExporting) return;
    setIsPngExporting(true);
    try {
      const blob = await captureInvoiceBlob();
      if (!blob) return;
      const fileName = clientFileName + '_fatura.png';
      const eAPI = (window as any).electronAPI;
      if (eAPI?.saveToDesktop) {
        const ab = await blob.arrayBuffer();
        await eAPI.saveToDesktop(Array.from(new Uint8Array(ab)), fileName);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = fileName; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    } finally { setIsPngExporting(false); }
  };

  // ── PDF → ruaj në Desktop ─────────────────────────────────────────────────
  const exportPDF = async () => {
    if (isPdfExporting) return;
    setIsPdfExporting(true);
    try {
      const fileName = clientFileName + '_fatura.pdf';
      const eAPI = (window as any).electronAPI;
      if (eAPI?.savePdf) {
        // Electron: printToPDF → ruaj në Desktop
        // Ngarko PDF nëpërmjet html2pdf dhe kalo buffer-in
        const element = document.getElementById('invoice-printable');
        if (!element) return;
        const opt = {
          margin: 0,
          filename: fileName,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 3, useCORS: true, allowTaint: true, width: 794, windowWidth: 1280, onclone: (doc: any) => {
            const el = doc.getElementById('invoice-printable');
            if (el) { el.style.transform = 'none'; el.style.boxShadow = 'none'; el.style.width = '794px'; el.style.minWidth = '794px'; if (el.parentElement) { el.parentElement.style.zoom = '1'; el.parentElement.style.transform = 'none'; el.parentElement.style.width = '794px'; } el.querySelectorAll('.roll-only').forEach((e: any) => e.style.display='none'); el.querySelectorAll('.roll-hide').forEach((e: any) => e.style.display='flex'); }
          }},
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        };
        const pdfBlob: Blob = await html2pdf().set(opt).from(element).outputPdf('blob');
        const ab = await pdfBlob.arrayBuffer();
        await eAPI.savePdf(Array.from(new Uint8Array(ab)), fileName);
      } else {
        // Browser fallback
        const element = document.getElementById('invoice-printable');
        if (!element) return;
        const opt = {
          margin: 0, filename: fileName,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 3, useCORS: true, allowTaint: true, width: 794, windowWidth: 1280, onclone: (doc: any) => {
            const el = doc.getElementById('invoice-printable');
            if (el) { el.style.transform = 'none'; el.style.boxShadow = 'none'; el.style.width = '794px'; el.style.minWidth = '794px'; if (el.parentElement) { el.parentElement.style.zoom = '1'; el.parentElement.style.transform = 'none'; el.parentElement.style.width = '794px'; } el.querySelectorAll('.roll-only').forEach((e: any) => e.style.display='none'); el.querySelectorAll('.roll-hide').forEach((e: any) => e.style.display='flex'); }
          }},
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        };
        await html2pdf().set(opt).from(element).save();
      }
    } finally { setIsPdfExporting(false); }
  };

  // ── WhatsApp share ────────────────────────────────────────────────────────
  const copyToClipboard = async () => {
    if (isCopying) return;
    setIsCopying(true);
    try {
      const blob = await captureInvoiceBlob();
      if (!blob) return;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2500);
    } catch (e: any) {
      console.error(e);
    } finally {
      setIsCopying(false);
    }
  };

  const buildWaMessage = () => {
    const rawBalDue = (inv.subtotal + (inv.previousBalance || 0)) - (inv.amountPaid || 0) - (inv.pointsValue || 0);
    const balDue = isRetailClient ? Math.min(rawBalDue, 0) : rawBalDue;
    const curr = inv.currency === 'EUR' ? '€' : 'L';
    const lines: string[] = [
      `Përshëndetje ${inv.clientName}! 👋`,
      ``,
      `📄 *Fatura #${inv.invoiceNumber}*`,
      `📅 Datë: ${inv.date.split('-').reverse().join('/')}`,
      `💰 Vlera: ${inv.subtotal.toLocaleString('sq-AL')} ${curr}`,
    ];
    if ((inv.previousBalance || 0) > 0) lines.push(`⚠️ Balancë e mëparshme: ${inv.previousBalance!.toLocaleString('sq-AL')} ${curr}`);
    if ((inv.amountPaid || 0) > 0) lines.push(`✅ Paguar: ${inv.amountPaid!.toLocaleString('sq-AL')} ${curr}`);
    if (balDue > 0) lines.push(`🔴 Mbetet: *${balDue.toLocaleString('sq-AL')} ${curr}*`);
    else lines.push(`🟢 *E paguar plotësisht*`);
    lines.push(``, `Faleminderit! 🙏`);
    return lines.join('\n');
  };

  const sendWhatsApp = () => {
    setWaModal({ message: buildWaMessage() });
  };

  const confirmSendWhatsApp = async (message: string) => {
    setWaModal(null);
    if (isSharing) return;
    setIsSharing(true);
    try {
      const rawPhone = client?.phone || inv.clientPhone || '';
      const phone = rawPhone.replace(/[^\d]/g, '');
      const intlPhone = phone.startsWith('0') ? '355' + phone.slice(1) : phone;

      // Provo Web Share API me PNG (Android/iOS)
      const blob = await captureInvoiceBlob();
      if (blob) {
        const fileName = clientFileName + '_fatura.png';
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: fileName, text: message || undefined });
            return;
          } catch (e: any) {
            if (e?.name === 'AbortError') return;
          }
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = fileName; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }

      setTimeout(() => {
        const encoded = message.trim() ? encodeURIComponent(message) : '';
        const waUrl = intlPhone
          ? `https://wa.me/${intlPhone}${encoded ? '?text=' + encoded : ''}`
          : `https://wa.me/${encoded ? '?text=' + encoded : ''}`;
        window.open(waUrl, '_blank');
      }, 600);

    } catch (e: any) {
      console.error(e);
    } finally {
      setIsSharing(false);
    }
  };

  const balanceDue = (inv.subtotal + (inv.previousBalance || 0)) - (inv.amountPaid || 0) - (inv.pointsValue || 0);
  const normalize80 = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const isRetailClient = !inv.clientId || inv.clientId === 'manual'
    || normalize80(inv.clientName || '').includes('rastesor')
    || normalize80(inv.clientName || '').includes('pakice');
  // Për PAKICE: pagesa e pjesshme nuk shfaqet si borxh — trajtohet si e paguar
  const displayedBalance = isRetailClient ? Math.min(balanceDue, 0) : balanceDue;
  const isSurplus = displayedBalance < 0;
  const isPaidInFull = displayedBalance <= 0;

  const getCurrency = (type: 'short' | 'full' = 'full') => {
    if (inv.currency === 'EUR') return type === 'short' ? '€' : 'EURO';
    return type === 'short' ? 'L' : 'Lekë';
  };

  // Kap PNG me html-to-image (SVG foreignObject) — identik me preview
  const captureInvoiceBlob = async (): Promise<Blob | null> => {
    const source = document.getElementById('invoice-printable');
    if (!source) return null;

    await document.fonts.ready;

    const A4_W = 794;
    const A4_H = 1123;
    const PAD  = 20;

    // Hiq zoom nga prindi përkohësisht
    const zoomParent = source.parentElement as HTMLElement | null;
    const origZoom = zoomParent ? (zoomParent.style as any).zoom : '';
    if (zoomParent) (zoomParent.style as any).zoom = '1';

    await new Promise(r => requestAnimationFrame(r));
    await new Promise(r => requestAnimationFrame(r));

    // Fshi .roll-only, shfaq .roll-hide para kapjes
    const rollOnly = source.querySelectorAll<HTMLElement>('.roll-only');
    const rollHide = source.querySelectorAll<HTMLElement>('.roll-hide');
    rollOnly.forEach(e => { e.dataset.origDisplay = e.style.display; e.style.display = 'none'; });
    rollHide.forEach(e => { e.dataset.origDisplay = e.style.display; e.style.display = 'flex'; });

    let blob: Blob | null = null;
    try {
      const fontEmbedCSS = await getFontEmbedCSS(source).catch(() => '');
      const dataUrl = await toPng(source, {
        pixelRatio: 3,
        width: A4_W,
        height: A4_H,
        style: { boxShadow: 'none', margin: '0' },
        fontEmbedCSS,
      });
      const res = await fetch(dataUrl);
      blob = await res.blob();
    } finally {
      // Rivendos
      if (zoomParent) (zoomParent.style as any).zoom = origZoom;
      rollOnly.forEach(e => { e.style.display = e.dataset.origDisplay ?? ''; });
      rollHide.forEach(e => { e.style.display = e.dataset.origDisplay ?? 'none'; });
    }

    if (!blob) return null;

    // Shto kornizë të bardhë (PAD px) rreth A4
    const img = await createImageBitmap(blob);
    const final = document.createElement('canvas');
    final.width  = img.width + PAD * 2 * 3;
    final.height = img.height + PAD * 2 * 3;
    const ctx = final.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, final.width, final.height);
    ctx.drawImage(img, PAD * 3, PAD * 3);

    return new Promise<Blob | null>(res => final.toBlob(res, 'image/png'));
  };

  const displayCity = inv.clientCity || client?.city || 'TIRANË';
  const isV2 = (business.invoiceTemplate || 1) === 6;
  const rt = (business.invoiceTemplate || 1) as 1|2|3|4|5|6; // template për faturën 80mm

  // Mapping fatura ekzistuese → InvoiceV2
  const buildV2Invoice = () => {
    const balanceDue = (inv.subtotal + (inv.previousBalance || 0)) - (inv.amountPaid || 0);
    return {
      number: inv.invoiceNumber,
      date: inv.date,
      client: { name: inv.clientName, city: inv.clientCity || client?.city },
      loyaltyPoints: client?.points != null ? client.points : undefined,
      items: inv.items.map(it => ({
        code: (it as any).code ?? '',
        name: it.name,
        qty: it.quantity,
        price: it.price,
        total: it.total,
      })),
      subtotal: inv.subtotal,
      previousBalance: inv.previousBalance || 0,
      paid: inv.amountPaid || 0,
      due: balanceDue,
      currency: inv.currency === 'EUR' ? 'EUR' : 'LEK' as any,
    };
  };

  // Label-et e editueshmë
  const lArt = business.labelArtikulli  ?? 'ARTIKULLI';
  const lSas = business.labelSasia      ?? 'SASIA';
  const lCmi = business.labelCmimi      ?? 'ÇMIMI';
  const lTot = business.labelTotali     ?? 'TOTALI';
  const lNen = business.labelNentotali  ?? 'NËNTOTALI';
  const lGje = business.labelGjendja    ?? 'GJENDJA';
  const lPag = business.labelPaguar     ?? 'PAGUAR';
  const lDet = business.labelDetyrimi   ?? 'DETYRIMI';
  const lTep = business.labelTeprica    ?? 'TEPRICA';
  const lFat = business.labelFature     ?? 'FATURË';
  const lKli = business.labelKlienti    ?? 'KLIENTI';
  const lFal = business.labelFaleminderit ?? 'FALEMINDERIT QË NA BESUAT!';

  return (
    <div className="fixed inset-0 bg-slate-900/95 backdrop-blur-sm z-[300] flex flex-col items-center overflow-y-auto py-10 px-4"
         onClick={onClose}>
      <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[310] print:hidden w-[794px]" onClick={e => e.stopPropagation()}>
        <div className="relative bg-white/90 backdrop-blur-md px-2 py-1.5 rounded-2xl shadow-xl shadow-slate-200/80 border border-slate-100 flex items-center justify-center gap-1 w-full">
          {editMode ? (
            <>
              <ToolBtn onClick={handleSaveDraft} color="dark" icon={<Save size={14}/>} label="Ruaj"/>
              <ToolBtn onClick={cancelEdit} color="amber" icon={<RotateCcw size={13}/>} label="Anulo"/>
            </>
          ) : (
            <>
              <ToolBtn onClick={exportPNG} color="emerald" icon={isPngExporting ? <Loader2 size={14} className="animate-spin"/> : <ImageIcon size={14}/>} label="PNG"/>
              <ToolBtn onClick={exportPDF} color="rose" icon={isPdfExporting ? <Loader2 size={14} className="animate-spin"/> : <FileCheck size={14}/>} label="PDF"/>
              <ToolBtn onClick={copyToClipboard} disabled={isCopying} color={copyDone ? 'indigo' : 'slate'} icon={isCopying ? <Loader2 size={14} className="animate-spin"/> : copyDone ? <Check size={14}/> : <Copy size={14}/>} label={copyDone ? '✓ Kopjuar' : 'Kopjo'} title="Kopjo foton — paste në WhatsApp me Ctrl+V"/>
              <ToolBtn onClick={sendWhatsApp} disabled={isSharing} color="green" icon={isSharing ? <Loader2 size={14} className="animate-spin"/> : <Send size={14}/>} label="WhatsApp"/>
              <Sep/>
              <ToolBtn onClick={() => handlePrint('A4')} color="dark" icon={<Printer size={14}/>} label="A4"/>
              <ToolBtn onClick={() => handlePrint('80mm')} color="ghost" icon={<Printer size={14}/>} label="80mm"/>
              <Sep/>
              <ToolBtn onClick={() => onEdit(invoice)} color="amber" icon={<Pencil size={13}/>} label="Edito"/>
            </>
          )}
          {(onPrev || onNext) && !editMode && (
            <>
              <Sep/>
              <button onClick={onPrev} disabled={!onPrev} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all disabled:opacity-25"><ChevronLeft size={17}/></button>
              {totalCount != null && currentIndex != null && (
                <span className="text-[10px] font-semibold text-slate-400 tabular-nums px-0.5">{currentIndex + 1}/{totalCount}</span>
              )}
              <button onClick={onNext} disabled={!onNext} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all disabled:opacity-25"><ChevronRight size={17}/></button>
            </>
          )}
          <div className="absolute right-2 flex items-center gap-1">
            <Sep/>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-all"><X size={18}/></button>
          </div>
        </div>
      </div>

      <div ref={scaleWrapRef} className="mt-16 print:mt-0 w-full flex justify-center">
        <div style={{ zoom: invoiceZoom }} className="print:zoom-[1]" onClick={e => e.stopPropagation()}>
        <div id="invoice-printable" className="bg-white shadow-2xl print:shadow-none flex flex-col" style={isV2 ? { width: '794px', minHeight: '1123px', padding: 0, position: 'relative', boxSizing: 'border-box', overflow: 'hidden' } : { width: '210mm', minHeight: '297mm', padding: '10mm 15mm', position: 'relative', boxSizing: 'border-box', overflow: 'hidden' }}>

          {/* Template Intal v2 */}
          {isV2 && (
            <div className="iv2-root" dangerouslySetInnerHTML={{ __html: renderInvoiceV2(buildV2Invoice(), {
              company: { logoUrl: intalLogoWhite },
              watermark: business.watermarkUrl ? undefined : false,
              itemFontSize: business.itemFontSize || 12,
              itemFont: business.itemFont || undefined,
            }) }} />
          )}

          {/* Template klasik (1-5) */}
          {!isV2 && <>
          {/* Watermark */}
          {business.watermarkUrl && (
            <div style={{
              position: 'absolute',
              left: `${business.watermarkX ?? 50}%`,
              top: `${business.watermarkY ?? 50}%`,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
              zIndex: 0,
            }}>
              <img src={business.watermarkUrl} alt="" style={{ width: `${(business.watermarkSize ?? 60) * 1.98}px`, maxWidth: 'calc(210mm - 30mm)', opacity: (business.watermarkOpacity ?? 20) / 100, objectFit: 'contain', display: 'block' }} />
            </div>
          )}

          {/* FORMATI A4 */}
          <div className="roll-hide flex-1 flex flex-col" style={{ position: 'relative', zIndex: 1 }}>
            <div className="flex justify-between items-start mb-4">
              <div className="space-y-1.5">
                <div className="flex flex-col">
                  {business.logoUrl ? <img src={business.logoUrl} alt="Logo" className="h-16 object-contain" /> : <><span className="text-4xl font-black text-[#D81B60] tracking-tighter italic leading-none">INTAL<sup className="text-xs">®</sup></span><span className="text-[8px] font-black text-slate-900 uppercase tracking-[0.2em] mt-0.5 ml-0.5">ALBANIAN UNDERWEAR</span></>}
                </div>
                <div className="space-y-0.5">
                  <p className="text-[8px] font-black text-[#D81B60] uppercase tracking-widest">{business.slogan || 'CILËSIA ËSHTË PRIORITETI YNË'}</p>
                  <p className="text-[8px] font-bold text-slate-700 uppercase leading-none">{business.address}</p>
                  <p className="text-[8px] font-bold text-slate-700 leading-none">Tel: {business.phone}</p>
                  {business.website && <p className="text-[8px] font-bold text-slate-700 leading-none">{business.website}</p>}
                </div>
              </div>
              <div className="relative flex flex-col items-end pt-2">
                <h1 className="text-4xl font-black text-slate-800 uppercase tracking-tight mb-1 z-20 relative px-2 bg-white/80">{lFat}</h1>
                <div className="w-44 py-2 bg-slate-50 border border-slate-100 rounded-xl flex flex-col items-center justify-center gap-0.5 shadow-sm z-10">
                  {editMode
                    ? <input className="text-xs font-black text-slate-900 text-center bg-white border border-indigo-300 rounded px-2 py-0.5 w-32 outline-none" value={draft.invoiceNumber} onChange={e => setDraft(d => ({...d, invoiceNumber: e.target.value}))} />
                    : <span className="text-xs font-black text-slate-900">NR. {inv.invoiceNumber}</span>
                  }
                  <div className="flex flex-col items-center">
                    {editMode
                      ? <input type="date" max="9999-12-31" className="text-[10px] font-black text-indigo-600 bg-white border border-indigo-300 rounded px-1 py-0.5 outline-none mt-0.5" value={draft.date.split('T')[0]} onChange={e => setDraft(d => ({...d, date: e.target.value + 'T00:00:00'}))} />
                      : <><span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">DATA: {formatDate(inv.date)}</span>
                         <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">ORA: {formatTime(inv.date)}</span></>
                    }
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-5">
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[8px] font-black text-[#D81B60] uppercase tracking-widest mb-1">{lKli}:</p>
                <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight leading-none mb-1">{invoice.clientName}</h3>
                <p className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-1.5 mt-1">{displayCity}</p>
              </div>
              <div className="flex flex-col items-end gap-2 mt-0">
                <div className={`p-2 rounded-xl w-40 text-center border ${isSurplus ? 'bg-amber-50 border-amber-100' : isPaidInFull ? 'bg-emerald-50 border-emerald-100' : 'bg-rose-50 border-rose-100'}`}>
                  <p className={`text-[8px] font-black uppercase tracking-widest mb-0.5 ${isSurplus ? 'text-amber-600' : isPaidInFull ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {isSurplus ? lTep : lDet}
                  </p>
                  <p className={`text-[15px] font-black leading-none ${isSurplus ? 'text-amber-600' : isPaidInFull ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {Math.abs(displayedBalance).toLocaleString()} {inv.currency === 'EUR' ? 'EURO' : 'LEKË'}
                  </p>
                </div>
                {!isRetailClient && client && (
                  <div className="bg-amber-50 border border-amber-200 p-1.5 rounded-xl w-40 text-center space-y-0.5">
                    <div className="flex items-center justify-center gap-1">
                      <Star size={9} className="text-amber-500" fill="currentColor" />
                      <p className="text-[7px] font-black text-amber-600 uppercase tracking-widest">Pikë Besnikërie</p>
                    </div>
                    {inv.pointsUsed && inv.pointsUsed > 0 ? (
                      <p className="text-[7px] font-black text-amber-700 uppercase tracking-widest">Zbritur: <span className="text-amber-900">{inv.pointsUsed} pikë</span></p>
                    ) : null}
                    <p className="text-[7px] font-black text-slate-500 uppercase tracking-widest">Gjendja: <span className="text-slate-800 font-black">{client.points ?? 0} pikë</span></p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 mt-1">
              {(() => {
                const tpl = business.invoiceTemplate || 1;
                const fsNum = business.itemFontSize || 10;
                const fs = `${fsNum}px`;
                const fsSub = `${fsNum - 1}px`;
                const ff = business.itemFont || 'Inter, sans-serif';
                const items = inv.items;

                const editInput = (idx: number, field: 'quantity'|'price', val: number) => (
                  <input
                    type="number" min="0" step="any"
                    defaultValue={val}
                    onBlur={e => updateDraftItem(idx, field, e.target.value)}
                    style={{ width: field === 'quantity' ? '50px' : '70px', border: '1px solid #a5b4fc', borderRadius: '4px', padding: '1px 4px', fontWeight: 900, fontSize: fs, fontFamily: ff, textAlign: 'center', outline: 'none', background: '#eef2ff' }}
                  />
                );

                if (tpl === 1) return (
                  <table className="w-full border-collapse">
                    <thead><tr style={{ background: '#0F172A', color: '#fff', fontSize: '11px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em' }}><th style={{ padding: '5px 12px', textAlign: 'left', width: '50%' }}>{lArt}</th><th style={{ padding: '5px 8px', textAlign: 'center' }}>{lSas}</th><th style={{ padding: '5px 12px', textAlign: 'center' }}>{lCmi}</th><th style={{ padding: '5px 12px', textAlign: 'right' }}>{lTot}</th></tr></thead>
                    <tbody style={{ borderBottom: '1px solid #e2e8f0' }}>
                      {items.map((item, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '5px 12px', fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>{item.name}</td>
                          <td style={{ padding: '5px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#475569' }}>{editMode ? editInput(i,'quantity',item.quantity) : item.quantity}</td>
                          {item.originalPrice && item.originalPrice !== item.price
                            ? <td style={{ padding: '5px 12px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#475569' }}><StrikePrice orig={item.originalPrice!} curr={getCurrency('short')} /><span style={{fontWeight:900}}>{editMode ? editInput(i,'price',item.price) : <>{item.price.toLocaleString()} {getCurrency('short')}</>}</span></td>
                            : <td style={{ padding: '5px 12px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#475569' }}>{editMode ? editInput(i,'price',item.price) : <>{item.price.toLocaleString()} {getCurrency('short')}</>}</td>
                          }
                          <td style={{ padding: '5px 12px', textAlign: 'right', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#0f172a' }}>{item.total.toLocaleString()} {getCurrency('short')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );

                if (tpl === 2) return (
                  <table className="w-full border-collapse">
                    <thead><tr style={{ background: '#e2e8f0', fontSize: '10px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.08em' }}><th style={{ padding: '3px 8px', textAlign: 'left', width: '50%' }}>{lArt}</th><th style={{ padding: '3px 6px', textAlign: 'center' }}>{lSas}</th><th style={{ padding: '3px 8px', textAlign: 'center' }}>{lCmi}</th><th style={{ padding: '3px 8px', textAlign: 'right' }}>{lTot}</th></tr></thead>
                    <tbody>
                      {items.map((item, i) => (
                        <tr key={i} style={{ borderBottom: '0.5px solid #f1f5f9' }}>
                          <td style={{ padding: '2px 8px', fontSize: fs, fontFamily: ff, fontWeight: 700, textTransform: 'uppercase', color: '#334155', lineHeight: 1.2 }}>{item.name}</td>
                          <td style={{ padding: '2px 6px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 700, color: '#64748b' }}>{item.quantity}</td>
                          {item.originalPrice && item.originalPrice !== item.price
                            ? <td style={{ padding: '2px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 700, color: '#64748b' }}><StrikePrice orig={item.originalPrice!} curr={getCurrency('short')} /><span style={{fontWeight:700}}>{item.price.toLocaleString()} {getCurrency('short')}</span></td>
                            : <td style={{ padding: '2px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 700, color: '#64748b' }}>{item.price.toLocaleString()} {getCurrency('short')}</td>
                          }
                          <td style={{ padding: '2px 8px', textAlign: 'right', fontSize: fs, fontFamily: ff, fontWeight: 700, color: '#0f172a' }}>{item.total.toLocaleString()} {getCurrency('short')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );

                if (tpl === 3) return (
                  <div style={{ borderTop: '1px solid #e2e8f0' }}>
                    {items.map((item, i) => (
                      <div key={i} style={{ borderBottom: '1px solid #f1f5f9', padding: '4px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b', lineHeight: 1.2 }}>{item.name}</div>
                          <div style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#64748b', marginTop: '1px' }}>
                            {item.quantity} × {item.originalPrice && item.originalPrice !== item.price
                              ? <><StrikePrice orig={item.originalPrice!} curr="" style={{ marginRight:'2px' }} /><span style={{fontWeight:900,color:'#475569'}}>{item.price.toLocaleString()}</span></>
                              : item.price.toLocaleString()
                            } {getCurrency('short')}
                          </div>
                        </div>
                        <div style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap' }}>{item.total.toLocaleString()} {getCurrency('short')}</div>
                      </div>
                    ))}
                  </div>
                );

                if (tpl === 4) return (
                  <table className="w-full border-collapse">
                    <thead><tr style={{ background: '#0F172A', color: '#fff', fontSize: '11px', fontWeight: 900, textTransform: 'uppercase' }}><th style={{ padding: '5px 12px', textAlign: 'left', width: '50%' }}>{lArt}</th><th style={{ padding: '5px 8px', textAlign: 'center' }}>{lSas}</th><th style={{ padding: '5px 12px', textAlign: 'center' }}>{lCmi}</th><th style={{ padding: '5px 12px', textAlign: 'right' }}>{lTot}</th></tr></thead>
                    <tbody>
                      {items.map((item, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? '#f8fafc' : '#ffffff' }}>
                          <td style={{ padding: '5px 12px', fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>{item.name}</td>
                          <td style={{ padding: '5px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#475569' }}>{item.quantity}</td>
                          {item.originalPrice && item.originalPrice !== item.price
                            ? <td style={{ padding: '5px 12px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#475569' }}><StrikePrice orig={item.originalPrice!} curr={getCurrency('short')} /><span style={{fontWeight:900}}>{item.price.toLocaleString()} {getCurrency('short')}</span></td>
                            : <td style={{ padding: '5px 12px', textAlign: 'center', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#475569' }}>{item.price.toLocaleString()} {getCurrency('short')}</td>
                          }
                          <td style={{ padding: '5px 12px', textAlign: 'right', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#0f172a' }}>{item.total.toLocaleString()} {getCurrency('short')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );

                // tpl === 5: Modern
                return (
                  <div>
                    {items.map((item, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '3px solid #4f46e5', paddingLeft: '8px', marginBottom: '4px', gap: '8px' }}>
                        <div style={{ flex: 1 }}>
                          <span style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>{item.name}</span>
                          <span style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#64748b', marginLeft: '6px' }}>
                            {item.quantity} × {item.originalPrice && item.originalPrice !== item.price
                              ? <><StrikePrice orig={item.originalPrice!} curr="" style={{ marginRight:'2px' }} /><span style={{fontWeight:900,color:'#4f46e5'}}>{item.price.toLocaleString()}</span></>
                              : item.price.toLocaleString()
                            }
                          </span>
                        </div>
                        <span style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#4f46e5', whiteSpace: 'nowrap' }}>{item.total.toLocaleString()} {getCurrency('short')}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="mt-4">
              <div className="flex justify-between items-end mb-4 gap-10">
                <div className="flex-1 self-start">
                   {editMode
                     ? <div className="bg-slate-50 p-4 rounded-2xl border border-indigo-200 max-w-sm"><p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5">SHËNIME:</p><textarea rows={3} className="w-full text-[10px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1 outline-none resize-none" value={draft.notes || ''} onChange={e => setDraft(d => ({...d, notes: e.target.value || undefined}))} /></div>
                     : inv.notes && (<div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 max-w-sm"><p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1.5">SHËNIME:</p><p className="text-[10px] font-bold text-slate-700 whitespace-pre-wrap leading-relaxed italic">{inv.notes}</p></div>)
                   }
                   <div className="flex items-center gap-6 mt-4">
                      <div className="flex items-center gap-1.5"><Instagram size={14} className="text-slate-900" /><p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">@INTALALBANIA</p></div>
                      {business.qrCodeUrl && (
                        <div className="bg-white p-1 border border-slate-100 rounded-lg shadow-sm">
                          <img src={business.qrCodeUrl} alt="QR Code" className="h-12 w-12 object-contain grayscale" />
                        </div>
                      )}
                   </div>
                </div>
                <div className="shrink-0 bg-white border-2 border-slate-900 rounded-[20px] overflow-hidden" style={{minWidth:'220px'}}>
                  {/* PAKICE me pagesë të pjesshme: shfaq vetëm Shuma + PAGUAR bold */}
                  {isRetailClient && (inv.amountPaid || 0) > 0 && balanceDue > 0 ? (
                    <div className="p-3 space-y-1.5">
                      <div className="flex justify-between items-center text-slate-400 text-[11px] font-black uppercase tracking-widest">
                        <span>SHUMA:</span>
                        <span className="text-slate-900 text-[13px]">{inv.subtotal.toLocaleString()} {getCurrency('short')}</span>
                      </div>
                      <div className="flex justify-between items-center border-t border-slate-900 pt-2 mt-1">
                        <span className="text-[13px] font-black uppercase tracking-widest text-slate-900">PAGUAR:</span>
                        <span className="text-[15px] font-black text-slate-900">{(inv.amountPaid || 0).toLocaleString()} {getCurrency('short')}</span>
                      </div>
                    </div>
                  ) : (
                   <>
                   <div className="p-3 space-y-1.5">
                      <div className="flex justify-between items-center text-slate-400 text-[11px] font-black uppercase tracking-widest"><span>{lNen}:</span><span className="text-slate-900 text-[13px]">{inv.subtotal.toLocaleString()} {getCurrency('short')}</span></div>
                      {(inv.previousBalance !== 0 || editMode) && (
                        <div className="flex justify-between items-center text-amber-600 text-[11px] font-black uppercase tracking-widest">
                          <span>{inv.previousBalanceLabel?.replace(/\(\+\)/g, '').trim() || lGje}:</span>
                          {editMode
                            ? <input type="number" step="any" defaultValue={draft.previousBalance || 0} onBlur={e => setDraft(d => ({...d, previousBalance: Number(e.target.value)}))} className="w-24 text-right border border-amber-300 rounded px-1 py-0.5 text-[11px] font-black bg-amber-50 outline-none" />
                            : <span className="text-[13px]">{inv.previousBalance.toLocaleString()} {getCurrency('short')}</span>
                          }
                        </div>
                      )}
                      {(inv.amountPaid !== 0 || editMode) && (
                        <div className="flex justify-between items-center text-blue-600 text-[11px] font-black uppercase tracking-widest">
                          <span>{inv.amountPaidLabel?.replace(/\(\-\)/g, '').trim() || lPag}:</span>
                          {editMode
                            ? <input type="number" step="any" defaultValue={draft.amountPaid || 0} onBlur={e => setDraft(d => ({...d, amountPaid: Number(e.target.value)}))} className="w-24 text-right border border-blue-300 rounded px-1 py-0.5 text-[11px] font-black bg-blue-50 outline-none" />
                            : <span className="text-[13px]">- {inv.amountPaid.toLocaleString()} {getCurrency('short')}</span>
                          }
                        </div>
                      )}
                      {inv.pointsValue && inv.pointsValue > 0 && !isRetailClient ? (
                        <div className="flex justify-between items-center text-amber-600 text-[11px] font-black uppercase tracking-widest">
                          <span>Paguar me pikë ({inv.pointsUsed} pikë):</span>
                          <span className="text-[13px]">- {inv.pointsValue.toLocaleString()} L</span>
                        </div>
                      ) : null}
                      {editMode && (
                        <div className="flex justify-between items-center text-emerald-600 text-[11px] font-black uppercase tracking-widest">
                          <span>DATA PAGESËS:</span>
                          <input type="date" max="9999-12-31" value={draft.paymentDate || ''} onChange={e => setDraft(d => ({...d, paymentDate: e.target.value || undefined}))} className="border border-emerald-300 rounded px-1 py-0.5 text-[10px] font-black bg-emerald-50 outline-none" />
                        </div>
                      )}
                   </div>
                   <div className={`px-3 py-2 flex items-center justify-between gap-2 border-t border-slate-900 ${isSurplus ? 'bg-amber-50' : isPaidInFull ? 'bg-emerald-50' : 'bg-rose-50'}`}>
                      <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest whitespace-nowrap shrink-0">{isSurplus ? `${lTep}:` : `${lDet}:`}</span>
                      <span className={`text-[15px] font-black tracking-tighter leading-none whitespace-nowrap ${isSurplus ? 'text-amber-600' : isPaidInFull ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {Math.abs(displayedBalance).toLocaleString()} {inv.currency === 'EUR' ? 'EURO' : 'LEKË'}
                      </span>
                   </div>
                   </>
                  )}
                </div>
              </div>
              <div className="text-center pt-3 border-t border-slate-100">
                <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest mb-0.5">{lFal}</p>
                <p className="text-[6px] font-bold text-slate-400 uppercase tracking-widest leading-relaxed max-w-lg mx-auto">RAPORTI I BESNIKËRISË: BLERJET GRUMBULLOJNË PIKË QË MUND TË PËRDOREN SI ZBRITJE NË TË ARDHMEN.</p>
              </div>
            </div>
          </div>
          </>}{/* /!isV2 */}
          
          {/* FORMATI 80MM (PRINTER THERMAL) - Përditësuar me +2pt font dhe layout të ri */}
          <div className="roll-only" style={{ width: '100%', padding: '0', color: '#000', fontFamily: 'Inter, sans-serif' }}>

             <div style={{
                textAlign: rt === 5 ? 'left' : 'center', marginBottom: '2px',
                ...(rt === 6 ? { background: '#000', color: '#fff', padding: '5px 4px', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties : {}),
                ...(rt === 5 ? { borderLeft: '4px solid #000', paddingLeft: '6px' } : {}),
             }}>
                <h2 style={{ fontSize: rt === 2 ? '13pt' : rt === 3 ? '15pt' : '17pt', margin: '0', fontWeight: rt === 3 ? '600' : '900', textTransform: 'uppercase', lineHeight: '1', letterSpacing: rt === 6 ? '1px' : undefined }}>{business.name}</h2>
                <div style={{ fontSize: rt === 2 ? '8pt' : '9pt', margin: '2px 0', lineHeight: '1.1' }}>{business.address}</div>
                <div style={{ fontSize: rt === 2 ? '8pt' : '9pt', fontWeight: 'bold' }}>Tel: {business.phone}</div>
                {business.website && <div style={{ fontSize: rt === 2 ? '8pt' : '9pt', fontWeight: 'bold' }}>{business.website}</div>}
             </div>

             <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

             <div style={{ fontSize: '10pt', marginBottom: '1px', display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>FATURË NR:</span>
                <span style={{ fontWeight: 'bold' }}>#{invoice.invoiceNumber}</span>
             </div>
             <div style={{ fontSize: '10pt', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                <span>DATA:</span>
                <span>{formatDate(invoice.date)}</span>
             </div>

             {!isRetailClient && (
             <div style={{ display: 'flex', border: '2px solid #000', marginBottom: '4px', overflow: 'hidden' }}>
                <div style={{ flex: '2.5', padding: '5px', display: 'flex', flexDirection: 'column', borderRight: '2px solid #000' }}>
                    <span style={{ fontSize: '7pt', fontWeight: '900', textTransform: 'uppercase', opacity: 0.8, marginBottom: '2px' }}>KLIENTI</span>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', flexWrap: 'wrap' }}>
                       <span style={{ fontSize: '11pt', fontWeight: '900', textTransform: 'uppercase', lineHeight: '1' }}>{invoice.clientName}</span>
                       <span style={{ fontSize: '11pt', fontWeight: 'normal', textTransform: 'uppercase', opacity: 0.85 }}>({displayCity})</span>
                    </div>
                </div>
                {client && (
                <div style={{ flex: '1', padding: '5px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', background: '#f8f8f8' }}>
                    <span style={{ fontSize: '7pt', fontWeight: '900', textTransform: 'uppercase', opacity: 0.8, marginBottom: '2px' }}>PIKËT</span>
                    <span style={{ fontSize: '15pt', fontWeight: '900', lineHeight: '1' }}>{client.points || 0}</span>
                </div>
                )}
             </div>
             )}

             <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

             <div style={{ marginBottom: '4px' }}>
                {rt === 6 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', background: '#000', color: '#fff', fontSize: '8pt', fontWeight: 900, padding: '2px 4px', marginBottom: '2px', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties}>
                    <span>{lArt}</span><span>{lSas} × {lCmi}</span><span>{lTot}</span>
                  </div>
                )}
                {invoice.items.map((item, i) => {
                  const priceEl = item.originalPrice && item.originalPrice !== item.price
                    ? <><StrikePrice orig={item.originalPrice!} curr="" style={{ marginRight:'2px', opacity:0.7 }} /><strong>{item.price.toLocaleString()}</strong></>
                    : item.price.toLocaleString();
                  const totalEl = <span style={{ fontWeight: 'bold' }}>{item.total.toLocaleString()} {getCurrency('short')}</span>;
                  if (rt === 2) return (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '4px', fontSize: '9pt', lineHeight: '1.15', borderBottom: '0.2px solid #ccc', padding: '1px 0' }}>
                      <span style={{ flex: 1, textTransform: 'uppercase' }}><b>{item.name}</b> {item.quantity}x{priceEl}</span>{totalEl}
                    </div>
                  );
                  if (rt === 3) return (
                    <div key={i} style={{ marginBottom: '4px' }}>
                      <div style={{ fontSize: '12pt', fontWeight: 900, textTransform: 'uppercase', lineHeight: '1.05' }}>{item.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}><span>Sasia: {item.quantity}</span>{totalEl}</div>
                    </div>
                  );
                  if (rt === 4) return (
                    <div key={i} style={{ background: i % 2 ? '#e6e6e6' : 'transparent', padding: '2px 3px', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties}>
                      <div style={{ fontSize: '11pt', fontWeight: 'bold', textTransform: 'uppercase', lineHeight: '1.05' }}>{item.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}><span>{item.quantity} x {priceEl}</span>{totalEl}</div>
                    </div>
                  );
                  if (rt === 5) return (
                    <div key={i} style={{ borderLeft: '3px solid #000', paddingLeft: '5px', marginBottom: '4px' }}>
                      <div style={{ fontSize: '11pt', fontWeight: 'bold', textTransform: 'uppercase', lineHeight: '1.05' }}>{item.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}><span>{item.quantity} x {priceEl}</span>{totalEl}</div>
                    </div>
                  );
                  if (rt === 6) return (
                    <div key={i} style={{ borderBottom: '1px dotted #000', padding: '2px 0' }}>
                      <div style={{ fontSize: '10.5pt', fontWeight: 900, textTransform: 'uppercase', lineHeight: '1.05' }}>{item.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}><span>{item.quantity} × {priceEl}</span>{totalEl}</div>
                    </div>
                  );
                  return (
                    <div key={i} style={{ marginBottom: '2px', borderBottom: '0.2px solid #eee' }}>
                      <div style={{ fontSize: '11.5pt', fontWeight: 'bold', textTransform: 'uppercase', lineHeight: '1' }}>{item.name}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5pt', paddingLeft: '2px', marginTop: '1px' }}>
                        <span>{item.quantity} x {priceEl}</span>{totalEl}
                      </div>
                    </div>
                  );
                })}
             </div>

             <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}></div>

             <div style={{ lineHeight: '1.4' }}>
                {(() => {
                  const rowStyle: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontWeight: '900', fontSize: '13pt', borderBottom: '0.5px solid #ccc', paddingBottom: '3px', marginBottom: '3px' };
                  const labelStyle: React.CSSProperties = { fontSize: '10pt', fontWeight: '900' };
                  const grandTotalRoll = invoice.subtotal + (invoice.previousBalance || 0);
                  return (<>
                    <div style={rowStyle}>
                      <span style={labelStyle}>SHUMA:</span>
                      <span>{grandTotalRoll.toLocaleString()} {getCurrency('short')}</span>
                    </div>
                    {!isPaidInFull && (invoice.amountPaid || 0) > 0 && (
                      <div style={rowStyle}>
                        <span style={labelStyle}>PAGUAR:</span>
                        <span>{invoice.amountPaid.toLocaleString()} {getCurrency('short')}</span>
                      </div>
                    )}
                    {!isPaidInFull && inv.pointsValue && inv.pointsValue > 0 && inv.clientId !== 'manual' ? (
                      <div style={rowStyle}>
                        <span style={labelStyle}>PIKË ({inv.pointsUsed}):</span>
                        <span>{inv.pointsValue.toLocaleString()} {getCurrency('short')}</span>
                      </div>
                    ) : null}
                    {!isPaidInFull && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontWeight: '900', fontSize: '16pt', marginTop: '4px', borderTop: '2px solid #000', paddingTop: '4px' }}>
                        <span style={{ fontSize: '11pt', fontWeight: '900' }}>{isSurplus ? 'TEPRICË:' : 'MBETJA:'}</span>
                        <span>{Math.abs(displayedBalance).toLocaleString()} {getCurrency('short')}</span>
                      </div>
                    )}
                  </>);
                })()}
             </div>

             {/* Statusi — gjithmonë shfaqet në fund */}
             <div style={{ marginTop: '8px', textAlign: 'center', border: '2px solid #000', padding: '4px', ...(rt === 6 || rt === 4 ? { background: '#000', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' } as React.CSSProperties : {}) }}>
                <span style={{ fontSize: isPaidInFull ? '16pt' : '14pt', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.5px', color: rt === 6 || rt === 4 ? '#fff' : '#000' }}>
                   {isPaidInFull ? '✓ PAGUAR' : '✗ PA PAGUAR'}
                </span>
             </div>

             {invoice.notes && (
               <div style={{ marginTop: '6px', fontSize: '9pt', fontStyle: 'italic', border: '1px dashed #ccc', padding: '3px', lineHeight: '1.1' }}>
                  <strong>SHËNIME:</strong> {invoice.notes}
               </div>
             )}

             {business.qrCodeUrl && (
                <div style={{ marginTop: '10px', textAlign: 'center' }}>
                   <img src={business.qrCodeUrl} alt="QR Code" style={{ maxWidth: '30mm', height: 'auto', margin: '0 auto', display: 'block', filter: 'grayscale(100%)' }} />
                </div>
             )}

             <div style={{ textAlign: 'center', fontSize: '9pt', fontWeight: 'bold', marginTop: '10px', borderTop: '1px dashed #000', paddingTop: '6px' }}>
                FALEMINDERIT! JU MIRËPRESIM PËRSËRI!
             </div>
          </div>
        </div>
        </div>{/* /zoom wrapper */}
      </div>
      {/* Modal WhatsApp */}
      {waModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm" onClick={() => setWaModal(null)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm mx-4 overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 px-6 py-4 bg-[#25D366]">
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white flex-shrink-0"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.126 1.533 5.862L.057 23.492a.5.5 0 0 0 .613.612l5.701-1.461A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818a9.806 9.806 0 0 1-5.032-1.388l-.361-.214-3.733.957.988-3.648-.235-.374A9.818 9.818 0 0 1 2.182 12C2.182 6.57 6.57 2.182 12 2.182c5.43 0 9.818 4.388 9.818 9.818 0 5.43-4.388 9.818-9.818 9.818z"/></svg>
              <div>
                <p className="text-white font-black text-sm">Dërgo në WhatsApp</p>
                <p className="text-green-100 text-[10px] font-bold">{client?.phone || inv.clientPhone || 'Pa numër'}</p>
              </div>
            </div>
            <div className="px-5 pt-4 pb-3">
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-2">Mesazhi (opsional)</label>
              <textarea
                value={waModal.message}
                onChange={e => setWaModal({ message: e.target.value })}
                rows={8}
                className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-700 font-medium focus:outline-none focus:border-green-400 focus:ring-2 focus:ring-green-100 resize-none leading-relaxed"
              />
              <button onClick={() => setWaModal({ message: '' })} className="text-[10px] font-black text-slate-400 hover:text-rose-500 transition-colors mt-1">
                🗑 Fshi mesazhin
              </button>
            </div>
            <div className="flex gap-3 px-5 pb-5">
              <button onClick={() => setWaModal(null)} className="flex-1 py-3 rounded-2xl border border-slate-200 text-[10px] font-black text-slate-600 uppercase tracking-widest hover:bg-slate-50 transition-all">Anulo</button>
              <button onClick={() => confirmSendWhatsApp(waModal.message)} className="flex-1 py-3 rounded-2xl bg-[#25D366] text-white text-[10px] font-black uppercase tracking-widest hover:bg-[#1da851] transition-all">Dërgo →</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoicePreview;
