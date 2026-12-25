const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fields=form=>Object.fromEntries(new FormData(form));
const countryKey=v=>{const s=String(v).trim().toLowerCase();return ({us:'usa','united states':'usa','united states of america':'usa','united kingdom':'uk','great britain':'uk',in:'india',de:'germany'})[s]||s;};
const marketOf=j=>j.work_mode==='Remote'?'remote':j.country.split(/[,|;/]/).some(c=>countryKey(c)==='india')?'india':'abroad';
const appliedStatuses=new Set(['Applied','Assessment','Interview','Offer','Rejected','Withdrawn']);
let csrf='',user=null,jobs=[],statuses=[],settings={},market='india',view='new',coverId=null,importText='',pollTimer,toastTimer,taskStates=new Map(),pollBusy=false,sessionVersion=0;
async function api(path,{method='GET',body}={}){
  const version=sessionVersion;
  let response;
  try{response=await fetch('/api'+path,{method,credentials:'same-origin',headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(csrf?{'X-CSRF-Token':csrf}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});}
  catch{connection(false);throw new Error('Cannot reach ORBIT. Make sure the backend laptop is awake and online.');}
  connection(true);const data=await response.json();
  if(version!==sessionVersion)throw new Error('Your session changed. Please retry in the current account.');
  if(!response.ok){if(response.status===401&&!['/login','/account','/password'].includes(path))signedOut();throw new Error(data.error||'The request failed');}
  return data;
}
function connection(ok){$('connection').textContent=ok?'● Connected':'● Backend offline';$('connection').classList.toggle('offline',!ok);}
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),5000);}
function fill(form,data){for(const [key,value] of Object.entries(data||{})){const el=form.elements.namedItem(key);if(el)el.value=value??'';}}
function signedOut(){
  sessionVersion++;
  clearInterval(pollTimer);csrf='';user=null;jobs=[];settings={};coverId=null;taskStates.clear();
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelectorAll('dialog form').forEach(f=>f.reset());
  $('coverText').value='';$('csvText').value='';$('importReport').textContent='';$('jobs').replaceChildren();$('taskPanel').replaceChildren();$('keyList').replaceChildren();$('historyList').replaceChildren();
  $('appView').hidden=true;$('loginView').hidden=false;
}
async function signedIn(result){
  sessionVersion++;
  csrf=result.csrf;user=result.user;market='india';view='new';
  $('loginView').hidden=true;$('appView').hidden=false;$('userName').textContent=user.name;
  await Promise.all([loadJobs(),loadSettings()]);render();await poll();clearInterval(pollTimer);pollTimer=setInterval(()=>void poll(),4000);
}
function switchAuth(signup){$('loginForm').hidden=signup;$('signupSwitch').hidden=signup;$('signupForm').hidden=!signup;document.querySelector('.login-card').classList.toggle('signup',signup);$('loginError').textContent='';$('signupError').textContent='';}
$('showSignup').onclick=()=>switchAuth(true);$('showLogin').onclick=()=>switchAuth(false);
for(const type of ['login','signup'])$(type+'Form').addEventListener('submit',async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type=submit]'),data=fields(form);$(type+'Error').textContent='';
  if(type==='signup'&&data.password!==data.confirmPassword){$('signupError').textContent='Passwords do not match';return;}
  button.disabled=true;
  try{await signedIn(await api('/'+type,{method:'POST',body:data}));form.reset();}
  catch(e){$(type+'Error').textContent=e.message;}finally{button.disabled=false;}
});
$('logoutBtn').onclick=async()=>{try{await api('/logout',{method:'POST',body:{}});signedOut();switchAuth(false);}catch(e){toast(e.message);}};
async function loadJobs(){const data=await api('/jobs');jobs=data.jobs;statuses=data.statuses;render();}
async function loadSettings(){settings=await api('/settings');user=settings.user||user;$('userName').textContent=user.name;renderPreferences();return settings;}
function renderPreferences(){const list=settings.preferences?.preferredCountries||[];$('preferenceSummary').textContent=list.length?'Country preference: '+list.join(' → '):'Set country preferences to personalize your shortlist';}
function preferenceRank(j){const list=settings.preferences?.preferredCountries||[],countries=j.country.split(/[,|;/]/).map(countryKey);let best=list.length;list.forEach((c,i)=>{if(countries.includes(countryKey(c)))best=Math.min(best,i);});return best;}
function matchesStatus(j){if(view==='new')return j.status==='New';if(view==='saved')return j.star||['Saved','Ready to apply'].includes(j.status);if(view==='applications')return appliedStatuses.has(j.status)||j.status==='Ready to apply';if(view==='dismissed')return j.status==='Not interested';return true;}
function render(){
  if(!user)return;
  $('statNew').textContent=jobs.filter(j=>j.status==='New').length;$('statActive').textContent=jobs.filter(j=>['Applied','Assessment'].includes(j.status)).length;$('statInterview').textContent=jobs.filter(j=>['Interview','Offer'].includes(j.status)).length;$('statDismissed').textContent=jobs.filter(j=>j.status==='Not interested').length;
  for(const m of ['india','remote','abroad'])$('count'+m[0].toUpperCase()+m.slice(1)).textContent=jobs.filter(j=>marketOf(j)===m).length;
  document.querySelectorAll('[data-market]').forEach(b=>b.classList.toggle('active',b.dataset.market===market));document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  const titles={india:['Jobs in India','Explore opportunities based in India.'],remote:['Remote Jobs','Remote opportunities in India and abroad. Check location eligibility.'],abroad:['Jobs Abroad','Explore roles outside India, ordered by your preferences.']};
  $('sectionTitle').textContent=titles[market][0];$('sectionDescription').textContent=titles[market][1];
  const query=$('filterQuery').value.trim().toLowerCase(),category=$('filterCategory').value,country=$('filterCountry').value.trim().toLowerCase(),visa=$('filterVisa').value;
  const filtered=jobs.filter(j=>marketOf(j)===market&&matchesStatus(j)&&(!category||j.category===category)&&(!visa||j.visa_support===visa)&&(!country||j.country.toLowerCase().includes(country))&&(!query||[j.company,j.title,j.notes,j.location,j.country].join(' ').toLowerCase().includes(query))).sort((a,b)=>preferenceRank(a)-preferenceRank(b)||b.updated_at.localeCompare(a.updated_at));
  $('resultCount').textContent=`${filtered.length} ${filtered.length===1?'opportunity':'opportunities'}`;
  $('jobs').innerHTML=filtered.length?filtered.map(card).join(''):empty();
}
function empty(){const description=view==='dismissed'?'Jobs you flag as not interested, incorrect, or unavailable will stay here.':view==='applications'?'Mark a job as applied after you submit. Your progress will stay here.':'Discover matching jobs or import a CSV to begin. Your previous decisions will always be remembered.';return `<div class="empty"><div class="empty-symbol">↗</div><h3>${view==='new'?'A fresh start. A world of possibilities.':'Nothing here yet.'}</h3><p>${description}</p><div class="empty-actions"><button class="primary" data-open="searchDialog">✦ Discover jobs</button><button data-open="importDialog">↑ Import CSV</button></div></div>`;}
function card(j){
  const done=appliedStatuses.has(j.status),dismissed=j.status==='Not interested';
  const initials=j.company.split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
  const badge=j.category==='ML'?'violet':j.category==='ADAS'?'blue':'amber';
  return `<article class="job" data-job="${esc(j.id)}"><div class="job-top"><div class="company-icon" aria-hidden="true">${esc(initials)}</div><div class="job-heading"><div class="company">${esc(j.company)}</div><h3>${esc(j.title)}</h3></div><button class="star ${j.star?'selected':''}" data-action="star" aria-label="${j.star?'Unsave':'Save'} ${esc(j.title)}">${j.star?'★':'☆'}</button></div>
  <div class="chips"><span class="chip ${badge}">${esc(j.category)}</span><span class="chip ${j.visa_support==='Confirmed'?'mint':''}">Visa: ${esc(j.visa_support)}</span><span class="chip">${esc(j.work_mode)}</span>${j.status!=='New'?`<span class="chip ${dismissed?'amber':'mint'}">${esc(j.dismissal_reason||j.status)}</span>`:''}</div>
  <div class="job-info"><div><div class="info-label">Location</div><div class="info-value">${esc([j.location,j.country].filter(Boolean).join(', ')||'Not specified')}</div></div><div><div class="info-label">Salary</div><div class="info-value salary">${esc(j.salary)}</div></div><div><div class="info-label">Resume</div><div class="info-value">${esc(j.resume)}</div></div><div><div class="info-label">Posted / deadline</div><div class="info-value">${esc(j.posted_date||'Unknown')} / ${esc(j.deadline||'Not stated')}</div></div></div>
  ${j.work_mode==='Remote'?`<div class="job-meta">Remote eligibility: ${esc(j.remote_eligibility)}</div>`:''}${j.possible_duplicate_of?'<div class="chip amber">Similar role already in your history — review before applying</div>':''}
  <p class="job-summary">${esc(j.notes.slice(0,330))}${j.notes.length>330?'…':''}</p><div class="job-meta">${esc(j.verification)}${j.evidence_url?` · <a href="${esc(j.evidence_url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>`:''}</div>
  <div class="job-actions"><label class="check"><input type="checkbox" data-action="applied" ${done?'checked':''} ${dismissed?'disabled':''}>I have applied</label><a class="apply-link" href="${esc(j.apply_url)}" target="_blank" rel="noopener noreferrer">Open job ↗</a></div>
  <div class="card-controls"><select data-action="status" aria-label="Application status for ${esc(j.title)}">${statuses.map(s=>`<option ${j.status===s?'selected':''}>${esc(s)}</option>`).join('')}</select><button data-action="cover">✦ Cover letter</button></div>
  <div class="card-controls">${dismissed?'<button data-action="restore">↶ Return to Discover</button>':'<select data-action="dismiss" aria-label="Flag this listing"><option value="">Flag / not interested…</option><option>Not interested</option><option>Wrong listing</option><option>Listing unavailable</option></select>'}<button data-action="history">History</button></div>
  <details><summary>Notes, dates & full description</summary><p class="job-summary">${esc(j.notes)}</p><label>Private notes<textarea data-action="notes" rows="3">${esc(j.private_notes)}</textarea></label><div class="form-grid"><label>Applied date<input type="date" data-action="applied_date" value="${esc(j.applied_date)}"></label><label>Follow-up date<input type="date" data-action="follow_date" value="${esc(j.follow_date)}"></label></div></details></article>`;
}
for(const id of ['filterQuery','filterCategory','filterCountry','filterVisa'])$(id).addEventListener('input',render);
$('navigation').onclick=e=>{const b=e.target.closest('[data-market]');if(b){market=b.dataset.market;render();}};
$('statusTabs').onclick=e=>{const b=e.target.closest('[data-view]');if(b){view=b.dataset.view;render();}};
$('refreshBtn').onclick=()=>loadJobs().catch(e=>toast(e.message));
async function patch(id,data,rerender=true){const updated=await api('/jobs/'+encodeURIComponent(id),{method:'PATCH',body:data});jobs=jobs.map(j=>j.id===id?updated:j);if(rerender)render();return updated;}
$('jobs').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-action]');if(!b)return;const id=b.closest('[data-job]').dataset.job,j=jobs.find(x=>x.id===id);if(!j)return;
  b.disabled=true;try{if(b.dataset.action==='star')await patch(id,{star:!j.star});if(b.dataset.action==='restore')await patch(id,{status:'New'});if(b.dataset.action==='cover')openCover(j);if(b.dataset.action==='history'){const h=await api('/jobs/'+id+'/history');$('historyList').innerHTML=h.map(x=>`<div class="history-entry">${esc(x.event)}<small>${esc(new Date(x.created_at).toLocaleString())}</small></div>`).join('');$('historyDialog').showModal();}}catch(err){toast(err.message);}finally{b.disabled=false;}
});
$('jobs').addEventListener('change',async e=>{
  const el=e.target,id=el.closest('[data-job]')?.dataset.job,action=el.dataset.action;if(!id||!action)return;
  let update;if(action==='applied')update={status:el.checked?'Applied':'New'};if(action==='status')update={status:el.value};if(action==='dismiss'&&el.value)update={status:'Not interested',dismissal_reason:el.value};if(action==='notes')update={private_notes:el.value};if(['applied_date','follow_date'].includes(action))update={[action]:el.value};if(!update)return;
  el.disabled=true;try{await patch(id,update,action!=='notes');toast(action==='dismiss'?'Moved to Not interested. Future imports will keep this decision.':'Saved');}catch(err){toast(err.message);}finally{el.disabled=false;}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)void openDialog(b.dataset.open);const close=e.target.closest('[data-close]');if(close)close.closest('dialog').close();});
async function openDialog(id){
  try{
    if(id==='settingsDialog'){await loadSettings();renderSettings();}
    if(id==='preferencesDialog'){fill($('preferencesForm'),{...settings.preferences,preferredCountries:(settings.preferences?.preferredCountries||[]).join(', ')});}
    if(id==='searchDialog'){const form=$('searchForm');fill(form,{market,keywords:settings.preferences?.keywords||'graduate software engineer',graduationYear:settings.preferences?.graduationYear||2027,countries:market==='india'?'India':'',visa:market==='abroad'?'Confirmed':'Any'});}
    if(id==='addDialog'){fill($('addForm'),{country:market==='india'?'India':'',work_mode:market==='remote'?'Remote':'Onsite'});}
    $(id).querySelectorAll('[data-error]').forEach(el=>el.textContent='');$(id).showModal();
  }catch(e){toast(e.message);}
}
function bindForm(id,handler,errorTarget){$(id).addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector('[type=submit]'),error=errorTarget?$(errorTarget):form.querySelector('[data-error]');if(error)error.textContent='';b.disabled=true;try{await handler(fields(form),form);}catch(err){if(error)error.textContent=err.message;toast(err.message);}finally{b.disabled=false;}});}
bindForm('addForm',async(data,form)=>{const r=await api('/jobs',{method:'POST',body:data});form.closest('dialog').close();form.reset();await loadJobs();toast(r.added?'Opportunity added':'Existing opportunity updated; status preserved');});
bindForm('searchForm',async(data,form)=>{data.fresh=form.elements.fresh.checked;await api('/tasks',{method:'POST',body:{type:'search',payload:data}});form.closest('dialog').close();toast('Search queued. You can keep using ORBIT.');await poll();});
bindForm('preferencesForm',async(data,form)=>{data.preferredCountries=data.preferredCountries.split(',').map(s=>s.trim()).filter(Boolean);const result=await api('/settings',{method:'POST',body:{preferences:data}});settings.preferences=result.preferences;renderPreferences();render();form.closest('dialog').close();toast('Preferences saved');});
$('csvText').addEventListener('input',()=>{$('commitImport').disabled=true;importText='';});
$('csvFile').onchange=async e=>{const file=e.target.files[0];if(file){if(file.size>6*1024*1024){toast('Choose a CSV smaller than 6 MB');return;}$('csvText').value=await file.text();$('csvText').dispatchEvent(new Event('input'));}};
function importSummary(r){return `${r.preview?'Preview':'Imported'}: ${r.added} new · ${r.updated} existing updated · ${r.suppressed} previous decisions preserved\n${r.possibleDuplicates} similar roles to review · ${r.errors.length} invalid rows${r.errors.length?'\n\n'+r.errors.slice(0,30).map(e=>`Row ${e.row}: ${e.message}`).join('\n'):''}`;}
for(const [id,commit] of [['previewImport',false],['commitImport',true]])$(id).onclick=async()=>{
  $(id).disabled=true;$('importReport').hidden=false;$('importReport').classList.remove('error');
  try{if(commit&&$('csvText').value!==importText)throw new Error('CSV changed. Preview it again.');const text=$('csvText').value;const r=await api('/import',{method:'POST',body:{csv:text,commit}});$('importReport').textContent=importSummary(r);if(!commit){importText=text;$('commitImport').disabled=r.validRows===0;}else{await loadJobs();toast('CSV imported; previous decisions preserved');}}
  catch(e){$('importReport').textContent=e.message;$('importReport').classList.add('error');$('commitImport').disabled=true;}finally{if(!commit)$(id).disabled=false;}
};
$('restoreBtn').onclick=()=>$('restoreFile').click();
$('restoreFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>6*1024*1024)throw new Error('Backup must be smaller than 6 MB');const data=JSON.parse(await file.text());if(!confirm('Merge this backup into your account? Your existing application decisions will be kept.'))return;const r=await api('/restore',{method:'POST',body:data});await loadJobs();toast(r.message);}catch(err){toast(err.message);}};
function renderSettings(){
  fill($('accountForm'),user);$('accountForm').elements.currentPassword.value='';fill($('profileForm'),settings.profile);fill($('modelForm'),settings.ai);
  const projects=[...new Set(settings.ai.keys.map(k=>k.project))];$('activeProject').innerHTML='<option value="">First configured project</option>'+projects.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join('');$('activeProject').value=settings.ai.activeProject||'';
  $('keyList').innerHTML=settings.ai.keys.length?settings.ai.keys.map(k=>`<div class="key-row"><span>${esc(k.label)} · ${esc(k.project)} · ending ${esc(k.suffix)}</span><button data-remove-key="${esc(k.id)}">Remove</button></div>`).join(''):'<p class="hint">No API keys configured. Tracking and CSV import work without AI.</p>';
}
bindForm('accountForm',async(data,form)=>{const r=await api('/account',{method:'POST',body:data});user=r.user;$('userName').textContent=user.name;form.elements.currentPassword.value='';await loadSettings();renderSettings();toast('Account details saved');},'settingsMessage');
bindForm('passwordForm',async(data,form)=>{await api('/password',{method:'POST',body:data});form.reset();signedOut();switchAuth(false);toast('Password changed. Sign in with your new password.');},'settingsMessage');
bindForm('profileForm',async(data)=>{await api('/settings',{method:'POST',body:{profile:data}});await loadSettings();toast('Application profile saved');},'settingsMessage');
bindForm('keyForm',async(data,form)=>{await api('/settings',{method:'POST',body:{ai:data}});form.reset();await loadSettings();renderSettings();toast('Credential encrypted and saved on the backend');},'settingsMessage');
bindForm('modelForm',async(data)=>{await api('/settings',{method:'POST',body:{ai:data}});await loadSettings();renderSettings();toast('AI settings saved');},'settingsMessage');
$('keyList').onclick=async e=>{const b=e.target.closest('[data-remove-key]');if(!b)return;b.disabled=true;try{await api('/settings',{method:'POST',body:{ai:{removeId:b.dataset.removeKey}}});await loadSettings();renderSettings();}catch(err){toast(err.message);b.disabled=false;}};
function openCover(j){coverId=j.id;$('coverJob').textContent=j.title+' · '+j.company;$('coverText').value=j.cover_letter||'';$('coverMessage').textContent='Review the draft before using it.';$('coverInstructions').value='';$('coverDialog').showModal();}
$('generateCover').onclick=async()=>{const b=$('generateCover');b.disabled=true;try{await api('/tasks',{method:'POST',body:{type:'cover',payload:{jobId:coverId,instructions:$('coverInstructions').value}}});$('coverMessage').textContent='Draft queued. You can close this window; the result will be saved to the job.';await poll();}catch(err){$('coverMessage').textContent=err.message;}finally{b.disabled=false;}};
$('saveCover').onclick=async()=>{try{await patch(coverId,{cover_letter:$('coverText').value});$('coverMessage').textContent='Edits saved';}catch(e){$('coverMessage').textContent=e.message;}};
$('downloadCover').onclick=()=>{
  const job=jobs.find(j=>j.id===coverId),text=$('coverText').value.trim();if(!text){toast('Generate or write a letter first');return;}
  const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'}),profile=settings.profile||{};let y=22;
  doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text(profile.name||user.name,20,y);y+=8;doc.setFont('helvetica','normal');doc.setFontSize(9);
  const contact=[profile.email,profile.phone,profile.location].filter(Boolean).join(' | ');for(const line of doc.splitTextToSize(contact,170)){doc.text(line,20,y);y+=4;}
  y+=10;doc.setFontSize(11);
  for(const line of doc.splitTextToSize(text,170)){if(y>275){doc.addPage();y=22;}doc.text(line,20,y);y+=5.5;}
  doc.save('ORBIT-'+String(job?.company||'cover-letter').replace(/[^a-zA-Z0-9_-]/g,'-')+'.pdf');
};
async function poll(){
  if(!user||pollBusy)return;pollBusy=true;
  try{
    const tasks=await api('/tasks');if(!user)return;
    let changed=false;
    for(const t of tasks){if(taskStates.has(t.id)&&taskStates.get(t.id)!==t.status&&t.status==='complete')changed=true;taskStates.set(t.id,t.status);}
    const visible=tasks.slice(0,3);$('taskPanel').hidden=!visible.length;
    $('taskPanel').innerHTML=visible.map(t=>`<div class="task-entry"><strong>${t.type==='search'?'Job discovery':'Cover letter'} · ${esc(t.status)}</strong>${t.error?`<small class="error">${esc(t.error)}</small>`:''}${t.result&&t.type==='search'?`<small>${t.result.added} added · ${t.result.updated} existing · ${t.result.suppressed} previous decisions preserved · ${t.result.filteredOut||0} filtered out${t.result.cached?' · Cached search':''}</small><div class="source-list">${(t.result.sources||[]).slice(0,10).map(s=>`<a target="_blank" rel="noopener noreferrer" href="${esc(s.url)}">${esc(s.title||'Search source')} ↗</a>`).join('')}</div>`:''}</div>`).join('');
    visible.forEach((t,i)=>{if(t.result?.suggestions){const frame=document.createElement('iframe');frame.title='Google Search suggestions';frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');frame.srcdoc=t.result.suggestions;$('taskPanel').children[i].append(frame);}});
    if(changed){await loadJobs();if(coverId&&$('coverDialog').open&&document.activeElement!==$('coverText')){const j=jobs.find(j=>j.id===coverId);if(j?.cover_letter){$('coverText').value=j.cover_letter;$('coverMessage').textContent='Draft ready. Review and edit before using it.';}}}
  }catch{connection(false);}finally{pollBusy=false;}
}
try{const current=await api('/session');if(current.authenticated)await signedIn(current);}catch(e){$('loginError').textContent=e.message;}
