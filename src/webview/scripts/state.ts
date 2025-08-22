let journal: any = {};
let selectedIndex = -1;
let dirty = false;

export function initState(data: any): void {
  journal = data || {};
  if (!journal.entries) journal.entries = [];
}

export function getJournal(): any { return journal; }
export function getEntries(): any[] { return journal.entries || []; }
export function setSelectedIndex(i: number): void { selectedIndex = i; }
export function getSelectedIndex(): number { return selectedIndex; }
export function isDirty(): boolean { return dirty; }
export function markDirty(): void { dirty = true; }
export function clearDirty(): void { dirty = false; }

export function addEntry(e: any): void { journal.entries.unshift(e); markDirty(); }
export function updateEntry(i: number, e: any): void { journal.entries[i] = e; }
export function removeEntry(i: number): void { journal.entries.splice(i,1); markDirty(); selectedIndex = -1; }
