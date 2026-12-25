import { createHash, randomUUID } from 'node:crypto';

export const STATUSES = ['New','Saved','Ready to apply','Applied','Assessment','Interview','Offer','Rejected','Withdrawn','Not interested'];
export const REASONS = ['Not interested','Wrong listing','Listing unavailable'];
export const CSV_COLUMNS = ['source','job_id','company','title','category','work_mode','remote_eligibility','location','country','salary','visa_support','resume','apply_url','posted_date','deadline','notes'];
const str = (v, max = 1000) => String(v ?? '').trim().slice(0,max);
const norm = v => str(v).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const hash = v => createHash('sha256').update(v).digest('hex');
export function countryKey(value){const s=norm(value);return ({us:'usa','united states':'usa','united states of america':'usa','united kingdom':'uk','great britain':'uk',in:'india',de:'germany'})[s]||s;}
export function marketOf(job){if(job.work_mode==='Remote')return 'remote';return job.country.split(/[,|;/]/).some(c=>countryKey(c)==='india')?'india':'abroad';}
export function safeUrl(value) {
  try { const u=new URL(str(value,3000)); if (!['https:','http:'].includes(u.protocol)||u.username||u.password) return ''; return u.href; } catch { return ''; }
}
export function canonicalUrl(value) {
  const u=new URL(safeUrl(value));
  u.hash=''; u.hostname=u.hostname.toLowerCase().replace(/^www\./,''); u.protocol='https:';
  const li=u.hostname==='linkedin.com'&&u.pathname.match(/\/jobs\/view\/(?:.*-)?(\d+)\/?$/);
  if(li) return 'https://linkedin.com/jobs/view/'+li[1];
  for(const k of [...u.searchParams.keys()]) if (/^(utm_.+|ref|referrer|source|trackingId|trk|fbclid|gclid)$/i.test(k)) u.searchParams.delete(k);
  u.searchParams.sort(); u.pathname=u.pathname.replace(/\/+$/,'')||'/'; return u.href;
}
function date(value,label) {
  const s=str(value,20); if(!s)return '';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s) throw new Error(label+' must be a valid YYYY-MM-DD date');
  return s;
}
export function normalizeJob(raw) {
  const company=str(raw.company,150),title=str(raw.title,250),url=safeUrl(raw.apply_url??raw.url);
  if(!company||!title||!url) throw new Error('company, title and a valid http(s) apply_url are required');
  const cats={adas:'ADAS',auto:'ADAS','automotive adas':'ADAS',automotive:'ADAS','full stack':'Full Stack',full:'Full Stack','full stack backend':'Full Stack',ml:'ML','machine learning':'ML','ml ai':'ML'};
  const category=cats[norm(raw.category??raw.role)]||'';
  if(!category) throw new Error('category must be ADAS, Full Stack or ML');
  const visas={confirmed:'Confirmed',support:'Confirmed',conditional:'Conditional',unknown:'Unknown',unconfirmed:'Unknown',no:'No'};
  const v=norm(raw.visa_support??raw.visa??'Unknown');
  if(!visas[v]) throw new Error('visa_support must be Confirmed, Conditional, Unknown or No');
  const modes={remote:'Remote',hybrid:'Hybrid',onsite:'Onsite','on site':'Onsite',unknown:'Unknown'};
  const work_mode=modes[norm(raw.work_mode||'Unknown')];if(!work_mode)throw new Error('work_mode must be Remote, Hybrid, Onsite or Unknown');
  const country=str(raw.country,150);if(!country&&work_mode!=='Remote')throw new Error('country is required for non-remote jobs');
  return {source:str(raw.source||'import',100),job_id:str(raw.job_id,200),company,title,category,work_mode,remote_eligibility:str(raw.remote_eligibility||'Not confirmed',500),location:str(raw.location??raw.city,250),country,salary:str(raw.salary||'Not disclosed',250),visa_support:visas[v],resume:str(raw.resume||category,100),apply_url:url,posted_date:date(raw.posted_date,'posted_date'),deadline:date(raw.deadline,'deadline'),notes:str(raw.notes??raw.detail,10000),evidence_url:safeUrl(raw.evidence_url),verification:str(raw.verification||'Needs review',100)};
}
export function aliases(job) {
  const a=['url:'+canonicalUrl(job.apply_url)];
  if(job.job_id) a.push('ref:'+norm(job.source)+':'+norm(job.company)+':'+job.job_id.toLowerCase());
  return a.map(hash);
}
export function fingerprint(job) { return hash([job.company,job.title,job.location,job.country].map(norm).join('|')); }
export function parseCSV(input) {
  const s=String(input).replace(/^\uFEFF/,''); let rows=[],row=[],field='',quoted=false,closed=false;
  for(let i=0;i<s.length;i++) {
    const c=s[i];
    if(quoted){if(c==='"'){if(s[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
    if(c==='"'){if(field||closed)throw new Error('Unexpected quote in CSV');quoted=true;continue;}
    if(c===','||c==='\n'||c==='\r'){
      row.push(field);field='';closed=false;
      if(c!==','){if(c==='\r'&&s[i+1]==='\n')i++;if(row.some(x=>x!==''))rows.push(row);row=[];}
      continue;
    }
    if(closed){if(c===' '||c==='\t')continue;throw new Error('Unexpected text after a closing CSV quote');}
    field+=c;
  }
  if(quoted)throw new Error('Unclosed quoted CSV field');
  row.push(field);if(row.some(x=>x!==''))rows.push(row);
  if(rows.length<1)throw new Error('CSV is empty');
  const headers=rows.shift().map(x=>x.trim().toLowerCase());
  if(new Set(headers).size!==headers.length)throw new Error('CSV has duplicate column names');
  for(const k of ['company','title','category','apply_url'])if(!headers.includes(k))throw new Error('Missing CSV column: '+k);
  if(rows.length>5000)throw new Error('Import at most 5,000 jobs at a time');
  return rows.map((r,i)=>({row:i+2,raw:Object.fromEntries(headers.map((h,j)=>[h,r[j]??''])),error:r.length!==headers.length?'Column count does not match header':''}));
}
export function validateImport(input) {
  const rows=typeof input==='string'?parseCSV(input):input.map((raw,i)=>({raw,row:i+1}));
  if(rows.length>5000)throw new Error('Import at most 5,000 jobs at a time');
  const valid=[],errors=[];
  for(const r of rows){try{if(r.error)throw new Error(r.error);valid.push({row:r.row,job:normalizeJob(r.raw)});}catch(e){errors.push({row:r.row,message:e.message});}}
  return {valid,errors};
}
export function csv(jobs) {
  const cols=[...CSV_COLUMNS,'status','dismissal_reason','applied_date','follow_date','private_notes'];
  const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
  return '\uFEFF'+cols.join(',')+'\r\n'+jobs.map(j=>cols.map(k=>cell(j[k])).join(',')).join('\r\n');
}

export function initJobs(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,data TEXT NOT NULL,fingerprint TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'New',dismissal_reason TEXT NOT NULL DEFAULT '',star INTEGER NOT NULL DEFAULT 0,private_notes TEXT NOT NULL DEFAULT '',applied_date TEXT NOT NULL DEFAULT '',follow_date TEXT NOT NULL DEFAULT '',cover_letter TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS aliases(alias TEXT PRIMARY KEY,job_id TEXT NOT NULL REFERENCES jobs(id));
  CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,job_id TEXT NOT NULL,event TEXT NOT NULL,created_at TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS job_fingerprint ON jobs(fingerprint);`);
}
export function unpack(row) { if(!row)return null; const {data,fingerprint,...rest}=row;return {...JSON.parse(data),...rest,star:!!rest.star}; }
export function listJobs(db) { return db.prepare('SELECT * FROM jobs ORDER BY updated_at DESC').all().map(unpack); }
export function getJob(db,id) { return unpack(db.prepare('SELECT * FROM jobs WHERE id=?').get(id)); }
export function ingest(db,valid,{dryRun=false}={}) {
  let added=0,updated=0,suppressed=0,possibleDuplicates=0; const ids=[];
  db.exec('SAVEPOINT import_jobs');
  try {
    for(const {job} of valid){
      const keys=aliases(job);const matches=new Set(keys.map(a=>db.prepare('SELECT job_id FROM aliases WHERE alias=?').get(a)?.job_id).filter(Boolean));
      if(matches.size>1)throw new Error('Conflicting identifiers refer to multiple existing jobs; review the import');
      const existing=matches.size?getJob(db,[...matches][0]):null;
      const id=existing?.id||randomUUID(),now=new Date().toISOString();ids.push(id);
      if(existing){
        db.prepare('UPDATE jobs SET data=?,fingerprint=?,updated_at=? WHERE id=?').run(JSON.stringify(job),fingerprint(job),now,id);updated++;
        if(existing.status!=='New')suppressed++;
      }else{
        const similar=db.prepare('SELECT id FROM jobs WHERE fingerprint=? LIMIT 1').get(fingerprint(job));
        const data=similar?{...job,possible_duplicate_of:similar.id}:job;
        if(similar)possibleDuplicates++;
        db.prepare('INSERT INTO jobs(id,data,fingerprint,created_at,updated_at) VALUES(?,?,?,?,?)').run(id,JSON.stringify(data),fingerprint(job),now,now);added++;
        db.prepare('INSERT INTO history(job_id,event,created_at) VALUES(?,?,?)').run(id,'Imported',now);
      }
      for(const alias of keys)db.prepare('INSERT OR IGNORE INTO aliases(alias,job_id) VALUES(?,?)').run(alias,id);
    }
    if(dryRun)db.exec('ROLLBACK TO import_jobs');
    db.exec('RELEASE import_jobs');return {added,updated,suppressed,possibleDuplicates,ids};
  }catch(e){db.exec('ROLLBACK TO import_jobs; RELEASE import_jobs');throw e;}
}
export function patchJob(db,id,patch) {
  const old=getJob(db,id);if(!old)throw new Error('Job not found');
  const allowed=['status','dismissal_reason','star','private_notes','applied_date','follow_date','cover_letter'];
  const p=Object.fromEntries(Object.entries(patch).filter(([k])=>allowed.includes(k)));
  if('status'in p&&!STATUSES.includes(p.status))throw new Error('Invalid status');
  if('dismissal_reason'in p&&p.dismissal_reason&&!REASONS.includes(p.dismissal_reason))throw new Error('Invalid dismissal reason');
  if(p.status==='Not interested')p.dismissal_reason=p.dismissal_reason||'Not interested';
  else if(p.status)p.dismissal_reason='';
  if(p.dismissal_reason)p.status='Not interested';
  if(p.status==='Applied'&&!old.applied_date&&!p.applied_date)p.applied_date=new Date().toISOString().slice(0,10);
  for(const k of ['applied_date','follow_date'])if(k in p)p[k]=date(p[k],k);
  for(const k of ['private_notes','cover_letter'])if(k in p)p[k]=str(p[k],30000);
  if('star'in p)p.star=p.star?1:0;
  if(!Object.keys(p).length)return old;
  const now=new Date().toISOString();
  db.exec('SAVEPOINT patch_job');
  try{db.prepare('UPDATE jobs SET '+Object.keys(p).map(k=>k+'=?').join(',')+',updated_at=? WHERE id=?').run(...Object.values(p),now,id);
    const detail=p.status?'Status: '+p.status+(p.dismissal_reason?' ('+p.dismissal_reason+')':''):'Updated '+Object.keys(p).join(', ');
    db.prepare('INSERT INTO history(job_id,event,created_at) VALUES(?,?,?)').run(id,detail,now);db.exec('RELEASE patch_job');
  }catch(e){db.exec('ROLLBACK TO patch_job; RELEASE patch_job');throw e;}
  return getJob(db,id);
}
