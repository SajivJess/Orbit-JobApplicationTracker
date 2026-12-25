import { createServer } from 'node:http';
import { readFileSync,existsSync,mkdirSync } from 'node:fs';
import { dirname,join,resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase,openAccounts,setting,setSetting,dailyBackup } from './src/database.mjs';
import { login,session,cookie,encryption,createAccount,issueSession,publicUser,validateAccount,setPassword,digest } from './src/auth.mjs';
import { listJobs,getJob,normalizeJob,validateImport,ingest,patchJob,csv,CSV_COLUMNS,STATUSES,REASONS } from './src/jobs.mjs';
import { createAI } from './src/ai.mjs';

const root=dirname(fileURLToPath(import.meta.url));
export function startServer({directory=process.env.ORBIT_DATA_DIR||join(root,'data'),port:requestedPort}={}) {
  mkdirSync(directory,{recursive:true});
  const configPath=join(directory,'config.json');
  const config=existsSync(configPath)?JSON.parse(readFileSync(configPath,'utf8')):{};
  config.publicOrigin=process.env.ORBIT_PUBLIC_ORIGIN||config.publicOrigin||'';
  if(config.publicOrigin&&!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/.test(config.publicOrigin))throw new Error('ORBIT_PUBLIC_ORIGIN must be an HTTPS origin without a path or trailing slash');
  config.allowedOrigins=[...(config.allowedOrigins||[]),...(process.env.ORBIT_ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean)];
  const port=requestedPort??Number(process.env.ORBIT_PORT||config.port||4317);
  const accounts=openAccounts(directory),contexts=new Map(),backups=new Set();
  const backupOne=(db,dir)=>{const work=dailyBackup(db,dir).catch(()=>console.error('Daily database backup failed')).finally(()=>backups.delete(work));backups.add(work);};
  const context=(user)=>{
    if(!contexts.has(user.id)){
      if(!/^[a-f0-9-]{36}$/.test(user.id))throw new Error('Invalid account ID');
      const dir=join(directory,'users',user.id),db=openDatabase(dir),ai=createAI(db,encryption(dir));
      if(!Object.keys(setting(db,'profile',{})).length)setSetting(db,'profile',{name:user.name,email:user.email,phone:user.phone,location:user.location,organization:user.organization});
      contexts.set(user.id,{db,ai,directory:dir});backupOne(db,dir);
    }
    return contexts.get(user.id);
  };
  const origins=new Set([...(config.allowedOrigins||[]),config.publicOrigin].filter(Boolean));
  const publicHost=config.publicOrigin?new URL(config.publicOrigin).host:'';
  const staticFiles={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/favicon.svg':['favicon.svg','image/svg+xml'],'/jspdf.umd.min.js':['jspdf.umd.min.js','text/javascript; charset=utf-8'],'/robots.txt':['robots.txt','text/plain; charset=utf-8']};
  let actualPort=port;
  const headers={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
  const json=(res,code,body,extra={})=>{res.writeHead(code,{...headers,'Content-Type':'application/json; charset=utf-8',...extra});res.end(JSON.stringify(body));};
  async function body(req){
    if(!String(req.headers['content-type']||'').startsWith('application/json')){const e=new Error('Use application/json');e.status=415;throw e;}
    let bytes=0,chunks=[];for await(const c of req){bytes+=c.length;if(bytes>8*1024*1024){const e=new Error('Request exceeds 8 MB');e.status=413;throw e;}chunks.push(c);}
    try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Error('Invalid JSON request');}
  }
  const server=createServer(async(req,res)=>{
    try{
      const localOrigins=new Set([`http://127.0.0.1:${actualPort}`,`http://localhost:${actualPort}`]);
      const hosts=new Set([`127.0.0.1:${actualPort}`,`localhost:${actualPort}`,publicHost].filter(Boolean));
      if(!hosts.has(req.headers.host)){json(res,403,{error:'Host not configured. Configure your domain before connecting it.'});return;}
      const path=new URL(req.url,'http://localhost').pathname,method=req.method;
      const secure=!!publicHost&&req.headers.host===publicHost;
      if(path==='/api/health'&&method==='GET'){json(res,200,{app:'ORBIT',status:'ok'});return;}
      if(!path.startsWith('/api/')){
        const entry=staticFiles[path];if(!entry||!['GET','HEAD'].includes(method)){json(res,404,{error:'Not found'});return;}
        const file=join(root,'public',entry[0]);res.writeHead(200,{...headers,'Content-Type':entry[1]});res.end(method==='HEAD'?undefined:readFileSync(file));return;
      }
      if(!['GET','POST','PATCH'].includes(method)){json(res,405,{error:'Method not allowed'});return;}
      if(method!=='GET'&&!localOrigins.has(req.headers.origin)&&!origins.has(req.headers.origin)){json(res,403,{error:'Request origin is not allowed'});return;}
      if(path==='/api/login'&&method==='POST'){
        const input=await body(req);const result=await login(accounts,String(input.identifier||input.username||''),String(input.password||''),req.socket.remoteAddress||'local');
        json(res,200,{authenticated:true,user:result.user,csrf:result.csrf},{'Set-Cookie':cookie(result.token,secure)});return;
      }
      if(path==='/api/signup'&&method==='POST'){
        const ip=req.socket.remoteAddress||'local';accounts.prepare('DELETE FROM signup_attempts WHERE created<?').run(Date.now()-3600000);
        if(accounts.prepare('SELECT count(*) AS n FROM signup_attempts WHERE ip=?').get(ip).n>=10){json(res,429,{error:'Signup limit reached. Try again in an hour.'});return;}
        accounts.prepare('INSERT INTO signup_attempts(ip,created) VALUES(?,?)').run(ip,Date.now());
        const user=await createAccount(accounts,await body(req)),result=issueSession(accounts,user.id);context(user);
        json(res,201,{authenticated:true,user,csrf:result.csrf},{'Set-Cookie':cookie(result.token,secure)});return;
      }
      const auth=session(accounts,req.headers.cookie);
      if(path==='/api/session'&&method==='GET'){json(res,200,auth?{authenticated:true,user:auth.user,csrf:auth.csrf}:{authenticated:false});return;}
      if(!auth){json(res,401,{error:'Please sign in'});return;}
      if(method!=='GET'&&req.headers['x-csrf-token']!==auth.csrf){json(res,403,{error:'Session verification failed. Sign in again.'});return;}
      if(path==='/api/logout'&&method==='POST'){accounts.prepare('DELETE FROM sessions WHERE token_hash=?').run(auth.token_hash);json(res,200,{ok:true},{'Set-Cookie':cookie('',secure,true)});return;}
      const {db,ai}=context(auth.user);
      if(path==='/api/account'&&method==='POST'){
        const input=await body(req),details=validateAccount(input);
        const verified=await login(accounts,auth.user.email||auth.user.username,input.currentPassword,req.socket.remoteAddress||'local');
        accounts.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(verified.token));
        try{accounts.prepare('UPDATE users SET name=?,email=?,phone=?,organization=?,location=?,email_verified=CASE WHEN email=? THEN email_verified ELSE 0 END WHERE id=?').run(details.name,details.email,details.phone,details.organization,details.location,details.email,auth.user_id);}catch{throw new Error('Those email or phone details are already in use');}
        setSetting(db,'profile',{...setting(db,'profile',{}),...details});json(res,200,{user:publicUser(accounts.prepare('SELECT * FROM users WHERE id=?').get(auth.user_id))});return;
      }
      if(path==='/api/password'&&method==='POST'){
        const input=await body(req);await login(accounts,auth.user.email||auth.user.username,input.currentPassword,req.socket.remoteAddress||'local');await setPassword(accounts,auth.user_id,input.newPassword);
        json(res,200,{ok:true},{'Set-Cookie':cookie('',secure,true)});return;
      }
      if(path==='/api/jobs'&&method==='GET'){json(res,200,{jobs:listJobs(db),statuses:STATUSES,reasons:REASONS});return;}
      if(path==='/api/jobs'&&method==='POST'){const job=normalizeJob(await body(req));json(res,200,ingest(db,[{job}]));return;}
      const match=path.match(/^\/api\/jobs\/([a-zA-Z0-9-]+)(\/history)?$/);
      if(match){if(match[2]&&method==='GET'){json(res,200,db.prepare('SELECT event,created_at FROM history WHERE job_id=? ORDER BY id DESC LIMIT 100').all(match[1]));return;}
        if(method==='PATCH'){json(res,200,patchJob(db,match[1],await body(req)));return;}
      }
      if(path==='/api/import'&&method==='POST'){
        const input=await body(req);if(typeof input.csv!=='string'&&!Array.isArray(input.jobs))throw new Error('Provide CSV text or a jobs array');
        const validation=validateImport(input.csv??input.jobs),report=ingest(db,validation.valid,{dryRun:!input.commit});
        json(res,200,{...report,validRows:validation.valid.length,errors:validation.errors,preview:!input.commit});return;
      }
      if(path==='/api/template'&&method==='GET'){
        res.writeHead(200,{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="orbit-import-template.csv"'});res.end(CSV_COLUMNS.join(',')+'\r\n');return;
      }
      if(path==='/api/export/csv'&&method==='GET'){
        res.writeHead(200,{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="orbit-jobs.csv"'});res.end(csv(listJobs(db)));return;
      }
      if(path==='/api/export/backup'&&method==='GET'){
        const data={app:'orbit-v2',exportedAt:new Date().toISOString(),jobs:listJobs(db).map(j=>({...j,aliases:db.prepare('SELECT alias FROM aliases WHERE job_id=?').all(j.id).map(x=>x.alias)})),profile:setting(db,'profile',{})};
        json(res,200,data,{'Content-Disposition':'attachment; filename="orbit-backup.json"'});return;
      }
      if(path==='/api/restore'&&method==='POST'){
        const input=await body(req);if(input.app!=='orbit-v2'||!Array.isArray(input.jobs)||input.jobs.length>5000)throw new Error('Use an ORBIT v2 backup with at most 5,000 jobs');
        // Validate the entire backup before committing any data. Existing user decisions win.
        const validation=validateImport(input.jobs);if(validation.errors.length)throw new Error('Backup contains invalid jobs: '+validation.errors[0].message);
        for(const job of input.jobs){if(!STATUSES.includes(job.status))throw new Error('Backup contains invalid status');if(job.dismissal_reason&&!REASONS.includes(job.dismissal_reason))throw new Error('Backup contains invalid dismissal reason');for(const field of ['applied_date','follow_date'])if(job[field])normalizeJob({...job,posted_date:job[field]});}
        for(const job of input.jobs)if(job.aliases!==undefined&&(!Array.isArray(job.aliases)||job.aliases.length>1000||job.aliases.some(a=>typeof a!=='string'||!/^[a-f0-9]{64}$/.test(a))))throw new Error('Backup contains invalid job identifiers');
        db.exec('BEGIN IMMEDIATE');
        let report;
        try {
        const oldIds=new Set(listJobs(db).map(j=>j.id));report=ingest(db,validation.valid);
        for(let i=0;i<report.ids.length;i++){
          const id=report.ids[i],source=input.jobs[i];
          if(!oldIds.has(id))patchJob(db,id,source);
          for(const alias of source.aliases||[]){
            const owner=db.prepare('SELECT job_id FROM aliases WHERE alias=?').get(alias);
            if(owner&&owner.job_id!==id)throw new Error('Backup identifier conflicts with another job. Nothing was restored.');
            db.prepare('INSERT OR IGNORE INTO aliases(alias,job_id) VALUES(?,?)').run(alias,id);
          }
        }
        if(!Object.keys(setting(db,'profile',{})).length&&input.profile)setSetting(db,'profile',cleanProfile(input.profile));
        db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
        json(res,200,{...report,message:'Backup merged. Existing application decisions were preserved.'});return;
      }
      if(path==='/api/settings'&&method==='GET'){json(res,200,{profile:setting(db,'profile',{}),preferences:setting(db,'preferences',{preferredCountries:['Germany','USA','UK']}),ai:ai.info(),storage:'Your private ORBIT database',publicOrigin:config.publicOrigin||'',user:auth.user});return;}
      if(path==='/api/settings'&&method==='POST'){
        const input=await body(req);if(input.profile)setSetting(db,'profile',cleanProfile(input.profile));if(input.ai)ai.configure(input.ai);
        if(input.preferences)setSetting(db,'preferences',{preferredCountries:(Array.isArray(input.preferences.preferredCountries)?input.preferences.preferredCountries:[]).map(s=>String(s).trim().slice(0,100)).filter(Boolean).slice(0,20),keywords:String(input.preferences.keywords||'').slice(0,500),graduationYear:Math.min(2040,Math.max(2026,Number(input.preferences.graduationYear)||2027))});
        json(res,200,{profile:setting(db,'profile',{}),preferences:setting(db,'preferences',{}),ai:ai.info()});return;
      }
      if(path==='/api/tasks'&&method==='GET'){json(res,200,ai.tasks());return;}
      if(path==='/api/tasks'&&method==='POST'){const input=await body(req);if(input.type==='cover'&&!getJob(db,input.payload?.jobId))throw new Error('Select an existing job');json(res,202,ai.enqueue(input.type,input.payload||{}));return;}
      json(res,404,{error:'Not found'});
    }catch(e){const expected=e.status||(!e.code&&e.name==='Error');if(!expected)console.error(new Date().toISOString(),'Request failed:',e.code||e.name);json(res,e.status||400,{error:expected?e.message:'The request failed. Check the server log.'});}
  });
  server.on('listening',()=>{actualPort=server.address().port;console.log(`ORBIT running at http://127.0.0.1:${actualPort}`);backupOne(accounts,directory);});
  const backupTimer=setInterval(()=>{backupOne(accounts,directory);for(const c of contexts.values())backupOne(c.db,c.directory);},60*60*1000);backupTimer.unref();
  server.on('close',()=>{for(const c of contexts.values())c.ai.stop();clearInterval(backupTimer);});
  server.listen(port,process.env.ORBIT_HOST||'127.0.0.1');
  return {server,accounts,contexts,async close(){await new Promise(r=>{server.close(r);server.closeIdleConnections();});await Promise.all([...contexts.values()].map(c=>c.ai.stop()));await Promise.allSettled([...backups]);for(const c of contexts.values())c.db.close();accounts.close();}};
}
function cleanProfile(p){return Object.fromEntries(['name','email','phone','location','citizenship','linkedin','portfolio','degree','skills','instructions'].map(k=>[k,String(p[k]||'').trim().slice(0,k==='skills'?10000:1500)]));}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const app=startServer();
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{void app.close().then(()=>process.exit(0));setTimeout(()=>process.exit(0),5000).unref();});
}
