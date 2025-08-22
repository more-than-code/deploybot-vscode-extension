import { escapeHtml, safeJson } from './helpers';
import { getEntries, getSelectedIndex } from './state';

const qs = (id: string) => document.getElementById(id);
export const elements: any = {
  entriesUl: null,
  entryForm: null,
  emptyState: null,
  entryCountEl: null,
  lastUpdatedEl: null,
  dirtyEl: null,
  fields: {
    title: null, service: null, type: null, status: null,
    environment: null, timestamp: null, command: null, payload: null, result: null, notes: null, tags: null
  }
};

export function refreshElements(): void {
  elements.entriesUl = qs('entries');
  elements.entryForm = qs('entryForm');
  elements.emptyState = qs('emptyState');
  elements.entryCountEl = qs('entryCount');
  elements.lastUpdatedEl = qs('lastUpdated');
  elements.dirtyEl = qs('dirty');
  elements.fields.title = qs('title') as HTMLInputElement;
  elements.fields.service = qs('service') as HTMLInputElement;
  elements.fields.type = qs('type') as HTMLInputElement;
  elements.fields.status = qs('status') as HTMLSelectElement;
  elements.fields.environment = qs('environment') as HTMLInputElement;
  elements.fields.timestamp = qs('timestamp') as HTMLInputElement;
  elements.fields.command = qs('command') as HTMLTextAreaElement;
  elements.fields.payload = qs('payload') as HTMLTextAreaElement;
  elements.fields.result = qs('result') as HTMLTextAreaElement;
  elements.fields.notes = qs('notes') as HTMLTextAreaElement;
  elements.fields.tags = qs('tags') as HTMLInputElement;
}

export function renderList(onSelect: (i:number)=>void): void {
  // Ensure elements are refreshed before rendering
  if (!elements.entriesUl) {
    // try to refresh once
    try { refreshElements(); } catch (err) { /* ignore */ }
  }
  const entriesUl = elements.entriesUl as HTMLElement | null;
  if (!entriesUl) {
    console.warn('renderList: entries container not found; aborting render');
    return;
  }
  entriesUl.innerHTML = '';
  const entries = getEntries();
  entries.forEach((e: any, i: number) => {
    const li = document.createElement('li');
    li.className = 'entry-item' + (i === getSelectedIndex() ? ' active' : '');
    li.innerHTML = '<strong>'+escapeHtml(e.title||'Untitled')+'</strong><br><span class="small">'+escapeHtml(e.service||'')+'  • '+escapeHtml(e.status||'')+'</span>';
    li.onclick = () => onSelect(i);
    entriesUl.appendChild(li);
  });
  if (elements.entryCountEl) elements.entryCountEl.textContent = String(entries.length);
}
