
import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Item, StockEntry, Invoice, Client } from '../types';
import { X, Package, ArrowUpCircle, ArrowDownCircle, TrendingUp, DollarSign, Clock, Filter, Landmark, BarChart3, PieChart, Calculator, ArrowUpRight, Search, Trash2, Tag, CheckCircle2, History, Box, Plus, LayoutGrid, ArrowDownWideNarrow, MapPin, Calendar, ArrowLeft, ShoppingCart, FileText, Pencil, Check } from 'lucide-react';
import MonthPicker from './MonthPicker';

interface Props {
  item: Item;
  stockEntries: StockEntry[];
  invoices: Invoice[];
  clients: Client[];
  onUpdateItem: (updatedItem: Item) => void;
  onUpdateStockEntry?: (updatedEntry: StockEntry) => void;
  onClose: () => void;
  initialTab?: 'shitje' | 'hyrje' | 'profil';
}

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return "";
  const datePart = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const [y, m, d] = datePart.split("-");
  return `${d}/${m}/${y}`;
};

interface EditStockRow {
  entryId: string;
  itemIdx: number;
  quantity: string;
  purchasePrice: string;
  sellingPrice: string;
}

// Komponent i veçantë me state të izoluar për edit stock
const StockCard: React.FC<{ item: Item; computedStock: number; onUpdateItem: (u: Item) => void }> = ({ item, computedStock, onUpdateItem }) => {
  const [editing, setEditing] = React.useState(false);
  const [val, setVal] = React.useState('');

  const startEdit = () => { setVal(item.stock != null ? String(item.stock) : String(computedStock)); setEditing(true); };
  const save = () => { const n = val.trim() === '' ? undefined : Number(val); onUpdateItem({ ...item, stock: n }); setEditing(false); };
  const cancel = () => setEditing(false);

  const displayVal = item.stock != null ? item.stock : computedStock;
  const isNeg = displayVal < 0;

  return (
    <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm relative overflow-hidden">
      <div className="absolute -right-4 -top-4 opacity-5 pointer-events-none"><Package size={80}/></div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Gjendja (Stock)</p>
        {!editing && (
          <button type="button" onClick={startEdit} className="text-slate-400 hover:text-amber-500 p-1.5 rounded-lg border border-slate-200 hover:border-amber-300 hover:bg-amber-50 transition-all">
            <Pencil size={13}/>
          </button>
        )}
      </div>
      {editing ? (
        <div className="flex flex-col gap-3 mt-3">
          <input autoFocus type="number" value={val} onChange={e => setVal(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }}
            className="w-full border-2 border-indigo-400 rounded-xl px-3 py-2 text-2xl font-black outline-none focus:ring-2 focus:ring-indigo-300 text-center" placeholder="0"
          />
          <div className="flex gap-2">
            <button type="button" onClick={save} className="flex-1 bg-emerald-500 text-white py-2 rounded-xl text-[10px] font-black uppercase hover:bg-emerald-600 flex items-center justify-center gap-1"><Check size={13}/> Ruaj</button>
            <button type="button" onClick={cancel} className="flex-1 bg-slate-200 text-slate-600 py-2 rounded-xl text-[10px] font-black uppercase hover:bg-slate-300 flex items-center justify-center gap-1"><X size={13}/> Anulo</button>
          </div>
        </div>
      ) : (
        <>
          <p className={`text-4xl font-black tracking-tighter mt-2 ${isNeg ? 'text-rose-500' : 'text-slate-900'}`}>
            {displayVal.toLocaleString()} <span className="text-sm font-bold opacity-30">{item.unit.toUpperCase()}</span>
          </p>
          {item.stock != null && <p className="text-[9px] font-bold text-amber-500 uppercase mt-1">★ Manual</p>}
        </>
      )}
    </div>
  );
};

