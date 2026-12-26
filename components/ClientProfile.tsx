
import { getInvoicePayments } from '../utils/payments';
import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Client, Invoice, Item, PreferentialPrice, PointTransaction } from '../types';
import { X, FileText, Package, TrendingUp, Tag, Star, MapPin, BarChart3, Wallet, CheckCircle2, ChevronRight, Landmark, History, Phone, Mail, Home, Search, Box, Plus, Trash2, ArrowLeft, UserCircle2, Minus, Pencil, Check } from 'lucide-react';
import './ClientProfile.css';
import { exportClientAnalysisToExcel } from '../utils/exportUtils';
import { normalize } from '../utils/storage';

interface Props {
  client: Client;
  invoices: Invoice[];
  items: Item[];
  onUpdateItems: (newItems: Item[]) => void;
  onUpdateClient: (updatedClient: Client) => void;
  onClose: () => void;
  onViewInvoice: (invoice: Invoice) => void;
  onNewInvoice: (client: Client) => void;
  onReceipt: (invoiceId: string, amount: number, date: string) => void;
}

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
};

const ClientProfile: React.FC<Props> = ({ client: clientProp, invoices, items, onUpdateItems, onUpdateClient: onUpdateClientProp, onClose, onViewInvoice, onNewInvoice, onReceipt }) => {
  const [receipt, setReceipt] = useState('');
  const [receiptMsg, setReceiptMsg] = useState('');
  const [receiptDate, setReceiptDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  // App.tsx ia kalon profilit një kopje të ngrirë të klientit; e pasqyrojmë lokalisht që pikët/foto/profili të rifreskohen menjëherë pas ruajtjes.
  const [client, setLocalClient] = useState<Client>(clientProp);
  useEffect(() => { setLocalClient(clientProp); }, [clientProp]);
  const onUpdateClient = (updated: Client) => { setLocalClient(updated); onUpdateClientProp(updated); };
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onUpdateClient({ ...client, photo: reader.result as string });
    reader.readAsDataURL(file);
  };
  const [activeTab, setActiveTab] = useState<'overview' | 'prices' | 'profile' | 'points'>('overview');
  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); }, [activeTab]);

  // --- Menaxhimi i Pikëve ---
  const [pointsAction, setPointsAction] = useState<'add' | 'redeem'>('add');
  const [pointsInput, setPointsInput] = useState<number | ''>('');
  const [pointsLekRate, setPointsLekRate] = useState<number | ''>(1); // 1 pikë = ? LEK
  const [pointsDesc, setPointsDesc] = useState('');
  const [pointsSaved, setPointsSaved] = useState(false);

  const currentPoints = client.points || 0;
  const pointTransactions: PointTransaction[] = client.pointTransactions || [];

  const handlePointsSubmit = () => {
    const pts = Number(pointsInput);
    const rate = Number(pointsLekRate) || 1;
    if (!pts || pts <= 0) return;
    if (pointsAction === 'redeem' && pts > currentPoints) return;

    const newBalance = pointsAction === 'add' ? currentPoints + pts : currentPoints - pts;
    const tx: PointTransaction = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2),
      date: new Date().toLocaleDateString('en-CA'),
      description: pointsDesc.trim() || (pointsAction === 'add' ? 'Shtim manual' : 'Shlyerje manuale'),
      points: pointsAction === 'add' ? pts : -pts,
      valueInLek: pointsAction === 'redeem' ? pts * rate : undefined,
      balance: newBalance,
    };
    onUpdateClient({
      ...client,
      points: newBalance,
      pointTransactions: [tx, ...pointTransactions],
    });
    setPointsInput('');
    setPointsDesc('');
    setPointsSaved(true);
    setTimeout(() => setPointsSaved(false), 1500);
  };
  const [profileForm, setProfileForm] = useState({ code: client.code || '', name: client.name, city: client.city || '', phone: client.phone || '', email: client.email || '', address: client.address || '' });
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [prefFilter, setPrefFilter] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'day' | 'month' | 'year'>('year');
  const [selectedDay, setSelectedDay] = useState(new Date().toLocaleDateString('en-CA'));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [itemSortBy, setItemSortBy] = useState<'value' | 'qty' | 'profit' | 'price'>('value');
  const [itemSortDir, setItemSortDir] = useState<'desc' | 'asc'>('desc');
  const [itemFilter, setItemFilter] = useState('');
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const [itemSearchQuery, setItemSearchQuery] = useState('');
  const [selectedItemForPref, setSelectedItemForPref] = useState<Item | null>(null);
  const [prefPrice, setPrefPrice] = useState<number | ''>('');
  const itemSearchRef = useRef<HTMLInputElement | null>(null);
  const [itemDropdownPos, setItemDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [editingPrefItemId, setEditingPrefItemId] = useState<string | null>(null);
  const [editingPrefPrice, setEditingPrefPrice] = useState<number | ''>('');

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
    invoices.forEach(i => years.add(i.date.slice(0, 4)));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const getConvVal = (val: number, curr?: string) => curr === 'EUR' ? val * 100 : val;

  // clientInvoices = të gjitha faturat e këtij klienti (App.tsx i filtron saktë me city-based logic)
  const clientInvoices = useMemo(() =>
    invoices.filter(inv => inv.status !== 'Anuluar')
            .sort((a, b) => b.date.localeCompare(a.date)),
  [invoices]);

  const filteredInvoices = useMemo(() => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const checkPeriod = (date: string) => {
      const d = date.slice(0, 10);
      if (filterMode === 'all') return true;
      if (filterMode === 'today') return d === todayStr;
      if (filterMode === 'day') return d === selectedDay;
      if (filterMode === 'month') return date.slice(0, 7) === selectedMonth;
      return date.slice(0, 4) === selectedYear;
    };
    return clientInvoices.filter(inv => checkPeriod(inv.date));
  }, [clientInvoices, filterMode, selectedDay, selectedMonth, selectedYear]);

  const periodStats = useMemo(() => {
    const spent = filteredInvoices.reduce((sum, inv) => sum + getConvVal(inv.total, inv.currency), 0);
    const todayStr = new Date().toLocaleDateString('en-CA');

    const inPeriod = (d: string) =>
      filterMode === 'today' ? d === todayStr :
      filterMode === 'day' ? d === selectedDay :
      filterMode === 'month' ? d.slice(0, 7) === selectedMonth :
      filterMode === 'year' ? d.slice(0, 4) === selectedYear : true;

    // Çdo pagesë numërohet në datën e vet
    const paid = clientInvoices.reduce((sum, inv) =>
      getInvoicePayments(inv).reduce((s, p) => inPeriod(p.date) ? s + getConvVal(p.amount, inv.currency) : s, sum), 0);

    return { spent, paid, balance: spent - paid };
  }, [filteredInvoices, clientInvoices, filterMode, selectedDay, selectedMonth, selectedYear]);

  const globalStats = useMemo(() => {
    const sorted = [...clientInvoices].sort((a, b) => a.date.localeCompare(b.date));
    const totalSpent = sorted.reduce((sum, inv) => sum + getConvVal(inv.total, inv.currency), 0);
    const totalPaid  = sorted.reduce((sum, inv) => sum + getConvVal(inv.amountPaid || 0, inv.currency), 0);

    let balance = 0;
    if (sorted.length > 0) {
      const latest = sorted[sorted.length - 1];
      const balDue = (latest.subtotal + (latest.previousBalance || 0)) - (latest.amountPaid || 0);
      balance = getConvVal(balDue, latest.currency);
    }

    return { totalSpent, totalPaid, balance };
  }, [clientInvoices]);

  // Arkëtim pa faturim: lidhet me faturën e fundit, që mban detyrimin e mbartur
  const submitReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    const latest = clientInvoices.filter(i => i.status !== 'Anuluar').sort((a, b) => a.date.localeCompare(b.date)).pop();
    const value = Number(receipt);
    if (!latest || !(value > 0) || !receiptDate) return;
    if (value > globalStats.balance) { setReceiptMsg('Shuma është më e madhe se detyrimi.'); return; }
    onReceipt(latest.id, latest.currency === 'EUR' ? value / 100 : value, receiptDate);
    setReceipt('');
    setReceiptMsg(`U arkëtuan ${value.toLocaleString()} L`);
  };

  const itemSummary = useMemo(() => {
    const summaryMap: Record<string, any> = {};
    filteredInvoices.forEach(inv => {
      inv.items.forEach(itemPart => {
        const globalItem = items.find(i => i.name === itemPart.name || i.id === itemPart.itemId);
        const purchasePrice = Number(globalItem?.purchasePrice || 0);
        const sellPriceLek = getConvVal(itemPart.price, inv.currency);
        const qty = Number(itemPart.quantity);
        const profitPerUnit = sellPriceLek - purchasePrice;

        if (!summaryMap[itemPart.name]) {
          summaryMap[itemPart.name] = { name: itemPart.name, totalQty: 0, totalValue: 0, totalProfit: 0, totalPriceSum: 0, priceCount: 0 };
        }
        summaryMap[itemPart.name].totalQty += qty;
        summaryMap[itemPart.name].totalValue += getConvVal(itemPart.total, inv.currency);
        summaryMap[itemPart.name].totalProfit += (profitPerUnit * qty);
        summaryMap[itemPart.name].totalPriceSum += sellPriceLek;
        summaryMap[itemPart.name].priceCount += 1;
      });
    });

    let result = Object.values(summaryMap).map((r: any) => ({
      ...r, avgPrice: r.priceCount > 0 ? Math.round(r.totalPriceSum / r.priceCount) : 0
    }));
    if (itemFilter.trim()) {
      const words = normalize(itemFilter.trim()).split(/\s+/).filter(Boolean);
      result = result.filter((r: any) => {
        const t = normalize(r.name);
        return words.every((w: string) => t.includes(w));
      });
    }
    return result.sort((a:any, b:any) => {
      let diff = 0;
      if (itemSortBy === 'qty')    diff = b.totalQty - a.totalQty;
      else if (itemSortBy === 'profit') diff = b.totalProfit - a.totalProfit;
      else if (itemSortBy === 'price')  diff = b.avgPrice - a.avgPrice;
      else diff = b.totalValue - a.totalValue;
      return itemSortDir === 'desc' ? diff : -diff;
    });
  }, [filteredInvoices, items, itemSortBy, itemSortDir, itemFilter]);

  const clientPreferentialPrices = useMemo(() => {
    return items.filter(i => i.preferentialPrices?.some(p => p.clientId === client.id))
                .map(i => ({ item: i, price: i.preferentialPrices!.find(p => p.clientId === client.id)!.price }));
  }, [items, client.id]);

  const filteredItems = useMemo(() => {
    if (!itemSearchQuery.trim()) return [];
    const qNorm = normalize(itemSearchQuery.trim());
    const words = qNorm.split(/\s+/).filter(Boolean);
    return items.filter(i => {
      const t = normalize(i.name);
      return words.every(w => t.includes(w));
    }).slice(0, 8);
  }, [items, itemSearchQuery]);

  useEffect(() => {
    if (filteredItems.length > 0 && itemSearchRef.current) {
      const rect = (itemSearchRef.current.closest('label') || itemSearchRef.current).getBoundingClientRect();
      setItemDropdownPos({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    } else {
      setItemDropdownPos(null);
    }
  }, [filteredItems.length]);

  const addOrUpdatePrefPrice = () => {
    if (!selectedItemForPref || prefPrice === '') return;
    const newItems = items.map(i => {
      if (i.id === selectedItemForPref.id) {
        const otherPrefs = i.preferentialPrices?.filter(p => p.clientId !== client.id) || [];
        return { ...i, preferentialPrices: [...otherPrefs, { clientId: client.id, price: Number(prefPrice) }] };
      }
      return i;
    });
    onUpdateItems(newItems);
    setSelectedItemForPref(null);
    setPrefPrice('');
    setItemSearchQuery('');
  };

  const removePrefPrice = (itemId: string) => {
    const newItems = items.map(i => {
      if (i.id === itemId) {
        return { ...i, preferentialPrices: i.preferentialPrices?.filter(p => p.clientId !== client.id) || [] };
      }
      return i;
    });
    onUpdateItems(newItems);
  };

  const saveEditPrefPrice = (itemId: string) => {
    if (editingPrefPrice === '' || Number(editingPrefPrice) <= 0) return;
    const newItems = items.map(i => {
      if (i.id === itemId) {
        const otherPrefs = i.preferentialPrices?.filter(p => p.clientId !== client.id) || [];
        return { ...i, preferentialPrices: [...otherPrefs, { clientId: client.id, price: Number(editingPrefPrice) }] };
      }
      return i;
    });
    onUpdateItems(newItems);
    setEditingPrefItemId(null);
    setEditingPrefPrice('');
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

  const visiblePrefPrices = useMemo(() => {
    const words = normalize(prefFilter.trim()).split(/\s+/).filter(Boolean);
    if (words.length === 0) return clientPreferentialPrices;
    return clientPreferentialPrices.filter(({ item }) => {
      const t = normalize(item.name);
      return words.every(w => t.includes(w));
    });
  }, [clientPreferentialPrices, prefFilter]);

  const pointsStats = useMemo(() => {
    const earned = pointTransactions.filter(t => t.points > 0).reduce((s, t) => s + t.points, 0);
    const redemptions = pointTransactions.filter(t => t.points < 0);
    const redeemedPts = redemptions.reduce((s, t) => s - t.points, 0);
    const redeemedLek = redemptions.reduce((s, t) => s + (t.valueInLek || 0), 0);
    return { earned, redemptions, redeemedPts, redeemedLek };
  }, [pointTransactions]);

  const profileDirty =
    profileForm.code !== (client.code || '') ||
    profileForm.name !== client.name ||
    profileForm.city !== (client.city || '') ||
    profileForm.phone !== (client.phone || '') ||
    profileForm.email !== (client.email || '') ||
    profileForm.address !== (client.address || '');

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileDirty) return;
    if (!profileForm.name.trim() || (client.code && !profileForm.code.trim())) {
      setProfileError(!profileForm.name.trim() ? 'Emri i klientit nuk mund të jetë bosh.' : 'Kodi i klientit nuk mund të jetë bosh.');
      return;
    }
    onUpdateClient({ ...client, ...profileForm, code: profileForm.code.trim() || undefined });
    setProfileForm(f => ({ ...f, code: f.code.trim() }));
    setProfileError('');
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2000);
  };

  const pointsNum = Number(pointsInput) || 0;
  const pointsRateNum = Number(pointsLekRate) || 0;
  const pointsTooMany = pointsAction === 'redeem' && pointsNum > currentPoints;
  const pointsInvalid = !pointsInput || pointsNum <= 0 || pointsTooMany;

  const fmtRate = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const tabs: { id: 'overview' | 'prices' | 'points' | 'profile'; label: string }[] = [
    { id: 'overview', label: 'ANALITIKA' },
    { id: 'prices', label: 'ÇMIMET' },
    { id: 'points', label: 'PIKAT' },
    { id: 'profile', label: 'PROFILI' },
  ];

  const fWords = normalize(itemFilter.trim()).split(/\s+/).filter(Boolean);
  const matchItem = (name: string) => fWords.every(w => normalize(name).includes(w));
  const visibleInvoices = fWords.length > 0
    ? filteredInvoices.filter(inv => inv.items.some(it => matchItem(it.name)))
    : filteredInvoices;

  const prefDiscount = (std: number, pref: number) => (std > 0 && pref < std ? `-${Math.round((1 - pref / std) * 100)}%` : '');

  return (
    <div className="cp-wrap">
      <header className="cp-header">
        <div className="cp-header-in">
          <div className="cp-header-row">
            <button type="button" className="cp-btn-back" onClick={onClose}>
              <ArrowLeft size={16} strokeWidth={1.8} /> MBRAPA
            </button>
            <div className="cp-ident">
              <button type="button" className="cp-avatar" onClick={() => photoInputRef.current?.click()} title="Ngarko foto" aria-label="Ngarko foto">
                {client.photo ? <img src={client.photo} alt={client.name} /> : <Landmark size={24} strokeWidth={1.5} />}
              </button>
              <input ref={photoInputRef} type="file" accept="image/*" className="hidden" style={{ display: 'none' }} onChange={handlePhotoUpload} />
              <div className="cp-ident-text">
                <div className="cp-name-row">
                  <h1 className="cp-name">{client.name}</h1>
                  {client.code && <span className="cp-code-pill">{client.code}</span>}
                </div>
                <div className="cp-contact">
                  {client.city && <span><MapPin size={14} strokeWidth={1.8} />{client.city}</span>}
                  {client.phone && <span><Phone size={14} strokeWidth={1.8} />{client.phone}</span>}
                </div>
              </div>
            </div>
            <div className="cp-header-actions">
              <button type="button" className="cp-btn-new" onClick={() => onNewInvoice(client)}>
                <Plus size={16} strokeWidth={1.8} /> FATURË E RE
              </button>
              <button type="button" className="cp-btn-close" onClick={onClose} aria-label="Mbyll profilin">
                <X size={18} strokeWidth={1.4} />
              </button>
            </div>
          </div>
          <nav className="cp-tabs" aria-label="Seksionet e profilit">
            {tabs.map(t => (
              <button key={t.id} type="button" className="cp-tab" aria-pressed={activeTab === t.id} onClick={() => setActiveTab(t.id)}>
                {t.id === 'points' && <Star size={14} strokeWidth={1.8} color="#8A5A07" />}
                {t.label}
                {t.id === 'points' && currentPoints > 0 && <span className="cp-tab-pill">{currentPoints}</span>}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="cp-scroll" ref={scrollRef}>
        {activeTab === 'overview' ? (
          <main className="cp-main">
            <div className="cp-filter-row">
              <h2 className="cp-h3" style={{ margin: 0 }}>
                <BarChart3 size={18} strokeWidth={1.8} color="#CB2030" /> FILTRIMI I ANALIZËS: {getPeriodLabel().toUpperCase()}
              </h2>
              <div className="cp-seg" role="group" aria-label="Periudha">
                {['all', 'today', 'day', 'month', 'year'].map(m => (
                  <button key={m} type="button" aria-pressed={filterMode === m} onClick={() => setFilterMode(m as any)}>
                    {m === 'all' ? 'GJITHË KOHËS' : m === 'today' ? 'SOT' : m === 'day' ? 'DATA' : m === 'month' ? 'MUAJI' : 'VITI'}
                  </button>
                ))}
              </div>
            </div>

            <section className="cp-cards">
              <div className="cp-card">
                <span className="cp-label"><FileText size={16} strokeWidth={1.8} /> FATURUAR NË PERIUDHË</span>
                <span className="cp-num-row"><span className="cp-num">{periodStats.spent.toLocaleString()}</span><span className="cp-unit">L</span></span>
              </div>
              <div className="cp-card green">
                <span className="cp-label"><TrendingUp size={16} strokeWidth={1.8} /> FITIMI NETO NGA KY KLIENT</span>
                <span className="cp-num-row"><span className="cp-num">{itemSummary.reduce((s, x) => s + x.totalProfit, 0).toLocaleString()}</span><span className="cp-unit">L</span></span>
              </div>
              <div className="cp-card dark">
                <span className="cp-label"><Wallet size={16} strokeWidth={1.8} /> DETYRIMI GLOBAL MBETUR</span>
                <span className="cp-num-row"><span className="cp-num">{(globalStats.balance - (Number(receipt) || 0)).toLocaleString()}</span><span className="cp-unit">L</span></span>
              </div>
              <form className="cp-card" onSubmit={submitReceipt}>
                <div className="cp-loyal-top">
                  <span className="cp-label">ARKËTIM</span>
                  <Wallet size={16} strokeWidth={1.7} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <input className="cp-receipt" type="date" max="9999-12-31" aria-label="Data e arkëtimit" value={receiptDate} onChange={e => setReceiptDate(e.target.value)} />
                  {/* Shfaqet me presje mijëshe, ruhet si numër i pastër */}
                  <input className="cp-receipt" type="text" inputMode="decimal" aria-label="Shuma e arkëtimit" placeholder="Shuma (L)"
                    value={receipt.replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ',')}
                    onChange={e => {
                      const [whole, ...rest] = e.target.value.replace(/[^\d.]/g, '').split('.');
                      setReceipt(rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole);
                      setReceiptMsg('');
                    }} />
                  <button type="submit" className="cp-receipt-btn" disabled={!(Number(receipt) > 0) || !receiptDate || globalStats.balance <= 0}>REGJISTRO ARKËTIMIN</button>
                  {receiptMsg && <span className="cp-label" role="status" style={{ letterSpacing: '0.04em' }}>{receiptMsg}</span>}
                </div>
              </form>
            </section>

            <section className="cp-split">
              <div className="cp-panel cp-split-main">
                <div className="cp-panel-head">
                  <h3 className="cp-h3"><Package size={18} strokeWidth={1.7} /> ANALIZA E ARTIKUJVE TË BLERË</h3>
                  <span className="cp-hint">Kliko kolonën për të renditur</span>
                </div>
                <div className="cp-search-wrap">
                  <label className="cp-search">
                    <Search size={16} strokeWidth={1.8} color="#6E6764" />
                    <input type="text" aria-label="Kërko artikull" value={itemFilter} onChange={e => setItemFilter(e.target.value)} placeholder="Kërko artikull..." />
                    {itemFilter && (
                      <button type="button" className="cp-search-clear" onClick={() => setItemFilter('')} aria-label="Pastro kërkimin"><X size={14} /></button>
                    )}
                  </label>
                </div>
                <div className="cp-table-scroll">
                  <table className="cp-table" style={{ minWidth: 600 }}>
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: '38%' }}>ARTIKULLI</th>
                        {(['qty', 'price', 'value', 'profit'] as const).map(col => {
                          const labels: Record<string, string> = { qty: 'SASIA', price: 'ÇMIMI MES.', value: 'VLERA TOTALE', profit: 'FITIMI NETO' };
                          const active = itemSortBy === col;
                          return (
                            <th key={col} scope="col" className="r" aria-sort={active ? (itemSortDir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                              <button type="button" className="cp-sort" aria-pressed={active}
                                onClick={() => { if (active) setItemSortDir(d => d === 'desc' ? 'asc' : 'desc'); else { setItemSortBy(col); setItemSortDir('desc'); } }}>
                                {labels[col]} {active ? (itemSortDir === 'desc' ? '↓' : '↑') : <span className="idle">↕</span>}
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {itemSummary.map((r, i) => (
                        <tr key={i}>
                          <th scope="row">{r.name}</th>
                          <td>{r.totalQty.toLocaleString()}</td>
                          <td style={{ color: '#6E6764' }}>{r.avgPrice.toLocaleString()} L</td>
                          <td style={{ fontWeight: 600 }}>{r.totalValue.toLocaleString()} L</td>
                          <td className="cp-pos">+{r.totalProfit.toLocaleString()} L</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {itemSummary.length === 0 && <div className="cp-empty">Asnjë blerje në këtë periudhë</div>}
                </div>
              </div>

              <aside className="cp-panel cp-split-side">
                <div className="cp-panel-head">
                  <h3 className="cp-h3"><History size={18} strokeWidth={1.7} /> HISTORIA E FATURIMIT</h3>
                </div>
                {itemFilter.trim() && (
                  <div className="cp-tag-filter">
                    <Search size={12} /> FATURA ME: {itemFilter.trim().toUpperCase()}
                    <button type="button" onClick={() => setItemFilter('')} aria-label="Pastro filtrin"><X size={14} /></button>
                  </div>
                )}
                {visibleInvoices.length > 0 ? (
                  <ul className="cp-inv-list">
                    {visibleInvoices.map(inv => {
                      const matchedItems = fWords.length > 0 ? inv.items.filter(it => matchItem(it.name)) : [];
                      return (
                        <li key={inv.id}>
                          <button type="button" className="cp-inv" aria-label={`Hap faturën #${inv.invoiceNumber}`} onClick={() => onViewInvoice(inv)}>
                            <span className="cp-inv-body">
                              <span className="cp-inv-top">
                                <span className="cp-inv-nr">#{inv.invoiceNumber}</span>
                                <span className={`cp-status${inv.status === 'E paguar' ? '' : ' open'}`}>{inv.status}</span>
                              </span>
                              <span className="cp-inv-meta">
                                <span className="cp-inv-date">{formatDateDisplay(inv.date.split('T')[0])}</span>
                                <span className="cp-inv-total">{inv.total.toLocaleString()} L</span>
                              </span>
                              {matchedItems.length > 0 && (
                                <span className="cp-inv-items">
                                  {matchedItems.map((it, i) => <span key={i}>{it.name} · {it.quantity} copë</span>)}
                                </span>
                              )}
                            </span>
                            <ChevronRight size={18} strokeWidth={1.8} color="#6E6764" style={{ flex: 'none' }} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="cp-empty">Asnjë faturë e gjetur</div>
                )}
              </aside>
            </section>
          </main>
        ) : activeTab === 'prices' ? (
          <main className="cp-main">
            <section className="cp-hero">
              <div className="cp-hero-main">
                <h2>KONFIGURIMI I ÇMIMEVE PREFERENCIALE</h2>
                <p>Këtu mund t'i caktoni çmime preferenciale këtij klienti për artikuj specifikë. Këto çmime do të aplikohen automatikisht në çdo faturë të re që gjeneroni për <b>{client.name}</b>.</p>
                <div className="cp-hero-search">
                  <label className="cp-search">
                    <Search size={18} strokeWidth={1.8} color="#6E6764" />
                    <input ref={itemSearchRef} type="text" aria-label="Kërko artikullin nga katalogu" placeholder="KËRKO ARTIKULLIN NGA KATALOGU..." value={itemSearchQuery} onChange={e => setItemSearchQuery(e.target.value)} />
                  </label>
                  {filteredItems.length > 0 && itemDropdownPos && (
                    <div className="cp-dropdown" style={{ top: itemDropdownPos.top, left: itemDropdownPos.left, width: itemDropdownPos.width }}>
                      {filteredItems.map(i => (
                        <button type="button" key={i.id} onClick={() => { setSelectedItemForPref(i); setItemSearchQuery(''); }}>
                          <span className="cp-dd-name"><Box size={16} strokeWidth={1.6} color="#6E6764" />{i.name}</span>
                          <span className="cp-dd-std">Standard: {i.price.toLocaleString()} L</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {selectedItemForPref && (
                  <div className="cp-select-row">
                    <div className="cp-select-name">
                      <span>{selectedItemForPref.name}</span>
                      <small>Std: {selectedItemForPref.price.toLocaleString()} L</small>
                    </div>
                    <input type="number" placeholder="Lek" aria-label="Çmimi preferencial" className="cp-price-input" value={prefPrice} onChange={e => setPrefPrice(e.target.value === '' ? '' : parseFloat(e.target.value))} />
                    <button type="button" className="cp-btn-add" onClick={addOrUpdatePrefPrice} aria-label="Shto çmimin preferencial"><Plus size={22} strokeWidth={2} /></button>
                  </div>
                )}
              </div>
              <Tag className="cp-hero-icon" size={96} strokeWidth={1} color="#ECE7E0" aria-hidden="true" />
            </section>

            <section className="cp-panel">
              <div className="cp-panel-head">
                <h3 className="cp-h3"><Star size={18} strokeWidth={1.7} /> LISTA E ÇMIMEVE TË CAKTUARA</h3>
                <span className="cp-count-pill">{clientPreferentialPrices.length} ARTIKUJ</span>
              </div>
              <div className="cp-prices-search">
                <label className="cp-search">
                  <Search size={18} strokeWidth={1.8} color="#6E6764" />
                  <input type="text" aria-label="Kërko te artikujt e regjistruar" placeholder="Kërko te artikujt e regjistruar..." value={prefFilter} onChange={e => setPrefFilter(e.target.value)} />
                  {prefFilter && (
                    <button type="button" className="cp-search-clear" onClick={() => setPrefFilter('')} aria-label="Pastro kërkimin"><X size={14} /></button>
                  )}
                </label>
              </div>
              <div className="cp-table-scroll">
                <table className="cp-table" style={{ minWidth: 600 }}>
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: '42%' }}>ARTIKULLI</th>
                      <th scope="col" className="r" style={{ width: '19%' }}>ÇMIMI STANDARD</th>
                      <th scope="col" className="r" style={{ width: '25%' }}>ÇMIMI PREFERENCIAL</th>
                      <th scope="col" className="r" style={{ width: '14%' }}>VEPRIME</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePrefPrices.map(({ item, price }) => {
                      const editing = editingPrefItemId === item.id;
                      const shown = editing ? Number(editingPrefPrice) || 0 : price;
                      return (
                        <tr key={item.id}>
                          <th scope="row">{item.name}</th>
                          <td style={{ color: '#6E6764' }}>{item.price.toLocaleString()} L</td>
                          <td style={{ padding: '14px 0 14px 8px' }}>
                            <div className="cp-pref-cell">
                              <span className="cp-pct">{prefDiscount(item.price, shown)}</span>
                              <label className={`cp-pref-box${editing ? ' editing' : ''}`}>
                                {editing ? (
                                  <input
                                    key="edit"
                                    type="number"
                                    aria-label={`Çmimi preferencial për ${item.name}`}
                                    value={editingPrefPrice}
                                    onChange={e => setEditingPrefPrice(e.target.value === '' ? '' : Number(e.target.value))}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter' || e.key === 'Escape') {
                                        e.preventDefault();
                                        if (editingPrefPrice === '' || Number(editingPrefPrice) <= 0) { setEditingPrefItemId(null); setEditingPrefPrice(''); }
                                        else saveEditPrefPrice(item.id);
                                      }
                                    }}
                                    autoFocus
                                    onFocus={e => e.target.select()}
                                  />
                                ) : (
                                  <input key="view" type="text" inputMode="decimal" aria-label={`Çmimi preferencial për ${item.name}`} value={price.toLocaleString()} readOnly tabIndex={-1} />
                                )}
                                <span>L</span>
                              </label>
                            </div>
                          </td>
                          <td className="cp-actions-cell">
                            {editing ? (
                              <>
                                <button type="button" className="cp-icon-btn ok" onClick={() => saveEditPrefPrice(item.id)} aria-label={`Ruaj çmimin për ${item.name}`}><Check size={18} strokeWidth={1.8} /></button>
                                <button type="button" className="cp-icon-btn" onClick={() => { setEditingPrefItemId(null); setEditingPrefPrice(''); }} aria-label="Anulo ndryshimin"><X size={18} strokeWidth={1.6} /></button>
                              </>
                            ) : (
                              <button type="button" className="cp-icon-btn" onClick={() => { setEditingPrefItemId(item.id); setEditingPrefPrice(price); }} aria-label={`Ndrysho çmimin për ${item.name}`}><Pencil size={18} strokeWidth={1.6} /></button>
                            )}
                            <button type="button" className="cp-icon-btn del" onClick={() => removePrefPrice(item.id)} aria-label={`Hiq çmimin preferencial për ${item.name}`}><Trash2 size={18} strokeWidth={1.6} /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {clientPreferentialPrices.length === 0 && <div className="cp-empty">Nuk keni caktuar asnjë çmim preferencial ende për këtë klient.</div>}
                {clientPreferentialPrices.length > 0 && visiblePrefPrices.length === 0 && <div className="cp-empty">Asnjë artikull i regjistruar nuk përputhet me kërkimin.</div>}
              </div>
            </section>
          </main>
        ) : activeTab === 'points' ? (
          <main className="cp-main narrow">
            <section className="cp-points-hero" aria-label="Gjendja e pikëve">
              <div className="cp-points-top">
                <div>
                  <span className="cp-label"><Star size={16} fill="#D9A93F" strokeWidth={0} /> GJENDJA E PIKËVE</span>
                  <span className="cp-points-num-row" aria-live="polite">
                    <span className="cp-points-num">{currentPoints.toLocaleString()}</span>
                    <span className="cp-points-unit">PIKË TË DISPONUESHME</span>
                  </span>
                </div>
                <Star size={56} strokeWidth={1} color="#3A3533" style={{ flex: 'none' }} aria-hidden="true" />
              </div>
              <div className="cp-points-totals">
                <div>
                  <span className="cp-label">GRUMBULLUAR GJITHSEJ</span>
                  <span className="v gold">{pointsStats.earned.toLocaleString()} <small>pikë</small></span>
                </div>
                <div>
                  <span className="cp-label">SHLYER GJITHSEJ</span>
                  <span className="v">{pointsStats.redeemedPts.toLocaleString()} <small>pikë · {pointsStats.redeemedLek.toLocaleString()} L</small></span>
                </div>
              </div>
            </section>

            <section className="cp-panel">
              <div className="cp-action-tabs" role="group" aria-label="Veprimi">
                <button type="button" className="add" aria-pressed={pointsAction === 'add'} onClick={() => setPointsAction('add')}><Plus size={16} strokeWidth={1.6} /> SHTO PIKË</button>
                <button type="button" className="redeem" aria-pressed={pointsAction === 'redeem'} onClick={() => setPointsAction('redeem')}><Minus size={16} strokeWidth={1.6} /> SHLYEJ PIKË</button>
              </div>
              <form className="cp-form" onSubmit={e => { e.preventDefault(); if (!pointsInvalid) handlePointsSubmit(); }}>
                <div className="cp-form-row">
                  <label className="cp-field">
                    <span className="lab">NUMRI I PIKËVE</span>
                    <input className="cp-input" type="number" min={1} max={pointsAction === 'redeem' ? currentPoints : undefined} placeholder="0" value={pointsInput}
                      onChange={e => setPointsInput(e.target.value === '' ? '' : Number(e.target.value))} />
                  </label>
                  {pointsAction === 'redeem' && (
                    <label className="cp-field">
                      <span className="lab">1 PIKË = ? LEK</span>
                      <input className="cp-input" type="number" min={1} placeholder="1" value={pointsLekRate}
                        onChange={e => setPointsLekRate(e.target.value === '' ? '' : Number(e.target.value))} />
                    </label>
                  )}
                </div>
                <label className="cp-field full">
                  <span className="lab">PËRSHKRIMI (OPSIONAL)</span>
                  <input className="cp-input" type="text" placeholder={pointsAction === 'add' ? 'p.sh. Blerje e madhe' : 'p.sh. Zbritje - Fatura #5507'} value={pointsDesc} onChange={e => setPointsDesc(e.target.value)} />
                </label>
                <p className={`cp-result ${pointsTooMany ? 'err' : pointsNum > 0 ? 'ok' : ''}`} aria-live="polite">
                  {pointsTooMany
                    ? `⚠ Pikë të pamjaftueshme! Maksimumi: ${currentPoints.toLocaleString()} pikë.`
                    : pointsNum > 0 && pointsAction === 'add'
                      ? `Gjendja pas shtimit: ${(currentPoints + pointsNum).toLocaleString()} pikë`
                      : pointsNum > 0 && pointsAction === 'redeem'
                        ? `${pointsRateNum > 0 ? `= ${(pointsNum * pointsRateNum).toLocaleString()} LEK zbritje · ` : ''}Gjendja pas shlyerjes: ${(currentPoints - pointsNum).toLocaleString()} pikë`
                        : ''}
                </p>
                <button type="submit" className={`cp-btn-primary ${pointsSaved ? 'green' : pointsAction === 'add' ? 'green' : 'red'}`} disabled={pointsInvalid}>
                  {pointsSaved ? <><CheckCircle2 size={18} strokeWidth={1.8} /> U RUAJT!</> : pointsAction === 'add' ? <><Plus size={16} strokeWidth={1.6} /> SHTO PIKËT</> : <><Minus size={16} strokeWidth={1.6} /> SHLYEJ PIKËT</>}
                </button>
              </form>
            </section>

            <section className="cp-panel">
              <div className="cp-panel-head">
                <h3 className="cp-h3"><History size={18} strokeWidth={1.7} /> HISTORIKU I SHLYERJEVE</h3>
                <span className="cp-count-pill">{pointsStats.redemptions.length} SHLYERJE</span>
              </div>
              {pointsStats.redemptions.length > 0 ? (
                <div className="cp-table-scroll">
                  <table className="cp-table" style={{ minWidth: 560 }}>
                    <thead>
                      <tr>
                        <th scope="col" style={{ width: '17%' }}>DATA</th>
                        <th scope="col" style={{ width: '43%' }}>PËRSHKRIMI</th>
                        <th scope="col" className="r" style={{ width: '18%' }}>PIKË</th>
                        <th scope="col" className="r" style={{ width: '22%' }}>VLERA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pointsStats.redemptions.map(tx => (
                        <tr key={tx.id}>
                          <td className="date">{formatDateDisplay(tx.date)}</td>
                          <th scope="row" className="desc">{tx.description}</th>
                          <td className="cp-neg">{tx.points}</td>
                          <td>
                            {tx.valueInLek ? (
                              <span className="cp-pts-val">
                                <span style={{ fontWeight: 600 }}>{tx.valueInLek.toLocaleString()} L</span>
                                <small>1 pikë = {fmtRate(tx.valueInLek / Math.abs(tx.points))} L</small>
                              </span>
                            ) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="cp-empty">Asnjë shlyerje pikësh</div>
              )}
            </section>

            {pointTransactions.length > 0 && (
              <section className="cp-panel">
                <div className="cp-panel-head">
                  <h3 className="cp-h3"><History size={18} strokeWidth={1.7} /> HISTORIKU I PIKËVE</h3>
                  <span className="cp-count-pill">{pointTransactions.length} TRANSAKSIONE</span>
                </div>
                <div className="cp-table-scroll">
                  <table className="cp-table" style={{ minWidth: 560 }}>
                    <thead>
                      <tr>
                        <th scope="col">DATA</th>
                        <th scope="col">PËRSHKRIMI</th>
                        <th scope="col" className="r">PIKË</th>
                        <th scope="col" className="r">VLERA LEK</th>
                        <th scope="col" className="r">MBETJA</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pointTransactions.map(tx => (
                        <tr key={tx.id}>
                          <td className="date">{formatDateDisplay(tx.date)}</td>
                          <th scope="row" className="desc">{tx.description}</th>
                          <td className={tx.points > 0 ? 'cp-pos' : 'cp-neg'}>{tx.points > 0 ? '+' : ''}{tx.points}</td>
                          <td style={{ color: '#6E6764' }}>{tx.valueInLek ? `${tx.valueInLek.toLocaleString()} L` : '—'}</td>
                          <td style={{ fontWeight: 600, color: '#8A5A07' }}>{tx.balance.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </main>
        ) : activeTab === 'profile' ? (
          <main className="cp-main narrow">
            <form className="cp-form-panel" onSubmit={handleProfileSubmit} noValidate>
              <h2 className="cp-form-title"><UserCircle2 size={18} strokeWidth={1.7} color="#CB2030" /> TË DHËNAT E KLIENTIT</h2>
              <div className="cp-form-body">
                <div className="cp-photo-row">
                  <button type="button" className="cp-photo-btn" onClick={() => photoInputRef.current?.click()} aria-label="Ndrysho foton e klientit">
                    {client.photo ? <img src={client.photo} alt={client.name} /> : <UserCircle2 size={34} strokeWidth={1.3} />}
                  </button>
                  <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span className="cp-photo-name">{client.name}</span>
                    <span className="cp-photo-sub">Kliko foton për të ndërruar</span>
                  </div>
                </div>

                <label className="cp-field">
                  <span className="lab cp-field-label-ink"><span className="cp-code-dot" />KODI I KLIENTIT</span>
                  <input className="cp-input code" type="text" placeholder="p.sh. KL001" value={profileForm.code} aria-describedby="cp-kodi-info"
                    onChange={e => { setProfileForm(f => ({ ...f, code: e.target.value.toUpperCase() })); setProfileError(''); }} />
                  <span id="cp-kodi-info" className="cp-help">Kodi lidh klientin me historikun e faturave në mënyrë unike.</span>
                </label>

                <label className="cp-field full">
                  <span className="lab">EMRI I PLOTË</span>
                  <input className="cp-input" type="text" value={profileForm.name} onChange={e => { setProfileForm(f => ({ ...f, name: e.target.value })); setProfileError(''); }} />
                </label>

                <div className="cp-form-row">
                  <label className="cp-field" style={{ flexBasis: 240 }}>
                    <span className="lab"><Phone size={14} strokeWidth={1.8} /> TELEFONI</span>
                    <input className="cp-input" type="tel" value={profileForm.phone} onChange={e => setProfileForm(f => ({ ...f, phone: e.target.value }))} />
                  </label>
                  <label className="cp-field" style={{ flexBasis: 240 }}>
                    <span className="lab"><MapPin size={14} strokeWidth={1.8} /> QYTETI</span>
                    <input className="cp-input" type="text" value={profileForm.city} onChange={e => setProfileForm(f => ({ ...f, city: e.target.value }))} />
                  </label>
                </div>

                <label className="cp-field full">
                  <span className="lab"><Mail size={14} strokeWidth={1.8} /> EMAIL</span>
                  <input className="cp-input" type="email" placeholder="p.sh. klienti@email.com" value={profileForm.email} onChange={e => setProfileForm(f => ({ ...f, email: e.target.value }))} />
                </label>

                <label className="cp-field full">
                  <span className="lab"><Home size={14} strokeWidth={1.8} /> ADRESA</span>
                  <textarea className="cp-textarea" rows={2} value={profileForm.address} onChange={e => setProfileForm(f => ({ ...f, address: e.target.value }))} />
                </label>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <button type="submit" className="cp-btn-primary" disabled={!profileDirty}>
                    <CheckCircle2 size={19} strokeWidth={1.8} /> RUAJ NDRYSHIMET
                  </button>
                  <p className={`cp-result${profileError ? ' err' : profileDirty ? ' warn' : profileSaved ? ' ok' : ''}`} style={{ textAlign: 'center' }} aria-live="polite">
                    {profileError || (profileDirty ? 'Ke ndryshime të paruajtura' : profileSaved ? 'Ndryshimet u ruajtën' : '')}
                  </p>
                </div>
              </div>
            </form>
          </main>
        ) : null}
      </div>
    </div>
  );
};

export default ClientProfile;
