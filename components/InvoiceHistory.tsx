
import { getInvoicePayments } from '../utils/payments';
import React, { useState, useMemo, useEffect } from 'react';
import { Invoice, Client, Item } from '../types';
import { Search, Undo2, Redo2, Trash2, Eye, Edit3, Filter, MapPin, CheckCircle2, Calculator, Calendar } from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import MonthPicker from './MonthPicker';
import { BarChart2, ArrowLeft as BackIcon } from 'lucide-react';
import { normalize } from '../utils/storage';
import './ClientProfile.css';
import './PageUI.css';
import './InvoiceHistory.css';

interface Props {
  invoices: Invoice[];
  clients: Client[];
  items: Item[];
  onDelete: (id: string) => void;
  onPreview: (invoice: Invoice) => void;
  onEdit: (invoice: Invoice) => void;
  onUpdateStatus?: (id: string, status: Invoice['status']) => void;
  onSelectClient: (inv: Invoice) => void;
  onRemoveReceipt?: (id: string, index: number) => void;
  undoLabel?: string;
  onUndo?: () => void;
  redoLabel?: string;
  onRedo?: () => void;
  initialStatusFilter?: string;
}

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
};

const InvoiceHistory: React.FC<Props> = ({ invoices, clients, items, onDelete, onPreview, onEdit, onUpdateStatus, onSelectClient, initialStatusFilter, undoLabel, onUndo, redoLabel, onRedo, onRemoveReceipt }) => {
  const [cancelRec, setCancelRec] = useState<{ id: string; index: number; amount: number; name: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [visibleCount, setVisibleCount] = useState(30);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    setReady(false);
    setVisibleCount(30);
    let id2: number;
    const id = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => setReady(true)); });
    return () => { cancelAnimationFrame(id); cancelAnimationFrame(id2); };
  }, [invoices.length]);

  const [showReport, setShowReport] = useState(false);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter || 'all');
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'day' | 'month' | 'year'>('all');
  const [selectedDay, setSelectedDay] = useState(new Date().toLocaleDateString('en-CA'));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());

  const todayStr = new Date().toLocaleDateString('en-CA');
  const isDailyMode = filterMode === 'today' || filterMode === 'day';
  const activeDayStr = filterMode === 'today' ? todayStr : selectedDay;

  const clientMap = useMemo(() => {
    const m: Record<string, Client> = {};
    clients.forEach(c => { m[c.id] = c; });
    return m;
  }, [clients]);

  const availableCities = useMemo(() => {
    const cities = new Set<string>();
    invoices.forEach(inv => {
      const city = inv.clientCity || clientMap[inv.clientId]?.city;
      if (city?.trim()) cities.add(city.trim());
    });
    return Array.from(cities).sort();
  }, [invoices, clientMap]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
    invoices.forEach(inv => { if (inv.date) years.add(inv.date.slice(0, 4)); });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  // Çelës unik për klient: ID reale ose emër+qytet për ato manuale
  const getClientKey = (inv: Invoice): string => {
    if (inv.clientCode) return `code|${inv.clientCode}`;
    if (inv.clientId && inv.clientId !== 'manual') return inv.clientId;
    return `manual|${normalize(inv.clientName.trim())}|${normalize((inv.clientCity || '').trim())}`;
  };

  // Gjendja finale e çdo klienti nga fatura e tyre e fundit
  const clientDebtMap = useMemo(() => {
    const map: Record<string, {
      balance: number; currency: 'Lek' | 'EUR';
      latestId: string; latestPaid: boolean; latestPaymentDate: string;
    }> = {};
    const byClient: Record<string, Invoice[]> = {};
    invoices.forEach(inv => {
      if (inv.status === 'Anuluar') return;
      const key = getClientKey(inv);
      if (!byClient[key]) byClient[key] = [];
      byClient[key].push(inv);
    });
    Object.entries(byClient).forEach(([key, invs]) => {
      const latest = invs.reduce((a, b) => a.date > b.date ? a : b);
      map[key] = {
        balance: (latest.subtotal + (latest.previousBalance || 0)) - (latest.amountPaid || 0) - (latest.pointsValue || 0),
        currency: latest.currency,
        latestId: latest.id,
        latestPaid: latest.status === 'E paguar',
        latestPaymentDate: (latest.paymentDate || latest.date).slice(0, 10),
      };
    });
    return map;
  }, [invoices]);

  // Faturë e absorbuar = Pa paguar dhe nuk është fatura e fundit
  // 'pasuar' = debija u bart, fatura e fundit ende pa paguar
  // 'paguar' = debija u shlye nëpërmjet faturës së fundit
  const getAbsorbedStatus = (inv: Invoice): 'none' | 'pasuar' | 'paguar' => {
    if (inv.status !== 'Pa paguar') return 'none';
    const cd = clientDebtMap[getClientKey(inv)];
    if (!cd || inv.id === cd.latestId) return 'none';
    return cd.latestPaid ? 'paguar' : 'pasuar';
  };

  // Funksion ndihmës për filtrin kohor ditor (i njëjti për filteredInvoices dhe totals)
  const matchesDailyFilter = (inv: Invoice, activeDay: string): boolean => {
    const invDate = inv.date.slice(0, 10);
    const payDate = inv.paymentDate || null;
    const paidThatDay = getInvoicePayments(inv).some(p => !p.manual && p.date === activeDay);
    const cd = clientDebtMap[getClientKey(inv)];
    const isLatest = cd?.latestId === inv.id;
    const isAbsorbedInv = inv.status === 'Pa paguar' && cd && inv.id !== cd.latestId;
    return (
      invDate === activeDay
      || (payDate === activeDay)
      || paidThatDay
      || (isLatest && cd.latestPaid && cd.latestPaymentDate === activeDay && invDate !== activeDay)
      || (isAbsorbedInv && cd.latestPaid && cd.latestPaymentDate === activeDay)
    );
  };

  const filteredInvoices = useMemo(() => {
    const searchNorm = normalize(search);
    const searchNumNorm = normalize(search.replace(/^#/, ''));
    const searchWords = searchNorm.split(/\s+/).filter(Boolean);
    return invoices.filter(inv => {
      const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
      const client = clientMap[inv.clientId];
      // Prioritet: qyteti i ruajtur në faturë, pastaj qyteti aktual i klientit
      const invCity = inv.clientCity || client?.city || '';
      const matchesCity = cityFilter === 'all' || invCity.trim() === cityFilter;
      const clientHaystack = normalize(inv.clientName) + ' ' + normalize(invCity);
      const matchesSearch = !searchNorm ||
        normalize(inv.invoiceNumber).includes(searchNumNorm) ||
        searchWords.every(w => clientHaystack.includes(w)) ||
        inv.items.some(item => normalize(item.name).includes(searchNorm));

      let matchesTime = true;
      if (filterMode === 'today' || filterMode === 'day') {
        matchesTime = matchesDailyFilter(inv, activeDayStr);
      } else if (filterMode === 'month') {
        const payMonth = inv.paymentDate ? inv.paymentDate.slice(0, 7) : null;
        matchesTime = inv.date.slice(0, 7) === selectedMonth || payMonth === selectedMonth;
      } else if (filterMode === 'year') {
        const payYear = inv.paymentDate ? inv.paymentDate.slice(0, 4) : null;
        matchesTime = inv.date.slice(0, 4) === selectedYear || payYear === selectedYear;
      }

      return matchesStatus && matchesSearch && matchesTime && matchesCity;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [invoices, clientMap, clientDebtMap, search, statusFilter, cityFilter, filterMode, activeDayStr, selectedMonth, selectedYear]);

  // Lista: faturat + arkëtimet pa faturim (rresht më vete, pa numër fature)
  const listRows = useMemo(() => {
    type Row = { key: string; sort: string; inv: Invoice; receipt?: { date: string; amount: number; index: number } };
    const rows: Row[] = filteredInvoices.map(inv => ({ key: inv.id, sort: inv.date, inv }));
    if (statusFilter === 'all') {
      const words = normalize(search).split(/\s+/).filter(Boolean);
      invoices.forEach(inv => {
        if (inv.status === 'Anuluar') return;
        const city = inv.clientCity || clientMap[inv.clientId]?.city || '';
        if (cityFilter !== 'all' && city.trim() !== cityFilter) return;
        const hay = normalize(inv.clientName) + ' ' + normalize(city);
        if (!words.every(w => hay.includes(w))) return;
        getInvoicePayments(inv).forEach((p, index) => {
          const inPeriod = filterMode === 'all' ? true :
            filterMode === 'month' ? p.date.slice(0, 7) === selectedMonth :
            filterMode === 'year' ? p.date.slice(0, 4) === selectedYear :
            p.date === activeDayStr;
          if (p.manual && inPeriod) rows.push({ key: `${inv.id}-r${index}`, sort: p.date, inv, receipt: { date: p.date, amount: p.amount, index } });
        });
      });
    }
    return rows.sort((a, b) => b.sort.localeCompare(a.sort));
  }, [filteredInvoices, invoices, clientMap, search, statusFilter, cityFilter, filterMode, activeDayStr, selectedMonth, selectedYear]);

  // Totals: Shitjet/Fitimi/Detyrimet nga filteredInvoices (respekton filtrat)
  //         Arkëtimet nga TË GJITHA faturat — pagesat mund të bëhen edhe për fatura të vjetra
  const totals = useMemo(() => {
    const getConvVal = (val: number, curr?: string) => curr === 'EUR' ? val * 100 : val;
    let totalSales = 0;
    let totalCollected = 0;
    let totalProfit = 0;
    let totalUnpaid = 0;

    // Shitjet, Fitimi, Detyrimet: nga filteredInvoices (sipas datës krijimit)
    filteredInvoices.forEach(inv => {
      const invDate = inv.date.slice(0, 10);

      const createdInPeriod =
        filterMode === 'all'   ? true :
        filterMode === 'month' ? invDate.slice(0, 7) === selectedMonth :
        filterMode === 'year'  ? invDate.slice(0, 4) === selectedYear :
        invDate === activeDayStr;

      if (createdInPeriod) {
        totalSales += getConvVal(inv.subtotal, inv.currency);
        inv.items.forEach(it => {
          const globalItem = items.find(gi => gi.id === it.itemId || gi.name === it.name);
          const purchLek = Number(globalItem?.purchasePrice || 0);
          const sellLek  = getConvVal(Number(it.price), inv.currency);
          totalProfit += (sellLek - purchLek) * Number(it.quantity);
        });
        const absorbedSt = getAbsorbedStatus(inv);
        if (absorbedSt === 'none' && inv.status === 'Pa paguar') {
          const isDailyFilter = filterMode === 'day' || filterMode === 'today';
          const debt = isDailyFilter
            ? Math.max(0, getConvVal(inv.subtotal, inv.currency) - getConvVal(inv.amountPaid || 0, inv.currency) - getConvVal(inv.pointsValue || 0, inv.currency))
            : Math.max(0, getConvVal(inv.subtotal, inv.currency) + getConvVal(inv.previousBalance || 0, inv.currency) - getConvVal(inv.amountPaid || 0, inv.currency) - getConvVal(inv.pointsValue || 0, inv.currency));
          totalUnpaid += debt;
        }
      }
    });

    // Arkëtimet: nga TË GJITHA faturat sipas datës së PAGESËS (jo datës krijimit)
    const isDailyArketim = filterMode === 'day' || filterMode === 'today';
    invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
      const invDate = inv.date.slice(0, 10);
      const payDateStr = (inv.paymentDate || inv.date).slice(0, 10);

      if (isDailyArketim) {
        // E njëjta logjikë si Dashboard: amountPaid sipas paymentDate
        getInvoicePayments(inv).forEach(p => { if (p.date === activeDayStr) totalCollected += getConvVal(p.amount, inv.currency); });
        if ((inv.pointsValue || 0) > 0 && inv.date.slice(0, 10) === activeDayStr) {
          totalCollected += getConvVal(inv.pointsValue!, inv.currency);
        }
      } else {
        if (getInvoicePayments(inv).length > 0) {
          getInvoicePayments(inv).forEach(p => {
            const pDay = p.date.slice(0, 10);
            const inPeriod = filterMode === 'all' ? true :
              filterMode === 'month' ? pDay.slice(0, 7) === selectedMonth :
              filterMode === 'year'  ? pDay.slice(0, 4) === selectedYear : false;
            if (inPeriod && p.amount > 0) totalCollected += getConvVal(p.amount, inv.currency);
          });
        } else {
          const paidInPeriod = (inv.amountPaid || 0) > 0 && (
            filterMode === 'all'   ? true :
            filterMode === 'month' ? payDateStr.slice(0, 7) === selectedMonth :
            filterMode === 'year'  ? payDateStr.slice(0, 4) === selectedYear : false
          );
          if (paidInPeriod) totalCollected += getConvVal(inv.amountPaid!, inv.currency);
        }
        if ((inv.pointsValue || 0) > 0) {
          const invDay = inv.date.slice(0, 10);
          const inPeriod = filterMode === 'all' ? true :
            filterMode === 'month' ? invDay.slice(0, 7) === selectedMonth :
            filterMode === 'year'  ? invDay.slice(0, 4) === selectedYear : false;
          if (inPeriod) totalCollected += getConvVal(inv.pointsValue!, inv.currency);
        }
      }
    });

    return { sales: totalSales, collected: totalCollected, profit: totalProfit, unpaid: totalUnpaid };
  }, [filteredInvoices, invoices, items, filterMode, activeDayStr, selectedMonth, selectedYear]);

  // ─── Filtrat e pavarur të raportit ───────────────────────────────────────────
  const [reportMode, setReportMode] = useState<'month' | 'year'>('month');
  const [reportMonth, setReportMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [reportYear,  setReportYear]  = useState(new Date().getFullYear().toString());

  const MN: Record<string,string> = {'01':'Janar','02':'Shkurt','03':'Mars','04':'Prill','05':'Maj','06':'Qershor','07':'Korrik','08':'Gusht','09':'Shtator','10':'Tetor','11':'Nëntor','12':'Dhjetor'};

  const reportRows = useMemo(() => {
    const getConv = (v: number, c?: string) => c === 'EUR' ? v * 100 : v;
    type Row = { key: string; shitje: number; arketime: number; fitimi: number };
    const map: Record<string, Row> = {};
    const ensure = (key: string) => { if (!map[key]) map[key] = { key, shitje: 0, arketime: 0, fitimi: 0 }; };

    invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
      const invDay = inv.date.slice(0, 10);
      const payDay = (inv.paymentDate || inv.date).slice(0, 10);

      // Shitje & Fitimi — sipas datës së KRIJIMIT
      const shitjeKey = reportMode === 'month' ? invDay : invDay.slice(0, 7);
      const inShitjePeriod = reportMode === 'month'
        ? invDay.slice(0, 7) === reportMonth
        : invDay.slice(0, 4) === reportYear;

      if (inShitjePeriod) {
        ensure(shitjeKey);
        map[shitjeKey].shitje += getConv(inv.subtotal, inv.currency);
        inv.items.forEach(it => {
          const gi = items.find(i => i.id === it.itemId || i.name === it.name);
          map[shitjeKey].fitimi += (getConv(Number(it.price), inv.currency) - Number(gi?.purchasePrice || 0)) * Number(it.quantity);
        });
      }

      // Arketime — sipas payments[] (delta per ditë), fallback tek amountPaid për faturat e vjetra
      if (getInvoicePayments(inv).length > 0) {
        getInvoicePayments(inv).forEach(p => {
          const pDay = p.date.slice(0, 10);
          const inPeriod = reportMode === 'month'
            ? pDay.slice(0, 7) === reportMonth
            : pDay.slice(0, 4) === reportYear;
          if (inPeriod && p.amount > 0) {
            const key = reportMode === 'month' ? pDay : pDay.slice(0, 7);
            ensure(key);
            map[key].arketime += getConv(p.amount, inv.currency);
          }
        });
      } else if ((inv.amountPaid || 0) > 0) {
        // Fallback për faturat e vjetra pa payments[]
        const arketimeKey = reportMode === 'month' ? payDay : payDay.slice(0, 7);
        const inArketimePeriod = reportMode === 'month'
          ? payDay.slice(0, 7) === reportMonth
          : payDay.slice(0, 4) === reportYear;
        if (inArketimePeriod) {
          ensure(arketimeKey);
          map[arketimeKey].arketime += getConv(inv.amountPaid!, inv.currency);
        }
      }
      // Pikat e zbritura trajtohen si arketim në datën e krijimit të faturës
      if ((inv.pointsValue || 0) > 0) {
        const pDay = inv.date.slice(0, 10);
        const inPeriod = reportMode === 'month' ? pDay.slice(0, 7) === reportMonth : pDay.slice(0, 4) === reportYear;
        if (inPeriod) {
          const key = reportMode === 'month' ? pDay : pDay.slice(0, 7);
          ensure(key);
          map[key].arketime += getConv(inv.pointsValue!, inv.currency);
        }
      }
    });

    const prefix = reportMode === 'month' ? reportMonth : reportYear;
    return Object.values(map)
      .filter(r => r.key.startsWith(prefix))
      .sort((a, b) => a.key.localeCompare(b.key));
  }, [invoices, items, reportMode, reportMonth, reportYear]);

  const fmtReportKey = (k: string) => {
    if (k.length === 7) { const [y, m] = k.split('-'); return `${MN[m] || m} ${y}`; }
    const [, m, d] = k.split('-'); return `${d} ${MN[m] || m}`;
  };

  const reportTitle = reportMode === 'month'
    ? (() => { const [y, m] = reportMonth.split('-'); return `${MN[m]} ${y}`; })()
    : `Viti ${reportYear}`;

  const getPeriodLabel = () => {
    if (filterMode === 'all') return 'Gjithë Kohës';
    if (filterMode === 'today') return `Sot, ${todayStr.split('-').reverse().join('/')}`;
    const mn: any = {'01':'Janar','02':'Shkurt','03':'Mars','04':'Prill','05':'Maj','06':'Qershor','07':'Korrik','08':'Gusht','09':'Shtator','10':'Tetor','11':'Nëntor','12':'Dhjetor'};
    if (filterMode === 'day') return `Data: ${selectedDay.split('-').reverse().join('/')}`;
    if (filterMode === 'year') return `Viti ${selectedYear}`;
    const [y, m] = selectedMonth.split('-');
    return `${mn[m]} ${y}`;
  };

  const reportSalesTotal = reportRows.reduce((s, r) => s + r.shitje, 0);
  const reportCollectedTotal = reportRows.reduce((s, r) => s + r.arketime, 0);
  const reportProfitTotal = reportRows.reduce((s, r) => s + r.fitimi, 0);
  const reportDebtTotal = Math.round(reportRows.reduce((s, r) => s + r.shitje - r.arketime, 0));

  return (
    <>
    <div className="pg-wrap ih-wrap">
      {/* Filtrat */}
      <section className="cp-panel" aria-label="Kontrolli i historikut">
        <div className="ih-panel-head">
          <h2 className="cp-h3"><Filter size={18} strokeWidth={1.7} color="#CB2030"/> KONTROLLI I HISTORIKUT</h2>
          <div className="ih-head-actions">
          <button type="button" className="ih-undo" onClick={onUndo} disabled={!undoLabel} title={undoLabel ? `Mbrapa: ${undoLabel}` : 'Nuk ka veprim për të kthyer'} aria-label="Kthe veprimin mbrapa">
              <Undo2 size={18} strokeWidth={1.8}/>
            </button>
          <button type="button" className="ih-undo" onClick={onRedo} disabled={!redoLabel} title={redoLabel ? `Përpara: ${redoLabel}` : 'Nuk ka veprim për të shkuar përpara'} aria-label="Shko përpara">
              <Redo2 size={18} strokeWidth={1.8}/>
            </button>
          <label className="pg-select">
            <MapPin size={15} strokeWidth={1.8}/>
            <select aria-label="Qyteti" className="caps" value={cityFilter} onChange={e => setCityFilter(e.target.value)}>
              <option value="all">TË GJITHA QYTETET</option>
              {availableCities.map(city => <option key={city} value={city}>{city.toUpperCase()}</option>)}
            </select>
          </label>
          </div>
        </div>
        <div className="ih-panel-body">
          <div className="ih-row between">
            <div className="cp-seg" role="group" aria-label="Periudha">
              {(['all', 'today', 'day', 'month', 'year'] as const).map(mode => (
                <button key={mode} type="button" aria-pressed={filterMode === mode} onClick={() => setFilterMode(mode)}>
                  {mode === 'all' ? 'GJITHË KOHËS' : mode === 'today' ? 'DITORE' : mode === 'day' ? 'SIPAS DITËS' : mode === 'month' ? 'MUAJI' : 'VITI'}
                </button>
              ))}
            </div>
            <div className="ih-row">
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
              <span className="ih-period"><span className="cp-label">PERIUDHA:</span><span className="v">{getPeriodLabel().toUpperCase()}</span></span>
            </div>
          </div>
          <div className="ih-row">
            <label className="cp-search ih-search">
              <Search size={16} strokeWidth={1.8} color="#6E6764"/>
              <input type="search" aria-label="Kërko në historik" placeholder="Kërko nr. fature, klient ose artikull..." value={search} onChange={e => setSearch(e.target.value)}/>
            </label>
            <label className="pg-select ih-status">
              <select aria-label="Statusi" className="caps" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="all">TË GJITHË STATUSET</option>
                <option value="E paguar">E PAGUAR</option>
                <option value="Pa paguar">PA PAGUAR</option>
                <option value="Pasuar">PASUAR</option>
              </select>
            </label>
            <button type="button" className={`ih-report${showReport ? ' back' : ''}`} onClick={() => setShowReport(r => !r)}>
              {showReport ? <><BackIcon size={16} strokeWidth={1.8}/> HISTORIKU</> : <><BarChart2 size={16} strokeWidth={1.8}/> RAPORT</>}
            </button>
          </div>
        </div>
      </section>

      {/* Shiriti i përmbledhjes */}
      {(() => {
        const display = showReport ? { sales: reportSalesTotal, collected: reportCollectedTotal, profit: reportProfitTotal } : totals;
        const label   = showReport ? reportTitle : getPeriodLabel();
        const count   = showReport ? `${reportRows.length} periudha` : `${filteredInvoices.length} faturime${cityFilter !== 'all' ? ` · ${cityFilter}` : ''}`;
        return (
          <section className="ih-summary" aria-label="Përmbledhja e periudhës">
            <div className="ih-summary-id">
              <span className="ic"><Calculator size={20} strokeWidth={1.5}/></span>
              <span className="tx"><span className="a">{label.toUpperCase()}</span><span className="b">{count}</span></span>
            </div>
            <span className="ih-stat"><span className="lbl">SHITJET E PERIUDHËS</span><span className="val">{Math.round(display.sales).toLocaleString()} L</span></span>
            <span className="ih-stat green"><span className="lbl">ARKËTIMET E PERIUDHËS</span><span className="val">{Math.round(display.collected).toLocaleString()} L</span></span>
            <span className="ih-stat gold"><span className="lbl">FITIMI I PERIUDHËS</span><span className="val">+{Math.round(display.profit).toLocaleString()} L</span></span>
            {!showReport && totals.unpaid > 0 && (
              <span className="ih-stat neg sep"><span className="lbl">PA PAGUAR</span><span className="val">{Math.round(totals.unpaid).toLocaleString()} L</span></span>
            )}
          </section>
        );
      })()}

      {/* ─── PAMJA E RAPORTIT ─── */}
      {showReport && (<>
        <section className="cp-panel ih-report-filter">
          <div className="cp-seg" role="group" aria-label="Lloji i raportit">
            {(['month', 'year'] as const).map(m => (
              <button key={m} type="button" aria-pressed={reportMode === m} onClick={() => setReportMode(m)}>{m === 'month' ? 'MUAJI' : 'VITI'}</button>
            ))}
          </div>
          {reportMode === 'month' && (
            <div className="pg-select pg-month"><Calendar size={15} strokeWidth={1.8}/><MonthPicker value={reportMonth} onChange={setReportMonth}/></div>
          )}
          {reportMode === 'year' && (
            <label className="pg-select"><Calendar size={15} strokeWidth={1.8}/>
              <select aria-label="Viti i raportit" className="caps" value={reportYear} onChange={e => setReportYear(e.target.value)}>
                {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          )}
          <span className="ih-report-title">{reportTitle.toUpperCase()}</span>
        </section>

        <section className="cp-panel">
          <div className="cp-table-scroll">
            <table className="cp-table ih-table" style={{ minWidth: 560 }}>
              <thead>
                <tr>
                  <th scope="col">DATA</th>
                  <th scope="col" className="r">SHITJE (LEK)</th>
                  <th scope="col" className="r">ARKËTIME (LEK)</th>
                  <th scope="col" className="r">FITIMI (LEK)</th>
                  <th scope="col" className="r">DETYRIMI (LEK)</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map(row => {
                  const det = Math.round(row.shitje - row.arketime);
                  return (
                    <tr key={row.key}>
                      <th scope="row">{fmtReportKey(row.key)}</th>
                      <td>{Math.round(row.shitje).toLocaleString()}</td>
                      <td className="cp-pos">{Math.round(row.arketime).toLocaleString()}</td>
                      <td className={row.fitimi >= 0 ? 'ih-gold' : 'cp-neg'}>{row.fitimi >= 0 ? '+' : ''}{Math.round(row.fitimi).toLocaleString()}</td>
                      <td className={det > 0 ? 'cp-neg' : det < 0 ? 'cp-pos' : 'ih-mute'}>{det > 0 ? '+' : ''}{det.toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
              {reportRows.length > 0 && (
                <tfoot>
                  <tr>
                    <th scope="row">TOTALI</th>
                    <td>{Math.round(reportSalesTotal).toLocaleString()}</td>
                    <td className="g">{Math.round(reportCollectedTotal).toLocaleString()}</td>
                    <td className="y">+{Math.round(reportProfitTotal).toLocaleString()}</td>
                    <td className={reportDebtTotal > 0 ? 'n' : reportDebtTotal < 0 ? 'g' : ''}>{reportDebtTotal > 0 ? '+' : ''}{reportDebtTotal.toLocaleString()}</td>
                  </tr>
                </tfoot>
              )}
            </table>
            {reportRows.length === 0 && <div className="cp-empty">Nuk ka të dhëna për periudhën e zgjedhur</div>}
          </div>
        </section>
      </>)}

      {/* ─── LISTA E FATURAVE ─── */}
      {!showReport && <section className="cp-panel">
        <div className="cp-table-scroll">
          <table className="cp-table ih-table" style={{ minWidth: 980 }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: '8%' }}>NR.</th>
                <th scope="col" style={{ width: '12%' }}>DATA</th>
                <th scope="col" style={{ width: '19%' }}>KLIENTI &amp; QYTETI</th>
                <th scope="col" className="r" style={{ width: '12%' }}>VLERA</th>
                <th scope="col" className="r" style={{ width: '11%' }}>ARKËTUAR</th>
                <th scope="col" className="r" style={{ width: '12%' }}>DETYRIMI</th>
                <th scope="col" className="pl-lg" style={{ width: '11%' }}>STATUSI</th>
                <th scope="col" className="r" style={{ width: '15%' }}>VEPRIME</th>
              </tr>
            </thead>
            <tbody>
              {ready && listRows.slice(0, visibleCount).map(({ key, inv, receipt }) => {
                const isDailyView = filterMode === 'day' || filterMode === 'today';
                const client = clientMap[inv.clientId];
                const cd = clientDebtMap[getClientKey(inv)];

                if (receipt) {
                  const eur = inv.currency === 'EUR';
                  return (
                    <tr key={key} className="ih-arketuar">
                      <th scope="row" className="ih-mute">—</th>
                      <td className="l ih-date">{formatDateDisplay(receipt.date)}</td>
                      <td className="l ih-client">
                        <button type="button" className="pg-link" onClick={() => onSelectClient(inv)}>{inv.clientName}</button>
                        <span className="c"><MapPin size={12} strokeWidth={1.8}/> {inv.clientCity || client?.city || '---'}</span>
                      </td>
                      <td className="ih-num"><span className="ih-mute">—</span></td>
                      <td className="ih-num">
                        <span className="cp-pos">{(eur ? receipt.amount * 100 : receipt.amount).toLocaleString()} L</span>
                        {eur && <small>{receipt.amount.toLocaleString()} €</small>}
                      </td>
                      <td className="ih-num"><span className="ih-mute">—</span></td>
                      <td className="l pl-lg"><span className="pg-chip amber">ARKËTUAR</span></td>
                      <td className="ih-actions">
                        {onRemoveReceipt && (
                          <button type="button" className="pg-ib del" onClick={() => setCancelRec({ id: inv.id, index: receipt.index, amount: receipt.amount, name: inv.clientName })} title="Anulo arkëtimin" aria-label={`Anulo arkëtimin e klientit ${inv.clientName}`}><Trash2 size={18} strokeWidth={1.6}/></button>
                        )}
                      </td>
                    </tr>
                  );
                }

                // Arkëtuar = paguar në datë tjetër nga data e krijimit
                const payDate = inv.paymentDate?.slice(0, 10);
                const isArkëtuar = inv.status === 'E paguar'
                  && !!payDate
                  && payDate !== inv.date.slice(0, 10);

                const vleraFature = inv.subtotal;
                const arkëtuar = (isDailyView
                  ? getInvoicePayments(inv).filter(p => p.date === activeDayStr).reduce((s, p) => s + p.amount, 0)
                  : (inv.amountPaid || 0)) + (inv.pointsValue || 0)
                  // Arkëtimet pa faturim kanë rreshtin e vet
                  - getInvoicePayments(inv).filter(p => p.manual && (!isDailyView || p.date === activeDayStr)).reduce((s, p) => s + p.amount, 0);
                const detyrimiPerInvoice = (inv.status === 'E paguar' || inv.status === 'Anuluar') ? 0 : Math.max(0, (inv.subtotal + (inv.previousBalance || 0)) - (inv.amountPaid || 0) - (inv.pointsValue || 0));
                const globalBalance = cd?.balance ?? 0;

                const isPasuar = inv.status === 'Pasuar';
                const isPaguar = inv.status === 'E paguar';

                const badgeClass =
                  isArkëtuar ? 'amber' :
                  isPaguar   ? 'green' :
                  isPasuar   ? 'blue' :
                  globalBalance < 0 ? 'amber' :
                                      'red';

                const badgeLabel =
                  isArkëtuar ? 'Arkëtuar' :
                  isPaguar   ? 'E paguar' :
                  isPasuar   ? 'Pasuar' :
                  globalBalance < 0 ? 'Me Tepricë' :
                                      'Pa paguar';

                const curr = cd?.currency ?? inv.currency;
                const fmt = (v: number) => curr === 'EUR' ? (v * 100).toLocaleString() : v.toLocaleString();

                return (
                  <tr key={key} className={`pg-row-click ${isArkëtuar ? 'ih-arketuar' : ''}${isPasuar ? ' ih-pasuar' : ''}`} onClick={e => { if (!(e.target as HTMLElement).closest('button, a, input, select, textarea, label')) onPreview(inv); }}>
                    <th scope="row">#{inv.invoiceNumber}</th>

                    <td className="l ih-date">
                      {formatDateDisplay(inv.date.slice(0, 10))}
                      {isArkëtuar && <small className="ih-paid-on">↳ Paguar {formatDateDisplay(payDate!)}</small>}
                    </td>

                    <td className="l ih-client">
                      <button type="button" className="pg-link" onClick={e => { e.stopPropagation(); onSelectClient(inv); }}>{inv.clientName}</button>
                      <span className="c"><MapPin size={12} strokeWidth={1.8}/> {inv.clientCity || client?.city || '---'}</span>
                    </td>

                    <td className="ih-num">
                      {fmt(vleraFature)} L
                      {curr === 'EUR' && <small>{vleraFature.toLocaleString()} €</small>}
                    </td>

                    <td className="ih-num">
                      {arkëtuar > 0 ? (
                        <>
                          <span className="cp-pos">{fmt(arkëtuar)} L</span>
                          {curr === 'EUR' && <small>{arkëtuar.toLocaleString()} €</small>}
                        </>
                      ) : <span className="ih-mute">—</span>}
                    </td>

                    <td className="ih-num">
                      {detyrimiPerInvoice > 0 ? (
                        <span className="cp-neg">{fmt(detyrimiPerInvoice)} L</span>
                      ) : detyrimiPerInvoice < 0 ? (
                        <span className="ih-gold">{fmt(Math.abs(detyrimiPerInvoice))} L</span>
                      ) : (
                        <span className="cp-pos">0 L</span>
                      )}
                    </td>

                    <td className="l pl-lg"><span className={`pg-chip ${badgeClass}`}>{badgeLabel.toUpperCase()}</span></td>

                    <td className="ih-actions">
                      {inv.status === 'Pa paguar' && onUpdateStatus && (
                        <button type="button" className="pg-ib green" onClick={() => onUpdateStatus(inv.id, 'E paguar')} title="Shëno të paguar" aria-label={`Shëno të paguar faturën #${inv.invoiceNumber}`}><CheckCircle2 size={18} strokeWidth={1.7}/></button>
                      )}
                      <button type="button" className="pg-ib ink" onClick={() => onPreview(inv)} title="Shiko" aria-label={`Shiko faturën #${inv.invoiceNumber}`}><Eye size={18} strokeWidth={1.6}/></button>
                      <button type="button" className="pg-ib ink" onClick={() => onEdit(inv)} title="Ndrysho" aria-label={`Ndrysho faturën #${inv.invoiceNumber}`}><Edit3 size={18} strokeWidth={1.6}/></button>
                      <button type="button" className="pg-ib del" onClick={() => setConfirmId(inv.id)} title="Fshi" aria-label={`Fshi faturën #${inv.invoiceNumber}`}><Trash2 size={18} strokeWidth={1.6}/></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {ready && listRows.length === 0 && <div className="cp-empty">Asnjë faturë për filtrat e zgjedhur</div>}
        </div>
        {ready && listRows.length > visibleCount && (
          <div className="ih-more">
            <button type="button" className="pg-btn-line" onClick={() => setVisibleCount(v => v + 50)}>
              Shfaq më shumë ({listRows.length - visibleCount} mbetur)
            </button>
          </div>
        )}
      </section>}
    </div>

      {cancelRec && (
        <ConfirmDialog
          title="Anulo arkëtimin"
          message={`Arkëtimi ${cancelRec.amount.toLocaleString()} nga ${cancelRec.name} do të anulohet dhe shuma kthehet e papaguar.`}
          onConfirm={() => onRemoveReceipt?.(cancelRec.id, cancelRec.index)}
          onCancel={() => setCancelRec(null)}
        />
      )}

      {confirmId && (
        <ConfirmDialog
          title="Fshi Faturën"
          message={`Fatura #${invoices.find(i=>i.id===confirmId)?.invoiceNumber} do të fshihet përgjithmonë. Jeni i sigurt?`}
          onConfirm={() => onDelete(confirmId)}
          onCancel={() => setConfirmId(null)}
        />
      )}
    </>
  );
};

export default InvoiceHistory;
