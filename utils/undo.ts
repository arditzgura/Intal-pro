import { Invoice } from '../types';

// Vetëm faturat që ndryshuan nga një veprim: gjendja para dhe pas
export interface UndoEntry { label: string; before: Invoice[]; after: Invoice[]; }

// Statusi rillogaritet vetë, prandaj nuk krahasohet
const same = (a: Invoice, b: Invoice) => JSON.stringify({ ...a, status: '' }) === JSON.stringify({ ...b, status: '' });

export function buildUndoEntry(prev: Invoice[], next: Invoice[], label: string): UndoEntry | null {
  const nextMap = new Map(next.map(i => [i.id, i]));
  const before = prev.filter(p => { const n = nextMap.get(p.id); return !n || JSON.stringify(n) !== JSON.stringify(p); });
  if (!before.length) return null;
  const after = before.map(b => nextMap.get(b.id)).filter((i): i is Invoice => !!i);
  return { label, before, after };
}

// null = faturat janë ndryshuar ndërkohë, nuk zhbëhet që të mos humbasin të dhëna
export function applyUndo(current: Invoice[], entry: UndoEntry): Invoice[] | null {
  const curMap = new Map(current.map(i => [i.id, i]));
  const afterMap = new Map(entry.after.map(i => [i.id, i]));
  const ids = new Set([...entry.before, ...entry.after].map(i => i.id));
  for (const id of ids) {
    const cur = curMap.get(id);
    const aft = afterMap.get(id);
    if (aft ? !cur || !same(cur, aft) : !!cur) return null;
  }
  const beforeMap = new Map(entry.before.map(i => [i.id, i]));
  const removed = entry.before.filter(b => !curMap.has(b.id));
  // Faturat që s'ekzistonin më parë (p.sh. ribërja e një fshirjeje) hiqen
  const kept = current.filter(i => beforeMap.has(i.id) || !afterMap.has(i.id));
  return [...removed, ...kept.map(i => beforeMap.get(i.id) || i)];
}