const ItemProfile: React.FC<Props> = ({ item, stockEntries, invoices, clients, onUpdateItem, onUpdateStockEntry, onClose, initialTab }) => {
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'day' | 'month' | 'year'>('year');
  const [selectedDay, setSelectedDay] = useState(new Date().toLocaleDateString('en-CA'));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [sortBy, setSortBy] = useState<'qty' | 'value' | 'profit' | 'salesCount' | 'price'>('qty');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [activeTab, setActiveTab] = useState<'shitje' | 'hyrje' | 'profil'>(initialTab ?? 'shitje');
  // State për form-in e editimit të profilit
  const [profEdit, setProfEdit] = useState({ name: item.name, unit: item.unit, price: String(item.price), purchasePrice: String(item.purchasePrice ?? ''), code: item.code ?? '' });
  const [profSaved, setProfSaved] = useState(false);
  const [newPrefClientId, setNewPrefClientId] = useState('');
  const [newPrefPrice, setNewPrefPrice] = useState('');
  const [prefSearch, setPrefSearch] = useState('');
  const [editRow, setEditRow] = useState<EditStockRow | null>(null);
  const [editingStock, setEditingStock] = useState(false);
  const [stockValue, setStockValue] = useState<string>(item.stock != null ? String(item.stock) : '');

  // Llogarit stock nga flethyrjet - shitjet (si në ItemManager)
  const computedStock = useMemo(() => {
    const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const nameLower = norm(item.name.trim());
    const totalIn = stockEntries.reduce((acc, entry) => {
      const found = entry.items.find(it => it.itemId === item.id || norm(it.name.trim()) === nameLower);
      return acc + (found ? Number(found.quantity) : 0);
    }, 0);
    const totalOut = invoices.filter(i => i.status !== 'Anuluar').reduce((acc, inv) => {
      let qty = 0;
      inv.items.forEach(it => { if (it.itemId === item.id || norm(it.name.trim()) === nameLower) qty += Number(it.quantity); });
      return acc + qty;
    }, 0);
    return totalIn - totalOut;
  }, [item, stockEntries, invoices]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
    invoices.forEach(i => years.add(i.date.slice(0, 4)));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const getConvVal = (val: number, curr?: string) => curr === 'EUR' ? val * 100 : val;

  const summary = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const checkPeriod = (date: string) => {
      const d = date.slice(0, 10);
      if (filterMode === 'all') return true;
      if (filterMode === 'today') return d === todayStr;
      if (filterMode === 'day') return d === selectedDay;
      if (filterMode === 'month') return date.slice(0, 7) === selectedMonth;
      return date.slice(0, 4) === selectedYear;
    };

    const outgoingByClient: Record<string, any> = {};
    let totalSalesCount = 0;
    invoices.filter(i => checkPeriod(i.date) && i.status !== 'Anuluar').forEach(inv => {
      const foundItems = inv.items.filter(it => it.itemId === item.id || it.name === item.name);
      if (foundItems.length > 0) {
        totalSalesCount++;
        if (!outgoingByClient[inv.clientId]) {
          const client = clients.find(c => c.id === inv.clientId);
          outgoingByClient[inv.clientId] = { clientName: inv.clientName, city: client?.city || 'PA QYTET', qty: 0, value: 0, profit: 0, salesCount: 0 };
        }
        outgoingByClient[inv.clientId].salesCount += 1;
        foundItems.forEach(found => {
          const sellPriceLek = getConvVal(found.price, inv.currency);
          const purchasePrice = Number(item.purchasePrice || 0);
          outgoingByClient[inv.clientId].qty += Number(found.quantity);
          outgoingByClient[inv.clientId].value += getConvVal(found.total, inv.currency);
          outgoingByClient[inv.clientId].profit += (sellPriceLek - purchasePrice) * found.quantity;
          outgoingByClient[inv.clientId].priceSum = (outgoingByClient[inv.clientId].priceSum || 0) + sellPriceLek;
          outgoingByClient[inv.clientId].priceCount = (outgoingByClient[inv.clientId].priceCount || 0) + 1;
        });
      }
    });

    let outgoingList = Object.values(outgoingByClient).map((r: any) => ({
      ...r, avgPrice: r.priceCount > 0 ? Math.round(r.priceSum / r.priceCount) : 0
    }));
    outgoingList.sort((a:any, b:any) => {
      let diff = 0;
      if (sortBy === 'qty') diff = b.qty - a.qty;
      else if (sortBy === 'profit') diff = b.profit - a.profit;
      else if (sortBy === 'salesCount') diff = b.salesCount - a.salesCount;
      else if (sortBy === 'price') diff = b.avgPrice - a.avgPrice;
      else diff = b.value - a.value;
      return sortDir === 'desc' ? diff : -diff;
    });

    return {
      outgoing: outgoingList,
      totalOut: outgoingList.reduce((s, x:any) => s + x.qty, 0),
      totalOutValue: outgoingList.reduce((s, x:any) => s + x.value, 0),
      totalProfit: outgoingList.reduce((s, x:any) => s + x.profit, 0),
      totalSalesCount
    };
  }, [item, invoices, clients, filterMode, selectedDay, selectedMonth, selectedYear, sortBy, sortDir]);

  const itemStockEntries = useMemo(() => {
    return stockEntries
      .filter(e => e.items.some(it => it.itemId === item.id || it.name === item.name))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [stockEntries, item]);

  const handleSaveEdit = () => {
    if (!editRow || !onUpdateStockEntry) return;
    const entry = stockEntries.find(e => e.id === editRow.entryId);
    if (!entry) return;
    const updatedItems = entry.items.map((it, idx) => {
      if (idx !== editRow.itemIdx) return it;
      const qty = Number(editRow.quantity) || it.quantity;
      const pp = Number(editRow.purchasePrice) || it.purchasePrice;
      const sp = Number(editRow.sellingPrice) || it.sellingPrice;
      return { ...it, quantity: qty, purchasePrice: pp, sellingPrice: sp, total: sp * qty };
    });
    const newTotalPurchase = updatedItems.reduce((s, it) => s + it.purchasePrice * it.quantity, 0);
    const newTotalSelling = updatedItems.reduce((s, it) => s + it.sellingPrice * it.quantity, 0);
    onUpdateStockEntry({ ...entry, items: updatedItems, totalPurchaseValue: newTotalPurchase, totalSellingValue: newTotalSelling });
    setEditRow(null);
  };

  const monthNames: Record<string, string> = {
    '01': 'Janar', '02': 'Shkurt', '03': 'Mars', '04': 'Prill', '05': 'Maj', '06': 'Qershor',
    '07': 'Korrik', '08': 'Gusht', '09': 'Shtator', '10': 'Tetor', '11': 'Nëntor', '12': 'Dhjetor'
  };

  const getPeriodLabel = () => {
    if (filterMode === 'all') return 'Gjithë Kohës';
    if (filterMode === 'today') return 'Sot';
    if (filterMode === 'day') return selectedDay.split('-').reverse().join('/');
    if (filterMode === 'month') {
        const [y, m] = selectedMonth.split('-');
        return `${monthNames[m]} ${y}`;
    }
    return `Viti ${selectedYear}`;
  };

  // Grafiku i shitjeve sipas periudhës
  const chartData = useMemo(() => {
    const map: Record<string, { qty: number; value: number }> = {};
    const todayStr = new Date().toLocaleDateString('en-CA');

    invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
      const foundItems = inv.items.filter(it => it.itemId === item.id || it.name === item.name);
      if (!foundItems.length) return;
      const d = inv.date.slice(0, 10);

      let key = '';
      if (filterMode === 'year')       { if (d.slice(0,4) !== selectedYear)  return; key = d.slice(0,7); }
      else if (filterMode === 'month') { if (d.slice(0,7) !== selectedMonth) return; key = d.slice(0,10); }
      else if (filterMode === 'day')   { if (d !== selectedDay) return; key = d; }
      else if (filterMode === 'today') { if (d !== todayStr) return; key = d; }
      else { key = d.slice(0,7); }

      if (!map[key]) map[key] = { qty: 0, value: 0 };
      foundItems.forEach(f => {
        map[key].qty   += Number(f.quantity);
        map[key].value += getConvVal(f.total, inv.currency);
      });
    });

    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, v]) => ({ key, ...v }));
  }, [item, invoices, filterMode, selectedDay, selectedMonth, selectedYear]);

  const renderChart = () => {
    if (chartData.length === 0) return null;
    const W = 900, H = 200, PL = 50, PR = 20, PT = 20, PB = 36;
    const innerW = W - PL - PR;
    const innerH = H - PT - PB;
    const maxQty = Math.max(...chartData.map(d => d.qty), 1);
    const xStep = innerW / chartData.length;
    const barW = Math.min(14, xStep - 6);

    const pts = chartData.map((d, i) => ({
      x: PL + xStep * i + xStep / 2,
      y: PT + innerH - (d.qty / maxQty) * innerH,
      ...d
    }));

    const fmtKey = (k: string) => {
      if (k.length === 7) { const [,m] = k.split('-'); return ['','Jan','Shk','Mar','Pri','Maj','Qer','Kor','Gus','Sht','Tet','Nën','Dhj'][+m] || m; }
      if (k.length === 10) return k.slice(8);
      return k;
    };

    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: '180px' }}>
        {[0, 0.25, 0.5, 0.75, 1].map(t => {
          const y = PT + innerH * (1 - t);
          return <g key={t}>
            <line x1={PL} y1={y} x2={W - PR} y2={y} stroke="#f1f5f9" strokeWidth="1"/>
            <text x={PL - 6} y={y + 4} textAnchor="end" fontSize="11" fill="#94a3b8" fontWeight="700">{Math.round(maxQty * t)}</text>
          </g>;
        })}
        {pts.map((p, i) => (
          <rect key={i} x={p.x - barW/2} y={p.y} width={barW} height={PT + innerH - p.y} rx="4" fill="#e0e7ff"/>
        ))}
        <polyline points={pts.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke="#4f46e5" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill="#4f46e5" stroke="white" strokeWidth="2"/>
            <text x={p.x} y={p.y - 9} textAnchor="middle" fontSize="11" fill="#4f46e5" fontWeight="900">{p.qty}</text>
            <text x={p.x} y={H - 4} textAnchor="middle" fontSize="10.5" fill="#94a3b8" fontWeight="700">{fmtKey(p.key)}</text>
          </g>
        ))}
        <line x1={PL} y1={PT} x2={PL} y2={PT + innerH} stroke="#e2e8f0" strokeWidth="1"/>
      </svg>
    );
  };

  const saveStock = () => {
    const val = stockValue.trim() === '' ? undefined : Number(stockValue);
    onUpdateItem({ ...item, stock: val });
    setEditingStock(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/75 backdrop-blur-md z-[300] flex items-center justify-center p-4">
      <div className="bg-slate-50 w-full max-w-7xl h-[95vh] rounded-[48px] shadow-2xl flex flex-col overflow-hidden border border-white/20">
        <div className="bg-white px-10 py-8 border-b border-slate-200 flex flex-col md:flex-row justify-between items-center shrink-0 gap-6">
          <div className="flex items-center gap-6">
            <button 
              onClick={onClose}
              className="bg-slate-900 text-white px-6 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2 hover:bg-slate-800 transition-all shadow-lg"
            >
              <ArrowLeft size={16} /> Mbrapa
            </button>
            <div className="bg-slate-100 p-4 rounded-2xl text-slate-400"><Box size={24} /></div>
            <div>
              <h2 className="text-2xl font-black text-slate-800 tracking-tighter uppercase">{item.name}</h2>
              <p className="text-[10px] font-black text-slate-400 mt-1 uppercase flex items-center gap-3"><Tag size={12}/> {item.unit} <DollarSign size={12}/> STANDARD: {item.price.toLocaleString()} L</p>
            </div>
          </div>

          <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-sm">
            <button onClick={() => setActiveTab('profil')} className={`px-5 py-2 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all ${activeTab === 'profil' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Profili</button>
            <button onClick={() => setActiveTab('shitje')} className={`px-5 py-2 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all ${activeTab === 'shitje' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Shitjet</button>
            <button onClick={() => setActiveTab('hyrje')} className={`px-5 py-2 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all ${activeTab === 'hyrje' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Hyrjet ({itemStockEntries.length})</button>
          </div>

          {activeTab === 'shitje' && <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200 shadow-sm w-full md:w-auto overflow-x-auto scrollbar-hide">
            {['all', 'today', 'day', 'month', 'year'].map(m => (
              <button 
                key={m} 
                onClick={() => setFilterMode(m as any)} 
                className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase whitespace-nowrap transition-all ${filterMode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {m === 'all' ? 'Gjithë' : m === 'today' ? 'Sot' : m === 'day' ? 'Data' : m === 'month' ? 'Muaji' : 'Viti'}
              </button>
            ))}
          </div>}

          <div className="flex items-center gap-3">
             {filterMode !== 'all' && filterMode !== 'today' && (
                <div className="bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl flex items-center gap-2">
                  <Calendar size={14} className="text-indigo-600" />
                  {filterMode === 'day' && <input type="date" className="bg-transparent outline-none font-black text-xs uppercase" value={selectedDay} onChange={e => setSelectedDay(e.target.value)} />}
                  {filterMode === 'month' && <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />}
                  {filterMode === 'year' && (
                    <select className="bg-transparent outline-none font-black text-xs uppercase" value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
                      {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  )}
                </div>
             )}
             <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-900"><X size={32} /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-9 py-10 space-y-10 custom-scrollbar">

          {/* TAB: PROFILI */}
          {activeTab === 'profil' && (() => {
            const saveProfile = () => {
              const updated: Item = {
                ...item,
                name: profEdit.name.trim() || item.name,
                unit: profEdit.unit.trim() || item.unit,
                price: Number(profEdit.price) || item.price,
                purchasePrice: profEdit.purchasePrice !== '' ? Number(profEdit.purchasePrice) : undefined,
                code: profEdit.code.trim() || undefined,
              };
              onUpdateItem(updated);
              setProfSaved(true);
              setTimeout(() => setProfSaved(false), 2000);
            };

            const removePref = (clientId: string) => {
              onUpdateItem({ ...item, preferentialPrices: (item.preferentialPrices || []).filter(p => p.clientId !== clientId) });
            };

            return (
              <div className="flex gap-6 items-start">
                <div className="flex-1 space-y-6 min-w-0 mr-[10px]">
                {/* Info bazë */}
                <div className="bg-white rounded-[32px] border border-slate-100 shadow-sm p-8 space-y-5">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Të dhënat e artikullit</p>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Emri i artikullit</label>
                    <input value={profEdit.name} onChange={e => setProfEdit(p => ({...p, name: e.target.value}))}
                      className="w-full border border-slate-200 rounded-xl px-4 py-3 font-black text-slate-900 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Njësia</label>
                      <input value={profEdit.unit} onChange={e => setProfEdit(p => ({...p, unit: e.target.value}))}
                        className="w-full border border-slate-200 rounded-xl px-4 py-3 font-black text-slate-900 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Kodi i artikullit</label>
                      <input value={profEdit.code} onChange={e => setProfEdit(p => ({...p, code: e.target.value}))}
                        placeholder="p.sh. 320"
                        className="w-full border border-slate-200 rounded-xl px-4 py-3 font-black text-slate-900 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Çmimi i shitjes (Lek)</label>
                      <input type="number" value={profEdit.price} onChange={e => setProfEdit(p => ({...p, price: e.target.value}))}
                        className="w-full border border-slate-200 rounded-xl px-4 py-3 font-black text-emerald-600 text-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Kosto blerje (Lek)</label>
                      <input type="number" value={profEdit.purchasePrice} onChange={e => setProfEdit(p => ({...p, purchasePrice: e.target.value}))}
                        placeholder="0"
                        className="w-full border border-slate-200 rounded-xl px-4 py-3 font-black text-indigo-600 text-lg outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                    </div>
                  </div>

                  <button onClick={saveProfile}
                    className={`w-full py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${profSaved ? 'bg-emerald-500 text-white' : 'bg-slate-900 text-white hover:bg-slate-700'}`}>
                    {profSaved ? '✓ U ruajt' : 'Ruaj ndryshimet'}
                  </button>
                </div>

                </div>

                {/* Çmimet preferenciale — kolumna e djathtë */}
                <div className="w-80 shrink-0 bg-white rounded-[32px] border border-slate-100 shadow-sm p-6 space-y-4">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Çmime preferenciale</p>

                  {/* Forma e shtimit */}
                  {(() => {
                    const existingIds = (item.preferentialPrices || []).map(p => p.clientId);
                    const filtered = clients.filter(c =>
                      !existingIds.includes(c.id) &&
                      c.name.toLowerCase().includes(prefSearch.toLowerCase())
                    );
                    const addPref = () => {
                      if (!newPrefClientId || newPrefPrice === '') return;
                      const updated = { ...item, preferentialPrices: [...(item.preferentialPrices || []), { clientId: newPrefClientId, price: Number(newPrefPrice) }] };
                      onUpdateItem(updated);
                      setNewPrefClientId('');
                      setNewPrefPrice('');
                      setPrefSearch('');
                    };
                    return (
                      <div className="space-y-2 border border-slate-100 rounded-2xl p-3 bg-slate-50">
                        <div className="relative">
                          <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
                          <input
                            value={prefSearch}
                            onChange={e => { setPrefSearch(e.target.value); setNewPrefClientId(''); }}
                            placeholder="Kërko klient..."
                            className="w-full pl-8 pr-3 py-2 text-xs font-bold border border-slate-200 rounded-xl outline-none focus:border-indigo-400 bg-white"
                          />
                        </div>
                        {prefSearch && filtered.length > 0 && (
                          <div className="max-h-36 overflow-y-auto space-y-1 custom-scrollbar">
                            {filtered.map(c => (
                              <button key={c.id} onClick={() => { setNewPrefClientId(c.id); setPrefSearch(c.name); }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-black uppercase transition-all ${newPrefClientId === c.id ? 'bg-indigo-600 text-white' : 'hover:bg-indigo-50 text-slate-700'}`}>
                                {c.name}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="flex gap-2">
                          <input
                            type="number"
                            value={newPrefPrice}
                            onChange={e => setNewPrefPrice(e.target.value)}
                            placeholder="Çmimi L"
                            className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black text-emerald-600 outline-none focus:border-indigo-400 bg-white"
                          />
                          <button onClick={addPref} disabled={!newPrefClientId || newPrefPrice === ''}
                            className="bg-slate-900 text-white rounded-xl px-3 py-2 disabled:opacity-30 hover:bg-indigo-600 transition-colors">
                            <Plus size={14}/>
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Lista */}
                  {(item.preferentialPrices || []).length === 0 ? (
                    <p className="text-xs text-slate-300 font-bold">Nuk ka çmime të vendosura.</p>
                  ) : (
                    <div className="space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
                      {(item.preferentialPrices || []).map(pp => {
                        const cl = clients.find(c => c.id === pp.clientId);
                        return (
                          <div key={pp.clientId} className="flex items-center justify-between bg-slate-50 rounded-2xl px-4 py-3 border border-slate-100">
                            <div>
                              <p className="text-xs font-black text-slate-800 uppercase">{cl?.name ?? pp.clientId}</p>
                              <p className="text-[10px] font-bold text-indigo-600">{pp.price.toLocaleString()} L</p>
                            </div>
                            <button onClick={() => removePref(pp.clientId)} className="text-slate-300 hover:text-rose-500 transition-colors p-1.5 rounded-lg hover:bg-rose-50"><Trash2 size={14}/></button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* TAB: HYRJET */}
          {activeTab === 'hyrje' && (
            <div className="bg-white rounded-[40px] border border-slate-100 overflow-hidden shadow-sm">
              <div className="p-8 bg-slate-50 border-b border-slate-100 flex items-center gap-3">
                <div className="bg-indigo-600 p-2 rounded-xl text-white"><ArrowUpCircle size={18}/></div>
                <span className="font-black text-[11px] uppercase text-slate-700 tracking-[0.15em]">Flethyrjet e Stokut — {item.name}</span>
              </div>
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left">
                  <thead className="text-[10px] font-black text-slate-400 uppercase border-b border-slate-100 bg-slate-50/50">
                    <tr>
                      <th className="px-8 py-5">Data</th>
                      <th className="px-6 py-5">Nr. Hyrje</th>
                      <th className="px-6 py-5">Origjina</th>
                      <th className="px-6 py-5 text-right">Sasia</th>
                      <th className="px-6 py-5 text-right">Çm. Blerje</th>
                      <th className="px-6 py-5 text-right">Çm. Shitje</th>
                      <th className="px-6 py-5 text-right">Totali</th>
                      <th className="px-6 py-5 text-center">Edit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemStockEntries.map(entry => {
                      const itemRows = entry.items
                        .map((it, idx) => ({ it, idx }))
                        .filter(({ it }) => it.itemId === item.id || it.name === item.name);
                      return itemRows.map(({ it, idx }) => {
                        const isEditing = editRow?.entryId === entry.id && editRow?.itemIdx === idx;
                        return (
                          <tr key={`${entry.id}-${idx}`} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                            <td className="px-8 py-5 font-bold text-slate-600 text-xs">{formatDateDisplay(entry.date)}</td>
                            <td className="px-6 py-5 text-[10px] font-black text-indigo-600">{entry.entryNumber}</td>
                            <td className="px-6 py-5 text-xs text-slate-500 font-bold">{entry.origin}</td>
                            {isEditing ? (
                              <>
                                <td className="px-6 py-5 text-right">
                                  <input type="number" className="w-20 text-right border border-indigo-300 rounded-lg px-2 py-1 text-xs font-black outline-none focus:ring-2 focus:ring-indigo-400" value={editRow.quantity} onChange={e => setEditRow(r => r ? { ...r, quantity: e.target.value } : r)} />
                                </td>
                                <td className="px-6 py-5 text-right">
                                  <input type="number" className="w-24 text-right border border-indigo-300 rounded-lg px-2 py-1 text-xs font-black outline-none focus:ring-2 focus:ring-indigo-400" value={editRow.purchasePrice} onChange={e => setEditRow(r => r ? { ...r, purchasePrice: e.target.value } : r)} />
                                </td>
                                <td className="px-6 py-5 text-right">
                                  <input type="number" className="w-24 text-right border border-indigo-300 rounded-lg px-2 py-1 text-xs font-black outline-none focus:ring-2 focus:ring-indigo-400" value={editRow.sellingPrice} onChange={e => setEditRow(r => r ? { ...r, sellingPrice: e.target.value } : r)} />
                                </td>
                                <td className="px-6 py-5 text-right font-bold text-slate-700 text-xs">
                                  {((Number(editRow.sellingPrice) || it.sellingPrice) * (Number(editRow.quantity) || it.quantity)).toLocaleString()} L
                                </td>
                                <td className="px-6 py-5 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                    <button onClick={handleSaveEdit} className="bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 hover:bg-emerald-700 transition-all"><Check size={13}/> Ruaj</button>
                                    <button onClick={() => setEditRow(null)} className="bg-slate-200 text-slate-600 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase hover:bg-slate-300 transition-all"><X size={13}/></button>
                                  </div>
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-6 py-5 text-right font-bold text-slate-700">{it.quantity.toLocaleString()}</td>
                                <td className="px-6 py-5 text-right text-slate-500 font-bold text-xs">{it.purchasePrice.toLocaleString()} L</td>
                                <td className="px-6 py-5 text-right text-slate-500 font-bold text-xs">{it.sellingPrice.toLocaleString()} L</td>
                                <td className="px-6 py-5 text-right font-black text-slate-900 text-xs">{it.total.toLocaleString()} L</td>
                                <td className="px-6 py-5 text-center">
                                  <button
                                    onClick={() => setEditRow({ entryId: entry.id, itemIdx: idx, quantity: String(it.quantity), purchasePrice: String(it.purchasePrice), sellingPrice: String(it.sellingPrice) })}
                                    className="bg-slate-100 text-slate-500 hover:bg-amber-50 hover:text-amber-600 p-2 rounded-xl transition-all"
                                    title="Ndrysho"
                                  >
                                    <Pencil size={14}/>
                                  </button>
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      });
                    })}
                    {itemStockEntries.length === 0 && (
                      <tr><td colSpan={8} className="p-20 text-center text-[10px] font-black text-slate-300 uppercase italic">Nuk ka hyrje stoku për këtë artikull</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: SHITJET */}
          {activeTab === 'shitje' && <div className="space-y-10">
          <div className="space-y-6 animate-in fade-in duration-300">
             <div className="flex items-center gap-3">
                <div className="bg-indigo-600 p-2 rounded-xl text-white"><BarChart3 size={18} /></div>
                <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-800">Analiza e Performancës: {getPeriodLabel()}</h3>
             </div>
             
             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
               <StockCard item={item} computedStock={computedStock} onUpdateItem={onUpdateItem}/>
               <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm group hover:shadow-xl transition-all relative overflow-hidden">
                  <div className="absolute -right-4 -top-4 opacity-5 group-hover:scale-110 transition-transform"><ShoppingCart size={80}/></div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Vëllimi i Shitjeve (Periudha)</p>
                  <p className="text-4xl font-black text-slate-900 tracking-tighter">{summary.totalOut} <span className="text-sm font-bold opacity-30">{item.unit.toUpperCase()}</span></p>
               </div>
               <div className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-sm group hover:shadow-xl transition-all relative overflow-hidden">
                  <div className="absolute -right-4 -top-4 opacity-5 group-hover:scale-110 transition-transform"><FileText size={80}/></div>
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Numri i Shitjeve (Transaksione)</p>
                  <p className="text-4xl font-black text-slate-900 tracking-tighter">{summary.totalSalesCount} <span className="text-sm font-bold opacity-30">FATURA</span></p>
               </div>
               <div className="bg-slate-900 p-8 rounded-[40px] text-white shadow-2xl group relative overflow-hidden">
                  <div className="absolute -right-4 -top-4 opacity-10 group-hover:scale-110 transition-transform"><DollarSign size={80}/></div>
                  <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-2">Qarkullimi Monetar (Lek)</p>
                  <p className="text-4xl font-black">{summary.totalOutValue.toLocaleString()}</p>
               </div>
               <div className="bg-emerald-50/50 p-8 rounded-[40px] border border-emerald-100 shadow-sm flex flex-col justify-center group relative overflow-hidden">
                  <div className="absolute -right-4 -top-4 opacity-5 group-hover:scale-110 transition-transform"><TrendingUp size={80}/></div>
                  <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-2">Fitimi Neto Gjeneruar</p>
                  <p className="text-4xl font-black text-emerald-600 tracking-tighter">{summary.totalProfit.toLocaleString()} <span className="text-sm font-bold opacity-30">L</span></p>
               </div>
             </div>
          </div>

          {/* Grafiku XY — Sasia sipas periudhës */}
          {chartData.length > 0 && (
            <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm p-8">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="bg-indigo-600 p-2 rounded-xl text-white"><TrendingUp size={18}/></div>
                  <div>
                    <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-800">Shitjet Sipas Periudhës</h3>
                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Sasia e shitur · {getPeriodLabel()}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-[9px] font-black uppercase tracking-widest text-slate-400">
                  <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-indigo-200 inline-block"/>{item.unit} (Sasia)</span>
                  <span className="flex items-center gap-1.5"><span className="w-3 h-1 rounded bg-indigo-600 inline-block"/> Trendi</span>
                </div>
              </div>
              <div className="px-2">
                {renderChart()}
              </div>
            </div>
          )}

          <div className="bg-white rounded-[40px] border border-slate-100 overflow-hidden shadow-sm flex flex-col mb-20">
             <div className="p-8 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
                <span className="font-black text-[11px] uppercase text-slate-500 flex items-center gap-3">
                   <History size={18} /> Renditja e Klientëve për këtë Artikull
                </span>
                <span className="text-[9px] text-slate-400 font-bold uppercase">Klik kolonën për të renditur</span>
             </div>
             <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left">
                   <thead className="text-[10px] font-black text-slate-400 uppercase border-b border-slate-100 sticky top-0 bg-slate-50/50">
                      <tr>
                        <th className="px-10 py-6">Klienti</th>
                        {([['qty','Sasia'],['salesCount','Nr. Fat.'],['price','Çmimi Mes.'],['value','Xhiro (Lek)'],['profit','Fitimi Neto']] as const).map(([col, label]) => {
                          const active = sortBy === col;
                          return (
                            <th key={col} className={`px-6 py-6 text-right cursor-pointer select-none hover:text-indigo-500 transition-colors ${active?'text-indigo-600':''}`}
                              onClick={() => { if(active) setSortDir(d=>d==='desc'?'asc':'desc'); else {setSortBy(col as any);setSortDir('desc');} }}>
                              <span className="flex items-center justify-end gap-1">
                                {label}
                                {active ? (sortDir==='desc'?'↓':'↑') : <span className="opacity-30">↕</span>}
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                   </thead>
                   <tbody>
                      {summary.outgoing.map((r:any,i:number)=>(
                        <tr key={i} className="border-b border-slate-50 hover:bg-slate-50 transition-colors group">
                           <td className="px-10 py-6">
                              <div>
                                 <p className="font-black text-blue-600 uppercase text-xs group-hover:text-indigo-600 transition-colors">{r.clientName}</p>
                                 <p className="text-[8px] font-bold text-slate-400 uppercase flex items-center gap-1 mt-0.5"><MapPin size={10} /> {r.city}</p>
                              </div>
                           </td>
                           <td className="px-6 py-6 text-right font-bold text-slate-700">{r.qty.toLocaleString()} {item.unit}</td>
                           <td className="px-6 py-6 text-right">
                              <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-[10px] font-black">{r.salesCount} FAT</span>
                           </td>
                           <td className="px-6 py-6 text-right font-bold text-slate-500">{r.avgPrice.toLocaleString()} L</td>
                           <td className="px-6 py-6 text-right font-black text-slate-900">{r.value.toLocaleString()} L</td>
                           <td className="px-10 py-6 text-right font-black text-emerald-600">+{r.profit.toLocaleString()} L</td>
                        </tr>
                      ))}
                      {summary.outgoing.length === 0 && (
                        <tr><td colSpan={5} className="p-32 text-center text-[10px] font-black text-slate-300 uppercase italic">Nuk ka të dhëna për këtë artikull në këtë periudhë</td></tr>
                      )}
                   </tbody>
                </table>
             </div>
          </div>
          </div>}  {/* end activeTab === 'shitje' */}

        </div>
      </div>
    </div>
  );
};

export default ItemProfile;
