
import React, { useState, useMemo } from 'react';
import { Item, Client, Invoice, StockEntry, CashEntry } from '../types';
import { getStockPayments } from '../utils/cash';
import { getSupplierRows } from '../utils/supplierCash';
import ConfirmDialog from './ConfirmDialog';
import MonthPicker from './MonthPicker';
import { normalize } from '../utils/storage';
import { downloadXls } from '../utils/exportXls';
import { Plus, Search, Trash2, Edit2, X, Box, UserCircle2, Calendar, AlertTriangle, Truck, BarChart2, ArrowUp, ArrowDown, Check, Download, FileText } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './ItemManager.css';

interface Props {
  items: Item[];
  clients: Client[];
  invoices: Invoice[];
  stockEntries: StockEntry[];
  cashEntries: CashEntry[];
  onAdd: (i: Item) => void;
  onUpdate: (i: Item) => void;
  onDelete: (id: string) => void;
  onOpenProfile: (i: Item) => void;
  onOpenProfileEdit?: (i: Item) => void;
}

type SortOption = 
  | 'name_asc'
  | 'name_desc'
  | 'code_asc'
  | 'code_desc'
  | 'price_asc'
  | 'price_desc'
  | 'sales_desc'
  | 'sales_asc'
  | 'stock_desc'
  | 'stock_asc'
  | 'profit_desc'
  | 'profit_asc'
  | 'revenue_desc'
  | 'revenue_asc';

