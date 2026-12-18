
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Item, Invoice, StockEntry, StockEntryItem } from '../types';
import { Plus, Trash2, ArrowLeft, Calendar, Truck, Search, CheckCircle2 } from 'lucide-react';
import './ClientProfile.css';
import './PageUI.css';
import './StockEntryGenerator.css';
import { normalize } from '../utils/storage';

interface Props {
  items: Item[];
  invoices: Invoice[];
  stockEntries?: StockEntry[];
  onSave: (entry: StockEntry, updateGlobalPrices: boolean) => void;
  onCancel: () => void;
  nextNumber: string;
  initialData?: StockEntry | null;
}

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
};

const StockEntryGenerator: React.FC<Props> = ({ items, invoices, stockEntries = [], onSave, onCancel, nextNumber, initialData }) => {
  const [entryNumber, setEntryNumber] = useState(nextNumber);
  const [date, setDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [origin, setOrigin] = useState('MAGAZINA QENDRORE');
  const [showOriginDropdown, setShowOriginDropdown] = useState(false);

  const knownOrigins = useMemo(() => {
    const defaults = ['MAGAZINA QENDRORE'];
    const fromEntries = stockEntries.map(e => e.origin.toUpperCase()).filter(o => o && !defaults.includes(o));
    return [...defaults, ...Array.from(new Set(fromEntries))];
  }, [stockEntries]);
  const [entryItems, setEntryItems] = useState<StockEntryItem[]>([]);
  const [notes, setNotes] = useState('');
  const [updateGlobalPrices, setUpdateGlobalPrices] = useState(true);

  const [activeSearchIdx, setActiveSearchIdx] = useState<number | null>(null);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  
  const qtyRefs = useRef<(HTMLInputElement | null)[]>([]);
  const nameRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (initialData) {
      setEntryNumber(initialData.entryNumber);
      setDate(initialData.date);
      setOrigin(initialData.origin);
      setEntryItems(initialData.items);
      setNotes(initialData.notes || '');
    } else {
      setEntryItems([{
        itemId: 'manual-' + Date.now(),
        name: '',
        quantity: 1,
        purchasePrice: 0,
        sellingPrice: 0,
        total: 0
      }]);
    }
  }, [initialData, nextNumber]);

  const matchesFuzzy = (target: string, query: string) => {
    const q = normalize(query.trim());
    if (!q) return true;
    const targetNorm = normalize(target);
    return q.split(/\s+/).filter(p => p.length > 0).every(part => targetNorm.includes(part));
  };

  const itemSalesCount = useMemo(() => {
    const counts: Record<string, number> = {};
    invoices.forEach(inv => {
      if (inv.status === 'Anuluar') return;
      inv.items.forEach(it => {
        const key = normalize(it.name.trim());
        counts[key] = (counts[key] || 0) + Number(it.quantity);
      });
    });
    return counts;
  }, [invoices]);

  const getFilteredItemsSorted = (query: string) => {
    const seen = new Set<string>();
    return items
      .filter(i => matchesFuzzy(i.name, query))
      .sort((a, b) => (itemSalesCount[normalize(b.name.trim())] || 0) - (itemSalesCount[normalize(a.name.trim())] || 0))
      .filter(i => {
        const key = normalize(i.name.trim());
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 10);
  };

  const addRow = () => {
    setEntryItems([...entryItems, { itemId: 'm-' + Date.now(), name: '', quantity: 1, purchasePrice: 0, sellingPrice: 0, total: 0 }]);
  };

  const removeRow = (idx: number) => {
    if (entryItems.length === 1) return;
    setEntryItems(entryItems.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, updates: any) => {
    setEntryItems(prev => prev.map((item, i) => {
      if (i === idx) {
        const updated = { ...item, ...updates };
        // Support string intermediate values for negative numbers
        const q = typeof updated.quantity === 'string' ? (parseFloat(updated.quantity) || 0) : updated.quantity;
        const pp = typeof updated.purchasePrice === 'string' ? (parseFloat(updated.purchasePrice) || 0) : updated.purchasePrice;
        updated.total = q * pp;
        return updated;
      }
      return item;
    }));
  };

  const selectItem = (idx: number, item: Item) => {
    updateRow(idx, { itemId: item.id, name: item.name, sellingPrice: item.price, purchasePrice: item.purchasePrice || 0 });
    setActiveSearchIdx(null);
    
    setTimeout(() => {
      const qtyInput = qtyRefs.current[idx];
      if (qtyInput) {
        qtyInput.focus();
        qtyInput.select();
      }
    }, 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const filtered = getFilteredItemsSorted(entryItems[idx].name);
    
    if (activeSearchIdx === idx && filtered.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIdx(prev => (prev + 1) % filtered.length);
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIdx(prev => (prev - 1 + filtered.length) % filtered.length);
        return;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectItem(idx, filtered[highlightedIdx]);
        return;
      } else if (e.key === 'Escape') {
        setActiveSearchIdx(null);
        return;
      }
    }

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (idx < entryItems.length - 1) {
        nameRefs.current[idx + 1]?.focus();
      } else if (entryItems[idx].name.trim() !== '') {
        addRow();
        setTimeout(() => nameRefs.current[idx + 1]?.focus(), 50);
      }
    }
  };

  const handleNumberKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.key === 'ArrowUp' && idx > 0) {
        nameRefs.current[idx - 1]?.focus();
      } else if (e.key === 'ArrowDown') {
        if (idx < entryItems.length - 1) {
          nameRefs.current[idx + 1]?.focus();
        } else {
          addRow();
          setTimeout(() => nameRefs.current[idx + 1]?.focus(), 50);
        }
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (idx < entryItems.length - 1) {
        nameRefs.current[idx + 1]?.focus();
      } else {
        addRow();
        setTimeout(() => nameRefs.current[idx + 1]?.focus(), 50);
      }
    }
  };

  const totalPurchaseValue = useMemo(() => entryItems.reduce((sum, item) => sum + (Number(item.total) || 0), 0), [entryItems]);
  const totalSellingValue = useMemo(() => entryItems.reduce((sum, item) => sum + ((Number(item.quantity) || 0) * (Number(item.sellingPrice) || 0)), 0), [entryItems]);

  const profit = totalSellingValue - totalPurchaseValue;
  const rowRect = (idx: number) => nameRefs.current[idx]?.getBoundingClientRect();

  return (
    <div className="pg-wrap sg-wrap">
      <div className="sg-sheet">

        <section className="sg-head">
          <div className="sg-head-left">
            <button type="button" className="sg-back" onClick={onCancel} aria-label="Kthehu te lista e fletëhyrjeve"><ArrowLeft size={18} strokeWidth={1.8} /></button>
            <div className="sg-head-titles">
              <h2 className="sg-h2">{initialData ? 'Ndrysho fletëhyrjen' : 'Fletëhyrje e re'}</h2>
              <span className="sg-head-sub">NR. {entryNumber} · FORMAT: {formatDateDisplay(date)}</span>
            </div>
          </div>
          <label className="sg-nr-box">
            <span className="sg-label">NR.</span>
            <input type="text" inputMode="numeric" aria-label="Numri i fletëhyrjes" value={entryNumber} onChange={e => setEntryNumber(e.target.value)} />
          </label>
        </section>

        <section className="sg-meta">
          <label className="sg-field">
            <span className="sg-label"><Calendar size={14} strokeWidth={1.8} /> DATA E HYRJES</span>
            <input type="date" className="sg-input" value={date} onChange={e => setDate(e.target.value)} />
          </label>
          <div className="sg-field sg-origin">
            <label className="sg-label" htmlFor="sg-origin-input"><Truck size={14} strokeWidth={1.8} /> ORIGJINA / FURNITORI</label>
            <div className="sg-origin-box">
              <input
                id="sg-origin-input"
                type="text"
                placeholder="Psh: Magazina QENDRORE"
                className="sg-input sg-origin-input"
                value={origin}
                onChange={e => { setOrigin(e.target.value); setShowOriginDropdown(true); }}
                onFocus={() => setShowOriginDropdown(true)}
                onBlur={() => setTimeout(() => setShowOriginDropdown(false), 150)}
              />
              <button type="button" className="sg-origin-toggle" aria-label="Shfaq furnitorët" onMouseDown={() => setShowOriginDropdown(v => !v)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>
              {showOriginDropdown && (
                <div className="sg-dd sg-origin-dd">
                  {knownOrigins.map(o => (
                    <button key={o} type="button" className="sg-dd-row" onMouseDown={() => { setOrigin(o); setShowOriginDropdown(false); }}>
                      <Truck size={14} strokeWidth={1.8} />
                      <span>{o}</span>
                      {o === 'MAGAZINA QENDRORE' && <span className="sg-default">DEFAULT</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="sg-table-wrap">
          <table className="sg-table">
            <thead>
              <tr>
                <th scope="col" style={{ width: '40%' }}>ARTIKULLI</th>
                <th scope="col" className="r" style={{ width: '12%' }}>SASIA</th>
                <th scope="col" className="r" style={{ width: '15%' }}>BLERJE (L)</th>
                <th scope="col" className="r" style={{ width: '15%' }}>SHITJE (L)</th>
                <th scope="col" className="r" style={{ width: '13%' }}>VLERA</th>
                <th scope="col" aria-label="Fshi" style={{ width: '5%' }}></th>
              </tr>
            </thead>
            <tbody>
              {entryItems.map((item, idx) => {
                const rect = activeSearchIdx === idx ? rowRect(idx) : undefined;
                return (
                  <tr key={idx}>
                    <td className="sg-name-cell">
                      <label className="sg-name-box">
                        <Search size={16} strokeWidth={1.8} />
                        <input
                          ref={el => { nameRefs.current[idx] = el; }}
                          aria-label="Artikulli"
                          placeholder="Kërko artikullin..."
                          value={item.name}
                          onChange={e => updateRow(idx, { name: e.target.value })}
                          onKeyDown={e => handleKeyDown(e, idx)}
                          onFocus={() => { setActiveSearchIdx(idx); setHighlightedIdx(0); }}
                          onBlur={() => setTimeout(() => setActiveSearchIdx(null), 200)}
                        />
                      </label>

                      {activeSearchIdx === idx && item.name.length > 0 && rect && (
                        <div className="sg-dd sg-item-dd" style={{ position: 'fixed', top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 340) }}>
                          <div className="sg-dd-head">
                            <span><Search size={12} strokeWidth={1.8} /> ZGJIDH ARTIKULLIN</span>
                            <span className="hint">ENTER PËR TË ZGJEDHUR</span>
                          </div>
                          <div className="sg-dd-list">
                            {getFilteredItemsSorted(item.name).map((i, sIdx) => (
                              <button
                                key={i.id}
                                type="button"
                                className={`sg-dd-item${highlightedIdx === sIdx ? ' on' : ''}`}
                                onMouseDown={() => selectItem(idx, i)}
                                onMouseEnter={() => setHighlightedIdx(sIdx)}
                              >
                                <span className="n"><b>{i.name}</b><small>{i.unit}</small></span>
                                <span className="p"><small>SHITJE</small><b>{i.price.toLocaleString()} L</b></span>
                              </button>
                            ))}
                            {getFilteredItemsSorted(item.name).length === 0 && (
                              <div className="sg-dd-empty">Nuk u gjet asnjë artikull</div>
                            )}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      <input
                        ref={el => { qtyRefs.current[idx] = el; }}
                        type="number"
                        aria-label="Sasia"
                        className="sg-num"
                        value={item.quantity}
                        onChange={e => updateRow(idx, { quantity: e.target.value })}
                        onKeyDown={e => handleNumberKeyDown(e, idx)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        aria-label="Çmimi i blerjes"
                        className="sg-num"
                        value={item.purchasePrice}
                        onChange={e => updateRow(idx, { purchasePrice: e.target.value })}
                        onKeyDown={e => handleNumberKeyDown(e, idx)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        aria-label="Çmimi i shitjes"
                        className="sg-num green"
                        value={item.sellingPrice}
                        onChange={e => updateRow(idx, { sellingPrice: e.target.value })}
                        onKeyDown={e => handleNumberKeyDown(e, idx)}
                      />
                    </td>
                    <td className="sg-row-total">{(Number(item.total) || 0).toLocaleString()} L</td>
                    <td className="sg-del-cell">
                      <button type="button" className="sg-del" onClick={() => removeRow(idx)} aria-label="Fshi rreshtin"><Trash2 size={18} strokeWidth={1.6} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="sg-bottom">
          <div className="sg-left">
            <button type="button" className="sg-add" onClick={addRow}><Plus size={16} strokeWidth={1.8} /> SHTO RRESHT</button>
            <label className="sg-switch">
              <input type="checkbox" role="switch" checked={updateGlobalPrices} onChange={() => setUpdateGlobalPrices(!updateGlobalPrices)} />
              <span className="sg-track" aria-hidden="true"><span className="sg-thumb" /></span>
              <span className="sg-switch-text">PËRDITËSO ÇMIMET NË LISTËN GLOBALE</span>
            </label>
          </div>

          <div className="sg-sum">
            <div className="sg-sum-row"><span className="k">VLERA E BLERJES</span><span className="v">{totalPurchaseValue.toLocaleString()} L</span></div>
            <div className="sg-sum-row green"><span className="k">VLERA NË SHITJE</span><span className="v">{totalSellingValue.toLocaleString()} L</span></div>
            <div className="sg-sum-rule" />
            <div className="sg-sum-row gold">
              <span className="k">FITIMI I PARASHIKUAR</span>
              <span className={`big${profit < 0 ? ' neg' : ''}`} aria-live="polite">{profit.toLocaleString()} L</span>
            </div>
            <button type="button" className="sg-save" onClick={() => {
              if (entryItems.every(i => i.name.trim() === '')) {
                alert("Shtoni të paktën një artikull.");
                return;
              }
              onSave({
                id: initialData?.id || Date.now().toString(),
                entryNumber,
                date,
                origin: origin.toUpperCase(),
                items: entryItems.filter(i => i.name.trim() !== '').map(it => ({
                  ...it,
                  quantity: Number(it.quantity) || 0,
                  purchasePrice: Number(it.purchasePrice) || 0,
                  sellingPrice: Number(it.sellingPrice) || 0,
                  total: Number(it.total) || 0
                })),
                totalPurchaseValue,
                totalSellingValue,
                notes
              }, updateGlobalPrices);
            }}>
              <CheckCircle2 size={19} strokeWidth={1.8} /> RUAJ FLETËHYRJEN
            </button>
          </div>
        </section>

      </div>
    </div>
  );
};

export default StockEntryGenerator;
