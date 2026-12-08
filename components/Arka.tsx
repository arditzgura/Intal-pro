import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Trash2, Wallet, ArrowUpRight, X, TrendingDown, ArrowDownLeft, Pencil, ChevronUp, ChevronDown, Search, Filter } from 'lucide-react';
import { Invoice, CashEntry, StockEntry } from '../types';
import MonthPicker from './MonthPicker';
import { normalize } from '../utils/storage';

interface Props {
  invoices: Invoice[];
  cashEntries: CashEntry[];
  stockEntries: StockEntry[];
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

export default function Arka({ invoices, cashEntries, stockEntries, onAdd, onUpdate, onDelete }: Props) {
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

  // Arketimet — e njëjta formulë si Paneli
  const periodCollected = useMemo(() => {
    return invoices
      .filter(inv => inv.status !== 'Anuluar' && (inv.amountPaid || 0) > 0)
      .reduce((total, inv) => {
        if (filterMode === 'all') return total + getConvVal(inv.amountPaid!, inv.currency);
        const payDate = inv.paymentDate ? inv.paymentDate.slice(0, 10) : null;
        const invDate = inv.date.slice(0, 10);
        return ((payDate && matches(payDate)) || matches(invDate))
          ? total + getConvVal(inv.amountPaid!, inv.currency) : total;
      }, 0);
  }, [invoices, filterMode, selectedDay, selectedMonth, selectedYear]); // eslint-disable-line

  // Pagesat dalëse për periudhën — gjithmonë të gjitha (për Gjendja)
  const periodPaymentsAll = useMemo(() =>
    cashEntries.filter(e => matches(e.date)).reduce((s, e) => s + e.amount, 0),
    [cashEntries, filterMode, selectedDay, selectedMonth, selectedYear] // eslint-disable-line
  );

  // Shuma e shfaqur në kartë sipas filtrit të tipit
  const periodPaymentsCard = useMemo(() => {
    let list = cashEntries.filter(e => matches(e.date));
    if (typeFilter !== 'all') list = list.filter(e => e.type === typeFilter);
    return list.reduce((s, e) => s + e.amount, 0);
  }, [cashEntries, filterMode, selectedDay, selectedMonth, selectedYear, typeFilter]); // eslint-disable-line

  const gjendja = periodCollected - periodPaymentsAll;

  // Renditja + filtri i tipit
  const handleSort = (col: SortCol) => {
    if (sortCol === col) setSortAsc(a => !a);
    else { setSortCol(col); setSortAsc(col === 'description'); }
  };

  // Emërtimet unike për filter dropdown
  const uniqueDescriptions = useMemo(() => {
    const base = cashEntries.filter(e => matches(e.date));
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
  }, [cashEntries, filterMode, selectedDay, selectedMonth, selectedYear, typeFilter]); // eslint-disable-line

  const visibleEntries = useMemo(() => {
    let list = cashEntries.filter(e => matches(e.date));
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
  }, [cashEntries, filterMode, selectedDay, selectedMonth, selectedYear, typeFilter, descFilter, searchQuery, sortCol, sortAsc]); // eslint-disable-line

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
    if (entry.type === 'terheqje') return 'Tërheqje';
    if (entry.invoiceAmount && entry.paidAmount && entry.paidAmount < entry.invoiceAmount) return 'Pjesshme';
    return 'Pagesë';
  };
  const entryColor = (entry: CashEntry) => {
    if (entry.type === 'terheqje') return 'text-blue-600 bg-blue-50 border-blue-100';
    if (entry.invoiceAmount && entry.paidAmount && entry.paidAmount < entry.invoiceAmount) return 'text-rose-600 bg-rose-50 border-rose-100';
    return 'text-emerald-600 bg-emerald-50 border-emerald-100';
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(thisYear());
    invoices.forEach(inv => years.add(inv.date.slice(0, 4)));
    cashEntries.forEach(e => years.add(e.date.slice(0, 4)));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices, cashEntries]);

  const filterButtons: { id: FilterMode; label: string }[] = [
    { id: 'today', label: 'Sot' },
    { id: 'day',   label: 'Ditë' },
    { id: 'month', label: 'Muaj' },
    { id: 'year',  label: 'Vit' },
    { id: 'all',   label: 'Gjithë' },
  ];

  const SortIcon = ({ col }: { col: SortCol }) => (
    <span className="inline-flex flex-col ml-1 opacity-40">
      <ChevronUp size={8} className={sortCol === col && sortAsc ? 'opacity-100 text-indigo-600' : ''}/>
      <ChevronDown size={8} className={sortCol === col && !sortAsc ? 'opacity-100 text-indigo-600' : ''}/>
    </span>
  );

  return (
    <div className="space-y-6">

      {/* Kartat */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center"><ArrowDownLeft size={15} className="text-emerald-600"/></div>
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Arketime</span>
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">{periodCollected.toLocaleString('sq-AL')} <span className="text-slate-300 text-base font-bold">L</span></p>
        </div>
        <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center"><ArrowUpRight size={15} className="text-rose-500"/></div>
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
              {typeFilter === 'all' ? 'Pagesa' : typeFilter === 'pagese' ? 'Pagesa' : 'Tërheqje'}
            </span>
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">{periodPaymentsCard.toLocaleString('sq-AL')} <span className="text-slate-300 text-base font-bold">L</span></p>
        </div>
        <div className={`rounded-3xl p-6 shadow-sm border ${gjendja >= 0 ? 'bg-slate-900 border-slate-800' : 'bg-rose-900 border-rose-800'}`}>
          <div className="flex items-center gap-2 mb-3">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${gjendja >= 0 ? 'bg-slate-700' : 'bg-rose-700'}`}><Wallet size={15} className="text-white"/></div>
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Gjendja</span>
          </div>
          <p className="text-2xl font-black text-white tracking-tight">{gjendja.toLocaleString('sq-AL')} <span className="text-slate-500 text-base font-bold">L</span></p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-100 rounded-2xl p-3 flex flex-wrap items-center gap-2 shadow-sm">
        {/* Filtri kohor */}
        <div className="flex gap-1 flex-wrap">
          {filterButtons.map(btn => (
            <button key={btn.id} onClick={() => setFilterMode(btn.id)}
              className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${filterMode === btn.id ? 'bg-slate-900 text-white shadow' : 'text-slate-500 hover:bg-slate-100'}`}>
              {btn.label}
            </button>
          ))}
        </div>
        {filterMode === 'day' && <input type="date" value={selectedDay} onChange={e => setSelectedDay(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-400"/>}
        {filterMode === 'month' && <MonthPicker value={selectedMonth} onChange={setSelectedMonth}/>}
        {filterMode === 'year' && (
          <select value={selectedYear} onChange={e => setSelectedYear(e.target.value)} className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-400">
            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        )}

        {/* Ndarësi */}
        <div className="w-px h-5 bg-slate-200 mx-1 hidden sm:block"/>

        {/* Filtri i tipit */}
        <div className="flex gap-1">
          {(['all', 'pagese', 'terheqje'] as TypeFilter[]).map(t => (
            <button key={t} onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${typeFilter === t
                ? t === 'pagese' ? 'bg-rose-600 text-white' : t === 'terheqje' ? 'bg-amber-500 text-white' : 'bg-indigo-600 text-white'
                : 'text-slate-500 hover:bg-slate-100'}`}>
              {t === 'all' ? 'Të gjitha' : t === 'pagese' ? 'Pagesa' : 'Tërheqje'}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[160px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Kërko..."
            className="w-full pl-8 pr-8 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-400 bg-slate-50"
          />
          {searchQuery && <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><X size={12}/></button>}
        </div>

        <div className="ml-auto">
          <button onClick={() => { setEditingId(null); setForm({ type: 'pagese', description: '', note: '', amount: '', date: todayStr() }); setShowForm(true); }}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-700 text-white px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md active:scale-95">
            <Plus size={13} strokeWidth={3}/> Dalje Cash
          </button>
        </div>
      </div>

      {/* Filter dropdown me emërtimet */}
      {uniqueDescriptions.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="relative">
            <select
              value={descFilter}
              onChange={e => setDescFilter(e.target.value)}
              className="appearance-none pl-4 pr-10 py-2.5 rounded-2xl border-2 border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-700 bg-white focus:outline-none focus:border-indigo-400 cursor-pointer shadow-sm transition-all">
              <option value="all">TË GJITHË EMËRTIMET</option>
              {uniqueDescriptions.map(d => (
                <option key={d.key} value={d.key}>{d.label.toUpperCase()}</option>
              ))}
            </select>
            <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"/>
          </div>
          {descFilter !== 'all' && (() => {
            const sel = uniqueDescriptions.find(d => d.key === descFilter);
            return sel ? (
              <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-100 rounded-2xl px-4 py-2">
                <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest">{sel.count} veprime</span>
                <span className="text-sm font-black text-rose-600">−{sel.total.toLocaleString('sq-AL')} L</span>
                <button onClick={() => setDescFilter('all')} className="text-slate-400 hover:text-slate-700 ml-1"><X size={13}/></button>
              </div>
            ) : null;
          })()}
        </div>
      )}

      {/* Forma */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 uppercase tracking-widest">{editingId ? 'Ndrysho Dalje' : 'Regjistro Dalje'}</span>
            <button type="button" onClick={closeForm} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-all"><X size={16}/></button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(['pagese', 'terheqje'] as const).map(t => (
              <button key={t} type="button" onClick={() => setForm(f => ({ ...f, type: t }))}
                className={`py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border-2 ${form.type === t ? (t === 'pagese' ? 'bg-rose-600 border-rose-600 text-white' : 'bg-amber-500 border-amber-500 text-white') : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
                {t === 'pagese' ? 'Pagesë' : 'Tërheqje'}
              </button>
            ))}
          </div>
          <div className="space-y-3">
            {/* Emërtimi me autocomplete furnitorësh */}
            <div ref={descRef} className="relative">
              <input type="text" placeholder="Emërtimi (p.sh. Furnitor, Qira...)"
                value={form.description}
                onChange={e => { setForm(f => ({ ...f, description: e.target.value })); setShowSuggestions(true); }}
                onFocus={() => setShowSuggestions(true)}
                required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
              {showSuggestions && filteredSuggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                  {filteredSuggestions.map(s => (
                    <button key={s} type="button"
                      onMouseDown={() => { setForm(f => ({ ...f, description: s })); setShowSuggestions(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {form.type === 'pagese' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">Shuma e Faturës</label>
                    <input type="number" placeholder="0" value={form.invoiceAmount} onChange={e => setForm(f => ({ ...f, invoiceAmount: e.target.value }))}
                      min="1" required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest pl-1">Paguar <span className="text-slate-300 normal-case font-medium">(lër bosh = e plotë)</span></label>
                    <input type="number" placeholder="Lër bosh = e plotë" value={form.paidAmount} onChange={e => setForm(f => ({ ...f, paidAmount: e.target.value }))}
                      min="1" className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
                  </div>
                </div>
                {/* Preview statusi */}
                {form.invoiceAmount && (
                  <div className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl border ${
                    form.paidAmount && parseFloat(form.paidAmount) < parseFloat(form.invoiceAmount)
                      ? 'bg-rose-50 border-rose-100'
                      : 'bg-emerald-50 border-emerald-100'
                  }`}>
                    <span className={`text-[9px] font-black uppercase tracking-widest ${
                      form.paidAmount && parseFloat(form.paidAmount) < parseFloat(form.invoiceAmount)
                        ? 'text-rose-600' : 'text-emerald-600'
                    }`}>
                      {form.paidAmount && parseFloat(form.paidAmount) < parseFloat(form.invoiceAmount)
                        ? `Pagesë e pjesshme — mbetet ${(parseFloat(form.invoiceAmount) - parseFloat(form.paidAmount)).toLocaleString('sq-AL')} L`
                        : 'Pagesë e plotë'}
                    </span>
                  </div>
                )}
                <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <input type="number" placeholder="Shuma (L)" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  min="1" required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
                <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
              </div>
            )}
            {/* Shënime opsionale */}
            <textarea placeholder="Shënime (opsionale)..." value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} rows={2}
              className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-600 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 resize-none placeholder:text-slate-300"/>
          </div>
          <button type="submit" className="w-full bg-slate-900 hover:bg-slate-700 text-white py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all">
            {editingId ? 'Ruaj Ndryshimet' : 'Regjistro'}
          </button>
        </form>
      )}

      {/* Tabela */}
      <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Daljet Cash</span>
          <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest">{visibleEntries.length} rekorde</span>
        </div>

        {visibleEntries.length === 0 ? (
          <div className="py-16 text-center">
            <TrendingDown size={32} className="text-slate-200 mx-auto mb-3"/>
            <p className="text-slate-400 text-sm font-bold">Nuk ka dalje cash për këtë periudhë</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="px-6 py-3 text-left">
                  <button onClick={() => handleSort('description')} className="flex items-center text-[9px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-700 transition-colors">
                    Emërtimi <SortIcon col="description"/>
                  </button>
                </th>
                <th className="px-4 py-3 text-left">
                  <button onClick={() => handleSort('date')} className="flex items-center text-[9px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-700 transition-colors">
                    Data <SortIcon col="date"/>
                  </button>
                </th>
                <th className="px-4 py-3 text-left">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Tipi</span>
                </th>
                <th className="px-6 py-3 text-right">
                  <button onClick={() => handleSort('amount')} className="flex items-center justify-end gap-0 text-[9px] font-black text-slate-400 uppercase tracking-widest hover:text-slate-700 transition-colors ml-auto">
                    Vlera <SortIcon col="amount"/>
                  </button>
                </th>
                <th className="px-4 py-3"/>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {visibleEntries.map(entry => (
                <tr key={entry.id} className="hover:bg-slate-50 transition-colors group">
                  <td className="px-6 py-3">
                    <p className="text-sm font-black text-slate-800">{entry.description}</p>
                    {entry.note && <p className="text-[10px] text-slate-400 font-medium mt-0.5">{entry.note}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-bold text-slate-500 whitespace-nowrap">{entry.date.split('-').reverse().join('/')}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-[8px] font-black px-2 py-1 rounded-full uppercase tracking-wide border ${entryColor(entry)}`}>{entryLabel(entry)}</span>
                  </td>
                  <td className="px-6 py-3 text-right">
                    <div className="text-right">
                      <span className="text-sm font-black text-rose-500 whitespace-nowrap">−{entry.amount.toLocaleString('sq-AL')} L</span>
                      {entry.invoiceAmount && entry.paidAmount && entry.paidAmount < entry.invoiceAmount && (
                        <p className="text-[9px] text-slate-400 font-bold mt-0.5">/{entry.invoiceAmount.toLocaleString('sq-AL')} L</p>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 justify-end transition-all">
                      <button onClick={() => openEdit(entry)} className="p-1.5 text-slate-300 hover:text-indigo-500 hover:bg-indigo-50 rounded-xl transition-all"><Pencil size={13}/></button>
                      <button onClick={() => setConfirmDelete(entry.id)} className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"><Trash2 size={13}/></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Confirm delete */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-8 shadow-2xl max-w-xs w-full mx-4">
            <p className="text-sm font-black text-slate-800 mb-6 text-center">Fshij këtë regjistrim?</p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmDelete(null)} className="flex-1 py-3 rounded-2xl border border-slate-200 text-[10px] font-black text-slate-600 uppercase tracking-widest hover:bg-slate-50 transition-all">Anulo</button>
              <button onClick={() => { onDelete(confirmDelete); setConfirmDelete(null); }} className="flex-1 py-3 rounded-2xl bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest hover:bg-rose-700 transition-all">Fshij</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
