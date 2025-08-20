(function(){
  const vscode = acquireVsCodeApi();
  let journal = __JOURNAL_DATA__;
  if(!journal.entries) journal.entries = [];
  let selectedIndex = -1;
  let dirty = false;
  const qs = id => document.getElementById(id);
  const entriesUl = qs('entries');
  const entryForm = qs('entryForm');
  const emptyState = qs('emptyState');
  const entryCountEl = qs('entryCount');
  const lastUpdatedEl = qs('lastUpdated');
  const dirtyEl = qs('dirty');
  const fieldIds = ['title','service','type','status','environment','timestamp','command','payload','result','notes','tags'];
  const fields = {}; fieldIds.forEach(id => fields[id] = qs(id));
  function markDirty(){ if(!dirty){ dirty = true; dirtyEl.classList.remove('hidden'); } }
  Object.values(fields).forEach(el => el.addEventListener('input', markDirty));
  function escapeHtml(s=''){ return s.replace(/[&<>\"]?/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]||c)); }
  function safeJson(v){ try{return JSON.stringify(v,null,2)}catch{return ''} }
  function parseJson(t){ if(!t.trim())return undefined; try{return JSON.parse(t)}catch{return t} }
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
    selectedIndex=i; const e=journal.entries[i]; if(!e) return;
    emptyState.classList.add('hidden'); entryForm.classList.remove('hidden');
    fields.title.value=e.title||'';
    fields.service.value=e.service||'';
    fields.type.value=e.type||'';
    fields.status.value=e.status||'success';
    fields.environment.value=e.environment||(journal.metadata&&journal.metadata.environment)||'';
    fields.timestamp.value=e.timestamp||new Date().toISOString();
    fields.command.value=e.command||'';
    fields.payload.value=safeJson(e.payload);
    fields.result.value=safeJson(e.result);
    fields.notes.value=e.notes||'';
    fields.tags.value=(e.tags||[]).join(', ');
    renderList();
  }
  function collectForm(){ if(selectedIndex<0) return; const e=journal.entries[selectedIndex]; e.title=fields.title.value.trim(); e.service=fields.service.value.trim(); e.type=fields.type.value.trim(); e.status=fields.status.value.trim(); e.environment=fields.environment.value.trim(); e.timestamp=fields.timestamp.value.trim(); e.command=fields.command.value.trim(); e.payload=parseJson(fields.payload.value); e.result=parseJson(fields.result.value); e.notes=fields.notes.value.trim(); e.tags=fields.tags.value.split(',').map(t=>t.trim()).filter(Boolean); lastUpdatedEl.textContent=new Date().toLocaleTimeString(); renderList(); }
  function addEntry(){ const entry={id:'entry-'+Date.now(),title:'New Entry',status:'success',timestamp:new Date().toISOString(),tags:[]}; journal.entries.unshift(entry); markDirty(); renderList(); selectEntry(0); }
  function duplicateEntry(){ if(selectedIndex<0)return; const src=JSON.parse(JSON.stringify(journal.entries[selectedIndex])); src.id='entry-'+Date.now(); src.title=src.title+' (copy)'; journal.entries.splice(selectedIndex+1,0,src); markDirty(); renderList(); }
  function deleteEntry(){ if(selectedIndex<0)return; journal.entries.splice(selectedIndex,1); selectedIndex=-1; entryForm.classList.add('hidden'); emptyState.classList.remove('hidden'); markDirty(); renderList(); }
  function save(){ collectForm(); vscode.postMessage({command:'saveJournal', journal}); dirty=false; dirtyEl.classList.add('hidden'); }
  function validate(){ collectForm(); try{ JSON.stringify(journal); vscode.postMessage({command:'validateJson'}); } catch(e){ console.error(e); alert('Invalid JSON: '+e.message); } }
  function exportSummary(){ collectForm(); vscode.postMessage({command:'exportSummary'}); }
  function runCommand(){ 
    if(selectedIndex<0) return; 
    const entry = journal.entries[selectedIndex]; 
    const cmd = fields.command.value.trim(); 
    if(!cmd) { alert('No command to run'); return; } 
    collectForm(); 
    vscode.postMessage({command:'runCommand', entry: entry, entryIndex: selectedIndex}); 
  }
  qs('addEntryBtn').onclick=addEntry;
  qs('duplicateEntryBtn').onclick=duplicateEntry;
  qs('deleteEntryBtn').onclick=deleteEntry;
  qs('saveBtn').onclick=save;
  qs('validateBtn').onclick=validate;
  qs('exportBtn').onclick=exportSummary;
  qs('runCommandBtn').onclick=runCommand;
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
          } else {
            renderList(); // Just update the list
          }
        }
        break;
    }
  });
})();
