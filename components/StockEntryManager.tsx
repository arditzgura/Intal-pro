
import React, { useState, useMemo } from 'react';
import { StockEntry, Item } from '../types';
import ConfirmDialog from './ConfirmDialog';
import MonthPicker from './MonthPicker';
import { Search, Calendar, Package, Plus, Trash2, Edit3, Eye, FileSpreadsheet, Filter, BarChart3, Calculator, List, PieChart, ArrowUpRight, Download } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './StockEntryManager.css';
import { exportStockEntryToExcel, exportAllStockEntriesToExcel } from '../utils/exportUtils';

interface Props {
  entries: StockEntry[];
  items: Item[];
  onAddNew: () => void;
  onEdit: (entry: StockEntry) => void;
  onDelete: (id: string) => void;
  onPreview: (entry: StockEntry) => void;
  onOpenProfile?: (item: Item) => void;
}

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
};

const MONTH_NAMES: Record<string, string> = {
  '01': 'Janar', '02': 'Shkurt', '03': 'Mars', '04': 'Prill', '05': 'Maj', '06': 'Qershor',
  '07': 'Korrik', '08': 'Gusht', '09': 'Shtator', '10': 'Tetor', '11': 'Nëntor', '12': 'Dhjetor'
};

const StockEntryManager: React.FC<Props> = ({ entries, items, onAddNew, onEdit, onDelete, onPreview, onOpenProfile }) => {
  const [search, setSearch] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'month' | 'year'>('month');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toLocaleDateString('en-CA').slice(0, 7)); // YYYY-MM
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString()); // YYYY
  const [activeTab, setActiveTab] = useState<'entries' | 'analysis'>('entries');
  const [itemSortBy, setItemSortBy] = useState<'qty' | 'profit'>('qty');
  const [originFilter, setOriginFilter] = useState<string>('MAGAZINA QENDRORE');
  const [originDropdownOpen, setOriginDropdownOpen] = useState(false);
  const originDropdownRef = React.useRef<HTMLDivElement>(null);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    years.add(new Date().getFullYear().toString());
    entries.forEach(e => years.add(e.date.slice(0, 4)));
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const availableOrigins = useMemo(() => {
    const set = new Set<string>();
    entries.forEach(e => { if (e.origin) set.add(e.origin.toUpperCase()); });
    return Array.from(set).sort();
  }, [entries]);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (originDropdownRef.current && !originDropdownRef.current.contains(e.target as Node))
        setOriginDropdownOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = useMemo(() => {
    const s = search.toLowerCase().trim();
    return entries.filter(e => {
      const matchesSearch = !s
        || e.entryNumber.toLowerCase().includes(s)
        || e.origin.toLowerCase().includes(s)
        || e.items.some(it => it.name.toLowerCase().includes(s));
      // kur ka kërkim aktiv, injorojmë filtrin e periudhës (si në Artikujt/Fatura)
      const matchesPeriod = s ? true : filterMode === 'month'
        ? e.date.slice(0, 7) === selectedMonth
        : e.date.slice(0, 4) === selectedYear;
      const matchesOrigin = originFilter === 'all' || e.origin.toUpperCase() === originFilter;
      return matchesPeriod && matchesSearch && matchesOrigin;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [entries, search, activeTab, filterMode, selectedMonth, selectedYear, originFilter]);

  const itemAnalysis = useMemo(() => {
    const stats: Record<string, { qty: number, purchaseVal: number, sellingVal: number, itemId: string }> = {};
    let totalUnits = 0;

    filtered.forEach(entry => {
      entry.items.forEach(entryItem => {
        if (!stats[entryItem.name]) {
          stats[entryItem.name] = { qty: 0, purchaseVal: 0, sellingVal: 0, itemId: entryItem.itemId };
        }
        stats[entryItem.name].qty += entryItem.quantity;
        stats[entryItem.name].purchaseVal += (entryItem.total || 0);
        stats[entryItem.name].sellingVal += (entryItem.quantity * entryItem.sellingPrice);
        totalUnits += entryItem.quantity;
      });
    });

    const s = search.toLowerCase().trim();
    return {
      data: Object.entries(stats)
        .map(([name, data]) => ({
          name,
          itemId: data.itemId,
          qty: data.qty,
          purchase: data.purchaseVal,
          profit: data.sellingVal - data.purchaseVal
        }))
        .filter(r => !s || r.name.toLowerCase().includes(s))
        .sort((a, b) => {
          if (itemSortBy === 'qty') return b.qty - a.qty;
          return b.profit - a.profit;
        }),
      totalUnits
    };
  }, [filtered, itemSortBy, search]);

  const totals = useMemo(() => {
    return filtered.reduce((acc, entry) => {
      acc.purchase += (entry.totalPurchaseValue || 0);
      acc.selling += (entry.totalSellingValue || 0);
      return acc;
    }, { purchase: 0, selling: 0 });
  }, [filtered]);

  // Totalet mujore për filtrin Vit
  const monthlyTotals = useMemo(() => {
    if (filterMode !== 'year') return [];
    const map: Record<string, { purchase: number; selling: number; count: number }> = {};
    const yearEntries = entries.filter(e =>
      e.date.slice(0, 4) === selectedYear &&
      (originFilter === 'all' || e.origin.toUpperCase() === originFilter)
    );
    yearEntries.forEach(e => {
      const m = e.date.slice(5, 7);
      if (!map[m]) map[m] = { purchase: 0, selling: 0, count: 0 };
      map[m].purchase += e.totalPurchaseValue || 0;
      map[m].selling += e.totalSellingValue || 0;
      map[m].count++;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([m, v]) => ({ month: m, label: MONTH_NAMES[m], ...v }));
  }, [entries, filterMode, selectedYear, originFilter]); // eslint-disable-line

  const currentPeriodLabel = useMemo(() => {
    if (filterMode === 'year') return `Viti ${selectedYear}`;
    const [year, month] = selectedMonth.split('-');
    return `${MONTH_NAMES[month]} ${year}`;
  }, [filterMode, selectedMonth, selectedYear]);

  const profitOf = (entry: StockEntry) => entry.totalSellingValue - entry.totalPurchaseValue;

  return (
    <div className="pg-wrap se-wrap">
      <section className="se-hero" aria-label="Hyrjet në inventar">
        <div className="se-hero-head">
          <div>
            <h3 className="se-hero-title"><BarChart3 size={22} strokeWidth={1.8} /> Hyrjet në inventar</h3>
            <span className="se-hero-sub">{currentPeriodLabel}</span>
          </div>
          <div className="se-hero-actions">
            <button
              type="button"
              onClick={() => exportAllStockEntriesToExcel(filtered)}
              title={`Eksporto të gjitha fletëhyrjet për ${currentPeriodLabel}`}
              className="se-btn-excel"
            >
              <Download size={16} strokeWidth={1.8} /> Excel (Filtrimi)
            </button>
            <button type="button" onClick={onAddNew} className="se-btn-new">
              <Plus size={16} strokeWidth={1.8} /> Hyrje e re
            </button>
          </div>
        </div>

        <div className="se-stats">
          <div className="se-stat">
            <span className="se-stat-label">Kosto blerje</span>
            <span className="se-stat-row"><span className="se-stat-num">{totals.purchase.toLocaleString()}</span><span className="se-stat-unit">L</span></span>
          </div>
          <div className="se-stat green">
            <span className="se-stat-label">Vlera në shitje</span>
            <span className="se-stat-row"><span className="se-stat-num">{totals.selling.toLocaleString()}</span><span className="se-stat-unit">L</span></span>
          </div>
          <div className="se-stat gold">
            <span className="se-stat-label">Fitim i parashikuar</span>
            <span className="se-stat-row"><span className="se-stat-num">{(totals.selling - totals.purchase).toLocaleString()}</span><span className="se-stat-unit">L</span></span>
          </div>
        </div>

        {availableOrigins.length >= 1 && (
          <div className="se-chips" role="group" aria-label="Furnitori">
            <span className="se-chips-label"><Filter size={14} strokeWidth={1.8} /> Furnitori:</span>
            <button type="button" className="se-chip" aria-pressed={originFilter === 'all'} onClick={() => setOriginFilter('all')}>
              Të gjithë
            </button>
            {availableOrigins.map(o => {
              const isActive = originFilter === o;
              const cnt = entries.filter(e => e.origin.toUpperCase() === o && (filterMode === 'month' ? e.date.slice(0,7) === selectedMonth : e.date.slice(0,4) === selectedYear)).length;
              return (
                <button key={o} type="button" className="se-chip" aria-pressed={isActive} onClick={() => setOriginFilter(isActive ? 'MAGAZINA QENDRORE' : o)}>
                  {o}<span>({cnt})</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="se-controls">
        <div className="se-controls-left">
          <label className="cp-search se-search">
            <Search size={16} strokeWidth={1.8} color="#6E6764" />
            <input
              type="search"
              aria-label="Kërko fletëhyrje"
              placeholder="Kërko nr., furnitor ose artikull..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <div className="cp-seg" role="group" aria-label="Periudha">
            <button type="button" aria-pressed={filterMode === 'month'} onClick={() => setFilterMode('month')}>Muaj</button>
            <button type="button" aria-pressed={filterMode === 'year'} onClick={() => setFilterMode('year')}>Vit</button>
          </div>

          <div className="pg-select pg-month">
            <Calendar size={16} strokeWidth={1.8} />
            {filterMode === 'month' ? (
              <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
            ) : (
              <select aria-label="Viti" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}>
                {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
          </div>
        </div>

        <div className="cp-seg" role="group" aria-label="Pamja">
          <button type="button" aria-pressed={activeTab === 'entries'} onClick={() => setActiveTab('entries')}>Fatura</button>
          <button type="button" aria-pressed={activeTab === 'analysis'} onClick={() => setActiveTab('analysis')}>Artikujt</button>
        </div>
      </div>

      {filterMode === 'year' && monthlyTotals.length > 0 && (
        <section className="cp-panel">
          <div className="cp-panel-head">
            <h3 className="cp-h3">Hyrjet mujore — {selectedYear}</h3>
          </div>
          <div className="cp-table-scroll">
            <table className="cp-table se-table wide">
              <thead>
                <tr>
                  <th scope="col">MUAJI</th>
                  <th scope="col" className="r">HYRJE</th>
                  <th scope="col" className="r">BLERJE</th>
                  <th scope="col" className="r">SHITJE</th>
                </tr>
              </thead>
              <tbody>
                {monthlyTotals.map(m => (
                  <tr key={m.month}>
                    <th scope="row">{m.label}</th>
                    <td>{m.count}</td>
                    <td>{m.purchase.toLocaleString()} L</td>
                    <td className="cp-pos">{m.selling.toLocaleString()} L</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'entries' ? (
        <section className="cp-panel">
          <div className="cp-panel-head">
            <h3 className="cp-h3"><List size={18} strokeWidth={1.8} /> Lista e fletëhyrjeve për {currentPeriodLabel.toUpperCase()}</h3>
            <span className="cp-count-pill">{filtered.length} TOTALE</span>
          </div>
          {filtered.length === 0 ? (
            <div className="cp-empty">Nuk u gjet asnjë fletëhyrje për {currentPeriodLabel}.</div>
          ) : (
            <div className="cp-table-scroll">
              <table className="cp-table se-table">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '38%' }}>FLETHYRJA</th>
                    <th scope="col" className="r">BLERJE</th>
                    <th scope="col" className="r">SHITJE</th>
                    <th scope="col" className="r">FITIMI</th>
                    <th scope="col" className="r">VEPRIME</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(entry => {
                    const entryProfit = profitOf(entry);
                    return (
                      <tr key={entry.id}>
                        <th scope="row" style={{ whiteSpace: 'nowrap', fontWeight: 400 }}>
                          <div className="se-row-id">
                            <span className="se-icon-box"><Package size={20} strokeWidth={1.5} /></span>
                            <span className="se-row-text">
                              <span className="se-row-top">
                                <button type="button" className="pg-link" onClick={() => onPreview(entry)}>#{entry.entryNumber}</button>
                                <span className="se-row-date">{formatDateDisplay(entry.date)}</span>
                              </span>
                              <span className="se-row-origin">
                                {entry.origin}
                                {entry.origin.toUpperCase() !== 'MAGAZINA QENDRORE' && (
                                  <span className="pg-chip amber">FURNITOR I TRETË</span>
                                )}
                              </span>
                              <span className="se-row-sub">{entry.items.length} artikuj të ndryshëm</span>
                            </span>
                          </div>
                        </th>
                        <td className="se-money">{entry.totalPurchaseValue.toLocaleString()} L</td>
                        <td className="se-money cp-pos">{(entry.totalSellingValue || 0).toLocaleString()} L</td>
                        <td><span className="se-profit">+{entryProfit.toLocaleString()} L</span></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button type="button" className="pg-ib" onClick={() => onPreview(entry)} title="Shiko" aria-label={`Shiko fletëhyrjen #${entry.entryNumber}`}><Eye size={18} strokeWidth={1.6} /></button>
                          <button type="button" className="pg-ib green" onClick={() => exportStockEntryToExcel(entry)} title="Excel" aria-label={`Shkarko në Excel #${entry.entryNumber}`}><FileSpreadsheet size={18} strokeWidth={1.6} /></button>
                          <button type="button" className="pg-ib ink" onClick={() => onEdit(entry)} title="Ndrysho" aria-label={`Ndrysho fletëhyrjen #${entry.entryNumber}`}><Edit3 size={18} strokeWidth={1.6} /></button>
                          <button type="button" className="pg-ib del" onClick={() => setConfirmId(entry.id)} title="Fshi" aria-label={`Fshi fletëhyrjen #${entry.entryNumber}`}><Trash2 size={18} strokeWidth={1.6} /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="cp-panel">
          <div className="cp-panel-head">
            <h3 className="cp-h3"><PieChart size={18} strokeWidth={1.8} /> Analiza financiare sipas artikullit — {currentPeriodLabel.toUpperCase()}</h3>
            <div className="se-sortbar">
              <span className="cp-count-pill">{itemAnalysis.totalUnits} NJËSI TOTALE</span>
              <div className="cp-seg" role="group" aria-label="Rendit">
                <button type="button" aria-pressed={itemSortBy === 'qty'} onClick={() => setItemSortBy('qty')}>Sasia</button>
                <button type="button" aria-pressed={itemSortBy === 'profit'} onClick={() => setItemSortBy('profit')}>Fitimi</button>
              </div>
            </div>
          </div>
          {itemAnalysis.data.length === 0 ? (
            <div className="cp-empty">Nuk ka lëvizje artikujsh për këtë periudhë.</div>
          ) : (
            <div className="cp-table-scroll">
              <table className="cp-table se-table">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '34%' }}>ARTIKULLI</th>
                    <th scope="col" className="r">NJËSI</th>
                    <th scope="col">% E VOLUMIT</th>
                    <th scope="col" className="r">VLERA BLERJES</th>
                    <th scope="col" className="r">FITIMI</th>
                    <th scope="col" className="r"><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Profili</span></th>
                  </tr>
                </thead>
                <tbody>
                  {itemAnalysis.data.map((item, idx) => {
                    const percentage = itemAnalysis.totalUnits > 0 ? (item.qty / itemAnalysis.totalUnits) * 100 : 0;
                    return (
                      <tr key={idx}>
                        <th scope="row" style={{ whiteSpace: 'nowrap' }}>
                          <div className="se-row-id">
                            <span className="se-icon-box"><Package size={20} strokeWidth={1.5} /></span>
                            <span style={{ textTransform: 'uppercase' }}>{item.name}</span>
                          </div>
                        </th>
                        <td style={{ fontWeight: 600 }}>{item.qty}</td>
                        <td style={{ textAlign: 'left' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="se-bar" aria-hidden="true"><span style={{ width: `${percentage}%` }} /></span>
                            <span style={{ fontSize: 13, color: 'var(--cp-muted)' }}>{percentage.toFixed(1)}%</span>
                          </span>
                        </td>
                        <td className="se-money">{item.purchase.toLocaleString()} L</td>
                        <td className={`se-money ${item.profit >= 0 ? 'cp-pos' : 'cp-neg'}`}>{item.profit.toLocaleString()} L</td>
                        <td>
                          <button
                            type="button"
                            className="pg-ib ink"
                            title="Hap Profilin"
                            aria-label={`Hap profilin e artikullit ${item.name}`}
                            onClick={() => {
                              if (!onOpenProfile) return;
                              const found = items.find(i => i.id === item.itemId) || items.find(i => i.name.trim().toLowerCase() === item.name.trim().toLowerCase());
                              if (found) onOpenProfile(found);
                            }}
                          >
                            <ArrowUpRight size={18} strokeWidth={1.6} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <footer className="se-footer">
        <div className="se-footer-in">
          <div className="se-footer-id">
            <span className="se-footer-icon"><Calculator size={20} strokeWidth={1.5} /></span>
            <div>
              <small>Përmbledhje {currentPeriodLabel}</small>
              <span>{filtered.length} faturë hyrjeje</span>
            </div>
          </div>
          <span className="se-total"><small>Totali blerje</small><span>{totals.purchase.toLocaleString()} L</span></span>
          <span className="se-total green"><small>Totali shitje</small><span>{totals.selling.toLocaleString()} L</span></span>
          <span className="se-total amber"><small>Fitim i parashikuar</small><span>{(totals.selling - totals.purchase).toLocaleString()} L</span></span>
        </div>
      </footer>

      {confirmId && (
        <ConfirmDialog
          title="Fshi Fletëhyrjen"
          message={`Fletëhyrja #${entries.find(e => e.id === confirmId)?.entryNumber} do të fshihet përgjithmonë. Jeni i sigurt?`}
          onConfirm={() => onDelete(confirmId)}
          onCancel={() => setConfirmId(null)}
        />
      )}
    </div>
  );
};

export default StockEntryManager;
