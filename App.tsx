
import React, { useState, useEffect, useMemo, useRef, useCallback, Component } from 'react';

class ErrorBoundary extends Component<{children: React.ReactNode}, {error: string | null}> {
  state = { error: null };
  static getDerivedStateFromError(e: Error) { return { error: e.message }; }
  render() {
    if (this.state.error) return (
      <div style={{padding:32,fontFamily:'monospace',background:'#0f172a',color:'#f87171',minHeight:'100vh'}}>
        <h2 style={{color:'#fbbf24'}}>App Error</h2>
        <pre style={{whiteSpace:'pre-wrap'}}>{this.state.error}</pre>
        <button onClick={() => { localStorage.removeItem('intal_session'); window.location.reload(); }}
          style={{marginTop:16,padding:'8px 16px',background:'#D81B60',color:'white',border:'none',borderRadius:8,cursor:'pointer'}}>
          Dil dhe rihap
        </button>
      </div>
    );
    return this.props.children;
  }
}
import {
  LayoutDashboard, FileText, Users, Package, PlusCircle,
  Menu, Settings, X as CloseIcon, Warehouse, ArrowLeft, LogOut, Loader2, Shield, WifiOff, Wifi, Download, Wallet, Briefcase
} from 'lucide-react';
import { Client, Item, Invoice, StockEntry, View, BusinessConfig, InvoiceItem, CashEntry } from './types';
import { clearData, STORAGE_KEYS, normalize } from './utils/storage';
import { buildPayments, withPaymentHistory, addReceipt, removeReceipt } from './utils/payments';
import { buildUndoEntry, applyUndo, UndoEntry } from './utils/undo';
import { local, touchNow, preloadUserData, electronLoadAll } from './utils/localDb';
import { fsApiSupported, loadSavedFileHandle, pickSaveFile, clearFileHandle, hasFileHandle, writeToFile } from './utils/fileSync';
import { cloudLogout, cloudOnAuthChange } from './utils/cloudSync';
import { getLocalSession, clearLocalSession, setLocalSession, GUEST_USER } from './components/AuthScreen';
import { loadFromSupabase, syncAll, syncOne, deleteOne } from './src/lib/sync';

import Dashboard       from './components/Dashboard';
import ClientManager   from './components/ClientManager';
import ItemManager     from './components/ItemManager';
import InvoiceGenerator from './components/InvoiceGenerator';
import InvoiceHistory  from './components/InvoiceHistory';
import InvoicePreview  from './components/InvoicePreview';
import SettingsPanel   from './components/SettingsPanel';
import StockEntryManager   from './components/StockEntryManager';
import StockEntryGenerator from './components/StockEntryGenerator';
import ClientProfile   from './components/ClientProfile';
import './components/ClientProfile.css';
import './components/PageUI.css';
import ItemProfile     from './components/ItemProfile';
import StockEntryPreview from './components/StockEntryPreview';
import AuthScreen      from './components/AuthScreen';
import AdminPanel      from './components/AdminPanel';
import QRSyncModal    from './components/QRSyncModal';
import Arka           from './components/Arka';
import Operative      from './components/Operative';

const DEFAULT_CONFIG: BusinessConfig = {
  name: '', nipt: '',
  address: '', phone: '', email: '',
  website: '', slogan: ''
};

