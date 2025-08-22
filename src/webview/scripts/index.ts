import { initState, getEntries, setSelectedIndex, getSelectedIndex, addEntry as stateAddEntry, updateEntry, removeEntry, markDirty as stateMarkDirty, clearDirty } from './state';
import { renderList, elements, refreshElements } from './dom';
import { initFilesUI, renderFilesList } from './files';
import { payloadToForm, formToPayload } from './payload';
import { postMessage, handleMessage } from './api';
import { safeJson, parseJson, arrayToLines } from './helpers';

let showRawJson = false;

function qs(id: string){ return document.getElementById(id) as HTMLElement; }

function markDirty(){ stateMarkDirty(); if((elements as any).dirtyEl) (elements as any).dirtyEl.classList.remove('hidden'); }

export function init(){
  // Ensure DOM elements are hooked up (in case script ran before DOMContentLoaded)
  refreshElements();
  console.debug('DeployBot: init called, journal data:', (window as any).__JOURNAL_DATA__);
  console.debug('DeployBot: elements after refresh:', elements);
  initState((window as any).__JOURNAL_DATA__);
  initFilesUI();
  // initial render
  renderList(selectEntry as any);

  // bind buttons
  (qs('addEntryBtn') as HTMLButtonElement).onclick = addEntry as any;
  (qs('duplicateEntryBtn') as HTMLButtonElement).onclick = duplicateEntry as any;
  (qs('deleteEntryBtn') as HTMLButtonElement).onclick = deleteEntry as any;
  (qs('saveBtn') as HTMLButtonElement).onclick = save as any;
  (qs('validateBtn') as HTMLButtonElement).onclick = validate as any;
  (qs('exportBtn') as HTMLButtonElement).onclick = exportSummary as any;
  (qs('runCommandBtn') as HTMLButtonElement).onclick = runCommand as any;
  (qs('payload-toggle') as HTMLButtonElement).onclick = togglePayloadView as any;
  (qs('payload-validate') as HTMLButtonElement).onclick = validatePayload as any;

  // mark dirty on input changes
  Object.values((elements as any).fields).forEach((el: any) => el && el.addEventListener('input', markDirty));
  // payload form inputs
  document.querySelectorAll('.payload-form input, .payload-form textarea, .payload-form select').forEach(el => el.addEventListener('input', markDirty));

  (elements as any).entryForm.addEventListener('input',()=>markDirty());
  (elements as any).entriesUl.addEventListener('click',()=>collectForm());

  window.addEventListener('message', handleMessage as any);

  // expose initial data if needed
}

function selectEntry(i: number){
  setSelectedIndex(i);
  const entries = getEntries();
  const e = entries[i];
  if(!e) return;
  (elements as any).emptyState.classList.add('hidden');
  (elements as any).entryForm.classList.remove('hidden');

  (elements as any).fields.title.value = e.title||'';
  (elements as any).fields.service.value = e.service||'';
  (elements as any).fields.type.value = e.type||'';
  (elements as any).fields.status.value = e.status||'success';
  (elements as any).fields.environment.value = e.environment||'';
  (elements as any).fields.timestamp.value = e.timestamp||new Date().toISOString();
  (elements as any).fields.command.value = e.command||'';
  (elements as any).fields.result.value = safeJson(e.result);
  (elements as any).fields.notes.value = e.notes||'';
  (elements as any).fields.tags.value = (e.tags||[]).join(', ');

  if (showRawJson) {
    (elements as any).fields.payload.value = safeJson(e.payload);
  } else {
    payloadToForm(e.payload);
  }

  renderList(selectEntry as any);
}

function collectForm(){
  const idx = getSelectedIndex();
  if (idx < 0) return;
  const entries = getEntries();
  const e = entries[idx];
  if (!e) return;

  e.title = (elements as any).fields.title.value.trim();
  e.service = (elements as any).fields.service.value.trim();
  e.type = (elements as any).fields.type.value.trim();
  e.status = (elements as any).fields.status.value.trim();
  e.environment = (elements as any).fields.environment.value.trim();
  e.timestamp = (elements as any).fields.timestamp.value.trim();
  e.command = (elements as any).fields.command.value.trim();
  e.result = parseJson((elements as any).fields.result.value);
  e.notes = (elements as any).fields.notes.value.trim();
  e.tags = (elements as any).fields.tags.value.split(',').map((t: string)=>t.trim()).filter(Boolean);

  if (showRawJson) {
    e.payload = parseJson((elements as any).fields.payload.value);
  } else {
    e.payload = formToPayload();
  }

  (elements as any).lastUpdatedEl.textContent = new Date().toLocaleTimeString();
  updateEntry(idx, e);
  renderList(selectEntry as any);
}

