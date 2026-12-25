
import React, { useMemo, useState } from 'react';
import { Invoice, Client, Item, StockEntry, CashEntry } from '../types';
import { getStockPayments } from '../utils/cash';
import { getSupplierRows } from '../utils/supplierCash';
import { normalize } from '../utils/storage';
import { TrendingUp, Users, Package, FileText, CheckCircle, AlertCircle, Calculator, DollarSign, ArrowDownCircle, Filter, Calendar, Clock, ChevronDown, Wallet, CalendarDays, History, Landmark, PieChart, Truck } from 'lucide-react';
import MonthPicker from './MonthPicker';
import './ClientProfile.css';
import './PageUI.css';
import './Dashboard.css';

interface Props {
  invoices: Invoice[];
  clients: Client[];
  items: Item[];
  stockEntries: StockEntry[];
  cashEntries: CashEntry[];
  onNavigateUnpaid?: () => void;
}

const Dashboard: React.FC<Props> = ({ invoices, clients, items, stockEntries, cashEntries, onNavigateUnpaid }) => {
  const [filterMode, setFilterMode] = useState<'all' | 'today' | 'day' | 'month' | 'year'>('month');
  const [selectedDay, setSelectedDay] = useState(new Date().toLocaleDateString('en-CA'));
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [supplierFilter, setSupplierFilter] = useState<string>('all');

  const todayStr = new Date().toLocaleDateString('en-CA');

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
    invoices.forEach(inv => {
      if (inv.date) years.add(inv.date.slice(0, 4));
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [invoices]);

  const availableSuppliers = useMemo(() => {
    const set = new Set<string>();
    stockEntries.forEach(e => { if (e.origin) set.add(e.origin.toUpperCase()); });
    items.forEach(i => { if (i.supplier) set.add(i.supplier.toUpperCase()); });
    return Array.from(set).sort();
  }, [stockEntries, items]);

  const getConvVal = (val: number, curr?: string) => curr === 'EUR' ? val * 100 : val;

  // 1. Llogaritja e Statistikave Akumulative (Gjithë Kohës)
  const globalStats = useMemo(() => {
    const validInvoices = invoices.filter(inv => inv.status !== 'Anuluar');
    
    const totalSales = validInvoices.reduce((sum, inv) => sum + getConvVal(inv.subtotal, inv.currency), 0);
    const totalCollected = validInvoices.reduce((sum, inv) => {
      return sum + getConvVal(inv.amountPaid || 0, inv.currency);
    }, 0);
    
    const totalCOGS = validInvoices.reduce((acc, inv) => {
      const invoiceCost = inv.items.reduce((itemAcc, invItem) => {
        const globalItem = items.find(i => i.id === invItem.itemId || i.name === invItem.name);
        return itemAcc + ((globalItem?.purchasePrice || 0) * invItem.quantity);
      }, 0);
      return acc + invoiceCost;
    }, 0);

    // Detyrimet — njësoj si tabela e klientëve: fatura e fundit e çdo klienti të regjistruar
    const totalUnpaid = clients.reduce((sum, c) => {
      const cNameN = normalize(c.name.trim());
      const clientInvoices = invoices.filter(inv => {
        if (inv.status === 'Anuluar') return false;
        if (inv.clientId === c.id) return true;
        if (c.code && inv.clientCode) return inv.clientCode === c.code;
        if (inv.clientCode) return false;
        if (inv.clientId !== 'manual') return false;
        return normalize(inv.clientName.trim()) === cNameN;
      });
      if (clientInvoices.length === 0) return sum;
      const latest = clientInvoices.reduce((a, b) => a.date > b.date ? a : b);
      if (latest.status === 'E paguar') return sum;
      const debt = getConvVal(latest.subtotal, latest.currency)
        + getConvVal(latest.previousBalance || 0, latest.currency)
        - getConvVal(latest.amountPaid || 0, latest.currency);
      return sum + Math.max(0, debt);
    }, 0);

    return {
      sales: totalSales,
      collected: totalCollected,
      unpaid: totalUnpaid,
      profit: totalSales - totalCOGS,
      count: validInvoices.length
    };
  }, [invoices, items, clients]);

  // Arka cash reale — e njëjta llogari si te rubrika Arka
  const cashBalance = useMemo(() => {
    const out = [...cashEntries, ...getStockPayments(stockEntries, cashEntries)];
    return Math.round(getSupplierRows(invoices, items, stockEntries, out, () => true).reduce((s, r) => s + r.balance, 0));
  }, [invoices, items, stockEntries, cashEntries]);

  // Set i artikujve që kanë stock nga furnitori i zgjedhur
  const supplierItemKeys = useMemo(() => {
    if (supplierFilter === 'all') return null; // null = të gjithë
    const keys = new Set<string>();
    stockEntries.forEach(entry => {
      const origin = entry.origin?.toUpperCase() || '';
      if (origin !== supplierFilter) return;
      entry.items.forEach(it => {
        keys.add(it.itemId);
        keys.add(normalize(it.name.trim()));
      });
    });
    items.forEach(i => { if ((i.supplier || '').toUpperCase() === supplierFilter) { keys.add(i.id); keys.add(normalize(i.name.trim())); } });
    return keys;
  }, [stockEntries, supplierFilter, items]);

  // 2. Llogaritja e Statistikave të Periudhës (Filtruar)
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      if (inv.status === 'Anuluar') return false;
      const invDate = inv.date.slice(0, 10);
      const pDate = (inv.paymentDate || inv.date).slice(0, 10);
      
      const matches = (d: string) => {
        if (filterMode === 'all') return true;
        if (filterMode === 'today') return d === todayStr;
        if (filterMode === 'day') return d === selectedDay;
        if (filterMode === 'month') return d.slice(0, 7) === selectedMonth;
        if (filterMode === 'year') return d.slice(0, 4) === selectedYear;
        return true;
      };

      // Përfshijmë faturën nëse është krijuar në këtë periudhë OSE nëse është paguar në këtë periudhë
      return matches(invDate) || (inv.status === 'E paguar' && matches(pDate));
    });
  }, [invoices, filterMode, selectedDay, selectedMonth, selectedYear, todayStr]);

  const periodStats = useMemo(() => {
    const matches = (d: string) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'today') return d === todayStr;
      if (filterMode === 'day') return d === selectedDay;
      if (filterMode === 'month') return d.slice(0, 7) === selectedMonth;
      if (filterMode === 'year') return d.slice(0, 4) === selectedYear;
      return true;
    };

    // Filtro faturat sipas furnitorit (nëse është zgjedhur një specifik)
    const invMatchesSupplier = (inv: Invoice) => {
      if (!supplierItemKeys) return true;
      return inv.items.some(it =>
        supplierItemKeys.has(it.itemId) || supplierItemKeys.has(normalize(it.name.trim()))
      );
    };

    // Xhiro: faturat e KRIJUARA në periudhë (shuma e plotë e faturës)
    const totalSales = invoices.reduce((sum, inv) => {
      if (inv.status === 'Anuluar') return sum;
      if (!matches(inv.date.slice(0, 10))) return sum;
      if (!invMatchesSupplier(inv)) return sum;
      return sum + getConvVal(inv.subtotal, inv.currency);
    }, 0);

    // COGS: faturat e KRIJUARA në periudhë
    const totalCOGS = invoices.reduce((acc, inv) => {
      if (inv.status === 'Anuluar' || !matches(inv.date.slice(0, 10))) return acc;
      if (!invMatchesSupplier(inv)) return acc;
      const invoiceCost = inv.items.reduce((itemAcc, invItem) => {
        const globalItem = items.find(i => i.id === invItem.itemId || i.name === invItem.name);
        return itemAcc + ((globalItem?.purchasePrice || 0) * invItem.quantity);
      }, 0);
      return acc + invoiceCost;
    }, 0);

    // Arketimet: pagesat e BËRA në periudhë — e njëjta logjikë si Historia
    let totalCollected = 0;
    invoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
      if (!invMatchesSupplier(inv)) return;
      const payDateStr = (inv.paymentDate || inv.date).slice(0, 10);
      if ((inv.payments || []).length > 0) {
        (inv.payments || []).forEach(p => {
          const pDay = p.date.slice(0, 10);
          if (matches(pDay) && p.amount > 0) totalCollected += getConvVal(p.amount, inv.currency);
        });
      } else if ((inv.amountPaid || 0) > 0 && matches(payDateStr)) {
        totalCollected += getConvVal(inv.amountPaid!, inv.currency);
      }
      // Pikat e zbritura trajtohen si arketim në datën e faturës
      if ((inv.pointsValue || 0) > 0 && matches(inv.date.slice(0, 10))) {
        totalCollected += getConvVal(inv.pointsValue!, inv.currency);
      }
    });

    return {
      sales: totalSales,
      profit: totalSales - totalCOGS,
      collected: totalCollected,
      margin: totalSales > 0 ? ((totalSales - totalCOGS) / totalSales) * 100 : 0
    };
  }, [invoices, items, filterMode, selectedDay, selectedMonth, selectedYear, todayStr, supplierItemKeys]);

  // 3. Gjendja e Inventarit: vlera totale e artikujve (sasi × çmim blerje)
  // Llogarit gjendjen deri në një datë të caktuar (inkluze)
  const inventoryStats = useMemo(() => {
    // Gjej artikujt unikë (bashkon duplikate me emër të njëjtë)
    const mergedMap = new Map<string, Item>();
    items.forEach(item => {
      const key = normalize(item.name.trim());
      if (!mergedMap.has(key)) mergedMap.set(key, item);
    });
    const mergedItems = Array.from(mergedMap.values());

    const calcStockValue = (upToDate: string | null): number => {
      return mergedItems.reduce((total, item) => {
        const nameLower = normalize(item.name.trim());
        const sameNameIds = new Set(items.filter(i => normalize(i.name.trim()) === nameLower).map(i => i.id));

        const totalIn = stockEntries.reduce((acc, entry) => {
          const origin = entry.origin?.toUpperCase() || '';
          if (supplierFilter !== 'all' && origin !== supplierFilter) return acc;
          if (upToDate && entry.date.slice(0, 10) > upToDate) return acc;
          const found = entry.items.find(it => sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower);
          return acc + (found ? Number(found.quantity) : 0);
        }, 0);

        const totalOut = invoices.reduce((acc, inv) => {
          if (inv.status === 'Anuluar') return acc;
          if (upToDate && inv.date.slice(0, 10) > upToDate) return acc;
          let qty = 0;
          inv.items.forEach(it => {
            if (sameNameIds.has(it.itemId) || normalize(it.name.trim()) === nameLower) qty += Number(it.quantity);
          });
          return acc + qty;
        }, 0);

        const qty = Math.max(0, totalIn - totalOut);
        return total + qty * (item.purchasePrice || 0);
      }, 0);
    };

    // Data e fundit e periudhës aktuale
    const currentCutoff: string | null = (() => {
      if (filterMode === 'all') return null; // deri sot
      if (filterMode === 'today') return todayStr;
      if (filterMode === 'day') return selectedDay;
      if (filterMode === 'month') {
        const [y, m] = selectedMonth.split('-').map(Number);
        const lastDay = new Date(y, m, 0);
        return lastDay.toLocaleDateString('en-CA');
      }
      if (filterMode === 'year') return `${selectedYear}-12-31`;
      return null;
    })();

    // Data e fundit e periudhës paraardhëse
    const prevCutoff: string = (() => {
      if (filterMode === 'all' || filterMode === 'today') {
        const d = new Date(todayStr); d.setDate(d.getDate() - 1);
        return d.toLocaleDateString('en-CA');
      }
      if (filterMode === 'day') {
        const d = new Date(selectedDay); d.setDate(d.getDate() - 1);
        return d.toLocaleDateString('en-CA');
      }
      if (filterMode === 'month') {
        const [y, m] = selectedMonth.split('-').map(Number);
        // Dita e fundit e muajit paraardhës
        const lastDay = new Date(y, m - 1, 0);
        return lastDay.toLocaleDateString('en-CA');
      }
      if (filterMode === 'year') return `${Number(selectedYear) - 1}-12-31`;
      return todayStr;
    })();

    const currentValue = calcStockValue(currentCutoff);
    const prevValue    = calcStockValue(prevCutoff);
    const diff         = currentValue - prevValue;

    return { currentValue, prevValue, diff };
  }, [items, stockEntries, invoices, filterMode, selectedDay, selectedMonth, selectedYear, todayStr, supplierFilter]);

  const getPeriodLabel = () => {
    if (filterMode === 'all') return 'Gjithë Kohës';
    if (filterMode === 'today') return `Sot, ${todayStr.split('-').reverse().join('/')}`;
    if (filterMode === 'day') return `Data: ${selectedDay.split('-').reverse().join('/')}`;
    if (filterMode === 'year') return `Viti ${selectedYear}`;
    const [y, m] = selectedMonth.split('-');
    const names: any = {'01':'Janar','02':'Shkurt','03':'Mars','04':'Prill','05':'Maj','06':'Qershor','07':'Korrik','08':'Gusht','09':'Shtator','10':'Tetor','11':'Nëntor','12':'Dhjetor'};
    return `${names[m]} ${y}`;
  };

  const salesCollectedPct = periodStats.sales > 0 ? Math.min(100, (periodStats.collected / periodStats.sales) * 100) : 0;
  const marginBarPct = Math.min(100, Math.max(0, periodStats.margin));
  const netDebt = periodStats.sales - periodStats.collected;

  return (
    <div className="pg-wrap db-wrap">

      {/* PASQYRA AKUMULATIVE */}
      <section className="db-hero" aria-label="Pasqyra e akumuluar">
        <div className="db-hero-head">
          <span className="db-hero-icon"><Landmark size={20} strokeWidth={1.5}/></span>
          <span className="db-hero-title">
            <h2>Pasqyra e akumuluar</h2>
            <span>QË NGA FILLIMI I PËRDORIMIT TË APLIKACIONIT</span>
          </span>
        </div>
        <div className="db-hero-grid">
          <div className="db-hero-box">
            <span className="lbl">XHIRO TOTALE (LEK)</span>
            <span className="val">{globalStats.sales.toLocaleString()}</span>
            <span className="note">{globalStats.count} fatura totale</span>
          </div>
          <div className="db-hero-box green">
            <span className="lbl">FITIMI AKUMULUAR (LEK)</span>
            <span className="val">{globalStats.profit.toLocaleString()}</span>
            <span className="note">Pas zbritjes së kostos së blerjes</span>
          </div>
          <div className="db-hero-box gold">
            <span className="lbl">ARKËTUAR GJITHSEJ (LEK)</span>
            <span className="val">{globalStats.collected.toLocaleString()}</span>
            <span className="note">Vlera monetare e futur në arkë</span>
          </div>
          <div className={`db-hero-box ${cashBalance < 0 ? 'neg' : 'green'}`}>
            <span className="lbl">ARKA (CASH)</span>
            <span className="val">{cashBalance.toLocaleString()}</span>
            <span className="note">Arkëtime − daljet cash dhe fletëhyrjet</span>
          </div>
          <div
            className={`db-hero-box neg${onNavigateUnpaid ? ' click' : ''}`}
            onClick={onNavigateUnpaid}
            role={onNavigateUnpaid ? 'button' : undefined}
            tabIndex={onNavigateUnpaid ? 0 : undefined}
            onKeyDown={onNavigateUnpaid ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigateUnpaid(); } }) : undefined}
          >
            <span className="lbl">DETYRIME TË MBETURA</span>
            <span className="val">{globalStats.unpaid.toLocaleString()}</span>
            <span className="note">Borxhi aktual jashtë{onNavigateUnpaid ? ' — shiko listën' : ''}</span>
          </div>
        </div>
      </section>

      {/* FILTRIMI OPERATIV */}
      <section className="db-filter" aria-label="Filtrat">
        <Filter size={18} strokeWidth={1.7} color="#CB2030" aria-hidden="true"/>
        <div className="cp-seg" role="group" aria-label="Periudha">
          {(['all', 'today', 'day', 'month', 'year'] as const).map(m => (
            <button key={m} type="button" aria-pressed={filterMode === m} onClick={() => setFilterMode(m)}>
              {m === 'all' ? 'GJITHË KOHËS' : m === 'today' ? 'DITORE' : m === 'day' ? 'SIPAS DITËS' : m === 'month' ? 'MUAJI' : 'VITI'}
            </button>
          ))}
        </div>
        <div className="db-filter-right">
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
          {availableSuppliers.length > 0 && (
            <label className="pg-select"><Truck size={15} strokeWidth={1.8}/>
              <select aria-label="Furnitori" className="caps" value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)}>
                <option value="all">TË GJITHË FURNITORËT</option>
                {availableSuppliers.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
          <span className="db-period">
            <span className="cp-label">PERIUDHA OPERATIVE</span>
            <span className="v">{getPeriodLabel().toUpperCase()}</span>
          </span>
        </div>
      </section>

      {/* KARTAT E PERIUDHËS */}
      <section className="cp-cards db-cards" aria-label="Statistikat e periudhës">
        <div className="cp-card">
          <span className="cp-label"><TrendingUp size={16} strokeWidth={1.8}/> XHIRO PERIUDHËS</span>
          <span className="cp-num-row"><span className="cp-num">{periodStats.sales.toLocaleString()}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card green">
          <span className="cp-label"><DollarSign size={16} strokeWidth={1.8}/> FITIMI PERIUDHËS</span>
          <span className="cp-num-row"><span className="cp-num">{periodStats.profit.toLocaleString()}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card amber">
          <span className="cp-label"><Wallet size={16} strokeWidth={1.8}/> ARKËTUAR PERIUDHËS</span>
          <span className="cp-num-row"><span className="cp-num">{periodStats.collected.toLocaleString()}</span><span className="cp-unit">L</span></span>
        </div>
        <div className="cp-card">
          <span className="cp-label"><PieChart size={16} strokeWidth={1.8}/> MARZHI MESATAR</span>
          <span className="cp-num-row"><span className="cp-num">{periodStats.margin.toFixed(1)}%</span></span>
        </div>
      </section>

      <section className="cp-split">
        {/* Faturat e fundit */}
        <div className="cp-panel cp-split-main">
          <div className="cp-panel-head">
            <h2 className="cp-h3"><History size={18} strokeWidth={1.7}/> FATURAT E FUNDIT TË PERIUDHËS</h2>
            <span className="cp-count-pill">{filteredInvoices.length} DOKUMENTE</span>
          </div>
          <div className="cp-table-scroll">
            <table className="cp-table db-table">
              <thead>
                <tr>
                  <th scope="col">NR.</th>
                  <th scope="col" className="pl">KLIENTI</th>
                  <th scope="col" className="r">TOTALI</th>
                  <th scope="col" className="pl-lg">STATUSI</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.slice(0, 8).map((inv) => {
                  const isPaidInPeriod = inv.status === 'E paguar' && (
                    (filterMode === 'today' && inv.paymentDate === todayStr) ||
                    (filterMode === 'day' && inv.paymentDate === selectedDay) ||
                    (filterMode === 'month' && inv.paymentDate?.slice(0, 7) === selectedMonth) ||
                    (filterMode === 'year' && inv.paymentDate?.slice(0, 4) === selectedYear)
                  );
                  const isCreatedInPeriod = (
                    (filterMode === 'today' && inv.date.slice(0, 10) === todayStr) ||
                    (filterMode === 'day' && inv.date.slice(0, 10) === selectedDay) ||
                    (filterMode === 'month' && inv.date.slice(0, 7) === selectedMonth) ||
                    (filterMode === 'year' && inv.date.slice(0, 4) === selectedYear) ||
                    filterMode === 'all'
                  );
                  return (
                    <tr key={inv.id}>
                      <th scope="row">
                        {inv.invoiceNumber}
                        {isPaidInPeriod && !isCreatedInPeriod && (
                          <span className="pg-chip amber db-today">PAGUAR SOT</span>
                        )}
                      </th>
                      <td className="l db-client">{inv.clientName}</td>
                      <td className="db-total">{inv.total.toLocaleString()} {inv.currency === 'EUR' ? '€' : 'L'}</td>
                      <td className="l pl-lg"><span className={`pg-chip ${inv.status === 'E paguar' ? 'green' : 'red'}`}>{inv.status.toUpperCase()}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filteredInvoices.length === 0 && <div className="cp-empty">Asnjë aktivitet për këtë periudhë</div>}
          </div>
        </div>

        {/* Analiza e shpejtë */}
        <aside className="cp-panel cp-split-side">
          <div className="db-side-head">
            <h2 className="cp-h3"><Calculator size={18} strokeWidth={1.6}/> ANALIZA E SHPEJTË</h2>
            <span className="cp-label">{getPeriodLabel().toUpperCase()}</span>
          </div>
          <div className="db-side-body">
            <div className="db-meter">
              <div className="top"><span className="cp-label">ARKËTIME / SHITJE</span><b>{salesCollectedPct.toFixed(1)}%</b></div>
              <div className="cp-bar" role="img" aria-label={`Arkëtime / Shitje ${salesCollectedPct.toFixed(1)}%`}><div style={{ width: `${salesCollectedPct}%`, background: '#6E6764' }}/></div>
            </div>
            <div className="db-meter">
              <div className="top"><span className="cp-label">MARZHI I FITIMIT</span><b>{periodStats.margin.toFixed(1)}%</b></div>
              <div className="cp-bar" role="img" aria-label={`Marzhi i fitimit ${periodStats.margin.toFixed(1)}%`}><div style={{ width: `${marginBarPct}%`, background: '#1F6B45' }}/></div>
            </div>

            <div className="db-tiles">
              <div className={`db-tile ${netDebt > 0 ? 'red' : 'green'}`}>
                <span className="t">DEBI NETO (PERIUDHË)</span>
                <b>{Math.round(Math.abs(netDebt)).toLocaleString()} L</b>
                <small>{netDebt > 0 ? '▲ Pa arkëtuar' : '▼ Tepricë'}</small>
              </div>
              <div className="db-tile amber">
                <span className="t">DEBI AKUMULUESE</span>
                <b>{Math.round(globalStats.unpaid).toLocaleString()} L</b>
                <small>Totale · Gjithë kohës</small>
              </div>
              <div className="db-tile blue">
                <span className="t">GJENDJA INVENTARIT</span>
                <b>{Math.round(inventoryStats.currentValue).toLocaleString()} L</b>
                <small>Vlera · Sasia × Kosto</small>
              </div>
              <div className={`db-tile ${inventoryStats.diff > 0 ? 'green' : inventoryStats.diff < 0 ? 'red' : 'plain'}`}>
                <span className="t">NDRYSHIMI VS MUAJI PARA</span>
                <b>{inventoryStats.prevValue === 0 && inventoryStats.currentValue === 0 ? '—' : `${inventoryStats.diff >= 0 ? '+' : ''}${Math.round(inventoryStats.diff).toLocaleString()} L`}</b>
                <small>{inventoryStats.diff > 0 ? '▲ Rritje' : inventoryStats.diff < 0 ? '▼ Ulje' : '— Pa ndryshim'}</small>
              </div>
            </div>

            <p className="db-foot">* Vlerat në LEK (1 Euro = 100 Lek). Debi Neto = Shitje − Arketime e periudhës. Inventari = Vlera e blerjes së stokut të hyrë.</p>
          </div>
        </aside>
      </section>
    </div>
  );
};

export default Dashboard;
