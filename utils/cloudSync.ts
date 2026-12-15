import {
  doc, setDoc, getDoc, collection, getDocs, deleteDoc, onSnapshot,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';

export const CLOUD_ENABLED = false;
export const CLOUD_INIT_ERROR = '';

export interface CloudRow { data: any[]; updatedAt: string; }
export type CloudChannel = Unsubscribe | null;

// ─── Auth me Supabase ─────────────────────────────────────────────────────────
import { supabase } from '../src/lib/supabase';

// Email virtual nga username (Supabase kërkon email format)
function toEmail(username: string): string {
  const u = username.toLowerCase().trim();
  return u.includes('@') ? u : `${u}@intal.app`;
}

export async function cloudRegister(username: string, password: string): Promise<{ uid: string; username: string }> {
  const email = toEmail(username);
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message?.includes('already registered') || error.message?.includes('already been registered')) {
      throw { code: 'auth/email-already-in-use' };
    }
    throw { code: 'auth/unknown', message: error.message };
  }
  const uid = data.user?.id;
  if (!uid) throw { code: 'auth/unknown', message: 'Nuk u krijua llogaria' };
  return { uid, username: username.trim() };
}

export async function cloudLogin(username: string, password: string): Promise<{ uid: string; username: string }> {
  const email = toEmail(username);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message?.includes('Invalid login') || error.message?.includes('invalid_credentials')) {
      throw { code: 'auth/wrong-password' };
    }
    if (error.message?.includes('not found') || error.message?.includes('No user')) {
      throw { code: 'auth/user-not-found' };
    }
    throw { code: 'auth/unknown', message: error.message };
  }
  const uid = data.user?.id;
  if (!uid) throw { code: 'auth/user-not-found' };
  return { uid, username: username.trim() };
}

export async function cloudLogout(): Promise<void> {
  await supabase.auth.signOut();
}

export function cloudOnAuthChange(callback: (user: { uid: string; username: string } | null) => void): () => void {
  // Kontrollo sesionin ekzistues menjëherë
  supabase.auth.getSession().then(({ data }) => {
    if (data.session?.user) {
      const uid = data.session.user.id;
      const email = data.session.user.email || '';
      const username = email.replace('@intal.app', '');
      callback({ uid, username });
    } else {
      // Fallback: kontrollo sesionin lokal (për përdoruesit ekzistues)
      try {
        const session = JSON.parse(localStorage.getItem('intal_session_v2') || 'null');
        if (session?.id && session?.username) callback({ uid: session.id, username: session.username });
        else callback(null);
      } catch { callback(null); }
    }
  });

  // Dëgjo ndryshimet e mëtejshme
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
    if (session?.user) {
      const uid = session.user.id;
      const email = session.user.email || '';
      const username = email.replace('@intal.app', '');
      callback({ uid, username });
    }
    // Nuk thirrim callback(null) këtu — logout e menaxhon App.tsx
  });

  return () => subscription.unsubscribe();
}

// ─── Data (chunks: max 400 rekorde / dokument për limitin 1MB) ───────────────

const TABLES = ['invoices', 'clients', 'items', 'stock_entries', 'config'] as const;
const CHUNK = 400;

// ID unik për këtë pajisje/tab — filtroni shkrimet tuaja nga onSnapshot
export const DEVICE_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);

