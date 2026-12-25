
import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Item, StockEntry, Invoice, Client } from '../types';
import { X, Package, ArrowUpCircle, TrendingUp, DollarSign, BarChart3, Search, Trash2, Tag, Box, Plus, MapPin, Calendar, ArrowLeft, ShoppingCart, FileText, Pencil, Check, Users } from 'lucide-react';
import { normalize } from '../utils/storage';
import './ClientProfile.css';
import './ItemProfile.css';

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
    <div className="cp-card">
      <div className="ip-card-top">
        <span className="cp-label"><Package size={16} strokeWidth={1.8} /> GJENDJA (STOCK)</span>
        {!editing && (
          <button type="button" className="ip-stock-btn" onClick={startEdit} aria-label="Ndrysho gjendjen">
            <Pencil size={15} strokeWidth={1.6} />
          </button>
        )}
      </div>
      {editing ? (
        <div className="ip-stock-edit">
          <input autoFocus type="number" className="cp-input" value={val} onChange={e => setVal(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }}
            aria-label="Gjendja e stokut" placeholder="0"
          />
          <div className="ip-stock-actions">
            <button type="button" className="ok" onClick={save}><Check size={14} /> RUAJ</button>
            <button type="button" className="no" onClick={cancel}><X size={14} /> ANULO</button>
          </div>
        </div>
      ) : (
        <div>
          <span className="cp-num-row">
            <span className={`cp-num${isNeg ? ' ip-neg' : ''}`}>{displayVal.toLocaleString()}</span>
            <span className="cp-unit">{item.unit.toUpperCase()}</span>
          </span>
          {item.stock != null && <span className="ip-manual">★ MANUAL</span>}
        </div>
      )}
    </div>
  );
};

