
import React, { useRef, useState, useCallback } from 'react';
import { BusinessConfig, Invoice } from '../types';
import { Download, Upload, Info, Building2, Trash2, FileText, Play, X, Layers, Printer, QrCode, Zap, RefreshCw, Cloud, Monitor, LayoutGrid, Check, Type } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './SettingsPanel.css';
import { local } from '../utils/localDb';

const SAMPLE_INVOICE: Invoice = {
  id: 'sample',
  invoiceNumber: '5501',
  date: new Date().toISOString(),
  clientId: 'sample',
  clientName: 'ARDIAN FILANI',
  clientCity: 'TIRANË',
  clientPhone: '+355 69 123 456',
  currency: 'Lek',
  subtotal: 14200,
  tax: 0,
  previousBalance: 3000,
  previousBalanceLabel: 'Gjendja (+)',
  amountPaid: 10000,
  amountPaidLabel: 'Paguar (-)',
  total: 7200,
  status: 'Pa paguar',
  notes: 'Dorëzim i menjëhershëm.',
  items: [
    { itemId: '1', name: 'KËMISHË MESHKUJ', quantity: 10, price: 800, total: 8000 },
    { itemId: '2', name: 'BLUZE E ZEZË', quantity: 5, price: 600, total: 3000 },
    { itemId: '3', name: 'PANTALLONA SPORTIVE', quantity: 3, price: 500, total: 1500 },
    { itemId: '4', name: 'ÇORAPE KLASIKE (PAKETË)', quantity: 8, price: 150, total: 1200 },
    { itemId: '5', name: 'SHAPKA DIMRI', quantity: 2, price: 250, total: 500 },
  ],
};

const TEMPLATES: { id: 1|2|3|4|5|6; label: string; desc: string }[] = [
  { id: 1, label: 'Standard',  desc: 'Header i errët, kolonë klasike' },
  { id: 2, label: 'Kompakt',   desc: 'Rreshta të ngushtë, shkrim i vogël' },
  { id: 3, label: 'Lista',     desc: 'Pa tabelë, artikulli bold + sasia' },
  { id: 4, label: 'Striped',   desc: 'Rreshta me ngjyra alternative' },
  { id: 5, label: 'Modern',    desc: 'Vija anësore me ngjyrë, pa kufij' },
  { id: 6, label: 'Intal v2',  desc: 'Kokë e kuqe me logo, tabela profesionale' },
];

const FONTS = [
  { value: 'Inter, sans-serif',            label: 'Inter (Default)' },
  { value: '"Courier New", monospace',     label: 'Courier (Monospace)' },
  { value: 'Georgia, serif',              label: 'Georgia (Serif)' },
  { value: '"Arial Narrow", Arial, sans-serif', label: 'Arial Narrow' },
  { value: '"Times New Roman", serif',    label: 'Times New Roman' },
];

interface Props {
  config: BusinessConfig;
  onUpdate: (c: BusinessConfig) => void;
  onExport: () => void;
  onExportDemo: () => void;
  onImport: (file: File) => Promise<boolean>;
  onRestoreAutoBackup: () => boolean;
  onQRSync: () => void;
  onForceSyncToCloud: () => Promise<void>;
}