// Shkruan chunks atomikisht me WriteBatch (max 500 ops/batch)
export async function cloudSave(uid: string, tableName: string, data: any[]): Promise<void> {
  const now = new Date().toISOString();
  const chunks: any[][] = [];
  for (let i = 0; i < Math.max(1, Math.ceil(data.length / CHUNK)); i++) {
    chunks.push(data.slice(i * CHUNK, (i + 1) * CHUNK));
  }

  // Gjej chunks të vjetra për fshirje
  const oldDocIds: string[] = [];
  for (let i = chunks.length; i < chunks.length + 20; i++) {
    const docId = i === 0 ? tableName : `${tableName}_${i}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'tables', docId));
      if (!snap.exists()) break;
      oldDocIds.push(docId);
    } catch { break; }
  }

  // Shkruaj TË GJITHA chunks në një batch (atomik — onSnapshot aktivizohet një herë)
  const batch = writeBatch(db);
  for (let i = 0; i < chunks.length; i++) {
    const docId = i === 0 ? tableName : `${tableName}_${i}`;
    batch.set(doc(db, 'users', uid, 'tables', docId), {
      data: chunks[i],
      chunkIndex: i,
      totalChunks: chunks.length,
      updatedAt: now,
      deviceId: DEVICE_ID,
    });
  }
  for (const docId of oldDocIds) {
    batch.delete(doc(db, 'users', uid, 'tables', docId));
  }
  await batch.commit();
}

// Lexon të gjitha chunks dhe i bashkon
async function loadTable(uid: string, tableName: string): Promise<any[]> {
  const first = await getDoc(doc(db, 'users', uid, 'tables', tableName));
  if (!first.exists()) return [];
  const d0 = first.data();
  if (!Array.isArray(d0.data)) return [];
  const total = d0.totalChunks || 1;
  const result = [...d0.data];
  for (let i = 1; i < total; i++) {
    const snap = await getDoc(doc(db, 'users', uid, 'tables', `${tableName}_${i}`));
    if (snap.exists() && Array.isArray(snap.data().data)) result.push(...snap.data().data);
  }
  return result;
}

export async function cloudLoadAll(uid: string): Promise<Record<string, CloudRow>> {
  const result: Record<string, CloudRow> = {};
  const now = new Date().toISOString();
  for (const table of TABLES) {
    const data = await loadTable(uid, table);
    if (data.length > 0 || table === 'config') {
      const snap = await getDoc(doc(db, 'users', uid, 'tables', table));
      const updatedAt = snap.exists() ? (snap.data().updatedAt || now) : now;
      result[table] = { data, updatedAt };
    }
  }
  return result;
}

export function cloudSubscribe(
  uid: string,
  onChange: (tableName: string, data: any[]) => void
): CloudChannel {
  const tablesCol = collection(db, 'users', uid, 'tables');
  const pending: Record<string, ReturnType<typeof setTimeout>> = {};
  // Snapshot i parë përmban TË GJITHA dokumentet si 'added' (gjendja aktuale e Firestore).
  // E injorojmë — nuk duam të mbishkruajmë localStorage me të dhëna të vjetra.
  // Vetëm ndryshimet PASUESE (nga pajisje të tjera) aplikohen.
  let initialDone = false;

  return onSnapshot(tablesCol, (snapshot) => {
    if (!initialDone) { initialDone = true; return; }

    const changed = new Set<string>();
    snapshot.docChanges().forEach(change => {
      if (change.type === 'modified' || change.type === 'added') {
        // Injorojmë shkrimet tona (nga ky tab/pajisje)
        if (change.doc.data().deviceId === DEVICE_ID) return;
        // Merr emrin bazë (invoices_1 → invoices)
        const base = change.doc.id.replace(/_\d+$/, '');
        changed.add(base);
      }
    });
    // Bashko chunks para se të njoftojmë
    changed.forEach(base => {
      if (pending[base]) clearTimeout(pending[base]);
      pending[base] = setTimeout(async () => {
        const data = await loadTable(uid, base);
        onChange(base, data);
      }, 200);
    });
  });
}

export function cloudUnsubscribe(channel: CloudChannel): void {
  if (channel) channel();
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function cloudGetAllUsers(): Promise<{ username: string; uid: string; createdAt: string }[]> {
  try {
    const snap = await getDocs(collection(db, 'usernames'));
    return snap.docs.map(d => ({ username: d.data().username, uid: d.data().uid, createdAt: d.data().createdAt || '' }));
  } catch { return []; }
}

export async function cloudDeleteUser(uid: string, username: string): Promise<void> {
  await deleteDoc(doc(db, 'usernames', username.toLowerCase().trim()));
  for (const table of TABLES) {
    await deleteDoc(doc(db, 'users', uid, 'tables', table));
  }
  await deleteDoc(doc(db, 'users', uid, 'profile', 'data'));
}

// ─── Pastrim total i të dhënave cloud për një user ────────────────────────────
export async function cloudClearAll(uid: string): Promise<void> {
  const tablesCol = collection(db, 'users', uid, 'tables');
  const snap = await getDocs(tablesCol);
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
}

// Aliases
export const cloudSaveConfig = (uid: string, config: any) => cloudSave(uid, 'config', [config]);

// Stub — lock/reset kërkon Firebase Admin SDK (server-side)
export async function cloudLockUser(_uid: string, _locked: boolean): Promise<void> {
  console.warn('[cloudSync] cloudLockUser: not available in client-side Firebase Auth');
}
export async function cloudResetPassword(_uid: string, _newHash: string): Promise<void> {
  console.warn('[cloudSync] cloudResetPassword: not available in client-side Firebase Auth');
}
export async function cloudUsernameExists(username: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'usernames', username.toLowerCase().trim()));
    return snap.exists();
  } catch { return false; }
}