const ItemProfile: React.FC<Props> = ({ item: itemProp, stockEntries, invoices, clients, onUpdateItem: onUpdateItemProp, onUpdateStockEntry, onClose, initialTab }) => {
  const [item, setLocalItem] = useState<Item>(itemProp);
  useEffect(() => { setLocalItem(itemProp); }, [itemProp]);
  const onUpdateItem = (updated: Item) => { setLocalItem(updated); onUpdateItemProp(updated); };
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'day' | 'month' | 'year'>('year');
  const [selectedDay, setSelectedDay] = useState(new Date().toLocaleDateString('en-CA'));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [sortBy, setSortBy] = useState<'qty' | 'value' | 'profit' | 'salesCount' | 'price'>('qty');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [activeTab, setActiveTab] = useState<'shitje' | 'hyrje' | 'profil'>(initialTab ?? 'shitje');
  // Furnitori: nëse nuk është caktuar, merret nga fletëhyrja më e fundit e artikullit
  const effSupplier = (() => {
    if (item.supplier) return item.supplier.toUpperCase();
    const last = stockEntries
      .filter(e => (e.origin || '').trim() && e.items.some(it => it.itemId === item.id || it.name === item.name))
      .sort((x, y) => y.date.localeCompare(x.date))[0];
    return last ? last.origin.trim().toUpperCase() : '';
  })();
  // State për form-in e editimit të profilit
  const [profEdit, setProfEdit] = useState({ name: item.name, unit: item.unit, price: String(item.price), purchasePrice: String(item.purchasePrice ?? ''), code: item.code ?? '', supplier: effSupplier });
  const [profSaved, setProfSaved] = useState(false);
  const [newPrefClientId, setNewPrefClientId] = useState('');
  const [newPrefPrice, setNewPrefPrice] = useState('');
  const [prefSearch, setPrefSearch] = useState('');
  const [editRow, setEditRow] = useState<EditStockRow | null>(null);
  const [editingStock, setEditingStock] = useState(false);
  const [stockValue, setStockValue] = useState<string>(item.stock != null ? String(item.stock) : '');
  const [profError, setProfError] = useState('');
  const [prefListFilter, setPrefListFilter] = useState('');
  const [editingPrefClientId, setEditingPrefClientId] = useState<string | null>(null);
  const [editingPrefValue, setEditingPrefValue] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [hyrjeYear, setHyrjeYear] = useState<string>('all');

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
    const W = 900, H = 260, PL = 50, PR = 20, PT = 28, PB = 36;
    const innerW = W - PL - PR;
    const innerH = H - PT - PB;
    const maxQty = Math.max(...chartData.map(d => d.qty), 1);
    const xStep = innerW / chartData.length;
    const barW = Math.min(40, xStep * 0.36);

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
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Grafik i sasisë së shitur sipas periudhës" style={{ fontFamily: 'inherit' }}>
        {[0, 0.25, 0.5, 0.75, 1].map(t => {
          const y = PT + innerH * (1 - t);
          return <g key={t}>
            <line x1={PL} y1={y} x2={W - PR} y2={y} stroke={t === 0 ? '#1C1A1A' : '#ECE7E0'} strokeWidth="1"/>
            <text x={PL - 8} y={y + 4} textAnchor="end" fontSize="12" fill="#6E6764">{Math.round(maxQty * t)}</text>
          </g>;
        })}
        {pts.map((p, i) => (
          <rect key={i} x={p.x - barW/2} y={p.y} width={barW} height={PT + innerH - p.y} fill="#ECE7E0"/>
        ))}
        <polyline points={pts.map(p=>`${p.x},${p.y}`).join(' ')} fill="none" stroke="#1C1A1A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#FFFFFF" stroke="#1C1A1A" strokeWidth="2"/>
            <text x={p.x} y={p.y - 11} textAnchor="middle" fontSize="13" fill="#1C1A1A" fontWeight="600">{p.qty}</text>
            <text x={p.x} y={H - 10} textAnchor="middle" fontSize="13" fill="#6E6764">{fmtKey(p.key)}</text>
          </g>
        ))}
      </svg>
    );
  };

  const saveStock = () => {
    const val = stockValue.trim() === '' ? undefined : Number(stockValue);
    onUpdateItem({ ...item, stock: val });
    setEditingStock(false);
  };

  // ─── Profili: ruajtja dhe çmimet preferenciale ───────────────────────────
  const profDirty =
    profEdit.name !== item.name ||
    profEdit.unit !== item.unit ||
    profEdit.price !== String(item.price) ||
    profEdit.purchasePrice !== String(item.purchasePrice ?? '') ||
    profEdit.code !== (item.code ?? '') ||
    profEdit.supplier !== effSupplier;

  const supplierOptions = useMemo(() => {
    const set = new Set<string>();
    stockEntries.forEach(e => { if (e.origin?.trim()) set.add(e.origin.trim().toUpperCase()); });
    if (effSupplier) set.add(effSupplier);
    return Array.from(set).sort();
  }, [stockEntries, effSupplier]);

  const editProf = (patch: Partial<typeof profEdit>) => {
    setProfEdit(p => ({ ...p, ...patch }));
    setProfError('');
    setProfSaved(false);
  };

  const saveProfile = () => {
    if (!profDirty) return;
    if (!profEdit.name.trim()) { setProfError('Emri i artikullit mungon.'); return; }
    if (!(Number(profEdit.price) > 0)) { setProfError('Çmimi i shitjes mungon.'); return; }
    const updated: Item = {
      ...item,
      name: profEdit.name.trim(),
      unit: profEdit.unit.trim() || item.unit,
      price: Number(profEdit.price),
      purchasePrice: profEdit.purchasePrice !== '' ? Number(profEdit.purchasePrice) : undefined,
      code: profEdit.code.trim() || undefined,
      supplier: profEdit.supplier.trim() || undefined,
    };
    onUpdateItem(updated);
    setProfEdit({ name: updated.name, unit: updated.unit, price: String(updated.price), purchasePrice: String(updated.purchasePrice ?? ''), code: updated.code ?? '', supplier: updated.supplier ?? '' });
    setProfError('');
    setProfSaved(true);
    setTimeout(() => setProfSaved(false), 2000);
  };

  const profPriceNum = Number(profEdit.price);
  const profCostNum = Number(profEdit.purchasePrice);
  const profitUnit = profEdit.price.trim() !== '' && profEdit.purchasePrice.trim() !== '' && profPriceNum > 0
    ? { value: profPriceNum - profCostNum, pct: ((profPriceNum - profCostNum) / profPriceNum) * 100 }
    : null;

  const prefs = item.preferentialPrices || [];
  const existingPrefIds = prefs.map(p => p.clientId);
  const prefCandidates = clients.filter(c =>
    !existingPrefIds.includes(c.id) && normalize(c.name).includes(normalize(prefSearch.trim()))
  );
  const prefWords = normalize(prefListFilter.trim()).split(/\s+/).filter(Boolean);
  const visiblePrefs = prefs.filter(pp => {
    const cl = clients.find(c => c.id === pp.clientId);
    const t = normalize(`${cl?.name ?? pp.clientId} ${cl?.city ?? ''}`);
    return prefWords.every(w => t.includes(w));
  });
  const prefDiscount = (std: number, pref: number) => (std > 0 && pref < std ? `-${Math.round((1 - pref / std) * 100)}%` : '');

  const addPref = () => {
    if (!newPrefClientId || newPrefPrice === '') return;
    onUpdateItem({ ...item, preferentialPrices: [...prefs, { clientId: newPrefClientId, price: Number(newPrefPrice) }] });
    setNewPrefClientId('');
    setNewPrefPrice('');
    setPrefSearch('');
  };
  const removePref = (clientId: string) => {
    onUpdateItem({ ...item, preferentialPrices: prefs.filter(p => p.clientId !== clientId) });
  };
  const stopEditPref = () => { setEditingPrefClientId(null); setEditingPrefValue(''); };
  const saveEditPref = (clientId: string) => {
    const v = Number(editingPrefValue);
    if (editingPrefValue.trim() === '' || !(v > 0)) { stopEditPref(); return; }
    onUpdateItem({ ...item, preferentialPrices: prefs.map(p => p.clientId === clientId ? { ...p, price: v } : p) });
    stopEditPref();
  };

  // ─── Shitjet / Hyrjet: filtra vizualë ────────────────────────────────────
  const cWords = normalize(clientFilter.trim()).split(/\s+/).filter(Boolean);
  const visibleOutgoing = summary.outgoing.filter((r: any) => {
    const t = normalize(`${r.clientName} ${r.city}`);
    return cWords.every(w => t.includes(w));
  });
  const salesYears = Array.from(new Set([...availableYears, selectedYear])).sort((a, b) => b.localeCompare(a));
  const hyrjeYears = Array.from(new Set([new Date().getFullYear().toString(), ...itemStockEntries.map(e => e.date.slice(0, 4))])).sort((a, b) => b.localeCompare(a));
  const hyrjeEntries = hyrjeYear === 'all' ? itemStockEntries : itemStockEntries.filter(e => e.date.slice(0, 4) === hyrjeYear);
  const hyrjeRows = hyrjeEntries.flatMap(entry =>
    entry.items
      .map((it, idx) => ({ entry, it, idx }))
      .filter(({ it }) => it.itemId === item.id || it.name === item.name)
  );

  const profitText = profitUnit
    ? `${profitUnit.value > 0 ? '+' : ''}${profitUnit.value.toLocaleString(undefined, { maximumFractionDigits: 2 })} L (${profitUnit.pct.toFixed(1)}%)`
    : '—';
  const tabs: { id: 'profil' | 'shitje' | 'hyrje'; label: string }[] = [
    { id: 'profil', label: 'PROFILI' },
    { id: 'shitje', label: 'SHITJET' },
    { id: 'hyrje', label: 'HYRJET' },
  ];

  return (
    <div className="cp-wrap ip-wrap">
      <header className="cp-header">
        <div className="cp-header-in">
          <div className="cp-header-row">
            <button type="button" className="cp-btn-back" onClick={onClose}>
              <ArrowLeft size={16} strokeWidth={1.8} /> MBRAPA
            </button>
            <div className="cp-ident">
              <div className="cp-avatar ip-avatar"><Box size={24} strokeWidth={1.5} /></div>
              <div className="cp-ident-text">
                <h1 className="cp-name">{item.name}</h1>
                <div className="cp-contact ip-contact">
                  <span><Tag size={14} strokeWidth={1.8} />{item.unit}</span>
                  <span><DollarSign size={14} strokeWidth={1.8} />Standard: <strong>{item.price.toLocaleString()} L</strong></span>
                </div>
              </div>
            </div>
            <div className="cp-header-actions">
              <button type="button" className="cp-btn-close" onClick={onClose} aria-label="Mbyll artikullin">
                <X size={18} strokeWidth={1.4} />
              </button>
            </div>
          </div>
          <nav className="cp-tabs" aria-label="Seksionet e artikullit">
            {tabs.map(t => (
              <button key={t.id} type="button" className="cp-tab" aria-pressed={activeTab === t.id} onClick={() => setActiveTab(t.id)}>
                {t.label}
                {t.id === 'hyrje' && <span className="ip-tab-pill">{itemStockEntries.length}</span>}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="cp-scroll">

        {/* ═══ PROFILI ═══ */}
        {activeTab === 'profil' && (
          <main className="cp-main ip-row">
            <form className="cp-form-panel ip-col" onSubmit={e => { e.preventDefault(); saveProfile(); }}>
              <h2 className="cp-form-title"><Package size={18} strokeWidth={1.7} color="#CB2030" /> TË DHËNAT E ARTIKULLIT</h2>
              <div className="cp-form-body">
                <label className="cp-field">
                  <span className="lab">EMRI I ARTIKULLIT</span>
                  <input className="cp-input" type="text" value={profEdit.name} onChange={e => editProf({ name: e.target.value })} />
                </label>
                <div className="cp-form-row">
                  <label className="cp-field">
                    <span className="lab">NJËSIA</span>
                    <input className="cp-input" type="text" value={profEdit.unit} onChange={e => editProf({ unit: e.target.value })} />
                  </label>
                  <label className="cp-field">
                    <span className="lab">KODI I ARTIKULLIT</span>
                    <input className="cp-input" type="text" value={profEdit.code} placeholder="p.sh. 320" onChange={e => editProf({ code: e.target.value })} />
                  </label>
                </div>
                <div className="cp-form-row">
                  <label className="cp-field">
                    <span className="lab ip-lab-green">ÇMIMI I SHITJES (LEK)</span>
                    <input className="cp-input ip-price green" type="number" inputMode="decimal" value={profEdit.price} onChange={e => editProf({ price: e.target.value })} />
                  </label>
                  <label className="cp-field">
                    <span className="lab">KOSTO BLERJE (LEK)</span>
                    <input className="cp-input ip-price" type="number" inputMode="decimal" value={profEdit.purchasePrice} placeholder="0" onChange={e => editProf({ purchasePrice: e.target.value })} />
                  </label>
                </div>
                <label className="cp-field">
                  <span className="lab">FURNITORI</span>
                  <select className="cp-input" value={profEdit.supplier} onChange={e => editProf({ supplier: e.target.value })}>
                    <option value="">— Pa furnitor —</option>
                    {supplierOptions.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
                <div className="ip-profit-row">
                  <span className="cp-label" style={{ lineHeight: '24px' }}>FITIMI PËR NJËSI</span>
                  <span className="ip-profit-val" style={{ color: profitUnit ? (profitUnit.value < 0 ? 'var(--cp-neg)' : profitUnit.value > 0 ? 'var(--cp-green)' : 'var(--cp-ink)') : 'var(--cp-muted)' }}>
                    {profitText}
                  </span>
                </div>
                <div className="ip-save-wrap">
                  <button type="submit" className="cp-btn-primary" disabled={!profDirty}>
                    <Check size={19} strokeWidth={1.8} /> RUAJ NDRYSHIMET
                  </button>
                  <p className={`cp-result ${profError ? 'err' : profSaved ? 'ok' : profDirty ? 'warn' : ''}`} aria-live="polite">
                    {profError || (profSaved ? 'Ndryshimet u ruajtën' : profDirty ? 'Ke ndryshime të paruajtura' : '')}
                  </p>
                </div>
              </div>
            </form>

            <aside className="cp-panel ip-col ip-aside">
              <div className="cp-panel-head">
                <h2 className="cp-h3"><Tag size={18} strokeWidth={1.7} /> ÇMIME PREFERENCIALE</h2>
                <span className="cp-count-pill">{prefs.length} KLIENTË</span>
              </div>
              <form className="ip-pref-add" onSubmit={e => { e.preventDefault(); addPref(); }}>
                <div className="ip-relative">
                  <label className="cp-search">
                    <Search size={16} strokeWidth={1.8} color="#6E6764" />
                    <input
                      type="search"
                      aria-label="Kërko klient"
                      placeholder="Kërko klient..."
                      value={prefSearch}
                      onChange={e => { setPrefSearch(e.target.value); setNewPrefClientId(''); }}
                    />
                  </label>
                  {prefSearch.trim() !== '' && !newPrefClientId && (
                    <div className="cp-dropdown ip-dd" role="listbox">
                      {prefCandidates.length > 0 ? prefCandidates.map(c => (
                        <button key={c.id} type="button" role="option" aria-selected={false} onClick={() => { setNewPrefClientId(c.id); setPrefSearch(c.name); }}>
                          <span className="cp-dd-name">{c.name}</span>
                          {c.city && <span className="cp-dd-std">{c.city}</span>}
                        </button>
                      )) : <div className="ip-dd-empty">Asnjë klient nuk u gjet.</div>}
                    </div>
                  )}
                </div>
                <div className="ip-pref-add-row">
                  <label className="ip-price-box">
                    <input type="number" inputMode="decimal" aria-label="Çmimi preferencial" placeholder="Çmimi" value={newPrefPrice} onChange={e => setNewPrefPrice(e.target.value)} />
                    <span>L</span>
                  </label>
                  <button type="submit" className="ip-btn-add" disabled={!newPrefClientId || newPrefPrice === ''} aria-label="Shto çmimin preferencial">
                    <Plus size={14} strokeWidth={1.8} /> SHTO
                  </button>
                </div>
              </form>
              <div className="ip-pref-search">
                <label className="cp-search">
                  <Search size={16} strokeWidth={1.8} color="#6E6764" />
                  <input
                    type="search"
                    aria-label="Kërko te klientët e regjistruar"
                    placeholder="Kërko te klientët e regjistruar..."
                    value={prefListFilter}
                    onChange={e => setPrefListFilter(e.target.value)}
                  />
                </label>
              </div>
              {prefs.length === 0 ? (
                <div className="cp-empty">Nuk ka çmime të vendosura.</div>
              ) : visiblePrefs.length === 0 ? (
                <div className="cp-empty">Asnjë klient i regjistruar nuk përputhet me kërkimin.</div>
              ) : (
                <ul className="ip-pref-list">
                  {visiblePrefs.map(pp => {
                    const cl = clients.find(c => c.id === pp.clientId);
                    const name = cl?.name ?? pp.clientId;
                    const editing = editingPrefClientId === pp.clientId;
                    const shown = editing ? Number(editingPrefValue) || 0 : pp.price;
                    return (
                      <li key={pp.clientId} className="ip-pref-li">
                        <span className="ip-pref-name">{name}{cl?.city ? <small>{cl.city}</small> : null}</span>
                        <span className="cp-pct">{prefDiscount(item.price, shown)}</span>
                        <label className={`cp-pref-box${editing ? ' editing' : ''}`}>
                          {editing ? (
                            <input
                              key="edit"
                              type="number"
                              aria-label={`Çmimi për ${name}`}
                              value={editingPrefValue}
                              autoFocus
                              onFocus={e => e.target.select()}
                              onChange={e => setEditingPrefValue(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); saveEditPref(pp.clientId); }
                              }}
                            />
                          ) : (
                            <input key="view" type="text" inputMode="decimal" aria-label={`Çmimi për ${name}`} value={pp.price.toLocaleString()} readOnly tabIndex={-1} />
                          )}
                          <span>L</span>
                        </label>
                        {editing ? (
                          <>
                            <button type="button" className="cp-icon-btn ok" onClick={() => saveEditPref(pp.clientId)} aria-label={`Ruaj çmimin për ${name}`}><Check size={18} strokeWidth={1.8} /></button>
                            <button type="button" className="cp-icon-btn" onClick={stopEditPref} aria-label="Anulo ndryshimin"><X size={18} strokeWidth={1.6} /></button>
                          </>
                        ) : (
                          <button type="button" className="cp-icon-btn" onClick={() => { setEditingPrefClientId(pp.clientId); setEditingPrefValue(String(pp.price)); }} aria-label={`Ndrysho çmimin për ${name}`}><Pencil size={18} strokeWidth={1.6} /></button>
                        )}
                        <button type="button" className="cp-icon-btn del" onClick={() => removePref(pp.clientId)} aria-label={`Hiq çmimin për ${name}`}><Trash2 size={18} strokeWidth={1.6} /></button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          </main>
        )}

        {/* ═══ SHITJET ═══ */}
        {activeTab === 'shitje' && (
          <main className="cp-main">
            <div className="cp-filter-row">
              <h2 className="cp-h3" style={{ margin: 0 }}>
                <BarChart3 size={18} strokeWidth={1.8} color="#CB2030" /> ANALIZA E PERFORMANCËS: {getPeriodLabel().toUpperCase()}
              </h2>
              <div className="ip-filters">
                <div className="cp-seg" role="group" aria-label="Periudha">
                  {['all', 'today', 'day', 'month', 'year'].map(m => (
                    <button key={m} type="button" aria-pressed={filterMode === m} onClick={() => setFilterMode(m as any)}>
                      {m === 'all' ? 'GJITHË KOHËS' : m === 'today' ? 'SOT' : m === 'day' ? 'DATA' : m === 'month' ? 'MUAJI' : 'VITI'}
                    </button>
                  ))}
                </div>
                {filterMode !== 'all' && filterMode !== 'today' && (
                  <label className="ip-picker">
                    <Calendar size={16} strokeWidth={1.8} color="#6E6764" />
                    {filterMode === 'day' && <input type="date" aria-label="Data" value={selectedDay} onChange={e => e.target.value && setSelectedDay(e.target.value)} />}
                    {filterMode === 'month' && <input type="month" aria-label="Muaji" value={selectedMonth} onChange={e => e.target.value && setSelectedMonth(e.target.value)} />}
                    {filterMode === 'year' && (
                      <select aria-label="Viti" value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
                        {salesYears.map(y => <option key={y} value={y}>{y}</option>)}
                      </select>
                    )}
                  </label>
                )}
              </div>
            </div>

            <section className="cp-cards ip-cards">
              <StockCard item={item} computedStock={computedStock} onUpdateItem={onUpdateItem} />
              <div className="cp-card">
                <span className="cp-label"><ShoppingCart size={15} strokeWidth={1.8} /> VËLLIMI I SHITJEVE</span>
                <span className="cp-num-row"><span className="cp-num">{summary.totalOut.toLocaleString()}</span><span className="cp-unit">{item.unit.toUpperCase()}</span></span>
              </div>
              <div className="cp-card">
                <span className="cp-label"><FileText size={15} strokeWidth={1.8} /> NUMRI I SHITJEVE</span>
                <span className="cp-num-row"><span className="cp-num">{summary.totalSalesCount.toLocaleString()}</span><span className="cp-unit">FATURA</span></span>
              </div>
              <div className="cp-card dark">
                <span className="cp-label"><DollarSign size={15} strokeWidth={1.8} /> QARKULLIMI MONETAR</span>
                <span className="cp-num-row"><span className="cp-num">{summary.totalOutValue.toLocaleString()}</span><span className="cp-unit">L</span></span>
              </div>
              <div className="cp-card green">
                <span className="cp-label"><TrendingUp size={15} strokeWidth={1.8} /> FITIMI NETO</span>
                <span className="cp-num-row"><span className="cp-num">{summary.totalProfit.toLocaleString()}</span><span className="cp-unit">L</span></span>
              </div>
            </section>

            {chartData.length > 0 && (
              <section className="cp-panel">
                <div className="cp-panel-head">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <h3 className="cp-h3"><TrendingUp size={18} strokeWidth={1.7} /> SHITJET SIPAS PERIUDHËS</h3>
                    <span className="ip-chart-sub">Sasia e shitur · {getPeriodLabel()}</span>
                  </div>
                  <div className="ip-chart-head-r">
                    <span><i className="ip-sw-bar" />{item.unit} (sasia)</span>
                    <span><i className="ip-sw-line" />Trendi</span>
                  </div>
                </div>
                <div className="ip-chart-scroll">{renderChart()}</div>
              </section>
            )}

            <section className="cp-panel">
              <div className="cp-panel-head">
                <h3 className="cp-h3"><Users size={18} strokeWidth={1.7} /> RENDITJA E KLIENTËVE PËR KËTË ARTIKULL</h3>
                <span className="cp-hint">Kliko kolonën për të renditur</span>
              </div>
              <div className="cp-search-wrap">
                <label className="cp-search">
                  <Search size={18} strokeWidth={1.8} color="#6E6764" />
                  <input type="search" aria-label="Kërko klientin" placeholder="Kërko klientin sipas emrit ose qytetit..." value={clientFilter} onChange={e => setClientFilter(e.target.value)} />
                </label>
              </div>
              <div className="cp-table-scroll">
                <table className="cp-table ip-table" style={{ minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th scope="col" className="l" style={{ width: '28%' }}>KLIENTI</th>
                      {([['qty', 'SASIA', '13%'], ['salesCount', 'NR. FAT.', '11%'], ['price', 'ÇMIMI MES.', '14%'], ['value', 'XHIRO', '17%'], ['profit', 'FITIMI NETO', '17%']] as const).map(([col, label, w]) => {
                        const active = sortBy === col;
                        return (
                          <th key={col} scope="col" className="r s" style={{ width: w }} aria-sort={active ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                            <button type="button" className="cp-sort" aria-pressed={active}
                              onClick={() => { if (active) setSortDir(d => d === 'desc' ? 'asc' : 'desc'); else { setSortBy(col as any); setSortDir('desc'); } }}>
                              {label} {active ? (sortDir === 'desc' ? '↓' : '↑') : <span className="idle">↕</span>}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleOutgoing.map((r: any, i: number) => (
                      <tr key={i}>
                        <th scope="row">
                          <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
                            <span className="ip-link">{r.clientName}</span>
                            <span className="ip-city"><MapPin size={12} strokeWidth={1.8} />{r.city}</span>
                          </span>
                        </th>
                        <td style={{ fontWeight: 600 }}>{r.qty.toLocaleString()} <span className="ip-muted">{item.unit}</span></td>
                        <td><span className="ip-fat-pill">{r.salesCount} FAT</span></td>
                        <td style={{ color: 'var(--cp-muted)' }}>{r.avgPrice.toLocaleString()} L</td>
                        <td style={{ fontWeight: 600 }}>{r.value.toLocaleString()} L</td>
                        <td className={r.profit < 0 ? 'cp-neg' : 'cp-pos'}>{r.profit > 0 ? '+' : ''}{r.profit.toLocaleString()} L</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {summary.outgoing.length === 0 && <div className="cp-empty">Nuk ka të dhëna për këtë artikull në këtë periudhë.</div>}
                {summary.outgoing.length > 0 && visibleOutgoing.length === 0 && <div className="cp-empty">Asnjë klient nuk përputhet me kërkimin.</div>}
              </div>
            </section>
          </main>
        )}

        {/* ═══ HYRJET ═══ */}
        {activeTab === 'hyrje' && (
          <main className="cp-main">
            <section className="cp-panel">
              <div className="cp-panel-head">
                <h2 className="cp-h3"><ArrowUpCircle size={18} strokeWidth={1.7} color="#CB2030" /> FLETHYRJET E STOKUT — {item.name.toUpperCase()}</h2>
                <div className="ip-head-r">
                  <span className="cp-count-pill">{hyrjeRows.length} HYRJE</span>
                  <label className="ip-picker">
                    <Calendar size={16} strokeWidth={1.8} color="#6E6764" />
                    <select aria-label="Viti" value={hyrjeYear} onChange={e => setHyrjeYear(e.target.value)}>
                      <option value="all">TË GJITHA</option>
                      {hyrjeYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </label>
                </div>
              </div>
              <div className="cp-table-scroll">
                <table className="cp-table ip-table" style={{ minWidth: 860 }}>
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '12%' }}>DATA</th>
                      <th scope="col" style={{ width: '11%', paddingLeft: 8 }}>NR. HYRJE</th>
                      <th scope="col" style={{ width: '22%', paddingLeft: 8 }}>ORIGJINA</th>
                      <th scope="col" className="r" style={{ width: '9%' }}>SASIA</th>
                      <th scope="col" className="r" style={{ width: '12%' }}>ÇM. BLERJE</th>
                      <th scope="col" className="r" style={{ width: '12%' }}>ÇM. SHITJE</th>
                      <th scope="col" className="r" style={{ width: '14%' }}>TOTALI</th>
                      <th scope="col" className="r" style={{ width: '8%' }}>EDIT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hyrjeRows.map(({ entry, it, idx }) => {
                      const isEditing = editRow?.entryId === entry.id && editRow?.itemIdx === idx;
                      return (
                        <tr key={`${entry.id}-${idx}`}>
                          <td className="date l">{formatDateDisplay(entry.date)}</td>
                          <th scope="row" className="nr"><span className="ip-link">#{entry.entryNumber}</span></th>
                          <td className="origin">{entry.origin}</td>
                          {isEditing ? (
                            <>
                              <td><input type="number" className="ip-cell-input" aria-label="Sasia" value={editRow.quantity} onChange={e => setEditRow(r => r ? { ...r, quantity: e.target.value } : r)} /></td>
                              <td><input type="number" className="ip-cell-input" aria-label="Çmimi i blerjes" value={editRow.purchasePrice} onChange={e => setEditRow(r => r ? { ...r, purchasePrice: e.target.value } : r)} /></td>
                              <td><input type="number" className="ip-cell-input" aria-label="Çmimi i shitjes" value={editRow.sellingPrice} onChange={e => setEditRow(r => r ? { ...r, sellingPrice: e.target.value } : r)} /></td>
                              <td className="tot">{((Number(editRow.sellingPrice) || it.sellingPrice) * (Number(editRow.quantity) || it.quantity)).toLocaleString()} L</td>
                              <td>
                                <span className="ip-row-actions">
                                  <button type="button" className="cp-icon-btn ok" onClick={handleSaveEdit} aria-label="Ruaj ndryshimin"><Check size={18} strokeWidth={1.8} /></button>
                                  <button type="button" className="cp-icon-btn" onClick={() => setEditRow(null)} aria-label="Anulo ndryshimin"><X size={18} strokeWidth={1.6} /></button>
                                </span>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="qty">{it.quantity.toLocaleString()}</td>
                              <td className="dim">{it.purchasePrice.toLocaleString()} L</td>
                              <td className="dim">{it.sellingPrice.toLocaleString()} L</td>
                              <td className="tot">{it.total.toLocaleString()} L</td>
                              <td>
                                <button
                                  type="button"
                                  className="ip-edit-btn"
                                  aria-label={`Ndrysho hyrjen #${entry.entryNumber}`}
                                  onClick={() => setEditRow({ entryId: entry.id, itemIdx: idx, quantity: String(it.quantity), purchasePrice: String(it.purchasePrice), sellingPrice: String(it.sellingPrice) })}
                                >
                                  <Pencil size={16} strokeWidth={1.6} />
                                </button>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {hyrjeRows.length === 0 && <div className="cp-empty">Nuk ka hyrje stoku për këtë artikull{hyrjeYear !== 'all' ? ` në vitin ${hyrjeYear}` : ''}.</div>}
              </div>
            </section>
          </main>
        )}
      </div>
    </div>
  );
};

export default ItemProfile;
