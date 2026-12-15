import { auth } from '../../utils/firebase';
import { doc, setDoc, getDoc, collection, getDocs, deleteDoc } from 'firebase/firestore';
import { db } from '../../utils/firebase';
import { Client, Item, Invoice, StockEntry, CashEntry, BusinessConfig } from '../../types';

export function getSyncCode(): string { return ''; }
export function setSyncCode(_: string): void {}
export function hasSyncCode(): boolean { return false; }

export async function getEffectiveUid(): Promise<string> {
  if (auth.currentUser) return auth.currentUser.uid;
  try {
    const s = JSON.parse(localStorage.getItem('intal_session_v2') || 'null');
    if (s?.id) return s.id;
  } catch {}
  let uid = localStorage.getItem('intal_uid');
  if (!uid) { uid = crypto.randomUUID(); localStorage.setItem('intal_uid', uid); }
  return uid;
}

export const uid = localStorage.getItem('intal_uid') || 'unknown';

type TableName = 'clients' | 'items' | 'invoices' | 'stock_entries' | 'cash_entries' | 'business_config';

// Ngarko të gjitha të dhënat nga Supabase
async function fsGet(uid: string, table: string): Promise<any[]> {
  const snap = await getDocs(collection(db, 'users', uid, table));
  return snap.docs.map(d => d.data()['v']);
}

async function fsSet(uid: string, table: string, items: any[]): Promise<void> {
  await Promise.all(items.map(item =>
    setDoc(doc(db, 'users', uid, table, String(item.id)), { v: item })
  ));
}

async function fsDel(uid: string, table: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, table, id));
}

export async function loadFromSupabase(forceUid?: string): Promise<{
  clients?: Client[]; items?: Item[]; invoices?: Invoice[];
  stockEntries?: StockEntry[]; cashEntries?: CashEntry[]; business?: BusinessConfig;
} | null> {
  try {
    const uid = forceUid || await getEffectiveUid();
    if (!uid || uid === 'unknown') return null;
    const [clients, items, invoices, stockEntries, cashEntries] = await Promise.all([
      fsGet(uid, 'clients'), fsGet(uid, 'items'), fsGet(uid, 'invoices'),
      fsGet(uid, 'stock_entries'), fsGet(uid, 'cash_entries'),
    ]);
    const cfgDoc = await getDoc(doc(db, 'users', uid, 'config', 'main'));
    const business = cfgDoc.exists() ? cfgDoc.data()['v'] as BusinessConfig : undefined;
    console.log('[Sync] Firebase - invoices:', invoices.length, 'clients:', clients.length);
    return { clients, items, invoices, stockEntries, cashEntries, business };
  } catch (e) {
    console.error('Firebase load error', e);
    return null;
  }
}

export async function syncAll(data: {
  clients: Client[]; items: Item[]; invoices: Invoice[];
  stockEntries: StockEntry[]; cashEntries: CashEntry[]; business: BusinessConfig;
}, forceUid?: string): Promise<void> {
  try {
    const uid = forceUid || await getEffectiveUid();
    if (!uid || uid === 'unknown') return;
    await Promise.all([
      fsSet(uid, 'clients', data.clients),
      fsSet(uid, 'items', data.items),
      fsSet(uid, 'invoices', data.invoices),
      fsSet(uid, 'stock_entries', data.stockEntries),
      fsSet(uid, 'cash_entries', data.cashEntries),
      setDoc(doc(db, 'users', uid, 'config', 'main'), { v: data.business }),
    ]);
    console.log('✓ Sync me Firebase u krye');
  } catch (e) {
    console.error('Firebase sync failed', e);
  }
}

export async function syncOne<T extends { id: string }>(table: TableName, item: T): Promise<void> {
  try {
    const uid = await getEffectiveUid();
    if (!uid || uid === 'unknown') return;
    await setDoc(doc(db, 'users', uid, table, String(item.id)), { v: item });
  } catch (e) {
    console.error(`Firebase syncOne ${table} failed`, e);
  }
}

export async function deleteOne(table: TableName, id: string): Promise<void> {
  try {
    const uid = await getEffectiveUid();
    if (!uid || uid === 'unknown') return;
    await fsDel(uid, table, id);
  } catch (e) {
    console.error(`Firebase deleteOne ${table} failed`, e);
  }
}

export { fsSet as upsertCollection };
