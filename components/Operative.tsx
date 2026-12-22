import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X, Pencil, Trash2, Calendar, Briefcase, Package, Calculator, ChevronDown, ChevronUp, Search } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './Arka.css';
import { Invoice, Item, StockEntry, OperativeEntry } from '../types';
import MonthPicker from './MonthPicker';
import { normalize } from '../utils/storage';

interface Props {
  invoices: Invoice[];
  items: Item[];
  stockEntries: StockEntry[];
  entries: OperativeEntry[];
  onChange: (list: OperativeEntry[]) => void;
}

const CENTRAL = 'MAGAZINA QENDRORE';
const todayStr = () => new Date().toLocaleDateString('en-CA');
const thisYear = () => new Date().getFullYear().toString();
const thisMonth = () => todayStr().slice(0, 7);

type Mode = 'month' | 'year' | 'all';
type SortCol = 'description' | 'date' | 'method' | 'amount';
type MethodFilter = 'all' | 'dore' | 'banke';

export default function Operative({ invoices, items, stockEntries, entries, onChange }: Props) {
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(thisMonth());
  const [year, setYear] = useState(thisYear());
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ description: '', amount: '', date: todayStr(), note: '', method: 'dore' as 'banke' | 'dore' });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<SortCol>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [methodFilter, setMethodFilter] = useState<MethodFilter>('all');
  const [openList, setOpenList] = useState(true);
  const [openItems, setOpenItems] = useState(true);
  const [showSuggest, setShowSuggest] = useState(false);
  const descRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (descRef.current && !descRef.current.contains(e.target as Node)) setShowSuggest(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const inPeriod = (d: string) => {
    const day = d.slice(0, 10);
    if (mode === 'all') return true;
    if (mode === 'month') return day.slice(0, 7) === month;
    return day.slice(0, 4) === year;
  };

  const availableYears = useMemo(() => {
    const ys = new Set<string>([thisYear()]);
    invoices.forEach(i => ys.add(i.date.slice(0, 4)));
    entries.forEach(e => ys.add(e.date.slice(0, 4)));
    return Array.from(ys).sort((a, b) => b.localeCompare(a));
  }, [invoices, entries]);

  // Artikujt që kanë hyrë nga Magazina Qendrore (sipas fletëhyrjeve)
  const central = useMemo(() => {
    const ids = new Set<string>();
    const names = new Set<string>();
    stockEntries.filter(e => (e.origin || '').trim().toUpperCase() === CENTRAL).forEach(e =>
      e.items.forEach(it => { ids.add(it.itemId); names.add(normalize((it.name || '').trim())); }));
    items.forEach(i => { if ((i.supplier || '').trim().toUpperCase() === CENTRAL) { ids.add(i.id); names.add(normalize(i.name.trim())); } });
    return { ids, names };
  }, [stockEntries, items]);

  // Artikujt e shitur nga Magazina Qendrore në periudhë
  const sold = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; cost: number }>();
    let total = 0;
    invoices.forEach(inv => {
      if (inv.status === 'Anuluar' || !inPeriod(inv.date)) return;
      const conv = (v: number) => inv.currency === 'EUR' ? v * 100 : v;
      inv.items.forEach(it => {
        const nl = normalize((it.name || '').trim());
        if (!(central.ids.has(it.itemId) || central.names.has(nl))) return;
        const qty = Number(it.quantity) || 0;
        const ref = items.find(i => i.id === it.itemId || normalize(i.name.trim()) === nl);
        const row = map.get(nl) || { name: it.name, qty: 0, revenue: 0, cost: 0 };
        row.qty += qty;
        row.revenue += conv(Number(it.price) || 0) * qty;
        row.cost += Number(ref?.purchasePrice || 0) * qty;
        map.set(nl, row);
        total += qty;
      });
    });
    return { rows: Array.from(map.values()).sort((a, b) => b.qty - a.qty), total };
  }, [invoices, items, central, mode, month, year]); // eslint-disable-line

  // Shpenzimet e periudhës (baza e llogaritjes — kërkimi nuk e ndryshon)
  const periodEntries = useMemo(() =>
    entries.filter(e => inPeriod(e.date)).sort((a, b) => b.date.localeCompare(a.date)),
  [entries, mode, month, year]); // eslint-disable-line

  // Lista e shfaqur (filtruar nga kërkimi)
  const visible = useMemo(() => {
    const q = normalize(search.trim());
    let list = periodEntries;
    if (methodFilter !== 'all') list = list.filter(e => (e.method || 'dore') === methodFilter);
    if (q) list = list.filter(e => normalize(e.description).includes(q) || normalize(e.note || '').includes(q));
    return [...list].sort((a, b) => {
      let c = 0;
      if (sortCol === 'description') c = a.description.localeCompare(b.description);
      else if (sortCol === 'date') c = a.date.localeCompare(b.date);
      else if (sortCol === 'method') c = (a.method || 'dore').localeCompare(b.method || 'dore');
      else c = a.amount - b.amount;
      return sortAsc ? c : -c;
    });
  }, [periodEntries, search, methodFilter, sortCol, sortAsc]);
  const handleSort = (col: SortCol) => {
    if (sortCol === col) setSortAsc(a => !a);
    else { setSortCol(col); setSortAsc(col === 'description' || col === 'method'); }
  };
  const sortHead = (col: SortCol, label: string, right = false) => {
    const active = sortCol === col;
    return (
      <th scope="col" className={right ? 'r' : undefined} aria-sort={active ? (sortAsc ? 'ascending' : 'descending') : 'none'} style={{ padding: 0, textAlign: right ? 'right' : 'left' }}>
        <button type="button" className="cp-sort ar-th-btn" aria-pressed={active} onClick={() => handleSort(col)} style={{ textAlign: right ? 'right' : 'left' }}>
          {label}{active ? (sortAsc ? ' ↑' : ' ↓') : <span className="idle"> ↕</span>}
        </button>
      </th>
    );
  };

  const totalExpenses = periodEntries.reduce((s, e) => s + e.amount, 0);
  const shownTotal = visible.reduce((s, e) => s + e.amount, 0);
  const perUnit = sold.total > 0 ? totalExpenses / sold.total : 0;
  const fmt = (n: number, d = 0) => n.toLocaleString('sq-AL', { maximumFractionDigits: d, minimumFractionDigits: d });

  const closeForm = () => { setShowForm(false); setEditingId(null); setForm({ description: '', amount: '', date: todayStr(), note: '', method: 'dore' }); };
  const openEdit = (e: OperativeEntry) => {
    setEditingId(e.id);
    setForm({ description: e.description, amount: String(e.amount), date: e.date, note: e.note || '', method: e.method || 'dore' });
    setShowForm(true);
    setTimeout(() => document.getElementById('op-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = parseFloat(form.amount);
    if (!form.description.trim() || isNaN(amount) || amount <= 0) return;
    const entry: OperativeEntry = {
      id: editingId || Date.now().toString() + Math.random().toString(36).slice(2),
      date: form.date, description: form.description.trim(), amount,
      method: form.method,
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    };
    onChange(editingId ? entries.map(e => e.id === editingId ? entry : e) : [entry, ...entries]);
    closeForm();
  };

  const suggestions = useMemo(() => Array.from(new Set(entries.map(e => e.description.trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b)), [entries]);
  const filteredSuggestions = useMemo(() => {
    const q = normalize(form.description.trim());
    const list = q ? suggestions.filter(x => normalize(x).includes(q)) : suggestions;
    return list.filter(x => normalize(x) !== q);
  }, [suggestions, form.description]);
  const periodLabel = mode === 'all' ? 'GJITHË KOHËS' : mode === 'year' ? `VITI ${year}` : month.split('-').reverse().join('/');

  return (
    <div className="pg-wrap ar-wrap">
      {/* Referenca — gjithmonë në krye */}
      <section className="cp-cards" aria-label="Përmbledhje">
        <div className="cp-card dark">
          <span className="cp-label"><Package size={16} strokeWidth={1.8}/> ARTIKUJ TË SHITUR · MAGAZINA QENDRORE · {periodLabel}</span>
          <span className="cp-num-row"><span className="cp-num">{fmt(sold.total)}</span><span className="cp-unit">NJËSI</span></span>
        </div>
        <div className="cp-card">
          <span className="cp-label"><Briefcase size={16} strokeWidth={1.8}/> SHPENZIME OPERATIVE</span>
          <span className="cp-num-row"><span className="cp-num">{fmt(totalExpenses)}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card green">
          <span className="cp-label"><Calculator size={16} strokeWidth={1.8}/> KOSTO OPERATIVE PËR COPË</span>
          <span className="cp-num-row"><span className="cp-num">{fmt(perUnit, 2)}</span><span className="cp-unit">L / COPË</span></span>
        </div>
      </section>

      {/* Filtrat */}
      <section className="ar-filters" aria-label="Filtrat">
        <div className="ar-row">
          <div className="cp-seg" role="group" aria-label="Periudha">
            {([['month', 'MUAJ'], ['year', 'VIT'], ['all', 'GJITHË']] as [Mode, string][]).map(([m, l]) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>{l}</button>
            ))}
          </div>
          {mode === 'month' && <div className="pg-select pg-month"><Calendar size={16} strokeWidth={1.8}/><MonthPicker value={month} onChange={setMonth}/></div>}
          {mode === 'year' && (
            <label className="pg-select"><Calendar size={16} strokeWidth={1.8}/>
              <select aria-label="Viti" value={year} onChange={e => setYear(e.target.value)}>
                {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          )}
          <div className="cp-seg" role="group" aria-label="Forma e pagesës">
            {([['all', 'TË GJITHA'], ['dore', 'DORË'], ['banke', 'BANKË']] as [MethodFilter, string][]).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={methodFilter === k} onClick={() => setMethodFilter(k)}>{l}</button>
            ))}
          </div>
          <label className="cp-search ar-search">
            <Search size={16} strokeWidth={1.8} color="#6E6764"/>
            <input type="search" aria-label="Kërko te shpenzimet" placeholder="Kërko shpenzimin..." value={search} onChange={e => setSearch(e.target.value)}/>
          </label>
          <button type="button" className="pg-btn-ink ar-new" onClick={() => { setEditingId(null); setForm({ description: '', amount: '', date: todayStr(), note: '', method: 'dore' }); setShowForm(true); }}>
            <Plus size={14} strokeWidth={1.8}/> Shpenzim i ri
          </button>
        </div>
      </section>

      {showForm && (
        <form id="op-form" onSubmit={submit} className="cp-form-panel">
          <div className="cp-form-title ar-form-head">
            <span>{editingId ? 'NDRYSHO SHPENZIMIN' : 'REGJISTRO SHPENZIM OPERATIV'}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="cp-seg" role="group" aria-label="Forma e pagesës">
                {([['dore', 'DORË'], ['banke', 'BANKË']] as const).map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={form.method === k} onClick={() => setForm(f => ({ ...f, method: k }))}>{l}</button>
                ))}
              </div>
              <button type="button" className="pg-ib" onClick={closeForm} aria-label="Mbyll formën"><X size={16}/></button>
            </div>
          </div>
          <div className="cp-form-body">
            <div className="cp-field">
              <span className="lab">EMËRTIMI</span>
              <div ref={descRef} style={{ position: 'relative' }}>
                <input type="text" className="cp-input" placeholder="p.sh. Qira, Taksa, Rrogë, Energji..." autoComplete="off" value={form.description}
                  onChange={e => { setForm(f => ({ ...f, description: e.target.value })); setShowSuggest(true); }}
                  onFocus={() => setShowSuggest(true)} required />
                {showSuggest && filteredSuggestions.length > 0 && (
                  <div className="ar-suggest">
                    {filteredSuggestions.map(x => (
                      <button key={x} type="button" onMouseDown={() => { setForm(f => ({ ...f, description: x })); setShowSuggest(false); }}>{x}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="cp-form-row">
              <label className="cp-field">
                <span className="lab">SHUMA (L)</span>
                <input type="number" className="cp-input" placeholder="0" min="1" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required />
              </label>
              <label className="cp-field">
                <span className="lab">DATA</span>
                <input type="date" className="cp-input" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} required />
              </label>
            </div>
            <label className="cp-field">
              <span className="lab">SHËNIME (OPSIONALE)</span>
              <textarea className="cp-textarea" rows={2} placeholder="Shënime (opsionale)..." value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
            </label>
            <button type="submit" className="cp-btn-primary">{editingId ? 'RUAJ NDRYSHIMET' : 'REGJISTRO'}</button>
          </div>
        </form>
      )}

      {/* Lista e shpenzimeve */}
      <section className="cp-panel">
        <div className="cp-panel-head" role="button" tabIndex={0} aria-expanded={openList} style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => setOpenList(o => !o)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenList(o => !o); } }}>
          <h2 className="cp-h3"><Briefcase size={18} strokeWidth={1.7}/> SHPENZIMET</h2>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="ar-count">{visible.length} rekorde</span>
            <button type="button" className="pg-ib" aria-expanded={openList} aria-label={openList ? 'Mbyll listën e shpenzimeve' : 'Hap listën e shpenzimeve'} tabIndex={-1}>
              {openList ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
            </button>
          </span>
        </div>
        {!openList ? null : visible.length === 0 ? (
          <div className="cp-empty">{(search.trim() || methodFilter !== 'all') ? 'Asnjë shpenzim nuk përputhet me kërkimin' : 'Nuk ka shpenzime operative për këtë periudhë'}</div>
        ) : (
          <div className="cp-table-scroll">
            <table className="cp-table ar-table">
              <thead>
                <tr>
                  {sortHead('description', 'EMËRTIMI')}
                  {sortHead('date', 'DATA')}
                  {sortHead('method', 'PAGESA')}
                  {sortHead('amount', 'VLERA', true)}
                  <th scope="col"><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Veprime</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map(e => (
                  <tr key={e.id} className="pg-row-click" onClick={ev => { if (!(ev.target as HTMLElement).closest('button, a, input, select, textarea, label')) openEdit(e); }}>
                    <th scope="row"><span className="ar-desc"><b>{e.description}</b>{e.note && <small>{e.note}</small>}</span></th>
                    <td className="date">{e.date.split('-').reverse().join('/')}</td>
                    <td className="l chip-cell"><span className={`pg-chip ${e.method === 'banke' ? 'blue' : 'green'}`}>{e.method === 'banke' ? 'BANKË' : 'DORË'}</span></td>
                    <td><span className="ar-amount"><b>{fmt(e.amount)} L</b></span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button type="button" className="pg-ib ink" onClick={() => openEdit(e)} aria-label={`Ndrysho ${e.description}`}><Pencil size={16} strokeWidth={1.6}/></button>
                      <button type="button" className="pg-ib del" onClick={() => setConfirmDelete(e.id)} aria-label={`Fshi ${e.description}`}><Trash2 size={16} strokeWidth={1.6}/></button>
                    </td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">TOTALI</th><td></td><td></td>
                  <td><span className="ar-amount"><b>{fmt((search.trim() || methodFilter !== 'all') ? shownTotal : totalExpenses)} L</b></span></td><td></td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Kosto dhe fitimi për artikull */}
      <section className="cp-panel">
        <div className="cp-panel-head" role="button" tabIndex={0} aria-expanded={openItems} style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => setOpenItems(o => !o)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenItems(o => !o); } }}>
          <h2 className="cp-h3"><Package size={18} strokeWidth={1.7}/> KOSTO OPERATIVE DHE FITIMI PËR ARTIKULL</h2>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="ar-count">{perUnit > 0 ? `${fmt(perUnit, 2)} L / copë` : 'pa shpenzime'}</span>
            <button type="button" className="pg-ib" aria-expanded={openItems} aria-label={openItems ? 'Mbyll listën e artikujve' : 'Hap listën e artikujve'} tabIndex={-1}>
              {openItems ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
            </button>
          </span>
        </div>
        {!openItems ? null : sold.rows.length === 0 ? (
          <div className="cp-empty">Nuk ka shitje nga Magazina Qendrore për këtë periudhë</div>
        ) : (
          <div className="cp-table-scroll">
            <table className="cp-table ar-table">
              <thead>
                <tr>
                  <th scope="col">ARTIKULLI</th>
                  <th scope="col" className="r">SASIA</th>
                  <th scope="col" className="r">FITIMI BRUTO</th>
                  <th scope="col" className="r">KOSTO OPERATIVE</th>
                  <th scope="col" className="r">FITIMI NETO</th>
                </tr>
              </thead>
              <tbody>
                {sold.rows.map(r => {
                  const gross = r.revenue - r.cost;
                  const op = r.qty * perUnit;
                  const net = gross - op;
                  return (
                    <tr key={r.name}>
                      <th scope="row"><span className="ar-desc"><b>{r.name}</b></span></th>
                      <td>{fmt(r.qty)}</td>
                      <td>{fmt(gross)} L</td>
                      <td>{fmt(op)} L</td>
                      <td className={net >= 0 ? 'cp-pos' : 'cp-neg'}>{net > 0 ? '+' : ''}{fmt(net)} L</td>
                    </tr>
                  );
                })}
                {(() => {
                  const g = sold.rows.reduce((t, r) => t + r.revenue - r.cost, 0);
                  const o = totalExpenses > 0 ? totalExpenses : 0;
                  const n = g - o;
                  return (
                    <tr>
                      <th scope="row">TOTALI</th>
                      <td>{fmt(sold.total)}</td>
                      <td>{fmt(g)} L</td>
                      <td>{fmt(o)} L</td>
                      <td className={n >= 0 ? 'cp-pos' : 'cp-neg'}>{n > 0 ? '+' : ''}{fmt(n)} L</td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {confirmDelete && (
        <div className="ar-modal" role="dialog" aria-modal="true">
          <div className="ar-modal-box">
            <p>Fshij këtë shpenzim?</p>
            <div className="ar-modal-actions">
              <button type="button" onClick={() => setConfirmDelete(null)}>Anulo</button>
              <button type="button" className="danger" onClick={() => { onChange(entries.filter(e => e.id !== confirmDelete)); setConfirmDelete(null); }}>Fshij</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