const ItemManager: React.FC<Props> = ({ items, clients, invoices, stockEntries, cashEntries, onAdd, onUpdate, onDelete, onOpenProfile, onOpenProfileEdit }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('name_asc');
  const [originFilter, setOriginFilter] = useState<string>('all');
  
  // Filtrat e kohës
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'day' | 'month' | 'year'>('all');
  const [selectedDay, setSelectedDay] = useState(new Date().toLocaleDateString('en-CA'));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());

  const todayStr = new Date().toLocaleDateString('en-CA');

  const [formData, setFormData] = useState<Omit<Item, 'id'>>({
    name: '',
    unit: 'copë',
    price: 0,
    purchasePrice: 0,
    preferentialPrices: []
  });

  const [clientSearchQuery, setClientSearchQuery] = useState('');
  const [selectedClientForPref, setSelectedClientForPref] = useState<Client | null>(null);
  const [prefPrice, setPrefPrice] = useState<number | ''>('');
  const [showReport, setShowReport] = useState(false);
  const [showReportPanel, setShowReportPanel] = useState(false);
  const [reportCols, setReportCols] = useState<Record<string, boolean>>({ artikulli: false, cmimi: false, gjendja: false, shitjet: false, totali: false, fitimi: false });
  const [quickId, setQuickId] = useState<string | null>(null);
  const [quick, setQuick] = useState({ name: '', code: '', price: '' });
  const [reportTab, setReportTab] = useState<'shitjet' | 'artikuj' | 'furnitoret'>('shitjet');
  const [salesMode, setSalesMode] = useState<'month' | 'year'>('month');
  const [salesMonth, setSalesMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [salesYear, setSalesYear] = useState(new Date().getFullYear().toString());

  // Furnitorët e disponueshëm (nga fletëhyrjet)
  const availableOrigins = useMemo(() => {
    const set = new Set<string>();
    stockEntries.forEach(e => { if (e.origin) set.add(e.origin.toUpperCase()); });
    items.forEach(i => { if (i.supplier) set.add(i.supplier.toUpperCase()); });
    return Array.from(set).sort();
  }, [stockEntries, items]);

  // Gjendja cash e furnitorit të zgjedhur — e njëjta llogari si te Arka (gjithë kohës)
  const supplierCash = useMemo(() => {
    if (originFilter === 'all') return null;
    const out = [...cashEntries, ...getStockPayments(stockEntries, cashEntries)];
    const r = getSupplierRows(invoices, items, stockEntries, out, () => true).find(x => x.name === originFilter.trim());
    return Math.round(r?.supplierBalance ?? 0);
  }, [originFilter, invoices, items, stockEntries, cashEntries]);

  // Artikujt që kanë hyrë nga ky furnitor
  const itemsByOrigin = useMemo(() => {
    if (originFilter === 'all') return null; // null = pa filtrim
    const itemIds = new Set<string>();
    const itemNames = new Set<string>();
    if (originFilter === 'PA FURNITOR') {
      // Artikujt pa furnitor në profil dhe që nuk kanë hyrë me asnjë fletëhyrje me furnitor
      const ids = new Set<string>();
      const names = new Set<string>();
      stockEntries.filter(e => (e.origin || '').trim()).forEach(e => e.items.forEach(it => { ids.add(it.itemId); names.add(normalize(it.name.trim())); }));
      items.forEach(i => { if (!(i.supplier || '').trim() && !ids.has(i.id) && !names.has(normalize(i.name.trim()))) itemIds.add(i.id); });
      return { itemIds, itemNames };
    }
    stockEntries
      .filter(e => e.origin.toUpperCase() === originFilter)
      .forEach(e => e.items.forEach(it => {
        itemIds.add(it.itemId);
        itemNames.add(normalize(it.name.trim()));
      }));
    items.forEach(i => { if ((i.supplier || '').toUpperCase() === originFilter) itemIds.add(i.id); });
    return { itemIds, itemNames };
  }, [stockEntries, originFilter, items]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
    invoices.forEach(inv => {
      if (inv.date) years.add(inv.date.slice(0, 4));
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const monthNames: Record<string, string> = {
    '01': 'Janar', '02': 'Shkurt', '03': 'Mars', '04': 'Prill', '05': 'Maj', '06': 'Qershor',
    '07': 'Korrik', '08': 'Gusht', '09': 'Shtator', '10': 'Tetor', '11': 'Nëntor', '12': 'Dhjetor'
  };

  const getPeriodLabel = () => {
    if (filterMode === 'all') return 'Gjithë Kohës';
    if (filterMode === 'today') return `Sot, ${todayStr.split('-').reverse().join('/')}`;
    if (filterMode === 'day') return `Data: ${selectedDay.split('-').reverse().join('/')}`;
    if (filterMode === 'year') return `Viti ${selectedYear}`;
    const [y, m] = selectedMonth.split('-');
    return `${monthNames[m]} ${y}`;
  };

  const resetForm = () => {
    setFormData({ name: '', unit: 'copë', price: 0, purchasePrice: 0, preferentialPrices: [] });
    setClientSearchQuery('');
    setSelectedClientForPref(null);
    setPrefPrice('');
    setIsAdding(false);
    setEditingId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) onUpdate({ ...formData, id: editingId });
    else onAdd({ ...formData, id: Date.now().toString() });
    resetForm();
  };

  const handleEdit = (item: Item) => {
    setFormData({ 
      name: item.name, 
      unit: item.unit, 
      price: item.price, 
      purchasePrice: item.purchasePrice || 0,
      preferentialPrices: item.preferentialPrices || [] 
    });
    setEditingId(item.id);
    setIsAdding(true);
  };

  const addPrefPrice = () => {
    if (!selectedClientForPref || prefPrice === '') return;
    const newPrefs = [
      ...(formData.preferentialPrices?.filter(p => p.clientId !== selectedClientForPref.id) || []),
      { clientId: selectedClientForPref.id, price: Number(prefPrice) }
    ];
    setFormData({ ...formData, preferentialPrices: newPrefs });
    setSelectedClientForPref(null);
    setPrefPrice('');
    setClientSearchQuery('');
  };

  const removePrefPrice = (clientId: string) => {
    setFormData({ 
      ...formData, 
      preferentialPrices: formData.preferentialPrices?.filter(p => p.clientId !== clientId) 
    });
  };

  // Bashko artikujt me emrin e njëjtë (case-insensitive)
  const mergedItems = useMemo(() => {
    const map = new Map<string, Item>();
    items.forEach(item => {
      const key = normalize(item.name.trim());
      if (!map.has(key)) {
        map.set(key, item);
      }
      // mbaj çmimin më të lartë dhe preferentialPrices nga të dyja
    });
    return Array.from(map.values());
  }, [items]);

  const itemStats = useMemo(() => {
    const salesStats: Record<string, number> = {};
    const stockBalances: Record<string, number> = {};
    const profitStats: Record<string, number> = {};
    const revenueStats: Record<string, number> = {};
    let globalTotalUnitsSold = 0;

    const filteredInvoices = invoices.filter(inv => {
      if (inv.status === 'Anuluar') return false;
      const invDate = inv.date.slice(0, 10);
      if (filterMode === 'all') return true;
      if (filterMode === 'today') return invDate === todayStr;
      if (filterMode === 'day') return invDate === selectedDay;
      if (filterMode === 'month') return inv.date.slice(0, 7) === selectedMonth;
      if (filterMode === 'year') return inv.date.slice(0, 4) === selectedYear;
      return true;
    });

    // Llogarit statistikat për çdo artikull unik (bashkon duplikatet me emrin e njëjtë)
    mergedItems.forEach(item => {
      const nameLower = normalize(item.name.trim());
      // Gjej të gjithë IDs me të njëjtin emër
      const sameNameIds = new Set(items.filter(i => normalize(i.name.trim()) === nameLower).map(i => i.id));

      const totalIn = stockEntries.reduce((acc, entry) => {
        const found = entry.items.find(it => sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower);
        return acc + (found ? Number(found.quantity) : 0);
      }, 0);

      const totalOut = invoices.reduce((acc, inv) => {
        if (inv.status === 'Anuluar') return acc;
        // shmang numërim të dyfishtë - merr vetëm njëherë për rreshtin
        let qty = 0;
        inv.items.forEach(it => {
          if (sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower) qty += Number(it.quantity);
        });
        return acc + qty;
      }, 0);

      stockBalances[item.id] = item.stock != null ? item.stock : totalIn - totalOut;

      const qtySold = filteredInvoices.reduce((acc, inv) => {
        let qty = 0;
        inv.items.forEach(it => {
          if (sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower) qty += Number(it.quantity);
        });
        return acc + qty;
      }, 0);
      salesStats[item.id] = qtySold;
      globalTotalUnitsSold += qtySold;

      // Fitimi dhe Revenue: vetëm për periudhën e filtruar
      let profit = 0;
      let revenue = 0;
      filteredInvoices.forEach(inv => {
        const getConv = (v: number) => inv.currency === 'EUR' ? v * 100 : v;
        inv.items.forEach(it => {
          if (sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower) {
            const sell = getConv(Number(it.price));
            const qty = Number(it.quantity);
            const cost = Number(item.purchasePrice || 0);
            revenue += sell * qty;
            profit += (sell - cost) * qty;
          }
        });
      });
      profitStats[item.id] = profit;
      revenueStats[item.id] = revenue;
    });

    return { salesStats, stockBalances, profitStats, revenueStats, globalTotalUnitsSold };
  }, [mergedItems, items, invoices, stockEntries, filterMode, selectedDay, selectedMonth, selectedYear, todayStr]);

  const matchesFuzzy = (name: string, query: string) => {
    const q = normalize(query.trim());
    if (!q) return true;
    const target = normalize(name);
    return q.split(/\s+/).filter(p => p.length > 0).every(p => target.includes(p));
  };

  const sortedAndFilteredItems = useMemo(() => {
    let result = mergedItems.filter(i => {
      if (!matchesFuzzy(`${i.name} ${i.code || ''}`, search)) return false;
      if (itemsByOrigin) {
        return itemsByOrigin.itemIds.has(i.id) || itemsByOrigin.itemNames.has(normalize(i.name.trim()));
      }
      return true;
    });
    
    result.sort((a, b) => {
      switch (sortBy) {
        case 'name_asc': return a.name.localeCompare(b.name);
        case 'name_desc': return b.name.localeCompare(a.name);
        case 'code_asc': return (a.code || '\uffff').localeCompare(b.code || '\uffff', undefined, { numeric: true });
        case 'code_desc': return (b.code || '').localeCompare(a.code || '', undefined, { numeric: true });
        case 'price_asc': return a.price - b.price;
        case 'price_desc': return b.price - a.price;
        case 'sales_desc':  return itemStats.salesStats[b.id] - itemStats.salesStats[a.id];
        case 'sales_asc':   return itemStats.salesStats[a.id] - itemStats.salesStats[b.id];
        case 'profit_desc': return (itemStats.profitStats[b.id] || 0) - (itemStats.profitStats[a.id] || 0);
        case 'profit_asc':  return (itemStats.profitStats[a.id] || 0) - (itemStats.profitStats[b.id] || 0);
        case 'revenue_desc': return (itemStats.revenueStats[b.id] || 0) - (itemStats.revenueStats[a.id] || 0);
        case 'revenue_asc':  return (itemStats.revenueStats[a.id] || 0) - (itemStats.revenueStats[b.id] || 0);
        case 'stock_desc': return itemStats.stockBalances[b.id] - itemStats.stockBalances[a.id];
        case 'stock_asc': return itemStats.stockBalances[a.id] - itemStats.stockBalances[b.id];
        default: return 0;
      }
    });

    return result;
  }, [items, search, sortBy, itemStats, itemsByOrigin]);

  const totalProfit = useMemo(() =>
    sortedAndFilteredItems.reduce((s, i) => s + (itemStats.profitStats[i.id] || 0), 0),
  [sortedAndFilteredItems, itemStats]);

  const totalRevenue = useMemo(() =>
    sortedAndFilteredItems.reduce((s, i) => s + (itemStats.revenueStats[i.id] || 0), 0),
  [sortedAndFilteredItems, itemStats]);

  const reportColOptions = [
    ['artikulli', 'Artikulli'], ['cmimi', 'Çmimi standard'], ['gjendja', 'Gjendja'], ['shitjet', 'Shitjet'], ['totali', 'Totali shitjeve'], ['fitimi', 'Fitimi'],
  ] as const;
  const anyColChecked = Object.values(reportCols).some(Boolean);
  const allColsChecked = Object.values(reportCols).every(Boolean);

  const exportExcel = () => {
    const cols = [
      { key: 'artikulli', label: 'Artikulli' },
      { key: 'cmimi',     label: 'Çmimi Standard (Lek)' },
      { key: 'gjendja',   label: 'Gjendja Stokut' },
      { key: 'shitjet',   label: 'Shitjet (njësi)' },
      { key: 'totali',    label: 'Totali Shitjeve (Lek)' },
      { key: 'fitimi',    label: 'Fitimi (Lek)' },
    ].filter(c => reportCols[c.key]);
    const sum = (m: Record<string, number>) => sortedAndFilteredItems.reduce((t, i) => t + (m[i.id] || 0), 0);
    const rows = sortedAndFilteredItems.map(item => cols.map(col => {
      if (col.key === 'artikulli') return item.name;
      if (col.key === 'cmimi') return item.price;
      if (col.key === 'gjendja') return itemStats.stockBalances[item.id] ?? 0;
      if (col.key === 'shitjet') return itemStats.salesStats[item.id] ?? 0;
      if (col.key === 'totali') return Math.round(itemStats.revenueStats[item.id] || 0);
      return Math.round(itemStats.profitStats[item.id] || 0);
    }));
    const totalRow = cols.map(col => {
      if (col.key === 'artikulli') return `TOTALI · ${sortedAndFilteredItems.length} artikuj`;
      if (col.key === 'shitjet') return sum(itemStats.salesStats);
      if (col.key === 'totali') return Math.round(sum(itemStats.revenueStats));
      if (col.key === 'fitimi') return Math.round(sum(itemStats.profitStats));
      return '';
    });
    downloadXls('artikujt', cols.map(c => c.label), rows, totalRow);
  };

  const filteredClients = useMemo(() => {
    if (!clientSearchQuery.trim()) return [];
    const words = normalize(clientSearchQuery.trim()).split(/\s+/).filter(Boolean);
    return clients.filter(c => {
      const t = normalize(c.name) + ' ' + normalize(c.city || '');
      return words.every(w => t.includes(w));
    }).slice(0, 8);
  }, [clients, clientSearchQuery]);

  const sortableTh = (label: string, asc: SortOption, desc: SortOption, align: 'l' | 'r' = 'r', extra?: React.ReactNode) => {
    const active = sortBy === asc || sortBy === desc;
    return (
      <th scope="col" aria-sort={sortBy === asc ? 'ascending' : sortBy === desc ? 'descending' : 'none'} className={align === 'r' ? 'r' : undefined}>
        <button type="button" className="cp-sort" aria-pressed={active} style={{ textAlign: align === 'r' ? 'right' : 'left' }}
          onClick={() => setSortBy(sortBy === desc ? asc : desc)}>
          {label} <span className={active ? '' : 'idle'}>{sortBy === asc ? '↑' : sortBy === desc ? '↓' : '↕'}</span>
        </button>
        {extra}
      </th>
    );
  };

  const startQuick = (item: Item) => { setQuickId(item.id); setQuick({ name: item.name, code: item.code || '', price: String(item.price) }); };
  const cancelQuick = () => setQuickId(null);
  const saveQuick = (item: Item) => {
    const name = quick.name.trim();
    const price = parseFloat(quick.price);
    if (!name || isNaN(price) || price < 0) return;
    const upd: Item = { ...item, name, price };
    const code = quick.code.trim();
    if (code) upd.code = code; else delete upd.code;
    onUpdate(upd);
    setQuickId(null);
  };

  // Vlera e inventarit: gjendja × çmimi i shitjes (gjendjet negative nuk zbriten)
  const stockValue = sortedAndFilteredItems.reduce((s, i) => s + Math.max(0, itemStats.stockBalances[i.id] || 0) * (i.price || 0), 0);

  const unitsSold = sortedAndFilteredItems.reduce((s, i) => s + (itemStats.salesStats[i.id] || 0), 0);

  return (
    <div className="pg-wrap it-wrap">
      <section className="cp-cards it-cards" aria-label="Përmbledhje">
        <div className="cp-card dark">
          <span className="cp-label"><BarChart2 size={16} strokeWidth={1.8} color="#D9A93F"/> NJËSI TË SHITURA ({filterMode === 'all' ? 'GJITHË KOHËS' : 'PERIUDHA'}){originFilter !== 'all' ? ` · ${originFilter}` : ''}</span>
          <span className="cp-num-row"><span className="cp-num it-big">{unitsSold.toLocaleString()}</span><span className="cp-unit">NJËSI</span></span>
        </div>
        <div className="cp-card">
          <span className="cp-label"><Box size={16} strokeWidth={1.8}/> NUMRI I ARTIKUJVE (ZËRA){originFilter !== 'all' ? ` · ${originFilter}` : ''}</span>
          <span className="cp-num-row"><span className="cp-num it-big">{sortedAndFilteredItems.length}</span><span className="cp-unit">ARTIKUJ UNIKË</span></span>
        </div>
      </section>

      {/* Paneli i filtrimit */}
      <section className="cp-panel it-filter" aria-label="Filtrat">
        <div className="it-row">
          <div className="cp-seg" role="group" aria-label="Periudha">
            {(['all', 'today', 'day', 'month', 'year'] as const).map(mode => (
              <button key={mode} type="button" aria-pressed={filterMode === mode} onClick={() => setFilterMode(mode)}>
                {mode === 'all' ? 'GJITHË KOHËS' : mode === 'today' ? 'DITORE' : mode === 'day' ? 'SIPAS DITËS' : mode === 'month' ? 'MUAJI' : 'VITI'}
              </button>
            ))}
          </div>
          <div className="it-row it-right">
            {filterMode === 'day' && (
              <label className="pg-select"><Calendar size={15} strokeWidth={1.8}/><input type="date" aria-label="Dita" value={selectedDay} onChange={e => setSelectedDay(e.target.value)}/></label>
            )}
            {filterMode === 'month' && (
              <div className="pg-select pg-month"><Calendar size={15} strokeWidth={1.8}/><MonthPicker value={selectedMonth} onChange={setSelectedMonth}/></div>
            )}
            {filterMode === 'year' && (
              <label className="pg-select"><Calendar size={15} strokeWidth={1.8}/>
                <select aria-label="Viti" className="caps" value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
                  {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </label>
            )}
            {availableOrigins.length > 1 && (
              <label className="pg-select"><Truck size={15} strokeWidth={1.8}/>
                <select aria-label="Furnitori" className="caps" value={originFilter} onChange={e => setOriginFilter(e.target.value)}>
                  <option value="all">TË GJITHË FURNITORËT</option>
                  {availableOrigins.map(o => <option key={o} value={o}>{o}</option>)}
                  <option value="PA FURNITOR">PA FURNITOR</option>
                </select>
              </label>
            )}
            <span className="it-period"><span className="cp-label">PERIUDHA E SHITJEVE</span><span className="v">{getPeriodLabel().toUpperCase()}</span></span>
          </div>
        </div>
        <div className="it-row">
          <label className="cp-search it-search">
            <Search size={16} strokeWidth={1.8} color="#6E6764"/>
            <input type="search" aria-label="Kërko artikullin" placeholder="Kërko artikullin..." value={search} onChange={e => setSearch(e.target.value)}/>
          </label>
          {showReport ? (
            <button type="button" className="it-btn-line" onClick={() => setShowReport(false)}><X size={16} strokeWidth={1.8}/> ARTIKUJT</button>
          ) : (
            <button type="button" className={`it-btn-line${anyColChecked ? ' on' : ''}`}
              onClick={() => { if (anyColChecked) { exportExcel(); } else { setShowReportPanel(p => !p); } }}>
              {anyColChecked ? <><Download size={16} strokeWidth={1.8}/> EKSPORTO</> : <><FileText size={16} strokeWidth={1.8}/> RAPORT</>}
            </button>
          )}
          {!showReport && (
            <button type="button" className="it-add" onClick={() => setIsAdding(true)}><Plus size={16} strokeWidth={1.8}/> SHTO ARTIKULL</button>
          )}
        </div>
      </section>

      {!showReport && <section className="cp-panel" aria-label="Lista e artikujve">
        {showReportPanel && (
          <div className="cm-report-pick" role="group" aria-label="Kolonat e raportit">
            <span className="cp-label">KOLONAT E EKSPORTIT</span>
            <button type="button" className={`cm-check${allColsChecked ? ' on' : ''}`} aria-pressed={allColsChecked}
              onClick={() => setReportCols(Object.fromEntries(reportColOptions.map(([k]) => [k, !allColsChecked])))}>
              <span className="box">{allColsChecked && <Check size={11} strokeWidth={3}/>}</span>
              TË GJITHA
            </button>
            {reportColOptions.map(([key, lbl]) => (
              <button key={key} type="button" className={`cm-check${reportCols[key] ? ' on' : ''}`} aria-pressed={reportCols[key]}
                onClick={() => setReportCols(p => ({ ...p, [key]: !p[key] }))}>
                <span className="box">{reportCols[key] && <Check size={11} strokeWidth={3}/>}</span>
                {lbl.toUpperCase()}
              </button>
            ))}
            <button type="button" className="it-btn-line" onClick={() => { setShowReportPanel(false); setShowReport(true); }}>
              <BarChart2 size={16} strokeWidth={1.8}/> ANALIZA
            </button>
            <button type="button" className="pg-ib cm-close" aria-label="Mbyll raportin"
              onClick={() => { setShowReportPanel(false); setReportCols({ artikulli: false, cmimi: false, gjendja: false, shitjet: false, totali: false, fitimi: false }); }}>
              <X size={16}/>
            </button>
          </div>
        )}
        <div className="it-total-bar">
          <span className="a">TOTALI · {sortedAndFilteredItems.length} ARTIKUJ</span>
          <span className="it-total-stats">
            <span><span className="l">TOTALI SHITJEVE</span><span className="v">{Math.round(totalRevenue).toLocaleString()} L</span></span>
            <span className="g"><span className="l">FITIMI</span><span className="v">+{Math.round(totalProfit).toLocaleString()} L</span></span>
            <span><span className="l">VLERA E INVENTARIT</span><span className="v">{Math.round(stockValue).toLocaleString()} L</span></span>
            {supplierCash !== null && (
              <span className={supplierCash < 0 ? 'neg' : 'g'}><span className="l">GJENDJA CASH</span><span className="v">{supplierCash.toLocaleString()} L</span></span>
            )}
          </span>
        </div>
        <div className="cp-table-scroll">
          <table className="cp-table it-table">
            <thead>
              <tr>
                {sortableTh('ARTIKULLI', 'name_asc', 'name_desc', 'l')}
                {sortableTh('KODI', 'code_asc', 'code_desc', 'l')}
                {sortableTh('ÇMIMI', 'price_asc', 'price_desc')}
                {sortableTh('GJENDJA', 'stock_asc', 'stock_desc')}
                {sortableTh('SHITJET', 'sales_asc', 'sales_desc')}
                {sortableTh('TOTALI', 'revenue_asc', 'revenue_desc')}
                {sortableTh('FITIMI', 'profit_asc', 'profit_desc')}
                <th scope="col" className="r">VEPRIME</th>
              </tr>
            </thead>
            <tbody>
              {sortedAndFilteredItems.map(item => {
                const totalSold = itemStats.salesStats[item.id];
                const currentStock = itemStats.stockBalances[item.id];
                const profit = itemStats.profitStats[item.id] || 0;
                const revenue = itemStats.revenueStats[item.id] || 0;
                const editing = quickId === item.id;
                const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); saveQuick(item); } else if (e.key === 'Escape') cancelQuick(); };
                return (
                  <tr key={item.id} className={editing ? undefined : 'pg-row-click'} onClick={e => { if (editing) return; if (!(e.target as HTMLElement).closest('button, a, input, select, textarea, label')) onOpenProfile(item); }}>
                    <th scope="row">
                      {editing ? (
                        <span className="it-name it-quick-name">
                          <span className="ic"><Box size={18} strokeWidth={1.5}/></span>
                          <input className="cp-input it-quick" aria-label="Emri i artikullit" autoFocus value={quick.name} onChange={e => setQuick(q => ({ ...q, name: e.target.value }))} onKeyDown={onKey}/>
                        </span>
                      ) : (
                      <button type="button" className="it-name" onClick={() => onOpenProfile(item)} title="Hap profilin analitik">
                        <span className="ic"><Box size={18} strokeWidth={1.5}/></span>
                        <span className="tx"><span className="n">{item.name}</span><span className="u">{item.unit}</span></span>
                      </button>
                      )}
                    </th>
                    <td className="it-b it-code">
                      {editing
                        ? <input className="cp-input it-quick" aria-label="Kodi" placeholder="Kodi" value={quick.code} onChange={e => setQuick(q => ({ ...q, code: e.target.value }))} onKeyDown={onKey}/>
                        : (item.code || <span className="mute">—</span>)}
                    </td>
                    <td className="it-b">
                      {editing
                        ? <input className="cp-input it-quick it-quick-price" type="number" min="0" aria-label="Çmimi" value={quick.price} onChange={e => setQuick(q => ({ ...q, price: e.target.value }))} onKeyDown={onKey}/>
                        : <>{item.price.toLocaleString()} L</>}
                    </td>
                    <td>
                      <span className={`it-stock ${currentStock <= 0 ? 'neg' : 'pos'}`}>
                        {currentStock <= 0 && <AlertTriangle size={14} strokeWidth={1.8}/>}
                        {currentStock.toLocaleString()} {item.unit}
                      </span>
                    </td>
                    <td className={`it-sold${totalSold > 0 ? '' : ' mute'}`}>{totalSold.toLocaleString()}</td>
                    <td className={`it-b${revenue > 0 ? '' : ' mute'}`}>{Math.round(revenue).toLocaleString()} L</td>
                    <td className={profit > 0 ? 'cp-pos' : profit < 0 ? 'cp-neg' : 'mute'}>{profit > 0 ? '+' : ''}{Math.round(profit).toLocaleString()} L</td>
                    <td className="it-actions">
                      {editing ? (<>
                        <button type="button" className="pg-ib ink" onClick={() => saveQuick(item)} title="Ruaj ndryshimin" aria-label={`Ruaj ${item.name}`}><Check size={18} strokeWidth={2}/></button>
                        <button type="button" className="pg-ib del" onClick={cancelQuick} title="Mos ruaj ndryshimin" aria-label="Anulo ndryshimin"><X size={18} strokeWidth={2}/></button>
                      </>) : (<>
                        <button type="button" className="pg-ib ink" onClick={() => startQuick(item)} title="Edito shpejt" aria-label={`Ndrysho ${item.name}`}><Edit2 size={18} strokeWidth={1.6}/></button>
                        <button type="button" className="pg-ib del" onClick={() => setConfirmId(item.id)} title="Fshi" aria-label={`Fshi ${item.name}`}><Trash2 size={18} strokeWidth={1.6}/></button>
                      </>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {sortedAndFilteredItems.length === 0 && <div className="cp-empty">Nuk u gjet asnjë artikull në këtë listë</div>}
        </div>
      </section>}

      {showReport && (() => {
        // Llogarit të dhënat e raportit të inventarit
        const getDateRange = () => {
          if (filterMode === 'today') return { start: todayStr, end: todayStr };
          if (filterMode === 'day') return { start: selectedDay, end: selectedDay };
          if (filterMode === 'month') return { start: `${selectedMonth}-01`, end: `${selectedMonth}-31` };
          if (filterMode === 'year') return { start: `${selectedYear}-01-01`, end: `${selectedYear}-12-31` };
          return null; // all
        };
        const range = getDateRange();

        // ── Raporti sipas Furnitorëve ──────────────────────────────────────────
        const PA_FURNITOR = 'Pa furnitor';
        type SupplierRow = { name: string; hyrjeQty: number; daljeQty: number; vleraInventar: number; vleraShitje: number; fitimi: number; };

        const supplierMap: Record<string, SupplierRow> = {};

        // Hyrje nga fletëhyrjet → grupim sipas origin
        stockEntries.forEach(entry => {
          const d = entry.date.slice(0, 10);
          if (range && (d < range.start || d > range.end)) return;
          const supplier = entry.origin?.trim() || PA_FURNITOR;
          if (!supplierMap[supplier]) supplierMap[supplier] = { name: supplier, hyrjeQty: 0, daljeQty: 0, vleraInventar: 0, vleraShitje: 0, fitimi: 0 };
          entry.items.forEach(it => {
            const qty = Number(it.quantity) || 0;
            const cost = Number(it.purchasePrice || it.price || 0);
            supplierMap[supplier].hyrjeQty += qty;
            supplierMap[supplier].vleraInventar += qty * cost;
          });
        });

        // Dalje nga faturat → artikujt që vijnë nga çdo furnitor
        // Për çdo artikull të faturës, shikojmë nga cilin furnitor ka hyrë (nga stockEntries)
        // Strategji: për çdo item në faturë, gjejmë koston nga items array
        invoices.forEach(inv => {
          if (inv.status === 'Anuluar') return;
          const d = inv.date.slice(0, 10);
          if (range && (d < range.start || d > range.end)) return;
          inv.items.forEach(it => {
            const nameLower = normalize((it.name || '').trim());
            // Gjej furnitorin kryesor për këtë artikull nga stockEntries (brenda periudhës ose gjithë kohës)
            let mainSupplier = PA_FURNITOR;
            const relatedEntries = stockEntries.filter(se => {
              return se.items.some(si => si.itemId === it.itemId || normalize((si.name || '').trim()) === nameLower);
            });
            if (relatedEntries.length > 0) {
              mainSupplier = relatedEntries[relatedEntries.length - 1].origin?.trim() || PA_FURNITOR;
            }
            if (!supplierMap[mainSupplier]) supplierMap[mainSupplier] = { name: mainSupplier, hyrjeQty: 0, daljeQty: 0, vleraInventar: 0, vleraShitje: 0, fitimi: 0 };
            const qty = Number(it.quantity) || 0;
            const salePrice = Number(it.price) || 0;
            const item = items.find(i => i.id === it.itemId || normalize(i.name.trim()) === nameLower);
            const cost = item ? (item.purchasePrice || item.price || 0) : 0;
            supplierMap[mainSupplier].daljeQty += qty;
            supplierMap[mainSupplier].vleraShitje += qty * salePrice;
            supplierMap[mainSupplier].fitimi += qty * (salePrice - cost);
          });
        });

        // Artikujt pa asnjë hyrje → Pa furnitor (nga dalje pa hyrje)
        // Gjej artikujt që janë shitur por nuk kanë asnjë stockEntry
        invoices.forEach(inv => {
          if (inv.status === 'Anuluar') return;
          const d = inv.date.slice(0, 10);
          if (range && (d < range.start || d > range.end)) return;
          inv.items.forEach(it => {
            const nameLower = normalize((it.name || '').trim());
            const hasStock = stockEntries.some(se => se.items.some(si => si.itemId === it.itemId || normalize((si.name || '').trim()) === nameLower));
            if (!hasStock) {
              if (!supplierMap[PA_FURNITOR]) supplierMap[PA_FURNITOR] = { name: PA_FURNITOR, hyrjeQty: 0, daljeQty: 0, vleraInventar: 0, vleraShitje: 0, fitimi: 0 };
              const qty = Number(it.quantity) || 0;
              const salePrice = Number(it.price) || 0;
              const item = items.find(i => i.id === it.itemId || normalize(i.name.trim()) === nameLower);
              const cost = item ? (item.purchasePrice || item.price || 0) : 0;
              supplierMap[PA_FURNITOR].daljeQty += qty;
              supplierMap[PA_FURNITOR].vleraShitje += qty * salePrice;
              supplierMap[PA_FURNITOR].fitimi += qty * (salePrice - cost);
            }
          });
        });

        const supplierRows = Object.values(supplierMap).sort((a, b) => {
          if (a.name === PA_FURNITOR) return 1;
          if (b.name === PA_FURNITOR) return -1;
          return b.vleraShitje - a.vleraShitje;
        });
        const supTotalHyrje = supplierRows.reduce((s, r) => s + r.hyrjeQty, 0);
        const supTotalDalje = supplierRows.reduce((s, r) => s + r.daljeQty, 0);
        const supTotalInventar = supplierRows.reduce((s, r) => s + r.vleraInventar, 0);
        const supTotalShitje = supplierRows.reduce((s, r) => s + r.vleraShitje, 0);
        const supTotalFitimi = supplierRows.reduce((s, r) => s + r.fitimi, 0);

        const reportItems = mergedItems.map(item => {
          const nameLower = normalize(item.name.trim());
          const sameNameIds = new Set(items.filter(i => normalize(i.name.trim()) === nameLower).map(i => i.id));

          // Hyrje gjatë periudhës (nga fletëhyrjet)
          const hyrje = stockEntries.reduce((acc, entry) => {
            const d = entry.date.slice(0, 10);
            if (range && (d < range.start || d > range.end)) return acc;
            const found = entry.items.find(it => sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower);
            return acc + (found ? Number(found.quantity) : 0);
          }, 0);

          // Dalje gjatë periudhës (nga faturat)
          const dalje = invoices.reduce((acc, inv) => {
            if (inv.status === 'Anuluar') return acc;
            const d = inv.date.slice(0, 10);
            if (range && (d < range.start || d > range.end)) return acc;
            inv.items.forEach(it => {
              if (sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower)
                acc += Number(it.quantity);
            });
            return acc;
          }, 0);

          // Gjendja kumulative deri në fund të periudhës
          const totalIn = stockEntries.reduce((acc, entry) => {
            const d = entry.date.slice(0, 10);
            if (range && d > range.end) return acc;
            const found = entry.items.find(it => sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower);
            return acc + (found ? Number(found.quantity) : 0);
          }, 0);
          const totalOut = invoices.reduce((acc, inv) => {
            if (inv.status === 'Anuluar') return acc;
            const d = inv.date.slice(0, 10);
            if (range && d > range.end) return acc;
            inv.items.forEach(it => {
              if (sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower)
                acc += Number(it.quantity);
            });
            return acc;
          }, 0);
          const gjendja = totalIn - totalOut;
          const vlera = gjendja * (item.purchasePrice || item.price);

          return { item, hyrje, dalje, gjendja, vlera };
        }).filter(r => r.hyrje > 0 || r.dalje > 0 || r.gjendja !== 0);

        // Vlera totale e gjendjes = të gjithë artikujt, deri në fund të periudhës
        const totalVlera = mergedItems.reduce((sum, item) => {
          const nl = normalize(item.name.trim());
          const ids = new Set(items.filter(i => normalize(i.name.trim()) === nl).map(i => i.id));
          const tIn = stockEntries.reduce((acc, entry) => {
            const d = entry.date.slice(0, 10);
            if (range && d > range.end) return acc;
            const found = entry.items.find(it => ids.has(it.itemId) || normalize(it.name.trim()) === nl);
            return acc + (found ? Number(found.quantity) : 0);
          }, 0);
          const tOut = invoices.reduce((acc, inv) => {
            if (inv.status === 'Anuluar') return acc;
            const d = inv.date.slice(0, 10);
            if (range && d > range.end) return acc;
            inv.items.forEach(it => {
              if (ids.has(it.itemId) || normalize(it.name.trim()) === nl) acc += Number(it.quantity);
            });
            return acc;
          }, 0);
          return sum + Math.max(0, (tIn - tOut) * (item.purchasePrice || item.price));
        }, 0);
        const totalHyrje = reportItems.reduce((s, r) => s + r.hyrje, 0);
        const totalDalje = reportItems.reduce((s, r) => s + r.dalje, 0);

        return (
          <>
            <div className="cp-seg it-report-tabs" role="group" aria-label="Lloji i raportit">
              <button type="button" aria-pressed={reportTab === 'shitjet'} onClick={() => setReportTab('shitjet')}>SHITJET</button>
              <button type="button" aria-pressed={reportTab === 'artikuj'} onClick={() => setReportTab('artikuj')}>ARTIKUJ</button>
              <button type="button" aria-pressed={reportTab === 'furnitoret'} onClick={() => setReportTab('furnitoret')}>FURNITORË</button>
            </div>


            {reportTab === 'shitjet' && (() => {
              // Përmbledhje e shitjeve: mujore → ditët e muajit, vjetore → muajt e vitit
              const costOf = (it: any) => {
                const nl = normalize((it.name || '').trim());
                const found = items.find(i => i.id === it.itemId || normalize(i.name.trim()) === nl);
                return Number(found?.purchasePrice || 0);
              };
              const buckets: Record<string, { qty: number; value: number; profit: number }> = {};
              invoices.forEach(inv => {
                if (inv.status === 'Anuluar') return;
                const d = inv.date.slice(0, 10);
                const key = salesMode === 'month' ? (d.slice(0, 7) === salesMonth ? d : null) : (d.slice(0, 4) === salesYear ? d.slice(0, 7) : null);
                if (!key) return;
                const conv = (v: number) => inv.currency === 'EUR' ? v * 100 : v;
                if (!buckets[key]) buckets[key] = { qty: 0, value: 0, profit: 0 };
                inv.items.forEach(it => {
                  const qty = Number(it.quantity) || 0;
                  const sell = conv(Number(it.price) || 0);
                  buckets[key].qty += qty;
                  buckets[key].value += sell * qty;
                  buckets[key].profit += (sell - costOf(it)) * qty;
                });
              });
              const keys: string[] = [];
              if (salesMode === 'month') {
                const [y, m] = salesMonth.split('-').map(Number);
                const days = new Date(y, m, 0).getDate();
                for (let i = 1; i <= days; i++) keys.push(`${salesMonth}-${String(i).padStart(2, '0')}`);
              } else {
                for (let i = 1; i <= 12; i++) keys.push(`${salesYear}-${String(i).padStart(2, '0')}`);
              }
              const rows = keys.map(k => ({ key: k, label: salesMode === 'month' ? k.split('-').reverse().join('/') : `${monthNames[k.slice(5, 7)]} ${k.slice(0, 4)}`, ...(buckets[k] || { qty: 0, value: 0, profit: 0 }) }));
              const shown = salesMode === 'month' ? rows.filter(r => r.qty > 0 || r.value > 0) : rows;
              const tQty = rows.reduce((t, r) => t + r.qty, 0);
              const tVal = rows.reduce((t, r) => t + r.value, 0);
              const tProf = rows.reduce((t, r) => t + r.profit, 0);
              return (
                <>
                  <section className="cp-panel it-filter" aria-label="Periudha e raportit">
                    <div className="it-row">
                      <div className="cp-seg" role="group" aria-label="Periudha">
                        <button type="button" aria-pressed={salesMode === 'month'} onClick={() => setSalesMode('month')}>MUJORE</button>
                        <button type="button" aria-pressed={salesMode === 'year'} onClick={() => setSalesMode('year')}>VJETORE</button>
                      </div>
                      {salesMode === 'month' ? (
                        <div className="pg-select pg-month"><Calendar size={15} strokeWidth={1.8}/><MonthPicker value={salesMonth} onChange={setSalesMonth}/></div>
                      ) : (
                        <label className="pg-select"><Calendar size={15} strokeWidth={1.8}/>
                          <select aria-label="Viti" className="caps" value={salesYear} onChange={e => setSalesYear(e.target.value)}>
                            {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                          </select>
                        </label>
                      )}
                    </div>
                  </section>
                  <section className="cp-cards it-cards3" aria-label="Përmbledhja e shitjeve">
                    <div className="cp-card dark">
                      <span className="cp-label">ARTIKUJ TË SHITUR</span>
                      <span className="cp-num-row"><span className="cp-num">{tQty.toLocaleString()}</span><span className="cp-unit">NJËSI</span></span>
                    </div>
                    <div className="cp-card">
                      <span className="cp-label">VLERA</span>
                      <span className="cp-num-row"><span className="cp-num">{Math.round(tVal).toLocaleString()}</span><span className="cp-unit">L</span></span>
                    </div>
                    <div className="cp-card green">
                      <span className="cp-label">FITIMI</span>
                      <span className="cp-num-row"><span className="cp-num">{Math.round(tProf).toLocaleString()}</span><span className="cp-unit">L</span></span>
                    </div>
                  </section>
                  <section className="cp-panel" aria-label="Tabela e shitjeve">
                    <div className="cp-table-scroll">
                      <table className="cp-table it-table">
                        <thead>
                          <tr>
                            <th scope="col">{salesMode === 'month' ? 'DITA' : 'MUAJI'}</th>
                            <th scope="col" className="r">SASIA</th>
                            <th scope="col" className="r">VLERA</th>
                            <th scope="col" className="r">FITIMI</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shown.map(r => (
                            <tr key={r.key}>
                              <th scope="row">{r.label}</th>
                              <td className={`it-sold${r.qty > 0 ? '' : ' mute'}`}>{r.qty.toLocaleString()}</td>
                              <td className={`it-b${r.value > 0 ? '' : ' mute'}`}>{Math.round(r.value).toLocaleString()} L</td>
                              <td className={r.profit > 0 ? 'cp-pos' : r.profit < 0 ? 'cp-neg' : 'mute'}>{r.profit > 0 ? '+' : ''}{Math.round(r.profit).toLocaleString()} L</td>
                            </tr>
                          ))}
                          {shown.length > 0 && (
                            <tr>
                              <th scope="row">TOTALI</th>
                              <td className="it-sold">{tQty.toLocaleString()}</td>
                              <td className="it-b">{Math.round(tVal).toLocaleString()} L</td>
                              <td className={tProf >= 0 ? 'cp-pos' : 'cp-neg'}>{tProf > 0 ? '+' : ''}{Math.round(tProf).toLocaleString()} L</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                      {shown.length === 0 && <div className="cp-empty">Nuk ka shitje për këtë periudhë</div>}
                    </div>
                  </section>
                </>
              );
            })()}

            {reportTab === 'artikuj' && <>
            <section className="cp-cards it-cards3" aria-label="Përmbledhja e raportit">
              <div className="cp-card green">
                <span className="cp-label">HYRJE TOTALE</span>
                <span className="cp-num-row"><span className="cp-num">{totalHyrje.toLocaleString()}</span></span>
                <span className="cp-hint">njësi · {getPeriodLabel()}</span>
              </div>
              <div className="cp-card it-neg">
                <span className="cp-label">DALJE TOTALE</span>
                <span className="cp-num-row"><span className="cp-num">{totalDalje.toLocaleString()}</span></span>
                <span className="cp-hint">njësi · {getPeriodLabel()}</span>
              </div>
              <div className="cp-card it-blue">
                <span className="cp-label">VLERA GJENDJES</span>
                <span className="cp-num-row"><span className="cp-num">{Math.round(totalVlera).toLocaleString()}</span></span>
                <span className="cp-hint">lekë · {range ? `deri ${range.end}` : 'aktuale'}</span>
              </div>
            </section>

            <section className="cp-panel">
              <div className="cp-table-scroll">
                <table className="cp-table it-table it-report-table">
                  <thead>
                    <tr>
                      <th scope="col">ARTIKULLI</th>
                      <th scope="col" className="r">HYRJE</th>
                      <th scope="col" className="r">DALJE</th>
                      <th scope="col" className="r">NDRYSHIMI</th>
                      <th scope="col" className="r">GJENDJA</th>
                      <th scope="col" className="r">VLERA GJENDJES</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportItems.map(({ item, hyrje, dalje, gjendja, vlera }) => {
                      const ndryshimi = hyrje - dalje;
                      return (
                        <tr key={item.id}>
                          <th scope="row"><span className="tx"><span className="n">{item.name}</span><span className="u">{item.unit}</span></span></th>
                          <td>{hyrje > 0 ? <span className="cp-pos it-arrow"><ArrowUp size={13}/>{hyrje.toLocaleString()}</span> : <span className="mute">—</span>}</td>
                          <td>{dalje > 0 ? <span className="cp-neg it-arrow"><ArrowDown size={13}/>{dalje.toLocaleString()}</span> : <span className="mute">—</span>}</td>
                          <td className={ndryshimi > 0 ? 'cp-pos' : ndryshimi < 0 ? 'cp-neg' : 'mute'}>{ndryshimi > 0 ? '+' : ''}{ndryshimi !== 0 ? ndryshimi.toLocaleString() : '—'}</td>
                          <td>
                            <span className={`it-stock ${gjendja <= 0 ? 'neg' : 'pos'}`}>
                              {gjendja <= 0 && <AlertTriangle size={13} strokeWidth={1.8}/>}
                              {gjendja.toLocaleString()} {item.unit}
                            </span>
                          </td>
                          <td className="it-b">{gjendja > 0 ? `${Math.round(vlera).toLocaleString()} L` : <span className="mute">—</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {reportItems.length === 0 && <div className="cp-empty">Nuk ka të dhëna për këtë periudhë</div>}
              </div>
            </section>
            </>}

            {reportTab === 'furnitoret' && <>
            <section className="cp-cards it-cards5" aria-label="Përmbledhja e furnitorëve">
              <div className="cp-card green"><span className="cp-label">HYRJE</span><span className="cp-num-row"><span className="cp-num">{supTotalHyrje.toLocaleString()}</span></span><span className="cp-hint">njësi</span></div>
              <div className="cp-card it-neg"><span className="cp-label">DALJE</span><span className="cp-num-row"><span className="cp-num">{supTotalDalje.toLocaleString()}</span></span><span className="cp-hint">njësi</span></div>
              <div className="cp-card it-blue"><span className="cp-label">INVENTAR</span><span className="cp-num-row"><span className="cp-num">{Math.round(supTotalInventar).toLocaleString()}</span></span><span className="cp-hint">lekë</span></div>
              <div className="cp-card amber"><span className="cp-label">SHITJE</span><span className="cp-num-row"><span className="cp-num">{Math.round(supTotalShitje).toLocaleString()}</span></span><span className="cp-hint">lekë</span></div>
              <div className="cp-card green"><span className="cp-label">FITIMI</span><span className="cp-num-row"><span className="cp-num">{Math.round(supTotalFitimi).toLocaleString()}</span></span><span className="cp-hint">lekë</span></div>
            </section>

            <section className="cp-panel">
              <div className="cp-table-scroll">
                <table className="cp-table it-table it-report-table">
                  <thead>
                    <tr>
                      <th scope="col">FURNITORI</th>
                      <th scope="col" className="r">HYRJE</th>
                      <th scope="col" className="r">DALJE</th>
                      <th scope="col" className="r">VLERA INVENTAR</th>
                      <th scope="col" className="r">VLERA SHITJE</th>
                      <th scope="col" className="r">FITIMI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {supplierRows.map(row => (
                      <tr key={row.name} className={row.name === PA_FURNITOR ? 'it-muted-row' : ''}>
                        <th scope="row">
                          <span className="tx"><span className="n">{row.name}</span>{row.name === PA_FURNITOR && <span className="u">Arti, çorape, posta, zbritje...</span>}</span>
                        </th>
                        <td>{row.hyrjeQty > 0 ? <span className="cp-pos it-arrow"><ArrowUp size={13}/>{row.hyrjeQty.toLocaleString()}</span> : <span className="mute">—</span>}</td>
                        <td>{row.daljeQty > 0 ? <span className="cp-neg it-arrow"><ArrowDown size={13}/>{row.daljeQty.toLocaleString()}</span> : <span className="mute">—</span>}</td>
                        <td className="it-b">{row.vleraInventar > 0 ? `${Math.round(row.vleraInventar).toLocaleString()} L` : <span className="mute">—</span>}</td>
                        <td className="it-b">{row.vleraShitje > 0 ? `${Math.round(row.vleraShitje).toLocaleString()} L` : <span className="mute">—</span>}</td>
                        <td className={row.fitimi > 0 ? 'cp-pos' : row.fitimi < 0 ? 'cp-neg' : 'mute'}>{row.fitimi !== 0 ? `${Math.round(row.fitimi).toLocaleString()} L` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {supplierRows.length === 0 && <div className="cp-empty">Nuk ka të dhëna për këtë periudhë</div>}
              </div>
            </section>
            </>}
          </>
        );
      })()}

      {isAdding && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md z-[250] flex items-center justify-center p-4">
           <div className="bg-white w-full max-w-5xl rounded-[40px] shadow-2xl overflow-hidden border border-white/20 animate-in zoom-in-95 h-[90vh] flex flex-col">
              <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
                 <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">{editingId ? 'Ndrysho' : 'Shto'} Artikullin</h3>
                 <button onClick={resetForm} className="text-slate-300 hover:text-slate-900 transition-all"><X size={32}/></button>
              </div>
              <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                 <form id="item-form" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div className="space-y-8">
                       <h4 className="text-[11px] font-black uppercase text-indigo-600 tracking-widest border-b pb-2">Të dhënat e Artikullit</h4>
                       <div className="space-y-4">
                          <div>
                             <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Emri i Artikullit</label>
                             <input required className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-indigo-500 outline-none font-black text-sm uppercase transition-all" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                             <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Njësia</label>
                                <select className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl font-black text-sm outline-none" value={formData.unit} onChange={e => setFormData({...formData, unit: e.target.value})}>
                                   <option value="copë">Copë</option><option value="kg">Kg</option><option value="litër">Litër</option><option value="pako">Pako</option>
                                </select>
                             </div>
                             <div>
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Kosto Blerje</label>
                                <input type="number" step="0.01" className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl font-black text-sm text-indigo-600 outline-none" value={formData.purchasePrice} onChange={e => setFormData({...formData, purchasePrice: parseFloat(e.target.value) || 0})} />
                             </div>
                          </div>
                          <div>
                             <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Çmimi i Shitjes (Lek)</label>
                             <input required type="number" step="0.01" className="w-full p-4 bg-slate-50 border-2 border-slate-100 rounded-2xl font-black text-xl text-emerald-600 outline-none" value={formData.price} onChange={e => setFormData({...formData, price: parseFloat(e.target.value) || 0})} />
                          </div>
                       </div>
                    </div>

                    <div className="space-y-8">
                       <h4 className="text-[11px] font-black uppercase text-indigo-600 tracking-widest border-b pb-2">Çmime Preferenciale për Klientë</h4>
                       <div className="space-y-4">
                          <div className="bg-indigo-50/50 p-6 rounded-[28px] border border-indigo-100 space-y-4">
                             <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                <input placeholder="Kërko klientin..." className="w-full pl-9 pr-4 py-3 bg-white border border-slate-200 rounded-xl outline-none text-[10px] font-black uppercase focus:ring-2 focus:ring-indigo-500" value={clientSearchQuery} onChange={e => setClientSearchQuery(e.target.value)} />
                                {filteredClients.length > 0 && (
                                   <div className="absolute top-full left-0 w-full bg-white border border-slate-200 shadow-xl rounded-xl mt-1 z-10 py-1">
                                      {filteredClients.map(c => (
                                         <button key={c.id} type="button" onClick={() => { setSelectedClientForPref(c); setClientSearchQuery(''); }} className="w-full text-left px-4 py-2 text-[10px] font-bold uppercase hover:bg-slate-50">{c.name}</button>
                                      ))}
                                   </div>
                                )}
                             </div>
                             {selectedClientForPref && (
                                <div className="flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
                                   <div className="flex-1 bg-white px-4 py-3 rounded-xl border border-indigo-200 flex items-center gap-2">
                                      <UserCircle2 size={16} className="text-indigo-400" />
                                      <span className="text-[10px] font-black uppercase text-indigo-600 truncate">{selectedClientForPref.name}</span>
                                   </div>
                                   <input type="number" placeholder="Lek" className="w-24 px-4 py-3 bg-white border border-indigo-200 rounded-xl outline-none font-black text-[10px] text-indigo-600" value={prefPrice} onChange={e => setPrefPrice(e.target.value === '' ? '' : parseFloat(e.target.value))} />
                                   <button type="button" onClick={addPrefPrice} className="bg-indigo-600 text-white p-3 rounded-xl hover:scale-105 active:scale-95 transition-all"><Plus size={18}/></button>
                                </div>
                             )}
                          </div>

                          <div className="bg-slate-50 p-4 rounded-3xl border border-slate-100 space-y-2 max-h-[250px] overflow-y-auto custom-scrollbar">
                             {formData.preferentialPrices?.map(p => {
                                const client = clients.find(c => c.id === p.clientId);
                                return (
                                  <div key={p.clientId} className="flex items-center justify-between bg-white p-3 rounded-xl border border-slate-100">
                                     <div className="flex-1 mr-4">
                                        <p className="text-[9px] font-black text-slate-800 uppercase leading-none truncate">{client?.name || 'Klient i fshirë'}</p>
                                        <p className="text-[8px] font-bold text-slate-400 uppercase mt-1">Special: {p.price.toLocaleString()} L</p>
                                     </div>
                                     <button type="button" onClick={() => removePrefPrice(p.clientId)} className="p-2 text-rose-300 hover:text-rose-500 transition-colors"><Trash2 size={14}/></button>
                                  </div>
                                );
                             })}
                          </div>
                       </div>
                    </div>
                 </form>
              </div>
              <div className="p-8 border-t border-slate-100 bg-slate-50 shrink-0 flex gap-4">
                 <button type="button" onClick={resetForm} className="flex-1 py-4 text-[11px] font-black uppercase tracking-widest text-slate-400 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all">Anulo</button>
                 <button type="submit" form="item-form" className="flex-2 bg-slate-900 text-white py-4 px-10 rounded-2xl font-black uppercase tracking-widest shadow-xl hover:bg-indigo-700 transition-all active:scale-95">Ruaj Artikullin</button>
              </div>
           </div>
        </div>
      )}

      {confirmId && (
        <ConfirmDialog
          title="Fshi Artikullin"
          message={`Artikulli "${items.find(i => i.id === confirmId)?.name}" do të fshihet përgjithmonë. Jeni i sigurt?`}
          onConfirm={() => onDelete(confirmId)}
          onCancel={() => setConfirmId(null)}
        />
      )}
    </div>
  );
};

export default ItemManager;

