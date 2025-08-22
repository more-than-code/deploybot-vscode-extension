import { payloadToForm } from './payload';
import { safeJson } from './helpers';
import { updateEntry, getSelectedIndex } from './state';

const vscode = (window as any).acquireVsCodeApi ? ((window as any).acquireVsCodeApi() as any) : { postMessage: ()=>{} };

export function postMessage(msg: any): void { vscode.postMessage(msg); }

export function handleMessage(event: any): void {
  const message = event.data;
  switch (message.command) {
    case 'entryUpdated':
      if (message.entryIndex >= 0) {
        updateEntry(message.entryIndex, message.entry);
        if (getSelectedIndex() === message.entryIndex) {
          // refresh form fields and show concise response
          payloadToForm(message.entry.payload);
          const resultArea = document.getElementById('result') as HTMLTextAreaElement | null;
          const runBtn = document.getElementById('runCommandBtn') as HTMLButtonElement | null;
          // derive API response similar to previous logic
          let apiResponse: any;
          if (message.response !== undefined) apiResponse = message.response;
          else if (message.entry && message.entry.result !== undefined) {
            const r = message.entry.result;
            if (r && typeof r === 'object' && r.response !== undefined) apiResponse = r.response;
            else if (r && typeof r === 'object' && r.stderr && typeof r.stderr === 'string' && r.stderr.toLowerCase().includes('error response from daemon')) apiResponse = { error: r.stderr.trim() };
            else if (r && typeof r === 'object' && r.stdout && typeof r.stdout === 'string') {
              try { apiResponse = JSON.parse(r.stdout); } catch (e) { apiResponse = r.stdout; }
            } else apiResponse = r;
          }
          if (resultArea) resultArea.value = apiResponse !== undefined ? safeJson(apiResponse) : '';
          if (runBtn) runBtn.disabled = false;
        }
      }
      break;
  }
}
