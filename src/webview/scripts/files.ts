import { markDirty as stateMarkDirty } from './state';
import { safeJson } from './helpers';

const qs = (id: string) => document.getElementById(id);

export function createFileRow(key = '', value = ''): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'kv-row';
  const keyInput = document.createElement('input');
  keyInput.type = 'text';
  keyInput.placeholder = 'file path';
  keyInput.className = 'kv-key';
  keyInput.value = key;
  const valInput = document.createElement('textarea');
  valInput.placeholder = 'file content';
  valInput.className = 'kv-val';
  valInput.value = value;
  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.textContent = '\u2212';
  delBtn.title = 'Remove';
  delBtn.onclick = () => { row.remove(); stateMarkDirty(); };
  row.appendChild(keyInput);
  row.appendChild(valInput);
  row.appendChild(delBtn);
  // mark dirty when changed
  keyInput.addEventListener('input', stateMarkDirty);
  valInput.addEventListener('input', stateMarkDirty);
  return row;
}

export function renderFilesList(files: Record<string,string> | undefined): void {
  const payloadFilesList = qs('payload-files-list');
  if(!payloadFilesList) return;
  payloadFilesList.innerHTML = '';
  if(!files || typeof files !== 'object' || Object.keys(files).length === 0) return;
  Object.entries(files).forEach(([k,v]) => {
    payloadFilesList.appendChild(createFileRow(k,v));
  });
}

export function initFilesUI(): void {
  const payloadFilesList = qs('payload-files-list');
  const payloadFilesAddBtn = qs('payload-files-add');
  if (payloadFilesAddBtn) {
    payloadFilesAddBtn.addEventListener('click', () => {
      if (!payloadFilesList) return;
      const row = createFileRow('','');
      payloadFilesList.appendChild(row);
      stateMarkDirty();
    });
  }
}