const LiveInvoicePaper: React.FC<{ invoice: Invoice; business: BusinessConfig; onUpdate?: (c: BusinessConfig) => void }> = ({ invoice, business, onUpdate }) => {
  const getCurrency = (type: 'short' | 'full' = 'full') => invoice.currency === 'EUR' ? (type === 'short' ? '€' : 'EURO') : (type === 'short' ? 'L' : 'Lekë');
  const balanceDue = (invoice.subtotal + (invoice.previousBalance || 0)) - (invoice.amountPaid || 0);
  const isSurplus = balanceDue < 0;
  const isPaidInFull = balanceDue <= 0;
  const tpl = business.invoiceTemplate || 1;
  const fs = `${business.itemFontSize || 10}px`;
  const ff = business.itemFont || 'Inter, sans-serif';

  const lArt  = business.labelArtikulli  ?? 'ARTIKULLI';
  const lSas  = business.labelSasia      ?? 'SASIA';
  const lCmi  = business.labelCmimi      ?? 'ÇMIMI';
  const lTot  = business.labelTotali     ?? 'TOTALI';
  const lNen  = business.labelNentotali  ?? 'NËNTOTALI';
  const lGje  = business.labelGjendja    ?? 'GJENDJA';
  const lPag  = business.labelPaguar     ?? 'PAGUAR';
  const lDet  = business.labelDetyrimi   ?? 'DETYRIMI';
  const lTep  = business.labelTeprica    ?? 'TEPRICA';
  const lFat  = business.labelFature     ?? 'FATURË';
  const lKli  = business.labelKlienti    ?? 'KLIENTI';
  const lFal  = business.labelFaleminderit ?? 'FALEMINDERIT QË NA BESUAT!';

  // Arrow-key lëvizja e watermark-ut
  React.useEffect(() => {
    if (!onUpdate) return;
    const handleKey = (e: KeyboardEvent) => {
      if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const step = e.shiftKey ? 5 : 1;
      const wx = business.watermarkX ?? 50;
      const wy = business.watermarkY ?? 50;
      let nx = wx, ny = wy;
      if (e.key === 'ArrowLeft')  nx = Math.max(0, wx - step);
      if (e.key === 'ArrowRight') nx = Math.min(100, wx + step);
      if (e.key === 'ArrowUp')    ny = Math.max(0, wy - step);
      if (e.key === 'ArrowDown')  ny = Math.min(100, wy + step);
      onUpdate({ ...business, watermarkX: Math.round(nx), watermarkY: Math.round(ny) });
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onUpdate, business]);

  const renderItems = () => {
    const items = invoice.items;
    if (tpl === 1) return (
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ background: '#0F172A', color: '#fff', fontSize: '8px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          <th style={{ padding: '5px 12px', textAlign: 'left', width: '50%' }}>{lArt}</th>
          <th style={{ padding: '5px 8px', textAlign: 'center' }}>{lSas}</th>
          <th style={{ padding: '5px 12px', textAlign: 'center' }}>{lCmi}</th>
          <th style={{ padding: '5px 12px', textAlign: 'right' }}>{lTot}</th>
        </tr></thead>
        <tbody style={{ borderBottom: '1px solid #e2e8f0' }}>
          {items.map((item, i) => (
            <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
              <td style={{ padding: '5px 12px', fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>{item.name}</td>
              <td style={{ padding: '5px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, color: '#475569' }}>{item.quantity}</td>
              <td style={{ padding: '5px 12px', textAlign: 'center', fontSize: fs, fontFamily: ff, color: '#475569' }}>{item.price.toLocaleString()} {getCurrency('short')}</td>
              <td style={{ padding: '5px 12px', textAlign: 'right', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#0f172a' }}>{item.total.toLocaleString()} {getCurrency('short')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
    if (tpl === 2) return (
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ background: '#e2e8f0', fontSize: '7px', fontWeight: 900, textTransform: 'uppercase' }}>
          <th style={{ padding: '3px 8px', textAlign: 'left', width: '50%' }}>{lArt}</th>
          <th style={{ padding: '3px 6px', textAlign: 'center' }}>{lSas}</th>
          <th style={{ padding: '3px 8px', textAlign: 'center' }}>{lCmi}</th>
          <th style={{ padding: '3px 8px', textAlign: 'right' }}>{lTot}</th>
        </tr></thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i} style={{ borderBottom: '0.5px solid #f1f5f9' }}>
              <td style={{ padding: '2px 8px', fontSize: fs, fontFamily: ff, fontWeight: 700, textTransform: 'uppercase', color: '#334155', lineHeight: 1.2 }}>{item.name}</td>
              <td style={{ padding: '2px 6px', textAlign: 'center', fontSize: fs, fontFamily: ff, color: '#64748b' }}>{item.quantity}</td>
              <td style={{ padding: '2px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, color: '#64748b' }}>{item.price.toLocaleString()} {getCurrency('short')}</td>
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
              <div style={{ fontSize: `${(business.itemFontSize || 10) - 1.5}px`, fontFamily: ff, color: '#94a3b8', marginTop: '1px' }}>{item.quantity} × {item.price.toLocaleString()} {getCurrency('short')}</div>
            </div>
            <div style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#0f172a', whiteSpace: 'nowrap' }}>{item.total.toLocaleString()} {getCurrency('short')}</div>
          </div>
        ))}
      </div>
    );
    if (tpl === 4) return (
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ background: '#0F172A', color: '#fff', fontSize: '8px', fontWeight: 900, textTransform: 'uppercase' }}>
          <th style={{ padding: '5px 12px', textAlign: 'left', width: '50%' }}>{lArt}</th>
          <th style={{ padding: '5px 8px', textAlign: 'center' }}>{lSas}</th>
          <th style={{ padding: '5px 12px', textAlign: 'center' }}>{lCmi}</th>
          <th style={{ padding: '5px 12px', textAlign: 'right' }}>{lTot}</th>
        </tr></thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i} style={{ background: i % 2 === 0 ? '#f8fafc' : '#ffffff' }}>
              <td style={{ padding: '5px 12px', fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>{item.name}</td>
              <td style={{ padding: '5px 8px', textAlign: 'center', fontSize: fs, fontFamily: ff, color: '#475569' }}>{item.quantity}</td>
              <td style={{ padding: '5px 12px', textAlign: 'center', fontSize: fs, fontFamily: ff, color: '#475569' }}>{item.price.toLocaleString()} {getCurrency('short')}</td>
              <td style={{ padding: '5px 12px', textAlign: 'right', fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#0f172a' }}>{item.total.toLocaleString()} {getCurrency('short')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
    return (
      <div>
        {items.map((item, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: '3px solid #4f46e5', paddingLeft: '8px', marginBottom: '4px', gap: '8px' }}>
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, textTransform: 'uppercase', color: '#1e293b' }}>{item.name}</span>
              <span style={{ fontSize: `${(business.itemFontSize || 10) - 1.5}px`, fontFamily: ff, color: '#94a3b8', marginLeft: '6px' }}>{item.quantity} × {item.price.toLocaleString()}</span>
            </div>
            <span style={{ fontSize: fs, fontFamily: ff, fontWeight: 900, color: '#4f46e5', whiteSpace: 'nowrap' }}>{item.total.toLocaleString()} {getCurrency('short')}</span>
          </div>
        ))}
      </div>
    );
  };

  const paperRef = React.useRef<HTMLDivElement>(null);
  const dragging = React.useRef(false);
  const dragStart = React.useRef({ mouseX: 0, mouseY: 0, posX: 50, posY: 50 });

  const onMouseDown = (e: React.MouseEvent) => {
    if (!onUpdate) return;
    e.preventDefault();
    dragging.current = true;
    dragStart.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      posX: business.watermarkX ?? 50,
      posY: business.watermarkY ?? 50,
    };
    const onMove = (ev: MouseEvent) => {
      if (!dragging.current || !paperRef.current) return;
      const rect = paperRef.current.getBoundingClientRect();
      const dx = ((ev.clientX - dragStart.current.mouseX) / rect.width) * 100;
      const dy = ((ev.clientY - dragStart.current.mouseY) / rect.height) * 100;
      const nx = Math.max(0, Math.min(100, dragStart.current.posX + dx));
      const ny = Math.max(0, Math.min(100, dragStart.current.posY + dy));
      onUpdate({ ...business, watermarkX: Math.round(nx), watermarkY: Math.round(ny) });
    };
    const onUp = () => {
      dragging.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const wx = business.watermarkX ?? 50;
  const wy = business.watermarkY ?? 50;

  return (
    <div ref={paperRef} style={{ background: '#fff', width: '210mm', minHeight: '297mm', padding: '10mm 15mm', boxSizing: 'border-box', boxShadow: '0 25px 50px rgba(0,0,0,0.4)', fontFamily: 'Inter, sans-serif', position: 'relative', overflow: 'hidden' }}>
      {business.watermarkUrl && (
        <div
          onMouseDown={onUpdate ? onMouseDown : undefined}
          style={{
            position: 'absolute',
            left: `${wx}%`,
            top: `${wy}%`,
            transform: 'translate(-50%, -50%)',
            zIndex: 0,
            cursor: onUpdate ? 'move' : 'default',
            userSelect: 'none',
            maxWidth: '100%',
          }}
          title={onUpdate ? 'Tërhiq ose përdor ↑↓←→ për të lëvizur' : ''}
        >
          <img src={business.watermarkUrl} alt="" style={{ width: `${(business.watermarkSize ?? 60) * 1.98}px`, maxWidth: 'calc(210mm - 30mm)', opacity: (business.watermarkOpacity ?? 20) / 100, objectFit: 'contain', display: 'block', pointerEvents: 'none' }} />
          {onUpdate && (
            <div style={{ position: 'absolute', inset: 0, border: '1.5px dashed #7c3aed55', borderRadius: 4, pointerEvents: 'none' }} />
          )}
        </div>
      )}
      {/* Content above watermark */}
      <div style={{ position: 'relative', zIndex: 1 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
        <div>
          {business.logoUrl
            ? <img src={business.logoUrl} alt="Logo" style={{ height: '64px', objectFit: 'contain', marginBottom: '6px' }} />
            : <div style={{ fontSize: '32px', fontWeight: 900, color: '#D81B60', fontStyle: 'italic', lineHeight: 1 }}>INTAL<sup style={{ fontSize: '10px' }}>®</sup></div>
          }
          <div style={{ fontSize: '8px', fontWeight: 900, color: '#D81B60', textTransform: 'uppercase', letterSpacing: '0.15em', marginTop: '4px' }}>{business.slogan || 'CILËSIA ËSHTË PRIORITETI YNË'}</div>
          <div style={{ fontSize: '8px', color: '#475569', fontWeight: 700, textTransform: 'uppercase' }}>{business.address}</div>
          <div style={{ fontSize: '8px', color: '#475569', fontWeight: 700 }}>Tel: {business.phone}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <div style={{ fontSize: '32px', fontWeight: 900, color: '#1e293b', textTransform: 'uppercase' }}>{lFat}</div>
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '6px 16px', textAlign: 'center' }}>
            <div style={{ fontSize: '12px', fontWeight: 900, color: '#0f172a' }}>NR. {invoice.invoiceNumber}</div>
            <div style={{ fontSize: '7px', fontWeight: 900, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>DATA: {new Date().toLocaleDateString('sq-AL')}</div>
          </div>
        </div>
      </div>

      {/* Client row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px', borderTop: '1px solid #f1f5f9', paddingTop: '8px' }}>
        <div>
          <div style={{ fontSize: '8px', fontWeight: 900, color: '#D81B60', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: '4px' }}>{lKli}:</div>
          <div style={{ fontSize: '16px', fontWeight: 900, color: '#0f172a', textTransform: 'uppercase', lineHeight: 1 }}>{invoice.clientName}</div>
          <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginTop: '4px' }}>{invoice.clientCity}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <div style={{ padding: '6px 12px', borderRadius: '10px', width: '140px', textAlign: 'center', background: isSurplus ? '#fffbeb' : isPaidInFull ? '#f0fdf4' : '#fff1f2', border: `1px solid ${isSurplus ? '#fde68a' : isPaidInFull ? '#bbf7d0' : '#fecdd3'}` }}>
            <div style={{ fontSize: '7px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: isSurplus ? '#d97706' : isPaidInFull ? '#16a34a' : '#e11d48', marginBottom: '2px' }}>{isSurplus ? 'TEPRICA' : 'DETYRIMI'}</div>
            <div style={{ fontSize: '14px', fontWeight: 900, color: isSurplus ? '#d97706' : isPaidInFull ? '#16a34a' : '#e11d48' }}>{Math.abs(balanceDue).toLocaleString()} {getCurrency('full')}</div>
          </div>
        </div>
      </div>

      {/* Items */}
      <div style={{ flex: 1, marginTop: '4px' }}>{renderItems()}</div>

      {/* Totals */}
      <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
        <div style={{ width: '240px', border: '2px solid #0f172a', borderRadius: '16px', overflow: 'hidden' }}>
          <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', fontWeight: 900, textTransform: 'uppercase', color: '#64748b' }}><span>{lNen}:</span><span style={{ color: '#0f172a' }}>{invoice.subtotal.toLocaleString()} {getCurrency('short')}</span></div>
            {invoice.previousBalance !== 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', fontWeight: 900, textTransform: 'uppercase', color: '#d97706' }}><span>{lGje}:</span><span>{invoice.previousBalance.toLocaleString()} {getCurrency('short')}</span></div>}
            {invoice.amountPaid !== 0 && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', fontWeight: 900, textTransform: 'uppercase', color: '#2563eb' }}><span>{lPag}:</span><span>- {invoice.amountPaid.toLocaleString()} {getCurrency('short')}</span></div>}
          </div>
          <div style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '2px solid #0f172a', background: isSurplus ? '#fffbeb' : isPaidInFull ? '#f0fdf4' : '#fff1f2' }}>
            <span style={{ fontSize: '9px', fontWeight: 900, textTransform: 'uppercase', color: '#64748b' }}>{isSurplus ? `${lTep}:` : `${lDet}:`}</span>
            <span style={{ fontSize: '18px', fontWeight: 900, color: isSurplus ? '#d97706' : isPaidInFull ? '#16a34a' : '#e11d48' }}>{Math.abs(balanceDue).toLocaleString()} {getCurrency('short')}</span>
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'center', borderTop: '1px solid #f1f5f9', marginTop: '16px', paddingTop: '10px' }}>
        <p style={{ fontSize: '9px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.15em', color: '#0f172a' }}>{lFal}</p>
      </div>
      </div> {/* end content zIndex wrapper */}
    </div>
  );
};

const CloudPushButton: React.FC<{ onCloudPush: () => Promise<void>; label?: string; sublabel?: string; color?: 'emerald'|'amber' }> = ({ onCloudPush, label = 'Dërgo në Cloud', sublabel = 'Shtyp për të sinkronizuar', color = 'emerald' }) => {
  const [status, setStatus] = useState<'idle'|'loading'|'ok'|'err'>('idle');
  const handle = useCallback(async () => {
    setStatus('loading');
    try { await onCloudPush(); setStatus('ok'); } catch { setStatus('err'); }
    setTimeout(() => setStatus('idle'), 3000);
  }, [onCloudPush]);
  const c = color === 'amber' ? 'amber' : 'emerald';
  return (
    <button onClick={handle} disabled={status === 'loading'}
      className={`flex flex-col items-center gap-3 p-6 bg-slate-800 rounded-2xl border border-${c}-700/40 hover:bg-slate-700 transition-all group disabled:opacity-60`}
    >
      <span className={`text-${c}-400 text-2xl group-hover:scale-110 transition-transform`}>
        {status === 'loading' ? '⏳' : status === 'ok' ? '✓' : status === 'err' ? '✗' : '☁'}
      </span>
      <div className="text-center">
        <span className={`block font-bold ${status === 'ok' ? `text-${c}-300` : status === 'err' ? 'text-rose-300' : `text-${c}-300`}`}>
          {status === 'loading' ? 'Duke punuar...' : status === 'ok' ? '✓ U krye!' : status === 'err' ? '✗ Dështoi' : label}
        </span>
        <span className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">{sublabel}</span>
      </div>
    </button>
  );
};

const TplHead = ({ dark = true, children }: { dark?: boolean; children?: React.ReactNode }) => (
  <span className="ln" style={{ background: dark ? '#1C1A1A' : '#ECE7E0', color: dark ? '#fff' : undefined, fontWeight: 700 }}>{children}</span>
);

const templatePreview = (id: 1 | 2 | 3 | 4 | 5 | 6): React.ReactNode => {
  const names = ['ARTIKULL A', 'ARTIKULL B', 'ARTIKULL C'];
  if (id === 1) return <>
    <TplHead><span>ARTIKULLI</span><span>TOTALI</span></TplHead>
    {names.map(n => <span key={n} className="ln"><span>{n}</span><span>1,200 L</span></span>)}
  </>;
  if (id === 2) return <>
    <TplHead dark={false}><span>ARTIKULLI</span><span>TOT</span></TplHead>
    {names.map(n => <span key={n} className="ln" style={{ padding: '1px 6px', borderBottom: '1px solid #ECE7E0' }}><span>{n}</span><span>1,200 L</span></span>)}
  </>;
  if (id === 3) return <>
    {names.map(n => (
      <span key={n} className="ln" style={{ borderBottom: '1px solid #D9D2CA' }}>
        <span><b>{n}</b><br /><span style={{ color: '#6E6764' }}>2 × 600 L</span></span><b>1,200 L</b>
      </span>
    ))}
  </>;
  if (id === 4) return <>
    <TplHead><span>ARTIKULLI</span><span>TOTALI</span></TplHead>
    {names.map((n, i) => <span key={n} className="ln" style={{ background: i % 2 === 0 ? '#ECE7E0' : undefined }}><span>{n}</span><span>1,200 L</span></span>)}
  </>;
  if (id === 5) return <>
    {names.map(n => <span key={n} className="ln" style={{ borderLeft: '2px solid #1C1A1A', margin: '3px 0' }}><span>{n}</span><span>1,200 L</span></span>)}
  </>;
  return <>
    <span style={{ display: 'block', background: '#CB2030', color: '#fff', padding: '3px 6px', fontWeight: 700 }}>FATURË · NR. 001</span>
    <span className="ln" style={{ background: '#1C1A1A', color: '#fff', padding: '2px 6px', fontWeight: 700, marginTop: 2 }}><span>ARTIKULLI</span><span>SHUMA</span></span>
    {names.slice(0, 2).map(n => <span key={n} className="ln"><span>{n}</span><span>1,200 L</span></span>)}
  </>;
};

const SettingsPanel: React.FC<Props> = ({ config, onUpdate, onExport, onExportDemo, onImport, onRestoreAutoBackup, onQRSync }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const qrInputRef = useRef<HTMLInputElement>(null);
  const watermarkInputRef = useRef<HTMLInputElement>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [importStatus, setImportStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [importError, setImportError] = useState('');
  const [settingsTab, setSettingsTab] = useState<'settings' | 'template'>('settings');

  const handleWatermarkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => onUpdate({ ...config, watermarkUrl: reader.result as string });
    reader.readAsDataURL(file);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    onUpdate({ ...config, [e.target.name]: e.target.value });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onUpdate({ ...config, logoUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const removeLogo = () => {
    onUpdate({ ...config, logoUrl: undefined });
  };

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onUpdate({ ...config, qrCodeUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const removeQr = () => {
    onUpdate({ ...config, qrCodeUrl: undefined });
  };

  const autoBackupRaw = local.getAutoBackup();
  const autoBackupLabel = (() => { try { const b = local.getAutoBackup(); if (!b) return 'Nuk ka backup'; const d = JSON.parse(b); const ts = d.savedAt || d.date || d.timestamp; if (!ts) return 'Nuk ka backup'; const dt = new Date(ts); if (isNaN(dt.getTime())) return 'Nuk ka backup'; return 'Ruajtur: ' + dt.toLocaleString('sq-AL'); } catch { return 'Nuk ka backup'; } })();

  return (
    <>
    <div className="pg-wrap st-wrap">
      <div className="st-box">
        <nav className="st-tabs" aria-label="Seksionet e cilësimeve">
          <button type="button" className="st-tab" aria-pressed={settingsTab === 'settings'} onClick={() => setSettingsTab('settings')}>Cilësime</button>
          <button type="button" className="st-tab" aria-pressed={settingsTab === 'template'} onClick={() => setSettingsTab('template')}>Template</button>
        </nav>

        {settingsTab === 'settings' ? (
          <section className="st-cols">
            <div className="st-col st-panel">
              <h2 className="st-panel-head"><Building2 size={18} strokeWidth={1.7} color="#CB2030" /> Profili i biznesit</h2>
              <div className="st-panel-body">
                <div className="st-field full">
                  <span className="cp-label">LOGO E BIZNESIT (PËR FATURAT)</span>
                  <div className="st-drop">
                    <div className="st-thumb">
                      {config.logoUrl ? <img src={config.logoUrl} alt="Logo Preview" /> : 'Logo'}
                    </div>
                    <div className="st-drop-side">
                      <div className="st-drop-btns">
                        <button type="button" className="pg-btn-line" onClick={() => logoInputRef.current?.click()}>
                          <Upload size={15} strokeWidth={1.8} /> Ngarko logo
                        </button>
                        {config.logoUrl && (
                          <button type="button" className="st-btn-del" onClick={removeLogo}>
                            <Trash2 size={14} strokeWidth={1.8} /> Hiqe logon
                          </button>
                        )}
                      </div>
                      <input type="file" ref={logoInputRef} className="hidden" accept="image/*" onChange={handleLogoUpload} />
                      <span className="st-hint">Rekomandohet PNG ose JPG, max 1MB.</span>
                    </div>
                  </div>
                </div>

                <div className="st-field full">
                  <span className="cp-label">QR KOD (PËR FATURAT 80MM)</span>
                  <div className="st-drop">
                    <div className="st-thumb">
                      {config.qrCodeUrl ? <img src={config.qrCodeUrl} alt="QR Preview" /> : <QrCode size={30} strokeWidth={1.3} />}
                    </div>
                    <div className="st-drop-side">
                      <div className="st-drop-btns">
                        <button type="button" className="pg-btn-line" onClick={() => qrInputRef.current?.click()}>
                          <Upload size={15} strokeWidth={1.8} /> Ngarko QR kod
                        </button>
                        {config.qrCodeUrl && (
                          <button type="button" className="st-btn-del" onClick={removeQr}>
                            <Trash2 size={14} strokeWidth={1.8} /> Hiqe QR kodin
                          </button>
                        )}
                      </div>
                      <input type="file" ref={qrInputRef} className="hidden" accept="image/*" onChange={handleQrUpload} />
                      <span className="st-hint">Ky kod do të shfaqet në fund të faturës termale.</span>
                    </div>
                  </div>
                </div>

                <label className="st-field full">
                  <span className="cp-label">EMRI I BIZNESIT (TË SHFAQET NË FATURË)</span>
                  <input name="name" className="st-input strong" value={config.name} onChange={handleChange} />
                </label>
                <div className="st-row">
                  <label className="st-field">
                    <span className="cp-label">NIPT / NUDS</span>
                    <input name="nipt" className="st-input" value={config.nipt} onChange={handleChange} />
                  </label>
                  <label className="st-field">
                    <span className="cp-label">TELEFONI</span>
                    <input name="phone" className="st-input" value={config.phone} onChange={handleChange} />
                  </label>
                </div>
                <label className="st-field full">
                  <span className="cp-label">ADRESA ZYRTARE</span>
                  <textarea name="address" rows={2} className="st-textarea" value={config.address} onChange={handleChange} />
                </label>
                <div className="st-row">
                  <label className="st-field">
                    <span className="cp-label">EMAIL</span>
                    <input name="email" className="st-input" value={config.email} onChange={handleChange} />
                  </label>
                  <label className="st-field">
                    <span className="cp-label">WEBSITE</span>
                    <input name="website" className="st-input" value={config.website} onChange={handleChange} />
                  </label>
                </div>
                <label className="st-field full">
                  <span className="cp-label">SLLOGANI / SHËNIM NË FUND TË FATURËS</span>
                  <input name="slogan" className="st-input em" placeholder="Psh: Faleminderit që na besuat!" value={config.slogan} onChange={handleChange} />
                </label>
              </div>
            </div>

            <div className="st-col stack">
              <div className="st-dark">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <h2 className="st-panel-head"><Info size={18} strokeWidth={1.7} /> Menaxhimi i të dhënave</h2>
                  <p>Ky program i ruan të dhënat lokalisht në pajisjen tuaj. Për siguri maksimale, rekomandohet të bëni backup rregullisht.</p>
                </div>

                <div className="st-tiles">
                  <button type="button" onClick={onExport} className="st-tile">
                    <Download size={24} strokeWidth={1.6} />
                    <b>Eksporto backup</b>
                    <small>Ruaj në disk (.json)</small>
                  </button>

                  <button type="button" onClick={onExportDemo} className="st-tile">
                    <Download size={24} strokeWidth={1.6} />
                    <b>Demo backup</b>
                    <small>Artikujt + 20 fatura</small>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setImportStatus('idle'); setImportError(''); fileInputRef.current?.click(); }}
                    disabled={importStatus === 'loading'}
                    className={`st-tile${importStatus === 'error' ? ' red' : importStatus === 'success' ? ' green' : ''}`}
                  >
                    <Upload size={24} strokeWidth={1.6} />
                    <b>{importStatus === 'loading' ? 'Duke importuar...' : importStatus === 'success' ? '✓ U importua!' : importStatus === 'error' ? '✗ Dështoi' : 'Importo backup'}</b>
                    <small>{importStatus === 'error' ? importError : 'Rikthe të dhënat'}</small>
                  </button>

                  <button
                    type="button"
                    disabled={!autoBackupRaw}
                    onClick={() => {
                      const ok = onRestoreAutoBackup();
                      if (!ok) alert('❌ Nuk ka auto-backup të ruajtur.');
                    }}
                    className="st-tile gold"
                  >
                    <Zap size={24} strokeWidth={1.6} />
                    <b>Rikthe nga auto-backup</b>
                    <small>{autoBackupLabel}</small>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.serviceWorker?.getRegistration().then(reg => reg?.update()).then(() => {
                        setTimeout(() => window.location.reload(), 500);
                      }).catch(() => window.location.reload());
                    }}
                    className="st-tile"
                  >
                    <RefreshCw size={24} strokeWidth={1.6} />
                    <b>Përditëso app</b>
                    <small>Merr versionin e ri</small>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const regs = await navigator.serviceWorker?.getRegistrations();
                        if (regs) for (const r of regs) await r.unregister();
                        const keys = await caches.keys();
                        for (const k of keys) await caches.delete(k);
                      } catch {}
                      window.location.reload();
                    }}
                    className="st-tile red"
                  >
                    <Trash2 size={24} strokeWidth={1.6} />
                    <b>Pastro cache</b>
                    <small>Fshi SW + cache</small>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await onForceSyncToCloud();
                      alert('✅ Të dhënat u dërguan në cloud!');
                    }}
                    className="st-tile green"
                  >
                    <Cloud size={24} strokeWidth={1.6} />
                    <b>Dërgo në cloud</b>
                    <small>Sync lokal → cloud</small>
                  </button>

                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    accept=".json,application/json,text/plain"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setImportStatus('loading');
                      try {
                        const ok = await onImport(file);
                        if (ok) {
                          setImportStatus('success');
                        } else {
                          setImportStatus('error');
                          setImportError('Skedari i pavlefshëm');
                        }
                      } catch (err: any) {
                        setImportStatus('error');
                        setImportError(err?.message || 'Gabim i panjohur');
                      }
                      // reset input so same file can be re-selected
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              <div className="st-panel plain">
                <h2 className="st-panel-head"><Monitor size={18} strokeWidth={1.7} /> Përdorimi offline</h2>
                <p className="st-text">Ky aplikacion është i instaluar lokalisht. Mund ta përdorni edhe pa internet. Ikonën do ta gjeni në Desktop ose në listën e aplikacioneve tuaja.</p>
                <p className="st-tip"><strong>Këshillë:</strong> Nëse keni shumë artikuj, importojini ato përmes backup-it për të kursyer kohë.</p>
              </div>
            </div>
          </section>
        ) : (
          <>
            <section className="st-sec first">
              <div className="st-sec-head">
                <h2><LayoutGrid size={18} strokeWidth={1.7} color="#CB2030" /> Zgjidhni templatein</h2>
                <button type="button" className="st-btn-red" onClick={() => setShowPreview(true)}>
                  <Play size={14} strokeWidth={1.8} /> Provo
                </button>
              </div>
              <div className="st-tpl-grid" role="group" aria-label="Templatet e faturës">
                {TEMPLATES.map(t => {
                  const active = (config.invoiceTemplate || 1) === t.id;
                  return (
                    <button key={t.id} type="button" className="st-tpl" aria-pressed={active} onClick={() => onUpdate({ ...config, invoiceTemplate: t.id })}>
                      <span className="st-tpl-prev" aria-hidden="true">{templatePreview(t.id)}</span>
                      <span className="st-tpl-name"><b>{t.label}</b><small>{t.desc}</small></span>
                      {active && <span className="st-check"><Check size={12} strokeWidth={2.5} /></span>}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="st-sec">
              <div className="st-sec-head"><h2><Type size={18} strokeWidth={1.7} /> Shkronjat e artikujve</h2></div>
              <div className="st-two">
                <label className="st-field">
                  <span className="cp-label">FONTI I ARTIKUJVE</span>
                  <select className="st-select" value={config.itemFont || 'Inter, sans-serif'} onChange={e => onUpdate({ ...config, itemFont: e.target.value })}>
                    {FONTS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </label>
                <label className="st-field st-range">
                  <span className="cp-label">MADHËSIA E SHKRONJAVE — ARTIKUJT: <span className="st-range-val">{config.itemFontSize || 10}PT</span></span>
                  <input type="range" min={7} max={16} step={0.5} value={config.itemFontSize || 10} onChange={e => onUpdate({ ...config, itemFontSize: parseFloat(e.target.value) })} />
                  <span className="st-range-ends"><span>7pt (shumë i vogël)</span><span>16pt (shumë i madh)</span></span>
                </label>
              </div>
              <div className="st-sample" style={{ fontFamily: config.itemFont || 'Inter, sans-serif', fontSize: `${config.itemFontSize || 10}pt` }} aria-label="Shembull i shkronjave">
                <b>KËMISHË MESHKUJ</b><span>10 × 800 L</span><b>8,000 L</b>
              </div>
            </section>

            <section className="st-sec">
              <div className="st-sec-head"><h2><Layers size={18} strokeWidth={1.7} color="#CB2030" /> Watermark (vulë / logo mbi faturë)</h2></div>
              <div className="st-drop sm">
                <div className="st-thumb sm">
                  {config.watermarkUrl
                    ? <img src={config.watermarkUrl} alt="Watermark" style={{ opacity: (config.watermarkOpacity ?? 20) / 100 }} />
                    : <Layers size={30} strokeWidth={1.3} />}
                </div>
                <div className="st-drop-side">
                  <div className="st-drop-btns">
                    <button type="button" className="pg-btn-line" style={{ height: 44, padding: '0 18px' }} onClick={() => watermarkInputRef.current?.click()}>
                      <Upload size={16} strokeWidth={1.8} /> Ngarko watermark
                    </button>
                    {config.watermarkUrl && (
                      <button type="button" className="st-btn-del" onClick={() => onUpdate({ ...config, watermarkUrl: undefined })}>
                        <Trash2 size={14} strokeWidth={1.8} /> Hiqe watermark
                      </button>
                    )}
                  </div>
                  <input ref={watermarkInputRef} type="file" accept="image/*" className="hidden" onChange={handleWatermarkUpload} />
                  <span className="st-hint">Rekomandohet PNG me sfond transparent.</span>
                </div>
              </div>
              {config.watermarkUrl && (
                <div className="st-two">
                  <label className="st-field st-range">
                    <span className="cp-label">MADHËSIA: <span className="st-range-val">{config.watermarkSize ?? 60}%</span></span>
                    <input type="range" min={10} max={100} step={5} value={config.watermarkSize ?? 60} onChange={e => onUpdate({ ...config, watermarkSize: parseInt(e.target.value) })} />
                    <span className="st-range-ends"><span>10% (e vogël)</span><span>100% (e madhe)</span></span>
                  </label>
                  <label className="st-field st-range">
                    <span className="cp-label">OPACITY: <span className="st-range-val">{config.watermarkOpacity ?? 20}%</span></span>
                    <input type="range" min={5} max={80} step={5} value={config.watermarkOpacity ?? 20} onChange={e => onUpdate({ ...config, watermarkOpacity: parseInt(e.target.value) })} />
                    <span className="st-range-ends"><span>5% (shumë transparente)</span><span>80% (e dukshme)</span></span>
                  </label>
                </div>
              )}
            </section>

            <section className="st-sec">
              <div className="st-sec-head"><h2><Printer size={18} strokeWidth={1.7} /> Printeri termal (80mm)</h2></div>
              <div className="st-two">
                <label className="st-field st-range">
                  <span className="cp-label">GJERËSIA E LETRËS: <span className="st-range-val">{config.thermalWidth ?? 80}MM</span></span>
                  <input type="range" min={58} max={112} step={2} value={config.thermalWidth ?? 80} onChange={e => onUpdate({ ...config, thermalWidth: parseInt(e.target.value) })} />
                  <span className="st-range-ends"><span>58mm</span><span>80mm (standard)</span><span>112mm</span></span>
                </label>
                <div className="st-info">
                  <div className="t">GJERËSITË E ZAKONSHME</div>
                  <div><b>58mm</b> <span>— printer i vogël portativ</span></div>
                  <div><b>80mm</b> <span>— POS standard (i parazgjedhur)</span></div>
                  <div><b>112mm</b> <span>— printer industrial</span></div>
                </div>
              </div>
            </section>

            <section className="st-sec">
              <div className="st-sec-head"><h2><FileText size={18} strokeWidth={1.7} /> Tekstet e faturës</h2></div>
              <div className="st-texts">
                {([
                  ['labelFature',      'Titulli (FATURË)',       'FATURË'],
                  ['labelKlienti',     'Klienti',                'KLIENTI'],
                  ['labelArtikulli',   'Kolona: Artikulli',      'ARTIKULLI'],
                  ['labelSasia',       'Kolona: Sasia',          'SASIA'],
                  ['labelCmimi',       'Kolona: Çmimi',          'ÇMIMI'],
                  ['labelTotali',      'Kolona: Totali',         'TOTALI'],
                  ['labelNentotali',   'Nëntotali',              'NËNTOTALI'],
                  ['labelGjendja',     'Gjendja',                'GJENDJA'],
                  ['labelPaguar',      'Paguar',                 'PAGUAR'],
                  ['labelDetyrimi',    'Detyrimi',               'DETYRIMI'],
                  ['labelTeprica',     'Teprica',                'TEPRICA'],
                  ['labelFaleminderit','Teksti i fundit',        'FALEMINDERIT QË NA BESUAT!'],
                ] as [keyof typeof config, string, string][]).map(([key, label, placeholder]) => (
                  <label key={key} className="st-field">
                    <span className="cp-label">{label.toUpperCase()}</span>
                    <input
                      className="st-input strong"
                      placeholder={placeholder}
                      value={(config[key] as string) ?? ''}
                      onChange={e => onUpdate({ ...config, [key]: e.target.value || undefined })}
                    />
                  </label>
                ))}
              </div>
              <p className="st-hint" style={{ margin: 0 }}>Lëreni bosh për të përdorur vlerën e parazgjedhur.</p>
            </section>
          </>
        )}
      </div>
    </div>

    {/* Live Preview Modal */}
    {showPreview && (
      <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-md z-[400] flex overflow-hidden">
        {/* Left: controls panel */}
        <div className="w-80 shrink-0 bg-white flex flex-col overflow-y-auto border-r border-slate-200">
          <div className="p-6 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
            <h3 className="font-black text-sm uppercase tracking-widest text-slate-800 flex items-center gap-2"><Play size={14} className="text-indigo-600"/> Provo Templatein</h3>
            <button onClick={() => setShowPreview(false)} className="p-1.5 text-slate-400 hover:text-slate-900 transition-colors"><X size={20}/></button>
          </div>

          <div className="p-6 space-y-6">
            {/* Template */}
            <div className="space-y-3">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Template</label>
              <div className="space-y-2">
                {TEMPLATES.map(t => {
                  const active = (config.invoiceTemplate || 1) === t.id;
                  return (
                    <button key={t.id} onClick={() => onUpdate({ ...config, invoiceTemplate: t.id })}
                      className={`w-full text-left px-4 py-3 rounded-xl border-2 transition-all ${active ? 'border-indigo-600 bg-indigo-50' : 'border-slate-100 hover:border-slate-300'}`}
                    >
                      <p className={`text-xs font-black uppercase ${active ? 'text-indigo-600' : 'text-slate-700'}`}>{t.label}</p>
                      <p className="text-[9px] text-slate-400 mt-0.5">{t.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font */}
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Fonti</label>
              <select
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-bold focus:border-indigo-500 transition-all"
                value={config.itemFont || 'Inter, sans-serif'}
                onChange={e => onUpdate({ ...config, itemFont: e.target.value })}
              >
                {FONTS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>

            {/* Size */}
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Madhësia: <span className="text-indigo-600">{config.itemFontSize || 10}pt</span>
              </label>
              <input type="range" min={7} max={16} step={0.5}
                value={config.itemFontSize || 10}
                onChange={e => onUpdate({ ...config, itemFontSize: parseFloat(e.target.value) })}
                className="w-full accent-indigo-600"
              />
              <div className="flex justify-between text-[9px] text-slate-400 font-bold">
                <span>7pt</span><span>16pt</span>
              </div>
            </div>
          </div>

          {/* Watermark in modal */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5"><Layers size={11}/> Watermark</label>
            {config.watermarkUrl ? (
              <>
                <div className="flex items-center gap-3">
                  <img src={config.watermarkUrl} alt="" className="w-10 h-10 object-contain rounded-lg border border-slate-100 bg-slate-50" style={{ opacity: (config.watermarkOpacity ?? 20) / 100 }} />
                  <button onClick={() => onUpdate({ ...config, watermarkUrl: undefined })} className="text-[10px] font-black text-rose-500 uppercase flex items-center gap-1"><Trash2 size={10}/> Hiqe</button>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase">Madhësia: <span className="text-violet-600">{config.watermarkSize ?? 60}%</span></label>
                  <input type="range" min={10} max={100} step={5} value={config.watermarkSize ?? 60} onChange={e => onUpdate({ ...config, watermarkSize: parseInt(e.target.value) })} className="w-full accent-violet-600" />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase">Opacity: <span className="text-violet-600">{config.watermarkOpacity ?? 20}%</span></label>
                  <input type="range" min={5} max={80} step={5} value={config.watermarkOpacity ?? 20} onChange={e => onUpdate({ ...config, watermarkOpacity: parseInt(e.target.value) })} className="w-full accent-violet-600" />
                </div>
                <div className="p-2 bg-violet-50 rounded-lg border border-violet-100">
                  <p className="text-[9px] font-black text-violet-600 uppercase tracking-widest">↑↓←→ Lëviz watermark-un</p>
                  <p className="text-[8px] text-violet-400 mt-0.5">Shift + shigjeta = lëvizje 5%</p>
                </div>
              </>
            ) : (
              <button onClick={() => watermarkInputRef.current?.click()} className="w-full py-3 border-2 border-dashed border-slate-200 rounded-xl text-[10px] font-black text-slate-400 uppercase hover:border-violet-400 hover:text-violet-500 transition-all flex items-center justify-center gap-2">
                <Upload size={12}/> Ngarko Watermark
              </button>
            )}
          </div>
        </div>

        {/* Right: live invoice preview — paper only */}
        <div className="flex-1 overflow-y-auto flex items-start justify-center py-10 px-4">
          <LiveInvoicePaper invoice={SAMPLE_INVOICE} business={config} onUpdate={onUpdate} />
        </div>
      </div>
    )}
    </>
  );
};

export default SettingsPanel;
