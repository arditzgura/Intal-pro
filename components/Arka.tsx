import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Trash2, Wallet, ArrowUpRight, X, TrendingDown, ArrowDownLeft, Pencil } from 'lucide-react';
import { Invoice, CashEntry, StockEntry } from '../types';
import MonthPicker from './MonthPicker';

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
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

type FilterMode = 'today' | 'day' | 'month' | 'year' | 'all';

export default function Arka({ invoices, cashEntries, stockEntries, onAdd, onUpdate, onDelete }: Props) {
  const [filterMode, setFilterMode]   = useState<FilterMode>('month');
  const [selectedDay,   setSelectedDay]   = useState(todayStr());
  const [selectedMonth, setSelectedMonth] = useState(thisMonth());
  const [selectedYear,  setSelectedYear]  = useState(new Date().getFullYear().toString());

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ type: 'pagese' as 'pagese' | 'terheqje', description: '', amount: '', date: todayStr() });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const openEdit = (entry: CashEntry) => {
    setEditingId(entry.id);
    setForm({ type: entry.type, description: entry.description, amount: entry.amount.toString(), date: entry.date });
    setShowForm(true);
  };

  const closeForm = () => { setShowForm(false); setEditingId(null); setForm({ type: 'pagese', description: '', amount: '', date: todayStr() }); };
  const [showSuggestions, setShowSuggestions] = useState(false);
  const descRef = useRef<HTMLDivElement>(null);

  // Furnitorët unikë nga flethyrjet
  const suppliers = useMemo(() => {
    const set = new Set<string>();
    stockEntries.forEach(e => { if (e.origin?.trim()) set.add(e.origin.trim()); });
    return Array.from(set).sort();
  }, [stockEntries]);

  const filteredSuppliers = useMemo(() => {
    const q = form.description.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(s => s.toLowerCase().includes(q));
  }, [suppliers, form.description]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (descRef.current && !descRef.current.contains(e.target as Node)) setShowSuggestions(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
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

  // Arketimet nga faturat — e njëjta formulë si Paneli (sum amountPaid)
  const periodCollected = useMemo(() => {
    return invoices
      .filter(inv => inv.status !== 'Anuluar' && (inv.amountPaid || 0) > 0)
      .reduce((total, inv) => {
        if (filterMode === 'all') {
          return total + getConvVal(inv.amountPaid!, inv.currency);
        }
        const payDate  = inv.paymentDate ? inv.paymentDate.slice(0, 10) : null;
        const invDate  = inv.date.slice(0, 10);
        // Nëse ndonjëra nga datat përputhet me periudhën — përfshije
        const matched  = (payDate && matches(payDate)) || matches(invDate);
        return matched ? total + getConvVal(inv.amountPaid!, inv.currency) : total;
      }, 0);
  }, [invoices, filterMode, selectedDay, selectedMonth, selectedYear]); // eslint-disable-line

  // Pagesat (daljet) për periudhën
  const periodPayments = useMemo(() =>
    cashEntries.filter(e => matches(e.date)).reduce((s, e) => s + e.amount, 0),
    [cashEntries, filterMode, selectedDay, selectedMonth, selectedYear] // eslint-disable-line
  );

  const gjendja = periodCollected - periodPayments;

  // Daljet e periudhës të renditura zbritëse
  const visibleEntries = useMemo(() =>
    cashEntries.filter(e => matches(e.date)).sort((a, b) => b.date.localeCompare(a.date)),
    [cashEntries, filterMode, selectedDay, selectedMonth, selectedYear] // eslint-disable-line
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (!form.description.trim() || isNaN(amt) || amt <= 0) return;
    if (editingId) {
      onUpdate({ id: editingId, date: form.date, type: form.type, description: form.description.trim(), amount: amt });
    } else {
      onAdd({ id: Date.now().toString() + Math.random().toString(36).slice(2), date: form.date, type: form.type, description: form.description.trim(), amount: amt });
    }
    closeForm();
  };

  const typeLabel = (t: string) => t === 'pagese' ? 'Pagesë' : 'Tërheqje';
  const typeColor = (t: string) => t === 'pagese' ? 'text-rose-600 bg-rose-50 border-rose-100' : 'text-amber-600 bg-amber-50 border-amber-100';

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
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

  return (
    <div className="space-y-6">

      {/* Kartat e statistikave */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Arketime */}
        <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center">
              <ArrowDownLeft size={15} className="text-emerald-600"/>
            </div>
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Arketime</span>
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">{periodCollected.toLocaleString('sq-AL')} <span className="text-slate-300 text-base font-bold">L</span></p>
        </div>

        {/* Pagesa */}
        <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center">
              <ArrowUpRight size={15} className="text-rose-500"/>
            </div>
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Pagesa</span>
          </div>
          <p className="text-2xl font-black text-slate-800 tracking-tight">{periodPayments.toLocaleString('sq-AL')} <span className="text-slate-300 text-base font-bold">L</span></p>
        </div>

        {/* Gjendja */}
        <div className={`rounded-3xl p-6 shadow-sm border ${gjendja >= 0 ? 'bg-slate-900 border-slate-800' : 'bg-rose-900 border-rose-800'}`}>
          <div className="flex items-center gap-2 mb-3">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${gjendja >= 0 ? 'bg-slate-700' : 'bg-rose-700'}`}>
              <Wallet size={15} className="text-white"/>
            </div>
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Gjendja</span>
          </div>
          <p className="text-2xl font-black text-white tracking-tight">{gjendja.toLocaleString('sq-AL')} <span className="text-slate-500 text-base font-bold">L</span></p>
        </div>
      </div>

      {/* Filtri kohor */}
      <div className="bg-white border border-slate-100 rounded-2xl p-3 flex flex-wrap items-center gap-2 shadow-sm">
        <div className="flex gap-1 flex-wrap">
          {filterButtons.map(btn => (
            <button key={btn.id} onClick={() => setFilterMode(btn.id)}
              className={`px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${filterMode === btn.id ? 'bg-slate-900 text-white shadow' : 'text-slate-500 hover:bg-slate-100'}`}>
              {btn.label}
            </button>
          ))}
        </div>

        {filterMode === 'day' && (
          <input type="date" value={selectedDay} onChange={e => setSelectedDay(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-400"/>
        )}
        {filterMode === 'month' && (
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth}/>
        )}
        {filterMode === 'year' && (
          <select value={selectedYear} onChange={e => setSelectedYear(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-400">
            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        )}

        <div className="ml-auto">
          <button onClick={() => { setEditingId(null); setForm({ type: 'pagese', description: '', amount: '', date: todayStr() }); setShowForm(true); }}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-700 text-white px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md active:scale-95">
            <Plus size={13} strokeWidth={3}/> Dalje Cash
          </button>
        </div>
      </div>

      {/* Forma e shtimit */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 uppercase tracking-widest">{editingId ? 'Ndrysho Dalje' : 'Regjistro Dalje'}</span>
            <button type="button" onClick={closeForm} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-all">
              <X size={16}/>
            </button>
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
            <div ref={descRef} className="relative">
              <input type="text" placeholder="Përshkrimi (p.sh. Furnitor, Qira...)"
                value={form.description}
                onChange={e => { setForm(f => ({ ...f, description: e.target.value })); setShowSuggestions(true); }}
                onFocus={() => setShowSuggestions(true)}
                required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
              {showSuggestions && filteredSuppliers.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                  {filteredSuppliers.map(s => (
                    <button key={s} type="button"
                      onMouseDown={() => { setForm(f => ({ ...f, description: s })); setShowSuggestions(false); }}
                      className="w-full text-left px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors">
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" placeholder="Shuma (L)" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                min="1" required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                required className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"/>
            </div>
          </div>

          <button type="submit" className="w-full bg-slate-900 hover:bg-slate-700 text-white py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all">
            {editingId ? 'Ruaj Ndryshimet' : 'Regjistro'}
          </button>
        </form>
      )}

      {/* Tabela e daljeve */}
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
          <div className="divide-y divide-slate-50">
            {visibleEntries.map(entry => (
              <div key={entry.id} className="flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors group">
                <div className="w-8 h-8 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                  <ArrowUpRight size={15} className="text-rose-500"/>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-slate-800 truncate">{entry.description}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[9px] font-bold text-slate-400">{entry.date}</span>
                    <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wide border ${typeColor(entry.type)}`}>{typeLabel(entry.type)}</span>
                  </div>
                </div>
                <p className="text-base font-black text-rose-500 shrink-0">−{entry.amount.toLocaleString('sq-AL')} L</p>
                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 shrink-0 transition-all">
                  <button onClick={() => openEdit(entry)}
                    className="p-1.5 text-slate-300 hover:text-indigo-500 hover:bg-indigo-50 rounded-xl transition-all">
                    <Pencil size={13}/>
                  </button>
                  <button onClick={() => setConfirmDelete(entry.id)}
                    className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all">
                    <Trash2 size={13}/>
                  </button>
                </div>
              </div>
            ))}
          </div>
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
