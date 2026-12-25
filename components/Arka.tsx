import { getSupplierRows } from '../utils/supplierCash';
import { getStockPayments, isStockPayment } from '../utils/cash';
import { getInvoicePayments } from '../utils/payments';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Trash2, Wallet, ArrowUpRight, X, TrendingDown, ArrowDownLeft, Pencil, Search, Filter, Calendar, ChevronDown } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './Arka.css';
import { Invoice, CashEntry, StockEntry, Item } from '../types';
import MonthPicker from './MonthPicker';
import { normalize } from '../utils/storage';

interface Props {
  invoices: Invoice[];
  cashEntries: CashEntry[];
  stockEntries: StockEntry[];
  items: Item[];
  onAdd: (entry: CashEntry) => void;
  onUpdate: (entry: CashEntry) => void;
  onDelete: (id: string) => void;
}

function getConvVal(val: number, currency?: string) {
  return currency === 'EUR' ? val * 100 : val;
}

const todayStr = () => new Date().toLocaleDateString('en-CA');
const thisYear = () => new Date().getFullYear().toString();
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

type FilterMode = 'today' | 'day' | 'month' | 'year' | 'all';
type SortCol = 'date' | 'description' | 'amount';
type TypeFilter = 'all' | 'pagese' | 'terheqje';

