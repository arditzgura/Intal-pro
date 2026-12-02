import React, { useState, useMemo } from 'react';
import { Plus, Trash2, Wallet, ArrowDownLeft, ArrowUpRight, X, ChevronDown } from 'lucide-react';
import { Invoice, CashEntry } from '../types';
import MonthPicker from './MonthPicker';

interface Props {
  invoices: Invoice[];
  cashEntries: CashEntry[];
  onAdd: (entry: CashEntry) => void;
  onDelete: (id: string) => void;
}

function getConvVal(val: number, currency: string) {
  return currency === 'EUR' ? val * 100 : val;
}

// Llogarit të gjitha arketimet nga faturat (e njëjta logjikë si Dashboard/Historia)
function buildInflows(invoices: Invoice[]): { date: string; amount: number; label: string; invoiceNumber: string }[] {
  const result: { date: string; amount: number; label: string; invoiceNumber: string }[] = [];
  invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
    if ((inv.payments || []).length > 0) {
      (inv.payments || []).forEach(p => {
        if (p.amount > 0) {
          result.push({ date: p.date.slice(0, 10), amount: getConvVal(p.amount, inv.currency), label: inv.clientName, invoiceNumber: inv.invoiceNumber });
        }
      });
    } else if ((inv.amountPaid || 0) > 0) {
      const d = (inv.paymentDate || inv.date).slice(0, 10);
      result.push({ date: d, amount: getConvVal(inv.amountPaid!, inv.currency), label: inv.clientName, invoiceNumber: inv.invoiceNumber });
    }
    if ((inv.pointsValue || 0) > 0) {
      result.push({ date: inv.date.slice(0, 10), amount: getConvVal(inv.pointsValue!, inv.currency), label: `${inv.clientName} (pikë)`, invoiceNumber: inv.invoiceNumber });
    }
  });
  return result;
}