function addEntry(){
  const entry = {
    id: 'entry-'+Date.now(),
    title: 'New Entry',
    status: 'success',
    timestamp: new Date().toISOString(),
    tags: [],
    payload: { imageName: '' }
  };
  stateAddEntry(entry);
  markDirty();
  renderList(selectEntry as any);
  selectEntry(0);
}

function duplicateEntry(){
  const idx = getSelectedIndex();
  if (idx < 0) return;
  const entries = getEntries();
  const src = JSON.parse(JSON.stringify(entries[idx]));
  src.id = 'entry-'+Date.now();
  src.title = (src.title||'') + ' (copy)';
  entries.splice(idx+1, 0, src);
  markDirty();
  renderList(selectEntry as any);
}

function deleteEntry(){
  const idx = getSelectedIndex();
  if (idx < 0) return;
  removeEntry(idx);
  (elements as any).entryForm.classList.add('hidden');
  (elements as any).emptyState.classList.remove('hidden');
  markDirty();
  renderList(selectEntry as any);
}

function save(){
  collectForm();
  postMessage({ command: 'saveJournal', journal: { entries: getEntries() } });
  clearDirty();
  if ((elements as any).dirtyEl) (elements as any).dirtyEl.classList.add('hidden');
}

function validate(){
  collectForm();
  try{ JSON.stringify({ entries: getEntries() }); postMessage({ command: 'validateJson' }); }
  catch(e){ alert('Invalid JSON: '+(e as Error).message); }
}

function exportSummary(){ collectForm(); postMessage({ command: 'exportSummary' }); }

function runCommand(){
  const idx = getSelectedIndex();
  if (idx < 0) return;
  const entries = getEntries();
  const entry = entries[idx];
  const cmd = (elements as any).fields.command.value.trim();
  if (!cmd) { alert('No command to run'); return; }
  collectForm();
  const runBtn = qs('runCommandBtn') as HTMLButtonElement;
  const resultArea = qs('result') as HTMLTextAreaElement;
  if (runBtn) runBtn.disabled = true;
  if (resultArea) resultArea.value = 'Running...';
  postMessage({ command: 'runCommand', entry: entry, entryIndex: idx });
}

function togglePayloadView(){
  showRawJson = !showRawJson;
  const payloadForm = document.querySelector('.payload-form');
  const payloadTextarea = (elements as any).fields.payload;
  const jsonHint = qs('payload-json-hint');
  const toggleBtn = qs('payload-toggle');
  if (showRawJson) {
    if (payloadForm) payloadForm.classList.add('hidden');
    if (payloadTextarea) payloadTextarea.classList.remove('hidden');
    if (jsonHint) jsonHint.classList.remove('hidden');
    if (toggleBtn) toggleBtn.textContent = 'Show Form';
    const payloadObj = formToPayload();
    if (payloadTextarea) payloadTextarea.value = safeJson(payloadObj);
  } else {
    if (payloadForm) payloadForm.classList.remove('hidden');
    if (payloadTextarea) payloadTextarea.classList.add('hidden');
    if (jsonHint) jsonHint.classList.add('hidden');
    if (toggleBtn) toggleBtn.textContent = 'Show Raw JSON';
    const payloadObj = parseJson((elements as any).fields.payload.value);
    payloadToForm(payloadObj);
  }
}

function validatePayload(){
  const payloadObj = showRawJson ? parseJson((elements as any).fields.payload.value) : formToPayload();
  try{
    if (!payloadObj) { alert('Payload is empty'); return; }
    if (!payloadObj.imageName) { alert('Image Name is required'); return; }
    JSON.stringify(payloadObj);
    alert('Payload is valid!');
  } catch(e){ alert('Invalid payload: ' + (e as Error).message); }
}

// initialize once DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