export default function Arka({ invoices, cashEntries, stockEntries, items, onAdd, onUpdate, onDelete }: Props) {
  const [filterMode,    setFilterMode]    = useState<FilterMode>('year');
  const [selectedDay,   setSelectedDay]   = useState(todayStr());
  const [selectedMonth, setSelectedMonth] = useState(thisMonth());
  const [selectedYear,  setSelectedYear]  = useState(thisYear());
  const [typeFilter,      setTypeFilter]      = useState<TypeFilter>('all');
  const [searchQuery,     setSearchQuery]     = useState('');
  const [descFilter,      setDescFilter]      = useState<string>('all'); // filter by specific description
  const [sortCol,       setSortCol]       = useState<SortCol>('date');
  const [sortAsc,       setSortAsc]       = useState(false);

  const [showForm,    setShowForm]    = useState(false);
  const [editingId,   setEditingId]   = useState<string | null>(null);
  const [form, setForm] = useState({ type: 'pagese' as 'pagese' | 'terheqje', description: '', note: '', amount: '', invoiceAmount: '', paidAmount: '', date: todayStr() });
  const [openList,    setOpenList]    = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const descRef = useRef<HTMLDivElement>(null);

  const openEdit = (entry: CashEntry) => {
    setEditingId(entry.id);
    setForm({
      type: entry.type,
      description: entry.description,
      note: entry.note || '',
      amount: entry.amount.toString(),
      invoiceAmount: entry.invoiceAmount?.toString() || '',
      paidAmount: entry.paidAmount?.toString() || '',
      date: entry.date,
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false); setEditingId(null);
    setForm({ type: 'pagese', description: '', note: '', amount: '', invoiceAmount: '', paidAmount: '', date: todayStr() });
  };

  // Sugjestimet: furnitorët nga flethyrjet + përshkrimet e mëparshme nga arka
  const suggestions = useMemo(() => {
    const set = new Set<string>();
    stockEntries.forEach(e => { if (e.origin?.trim()) set.add(e.origin.trim()); });
    cashEntries.forEach(e => { if (e.description?.trim()) set.add(e.description.trim()); });
    return Array.from(set).sort();
  }, [stockEntries, cashEntries]);

  const filteredSuggestions = useMemo(() => {
    const q = form.description.trim().toLowerCase();
    if (!q) return suggestions;
    return suggestions.filter(s => s.toLowerCase().includes(q));
  }, [suggestions, form.description]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (descRef.current && !descRef.current.contains(e.target as Node)) setShowSuggestions(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Daljet e arkës: veprimet me dorë + pagesat e fletëhyrjeve
  const allEntries = useMemo(
    () => [...cashEntries, ...getStockPayments(stockEntries, cashEntries)],
    [cashEntries, stockEntries]
  );

  const today = todayStr();

  const matches = (d: string) => {
    const day = d.slice(0, 10);
    if (filterMode === 'all')   return true;
    if (filterMode === 'today') return day === today;
    if (filterMode === 'day')   return day === selectedDay;
    if (filterMode === 'month') return day.slice(0, 7) === selectedMonth;
    if (filterMode === 'year')  return day.slice(0, 4) === selectedYear;
    return true;
  };

  // Shuma e shfaqur në kartë sipas filtrit të tipit
  const periodPaymentsCard = useMemo(() => {
    let list = allEntries.filter(e => matches(e.date));
    if (typeFilter !== 'all') list = list.filter(e => e.type === typeFilter);
    return list.reduce((s, e) => s + e.amount, 0);
  }, [allEntries, filterMode, selectedDay, selectedMonth, selectedYear, typeFilter]); // eslint-disable-line

  // Gjendja cash mbartet: gjithçka deri në fund të periudhës së zgjedhur (jo vetëm brenda saj)
  const periodEnd =
    filterMode === 'today' ? today :
    filterMode === 'day'   ? selectedDay :
    filterMode === 'month' ? `${selectedMonth}-31` :
    filterMode === 'year'  ? `${selectedYear}-12-31` : '9999-12-31';
  const upToEnd = (d: string) => d.slice(0, 10) <= periodEnd;


  // Arkëtime/fitimi/dalje sipas periudhës; gjendja mbartet deri në fund të periudhës
  const supplierRows = useMemo(() => {
    const period = new Map(getSupplierRows(invoices, items, stockEntries, allEntries, matches).map(r => [r.name, r]));
    return getSupplierRows(invoices, items, stockEntries, allEntries, upToEnd)
      .map(r => ({ ...(period.get(r.name) || { ...r, sales: 0, collected: 0, profit: 0, out: 0, oldOut: 0 }), balance: r.balance, supplierBalance: r.supplierBalance }));
  }, [invoices, items, stockEntries, allEntries, periodEnd, filterMode, selectedDay, selectedMonth, selectedYear]); // eslint-disable-line
  const supplierTotal = supplierRows.reduce(
    (t, r) => ({ sales: t.sales + r.sales, collected: t.collected + r.collected, profit: t.profit + r.profit, out: t.out + r.out, balance: t.balance + r.balance, oldOut: t.oldOut + r.oldOut, supplierBalance: t.supplierBalance + r.supplierBalance }),
    { sales: 0, collected: 0, profit: 0, out: 0, oldOut: 0, balance: 0, supplierBalance: 0 }
  );
  const money = (v: number) => Math.round(v).toLocaleString('sq-AL');
  // Kartat përputhen me tabelën (pa zërat e transportit të të tretëve)
  const periodCollected = Math.round(supplierTotal.collected);
  const gjendja = Math.round(supplierRows.reduce((t, r) => t + r.balance, 0));

  // Renditja + filtri i tipit
  const handleSort = (col: SortCol) => {
    if (sortCol === col) setSortAsc(a => !a);
    else { setSortCol(col); setSortAsc(col === 'description'); }
  };

  // Emërtimet unike për filter dropdown
  const uniqueDescriptions = useMemo(() => {
    const base = allEntries.filter(e => matches(e.date));
    const filtered = typeFilter !== 'all' ? base.filter(e => e.type === typeFilter) : base;
    const map: Record<string, { label: string; total: number; count: number }> = {};
    filtered.forEach(e => {
      const key = normalize(e.description.trim());
      if (!map[key]) map[key] = { label: e.description.trim(), total: 0, count: 0 };
      map[key].total += e.amount;
      map[key].count++;
    });
    return Object.entries(map)
      .sort(([, a], [, b]) => b.total - a.total)
      .map(([key, v]) => ({ key, ...v }));
  }, [allEntries, filterMode, selectedDay, selectedMonth, selectedYear, typeFilter]); // eslint-disable-line

  const visibleEntries = useMemo(() => {
    let list = allEntries.filter(e => matches(e.date));
    if (typeFilter !== 'all') list = list.filter(e => e.type === typeFilter);
    if (descFilter !== 'all') list = list.filter(e => normalize(e.description.trim()) === descFilter);
    if (searchQuery.trim()) {
      const q = normalize(searchQuery.trim());
      list = list.filter(e => normalize(e.description).includes(q) || normalize(e.note || '').includes(q));
    }
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'date')        cmp = a.date.localeCompare(b.date);
      if (sortCol === 'description') cmp = a.description.localeCompare(b.description);
      if (sortCol === 'amount')      cmp = a.amount - b.amount;
      return sortAsc ? cmp : -cmp;
    });
  }, [allEntries, filterMode, selectedDay, selectedMonth, selectedYear, typeFilter, descFilter, searchQuery, sortCol, sortAsc]); // eslint-disable-line

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.type === 'pagese') {
      const invAmt = parseFloat(form.invoiceAmount);
      if (!form.description.trim() || isNaN(invAmt) || invAmt <= 0) return;
      const paidAmt = form.paidAmount.trim() ? parseFloat(form.paidAmount) : invAmt;
      if (isNaN(paidAmt) || paidAmt <= 0) return;
      const entry: CashEntry = {
        id: editingId || Date.now().toString() + Math.random().toString(36).slice(2),
        date: form.date, type: 'pagese',
        description: form.description.trim(),
        note: form.note.trim() || undefined,
        amount: paidAmt,
        invoiceAmount: invAmt,
        paidAmount: paidAmt,
      };
      if (editingId) onUpdate(entry); else onAdd(entry);
    } else {
      const amt = parseFloat(form.amount);
      if (!form.description.trim() || isNaN(amt) || amt <= 0) return;
      const entry: CashEntry = {
        id: editingId || Date.now().toString() + Math.random().toString(36).slice(2),
        date: form.date, type: 'terheqje',
        description: form.description.trim(),
        note: form.note.trim() || undefined,
        amount: amt,
      };
      if (editingId) onUpdate(entry); else onAdd(entry);
    }
    closeForm();
  };

  const entryLabel = (entry: CashEntry) => {
    if (isStockPayment(entry)) return 'Pagesë fature';
    if (entry.type === 'terheqje') return 'Tërheqje';
    if (entry.invoiceAmount && entry.paidAmount && entry.paidAmount < entry.invoiceAmount) return 'Pjesshme';
    return 'Pagesë';
  };
  const entryChip = (entry: CashEntry): 'green' | 'blue' | 'red' => {
    if (entry.type === 'terheqje') return 'blue';
    if (entry.invoiceAmount && entry.paidAmount && entry.paidAmount < entry.invoiceAmount) return 'red';
    return 'green';
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(thisYear());
    invoices.forEach(inv => years.add(inv.date.slice(0, 4)));
    allEntries.forEach(e => years.add(e.date.slice(0, 4)));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices, allEntries]);

  const filterButtons: { id: FilterMode; label: string }[] = [
    { id: 'today', label: 'Sot' },
    { id: 'day',   label: 'Ditë' },
    { id: 'month', label: 'Muaj' },
    { id: 'year',  label: 'Vit' },
    { id: 'all',   label: 'Gjithë' },
  ];

  const sortHead = (col: SortCol, label: string, align: 'left' | 'right') => {
    const active = sortCol === col;
    return (
      <th scope="col" aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'} style={{ padding: 0, borderBottom: '1px solid var(--cp-ink)', textAlign: align }}>
        <button type="button" className="cp-sort ar-th-btn" aria-pressed={active} onClick={() => handleSort(col)} style={{ textAlign: align }}>
          {label}{active ? (sortAsc ? ' ↑' : ' ↓') : <span className="idle"> ↕</span>}
        </button>
      </th>
    );
  };

  const invoiceInputPartial = form.paidAmount && parseFloat(form.paidAmount) < parseFloat(form.invoiceAmount);

  return (
    <div className="pg-wrap ar-wrap">

      {/* Kartat */}
      <section className="cp-cards" aria-label="Përmbledhje">
        <div className="cp-card green">
          <span className="cp-label"><ArrowDownLeft size={16} strokeWidth={1.8}/> ARKËTIME</span>
          <span className="cp-num-row"><span className="cp-num">{periodCollected.toLocaleString('sq-AL')}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card">
          <span className="cp-label ar-neg-label"><ArrowUpRight size={16} strokeWidth={1.8}/> {typeFilter === 'terheqje' ? 'TËRHEQJE' : 'PAGESA'}</span>
          <span className="cp-num-row"><span className="cp-num">{periodPaymentsCard.toLocaleString('sq-AL')}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card dark">
          <span className="cp-label"><Wallet size={16} strokeWidth={1.8}/> GJENDJA</span>
          <span className="cp-num-row"><span className={`cp-num${gjendja < 0 ? ' ar-neg-dark' : ''}`}>{gjendja.toLocaleString('sq-AL')}</span><span className="cp-unit">L</span></span>
        </div>
      </section>

      {/* Filtrat */}
      <section className="ar-filters" aria-label="Filtrat">
        <div className="ar-row">
          <div className="cp-seg" role="group" aria-label="Periudha">
            {filterButtons.map(btn => (
              <button key={btn.id} type="button" aria-pressed={filterMode === btn.id} onClick={() => setFilterMode(btn.id)}>{btn.label.toUpperCase()}</button>
            ))}
          </div>
          {filterMode === 'day' && (
            <label className="pg-select"><Calendar size={16} strokeWidth={1.8}/><input type="date" aria-label="Dita" value={selectedDay} onChange={e => setSelectedDay(e.target.value)}/></label>
          )}
          {filterMode === 'month' && (
            <div className="pg-select pg-month"><Calendar size={16} strokeWidth={1.8}/><MonthPicker value={selectedMonth} onChange={setSelectedMonth}/></div>
          )}
          {filterMode === 'year' && (
            <label className="pg-select"><Calendar size={16} strokeWidth={1.8}/>
              <select aria-label="Viti" value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
                {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          )}
          <div className="cp-seg" role="group" aria-label="Tipi">
            {(['all', 'pagese', 'terheqje'] as TypeFilter[]).map(t => (
              <button key={t} type="button" aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>
                {t === 'all' ? 'TË GJITHA' : t === 'pagese' ? 'PAGESA' : 'TËRHEQJE'}
              </button>
            ))}
          </div>
          <button type="button" className="pg-btn-ink ar-new" onClick={() => { setEditingId(null); setForm({ type: 'pagese', description: '', note: '', amount: '', invoiceAmount: '', paidAmount: '', date: todayStr() }); setShowForm(true); }}>
            <Plus size={14} strokeWidth={1.8}/> Dalje Cash
          </button>
        </div>

        <div className="ar-row">
          <label className="cp-search ar-search">
            <Search size={16} strokeWidth={1.8} color="#6E6764"/>
            <input type="search" aria-label="Kërko te daljet" placeholder="Kërko..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}/>
          </label>
          {uniqueDescriptions.length > 0 && (
            <label className="pg-select">
              <Filter size={15} strokeWidth={1.8}/>
              <select className="caps" aria-label="Emërtimi" value={descFilter} onChange={e => setDescFilter(e.target.value)}>
                <option value="all">TË GJITHË EMËRTIMET</option>
                {uniqueDescriptions.map(d => (
                  <option key={d.key} value={d.key}>{d.label.toUpperCase()}</option>
                ))}
              </select>
            </label>
          )}
          {descFilter !== 'all' && (() => {
            const sel = uniqueDescriptions.find(d => d.key === descFilter);
            return sel ? (
              <div className="ar-selected">
                <span>{sel.count} veprime</span>
                <b>−{sel.total.toLocaleString('sq-AL')} L</b>
                <button type="button" className="pg-ib" onClick={() => setDescFilter('all')} aria-label="Hiq filtrin e emërtimit" style={{ width: 32, height: 32 }}><X size={14}/></button>
              </div>
            ) : null;
          })()}
        </div>
      </section>

      {/* Forma */}
      {showForm && (
        <form onSubmit={handleSubmit} className="cp-form-panel">
          <div className="cp-form-title ar-form-head">
            <span>{(editingId ? 'Ndrysho Dalje' : 'Regjistro Dalje').toUpperCase()}</span>
            <button type="button" className="pg-ib" onClick={closeForm} aria-label="Mbyll formën"><X size={16}/></button>
          </div>
          <div className="cp-form-body">
            <div className="cp-seg" role="group" aria-label="Lloji" style={{ alignSelf: 'flex-start' }}>
              {(['pagese', 'terheqje'] as const).map(t => (
                <button key={t} type="button" aria-pressed={form.type === t} onClick={() => setForm(f => ({ ...f, type: t }))}>
                  {t === 'pagese' ? 'PAGESË' : 'TËRHEQJE'}
                </button>
              ))}
            </div>

            <div className="cp-field">
              <span className="lab">EMËRTIMI</span>
              <div ref={descRef} style={{ position: 'relative' }}>
                <input type="text" className="cp-input" placeholder="Emërtimi (p.sh. Furnitor, Qira...)"
                  value={form.description}
                  onChange={e => { setForm(f => ({ ...f, description: e.target.value })); setShowSuggestions(true); }}
                  onFocus={() => setShowSuggestions(true)}
                  required />
                {showSuggestions && filteredSuggestions.length > 0 && (
                  <div className="ar-suggest">
                    {filteredSuggestions.map(s => (
                      <button key={s} type="button" onMouseDown={() => { setForm(f => ({ ...f, description: s })); setShowSuggestions(false); }}>{s}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {form.type === 'pagese' ? (
              <>
                <div className="cp-form-row">
                  <label className="cp-field">
                    <span className="lab">SHUMA E FATURËS</span>
                    <input type="number" className="cp-input" placeholder="0" value={form.invoiceAmount} onChange={e => setForm(f => ({ ...f, invoiceAmount: e.target.value }))} min="1" required />
                  </label>
                  <label className="cp-field">
                    <span className="lab">PAGUAR (LËR BOSH = E PLOTË)</span>
                    <input type="number" className="cp-input" placeholder="Lër bosh = e plotë" value={form.paidAmount} onChange={e => setForm(f => ({ ...f, paidAmount: e.target.value }))} min="1" />
                  </label>
                </div>
                {form.invoiceAmount && (
                  <div className={`ar-status${invoiceInputPartial ? ' partial' : ''}`}>
                    {invoiceInputPartial
                      ? `Pagesë e pjesshme — mbetet ${(parseFloat(form.invoiceAmount) - parseFloat(form.paidAmount)).toLocaleString('sq-AL')} L`
                      : 'Pagesë e plotë'}
                  </div>
                )}
                <label className="cp-field">
                  <span className="lab">DATA</span>
                  <input type="date" className="cp-input" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} required />
                </label>
              </>
            ) : (
              <div className="cp-form-row">
                <label className="cp-field">
                  <span className="lab">SHUMA (L)</span>
                  <input type="number" className="cp-input" placeholder="Shuma (L)" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} min="1" required />
                </label>
                <label className="cp-field">
                  <span className="lab">DATA</span>
                  <input type="date" className="cp-input" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} required />
                </label>
              </div>
            )}

            <label className="cp-field">
              <span className="lab">SHËNIME (OPSIONALE)</span>
              <textarea className="cp-textarea" placeholder="Shënime (opsionale)..." value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} rows={2} />
            </label>

            <button type="submit" className="cp-btn-primary">
              {(editingId ? 'Ruaj Ndryshimet' : 'Regjistro').toUpperCase()}
            </button>
          </div>
        </form>
      )}

      {/* Pasqyra sipas furnitorit */}
      {supplierRows.length > 0 && (
        <section className="cp-panel">
          <div className="cp-panel-head">
            <h2 className="cp-h3"><Wallet size={18} strokeWidth={1.7} color="#1F6B45"/> PASQYRA SIPAS FURNITORIT · NGA 01/01/2026</h2>
          </div>
          <div className="cp-table-scroll">
            <table className="cp-table ar-table ar-sup">
              <thead>
                <tr>
                  <th scope="col">FURNITORI</th>
                  <th scope="col">SHITJE</th>
                  <th scope="col">FITIMI</th>
                  <th scope="col">DALJE</th>
                  <th scope="col">GJENDJA CASH</th>
                </tr>
              </thead>
              <tbody>
                {supplierRows.map(r => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    <td>{money(r.sales)} L</td>
                    <td>{money(r.profit)} L</td>
                    <td className="ar-out">{r.out ? `−${money(r.out)}` : '0'} L</td>
                    <td className={r.supplierBalance < 0 ? 'ar-out' : 'ar-in'}>{money(r.supplierBalance)} L</td>
                  </tr>
                ))}
                <tr className="ar-sup-total">
                  <th scope="row">TOTALI</th>
                  <td>{money(supplierTotal.sales)} L</td>
                  <td>{money(supplierTotal.profit)} L</td>
                  <td className="ar-out">{supplierTotal.out ? `−${money(supplierTotal.out)}` : '0'} L</td>
                  <td className={supplierTotal.supplierBalance < 0 ? 'ar-out' : 'ar-in'}>{money(supplierTotal.supplierBalance)} L</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tabela */}
      <section className="cp-panel">
        <div className="cp-panel-head ar-toggle" role="button" tabIndex={0} aria-expanded={openList}
          onClick={() => setOpenList(o => !o)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenList(o => !o); } }}>
          <h2 className="cp-h3"><ArrowUpRight size={18} strokeWidth={1.7} color="#B42318"/> DALJET CASH</h2>
          <span className="ar-head-right">
            <span className="ar-count">{visibleEntries.length} rekorde</span>
            {visibleEntries.length > 0 && <b className="ar-head-total">−{Math.round(visibleEntries.reduce((t, e) => t + e.amount, 0)).toLocaleString('sq-AL')} L</b>}
            <ChevronDown size={18} strokeWidth={1.8} style={{ transform: openList ? 'rotate(180deg)' : undefined }}/>
          </span>
        </div>

        {!openList ? null : visibleEntries.length === 0 ? (
          <div className="cp-empty">
            <TrendingDown size={28} style={{ margin: '0 auto 12px', color: 'var(--cp-line)' }}/>
            Nuk ka dalje cash për këtë periudhë
          </div>
        ) : (
          <div className="cp-table-scroll">
            <table className="cp-table ar-table">
              <thead>
                <tr>
                  {sortHead('description', 'EMËRTIMI', 'left')}
                  {sortHead('date', 'DATA', 'left')}
                  <th scope="col" style={{ paddingLeft: 8 }}>TIPI</th>
                  {sortHead('amount', 'VLERA', 'right')}
                  <th scope="col"><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Veprime</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map(entry => (
                  <tr key={entry.id}>
                    <th scope="row" style={{ whiteSpace: 'nowrap' }}>
                      <span className="ar-desc">
                        <b>{entry.description}</b>
                        {entry.note && <small>{entry.note}</small>}
                      </span>
                    </th>
                    <td className="date">{entry.date.split('-').reverse().join('/')}</td>
                    <td className="l chip-cell" style={{ paddingLeft: 8 }}><span className={`pg-chip ${entryChip(entry)}`}>{entryLabel(entry).toUpperCase()}</span></td>
                    <td>
                      <span className="ar-amount">
                        <b>−{entry.amount.toLocaleString('sq-AL')} L</b>
                        {entry.invoiceAmount && entry.paidAmount && entry.paidAmount < entry.invoiceAmount && (
                          <small>nga {entry.invoiceAmount.toLocaleString('sq-AL')} L</small>
                        )}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {isStockPayment(entry) ? <span className="ar-count" title="Ndryshohet te Fletëhyrje">NGA FLETËHYRJA</span> : (<>
                      <button type="button" className="pg-ib ink" onClick={() => openEdit(entry)} title="Ndrysho" aria-label={`Ndrysho ${entry.description}`}><Pencil size={16} strokeWidth={1.6}/></button>
                      <button type="button" className="pg-ib del" onClick={() => setConfirmDelete(entry.id)} title="Fshi" aria-label={`Fshi ${entry.description}`}><Trash2 size={16} strokeWidth={1.6}/></button>
                      </>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirm delete */}
      {confirmDelete && (
        <div className="ar-modal" role="dialog" aria-modal="true">
          <div className="ar-modal-box">
            <p>Fshij këtë regjistrim?</p>
            <div className="ar-modal-actions">
              <button type="button" onClick={() => setConfirmDelete(null)}>Anulo</button>
              <button type="button" className="danger" onClick={() => { onDelete(confirmDelete); setConfirmDelete(null); }}>Fshij</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
