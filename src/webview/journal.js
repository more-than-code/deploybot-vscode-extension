(function(){
  const vscode = acquireVsCodeApi();
  let journal = __JOURNAL_DATA__;
  if(!journal.entries) journal.entries = [];
  let selectedIndex = -1;
  let dirty = false;
  let showRawJson = false;

  const qs = id => document.getElementById(id);
  const entriesUl = qs('entries');
  const entryForm = qs('entryForm');
  const emptyState = qs('emptyState');
  const entryCountEl = qs('entryCount');
  const lastUpdatedEl = qs('lastUpdated');
  const dirtyEl = qs('dirty');
  
  const fieldIds = ['title','service','type','status','environment','timestamp','command','payload','result','notes','tags'];
  const fields = {}; 
  fieldIds.forEach(id => fields[id] = qs(id));

  // Payload form field IDs
  const payloadFieldIds = [
    'payload-imageName', 'payload-autoRemove', 'payload-imageTag', 'payload-serviceName',
    'payload-command', 'payload-env', 'payload-ports', 'payload-volumeMounts',
    'payload-networks', 'payload-files', 'payload-links', 'payload-shmSize',
    'payload-restartPolicy-name', 'payload-restartPolicy-maximumRetryCount',
    'payload-logConfig-type', 'payload-logConfig-config'
  ];
  const payloadFields = {};
  payloadFieldIds.forEach(id => payloadFields[id] = qs(id));
  // files KV list container
  const payloadFilesList = qs('payload-files-list');
  const payloadFilesAddBtn = qs('payload-files-add');

  function markDirty(){ 
    if(!dirty){ 
      dirty = true; 
      dirtyEl.classList.remove('hidden'); 
    } 
  }

  // Add event listeners for all fields
  Object.values(fields).forEach(el => el.addEventListener('input', markDirty));
  Object.values(payloadFields).forEach(el => el && el.addEventListener('input', markDirty));

  function escapeHtml(s=''){ 
    return s.replace(/[&<>\"]?/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]||c)); 
  }

  function safeJson(v){ 
    try{return JSON.stringify(v,null,2)}catch{return ''} 
  }

  function parseJson(t){ 
    if(!t.trim())return undefined; 
    try{return JSON.parse(t)}catch{return t} 
  }

  // Convert key=value lines to object
  function parseKeyValueLines(text) {
    if (!text || !text.trim()) return {};
    const result = {};
    text.split('\n').forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) return;
      // detect separator: prefer '=' but fallback to ':'
      let sepIndex = trimmed.indexOf('=');
      let sep = '=';
      if (sepIndex === -1) {
        sepIndex = trimmed.indexOf(':');
        sep = ':';
      }
      if (sepIndex > 0) {
        const key = trimmed.substring(0, sepIndex).trim();
        const value = trimmed.substring(sepIndex + 1).trim();
        if (key) result[key] = value;
      }
    });
    return result;
  }

  // Convert object to key=value lines
  function toKeyValueLines(obj) {
  if (!obj || typeof obj !== 'object') return '';
  return Object.entries(obj).map(([key, value]) => `${key}=${value}`).join('\n');
  }

  // Convert object to lines with custom separator (default '=')
  function toKeyValueLinesWithSep(obj, sep='='){
    if (!obj || typeof obj !== 'object') return '';
    return Object.entries(obj).map(([key, value]) => `${key}${sep}${value}`).join('\n');
  }

  // Convert array to lines
  function arrayToLines(arr) {
    if (!Array.isArray(arr)) return '';
    return arr.join('\n');
  }

  // Convert lines to array
  function linesToArray(text) {
    if (!text || !text.trim()) return [];
    return text.split('\n').map(line => line.trim()).filter(Boolean);
  }

  // Convert form data to DeployConfig object
  function formToPayload() {
    const payload = {};
    
    // Required fields
    const imageName = payloadFields['payload-imageName'].value.trim();
    if (imageName) payload.imageName = imageName;
    
  const autoRemove = payloadFields['payload-autoRemove'].value;
  // only set autoRemove when user explicitly chooses a value
  if (autoRemove !== undefined && autoRemove !== '') payload.autoRemove = autoRemove === 'true';

    // Optional fields
    const imageTag = payloadFields['payload-imageTag'].value.trim();
    if (imageTag) payload.imageTag = imageTag;

    const serviceName = payloadFields['payload-serviceName'].value.trim();
    if (serviceName) payload.serviceName = serviceName;

    const command = payloadFields['payload-command'].value.trim();
    if (command) payload.command = command;

    const env = linesToArray(payloadFields['payload-env'].value);
    if (env.length > 0) payload.env = env;

  const ports = parseKeyValueLines(payloadFields['payload-ports'].value);
    if (Object.keys(ports).length > 0) payload.ports = ports;

  const volumeMounts = parseKeyValueLines(payloadFields['payload-volumeMounts'].value);
    if (Object.keys(volumeMounts).length > 0) payload.volumeMounts = volumeMounts;

  const networks = parseKeyValueLines(payloadFields['payload-networks'].value);
    if (Object.keys(networks).length > 0) payload.networks = networks;

    // files from KV list
    const files = {};
    if (payloadFilesList) {
      const rows = payloadFilesList.querySelectorAll('.kv-row');
      rows.forEach(r => {
        const keyInput = r.querySelector('.kv-key');
        const valInput = r.querySelector('.kv-val');
        if (keyInput && valInput) {
          const k = keyInput.value.trim();
          const v = valInput.value;
          if (k) files[k] = v;
        }
      });
    }
    if (Object.keys(files).length > 0) payload.files = files;

    const links = linesToArray(payloadFields['payload-links'].value);
    if (links.length > 0) payload.links = links;

    const shmSize = parseInt(payloadFields['payload-shmSize'].value);
    if (!isNaN(shmSize) && shmSize > 0) payload.shmSize = shmSize;

    // Restart policy
    const restartPolicyName = payloadFields['payload-restartPolicy-name'].value;
    const restartPolicyMaxRetry = parseInt(payloadFields['payload-restartPolicy-maximumRetryCount'].value);
    if (restartPolicyName || !isNaN(restartPolicyMaxRetry)) {
      payload.restartPolicy = {};
      if (restartPolicyName) payload.restartPolicy.name = restartPolicyName;
      if (!isNaN(restartPolicyMaxRetry)) payload.restartPolicy.maximumRetryCount = restartPolicyMaxRetry;
    }

    // Log config
    const logConfigType = payloadFields['payload-logConfig-type'].value;
    const logConfigConfigText = payloadFields['payload-logConfig-config'].value;
    if (logConfigType || logConfigConfigText.trim()) {
      payload.logConfig = {};
      if (logConfigType) payload.logConfig.type = logConfigType;
      if (logConfigConfigText.trim()) {
        payload.logConfig.config = parseKeyValueLines(logConfigConfigText);
      }
    }

    return Object.keys(payload).length > 0 ? payload : undefined;
  }

  // Convert DeployConfig object to form data
  function payloadToForm(payload) {
    if (!payload || typeof payload !== 'object') {
      // Clear all fields
      Object.values(payloadFields).forEach(field => {
        if (field) {
          if (field.type === 'checkbox') {
            field.checked = false;
          } else {
            field.value = '';
          }
        }
      });
    // clear files list UI
    if (payloadFilesList) payloadFilesList.innerHTML = '';
      return;
    }

    payloadFields['payload-imageName'].value = payload.imageName || '';
  // leave empty when undefined so the field is optional
  payloadFields['payload-autoRemove'].value = payload.autoRemove === true ? 'true' : (payload.autoRemove === false ? 'false' : '');
    payloadFields['payload-imageTag'].value = payload.imageTag || '';
    payloadFields['payload-serviceName'].value = payload.serviceName || '';
    payloadFields['payload-command'].value = payload.command || '';
    payloadFields['payload-env'].value = arrayToLines(payload.env || []);
  payloadFields['payload-ports'].value = toKeyValueLinesWithSep(payload.ports || {}, ':');
  payloadFields['payload-volumeMounts'].value = toKeyValueLinesWithSep(payload.volumeMounts || {}, ':');
  payloadFields['payload-networks'].value = toKeyValueLinesWithSep(payload.networks || {}, ':');
  // populate files into the KV list UI
  renderFilesList(payload.files || {});
    payloadFields['payload-links'].value = arrayToLines(payload.links || []);
    payloadFields['payload-shmSize'].value = payload.shmSize || '';

    // Restart policy
    const restartPolicy = payload.restartPolicy || {};
    payloadFields['payload-restartPolicy-name'].value = restartPolicy.name || '';
    payloadFields['payload-restartPolicy-maximumRetryCount'].value = restartPolicy.maximumRetryCount || '';

    // Log config
    const logConfig = payload.logConfig || {};
    payloadFields['payload-logConfig-type'].value = logConfig.type || '';
    payloadFields['payload-logConfig-config'].value = toKeyValueLines(logConfig.config || {});
  }

  // Files KV list helpers
  function createFileRow(key='', value=''){
    const row = document.createElement('div');
    row.className='kv-row';
    const keyInput = document.createElement('input');
    keyInput.type='text';
    keyInput.placeholder='file path';
    keyInput.className='kv-key';
    keyInput.value = key;
    const valInput = document.createElement('textarea');
    valInput.placeholder='file content';
    valInput.className='kv-val';
    valInput.value = value;
    const delBtn = document.createElement('button');
    delBtn.type='button';
    delBtn.textContent='−';
    delBtn.title='Remove';
    delBtn.onclick = ()=>{ row.remove(); markDirty(); };
    row.appendChild(keyInput);
    row.appendChild(valInput);
    row.appendChild(delBtn);
    // mark dirty when changed
    keyInput.addEventListener('input', markDirty);
    valInput.addEventListener('input', markDirty);
    return row;
  }

  function renderFilesList(files){
    if(!payloadFilesList) return;
    payloadFilesList.innerHTML='';
    if(!files || typeof files !== 'object' || Object.keys(files).length===0) return;
    Object.entries(files).forEach(([k,v])=>{
      payloadFilesList.appendChild(createFileRow(k,v));
    });
  }

  // add button handler
  if(payloadFilesAddBtn){
    payloadFilesAddBtn.onclick = ()=>{
      if(!payloadFilesList) return;
      const row = createFileRow('','');
      payloadFilesList.appendChild(row);
      markDirty();
    };
  }

  function togglePayloadView() {
    showRawJson = !showRawJson;
    const payloadForm = qs('payload-form') || document.querySelector('.payload-form');
    const payloadTextarea = fields.payload;
    const jsonHint = qs('payload-json-hint');
    const toggleBtn = qs('payload-toggle');

    if (showRawJson) {
      // Show raw JSON, hide form
      if (payloadForm) payloadForm.classList.add('hidden');
      payloadTextarea.classList.remove('hidden');
      if (jsonHint) jsonHint.classList.remove('hidden');
      toggleBtn.textContent = 'Show Form';
      
      // Convert form to JSON
      const payloadObj = formToPayload();
      payloadTextarea.value = safeJson(payloadObj);
    } else {
      // Show form, hide raw JSON
      if (payloadForm) payloadForm.classList.remove('hidden');
      payloadTextarea.classList.add('hidden');
      if (jsonHint) jsonHint.classList.add('hidden');
      toggleBtn.textContent = 'Show Raw JSON';
      
      // Convert JSON to form
      const payloadObj = parseJson(payloadTextarea.value);
      payloadToForm(payloadObj);
    }
  }

  function validatePayload() {
    const payloadObj = showRawJson ? parseJson(fields.payload.value) : formToPayload();
    
    try {
      // Basic validation
      if (!payloadObj) {
        alert('Payload is empty');
        return;
      }
      
      if (!payloadObj.imageName) {
        alert('Image Name is required');
        return;
      }
      
      JSON.stringify(payloadObj); // Test JSON serialization
      alert('Payload is valid!');
    } catch (e) {
      alert('Invalid payload: ' + e.message);
    }
  }

  function renderList(){
    entriesUl.innerHTML='';
    journal.entries.forEach((e,i)=>{
      const li=document.createElement('li');
      li.className='entry-item'+(i===selectedIndex?' active':'');
      li.innerHTML='<strong>'+escapeHtml(e.title||'Untitled')+'</strong><br><span class="small">'+escapeHtml(e.service||'')+' • '+escapeHtml(e.status||'')+'</span>';
      li.onclick=()=>selectEntry(i);
      entriesUl.appendChild(li);
    });
    entryCountEl.textContent = String(journal.entries.length);
  }

  function selectEntry(i){
    selectedIndex=i; 
    const e=journal.entries[i]; 
    if(!e) return;
    
    emptyState.classList.add('hidden'); 
    entryForm.classList.remove('hidden');
    
    fields.title.value=e.title||'';
    fields.service.value=e.service||'';
    fields.type.value=e.type||'';
    fields.status.value=e.status||'success';
    fields.environment.value=e.environment||(journal.metadata&&journal.metadata.environment)||'';
    fields.timestamp.value=e.timestamp||new Date().toISOString();
    fields.command.value=e.command||'';
    fields.result.value=safeJson(e.result);
    fields.notes.value=e.notes||'';
    fields.tags.value=(e.tags||[]).join(', ');
    
    // Load payload into form
    if (showRawJson) {
      fields.payload.value=safeJson(e.payload);
    } else {
      payloadToForm(e.payload);
    }
    
    renderList();
  }

  function collectForm(){ 
    if(selectedIndex<0) return; 
    const e=journal.entries[selectedIndex]; 
    
    e.title=fields.title.value.trim(); 
    e.service=fields.service.value.trim(); 
    e.type=fields.type.value.trim(); 
    e.status=fields.status.value.trim(); 
    e.environment=fields.environment.value.trim(); 
    e.timestamp=fields.timestamp.value.trim(); 
    e.command=fields.command.value.trim(); 
    e.result=parseJson(fields.result.value); 
    e.notes=fields.notes.value.trim(); 
    e.tags=fields.tags.value.split(',').map(t=>t.trim()).filter(Boolean);
    
    // Collect payload
    if (showRawJson) {
      e.payload=parseJson(fields.payload.value);
    } else {
      e.payload=formToPayload();
    }
    
    lastUpdatedEl.textContent=new Date().toLocaleTimeString(); 
    renderList(); 
  }

  function addEntry(){ 
    const entry={
      id:'entry-'+Date.now(),
      title:'New Entry',
      status:'success',
      timestamp:new Date().toISOString(),
      tags:[],
      payload: {
        imageName: ''
      }
    }; 
    journal.entries.unshift(entry); 
    markDirty(); 
    renderList(); 
    selectEntry(0); 
  }

  function duplicateEntry(){ 
    if(selectedIndex<0)return; 
    const src=JSON.parse(JSON.stringify(journal.entries[selectedIndex])); 
    src.id='entry-'+Date.now(); 
    src.title=src.title+' (copy)'; 
    journal.entries.splice(selectedIndex+1,0,src); 
    markDirty(); 
    renderList(); 
  }

  function deleteEntry(){ 
    if(selectedIndex<0)return; 
    journal.entries.splice(selectedIndex,1); 
    selectedIndex=-1; 
    entryForm.classList.add('hidden'); 
    emptyState.classList.remove('hidden'); 
    markDirty(); 
    renderList(); 
  }

  function save(){ 
    collectForm(); 
    vscode.postMessage({command:'saveJournal', journal}); 
    dirty=false; 
    dirtyEl.classList.add('hidden'); 
  }

  function validate(){ 
    collectForm(); 
    try{ 
      JSON.stringify(journal); 
      vscode.postMessage({command:'validateJson'}); 
    } catch(e){ 
      console.error(e); 
      alert('Invalid JSON: '+e.message); 
    } 
  }

  function exportSummary(){ 
    collectForm(); 
    vscode.postMessage({command:'exportSummary'}); 
  }

  function runCommand(){ 
    if(selectedIndex<0) return; 
    const entry = journal.entries[selectedIndex]; 
    const cmd = fields.command.value.trim(); 
    if(!cmd) { alert('No command to run'); return; } 
  collectForm(); 
  // show running state
  const runBtn = qs('runCommandBtn');
  const resultArea = qs('result');
  runBtn.disabled = true;
  if (resultArea) { resultArea.value = 'Running...'; }
  vscode.postMessage({command:'runCommand', entry: entry, entryIndex: selectedIndex}); 
  }

  // Event listeners
  qs('addEntryBtn').onclick=addEntry;
  qs('duplicateEntryBtn').onclick=duplicateEntry;
  qs('deleteEntryBtn').onclick=deleteEntry;
  qs('saveBtn').onclick=save;
  qs('validateBtn').onclick=validate;
  qs('exportBtn').onclick=exportSummary;
  qs('runCommandBtn').onclick=runCommand;
  qs('payload-toggle').onclick=togglePayloadView;
  qs('payload-validate').onclick=validatePayload;

  entryForm.addEventListener('input',()=>markDirty());
  entriesUl.addEventListener('click',()=>collectForm());
  
  renderList();
  
  // Handle messages from extension
  window.addEventListener('message', event => {
    const message = event.data;
    switch (message.command) {
      case 'entryUpdated':
        // Update the journal data with the new entry
        if (message.entryIndex >= 0 && journal.entries[message.entryIndex]) {
          journal.entries[message.entryIndex] = message.entry;
          // If this is the currently selected entry, update the form
          if (selectedIndex === message.entryIndex) {
            selectEntry(selectedIndex);
            // populate result and re-enable run button
            const resultArea = qs('result');
            const runBtn = qs('runCommandBtn');
            if (resultArea) resultArea.value = safeJson(message.entry.result || message.entry.result);
            if (runBtn) runBtn.disabled = false;
          } else {
            renderList(); // Just update the list
          }
        }
        break;
    }
  });
})();
