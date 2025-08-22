import { parseKeyValueLines, toKeyValueLinesWithSep, arrayToLines, linesToArray } from './helpers';
import { renderFilesList } from './files';

const payloadFieldIds = [
  'payload-imageName', 'payload-autoRemove', 'payload-imageTag', 'payload-serviceName',
  'payload-command', 'payload-env', 'payload-ports', 'payload-volumeMounts',
  'payload-networks', 'payload-files', 'payload-links', 'payload-shmSize',
  'payload-restartPolicy-name', 'payload-restartPolicy-maximumRetryCount',
  'payload-logConfig-type', 'payload-logConfig-config'
];
const payloadFields: Record<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null> = {};
payloadFieldIds.forEach(id => payloadFields[id] = document.getElementById(id) as any);

export function formToPayload(): any {
  const payload: any = {};
  const imageName = (payloadFields['payload-imageName'] as HTMLInputElement)?.value.trim();
  if (imageName) payload.imageName = imageName;
  const autoRemove = (payloadFields['payload-autoRemove'] as HTMLSelectElement)?.value;
  if (autoRemove !== undefined && autoRemove !== '') payload.autoRemove = autoRemove === 'true';
  const imageTag = (payloadFields['payload-imageTag'] as HTMLInputElement)?.value.trim();
  if (imageTag) payload.imageTag = imageTag;
  const serviceName = (payloadFields['payload-serviceName'] as HTMLInputElement)?.value.trim();
  if (serviceName) payload.serviceName = serviceName;
  const command = (payloadFields['payload-command'] as HTMLInputElement)?.value.trim();
  if (command) payload.command = command;
  const env = linesToArray((payloadFields['payload-env'] as HTMLTextAreaElement)?.value || '');
  if (env.length > 0) payload.env = env;
  const ports = parseKeyValueLines((payloadFields['payload-ports'] as HTMLTextAreaElement)?.value || '');
  if (Object.keys(ports).length > 0) payload.ports = ports;
  const volumeMounts = parseKeyValueLines((payloadFields['payload-volumeMounts'] as HTMLTextAreaElement)?.value || '');
  if (Object.keys(volumeMounts).length > 0) payload.volumeMounts = volumeMounts;
  const networks = parseKeyValueLines((payloadFields['payload-networks'] as HTMLTextAreaElement)?.value || '');
  if (Object.keys(networks).length > 0) payload.networks = networks;
  // files from KV list
  const files: Record<string,string> = {};
  const payloadFilesList = document.getElementById('payload-files-list');
  if (payloadFilesList) {
    const rows = payloadFilesList.querySelectorAll('.kv-row');
    rows.forEach(r => {
      const keyInput = r.querySelector('.kv-key') as HTMLInputElement;
      const valInput = r.querySelector('.kv-val') as HTMLTextAreaElement;
      if (keyInput && valInput) {
        const k = keyInput.value.trim();
        const v = valInput.value;
        if (k) files[k] = v;
      }
    });
  }
  if (Object.keys(files).length > 0) payload.files = files;
  const links = linesToArray((payloadFields['payload-links'] as HTMLTextAreaElement)?.value || '');
  if (links.length > 0) payload.links = links;
  const shmSize = parseInt((payloadFields['payload-shmSize'] as HTMLInputElement)?.value || '');
  if (!isNaN(shmSize) && shmSize > 0) payload.shmSize = shmSize;
  const restartPolicyName = (payloadFields['payload-restartPolicy-name'] as HTMLSelectElement)?.value;
  const restartPolicyMaxRetry = parseInt((payloadFields['payload-restartPolicy-maximumRetryCount'] as HTMLInputElement)?.value || '');
  if (restartPolicyName || !isNaN(restartPolicyMaxRetry)) {
    payload.restartPolicy = {};
    if (restartPolicyName) payload.restartPolicy.name = restartPolicyName;
    if (!isNaN(restartPolicyMaxRetry)) payload.restartPolicy.maximumRetryCount = restartPolicyMaxRetry;
  }
  const logConfigType = (payloadFields['payload-logConfig-type'] as HTMLSelectElement)?.value;
  const logConfigConfigText = (payloadFields['payload-logConfig-config'] as HTMLTextAreaElement)?.value || '';
  if (logConfigType || logConfigConfigText.trim()) {
    payload.logConfig = {};
    if (logConfigType) payload.logConfig.type = logConfigType;
    if (logConfigConfigText.trim()) {
      payload.logConfig.config = parseKeyValueLines(logConfigConfigText);
    }
  }
  return Object.keys(payload).length > 0 ? payload : undefined;
}

export function payloadToForm(payload: any): void {
  // clear files list first
  const payloadFilesList = document.getElementById('payload-files-list');
  if (payloadFilesList) payloadFilesList.innerHTML = '';
  if (!payload || typeof payload !== 'object') {
    Object.values(payloadFields).forEach(field => {
      if (field) {
        if ((field as any).type === 'checkbox') (field as any).checked = false; else (field as any).value = '';
      }
    });
    return;
  }
  (payloadFields['payload-imageName'] as HTMLInputElement).value = payload.imageName || '';
  (payloadFields['payload-autoRemove'] as HTMLSelectElement).value = payload.autoRemove === true ? 'true' : (payload.autoRemove === false ? 'false' : '');
  (payloadFields['payload-imageTag'] as HTMLInputElement).value = payload.imageTag || '';
  (payloadFields['payload-serviceName'] as HTMLInputElement).value = payload.serviceName || '';
  (payloadFields['payload-command'] as HTMLInputElement).value = payload.command || '';
  (payloadFields['payload-env'] as HTMLTextAreaElement).value = arrayToLines(payload.env || []);
  (payloadFields['payload-ports'] as HTMLTextAreaElement).value = toKeyValueLinesWithSep(payload.ports || {}, ':');
  (payloadFields['payload-volumeMounts'] as HTMLTextAreaElement).value = toKeyValueLinesWithSep(payload.volumeMounts || {}, ':');
  (payloadFields['payload-networks'] as HTMLTextAreaElement).value = toKeyValueLinesWithSep(payload.networks || {}, ':');
  // populate files
  renderFilesList(payload.files || {});
  (payloadFields['payload-links'] as HTMLTextAreaElement).value = arrayToLines(payload.links || []);
  (payloadFields['payload-shmSize'] as HTMLInputElement).value = payload.shmSize || '';
  const restartPolicy = payload.restartPolicy || {};
  (payloadFields['payload-restartPolicy-name'] as HTMLSelectElement).value = restartPolicy.name || '';
  (payloadFields['payload-restartPolicy-maximumRetryCount'] as HTMLInputElement).value = restartPolicy.maximumRetryCount || '';
  const logConfig = payload.logConfig || {};
  (payloadFields['payload-logConfig-type'] as HTMLSelectElement).value = logConfig.type || '';
  (payloadFields['payload-logConfig-config'] as HTMLTextAreaElement).value = toKeyValueLinesWithSep(logConfig.config || {}, '=');
}
