
import { buildPayments, lastInvoicePaymentDate } from '../utils/payments';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Client, Item, Invoice, InvoiceItem, BusinessConfig } from '../types';
import { Plus, Hash, Trash2, CheckCircle2, Calculator, RotateCcw, CheckCheck, MessageSquareText, MapPin, Coins, Wallet, X, Users, Search, ChevronDown, Box, Package, Tag, ArrowRight, PackageSearch, Save, Clock, Pencil, Star } from 'lucide-react';
import { loadData, saveData, STORAGE_KEYS, clearData, normalize } from '../utils/storage';
import './InvoiceGenerator.css';

interface Props {
  clients: Client[];
  items: Item[];
  invoices: Invoice[];
  onSubmit: (invoice: Invoice) => void;
  onCancel: () => void;
  onAddItem?: (item: Item) => void;
  initialData?: Invoice | null;
  defaultInvoiceNumber?: string;
  business?: BusinessConfig;
  onUpdateBusiness?: (b: Partial<BusinessConfig>) => void;
}

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return "";
  const datePart = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const [y, m, d] = datePart.split("-");
  return `${d}/${m}/${y}`;
};

const InvoiceGenerator: React.FC<Props> = ({ clients, items, invoices, onSubmit, onCancel, onAddItem, initialData, defaultInvoiceNumber, business, onUpdateBusiness }) => {
  const [clientName, setClientName] = useState(initialData?.clientName || '');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(initialData?.clientId || null);
  const [selectedClientCode, setSelectedClientCode] = useState<string | undefined>(initialData?.clientCode);
  const [clientCity, setClientCity] = useState(initialData?.clientCity || '');
  const [shipTo, setShipTo] = useState(initialData?.clientPhone || '');
  const [invoiceNumber, setInvoiceNumber] = useState(defaultInvoiceNumber || `5507`);
  const [invoiceDate, setInvoiceDate] = useState(new Date().toLocaleDateString('en-CA') + 'T' + new Date().toTimeString().split(' ')[0]);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [currency, setCurrency] = useState<'Lek' | 'EUR'>('Lek');
  const [previousBalance, setPreviousBalance] = useState<number | string>(0);
  const [amountPaid, setAmountPaid] = useState<number | string>(0);
  const [additionalPayment, setAdditionalPayment] = useState<number | string>(0); // keep for compat
  const originalAmountPaid = React.useRef<number>(0);
  const [notes, setNotes] = useState('');
  const [usePoints, setUsePoints] = useState(false);
  const [pointsToUse, setPointsToUse] = useState<number | ''>('');
  const [pointsRate, setPointsRate] = useState<number>(1); // 1 pikë = ? LEK
  const [lastInvoicePointsUsed, setLastInvoicePointsUsed] = useState<number>(0);

  const [prevBalanceLabel, setPrevBalanceLabel] = useState('Gjendja (+)');
  const [amountPaidLabel, setAmountPaidLabel] = useState('Paguar (-)');
  const [paymentDate, setPaymentDate] = useState<string>('');
  
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [editLabels, setEditLabels] = useState(false);
  const [labelDraft, setLabelDraft] = useState<Partial<BusinessConfig>>({});

  const enterLabelEdit = () => {
    setLabelDraft({
      name:              business?.name              || '',
      labelFature:       business?.labelFature       || 'FATURË',
      labelKlienti:      business?.labelKlienti      || 'KLIENTI',
      labelArtikulli:    business?.labelArtikulli    || 'ARTIKULLI',
      labelSasia:        business?.labelSasia        || 'SASIA',
      labelCmimi:        business?.labelCmimi        || 'ÇMIMI',
      labelTotali:       business?.labelTotali       || 'TOTALI',
      labelNentotali:    business?.labelNentotali    || 'NËNTOTALI',
      labelGjendja:      business?.labelGjendja      || 'GJENDJA',
      labelPaguar:       business?.labelPaguar       || 'PAGUAR',
      labelDetyrimi:     business?.labelDetyrimi     || 'DETYRIMI',
      labelTeprica:      business?.labelTeprica      || 'TEPRICA',
      labelFaleminderit: business?.labelFaleminderit || 'FALEMINDERIT QË NA BESUAT!',
    });
    setEditLabels(true);
  };

  const saveLabelEdit = () => {
    onUpdateBusiness?.(labelDraft);
    setEditLabels(false);
  };

  const ld = (k: keyof typeof labelDraft) => (labelDraft[k] as string) || '';
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const draftDataRef = useRef<any>(null);

  const [activeItemSearchIdx, setActiveItemSearchIdx] = useState<number | null>(null);
  const [highlightedItemIdx, setHighlightedItemIdx] = useState(0);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const [isClientSearchActive, setIsClientSearchActive] = useState(false);
  const [highlightedClientIdx, setHighlightedClientIdx] = useState(0);
  const [quickAddItem, setQuickAddItem] = useState<{ name: string; idx: number } | null>(null);
  const [quickAddForm, setQuickAddForm] = useState({ unit: 'copë', price: 0, purchasePrice: 0 });

  const qtyInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const priceInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const itemInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (activeItemSearchIdx !== null) {
      const el = itemInputRefs.current[activeItemSearchIdx];
      if (el) {
        const rect = el.getBoundingClientRect();
        setDropdownPos({ top: rect.bottom + 8, left: rect.left, width: Math.max(500, rect.width) });
      }
    } else {
      setDropdownPos(null);
    }
  }, [activeItemSearchIdx]);

  // Funksioni për të krijuar objektin e draftit
  const getCurrentDraftData = () => ({
    clientName,
    clientId: selectedClientId,
    clientCity,
    clientPhone: shipTo,
    items: invoiceItems.filter(i => i.name.trim() !== '' || i.quantity > 0),
    invoiceNumber,
    date: invoiceDate,
    previousBalance,
    amountPaid,
    currency,
    previousBalanceLabel: prevBalanceLabel,
    amountPaidLabel: amountPaidLabel,
    notes
  });

  // 1. Ngarkimi Fillestar (Initial Load / Load Draft)
  useEffect(() => {
    if (initialData) {
      setClientName(initialData.clientName);
      setSelectedClientId(initialData.clientId);
      setClientCity(initialData.clientCity || '');
      setInvoiceItems(initialData.items);
      setInvoiceNumber(initialData.invoiceNumber);
      setInvoiceDate(initialData.date);
      setPreviousBalance(initialData.previousBalance || 0);
      setAmountPaid(initialData.amountPaid || 0);
      originalAmountPaid.current = initialData.amountPaid || 0;

      setShipTo(initialData.clientPhone || '');
      setCurrency(initialData.currency || 'Lek');
      setPrevBalanceLabel(initialData.previousBalanceLabel || 'Gjendja (+)');
      setAmountPaidLabel(initialData.amountPaidLabel || 'Paguar (-)');
      setNotes(initialData.notes || '');
      setPaymentDate(initialData.paymentDate || '');
    } else {
      const draft = loadData<any>(STORAGE_KEYS.DRAFT, null);
      if (draft && !isDraftLoaded) {
        setClientName(draft.clientName || '');
        setSelectedClientId(draft.clientId || null);
        setClientCity(draft.clientCity || '');
        setInvoiceItems(draft.items?.length > 0 ? draft.items : [{ itemId: 'm-' + Date.now(), name: '', quantity: 0, price: 0, total: 0 }]);
        setInvoiceNumber(draft.invoiceNumber || defaultInvoiceNumber || "5507");
        setInvoiceDate(draft.date || (new Date().toLocaleDateString('en-CA') + 'T' + new Date().toTimeString().split(' ')[0]));
        setPreviousBalance(draft.previousBalance || 0);
        setAmountPaid(draft.amountPaid || 0);
        setShipTo(draft.clientPhone || '');
        setCurrency(draft.currency || 'Lek');
        setPrevBalanceLabel(draft.previousBalanceLabel || 'Gjendja (+)');
        setAmountPaidLabel(draft.amountPaidLabel || 'Paguar (-)');
        setNotes(draft.notes || '');
        setIsDraftLoaded(true);
        setLastSaved("Draft i rikuperuar");
      } else {
        if (defaultInvoiceNumber) setInvoiceNumber(defaultInvoiceNumber);
        if (invoiceItems.length === 0) setInvoiceItems([{ itemId: 'm-' + Date.now(), name: '', quantity: 0, price: 0, total: 0 }]);
      }
    }
  }, [initialData, defaultInvoiceNumber]);

  // 2. Ruajtja e të dhënave aktuale në Ref për t'u përdorur te cleanup
  useEffect(() => {
    if (!initialData) {
      draftDataRef.current = getCurrentDraftData();
    }
  }, [
    clientName, selectedClientId, clientCity, shipTo, invoiceItems, 
    invoiceNumber, invoiceDate, previousBalance, amountPaid, 
    currency, prevBalanceLabel, amountPaidLabel, notes, initialData
  ]);

  // 3. Ruajtja e draftit VETËM kur komponenti çmontohet (navigimi larg pa ruajtur)
  useEffect(() => {
    return () => {
      // Ruajmë draftin vetëm nëse nuk jemi duke bërë submit dhe nuk është editim i një fature ekzistuese
      if (!initialData && !isSubmittingRef.current) {
        const data = draftDataRef.current;
        if (data && (data.clientName.trim() !== '' || data.items.some((i: any) => i.name.trim() !== ''))) {
          saveData(STORAGE_KEYS.DRAFT, data);
        }
      }
    };
  }, [initialData]);

  useEffect(() => {
    if (selectedClientId && !initialData) {
      const selClient = clients.find(c => c.id === selectedClientId);
      const hasDupName = selClient ? clients.some(c => c.id !== selectedClientId && normalize(c.name.trim()) === normalize(selClient.name.trim())) : false;
      const selCity = normalize(selClient?.city?.trim() || '');
      const selCode = selClient?.code;
      const clientInvoices = invoices
        .filter(inv => {
          if (inv.status === 'Anuluar') return false;
          if (hasDupName) {
            if (normalize(inv.clientName.trim()) !== normalize(selClient?.name.trim() || '')) return false;
            if (inv.clientCity && selCity) return normalize(inv.clientCity.trim()) === selCity;
            if (selCode && inv.clientCode) return inv.clientCode === selCode;
            return inv.clientId === selectedClientId;
          }
          if (inv.clientId === selectedClientId) return true;
          if (selCode && inv.clientCode) return inv.clientCode === selCode;
          if (inv.clientCode) return false;
          if (inv.clientId !== 'manual') return false;
          return normalize(inv.clientName.trim()) === normalize(selClient?.name.trim() || '');
        })
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      
      if (clientInvoices.length > 0) {
        const last = clientInvoices[0];
        setPreviousBalance((last.subtotal + (last.previousBalance || 0)) - (last.amountPaid || 0) - (last.pointsValue || 0));
        setLastInvoicePointsUsed(last.pointsUsed || 0);
      } else {
        setPreviousBalance(0);
        setLastInvoicePointsUsed(0);
      }
      // Reset pikat kur ndryshon klienti
      setUsePoints(false);
      setPointsToUse('');
    }
  }, [selectedClientId, invoices, initialData]);

  const subtotal = useMemo(() => invoiceItems.reduce((sum, item) => sum + item.total, 0), [invoiceItems]);
  const prevBalNum = typeof previousBalance === 'string' ? (parseFloat(previousBalance) || 0) : previousBalance;
  const paidNum = typeof amountPaid === 'string' ? (parseFloat(amountPaid) || 0) : amountPaid;
  const grandTotal = subtotal + prevBalNum;

  // Klienti i zgjedhur dhe pikat e tij
  const selectedClient = useMemo(() => clients.find(c => c.id === selectedClientId) || null, [clients, selectedClientId]);
  const clientAvailablePoints = selectedClient?.points || 0;
  // Klientët rastësorë/pakicë nuk marrin pikë besnikërie
  const isRetailClient = !selectedClientId || selectedClientId === 'manual'
    || normalize(clientName).includes('rastesor')
    || normalize(clientName).includes('pakice');
  const pointsValue = usePoints ? Math.min(Number(pointsToUse) || 0, clientAvailablePoints) * pointsRate : 0;
  const balanceDue = grandTotal - paidNum - pointsValue;
  const isSurplus = balanceDue < 0;

  const matchesFuzzy = (target: string, query: string) => {
    const qNorm = normalize(query.trim());
    if (!qNorm) return true;
    const targetNorm = normalize(target);
    return qNorm.split(/\s+/).filter(p => p.length > 0).every(part => targetNorm.includes(part));
  };

  // Shitjet totale për çdo artikull (për renditje)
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
      .filter(i => matchesFuzzy(`${i.name} ${i.code || ''}`, query))
      .sort((a, b) => (itemSalesCount[normalize(b.name.trim())] || 0) - (itemSalesCount[normalize(a.name.trim())] || 0))
      .filter(i => {
        const key = normalize(i.name.trim());
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 15);
  };

  const filteredClients = useMemo(() => {
    if (!clientName.trim() || selectedClientId) return [];
    return clients.filter(c => matchesFuzzy(`${c.name} ${c.city || ''}`, clientName)).slice(0, 10);
  }, [clients, clientName, selectedClientId]);

  const selectClient = (client: Client) => {
    setClientName(client.name);
    setSelectedClientId(client.id);
    setSelectedClientCode(client.code);
    setClientCity(client.city || '');
    setShipTo(client.address || client.city || '');
    setIsClientSearchActive(false);
  };

  const updateItem = (idx: number, updates: Partial<InvoiceItem>) => {
    setInvoiceItems(prev => prev.map((ii, i) => {
      if (i === idx) {
        const newItem = { ...ii, ...updates };
        const q = updates.quantity !== undefined ? (Number(updates.quantity) || 0) : ii.quantity;
        const p = updates.price !== undefined ? (Number(updates.price) || 0) : ii.price;
        newItem.total = q * p;
        return newItem;
      }
      return ii;
    }));
  };

  const removeItem = (idx: number) => {
    if (invoiceItems.length === 1) {
      setInvoiceItems([{ itemId: 'm-' + Date.now(), name: '', quantity: 0, price: 0, total: 0 }]);
    } else {
      setInvoiceItems(invoiceItems.filter((_, i) => i !== idx));
    }
  };

  const selectItemForInvoice = (idx: number, item: Item) => {
    let price = item.price;
    if (selectedClientId) {
      const pref = item.preferentialPrices?.find(p => p.clientId === selectedClientId);
      if (pref && pref.price !== item.price) price = pref.price;
    }
    // originalPrice nuk vendoset automatikisht — përdoruesi e aktivizon vetë me dot
    updateItem(idx, { itemId: item.id, name: item.name, price, originalPrice: undefined, code: item.code || undefined });
    setActiveItemSearchIdx(null);
    setTimeout(() => {
        qtyInputRefs.current[idx]?.focus();
        qtyInputRefs.current[idx]?.select();
    }, 50);
  };

  const addRow = () => {
    setInvoiceItems([...invoiceItems, { itemId: 'm-' + Date.now(), name: '', quantity: 0, price: 0, total: 0 }]);
    const nextIdx = invoiceItems.length;
    setTimeout(() => itemInputRefs.current[nextIdx]?.focus(), 50);
  };

  const handleItemKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const filtered = getFilteredItemsSorted(invoiceItems[idx].name);
    
    if (activeItemSearchIdx === idx && filtered.length > 0 && invoiceItems[idx].name.trim() !== '') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedItemIdx(prev => (prev + 1) % filtered.length);
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedItemIdx(prev => (prev - 1 + filtered.length) % filtered.length);
        return;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectItemForInvoice(idx, filtered[highlightedItemIdx]);
        return;
      } else if (e.key === 'Escape') {
        setActiveItemSearchIdx(null);
        return;
      }
    }

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.key === 'Enter') {
          qtyInputRefs.current[idx]?.focus();
          qtyInputRefs.current[idx]?.select();
      } else {
        if (idx < invoiceItems.length - 1) {
          itemInputRefs.current[idx + 1]?.focus();
        } else if (invoiceItems[idx].name.trim() !== '') {
          addRow();
        }
      }
    } else if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      itemInputRefs.current[idx - 1]?.focus();
    }
  };

  const handleNumericKeyDown = (e: React.KeyboardEvent, idx: number, type: 'qty' | 'price') => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.key === 'ArrowUp') {
        itemInputRefs.current[idx]?.focus();
      } else if (e.key === 'ArrowDown') {
        if (idx < invoiceItems.length - 1) {
          itemInputRefs.current[idx + 1]?.focus();
        } else if (invoiceItems[idx].name.trim() !== '') {
          addRow();
        }
      }
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      if (type === 'qty') {
        priceInputRefs.current[idx]?.focus();
        priceInputRefs.current[idx]?.select();
      } else {
        if (idx < invoiceItems.length - 1) {
          itemInputRefs.current[idx + 1]?.focus();
        } else if (invoiceItems[idx].name.trim() !== '') {
          addRow();
        }
      }
    }
  };

  const handleClientKeyDown = (e: React.KeyboardEvent) => {
    if (isClientSearchActive && filteredClients.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedClientIdx(prev => (prev + 1) % filteredClients.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedClientIdx(prev => (prev - 1 + filteredClients.length) % filteredClients.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        selectClient(filteredClients[highlightedClientIdx]);
      } else if (e.key === 'Escape') {
        setIsClientSearchActive(false);
      }
    }
  };

  const handleSaveInvoice = (isPaid: boolean = false, keepStatus: boolean = false) => {
    if (!clientName.trim()) return alert("Vendosni emrin e klientit.");

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    const finalSubtotal = Number(subtotal) || 0;
    const finalPrevBal = Number(prevBalNum) || 0;
    const finalPaid = isPaid ? (finalSubtotal + finalPrevBal) : paidNum;
    const finalBalanceDue = finalSubtotal + finalPrevBal - finalPaid;

    clearData(STORAGE_KEYS.DRAFT);

    // Kur jemi duke edituar një faturë ekzistuese, ruaj gjithmonë datën dhe statusin origjinal
    const isEditing = !!initialData;
    const computedStatus = (finalBalanceDue <= 0 || isPaid) ? 'E paguar' as const : 'Pa paguar' as const;
    const finalStatus = (isEditing || keepStatus) && initialData?.status ? initialData.status : computedStatus;
    const finalDate = invoiceDate || (isEditing ? initialData!.date : new Date().toLocaleDateString('en-CA'));

    const finalPointsUsed = usePoints ? Math.min(Number(pointsToUse) || 0, clientAvailablePoints) : 0;
    const finalPointsValue = finalPointsUsed * pointsRate;

    const payDateFinal = (() => {
      const today = new Date().toLocaleDateString('en-CA');
      // Data e ndryshuar nga përdoruesi ka përparësi
      if (paymentDate && paymentDate !== (initialData?.paymentDate || '')) return paymentDate;
      // Shumë e re e arkëtuar pa ndryshuar datën: sot (jo data e pagesës së mëparshme)
      if (initialData && finalPaid > originalAmountPaid.current) return today;
      // Pa arkëtim të ri: ruhet data e pagesës së fundit
      const kept = initialData ? buildPayments(initialData, finalPaid, finalDate) : [];
      return lastInvoicePaymentDate(kept) || paymentDate || finalDate.slice(0, 10);
    })();

    onSubmit({
      id: initialData?.id || Date.now().toString(),
      invoiceNumber,
      date: finalDate,
      clientId: selectedClientId || 'manual',
      clientCode: selectedClientCode || undefined,
      clientName,
      clientCity,
      clientPhone: shipTo,
      items: invoiceItems.filter(i => i.name.trim() !== ''),
      currency,
      subtotal: finalSubtotal,
      tax: 0,
      previousBalance: finalPrevBal,
      previousBalanceLabel: prevBalanceLabel,
      amountPaid: finalPaid,
      amountPaidLabel,
      total: finalSubtotal,
      status: finalStatus,
      notes: notes.trim() || undefined,
      pointsUsed: finalPointsUsed > 0 ? finalPointsUsed : undefined,
      pointsValue: finalPointsValue > 0 ? finalPointsValue : undefined,
      paymentDate: payDateFinal,
      payments: buildPayments(initialData, finalPaid, payDateFinal)
    });
  };

  const handleClearForm = () => {
    if(confirm("A jeni i sigurt që dëshironi të fshini të gjitha të dhënat e kësaj fature?")) {
      clearData(STORAGE_KEYS.DRAFT);
      setClientName('');
      setSelectedClientId(null);
      setSelectedClientCode(undefined);
      setClientCity('');
      setShipTo('');
      setInvoiceItems([{ itemId: 'm-' + Date.now(), name: '', quantity: 0, price: 0, total: 0 }]);
      setPreviousBalance(0);
      setAmountPaid(0);
      setNotes('');
      setLastSaved(null);
    }
  };

  const handleUndo = () => {
    if (!initialData) return;
    setClientName(initialData.clientName);
    setSelectedClientId(initialData.clientId);
    setSelectedClientCode(initialData.clientCode);
    setClientCity(initialData.clientCity || '');
    setShipTo(initialData.clientPhone || '');
    setInvoiceItems(initialData.items);
    setInvoiceNumber(initialData.invoiceNumber);
    setInvoiceDate(initialData.date);
    setPreviousBalance(initialData.previousBalance || 0);
    setAmountPaid(initialData.amountPaid || 0);
    setAdditionalPayment(0);
    setCurrency(initialData.currency || 'Lek');
    setPrevBalanceLabel(initialData.previousBalanceLabel || 'Gjendja (+)');
    setAmountPaidLabel(initialData.amountPaidLabel || 'Paguar (-)');
    setNotes(initialData.notes || '');
    setPaymentDate(initialData.paymentDate || '');
  };

  const currSymbol = currency === 'EUR' ? '€' : 'L';

  return (
    <>
    <div className="ig-wrap">

      {/* Edit Labels Panel – pa ndryshim funksional, stil i adapturuar */}
      {editLabels && (
        <div style={{ marginBottom: 24, background: '#EEF2FF', border: '1px solid #C7D2FE', padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#4338CA', textTransform: 'uppercase' }}>Edito Tekstet e Faturës</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => setEditLabels(false)} style={{ padding: '6px 12px', fontSize: 11, fontWeight: 600, background: '#fff', border: '1px solid #D9D2CA', cursor: 'pointer' }}>Anulo</button>
              <button onClick={saveLabelEdit} style={{ padding: '6px 14px', fontSize: 11, fontWeight: 600, background: '#4338CA', color: '#fff', border: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}><Save size={11}/> Ruaj</button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(160px,1fr))', gap: 12 }}>
            {([
              ['name','Emri i Biznesit'],['labelFature','Titulli Faturës'],['labelKlienti','Etiketa Klienti'],
              ['labelArtikulli','Etiketa Artikulli'],['labelSasia','Etiketa Sasia'],['labelCmimi','Etiketa Çmimi'],
              ['labelTotali','Etiketa Totali'],['labelNentotali','Etiketa Nëntotali'],['labelGjendja','Etiketa Gjendja'],
              ['labelPaguar','Etiketa Paguar'],['labelDetyrimi','Etiketa Detyrimi'],['labelTeprica','Etiketa Teprica'],
              ['labelFaleminderit','Teksti Faleminderit'],
            ] as [keyof BusinessConfig, string][]).map(([key, label]) => (
              <div key={key}>
                <p style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.14em', color: '#6E6764', textTransform: 'uppercase', marginBottom: 4 }}>{label}</p>
                <input style={{ width: '100%', boxSizing: 'border-box', padding: '6px 8px', fontSize: 12, background: '#fff', border: '1px solid #C7D2FE', outline: 'none' }} value={ld(key)} onChange={e => setLabelDraft(d => ({ ...d, [key]: e.target.value }))} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Fleta e bardhë ── */}
      <div className="ig-sheet">

        {/* Koka */}
        <section className="ig-head">
          <div className="ig-head-left">
            <label className="ig-company-row">
              <input
                type="text"
                aria-label="Emri i kompanisë"
                className="ig-company-input"
                value={business?.name || 'INTAL ALBANIA'}
                onChange={e => onUpdateBusiness?.({ name: e.target.value })}
              />
              {onUpdateBusiness && !editLabels && (
                <button onClick={enterLabelEdit} title="Edito tekstet" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}>
                  <Pencil size={16} className="ig-company-edit-icon" />
                </button>
              )}
            </label>
            <div className="ig-date-line">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#CB2030" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              <span>FATURË: {formatDateDisplay(invoiceDate)}</span>
              {lastSaved && !initialData && (
                <span style={{ fontSize: 11, fontWeight: 700, color: '#1F6B45', background: '#ECFDF5', padding: '2px 10px', border: '1px solid #A9CBB8' }}>{lastSaved}</span>
              )}
            </div>
          </div>

          <div className="ig-head-right">
            <div className="ig-top-actions">
              {initialData ? (
                <>
                  <button onClick={handleUndo} className="ig-btn-clear">
                    <RotateCcw size={15}/> UNDO
                  </button>
                  <button onClick={() => handleSaveInvoice(false, true)} className="ig-btn-clear" style={{ background: '#1C1A1A', color: '#fff' }}>
                    <Save size={14}/> RUAJ
                  </button>
                </>
              ) : (
                <button onClick={handleClearForm} className="ig-btn-clear">
                  <RotateCcw size={15}/> PASTRO
                </button>
              )}
              <h2 className="ig-h2">FATURË</h2>
            </div>

            <div className="ig-controls">
              <div className="ig-currency" role="group" aria-label="Monedha">
                <button type="button" className="ig-currency-btn" aria-pressed={currency === 'Lek'} onClick={() => setCurrency('Lek')}>LEK</button>
                <button type="button" className="ig-currency-btn" aria-pressed={currency === 'EUR'} onClick={() => setCurrency('EUR')}>EUR</button>
              </div>
              <label className="ig-nr-box">
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Numri i faturës"
                  className="ig-nr-input"
                  value={invoiceNumber}
                  onChange={e => setInvoiceNumber(e.target.value)}
                />
              </label>
            </div>
          </div>
        </section>

        {/* Klienti / Kontakti / Data */}
        <section className="ig-meta-grid">
          <label className="ig-field">
            <span className="ig-label">KLIENTI {selectedClientId && <CheckCircle2 size={12} style={{ display: 'inline', color: '#1F6B45', marginLeft: 6 }}/>}</span>
            <div style={{ position: 'relative' }}>
              <textarea
                className={`ig-textarea${selectedClientId ? ' ig-sel' : ''}`}
                placeholder="Emri i klientit..."
                value={clientName}
                onChange={e => { setClientName(e.target.value); if (selectedClientId) { setSelectedClientId(null); setSelectedClientCode(undefined); } setIsClientSearchActive(true); }}
                onFocus={() => setIsClientSearchActive(true)}
                onKeyDown={handleClientKeyDown}
              />
              {isClientSearchActive && filteredClients.length > 0 && (
                <div style={{ position: 'absolute', top: '100%', left: 0, minWidth: 320, width: '100%', background: '#fff', border: '2px solid #CB2030', boxShadow: '0 8px 32px rgba(0,0,0,.14)', zIndex: 9999, marginTop: 4 }}>
                  <div style={{ padding: '8px 16px', borderBottom: '1px solid #ECE7E0', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Users size={14} style={{ color: '#CB2030' }}/>
                    <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.16em', color: '#CB2030', textTransform: 'uppercase' }}>Zgjidh Klientin</span>
                  </div>
                  {filteredClients.map((c, cidx) => (
                    <button key={c.id} onMouseDown={() => selectClient(c)} onMouseEnter={() => setHighlightedClientIdx(cidx)}
                      style={{ width: '100%', textAlign: 'left', padding: '10px 16px', border: 0, display: 'flex', flexDirection: 'column', cursor: 'pointer', background: highlightedClientIdx === cidx ? '#CB2030' : '#fff', color: highlightedClientIdx === cidx ? '#fff' : '#1C1A1A' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase' }}>{c.name}</span>
                      <span style={{ fontSize: 11, color: highlightedClientIdx === cidx ? 'rgba(255,255,255,.75)' : '#6E6764' }}>{c.city || '---'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </label>

          <label className="ig-field">
            <span className="ig-label">KONTAKTI</span>
            <textarea className="ig-textarea" value={shipTo} onChange={e => setShipTo(e.target.value)} />
          </label>

          <label className="ig-field">
            <span className="ig-label">DATA E FATURËS</span>
            <input type="date" max="9999-12-31" className="ig-date-input" value={invoiceDate.split('T')[0]} onChange={e => setInvoiceDate(`${e.target.value}T00:00:00`)} />
          </label>

          {/* Data e pagesës – vetëm kur edito faturë ekzistuese */}
          {initialData && (
            <label className="ig-field">
              <span className="ig-label" style={{ color: '#1F6B45' }}>DATA E PAGESËS</span>
              <input type="date" max="9999-12-31" className="ig-date-input" style={{ borderColor: '#A9CBB8', color: '#1F6B45' }} value={paymentDate} onChange={e => setPaymentDate(e.target.value)} />
              {paymentDate && (
                <button onClick={() => setPaymentDate('')} style={{ fontSize: 11, color: '#6E6764', background: 'none', border: 0, cursor: 'pointer', textAlign: 'left', padding: 0 }}>× Hiq datën</button>
              )}
            </label>
          )}
        </section>

        {/* Tabela */}
        <section className="ig-table-wrap">
          <table className="ig-table">
            <thead>
              <tr>
                <th style={{ width: '48%', paddingLeft: 14 }}>ARTIKULLI</th>
                <th className="ig-th-r" style={{ width: '14%' }}>SASIA</th>
                <th className="ig-th-r" style={{ width: '16%' }}>ÇMIMI ({currSymbol})</th>
                <th className="ig-th-r" style={{ width: '16%' }}>SHUMA</th>
                <th style={{ width: '6%' }} aria-label="Fshi"></th>
              </tr>
            </thead>
            <tbody>
              {invoiceItems.map((item, idx) => (
                <tr key={idx}>
                  <td style={{ paddingLeft: 0 }}>
                    {(() => {
                      const isRegistered = !item.name.trim() || items.some(i => normalize(i.name.trim()) === normalize(item.name.trim()));
                      return (
                        <div style={{ position: 'relative' }}>
                          <input
                            ref={el => { itemInputRefs.current[idx] = el; }}
                            className="ig-item-input"
                            style={!isRegistered && item.name.trim() ? { color: '#CB2030' } : undefined}
                            value={item.name}
                            placeholder="KËRKO ARTIKULLIN..."
                            onChange={e => { updateItem(idx, { name: e.target.value, itemId: 'm-' + Date.now() }); setActiveItemSearchIdx(idx); setHighlightedItemIdx(0); }}
                            onFocus={e => { setActiveItemSearchIdx(idx); (e.target as HTMLInputElement).select(); }}
                            onBlur={() => setTimeout(() => { if (activeItemSearchIdx === idx) setActiveItemSearchIdx(null); }, 200)}
                            onKeyDown={e => handleItemKeyDown(e, idx)}
                          />
                          {!isRegistered && item.name.trim() && (
                            <p style={{ fontSize: 9, color: '#CB2030', fontWeight: 700, margin: '2px 0 0 14px', textTransform: 'uppercase' }}>⚠ Artikull i paregjistruar</p>
                          )}
                          {/* Dropdown artikujt – position:fixed për të mos u prerë */}
                          {activeItemSearchIdx === idx && item.name.trim() !== '' && dropdownPos && (
                            <div style={{ position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, zIndex: 9999999, background: '#fff', border: '2px solid #CB2030', boxShadow: '0 20px 50px rgba(0,0,0,.18)', overflow: 'hidden' }}>
                              <div style={{ padding: '8px 16px', background: '#FEF2F2', borderBottom: '1px solid #FECACA', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <PackageSearch size={14} style={{ color: '#CB2030' }}/>
                                  <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.2em', color: '#CB2030', textTransform: 'uppercase' }}>Zgjidh Artikullin</span>
                                </div>
                                <span style={{ fontSize: 9, color: '#6E6764' }}>Enter për të zgjedhur</span>
                              </div>
                              <div style={{ maxHeight: 350, overflowY: 'auto' }}>
                                {getFilteredItemsSorted(item.name).map((i, sIdx) => (
                                  <button key={i.id} onMouseDown={e => { e.preventDefault(); selectItemForInvoice(idx, i); }} onMouseEnter={() => setHighlightedItemIdx(sIdx)}
                                    style={{ width: '100%', textAlign: 'left', padding: '10px 16px', border: 0, borderBottom: '1px solid #FAF8F5', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', background: highlightedItemIdx === sIdx ? '#CB2030' : '#fff', color: highlightedItemIdx === sIdx ? '#fff' : '#1C1A1A' }}>
                                    <div>
                                      <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase' }}>{i.name}</div>
                                      <div style={{ fontSize: 10, color: highlightedItemIdx === sIdx ? 'rgba(255,255,255,.7)' : '#6E6764' }}>{i.code ? `${i.code} · ` : ''}{i.unit}</div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                      <div style={{ fontSize: 9, color: highlightedItemIdx === sIdx ? 'rgba(255,255,255,.7)' : '#6E6764', textTransform: 'uppercase' }}>Çmimi</div>
                                      <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{i.price.toLocaleString()} L</div>
                                    </div>
                                  </button>
                                ))}
                                {getFilteredItemsSorted(item.name).length === 0 && (
                                  <div style={{ padding: '20px 16px', textAlign: 'center' }}>
                                    <p style={{ fontSize: 11, color: '#6E6764', fontStyle: 'italic', marginBottom: 12 }}>Ky artikull nuk ekziston</p>
                                    {onAddItem && (
                                      <button onMouseDown={e => { e.preventDefault(); setQuickAddItem({ name: item.name, idx }); setQuickAddForm({ unit: 'copë', price: 0, purchasePrice: 0 }); setActiveItemSearchIdx(null); }}
                                        style={{ background: '#CB2030', color: '#fff', border: 0, padding: '8px 16px', fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                        <Plus size={13}/> Ta shtojmë?
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </td>

                  <td style={{ width: '14%' }}>
                    <input
                      ref={el => { qtyInputRefs.current[idx] = el; }}
                      type="number"
                      className="ig-num-input"
                      value={item.quantity === 0 ? '' : item.quantity}
                      placeholder="0"
                      onFocus={e => (e.target as HTMLInputElement).select()}
                      onChange={e => updateItem(idx, { quantity: parseFloat(e.target.value) || 0 })}
                      onKeyDown={e => handleNumericKeyDown(e, idx, 'qty')}
                    />
                  </td>

                  <td style={{ width: '16%', position: 'relative' }}>
                    {/* Dot toggle çmimi real */}
                    {(() => {
                      const catalogItem = items.find(i => i.id === item.itemId);
                      if (!catalogItem) return null;
                      const prefPrice = catalogItem?.preferentialPrices?.find(p => p.clientId === selectedClientId);
                      const catalogPrice = prefPrice ? prefPrice.price : catalogItem.price;
                      const hasPref = !!(prefPrice && prefPrice.price !== catalogItem.price);
                      const priceChanged = item.price > 0 && item.price !== catalogPrice;
                      if (!hasPref && !priceChanged) return null;
                      const isActive = !!(item.originalPrice && item.originalPrice !== item.price);
                      return (
                        <button type="button" title={isActive ? 'Mos shfaq çmimin real' : 'Shfaq çmimin real në faturë'}
                          onClick={() => updateItem(idx, { originalPrice: isActive ? undefined : catalogPrice })}
                          style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', width: 8, height: 8, borderRadius: '50%', background: isActive ? '#4f46e5' : '#D9D2CA', border: 'none', cursor: 'pointer', padding: 0, zIndex: 1, boxShadow: isActive ? '0 0 0 3px rgba(79,70,229,0.2)' : 'none' }}
                        />
                      );
                    })()}
                    <input
                      ref={el => { priceInputRefs.current[idx] = el; }}
                      type="number"
                      className="ig-num-input"
                      value={item.price === 0 ? '' : item.price}
                      placeholder="0.00"
                      onFocus={e => (e.target as HTMLInputElement).select()}
                      onChange={e => {
                        const newPrice = parseFloat(e.target.value) || 0;
                        const catalogItem = items.find(i => i.id === item.itemId);
                        const prefPrice = catalogItem?.preferentialPrices?.find(p => p.clientId === selectedClientId);
                        const catalogPrice = prefPrice ? prefPrice.price : catalogItem?.price;
                        const newOriginal = (catalogPrice && newPrice !== catalogPrice && item.originalPrice) ? item.originalPrice : (newPrice === catalogPrice ? undefined : item.originalPrice);
                        updateItem(idx, { price: newPrice, originalPrice: newOriginal });
                      }}
                      onKeyDown={e => handleNumericKeyDown(e, idx, 'price')}
                    />
                  </td>

                  <td className="ig-row-total">{item.total.toLocaleString()}</td>

                  <td style={{ textAlign: 'right' }}>
                    <button className="ig-btn-del" onClick={() => removeItem(idx)} aria-label="Fshi rreshtin">
                      <Trash2 size={18}/>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Zona poshtë */}
        <section className="ig-bottom">

          {/* Kolona majtas */}
          <div className="ig-left-col">
            <button className="ig-btn-add-row" onClick={addRow}>
              <Plus size={16}/> SHTO RRESHT TË RI
            </button>

            <div className="ig-notes-wrap">
              <span className="ig-notes-label">
                <MessageSquareText size={16}/>
                SHËNIME PËR KËTË FATURË
              </span>
              <textarea
                className="ig-notes-textarea"
                placeholder="Shkruaj shënime shtesë këtu..."
                value={notes}
                onChange={e => setNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Kolona djathtas */}
          <div className="ig-right-col">
            <h3 className="ig-calc-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/></svg>
              LLOGARITJA FINALE
            </h3>

            {/* Nëntotali */}
            <div className="ig-trow">
              <span className="ig-trow-label">NËNTOTALI:</span>
              <span className="ig-trow-value">{subtotal.toLocaleString()} {currSymbol}</span>
            </div>

            {/* Gjendja */}
            <div className="ig-trow-input">
              <label className="ig-trow-input-label amber" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Coins size={17}/>
                <input
                  className="bg-transparent border-none outline-none text-xs font-semibold uppercase"
                  style={{ color: 'var(--ig-amber)', letterSpacing: '0.12em', width: 'auto' }}
                  value={prevBalanceLabel}
                  onChange={e => setPrevBalanceLabel(e.target.value)}
                />
              </label>
              <input
                type="number"
                className="ig-field-input amber"
                placeholder="0"
                value={previousBalance}
                onFocus={e => (e.target as HTMLInputElement).select()}
                onChange={e => setPreviousBalance(e.target.value)}
              />
            </div>

            {/* Paguar */}
            <div className="ig-trow-input" style={{ borderBottom: 0 }}>
              <label className="ig-trow-input-label green" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Wallet size={17}/>
                <input
                  className="bg-transparent border-none outline-none text-xs font-semibold uppercase"
                  style={{ color: 'var(--ig-green)', letterSpacing: '0.12em', width: 'auto' }}
                  value={amountPaidLabel}
                  onChange={e => setAmountPaidLabel(e.target.value)}
                />
              </label>
              <input
                type="number"
                className="ig-field-input green"
                placeholder="0"
                value={amountPaid}
                onFocus={e => (e.target as HTMLInputElement).select()}
                onChange={e => setAmountPaid(e.target.value)}
              />
            </div>

            {/* Pikat e besnikërisë */}
            {!isRetailClient && lastInvoicePointsUsed > 0 && clientAvailablePoints >= 0 && !usePoints && (
              <div style={{ marginTop: 8, padding: '10px 14px', border: '1px solid #DFC78F', background: '#FFFBEB', display: 'flex', alignItems: 'center', gap: 10 }}>
                <Star size={15} style={{ color: '#8A5A07', flexShrink: 0 }} fill="currentColor"/>
                <div>
                  <p style={{ fontSize: 10, fontWeight: 700, color: '#8A5A07', textTransform: 'uppercase', letterSpacing: '0.1em', margin: 0 }}>Pikë të zbritura: {lastInvoicePointsUsed} · Gjendja: {clientAvailablePoints} pikë</p>
                </div>
              </div>
            )}

            {!isRetailClient && clientAvailablePoints > 0 && (() => {
              const pointsNum = Number(pointsToUse) || 0;
              const pointsExceed = usePoints && pointsNum > clientAvailablePoints;
              const remainingPoints = clientAvailablePoints - Math.min(pointsNum, clientAvailablePoints);
              return (
                <div className="ig-points-wrap" style={{ marginTop: 8, borderColor: pointsExceed ? '#FECACA' : usePoints ? '#DFC78F' : '#D9D2CA' }}>
                  <div className="ig-points-header" onClick={() => setUsePoints(u => !u)}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Star size={15} style={{ color: usePoints ? (pointsExceed ? '#CB2030' : '#8A5A07') : '#6E6764' }} fill={usePoints ? 'currentColor' : 'none'}/>
                      <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: pointsExceed ? '#CB2030' : '#8A5A07' }}>Pikë Besnikërie</span>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', background: pointsExceed ? '#FECACA' : '#FEF3C7', color: pointsExceed ? '#CB2030' : '#8A5A07' }}>{clientAvailablePoints} pikë</span>
                    </div>
                    <div style={{ width: 36, height: 20, borderRadius: 10, background: usePoints ? (pointsExceed ? '#CB2030' : '#8A5A07') : '#D9D2CA', display: 'flex', alignItems: 'center', padding: '0 2px', flexShrink: 0 }}>
                      <div style={{ width: 16, height: 16, borderRadius: '50%', background: '#fff', transition: 'transform .2s', transform: usePoints ? 'translateX(16px)' : 'translateX(0)' }}/>
                    </div>
                  </div>
                  {usePoints && (
                    <div className="ig-points-body">
                      <div style={{ display: 'flex', gap: 8 }}>
                        <div style={{ flex: 1 }}>
                          <label style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: pointsExceed ? '#CB2030' : '#8A5A07', textTransform: 'uppercase' }}>Pikë për shlyerje</label>
                          <input type="number" min={1} className="ig-points-input" style={{ marginTop: 4, borderColor: pointsExceed ? '#FECACA' : undefined, color: pointsExceed ? '#CB2030' : undefined }} placeholder="0" value={pointsToUse} onChange={e => setPointsToUse(e.target.value === '' ? '' : Number(e.target.value))}/>
                        </div>
                        <div style={{ width: 88 }}>
                          <label style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: '#8A5A07', textTransform: 'uppercase' }}>1 Pikë = L</label>
                          <input type="number" min={1} className="ig-points-input" style={{ marginTop: 4 }} value={pointsRate} onChange={e => setPointsRate(Number(e.target.value) || 1)}/>
                        </div>
                      </div>
                      {pointsExceed && <p style={{ fontSize: 11, fontWeight: 700, color: '#CB2030', margin: 0 }}>⚠ Tejkalon gjendjen! Maks: {clientAvailablePoints} pikë</p>}
                      {!pointsExceed && pointsValue > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: '#8A5A07' }}>
                          <span>Zbritje nga pikat:</span><span>-{pointsValue.toLocaleString()} L</span>
                        </div>
                      )}
                      {usePoints && pointsNum > 0 && !pointsExceed && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: '#6E6764' }}>
                          <span>Pikë mbetëse:</span><span>{remainingPoints} pikë</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Blloku i detyrimit */}
            <div className={`ig-due-block${isSurplus ? ' surplus' : ''}`}>
              <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span className="ig-due-label-sm">{isSurplus ? 'TEPRICA NË FAVOR' : 'DETYRIMI PËRFUNDIMTAR'}</span>
                <div className="ig-due-amount-row" aria-live="polite">
                  <span className="ig-due-amount">{Math.abs(balanceDue).toLocaleString()}</span>
                  <span className="ig-due-currency">{currency === 'EUR' ? 'EUR' : 'LEK'}</span>
                </div>
              </div>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#6E6764" strokeWidth="1.1" strokeLinecap="round" aria-hidden="true" style={{ flexShrink: 0 }}><rect x="5" y="3" width="14" height="18"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/></svg>
            </div>

            {/* Butonat */}
            {(() => {
              const pointsExceedSave = usePoints && (Number(pointsToUse) || 0) > clientAvailablePoints;
              return (
                <div className="ig-actions">
                  <button className={`ig-btn-save red`} disabled={pointsExceedSave} onClick={() => !pointsExceedSave && handleSaveInvoice(false)}>
                    <CheckCircle2 size={19}/> RUAJ FATURËN
                  </button>
                  <button className={`ig-btn-save green`} disabled={pointsExceedSave} onClick={() => !pointsExceedSave && handleSaveInvoice(true)}>
                    <CheckCheck size={20}/> RUAJ SI TË PAGUAR
                  </button>
                </div>
              );
            })()}
          </div>
        </section>
      </div>{/* /ig-sheet */}
    </div>{/* /ig-wrap */}

    {/* Quick-add artikull – pa ndryshim */}
    {quickAddItem && (
      <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="bg-[#D81B60]/10 p-2 rounded-xl"><Package size={20} className="text-[#D81B60]" /></div>
            <div>
              <h3 className="font-black text-slate-900 uppercase text-sm">Shto Artikull të Ri</h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Artikulli nuk është i regjistruar</p>
            </div>
          </div>
          <div className="bg-slate-50 px-4 py-3 rounded-xl">
            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Emri</p>
            <p className="font-black text-slate-900 uppercase text-sm">{quickAddItem.name}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Njësia</label>
              <select className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-black text-sm outline-none" value={quickAddForm.unit} onChange={e => setQuickAddForm(f => ({ ...f, unit: e.target.value }))}>
                <option value="copë">Copë</option><option value="kg">Kg</option><option value="litër">Litër</option><option value="pako">Pako</option>
              </select>
            </div>
            <div>
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Kosto Blerje</label>
              <input type="number" step="0.01" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-black text-sm outline-none" value={quickAddForm.purchasePrice || ''} onChange={e => setQuickAddForm(f => ({ ...f, purchasePrice: parseFloat(e.target.value) || 0 }))} placeholder="0" />
            </div>
          </div>
          <div>
            <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Çmimi i Shitjes (Lek)</label>
            <input type="number" step="0.01" autoFocus className="w-full p-3 bg-slate-50 border-2 border-[#D81B60]/30 focus:border-[#D81B60] rounded-xl font-black text-lg text-emerald-600 outline-none transition-all" value={quickAddForm.price || ''} onChange={e => setQuickAddForm(f => ({ ...f, price: parseFloat(e.target.value) || 0 }))} placeholder="0" />
          </div>
          <div className="flex gap-3 pt-2">
            <button onClick={() => setQuickAddItem(null)} className="flex-1 py-3 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-slate-50 rounded-xl hover:bg-slate-100 transition-all">Anulo</button>
            <button onClick={() => { if (!quickAddItem || !onAddItem) return; const newItem: Item = { id: Date.now().toString(), name: quickAddItem.name, unit: quickAddForm.unit, price: quickAddForm.price, purchasePrice: quickAddForm.purchasePrice, preferentialPrices: [] }; onAddItem(newItem); selectItemForInvoice(quickAddItem.idx, newItem); setQuickAddItem(null); }} className="flex-1 bg-[#D81B60] text-white py-3 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-[#AD1457] transition-all">
              Shto &amp; Zgjidh
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};

export default InvoiceGenerator;