const App: React.FC = () => {
  // ─── Auth (lokal) ──────────────────────────────────────────────────────────
  const [session,   setSession]  = useState<{ user: { id: string; username: string } } | null | undefined>(undefined);
  const [dataReady, setDataReady] = useState(false);
  const isGuest = session?.user.id === 'guest';

  // ─── Data ──────────────────────────────────────────────────────────────────
  const [clients,      setClients]      = useState<Client[]>([]);
  const [items,        setItems]        = useState<Item[]>([]);
  const [invoices,     setInvoices]     = useState<Invoice[]>([]);
  const [undoStack,    setUndoStack]    = useState<UndoEntry[]>([]);
  const [redoStack,    setRedoStack]    = useState<UndoEntry[]>([]);
  const [stockEntries, setStockEntries] = useState<StockEntry[]>([]);
  const [cashEntries,  setCashEntries]  = useState<CashEntry[]>([]);
  const [config,       setConfig]       = useState<BusinessConfig>(DEFAULT_CONFIG);

  // ─── UI state ──────────────────────────────────────────────────────────────
  const [currentView,           setCurrentView]           = useState<View>('dashboard');
  const [viewHistory,           setViewHistory]           = useState<View[]>(['dashboard']);
  const [previewInvoice,        setPreviewInvoice]        = useState<Invoice | null>(null);
  const [previewInvoiceList,    setPreviewInvoiceList]    = useState<Invoice[]>([]);
  const [previewStockEntry,     setPreviewStockEntry]     = useState<StockEntry | null>(null);
  const [editInvoice,           setEditInvoice]           = useState<Invoice | null>(null);
  const [invoicesInitialFilter, setInvoicesInitialFilter] = useState<string | undefined>(undefined);
  const [invoiceTabs, setInvoiceTabs] = useState<{id: string; invoiceNumber: string; editInv: Invoice|null}[]>([]);
  const [activeTabId,  setActiveTabId]  = useState<string>('');
  const [showQRSync, setShowQRSync] = useState(false);
  const [editStockEntry,        setEditStockEntry]        = useState<StockEntry | null>(null);
  const [selectedProfileClient, setSelectedProfileClient] = useState<Client | null>(null);
  const [selectedProfileItem,   setSelectedProfileItem]   = useState<Item | null>(null);
  const [profileItemInitialTab, setProfileItemInitialTab] = useState<'shitje'|'hyrje'|'profil'>('shitje');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [saveIndicator, setSaveIndicator] = useState<'saving'|'saved'|'idle'>('idle');
  const saveIndicatorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fileSyncActive, setFileSyncActive] = useState(false);

  const mainRef         = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Record<string, number>>({});

  // ─── Ngarko të dhënat nga IndexedDB → memCache → state ──────────────────────
  const loadAllData = useCallback(async (userId: string) => {
    // Electron: ngarko skedarin JSON para çdo gjëje tjetër
    await electronLoadAll();
    // Prit që IDB/localStorage të ngarkohet në memCache para leximeve sinkrone
    await preloadUserData(userId);
    // File System Access: rikthe lidhjen me skedarin e zgjedhur
    const ok = await loadSavedFileHandle();
    setFileSyncActive(ok);

    let invs  = local.getAll<Invoice>(userId, 'invoices');
    let cls   = local.getAll<Client>(userId, 'clients');
    let itms  = local.getAll<Item>(userId, 'items');
    let stock = local.getAll<StockEntry>(userId, 'stock_entries');
    let cash  = local.getAll<CashEntry>(userId, 'cash_entries');
    let cfg   = local.getConfig(userId);

    // Nëse nuk ka të dhëna nën UUID-in e ri, kërko nën çelësat e vjetër lokal
    if (invs.length === 0 && cls.length === 0 && itms.length === 0) {
      const oldKeys = Object.keys(localStorage)
        .filter(k => k.startsWith('intal_') && k.endsWith('_invoices') && !k.includes(userId))
        .map(k => k.replace('intal_', '').replace('_invoices', ''));
      for (const oldId of oldKeys) {
        const oldInvs = local.getAll<Invoice>(oldId, 'invoices');
        if (oldInvs.length > 0) {
          invs  = oldInvs;
          cls   = local.getAll<Client>(oldId, 'clients');
          itms  = local.getAll<Item>(oldId, 'items');
          stock = local.getAll<StockEntry>(oldId, 'stock_entries');
          cash  = local.getAll<CashEntry>(oldId, 'cash_entries');
          cfg   = local.getConfig(oldId) ?? cfg;
          console.log('[Migration] Gjeta të dhëna nën çelës të vjetër:', oldId, 'faturat:', invs.length);
          break;
        }
      }
    }

    // Ngarko nga Supabase: merr cloud vetëm nëse local është bosh
    const localIsEmpty = invs.length === 0 && cls.length === 0 && itms.length === 0;
    if (localIsEmpty) {
      const cloud = await loadFromSupabase(userId);
      if (cloud) {
        if ((cloud.clients?.length ?? 0) > 0) { cls = cloud.clients!; local.setAllSilent(userId, 'clients', cls); }
        if ((cloud.items?.length ?? 0) > 0) { itms = cloud.items!; local.setAllSilent(userId, 'items', itms); }
        if ((cloud.invoices?.length ?? 0) > 0) { invs = cloud.invoices!; local.setAllSilent(userId, 'invoices', invs); }
        if ((cloud.stockEntries?.length ?? 0) > 0) { stock = cloud.stockEntries!; local.setAllSilent(userId, 'stock_entries', stock); }
        if ((cloud.cashEntries?.length ?? 0) > 0) { cash = cloud.cashEntries!; local.setAllSilent(userId, 'cash_entries', cash); }
        if (cloud.business) { cfg = cloud.business; }
      }
    } else {
      // Local ka të dhëna — sync ato drejt Supabase
      syncAll({ clients: cls, items: itms, invoices: invs, stockEntries: stock, cashEntries: cash, business: cfg ?? DEFAULT_CONFIG }, userId);
    }

    setClients(cls);
    setItems(itms);
    setInvoices(invs);
    setStockEntries(stock);
    setCashEntries(cash);
    if (cfg) setConfig({ ...DEFAULT_CONFIG, ...cfg });
    setDataReady(true);
    if (invs.length > 0 || cls.length > 0 || itms.length > 0) touchNow();
  }, []);

  // ─── Supabase background sync ────────────────────────────────────────────
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!dataReady || !session) return;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncAll({ clients, items, invoices, stockEntries, cashEntries, business: config });
    }, 2000); // debounce 2 sekonda pas çdo ndryshimi
    return () => { if (syncTimer.current) clearTimeout(syncTimer.current); };
  }, [clients, items, invoices, stockEntries, cashEntries, config, dataReady, session]); // eslint-disable-line

  // ─── Auth: ngarko sesionin ────────────────────────────────────────────────
  useEffect(() => {
    const cached = getLocalSession();
    // Auth lokal — pa Firebase
    const unsub = cloudOnAuthChange(async (localUser) => {
      if (!localUser) {
        if (cached) clearLocalSession();
        setSession(null);
        setDataReady(true);
        return;
      }
      const uid      = localUser.uid;
      const username = localUser.username;
      setSession({ user: { id: uid, username: cached?.username || username } });
      loadAllData(uid);
    });
    return unsub;
  }, [loadAllData]); // eslint-disable-line

  // ─── Migrim: cakto kode klientëve ekzistues pa kod ───────────────────────
  useEffect(() => {
    if (!session || !dataReady || !clients.length) return;
    const needsCode = clients.some(c => !c.code);
    if (!needsCode) return;
    let counter = clients
      .map(c => parseInt((c.code || '').replace('KL', '')) || 0)
      .reduce((a, b) => Math.max(a, b), 0);
    const updated = clients.map(c => {
      if (c.code) return c;
      counter++;
      return { ...c, code: 'KL' + String(counter).padStart(3, '0') };
    });
    setClients(updated);
    local.setAllSilent(session.user.id, 'clients', updated);
    // Gjithashtu lidh faturat ekzistuese me kodet e klientëve
    const codeMap = new Map(updated.map(c => [c.id, c.code!]));
    const updatedInvoices = invoices.map(inv => {
      if (inv.clientCode) return inv; // tashmë ka kod
      if (inv.clientId && inv.clientId !== 'manual' && codeMap.has(inv.clientId)) {
        return { ...inv, clientCode: codeMap.get(inv.clientId) };
      }
      return inv;
    });
    const hasChange = updatedInvoices.some((inv, i) => inv !== invoices[i]);
    if (hasChange) {
      setInvoices(updatedInvoices);
      local.setAllSilent(session.user.id, 'invoices', updatedInvoices);
    }
  }, [dataReady]); // eslint-disable-line

  // ─── Rillogarit statuset e TË GJITHA faturave (për të gjithë klientët) ───────
  const recalcAllStatuses = (allInvoices: Invoice[]): Invoice[] => {
    const getDebt = (inv: Invoice) => (Number(inv.subtotal) + Number(inv.previousBalance || 0)) - Number(inv.amountPaid || 0);
    // Rregulli FIKS: grupohen VETEM faturat me te njejtin clientCode + emer + qytet.
    // Nuk perdoret clientId — dy klientet me te njejtin ID gabimisht nuk ngatarrohen.
    // Fatura pa clientCode trajtohet vetem (nuk ndikon te asnje tjeter).
    const normKey = (inv: Invoice): string => {
      const code = (inv.clientCode || '').trim();
      const name = normalize(inv.clientName.trim());
      const city = normalize((inv.clientCity || '').trim());
      if (code) return `${code}|${name}|${city}`;
      return `solo|${inv.id}`; // pa kod unik = izolim total
    };

    const groups: Record<string, Invoice[]> = {};
    allInvoices.filter(inv => inv.status !== 'Anuluar').forEach(inv => {
      const k = normKey(inv);
      if (!groups[k]) groups[k] = [];
      groups[k].push(inv);
    });

    const statusMap = new Map<string, Invoice['status']>();
    Object.values(groups).forEach(group => {
      const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
      const latestDebt = getDebt(sorted[sorted.length - 1]);
      if (latestDebt <= 0) {
        sorted.forEach(inv => statusMap.set(inv.id, 'E paguar'));
      } else {
        const n = sorted.length;
        const isPaid = new Array(n).fill(false);
        for (let i = n - 1; i >= 0; i--) {
          if (getDebt(sorted[i]) <= 0) {
            isPaid[i] = true;
          } else if (i < n - 1 && isPaid[i + 1]) {
            if ((sorted[i + 1].previousBalance || 0) >= getDebt(sorted[i])) isPaid[i] = true;
          }
        }
        for (let i = 0; i < n; i++) {
          if (isPaid[i]) statusMap.set(sorted[i].id, 'E paguar');
          else if (i === n - 1) statusMap.set(sorted[i].id, 'Pa paguar');
          else statusMap.set(sorted[i].id, getDebt(sorted[i]) > 0 ? 'Pasuar' : 'E paguar');
        }
      }
    });

    return allInvoices.map(inv =>
      statusMap.has(inv.id) ? { ...inv, status: statusMap.get(inv.id)! } : inv
    );
  };

  useEffect(() => {
    if (!session || !dataReady || !invoices.length) return;
    const updated = recalcAllStatuses(invoices);
    const hasChange = updated.some((inv, i) => inv.status !== invoices[i].status);
    if (hasChange) {
      setInvoices(updated);
      local.setAllSilent(session.user.id, 'invoices', updated);
    }
  }, [dataReady]); // eslint-disable-line

  // ─── Pikët e klientëve ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!session || !clients.length) return;
    const userId = session.user.id;
    const updated = clients.map(client => {
      const clientNameN = normalize(client.name.trim());
      const clientCityN = normalize(client.city?.trim() || '');
      const hasDupName  = clients.some(c => c.id !== client.id && normalize(c.name.trim()) === clientNameN);
      const pts = invoices
        .filter(inv => {
          if (inv.status === 'Anuluar') return false;
          // Kur ka emra duplikatë, dallo me qytet
          if (hasDupName) {
            if (normalize(inv.clientName.trim()) !== clientNameN) return false;
            if (inv.clientCity && clientCityN) return normalize(inv.clientCity.trim()) === clientCityN;
            return inv.clientId === client.id;
          }
          return inv.clientId === client.id;
        })
        .reduce((s, inv) => s + (inv.currency === 'EUR'
          ? Math.floor(inv.subtotal || 0)
          : Math.floor((inv.subtotal || 0) / 100)), 0);
      return client.points !== pts ? { ...client, points: pts } : client;
    });
    const changedC = updated.filter((u, i) => u !== clients[i]);
    if (changedC.length > 0) {
      setClients(updated);
      local.setAllSilent(userId, 'clients', updated);
    }
  }, [invoices]); // eslint-disable-line

  // ─── Auto-save: pasqyron çdo ndryshim state → localStorage + auto-backup ────
  const autoBackupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!session || !dataReady) return;
    const uid = session.user.id;
    local.setAllSilent(uid, 'invoices',      invoices);
    local.setAllSilent(uid, 'clients',       clients);
    local.setAllSilent(uid, 'items',         items);
    local.setAllSilent(uid, 'stock_entries', stockEntries);
    local.setAllSilent(uid, 'cash_entries',  cashEntries);
    // Trego "Duke ruajtur..." menjëherë
    setSaveIndicator('saving');
    if (saveIndicatorTimer.current) clearTimeout(saveIndicatorTimer.current);

    // Auto-backup i plotë pas çdo veprimi (debounce 2s)
    if (autoBackupTimer.current) clearTimeout(autoBackupTimer.current);
    autoBackupTimer.current = setTimeout(() => {
      try {
        const snap = JSON.stringify({
          exportedAt: new Date().toISOString(),
          version: 2,
          user: session.user.username,
          invoices, clients, items,
          stock_entries: stockEntries,
          cash_entries: cashEntries,
          operative_entries: config.operativeEntries || [],
          config,
        });
        local.saveAutoBackup(snap);
        // Shkruaj automatikisht në skedarin e zgjedhur (nëse është konfiguruar)
        if (hasFileHandle()) writeToFile(snap);
      } catch { /* localStorage plot — injorojmë */ }
      setSaveIndicator('saved');
      saveIndicatorTimer.current = setTimeout(() => setSaveIndicator('idle'), 2500);
    }, 2000);
  }, [invoices, clients, items, stockEntries, cashEntries, config.operativeEntries]); // eslint-disable-line

  // ─── Config auto-save ──────────────────────────────────────────────────────
  const configSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!session || !dataReady) return;
    if (configSaveTimer.current) clearTimeout(configSaveTimer.current);
    configSaveTimer.current = setTimeout(() => {
      local.setConfig(session.user.id, config);
    }, 800);
  }, [config]); // eslint-disable-line

  // ─── Online / Offline detektor ───────────────────────────────────────────
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  useEffect(() => {
    const handleOnline  = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online',  handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online',  handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Kontrollo për përditësime të SW çdo 10 minuta
  useEffect(() => {
    const checkUpdate = () => navigator.serviceWorker?.getRegistration().then(reg => reg?.update());
    checkUpdate();
    const id = setInterval(checkUpdate, 10 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // ─── Backup lokal ─────────────────────────────────────────────────────────
  // _doBackupFn rikrijohet çdo render — ka gjithmonë gjendjen e fundit në closure
  const _doBackupFn = useRef<(isAuto?: boolean) => void>(null!);
  _doBackupFn.current = (isAuto = false) => {
    if (!session) return;
    const data = {
      exportedAt:    new Date().toISOString(),
      version:       2,
      user:          session.user.username,
      invoices,
      clients,
      items,
      stock_entries: stockEntries,
      cash_entries: cashEntries,
      operative_entries: config.operativeEntries || [],
      config,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    const date = new Date().toLocaleDateString('en-CA');
    a.href     = url;
    a.download = `intal-backup-${date}.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    localStorage.setItem('intal_last_backup', Date.now().toString());
    if (!isAuto) alert(
      `✅ Backup u ruajt: intal-backup-${date}.json\n\n` +
      `📄 Faturat:     ${invoices.length}\n` +
      `👥 Klientët:   ${clients.length}\n` +
      `📦 Artikujt:   ${items.length}\n` +
      `🏭 Fletëhyrjet: ${stockEntries.length}`
    );
  };
  // doBackup ka referencë stabile (nuk shkakton re-render të SettingsPanel)
  const doBackup = useCallback((isAuto = false) => _doBackupFn.current(isAuto), []);

  const doDemoBackup = useCallback(() => {
    if (!session) return;
    const last20 = [...invoices].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
    const data = {
      exportedAt: new Date().toISOString(),
      version: 2,
      user: session.user.username,
      invoices: last20,
      clients,
      items,
      stock_entries: stockEntries,
      config,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toLocaleDateString('en-CA');
    a.href = url;
    a.download = `intal-demo-${date}.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    alert(
      `✅ Demo Backup u ruajt: intal-demo-${date}.json\n\n` +
      `📄 Faturat:     ${last20.length} (nga ${invoices.length} totale)\n` +
      `👥 Klientët:   ${clients.length}\n` +
      `📦 Artikujt:   ${items.length}\n` +
      `🏭 Fletëhyrjet: ${stockEntries.length}`
    );
  }, [invoices, clients, items, stockEntries, config, session]);

  // Auto-backup çdo 24 orë kur hapet app-i
  useEffect(() => {
    if (!session || !dataReady) return;
    const last = parseInt(localStorage.getItem('intal_last_backup') || '0');
    const diff = Date.now() - last;
    if (diff > 24 * 60 * 60 * 1000) { // 24 orë
      setTimeout(() => doBackup(true), 3000); // pas 3 sekondash
    }
  }, [session, dataReady, doBackup]);

  // ─── Scroll restore ───────────────────────────────────────────────────────
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const h = () => { scrollPositions.current[currentView] = main.scrollTop; };
    main.addEventListener('scroll', h);
    return () => main.removeEventListener('scroll', h);
  }, [currentView]);
  useEffect(() => {
    const target = currentView === 'new-invoice' ? 0 : (scrollPositions.current[currentView] || 0);
    setTimeout(() => { if (mainRef.current) mainRef.current.scrollTop = target; }, 0);
  }, [currentView]);

  // ─── Tab helpers ───────────────────────────────────────────────────────────
  const openInvoiceTab = (editInv: Invoice | null = null, num?: string) => {
    const id = Date.now().toString() + Math.random().toString(36).slice(2);
    setInvoiceTabs(prev => {
      const usedNums = prev.map(t => parseInt(t.invoiceNumber)).filter(n => !isNaN(n));
      const baseNum = parseInt(num || nextInvoiceNumber);
      let tabNum = baseNum;
      while (usedNums.includes(tabNum)) tabNum++;
      const newTab = { id, invoiceNumber: tabNum.toString(), editInv };
      return [...prev, newTab];
    });
    setActiveTabId(id);
    if (currentView !== 'new-invoice') {
      setViewHistory(p => [...p, 'new-invoice']);
      setCurrentView('new-invoice');
    }
    setIsMobileMenuOpen(false);
  };

  const closeInvoiceTab = (id: string) => {
    setInvoiceTabs(prev => {
      const idx = prev.findIndex(t => t.id === id);
      const remaining = prev.filter(t => t.id !== id);
      if (remaining.length === 0) {
        setCurrentView('dashboard');
        setViewHistory(['dashboard']);
        setActiveTabId('');
      } else if (id === activeTabId) {
        setActiveTabId(remaining[Math.max(0, idx - 1)].id);
      }
      return remaining;
    });
  };

  // ─── Helpers navigimi ──────────────────────────────────────────────────────
  const handleNavigate = (view: View) => {
    if (view === 'new-invoice') {
      if (invoiceTabs.length === 0) { openInvoiceTab(); return; }
      if (!invoiceTabs.some(t => t.id === activeTabId)) setActiveTabId(invoiceTabs[0].id);
      if (currentView !== 'new-invoice') {
        setViewHistory(p => [...p, 'new-invoice']);
        setCurrentView('new-invoice');
      }
      setIsMobileMenuOpen(false);
      return;
    }
    if (view !== currentView) { setViewHistory(p => [...p, view]); setCurrentView(view); }
    setEditInvoice(null); setEditStockEntry(null);
    setSelectedProfileClient(null); setSelectedProfileItem(null);
    setInvoicesInitialFilter(undefined);
    setIsMobileMenuOpen(false);
  };

  const handleGoBack = () => {
    if (selectedProfileClient) { setSelectedProfileClient(null); return; }
    if (selectedProfileItem)   { setSelectedProfileItem(null);   return; }
    if (previewInvoice)        { setPreviewInvoice(null);        return; }
    if (previewStockEntry)     { setPreviewStockEntry(null);     return; }
    if (viewHistory.length > 1) {
      const h = [...viewHistory]; h.pop();
      setViewHistory(h); setCurrentView(h[h.length - 1]);
    } else if (currentView !== 'dashboard') {
      setCurrentView('dashboard'); setViewHistory(['dashboard']);
    }
  };

  const handleLogout = async () => {
    clearLocalSession();
    if (!isGuest) await cloudLogout().catch(() => {});
    setSession(null);
    setUndoStack([]); setRedoStack([]); setClients([]); setItems([]); setInvoices([]); setStockEntries([]); setCashEntries([]);
    setConfig(DEFAULT_CONFIG);
    setDataReady(false);
  };

  // ─── Computed ──────────────────────────────────────────────────────────────
  const nextInvoiceNumber = useMemo(() => {
    if (!invoices.length) return '5507';
    const nums = invoices.map(inv => parseInt(inv.invoiceNumber)).filter(n => !isNaN(n));
    return (nums.length ? Math.max(...nums) + 1 : 5507).toString();
  }, [invoices]);

  const nextStockNumber = useMemo(() => {
    if (!stockEntries.length) return '1001';
    const nums = stockEntries.map(e => parseInt(e.entryNumber)).filter(n => !isNaN(n));
    return (nums.length ? Math.max(...nums) + 1 : 1001).toString();
  }, [stockEntries]);

  // ─── CRUD lokal ───────────────────────────────────────────────────────────
  const uid = session?.user.id ?? '';

  // Çelës unik klienti: i njëjti rregull si recalcAllStatuses
  const getInvClientKey = (inv: Invoice): string => {
    const code = (inv.clientCode || '').trim();
    const name = normalize(inv.clientName.trim());
    const city = normalize((inv.clientCity || '').trim());
    if (code) return `${code}|${name}|${city}`;
    return `solo|${inv.id}`;
  };

  // Rillogarit statuset e të gjitha faturave për një klient
  const recalcClientStatuses = (clientKey: string, allInvoices: Invoice[]): Invoice[] => {
    const getDebt = (inv: Invoice) => (Number(inv.subtotal) + Number(inv.previousBalance || 0)) - Number(inv.amountPaid || 0);
    const clientInvs = allInvoices
      .filter(inv => getInvClientKey(inv) === clientKey && inv.status !== 'Anuluar')
      .sort((a, b) => a.date.localeCompare(b.date));
    if (clientInvs.length === 0) return allInvoices;

    const n = clientInvs.length;
    const map = new Map<string, Invoice['status']>();

    // Zinxhir — shiko nëse borxhi i faturës u mbulua nga fatura pasardhëse
    const isPaid = new Array(n).fill(false);
    for (let i = n - 1; i >= 0; i--) {
      const inv = clientInvs[i];
      if (getDebt(inv) <= 0) {
        isPaid[i] = true;
      } else if (i < n - 1 && isPaid[i + 1]) {
        const next = clientInvs[i + 1];
        if ((next.previousBalance || 0) >= getDebt(inv)) isPaid[i] = true;
      }
    }

    for (let i = 0; i < n; i++) {
      const inv = clientInvs[i];
      if (isPaid[i]) {
        map.set(inv.id, 'E paguar');
      } else if (i === n - 1) {
        map.set(inv.id, 'Pa paguar');
      } else {
        map.set(inv.id, getDebt(inv) > 0 ? 'Pasuar' : 'E paguar');
      }
    }

    return allInvoices.map(inv => map.has(inv.id) ? { ...inv, status: map.get(inv.id)! } : inv);
  };

  // ─── Bashko dy klientë në një ─────────────────────────────────────────────
  // keepId = klienti që mbetet, removeId = klienti që fshihet
  const handleMergeClients = (keepId: string, removeId: string) => {
    const keep   = clients.find(c => c.id === keepId);
    const remove = clients.find(c => c.id === removeId);
    if (!keep || !remove) return;

    // 1. Rindërtoj listën e klientëve — fshi klientin e dytë
    const newClients = clients.filter(c => c.id !== removeId);

    // 2. Riasigno të gjitha faturat e klientit të fshirë tek klienti kryesor
    const newInvoices = invoices.map(inv => {
      if (inv.clientId !== removeId) return inv;
      return {
        ...inv,
        clientId:   keepId,
        clientName: keep.name,
        clientCity: keep.city || inv.clientCity,
        clientCode: keep.code || inv.clientCode,
      };
    });

    // 3. Riasigno stock entries
    const newStock = stockEntries.map(se => {
      if (se.clientId !== removeId) return se;
      return { ...se, clientId: keepId, clientName: keep.name };
    });

    // 4. Bashko çmimet preferenciale të artikujve
    const newItems = items.map(item => {
      const keepPref   = item.preferentialPrices?.find(p => p.clientId === keepId);
      const removePref = item.preferentialPrices?.find(p => p.clientId === removeId);
      if (!removePref) return item;
      if (keepPref) {
        // Hiq çmimin e klientit të fshirë
        return { ...item, preferentialPrices: item.preferentialPrices!.filter(p => p.clientId !== removeId) };
      }
      // Transfero çmimin tek klienti kryesor
      return {
        ...item,
        preferentialPrices: item.preferentialPrices!.map(p =>
          p.clientId === removeId ? { ...p, clientId: keepId } : p
        ),
      };
    });

    // 5. Ruaj gjithçka
    setClients(newClients);
    setInvoices(newInvoices);
    setStockEntries(newStock);
    setItems(newItems);
    local.setAll(uid, 'clients',       newClients);
    local.setAll(uid, 'invoices',      newInvoices);
    local.setAll(uid, 'stock_entries', newStock);
    local.setAll(uid, 'items',         newItems);
  };

  // Ruan faturat dhe mban mend gjendjen e mëparshme për butonin ZHBËJ
  const commitInvoices = (upd: Invoice[], label: string) => {
    const entry = buildUndoEntry(invoices, upd, label);
    if (entry) { setUndoStack(s => [...s.slice(-19), entry]); setRedoStack([]); }
    setInvoices(upd);
    local.setAll(uid, 'invoices', upd);
  };

  // back = true: kthehet mbrapa (undo); false: shkon përpara (redo)
  const stepInvoiceHistory = (back: boolean) => {
    const stack = back ? undoStack : redoStack;
    const entry = stack[stack.length - 1];
    if (!entry) return;
    (back ? setUndoStack : setRedoStack)(s => s.slice(0, -1));
    const result = applyUndo(invoices, back ? entry : { ...entry, before: entry.after, after: entry.before });
    if (!result) { alert('Ky veprim nuk mund të kthehet: fatura është ndryshuar ndërkohë.'); return; }
    (back ? setRedoStack : setUndoStack)(s => [...s, entry]);
    const upd = recalcAllStatuses(result);
    setInvoices(upd);
    local.setAll(uid, 'invoices', upd);
  };

  const changeReceipt = (id: string, change: (inv: Invoice) => Invoice, label: string) => {
    commitInvoices(recalcAllStatuses(invoices.map(inv => inv.id === id ? change(inv) : inv)), label);
  };

  const handleUpdateInvoiceStatus = (id: string, status: Invoice['status']) => {
    const target = invoices.find(inv => inv.id === id);
    if (!target) return;
    const today = new Date().toLocaleDateString('en-CA');
    // Vendos pagesën e plotë nëse shënohet si E paguar
    const base = invoices.map(inv => {
      if (inv.id !== id) return inv;
      if (status === 'E paguar') {
        const fullAmount = inv.subtotal + (inv.previousBalance || 0);
        // Vetëm pjesa e mbetur regjistrohet si arkëtim i sotëm
        const paidNow = fullAmount > (inv.amountPaid || 0);
        return { ...inv, status: 'E paguar' as const, amountPaid: fullAmount, paymentDate: paidNow ? today : inv.paymentDate, payments: buildPayments(inv, fullAmount, today) };
      }
      if (status === 'Pa paguar')
        return { ...inv, status: 'Pa paguar' as const, paymentDate: undefined };
      return { ...inv, status };
    });
    const recalced = recalcAllStatuses(base);
    commitInvoices(recalced, `${status === 'E paguar' ? 'Shënimi i paguar' : 'Ndryshimi i statusit'} #${target.invoiceNumber}`);
  };

  const handleAddStockEntry = (entry: StockEntry, updatePrices: boolean) => {
    const newEntries = editStockEntry
      ? stockEntries.map(e => e.id === entry.id ? entry : e)
      : [entry, ...stockEntries];
    setStockEntries(newEntries);
    local.setAll(uid, 'stock_entries', newEntries);
    setEditStockEntry(null);

    let updatedItems = [...items]; let changed = false;
    entry.items.forEach(si => {
      const idx = updatedItems.findIndex(i => i.id === si.itemId || i.name.toLowerCase() === si.name.toLowerCase());
      if (idx >= 0) {
        updatedItems[idx] = { ...updatedItems[idx], purchasePrice: si.purchasePrice, ...(updatePrices ? { price: si.sellingPrice } : {}) };
        changed = true;
      } else {
        const ni: Item = { id: 'item-' + Date.now() + Math.random().toString(36).substr(2,5), name: si.name, unit: 'copë', price: si.sellingPrice, purchasePrice: si.purchasePrice, preferentialPrices: [] };
        updatedItems.push(ni); changed = true;
      }
    });
    if (changed) { setItems(updatedItems); local.setAll(uid, 'items', updatedItems); }
    handleNavigate('stock-entries');
  };

  const addOrUpdateInvoice = (invoice: Invoice) => {
    let final = { ...invoice };
    let updClients = [...clients], updItems = [...items];
    let cChanged = false, iChanged = false;

    const cLow = invoice.clientName.trim().toLowerCase();
    const existing = updClients.find(c => c.name.toLowerCase() === cLow);
    if (!existing) {
      // Gjenero kod unik KL001, KL002...
      const maxCode = updClients
        .map(c => parseInt((c.code || '').replace('KL', '')) || 0)
        .reduce((a, b) => Math.max(a, b), 0);
      const newCode = 'KL' + String(maxCode + 1).padStart(3, '0');
      const nc: Client = { id: Date.now().toString(), code: newCode, name: invoice.clientName.trim(), city: invoice.clientCity || '', address: '', phone: invoice.clientPhone || '', email: '', points: 0 };
      updClients.push(nc); final.clientId = nc.id; final.clientCode = newCode; cChanged = true;
    } else {
      final.clientId = existing.id;
      // Nëse klienti ka kod, lidhe me faturën
      if (existing.code) final.clientCode = existing.code;
    }

    final.items = invoice.items.map(invItem => {
      const iLow = invItem.name.trim().toLowerCase();
      const ex = updItems.find(i => i.name.toLowerCase() === iLow);
      if (!ex) {
        const ni: Item = { id: 'item-' + Date.now() + Math.random().toString(36).substr(2,5), name: invItem.name.trim(), unit: 'copë', price: invItem.price, preferentialPrices: [] };
        updItems.push(ni); iChanged = true;
        return { ...invItem, itemId: ni.id };
      }
      return { ...invItem, itemId: ex.id };
    });

    const isExistingInvoice = !!invoice.id && invoices.some(inv => inv.id === invoice.id);

    // Zbritja e pikëve nga klienti nëse janë përdorur
    if (invoice.pointsUsed && invoice.pointsUsed > 0 && !isExistingInvoice) {
      const cIdx = updClients.findIndex(c => c.id === final.clientId);
      if (cIdx >= 0) {
        const cl = updClients[cIdx];
        const newBalance = Math.max(0, (cl.points || 0) - invoice.pointsUsed);
        const tx = {
          id: Date.now().toString(36) + Math.random().toString(36).slice(2),
          date: new Date().toLocaleDateString('en-CA'),
          description: `Shlyerje - Fatura #${invoice.invoiceNumber}`,
          points: -invoice.pointsUsed,
          valueInLek: invoice.pointsValue,
          balance: newBalance,
          invoiceId: final.id,
        };
        updClients[cIdx] = { ...cl, points: newBalance, pointTransactions: [tx, ...(cl.pointTransactions || [])] };
        cChanged = true;
      }
    }

    if (cChanged) { setClients(updClients); local.setAll(uid, 'clients', updClients); }
    if (iChanged) { setItems(updItems); local.setAll(uid, 'items', updItems); }

    const today = new Date().toLocaleDateString('en-CA');
    if (final.status === 'E paguar' && !final.paymentDate) final.paymentDate = today;

    const base = isExistingInvoice
      ? invoices.map(inv => inv.id === final.id ? final : inv)
      : [final, ...invoices];
    const newInvoices = recalcAllStatuses(base);
    if (isExistingInvoice) commitInvoices(newInvoices, `Editimi i faturës #${final.invoiceNumber}`);
    else { setInvoices(newInvoices); local.setAll(uid, 'invoices', newInvoices); }

    setEditInvoice(null);
    clearData(STORAGE_KEYS.DRAFT);
    // Mbyll tab-in aktiv pas ruajtjes
    const savedTabId = activeTabId;
    const remaining = invoiceTabs.filter(t => t.id !== savedTabId);
    const idx = invoiceTabs.findIndex(t => t.id === savedTabId);
    setInvoiceTabs(remaining);
    if (remaining.length > 0) {
      // Ka tab të tjerë — qëndro tek Faturë e Re, kalo tek tab tjetër
      setActiveTabId(remaining[Math.max(0, idx - 1)].id);
    } else {
      // Nuk ka tab të tjerë — shko tek Historia
      setActiveTabId('');
      setViewHistory(p => [...p, 'invoices']); setCurrentView('invoices');
    }
    // Shfaq gjithmonë preview-n e faturës së ruajtur
    setPreviewInvoice(final);
  };

  const handleNewInvoiceForClient = (client: Client) => {
    const cNameN = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const clientNameN = cNameN(client.name.trim());
    const clientCityN = cNameN(client.city?.trim() || '');
    const hasDupName = clients.some(c => c.id !== client.id && cNameN(c.name.trim()) === clientNameN);
    const clientInvoices = invoices.filter(inv => {
      if (inv.status === 'Anuluar') return false;
      if (hasDupName) {
        if (cNameN(inv.clientName.trim()) !== clientNameN) return false;
        if (inv.clientCity && clientCityN) return cNameN(inv.clientCity.trim()) === clientCityN;
        if (client.code && inv.clientCode) return inv.clientCode === client.code;
        return inv.clientId === client.id;
      }
      if (inv.clientId === client.id) return true;
      if (client.code && inv.clientCode) return inv.clientCode === client.code;
      if (inv.clientCode) return false;
      if (inv.clientId !== 'manual') return false;
      return cNameN(inv.clientName.trim()) === clientNameN;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const latest = clientInvoices[0];
    const debt = latest ? (latest.subtotal + (latest.previousBalance||0)) - (latest.amountPaid||0) - (latest.pointsValue||0) : 0;
    const tpl: any = { id:'', invoiceNumber: nextInvoiceNumber, date: new Date().toLocaleDateString('en-CA')+'T'+new Date().toTimeString().split(' ')[0], clientId: client.id, clientName: client.name, clientPhone: client.phone||client.address||'', clientCity: client.city||'', items:[], currency:'Lek', subtotal:0, tax:0, previousBalance: debt, amountPaid:0, total:0, status:'Pa paguar' };
    setSelectedProfileClient(null);
    openInvoiceTab(tpl);
  };

  // ─── Rendering ─────────────────────────────────────────────────────────────
  // Loading fillestar (kontrollojmë session)
  if (session === undefined) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={40} className="text-[#D81B60] animate-spin" />
          <p className="text-slate-400 text-sm font-bold uppercase tracking-widest">Duke u lidhur...</p>
        </div>
      </div>
    );
  }

  // Pa sesion → ekrani i login-it
  if (!session) return <AuthScreen onAuth={async (user) => {
    const uid = user.id;
    // Ngarko të dhënat nga IndexedDB (burimi i vetëm i të dhënave — cloud është çaktivizuar)
    await loadAllData(uid);
    setSession({ user: { id: uid, username: user.username } });
  }} />;

  // Me sesion por të dhënat nuk janë gati
  if (!dataReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={40} className="text-[#D81B60] animate-spin" />
          <p className="text-slate-600 text-sm font-bold uppercase tracking-widest">Duke ngarkuar të dhënat...</p>
        </div>
      </div>
    );
  }

  const username = session.user.username || 'Përdoruesi';
  const isAdmin = username === 'arditzgura';
  const pgScreen = ['stock-entries', 'new-stock-entry', 'arka', 'operative', 'settings', 'dashboard', 'invoices', 'items', 'clients'].includes(currentView);
  const showGlobalBack = currentView !== 'dashboard' || selectedProfileClient || selectedProfileItem || previewInvoice || previewStockEntry;

  const navItems = [
    { id: 'dashboard',    label: 'Paneli',     icon: <LayoutDashboard size={18}/> },
    { id: 'new-invoice',  label: 'Faturë e Re',icon: <PlusCircle size={18}/> },
    { id: 'invoices',     label: 'Historia',   icon: <FileText size={18}/> },
    { id: 'clients',      label: 'Klientët',   icon: <Users size={18}/> },
    { id: 'items',        label: 'Artikujt',   icon: <Package size={18}/> },
    { id: 'stock-entries',label: 'Flethyrje',  icon: <Warehouse size={18}/> },
    { id: 'arka',         label: 'Arka',       icon: <Wallet size={18}/> },
    { id: 'operative',    label: 'Operative',  icon: <Briefcase size={18}/> },
    { id: 'settings',     label: 'Cilësimet',  icon: <Settings size={18}/> },
    ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: <Shield size={18}/> }] : []),
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 overflow-hidden">
      {/* Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 bg-slate-900 text-white shrink-0 border-r border-slate-800">
        <div className="p-6 border-b border-slate-800 flex items-center gap-3">
          <div className="bg-[#D81B60] p-1.5 rounded-lg shadow-lg"><FileText size={22}/></div>
          <span className="text-xl font-black italic tracking-tighter">INTAL <span className="text-[#D81B60]">PRO</span></span>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map(item => (
            <button key={item.id} onClick={() => handleNavigate(item.id as View)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-bold text-sm ${currentView === item.id || (item.id==='stock-entries' && currentView==='new-stock-entry') ? 'bg-[#D81B60] text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
              {item.icon}{item.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">I kyçur si</p>
              <p className="text-xs text-white font-black uppercase truncate max-w-[120px]">{username}</p>
            </div>
            <button onClick={handleLogout} title="Dil" className="p-2 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-slate-800 transition-all">
              <LogOut size={16}/>
            </button>
          </div>
          {!isOnline
            ? <div className="flex items-center justify-center gap-1.5 bg-amber-500/20 border border-amber-500/30 rounded-lg px-3 py-1.5 mt-1"><WifiOff size={11} className="text-amber-400"/><span className="text-[9px] text-amber-400 font-black uppercase tracking-widest">Offline — Lokal</span></div>
            : <div className="flex items-center justify-center gap-1.5 mt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"/>
                <p className="text-[9px] font-black uppercase tracking-widest text-emerald-600">Ruajtur lokalisht</p>
              </div>
          }
        </div>
      </aside>

      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className={pgScreen ? 'pgh bg-slate-900 lg:bg-white text-white lg:text-slate-900 p-4 flex justify-between items-center shrink-0 z-50' : 'bg-slate-900 lg:bg-white text-white lg:text-slate-900 p-4 border-b border-slate-200 flex justify-between items-center shrink-0 z-50'}>
          <div className="flex items-center gap-4">
            {showGlobalBack && (
              <button onClick={handleGoBack} className={pgScreen ? 'pgh-back' : 'flex items-center gap-2 bg-slate-100 lg:bg-slate-900 text-slate-600 lg:text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-md'}>
                <ArrowLeft size={16} strokeWidth={pgScreen ? 1.8 : 3}/> Kthehu
              </button>
            )}
            <div className="lg:hidden flex items-center gap-2">
              <div className="bg-[#D81B60] p-1 rounded-md"><FileText size={18} className="text-white"/></div>
              <span className="font-black italic text-sm text-white">INTAL PRO</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isOnline && (
              <div className="flex items-center gap-1.5 bg-amber-100 border border-amber-200 text-amber-700 rounded-lg px-2.5 py-1.5">
                <WifiOff size={13}/>
                <span className="text-[9px] font-black uppercase tracking-widest hidden sm:inline">Offline</span>
              </div>
            )}
            <div className={pgScreen ? 'pgh-right' : 'hidden lg:flex items-center gap-3'}>
              {/* Treguesi i ruajtjes automatike */}
              {saveIndicator !== 'idle' && (
                <div className={pgScreen ? `pgh-saved${saveIndicator === 'saving' ? ' saving' : ''}` : `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${saveIndicator === 'saved' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' : 'bg-amber-50 text-amber-600 border border-amber-200'}`}>
                  {saveIndicator === 'saving' ? (
                    <><Loader2 size={11} className="animate-spin"/> Duke ruajtur...</>
                  ) : (
                    <><span>✓</span> U ruajt</>
                  )}
                </div>
              )}
              {fsApiSupported && (
                fileSyncActive ? (
                  <button
                    onClick={async () => { await clearFileHandle(); setFileSyncActive(false); }}
                    title="Backup automatik aktiv — klik për ta çaktivizuar"
                    className={pgScreen ? 'pgh-auto on' : 'flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-xl transition-all text-[9px] font-black uppercase tracking-widest hover:bg-emerald-100'}>
                    <span className={pgScreen ? 'dot' : 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse inline-block'}/>  Auto-Ruajtje ON
                  </button>
                ) : (
                  <button
                    onClick={async () => { const ok = await pickSaveFile(); setFileSyncActive(ok); }}
                    title="Aktivizo ruajtjen automatike në skedar"
                    className={pgScreen ? 'pgh-auto' : 'flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 border border-transparent hover:border-emerald-300 rounded-xl transition-all text-[9px] font-black uppercase tracking-widest'}>
                    <span className={pgScreen ? 'dot' : 'w-2 h-2 rounded-full bg-slate-300 inline-block'}/> Auto-Ruajtje
                  </button>
                )
              )}
              <button onClick={() => doBackup(false)} title="Eksporto Backup JSON"
                className={pgScreen ? 'pgh-btn' : 'flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded-xl transition-all text-[9px] font-black uppercase tracking-widest border border-transparent hover:border-blue-200'}>
                <Download size={pgScreen ? 15 : 14} strokeWidth={pgScreen ? 1.8 : 2}/> Backup
              </button>
              {pgScreen ? (
                <div className="pgh-user">
                  <small>I kyçur si</small>
                  <span>{username}</span>
                </div>
              ) : (
                <div className="text-right">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-0.5">I kyçur si</p>
                  <p className="text-sm font-black text-slate-800 uppercase tracking-tighter">{username}</p>
                </div>
              )}
              <button onClick={handleLogout} title="Dil" aria-label="Dil nga llogaria" className={pgScreen ? 'pgh-logout' : 'p-2 text-slate-400 hover:text-rose-500 rounded-xl hover:bg-rose-50 transition-all'}>
                <LogOut size={18}/>
              </button>
            </div>
          </div>
          <button onClick={() => setIsMobileMenuOpen(true)} className="lg:hidden p-2"><Menu/></button>
        </header>

        <main ref={mainRef} className={`flex-1 overflow-y-auto p-3 md:p-8 lg:p-12${pgScreen ? ' bg-[#FAF8F5]' : ''}`}>
          <div className="max-w-7xl mx-auto space-y-4 md:space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className={pgScreen ? 'pg-title' : 'text-2xl md:text-3xl font-black text-slate-800 tracking-tight'}>
                  {navItems.find(n => n.id === currentView)?.label || (currentView==='new-stock-entry' ? 'Detajet e Fletëhyrjes' : currentView==='admin' ? 'Admin' : '')}
                </h2>
                <p className={pgScreen ? 'pg-sub' : 'text-slate-400 text-xs md:text-sm font-medium'}>Sistemi i Menaxhimit për {config.name}</p>
              </div>
            </div>

            {currentView==='dashboard'     && <Dashboard invoices={invoices} clients={clients} items={items} stockEntries={stockEntries} cashEntries={cashEntries} onNavigateUnpaid={() => { setInvoicesInitialFilter('Pa paguar'); setCurrentView('invoices'); }}/>}
            {currentView==='new-invoice' && (<>
              {/* Tab bar */}
              <div className="-mt-4 md:-mt-8 mb-4 flex items-end gap-0.5 border-b-2 border-slate-200 overflow-x-auto pb-0" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' } as React.CSSProperties}>
                {invoiceTabs.map((tab, i) => (
                  <div key={tab.id}
                    onClick={() => setActiveTabId(tab.id)}
                    className={`flex items-center gap-2 px-4 py-2.5 cursor-pointer rounded-t-xl shrink-0 select-none transition-all border-t-2 border-x-2 ${tab.id === activeTabId ? 'bg-white border-slate-200 text-slate-900 -mb-0.5 pb-3 font-black shadow-sm' : 'bg-slate-100 border-transparent text-slate-500 hover:bg-slate-200 hover:text-slate-700 font-bold'}`}>
                    <span className="text-[11px] uppercase tracking-widest whitespace-nowrap">
                      {tab.editInv?.clientName ? tab.editInv.clientName.split(' ')[0] : `Faturë #${tab.invoiceNumber}`}
                    </span>
                    <button
                      onClick={e => { e.stopPropagation(); closeInvoiceTab(tab.id); }}
                      className={`w-4 h-4 flex items-center justify-center rounded-full text-xs transition-all ${tab.id === activeTabId ? 'hover:bg-rose-100 hover:text-rose-600 text-slate-400' : 'hover:bg-slate-300 text-slate-400'}`}>
                      ×
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => openInvoiceTab()}
                  title="Faturë e Re"
                  className="flex items-center justify-center w-8 h-8 mb-0.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-all shrink-0 font-black text-lg">
                  +
                </button>
              </div>
              {/* Render all tabs, show only active */}
              {invoiceTabs.map(tab => (
                <div key={tab.id} style={{ display: tab.id === activeTabId ? undefined : 'none' }}>
                  <InvoiceGenerator
                    clients={clients} items={items} invoices={invoices}
                    initialData={tab.editInv}
                    defaultInvoiceNumber={tab.invoiceNumber}
                    onSubmit={addOrUpdateInvoice}
                    onCancel={() => closeInvoiceTab(tab.id)}
                    onAddItem={i=>{const upd=[...items,i];setItems(upd);local.setAll(uid, 'items', upd);}}
                    business={config}
                    onUpdateBusiness={upd=>{const nc={...config,...upd};setConfig(nc);local.setConfig(uid,nc);}}
                  />
                </div>
              ))}
            </>)}
            {currentView==='stock-entries' && <StockEntryManager entries={stockEntries} items={items} onAddNew={() => {setEditStockEntry(null);setCurrentView('new-stock-entry');}} onEdit={e=>{setEditStockEntry(e);setCurrentView('new-stock-entry');}} onDelete={id=>{const upd=stockEntries.filter(e=>e.id!==id);setStockEntries(upd);local.setAll(uid, 'stock_entries', upd);}} onPreview={setPreviewStockEntry} onOpenProfile={setSelectedProfileItem}/>}
            {currentView==='new-stock-entry' && <StockEntryGenerator items={items} invoices={invoices} stockEntries={stockEntries} nextNumber={nextStockNumber} initialData={editStockEntry} onSave={handleAddStockEntry} onCancel={handleGoBack}/>}
            {currentView==='invoices'      && <InvoiceHistory key={invoicesInitialFilter || 'default'} initialStatusFilter={invoicesInitialFilter} invoices={invoices} clients={clients} items={items} onDelete={id=>{const base=invoices.filter(i=>i.id!==id);commitInvoices(recalcAllStatuses(base), `Fshirja e faturës #${invoices.find(i=>i.id===id)?.invoiceNumber}`);}} undoLabel={undoStack[undoStack.length-1]?.label} onUndo={()=>stepInvoiceHistory(true)} redoLabel={redoStack[redoStack.length-1]?.label} onRedo={()=>stepInvoiceHistory(false)} onPreview={setPreviewInvoice} onEdit={inv=>{setPreviewInvoice(null);openInvoiceTab(inv, inv.invoiceNumber);}} onUpdateStatus={handleUpdateInvoiceStatus} onRemoveReceipt={(id,index)=>changeReceipt(id, inv=>removeReceipt(inv,index), 'Anulimi i arkëtimit')} onSelectClient={inv=>{
  // 1. Gjej sipas ID direkt
  let c = clients.find(cl => cl.id === inv.clientId);
  // 2. Nëse ka dy klientë me të njëjtin emër, dalloji sipas qytetit
  if (c) {
    const hasDup = clients.some(cl => cl.id !== c!.id && normalize(cl.name.trim()) === normalize(c!.name.trim()));
    if (hasDup && inv.clientCity) {
      const byCity = clients.find(cl => normalize(cl.name.trim()) === normalize(c!.name.trim()) && normalize(cl.city?.trim()||'') === normalize(inv.clientCity!.trim()));
      if (byCity) c = byCity;
    }
  }
  // 3. Fallback: gjej sipas kodit ose emrit+qyteti
  if (!c && inv.clientCode) c = clients.find(cl => cl.code === inv.clientCode);
  if (!c && inv.clientName) c = clients.find(cl => normalize(cl.name.trim()) === normalize(inv.clientName.trim()) && (!inv.clientCity || normalize(cl.city?.trim()||'') === normalize(inv.clientCity.trim())));
  if (c) setSelectedProfileClient(c);
}}/>}
            {currentView==='clients'       && <ClientManager clients={clients} items={items} invoices={invoices} onAdd={c=>{const upd=[...clients,c];setClients(upd);local.setAll(uid, 'clients', upd);}} onUpdate={u=>{const upd=clients.map(c=>c.id===u.id?u:c);setClients(upd);local.setAll(uid, 'clients', upd);}} onDelete={id=>{const upd=clients.filter(c=>c.id!==id);setClients(upd);local.setAll(uid, 'clients', upd);}} onUpdateItems={ni=>{setItems(ni);local.setAll(uid, 'items', ni);}} onPreviewInvoice={setPreviewInvoice} onOpenProfile={setSelectedProfileClient} onMerge={handleMergeClients}/>}
            {currentView==='items'         && <ItemManager cashEntries={cashEntries} items={items} clients={clients} invoices={invoices} stockEntries={stockEntries} onAdd={i=>{const upd=[...items,i];setItems(upd);local.setAll(uid, 'items', upd);}} onUpdate={u=>{const upd=items.map(i=>i.id===u.id?u:i);setItems(upd);local.setAll(uid, 'items', upd);}} onDelete={id=>{const upd=items.filter(i=>i.id!==id);setItems(upd);local.setAll(uid, 'items', upd);}} onOpenProfile={i=>{setProfileItemInitialTab('shitje');setSelectedProfileItem(i);}} onOpenProfileEdit={i=>{setProfileItemInitialTab('profil');setSelectedProfileItem(i);}}/>}
            {currentView==='operative'     && <Operative invoices={invoices} items={items} stockEntries={stockEntries} entries={config.operativeEntries || []} onChange={list=>{const nc={...config,operativeEntries:list};setConfig(nc);local.setConfig(uid,nc);}}/>}
            {currentView==='arka'          && <Arka items={items} invoices={invoices} cashEntries={cashEntries} stockEntries={stockEntries} onAdd={e=>{const upd=[e,...cashEntries];setCashEntries(upd);local.setAll(uid,'cash_entries',upd);}} onUpdate={e=>{const upd=cashEntries.map(c=>c.id===e.id?e:c);setCashEntries(upd);local.setAll(uid,'cash_entries',upd);}} onDelete={id=>{const upd=cashEntries.filter(e=>e.id!==id);setCashEntries(upd);local.setAll(uid,'cash_entries',upd);}}/>}
            {currentView==='admin'         && isAdmin && <AdminPanel />}
            {currentView==='settings'      && (
              <SettingsPanel config={config} onUpdate={setConfig}
                onQRSync={() => setShowQRSync(true)}
                onExport={() => doBackup(false)}
                onExportDemo={doDemoBackup}
                onForceSyncToCloud={async () => {
                  await syncAll({ clients, items, invoices, stockEntries, cashEntries, business: config });
                }}
                onRestoreAutoBackup={() => {
                  try {
                    const raw = local.getAutoBackup();
                    if (!raw) return false;
                    const bk = JSON.parse(raw);
                    const cl  = Array.isArray(bk.clients)       ? bk.clients       : [];
                    const it  = Array.isArray(bk.items)          ? bk.items         : [];
                    const inv = Array.isArray(bk.invoices)       ? bk.invoices      : [];
                    const se  = Array.isArray(bk.stock_entries)  ? bk.stock_entries : [];
                    const ca  = Array.isArray(bk.cash_entries)   ? bk.cash_entries  : [];
                    const cf  = bk.config && typeof bk.config === 'object' ? { ...DEFAULT_CONFIG, ...bk.config, ...(Array.isArray(bk.operative_entries) && bk.operative_entries.length ? { operativeEntries: bk.operative_entries } : {}) } : null;
                    // Bllokon cloud override për 30 sekonda

                    if (cl.length)  { setClients(cl);       local.setAll(uid, 'clients', cl); }
                    if (it.length)  { setItems(it);         local.setAll(uid, 'items', it); }
                    if (inv.length) { setInvoices(inv);     local.setAll(uid, 'invoices', inv); }
                    if (se.length)  { setStockEntries(se);  local.setAll(uid, 'stock_entries', se); }
                    if (ca.length)  { setCashEntries(ca);   local.setAll(uid, 'cash_entries', ca); }
                    if (cf)         { setConfig(cf);        local.setConfig(uid, cf); }
                    handleNavigate('dashboard');
                    return true;
                  } catch { return false; }
                }}
                onImport={async (file) => {
                  try {
                    const raw = await file.text();
                    // Hiq BOM dhe hapësira të tepërta
                    const text = raw.replace(/^﻿/, '').trim();
                    let bk: any;
                    try { bk = JSON.parse(text); } catch (je: any) {
                      throw new Error(`JSON gabim: ${je.message} | Fillimi: ${text.slice(0,80)}`);
                    }
                    if (!bk || typeof bk !== 'object' || Array.isArray(bk)) throw new Error('Format i gabuar');
                    const cl  = Array.isArray(bk.clients)       ? bk.clients       : [];
                    const it  = Array.isArray(bk.items)          ? bk.items         : [];
                    const inv = Array.isArray(bk.invoices)       ? bk.invoices      : [];
                    const se  = Array.isArray(bk.stock_entries)  ? bk.stock_entries
                              : Array.isArray(bk.stockEntries)   ? bk.stockEntries  : [];
                    const ca  = Array.isArray(bk.cash_entries)   ? bk.cash_entries  : [];
                    const cf  = bk.config && typeof bk.config === 'object' ? { ...DEFAULT_CONFIG, ...bk.config, ...(Array.isArray(bk.operative_entries) && bk.operative_entries.length ? { operativeEntries: bk.operative_entries } : {}) } : null;
                    if (!cl.length && !it.length && !inv.length) throw new Error(`Skedar bosh (çelësat: ${Object.keys(bk).join(', ')})`);

                    // 1. Ruaj LOCAL menjëherë (gjithmonë sukses)
                    setClients(cl);       local.setAll(uid, 'clients', cl);
                    setItems(it);         local.setAll(uid, 'items', it);
                    setInvoices(inv);     local.setAll(uid, 'invoices', inv);
                    setStockEntries(se);  local.setAll(uid, 'stock_entries', se);
                    setCashEntries(ca);   local.setAll(uid, 'cash_entries', ca);
                    if (cf) { setConfig(cf); local.setConfig(uid, cf); }

                    // 2. Sync në Supabase menjëherë pas import
                    syncAll({ clients: cl, items: it, invoices: inv, stockEntries: se, cashEntries: ca, business: cf ?? config });

                    alert(`✅ Import u krye:\n📄 Faturat: ${inv.length} | 👥 Klientët: ${cl.length} | 📦 Artikujt: ${it.length} | 🏭 Fletëhyrjet: ${se.length}`);
                    handleNavigate('dashboard');
                    return true;
                  } catch(e: any) {
                    console.error('[import] error:', e);
                    throw e;
                  }
                }}
              />
            )}
          </div>
        </main>
      </div>

      {/* Mobile menu */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[100] lg:hidden animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={()=>setIsMobileMenuOpen(false)}/>
          <div className="absolute right-0 top-0 bottom-0 w-64 bg-slate-900 p-6 flex flex-col animate-in slide-in-from-right duration-300 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
              <span className="font-black italic text-white uppercase">Menu</span>
              <button onClick={()=>setIsMobileMenuOpen(false)} className="text-white"><CloseIcon/></button>
            </div>
            <div className="flex-1 space-y-2">
              {navItems.map(item => (
                <button key={item.id} onClick={()=>handleNavigate(item.id as View)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-bold text-sm ${currentView===item.id?'bg-[#D81B60] text-white':'text-slate-400 hover:text-white'}`}>
                  {item.icon}{item.label}
                </button>
              ))}
            </div>
            <div className="pt-4 border-t border-slate-800">
              <p className="text-[9px] text-slate-500 font-bold uppercase tracking-widest mb-1">I kyçur si</p>
              <p className="text-xs text-white font-black uppercase mb-3">{username}</p>
              <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-800 text-slate-400 hover:text-rose-400 hover:bg-rose-900/20 transition-all text-xs font-black uppercase">
                <LogOut size={14}/> Dil nga llogaria
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Sync Modal */}
      {showQRSync && session && (
        <QRSyncModal
          backupData={{
            invoices, clients, items, stock_entries: stockEntries,
            cash_entries: cashEntries,
            operative_entries: config.operativeEntries || [],
            config: local.getConfig(session.user.id)
          }}
          onClose={() => setShowQRSync(false)}
          onRestoreData={(data) => {
            const uid = session.user.id;
            if (Array.isArray(data.clients)       && data.clients.length)       { setClients(data.clients);           local.setAll(uid,'clients',data.clients); }
            if (Array.isArray(data.items)          && data.items.length)         { setItems(data.items);               local.setAll(uid,'items',data.items); }
            if (Array.isArray(data.invoices)       && data.invoices.length)      { setInvoices(data.invoices);         local.setAll(uid,'invoices',data.invoices); }
            if (Array.isArray(data.stock_entries)  && data.stock_entries.length) { setStockEntries(data.stock_entries);local.setAll(uid,'stock_entries',data.stock_entries); }
            if (Array.isArray(data.cash_entries)   && data.cash_entries.length)  { setCashEntries(data.cash_entries);  local.setAll(uid,'cash_entries',data.cash_entries); }
            if (data.config && typeof data.config === 'object')                  { const c2={...DEFAULT_CONFIG,...data.config,...(Array.isArray(data.operative_entries)&&data.operative_entries.length?{operativeEntries:data.operative_entries}:{})}; setConfig(c2); local.setConfig(uid,c2); }
          }}
        />
      )}

      {/* Overlays */}
      {previewInvoice  && (() => {
        const navList = previewInvoiceList.length > 0 ? previewInvoiceList : [];
        const navIdx  = navList.findIndex(i => i.id === previewInvoice.id);
        const hasPrev = navIdx > 0;
        const hasNext = navIdx >= 0 && navIdx < navList.length - 1;
        return <InvoicePreview
          invoice={previewInvoice}
          business={config}
          client={clients.find(c=>c.id===previewInvoice.clientId)}
          onClose={()=>{ setPreviewInvoice(null); setPreviewInvoiceList([]); }}
          onEdit={inv=>{setPreviewInvoice(null);setPreviewInvoiceList([]);setSelectedProfileClient(null);openInvoiceTab(inv, inv.invoiceNumber);}}
          onSave={edited=>{const inv=withPaymentHistory(invoices.find(i=>i.id===edited.id),edited);const base=invoices.map(i=>i.id===inv.id?inv:i);commitInvoices(recalcAllStatuses(base), `Editimi i faturës #${inv.invoiceNumber}`);setPreviewInvoice(inv);}}
          onPrev={hasPrev ? ()=>setPreviewInvoice(navList[navIdx-1]) : undefined}
          onNext={hasNext ? ()=>setPreviewInvoice(navList[navIdx+1]) : undefined}
          currentIndex={navIdx >= 0 ? navIdx : undefined}
          totalCount={navList.length > 0 ? navList.length : undefined}
        />;
      })()}
      {previewStockEntry && <StockEntryPreview entry={previewStockEntry} business={config} onClose={()=>setPreviewStockEntry(null)} onEdit={e=>{setPreviewStockEntry(null);setEditStockEntry(e);setCurrentView('new-stock-entry');}}/>}
      {selectedProfileClient && (() => {
        const pc = selectedProfileClient;
        // Klientë me të njëjtin emër por qytet të ndryshëm
        const hasDupName = clients.some(c => c.id !== pc.id && normalize(c.name.trim()) === normalize(pc.name.trim()));
        const pcCity = normalize(pc.city?.trim() || '');
        const profileInvoices = invoices.filter(inv => {
          // Kur ka klientë me të njëjtin emër, qyteti është çelësi kryesor
          // (clientId mund të tregojë klientin e gabuar për faturat e vjetra)
          if (hasDupName) {
            // Emri duhet të përputhet
            if (normalize(inv.clientName.trim()) !== normalize(pc.name.trim())) return false;
            // Nëse ka qytet në faturë dhe te klienti — dalloji me qytet
            if (inv.clientCity && pcCity) return normalize(inv.clientCity.trim()) === pcCity;
            // Pa qytet: fallback te ID ose kodi
            if (pc.code && inv.clientCode) return inv.clientCode === pc.code;
            return inv.clientId === pc.id;
          }
          // Pa emra duplikatë: ID është çelësi kryesor
          if (inv.clientId === pc.id) return true;
          if (pc.code && inv.clientCode) return inv.clientCode === pc.code;
          if (inv.clientCode) return false;
          if (inv.clientId !== 'manual') return false;
          return normalize(inv.clientName.trim()) === normalize(pc.name.trim());
        });
        return <ClientProfile client={pc} invoices={profileInvoices} items={items} onUpdateItems={ni=>{setItems(ni);local.setAll(uid, 'items', ni);}} onUpdateClient={u=>{const upd=clients.map(c=>c.id===u.id?u:c);setClients(upd);local.setAll(uid, 'clients', upd);}} onClose={()=>setSelectedProfileClient(null)} onViewInvoice={inv=>{const sorted=[...profileInvoices].sort((a,b)=>b.date.localeCompare(a.date));setPreviewInvoiceList(sorted);setPreviewInvoice(inv);}} onNewInvoice={handleNewInvoiceForClient} onReceipt={(id,amount,date)=>changeReceipt(id, inv=>addReceipt(inv,amount,date), `Arkëtimi nga ${pc.name}`)}/>;
      })()}
      {selectedProfileItem && <ItemProfile item={selectedProfileItem} invoices={invoices} stockEntries={stockEntries} clients={clients} initialTab={profileItemInitialTab} onUpdateItem={u=>{const upd=items.map(i=>i.id===u.id?u:i);setItems(upd);local.setAll(uid, 'items', upd);}} onUpdateStockEntry={u=>{const upd=stockEntries.map(e=>e.id===u.id?u:e);setStockEntries(upd);local.setAll(uid,'stock_entries',upd);}} onClose={()=>setSelectedProfileItem(null)}/>}
    </div>
  );
};

const WrappedApp: React.FC = () => (
  <ErrorBoundary><App /></ErrorBoundary>
);
export default WrappedApp;