const today = () => new Date().toLocaleDateString('en-CA');
const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function Arka({ invoices, cashEntries, onAdd, onDelete }: Props) {
  const [selectedMonth, setSelectedMonth] = useState(thisMonth());
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ type: 'pagese' as 'pagese' | 'terheqje', description: '', amount: '', date: today() });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const inflows = useMemo(() => buildInflows(invoices), [invoices]);

  // Balance gjithëkohëshëm (jo vetëm muaji i zgjedhur)
  const totalInAll   = useMemo(() => inflows.reduce((s, r) => s + r.amount, 0), [inflows]);
  const totalOutAll  = useMemo(() => cashEntries.reduce((s, e) => s + e.amount, 0), [cashEntries]);
  const balance      = totalInAll - totalOutAll;

  // Lëvizjet e muajit të zgjedhur
  const monthInflows  = useMemo(() => inflows.filter(r => r.date.slice(0, 7) === selectedMonth), [inflows, selectedMonth]);
  const monthOutflows = useMemo(() => cashEntries.filter(e => e.date.slice(0, 7) === selectedMonth), [cashEntries, selectedMonth]);

  const monthIn  = monthInflows.reduce((s, r) => s + r.amount, 0);
  const monthOut = monthOutflows.reduce((s, e) => s + e.amount, 0);

  // Të gjitha lëvizjet e muajit të renditura sipas datës (zbritëse)
  type Row = { date: string; dir: 'in' | 'out'; amount: number; label: string; id: string; invoiceNumber?: string; type?: string };
  const rows: Row[] = useMemo(() => {
    const r: Row[] = [
      ...monthInflows.map((inf, i) => ({ date: inf.date, dir: 'in' as const, amount: inf.amount, label: inf.label, id: `in-${i}-${inf.date}`, invoiceNumber: inf.invoiceNumber })),
      ...monthOutflows.map(e => ({ date: e.date, dir: 'out' as const, amount: e.amount, label: e.description, id: e.id, type: e.type })),
    ];
    return r.sort((a, b) => b.date.localeCompare(a.date));
  }, [monthInflows, monthOutflows]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (!form.description.trim() || isNaN(amt) || amt <= 0) return;
    onAdd({ id: Date.now().toString() + Math.random().toString(36).slice(2), date: form.date, type: form.type, description: form.description.trim(), amount: amt });
    setForm({ type: 'pagese', description: '', amount: '', date: today() });
    setShowForm(false);
  };

  const typeLabel = (t: string) => t === 'pagese' ? 'Pagesë' : 'Tërheqje';
  const typeColor = (t: string) => t === 'pagese' ? 'text-rose-600 bg-rose-50' : 'text-amber-600 bg-amber-50';

  return (
    <div className="space-y-6">
      {/* Karta e balancit */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-1 bg-slate-900 rounded-3xl p-6 flex flex-col justify-between min-h-[140px]">
          <div className="flex items-center gap-2 mb-2">
            <Wallet size={16} className="text-slate-400" />
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Gjendja Cash</span>
          </div>
          <div>
            <p className={`text-3xl font-black tracking-tight ${balance >= 0 ? 'text-white' : 'text-rose-400'}`}>
              {balance.toLocaleString('sq-AL')} <span className="text-slate-500 text-lg">L</span>
            </p>
            <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mt-1">Totale deri sot</p>
          </div>
        </div>

        <div className="bg-emerald-50 border border-emerald-100 rounded-3xl p-6 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-2">
            <ArrowDownLeft size={16} className="text-emerald-600" />
            <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">Hyrje — {selectedMonth.split('-')[1]}/{selectedMonth.split('-')[0]}</span>
          </div>
          <p className="text-2xl font-black text-emerald-700 tracking-tight">{monthIn.toLocaleString('sq-AL')} <span className="text-emerald-400 text-base">L</span></p>
        </div>

        <div className="bg-rose-50 border border-rose-100 rounded-3xl p-6 flex flex-col justify-between">
          <div className="flex items-center gap-2 mb-2">
            <ArrowUpRight size={16} className="text-rose-500" />
            <span className="text-[9px] font-black text-rose-500 uppercase tracking-widest">Dalje — {selectedMonth.split('-')[1]}/{selectedMonth.split('-')[0]}</span>
          </div>
          <p className="text-2xl font-black text-rose-600 tracking-tight">{monthOut.toLocaleString('sq-AL')} <span className="text-rose-300 text-base">L</span></p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Muaji</span>
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-2 bg-slate-900 hover:bg-slate-700 text-white px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-md hover:shadow-lg active:scale-95">
          <Plus size={14} strokeWidth={3}/> Dalje Cash
        </button>
      </div>

      {/* Forma e shtimit */}
      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-lg space-y-4">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-black text-slate-700 uppercase tracking-widest">Regjistro Dalje</span>
            <button type="button" onClick={() => setShowForm(false)} className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-all">
              <X size={16}/>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {(['pagese', 'terheqje'] as const).map(t => (
              <button key={t} type="button"
                onClick={() => setForm(f => ({ ...f, type: t }))}
                className={`py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border-2 ${form.type === t ? (t === 'pagese' ? 'bg-rose-600 border-rose-600 text-white' : 'bg-amber-500 border-amber-500 text-white') : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
                {t === 'pagese' ? 'Pagesë' : 'Tërheqje'}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <input
              type="text"
              placeholder="Përshkrimi (p.sh. Furnitor XYZ, Qira...)"
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              required
              className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="relative">
                <input
                  type="number"
                  placeholder="Shuma (L)"
                  value={form.amount}
                  onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                  min="1"
                  required
                  className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <input
                type="date"
                value={form.date}
                onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                required
                className="w-full border border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          </div>

          <button type="submit"
            className="w-full bg-slate-900 hover:bg-slate-700 text-white py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all">
            Regjistro
          </button>
        </form>
      )}

      {/* Tabela e lëvizjeve */}
      <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Lëvizjet</span>
          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{rows.length} rekorde</span>
        </div>

        {rows.length === 0 ? (
          <div className="py-16 text-center">
            <Wallet size={32} className="text-slate-200 mx-auto mb-3"/>
            <p className="text-slate-400 text-sm font-bold">Nuk ka lëvizje për këtë muaj</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-50">
            {rows.map(row => (
              <div key={row.id} className="flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors group">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${row.dir === 'in' ? 'bg-emerald-100' : 'bg-rose-100'}`}>
                  {row.dir === 'in'
                    ? <ArrowDownLeft size={15} className="text-emerald-600"/>
                    : <ArrowUpRight size={15} className="text-rose-500"/>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-slate-800 truncate">{row.label}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[9px] font-bold text-slate-400">{row.date}</span>
                    {row.dir === 'in' && row.invoiceNumber && (
                      <span className="text-[8px] font-black text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded-full uppercase tracking-wide">Fatura #{row.invoiceNumber}</span>
                    )}
                    {row.dir === 'out' && row.type && (
                      <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wide ${typeColor(row.type)}`}>{typeLabel(row.type)}</span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-base font-black ${row.dir === 'in' ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {row.dir === 'in' ? '+' : '−'}{row.amount.toLocaleString('sq-AL')} L
                  </p>
                </div>
                {row.dir === 'out' && (
                  <button
                    onClick={() => setConfirmDelete(row.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all shrink-0">
                    <Trash2 size={13}/>
                  </button>
                )}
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
