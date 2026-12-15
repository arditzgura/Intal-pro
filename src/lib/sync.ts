import { supabase } from './supabase';
import { Client, Item, Invoice, StockEntry, CashEntry, BusinessConfig } from '../../types';

const SYNC_CODE_KEY = 'intal_sync_code';

export function getSyncCode(): string {
  return localStorage.getItem(SYNC_CODE_KEY) || '';
}

export function setSyncCode(code: string): void {
  const clean = code.trim().toUpperCase();
  if (clean) localStorage.setItem(SYNC_CODE_KEY, clean);
  else localStorage.removeItem(SYNC_CODE_KEY);
}

export function hasSyncCode(): boolean {
  return !!getSyncCode();
}

// User ID: Supabase Auth user ID (merret dinamikisht)
export async function getEffectiveUid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user?.id) return data.session.user.id;
  // Fallback: sesion lokal i vjetër
  try {
    const s = JSON.parse(localStorage.getItem('intal_session_v2') || 'null');
    if (s?.id) return s.id;
  } catch {}
  // Ultima ratio: UUID lokal
  let uid = localStorage.getItem('intal_uid');
  if (!uid) { uid = crypto.randomUUID(); localStorage.setItem('intal_uid', uid); }
  return uid;
}

// Statik për backward compat — përdor getEffectiveUid() në vend
export const uid = localStorage.getItem('intal_uid') || 'unknown';

type TableName = 'clients' | 'items' | 'invoices' | 'stock_entries' | 'cash_entries' | 'business_config';

// Ngarko të gjitha të dhënat nga Supabase
export async function loadFromSupabase(forceUid?: string): Promise<{
  clients?: Client[];
  items?: Item[];
  invoices?: Invoice[];
  stockEntries?: StockEntry[];
  cashEntries?: CashEntry[];
  business?: BusinessConfig;
} | null> {
  try {
    const currentUid = forceUid || await getEffectiveUid();
    console.log('[Sync] loadFromSupabase uid:', currentUid);
    if (!currentUid || currentUid === 'unknown') return null;
    const [clients, items, invoices, stockEntries, cashEntries, businessRows] = await Promise.all([
      supabase.from('clients').select('*').eq('user_id', currentUid),
      supabase.from('items').select('*').eq('user_id', currentUid),
      supabase.from('invoices').select('*').eq('user_id', currentUid),
      supabase.from('stock_entries').select('*').eq('user_id', currentUid),
      supabase.from('cash_entries').select('*').eq('user_id', currentUid),
      supabase.from('business_config').select('*').eq('user_id', currentUid).limit(1),
    ]);

    if (clients.error || items.error || invoices.error) {
      console.error('Supabase load error', clients.error || items.error || invoices.error);
      return null;
    }

    const result = {
      clients: clients.data?.map(r => r.data as Client) ?? [],
      items: items.data?.map(r => r.data as Item) ?? [],
      invoices: invoices.data?.map(r => r.data as Invoice) ?? [],
      stockEntries: stockEntries.data?.map(r => r.data as StockEntry) ?? [],
      cashEntries: cashEntries.data?.map(r => r.data as CashEntry) ?? [],
      business: businessRows.data?.[0]?.data as BusinessConfig | undefined,
    };
    console.log('[Sync] cloud result - invoices:', result.invoices.length, 'clients:', result.clients.length);
    return result;
  } catch (e) {
    console.error('Supabase unreachable', e);
    return null;
  }
}

// Ruaj një koleksion të tërë në Supabase (upsert)
async function upsertCollection<T extends { id: string }>(
  table: TableName,
  items: T[],
  currentUid: string
): Promise<void> {
  if (items.length === 0) return;
  const rows = items.map(item => ({ id: item.id, user_id: currentUid, data: item }));
  const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id,user_id' });
  if (error) console.error(`Supabase upsert ${table}`, error);
}

// Fshi një rekord nga Supabase
async function deleteRecord(table: TableName, id: string): Promise<void> {
  const currentUid = await getEffectiveUid();
  const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', currentUid);
  if (error) console.error(`Supabase delete ${table}`, error);
}

// Sync i plotë - dërgon të gjitha të dhënat
export async function syncAll(data: {
  clients: Client[];
  items: Item[];
  invoices: Invoice[];
  stockEntries: StockEntry[];
  cashEntries: CashEntry[];
  business: BusinessConfig;
}, forceUid?: string): Promise<void> {
  try {
    const currentUid = forceUid || await getEffectiveUid();
    if (!currentUid || currentUid === 'unknown') return;
    await Promise.all([
      upsertCollection('clients', data.clients, currentUid),
      upsertCollection('items', data.items, currentUid),
      upsertCollection('invoices', data.invoices, currentUid),
      upsertCollection('stock_entries', data.stockEntries, currentUid),
      upsertCollection('cash_entries', data.cashEntries, currentUid),
    ]);
    // Business config si rresht i vetëm
    await supabase.from('business_config').upsert(
      [{ id: currentUid, user_id: currentUid, data: data.business }],
      { onConflict: 'id' }
    );
    console.log('✓ Sync me Supabase u krye');
  } catch (e) {
    console.error('Sync failed', e);
  }
}

// Sync i shpejtë - vetëm një rekord
export async function syncOne<T extends { id: string }>(table: TableName, item: T): Promise<void> {
  try {
    const currentUid = await getEffectiveUid();
    if (!currentUid || currentUid === 'unknown') return;
    await supabase.from(table).upsert(
      [{ id: item.id, user_id: currentUid, data: item }],
      { onConflict: 'id,user_id' }
    );
  } catch (e) {
    console.error(`Sync one ${table} failed`, e);
  }
}

export async function deleteOne(table: TableName, id: string): Promise<void> {
  await deleteRecord(table, id);
}

export { upsertCollection };
