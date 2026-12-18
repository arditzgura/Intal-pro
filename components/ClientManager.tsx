
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Client, Item, PreferentialPrice, Invoice } from '../types';
import ConfirmDialog from './ConfirmDialog';
import { normalize } from '../utils/storage';
import { Plus, Search, Trash2, Edit2, X, UserCircle2, MapPin, Filter, Check, Wallet, BarChart3, FileText, Download } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './ClientManager.css';

interface Props {
  clients: Client[];
  items: Item[];
  invoices: Invoice[];
  onAdd: (c: Client) => void;
  onUpdate: (c: Client) => void;
  onDelete: (id: string) => void;
  onUpdateItems: (items: Item[]) => void;
  onPreviewInvoice: (invoice: Invoice) => void;
  onOpenProfile: (client: Client) => void;
  onMerge: (keepId: string, removeId: string) => void;
}

type SortOption = 'alphabetical' | 'most_billed' | 'highest_debt' | 'profit';

const ClientManager: React.FC<Props> = ({ clients, items, invoices, onAdd, onUpdate, onDelete, onUpdateItems, onPreviewInvoice, onOpenProfile, onMerge }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('alphabetical');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [debtFilter, setDebtFilter] = useState<'all' | 'with_debt' | 'no_debt'>('all');
  const [debtDropdownOpen, setDebtDropdownOpen] = useState(false);
  const debtDropdownRef = useRef<HTMLDivElement>(null);
  const [showReportPanel, setShowReportPanel] = useState(false);
  const [reportCols, setReportCols] = useState<Record<string,boolean>>({
    klienti: false, qyteti: false, fitimi: false, totali: false, detyrimi: false
  });
  
  const [formData, setFormData] = useState<Omit<Client, 'id'>>({
    name: '',
    city: '',
    address: '',
    phone: '',
    email: '',
    points: 0
  });

  const [stagedItemPrices, setStagedItemPrices] = useState<Record<string, number>>({});
  
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (debtDropdownRef.current && !debtDropdownRef.current.contains(e.target as Node)) {
        setDebtDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (editingId) {
      const initialPrices: Record<string, number> = {};
      items.forEach(item => {
        const pref = item.preferentialPrices?.find(p => p.clientId === editingId);
        if (pref) {
          initialPrices[item.id] = pref.price;
        }
      });
      setStagedItemPrices(initialPrices);
    } else {
      setStagedItemPrices({});
    }
  }, [editingId, items]);

  const uniqueCities = useMemo(() => {
    const cities = clients.map(c => c.city?.trim()).filter((city): city is string => !!city && city !== '');
    return Array.from(new Set(cities)).sort();
  }, [clients]);

  // Llogaritja e financave për çdo klient
  const clientFinancials = useMemo(() => {
    const getConvVal = (val: number, curr?: string) => curr === 'EUR' ? val * 100 : val;
    const financials: Record<string, { spent: number, paid: number, debt: number, profit: number }> = {};

    clients.forEach(c => {
      const cNameN = normalize(c.name.trim());
      const cCityN = normalize(c.city?.trim() || '');
      const hasDupName = clients.some(o => o.id !== c.id && normalize(o.name.trim()) === cNameN);

      const clientInvoices = invoices.filter(inv => {
        if (inv.status === 'Anuluar') return false;
        if (hasDupName) {
          if (normalize(inv.clientName.trim()) !== cNameN) return false;
          if (inv.clientCity && cCityN) return normalize(inv.clientCity.trim()) === cCityN;
          if (c.code && inv.clientCode) return inv.clientCode === c.code;
          return inv.clientId === c.id;
        }
        if (inv.clientId === c.id) return true;
        if (c.code && inv.clientCode) return inv.clientCode === c.code;
        if (inv.clientCode) return false;
        if (inv.clientId !== 'manual') return false;
        return normalize(inv.clientName.trim()) === cNameN;
      }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      const spent = clientInvoices.reduce((s, i) => s + getConvVal(i.total, i.currency), 0);
      const paid  = clientInvoices.reduce((s, i) => s + getConvVal(i.amountPaid || 0, i.currency), 0);

      // Fitimi neto nga të gjitha faturat
      const profit = clientInvoices.reduce((s, inv) => {
        return s + inv.items.reduce((si, it) => {
          const globalItem = items.find((gi: Item) => gi.id === it.itemId || gi.name === it.name);
          const purchasePrice = Number(globalItem?.purchasePrice || 0);
          const sellPriceLek = getConvVal(Number(it.price), inv.currency);
          return si + (sellPriceLek - purchasePrice) * Number(it.quantity);
        }, 0);
      }, 0);

      let debt = 0;
      if (clientInvoices.length > 0) {
        const latest = clientInvoices[0];
        const rawDebt = (latest.subtotal + (latest.previousBalance || 0)) - (latest.amountPaid || 0);
        debt = getConvVal(rawDebt, latest.currency);
      }

      financials[c.id] = { spent, paid, debt, profit };
    });

    return financials;
  }, [clients, invoices, items]);

  const totalGlobalDebt = useMemo(() => {
    const financialsArray = Object.values(clientFinancials) as { spent: number; paid: number; debt: number }[];
    return financialsArray.reduce((sum, f) => sum + f.debt, 0);
  }, [clientFinancials]);

  const resetForm = () => {
    setFormData({ name: '', city: '', address: '', phone: '', email: '', points: 0 });
    setStagedItemPrices({});
    setIsAdding(false);
    setEditingId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clientId = editingId || Date.now().toString();
    if (editingId) {
      const existing = clients.find(c => c.id === editingId);
      onUpdate({ ...formData, id: editingId, code: existing?.code });
    } else {
      // Gjenero kod unik KL001, KL002...
      const maxCode = clients
        .map(c => parseInt((c.code || '').replace('KL', '')) || 0)
        .reduce((a, b) => Math.max(a, b), 0);
      const newCode = 'KL' + String(maxCode + 1).padStart(3, '0');
      onAdd({ ...formData, id: clientId, code: newCode });
    }

    const newItems = items.map(item => {
      const hasStaged = stagedItemPrices.hasOwnProperty(item.id);
      const existingPrefs = item.preferentialPrices || [];
      const alreadyHad = existingPrefs.some(p => p.clientId === clientId);
      if (hasStaged) {
        const newPrice = stagedItemPrices[item.id];
        let newPrefs = alreadyHad ? existingPrefs.map(p => p.clientId === clientId ? { ...p, price: newPrice } : p) : [...existingPrefs, { clientId, price: newPrice }];
        return { ...item, preferentialPrices: newPrefs };
      } else if (alreadyHad) return { ...item, preferentialPrices: existingPrefs.filter(p => p.clientId !== clientId) };
      return item;
    });
    onUpdateItems(newItems);
    resetForm();
  };

  const handleEdit = (client: Client) => {
    setFormData({ name: client.name, city: client.city || '', address: client.address, phone: client.phone, email: client.email, points: client.points || 0 });
    setEditingId(client.id);
    setIsAdding(true);
  };

  const sortedAndFilteredClients = useMemo(() => {
    let result = clients.filter(c => {
      const words = normalize(search.trim()).split(/\s+/).filter(Boolean);
      const haystack = normalize(c.name) + ' ' + normalize(c.city || '');
      const matchesSearch = words.length === 0 || words.every(w => haystack.includes(w));
      const matchesCity = cityFilter === 'all' || c.city === cityFilter;
      const debt = clientFinancials[c.id]?.debt ?? 0;
      const matchesDebt = debtFilter === 'all' || (debtFilter === 'with_debt' ? debt > 0 : debt <= 0);
      return matchesSearch && matchesCity && matchesDebt;
    });

    if (sortBy === 'alphabetical') {
      result.sort((a, b) => sortDir === 'asc' ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name));
    } else {
      const dir = sortDir === 'desc' ? 1 : -1;
      if (sortBy === 'most_billed')  result.sort((a, b) => (clientFinancials[b.id].spent  - clientFinancials[a.id].spent)  * dir);
      if (sortBy === 'highest_debt') result.sort((a, b) => (clientFinancials[b.id].debt   - clientFinancials[a.id].debt)   * dir);
      if (sortBy === 'profit')       result.sort((a, b) => (clientFinancials[b.id].profit - clientFinancials[a.id].profit) * dir);
    }

    return result;
  }, [clients, search, sortBy, sortDir, cityFilter, debtFilter, clientFinancials]);

  const anyColChecked = Object.values(reportCols).some(Boolean);

  const generatePDF = () => {
    const cols = [
      { key: 'klienti',  label: 'Klienti' },
      { key: 'qyteti',   label: 'Qyteti' },
      { key: 'fitimi',   label: 'Fitimi' },
      { key: 'totali',   label: 'Totali Blerjeve' },
      { key: 'detyrimi', label: 'Detyrimi' },
    ].filter(c => reportCols[c.key]);

    const totFitimi = sortedAndFilteredClients.reduce((s, c) => s + (clientFinancials[c.id]?.profit || 0), 0);
    const totSpent  = sortedAndFilteredClients.reduce((s, c) => s + (clientFinancials[c.id]?.spent  || 0), 0);
    const totDebt   = sortedAndFilteredClients.reduce((s, c) => s + (clientFinancials[c.id]?.debt   || 0), 0);

    const filterDesc = [
      cityFilter !== 'all' ? `Qyteti: ${cityFilter}` : '',
      debtFilter === 'with_debt' ? 'Me detyrim' : debtFilter === 'no_debt' ? 'Pa detyrim' : '',
      search.trim() ? `Kërkim: "${search.trim()}"` : '',
    ].filter(Boolean).join(' · ');

    const rows = sortedAndFilteredClients.map(c => {
      const fin = clientFinancials[c.id];
      return cols.map(col => {
        if (col.key === 'klienti') return `<td>${c.name}</td>`;
        if (col.key === 'qyteti') return `<td>${c.city || '—'}</td>`;
        if (col.key === 'fitimi') return `<td class="num green">+${Math.round(fin.profit).toLocaleString()} L</td>`;
        if (col.key === 'totali') return `<td class="num">${Math.round(fin.spent).toLocaleString()} L</td>`;
        if (col.key === 'detyrimi') return `<td class="num ${fin.debt > 0 ? 'red' : ''}">${Math.round(fin.debt).toLocaleString()} L</td>`;
        return '<td>—</td>';
      }).join('');
    });

    const totalRow = cols.map(col => {
      if (col.key === 'klienti') return `<td><strong>TOTALI · ${sortedAndFilteredClients.length} klientë</strong></td>`;
      if (col.key === 'qyteti') return '<td>—</td>';
      if (col.key === 'fitimi') return `<td class="num green"><strong>+${Math.round(totFitimi).toLocaleString()} L</strong></td>`;
      if (col.key === 'totali') return `<td class="num"><strong>${Math.round(totSpent).toLocaleString()} L</strong></td>`;
      if (col.key === 'detyrimi') return `<td class="num red"><strong>${Math.round(totDebt).toLocaleString()} L</strong></td>`;
      return '<td>—</td>';
    }).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Raport Klientësh</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Arial,sans-serif;font-size:11px;color:#1e293b;padding:24px}
  h1{font-size:16px;font-weight:900;text-transform:uppercase;letter-spacing:.1em;margin-bottom:4px}
  .sub{font-size:9px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:.15em;margin-bottom:16px}
  table{width:100%;border-collapse:collapse;margin-top:8px}
  th{background:#1e293b;color:#fff;padding:8px 12px;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.12em;font-weight:900}
  td{padding:7px 12px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
  tr:last-child td{border-bottom:none}
  tr.total-row td{background:#f8fafc;border-top:2px solid #e2e8f0;font-size:10px}
  .num{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
  th.num{text-align:right}
  .green{color:#16a34a}
  .red{color:#dc2626}
  .footer{margin-top:16px;font-size:8px;color:#94a3b8;text-align:right}
  @media print{body{padding:12px}@page{margin:1cm;size:A4}}
</style></head><body>
<h1>Raport Klientësh</h1>
<div class="sub">${new Date().toLocaleDateString('sq-AL', {day:'2-digit',month:'long',year:'numeric'})}${filterDesc ? ' · ' + filterDesc : ''}</div>
<table>
  <thead><tr>${cols.map(c => `<th class="${['fitimi','totali','detyrimi'].includes(c.key)?'num':''}">${c.label}</th>`).join('')}</tr></thead>
  <tbody>
    ${rows.map(r => `<tr>${r}</tr>`).join('')}
    <tr class="total-row">${totalRow}</tr>
  </tbody>
</table>
<div class="footer">INTAL · Gjeneruar automatikisht</div>
<script>window.onload=()=>{window.print();}</script>
</body></html>`;

    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  const sortableTh = (label: string, col: SortOption, align: 'l' | 'r' = 'r') => {
    const active = sortBy === col;
    const arrow = col === 'alphabetical'
      ? (active ? (sortDir === 'desc' ? '↓ A-Z' : '↑ Z-A') : '↕')
      : (active ? (sortDir === 'desc' ? '↓' : '↑') : '↕');
    return (
      <th scope="col" className={align === 'r' ? 'r' : undefined} aria-sort={active ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className="cp-sort" aria-pressed={active} style={{ textAlign: align === 'r' ? 'right' : 'left' }}
          onClick={() => {
            if (col === 'alphabetical') {
              if (sortBy === 'alphabetical') setSortDir(d => d === 'desc' ? 'asc' : 'desc'); else { setSortBy('alphabetical'); setSortDir('desc'); }
            } else if (active) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
            else { setSortBy(col); setSortDir('desc'); }
          }}>
          {label} <span className={active ? '' : 'idle'}>{arrow}</span>
        </button>
      </th>
    );
  };

  const reportColOptions = [
    ['klienti', 'Klienti'], ['qyteti', 'Qyteti'], ['fitimi', 'Fitimi'], ['totali', 'Totali'], ['detyrimi', 'Detyrimi'],
  ] as const;

  return (
    <div className="pg-wrap cm-wrap">
      {/* Kartat */}
      <section className="cp-cards cm-cards" aria-label="Përmbledhje">
        <div className="cp-card dark">
          <span className="cp-label"><Wallet size={16} strokeWidth={1.8}/> DETYRIMI TOTAL I KLIENTËVE</span>
          <span className="cp-num-row"><span className="cp-num cm-neg-dark">{totalGlobalDebt.toLocaleString()}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card">
          <span className="cp-label"><UserCircle2 size={16} strokeWidth={1.8}/> TOTALI I KLIENTËVE</span>
          <span className="cp-num-row"><span className="cp-num">{clients.length}</span><span className="cp-unit">KLIENTË</span></span>
        </div>
        <div className="cp-card">
          <span className="cp-label"><MapPin size={16} strokeWidth={1.8}/> QYTETE TË MBULUARA</span>
          <span className="cp-num-row"><span className="cp-num">{uniqueCities.length}</span><span className="cp-unit">QYTETE</span></span>
        </div>
      </section>

      {/* Filtrat */}
      <section className="cp-panel cm-filter" aria-label="Filtrat">
        <label className="cp-search cm-search">
          <Search size={16} strokeWidth={1.8} color="#6E6764"/>
          <input type="search" aria-label="Kërko klientin me emër ose qytet" placeholder="Kërko klientin me emër ose qytet..." value={search} onChange={e => setSearch(e.target.value)}/>
        </label>
        <label className="pg-select cm-select">
          <Filter size={15} strokeWidth={1.8}/>
          <select aria-label="Qyteti" className="caps" value={cityFilter} onChange={e => setCityFilter(e.target.value)}>
            <option value="all">TË GJITHA QYTETET</option>
            {uniqueCities.map(city => <option key={city} value={city}>{city.toUpperCase()}</option>)}
          </select>
        </label>
        <label className="pg-select cm-select">
          <Filter size={15} strokeWidth={1.8}/>
          <select aria-label="Lloji i klientëve" className="caps" value={debtFilter} onChange={e => setDebtFilter(e.target.value as 'all' | 'with_debt' | 'no_debt')}>
            <option value="all">TË GJITHË KLIENTËT</option>
            <option value="with_debt">ME DETYRIM</option>
            <option value="no_debt">PA DETYRIM</option>
          </select>
        </label>
        <button type="button" className={`cm-btn-line${anyColChecked ? ' on' : ''}`}
          onClick={() => { if (anyColChecked) { generatePDF(); } else { setShowReportPanel(p => !p); } }}>
          {anyColChecked ? <><Download size={16} strokeWidth={1.8}/> GJENERO</> : <><FileText size={16} strokeWidth={1.8}/> RAPORT</>}
        </button>
        <button type="button" className="cm-add" onClick={() => setIsAdding(true)}>
          <Plus size={16} strokeWidth={1.8}/> SHTO KLIENT TË RI
        </button>
      </section>

      <section className="cp-panel" aria-label="Lista e klientëve">
        {showReportPanel && (
          <div className="cm-report-pick" role="group" aria-label="Kolonat e raportit">
            <span className="cp-label">KOLONAT E RAPORTIT</span>
            {reportColOptions.map(([key, lbl]) => (
              <button key={key} type="button" className={`cm-check${reportCols[key] ? ' on' : ''}`} aria-pressed={reportCols[key]}
                onClick={() => setReportCols(p => ({ ...p, [key]: !p[key] }))}>
                <span className="box">{reportCols[key] && <Check size={11} strokeWidth={3}/>}</span>
                {lbl.toUpperCase()}
              </button>
            ))}
            <button type="button" className="pg-ib cm-close" aria-label="Mbyll raportin"
              onClick={() => { setShowReportPanel(false); setReportCols({ klienti: false, qyteti: false, fitimi: false, totali: false, detyrimi: false }); }}>
              <X size={16}/>
            </button>
          </div>
        )}
        <div className="cp-table-scroll">
          <table className="cp-table cm-table">
            <thead>
              <tr>
                {sortableTh('KLIENTI', 'alphabetical', 'l')}
                {sortableTh('FITIMI', 'profit')}
                {sortableTh('TOTALI BLERJEVE', 'most_billed')}
                {sortableTh('DETYRIMI', 'highest_debt')}
                <th scope="col" className="r">VEPRIME</th>
              </tr>
            </thead>
            <tbody>
              {sortedAndFilteredClients.length > 0 && (() => {
                const totFitimi = sortedAndFilteredClients.reduce((s, c) => s + (clientFinancials[c.id]?.profit || 0), 0);
                const totSpent  = sortedAndFilteredClients.reduce((s, c) => s + (clientFinancials[c.id]?.spent  || 0), 0);
                const totDebt   = sortedAndFilteredClients.reduce((s, c) => s + (clientFinancials[c.id]?.debt   || 0), 0);
                return (
                  <tr className="cm-total-row">
                    <th scope="row">TOTALI · {sortedAndFilteredClients.length} KLIENTË</th>
                    <td className="cp-pos">+{Math.round(totFitimi).toLocaleString()} L</td>
                    <td>{Math.round(totSpent).toLocaleString()} L</td>
                    <td className="cp-neg">{Math.round(totDebt).toLocaleString()} L</td>
                    <td></td>
                  </tr>
                );
              })()}
              {sortedAndFilteredClients.map(client => {
                const fin = clientFinancials[client.id];
                return (
                  <tr key={client.id} className="pg-row-click" onClick={e => { if (!(e.target as HTMLElement).closest('button, a, input, select, textarea, label')) onOpenProfile(client); }}>
                    <th scope="row">
                      <button type="button" className="cm-name" onClick={() => onOpenProfile(client)}>
                        <span className="ic">
                          {client.photo
                            ? <img src={client.photo} alt="" />
                            : <UserCircle2 size={22} strokeWidth={1.5}/>}
                        </span>
                        <span className="tx">
                          <span className="n">{client.name}</span>
                          <span className="c"><MapPin size={12} strokeWidth={1.8}/> {client.city || 'Pa Qytet'}</span>
                        </span>
                      </button>
                    </th>
                    <td className="cp-pos">+{Math.round(fin.profit).toLocaleString()} L</td>
                    <td>{fin.spent.toLocaleString()} L</td>
                    <td className={fin.debt > 0 ? 'cp-neg' : 'cp-pos'}>{fin.debt.toLocaleString()} L</td>
                    <td className="cm-actions">
                      <button type="button" className="cm-profile" onClick={() => onOpenProfile(client)}>
                        <BarChart3 size={15} strokeWidth={1.8}/> PROFIL ANALITIK
                      </button>
                      <button type="button" className="pg-ib ink" onClick={() => handleEdit(client)} title="Ndrysho" aria-label={`Ndrysho ${client.name}`}><Edit2 size={17} strokeWidth={1.6}/></button>
                      <button type="button" className="pg-ib del" onClick={() => setConfirmId(client.id)} title="Fshi" aria-label={`Fshi ${client.name}`}><Trash2 size={17} strokeWidth={1.6}/></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {sortedAndFilteredClients.length === 0 && <div className="cp-empty">Nuk u gjet asnjë klient</div>}
        </div>
      </section>

      {isAdding && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[260] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-[32px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-black text-sm uppercase tracking-tight text-slate-800">{editingId ? 'Përditëso' : 'Regjistro'} Klient</h3>
              <button onClick={resetForm} className="text-slate-400 hover:text-slate-900 transition-colors"><X size={28}/></button>
            </div>
            <form onSubmit={handleSubmit} className="p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Emri i Plotë</label>
                  <input required placeholder="Psh: ARDIAN FILANI" className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-black uppercase focus:border-indigo-500 transition-all" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Qyteti</label>
                  <input placeholder="Psh: TIRANË" className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-black uppercase focus:border-indigo-500 transition-all" value={formData.city} onChange={e => setFormData({...formData, city: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Telefoni</label>
                  <input placeholder="Psh: +355 6X XX XX XXX" className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-black focus:border-indigo-500 transition-all" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Email (Opsional)</label>
                  <input type="email" placeholder="email@shembull.com" className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-black focus:border-indigo-500 transition-all" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Adresa e Plotë</label>
                <textarea rows={2} placeholder="Psh: RRUGA 'DURRËSIT', NR. 45" className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-sm font-black uppercase focus:border-indigo-500 transition-all resize-none" value={formData.address} onChange={e => setFormData({...formData, address: e.target.value})} />
              </div>
              <div className="flex gap-4 pt-4">
                <button type="button" onClick={resetForm} className="flex-1 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-slate-50 rounded-xl hover:bg-slate-100 transition-all">Anulo</button>
                <button type="submit" className="flex-1 bg-indigo-600 text-white py-4 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-xl shadow-indigo-600/20 hover:bg-indigo-700 transition-all active:scale-95">Ruaj të Dhënat</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmId && (
        <ConfirmDialog
          title="Fshi Klientin"
          message={`Klienti "${clients.find(c => c.id === confirmId)?.name}" do të fshihet përgjithmonë. Jeni i sigurt?`}
          onConfirm={() => onDelete(confirmId)}
          onCancel={() => setConfirmId(null)}
        />
      )}
    </div>
  );
};

export default ClientManager;

