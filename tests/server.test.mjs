import test from 'node:test';
import assert from 'node:assert/strict';
import {testDirectory,removeTestDirectory} from './helpers.mjs';
import {once} from 'node:events';
import {startServer} from '../server.mjs';

const account=(number)=>({name:'Test User '+number,email:`user${number}@example.com`,phone:`+9198765432${number.toString().padStart(2,'0')}`,organization:'Example College',location:'Chennai, India',password:'A-test-password-2026'});
const job={source:'Example',job_id:'R1',company:'Example',title:'Graduate Engineer',category:'ML',work_mode:'Remote',remote_eligibility:'India',country:'India',apply_url:'https://example.com/jobs/1'};
async function setup(t){
  const dir=testDirectory('api-');let app=startServer({directory:dir,port:0});await once(app.server,'listening');let origin=`http://127.0.0.1:${app.server.address().port}`;
  t.after(async()=>{await app.close();removeTestDirectory(dir);});
  const client=()=>{let cookie='',csrf='';return {async request(path,{method='GET',body,headers={}}={}){const response=await fetch(origin+'/api'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-CSRF-Token':csrf}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];if(data.csrf)csrf=data.csrf;return {status:response.status,data,headers:response.headers};},reset(){cookie='';csrf='';}};};
  return {client,get app(){return app;},get origin(){return origin;},async restart(){await app.close();app=startServer({directory:dir,port:0});await once(app.server,'listening');origin=`http://127.0.0.1:${app.server.address().port}`;}};
}
test('Signup, login, sessions and every user data endpoint are isolated',async t=>{
  const env=await setup(t),a=env.client(),b=env.client(),guest=env.client();
  assert.equal((await guest.request('/jobs')).status,401);
  const signup=await a.request('/signup',{method:'POST',body:account(1)});assert.equal(signup.status,201);assert.equal(signup.data.user.emailVerified,false);assert.match(signup.headers.get('set-cookie'),/HttpOnly/);
  assert.equal((await b.request('/signup',{method:'POST',body:account(2)})).status,201);
  const first=await a.request('/jobs',{method:'POST',body:job});assert.equal(first.status,200);const id=first.data.ids[0];
  await a.request('/jobs/'+id,{method:'PATCH',body:{status:'Not interested',dismissal_reason:'Wrong listing',private_notes:'User A secret'}});
  assert.equal((await b.request('/jobs')).data.jobs.length,0);
  assert.equal((await b.request('/jobs/'+id,{method:'PATCH',body:{private_notes:'Overwrite'}})).status,400);
  assert.deepEqual((await b.request('/jobs/'+id+'/history')).data,[]);
  await a.request('/settings',{method:'POST',body:{preferences:{preferredCountries:['Germany','UK']},profile:{name:'Only A',skills:'Python'},ai:{key:'test-only-not-real-key-123456789',project:'project-a'}}});
  const settingsB=(await b.request('/settings')).data;assert.equal(settingsB.ai.keys.length,0);assert.notEqual(settingsB.profile.name,'Only A');assert.notDeepEqual(settingsB.preferences.preferredCountries,['Germany','UK']);
  assert.doesNotMatch(JSON.stringify((await a.request('/settings')).data),/test-only-not-real-key/);
  assert.equal((await b.request('/export/backup')).data.jobs.length,0);assert.equal((await b.request('/tasks')).data.length,0);
  assert.equal((await b.request('/tasks',{method:'POST',body:{type:'cover',payload:{jobId:id}}})).status,400);
  await b.request('/jobs',{method:'POST',body:job});assert.equal((await b.request('/jobs')).data.jobs[0].status,'New');
  const repeat=await a.request('/import',{method:'POST',body:{jobs:[{...job,title:'Updated title'}],commit:true}});assert.equal(repeat.data.suppressed,1);
  const backup=(await a.request('/export/backup')).data;assert.doesNotMatch(JSON.stringify(backup),/test-only-not-real-key|password_hash/);
  await a.request('/restore',{method:'POST',body:backup});assert.equal((await a.request('/jobs')).data.jobs[0].private_notes,'User A secret');
  await env.restart();a.reset();assert.equal((await a.request('/login',{method:'POST',body:{identifier:account(1).email,password:account(1).password}})).status,200);
  const after=(await a.request('/jobs')).data.jobs;assert.equal(after.length,1);assert.equal(after[0].status,'Not interested');assert.equal(after[0].private_notes,'User A secret');
  await a.request('/logout',{method:'POST',body:{}});assert.equal((await a.request('/jobs')).status,401);
});
test('Authentication validation, CSRF, duplicate identities and password changes',async t=>{
  const env=await setup(t),a=env.client(),b=env.client();
  assert.equal((await a.request('/signup',{method:'POST',body:{...account(3),password:'short'}})).status,400);
  assert.equal((await a.request('/signup',{method:'POST',body:{...account(3),phone:'9876543210'}})).status,400);
  assert.equal((await a.request('/signup',{method:'POST',body:account(3)})).status,201);
  assert.equal((await b.request('/signup',{method:'POST',body:{...account(3),email:'other@example.com'}})).status,400);
  assert.equal((await b.request('/signup',{method:'POST',body:{...account(4),email:account(3).email.toUpperCase()}})).status,400);
  assert.equal((await a.request('/jobs',{method:'POST',body:job,headers:{Origin:'https://untrusted.example'}})).status,403);
  assert.equal((await a.request('/jobs',{method:'POST',body:job,headers:{'X-CSRF-Token':'wrong'}})).status,403);
  const details={...account(3),name:'Updated Name',currentPassword:account(3).password};
  assert.equal((await a.request('/account',{method:'POST',body:{...details,currentPassword:'wrong-password'}})).status,401);
  assert.equal((await a.request('/account',{method:'POST',body:details})).data.user.name,'Updated Name');
  const changed=await a.request('/password',{method:'POST',body:{currentPassword:account(3).password,newPassword:'My-new-password-2026'}});assert.equal(changed.status,200);assert.equal((await a.request('/jobs')).status,401);
  assert.equal((await a.request('/login',{method:'POST',body:{identifier:account(3).email,password:account(3).password}})).status,401);
  assert.equal((await a.request('/login',{method:'POST',body:{identifier:account(3).phone,password:'My-new-password-2026'}})).status,200);
  const raw=env.app.accounts.prepare('SELECT * FROM users').get();assert.notEqual(raw.password_hash,'My-new-password-2026');assert.equal(raw.password_hash.length,128);
});
test('Public app files contain no seeded jobs or credentials and private files cannot be downloaded',async t=>{
  const env=await setup(t);const page=await (await fetch(env.origin+'/')).text();assert.match(page,/Jobs in India/);assert.match(page,/Remote Jobs/);assert.match(page,/Jobs Abroad/);assert.match(page,/signupForm/);assert.doesNotMatch(page,/AIza[\w-]{20,}|seedData/);
  for(const path of ['/data/accounts.sqlite','/src/auth.mjs','/server.mjs','/../data/master.key'])assert.equal((await fetch(env.origin+path)).status,404);
});

test('Backup validation and conflicting historical identifiers leave no partial restore',async t=>{
  const env=await setup(t),a=env.client();await a.request('/signup',{method:'POST',body:account(5)});
  await a.request('/jobs',{method:'POST',body:job});
  const backup=(await a.request('/export/backup')).data,original=backup.jobs[0];
  const other={...original,job_id:'R2',apply_url:'https://example.com/jobs/2',aliases:{bad:'shape'}};
  assert.equal((await a.request('/restore',{method:'POST',body:{...backup,jobs:[other]}})).status,400);
  assert.equal((await a.request('/jobs')).data.jobs.length,1);
  other.aliases=original.aliases;
  assert.equal((await a.request('/restore',{method:'POST',body:{...backup,jobs:[other]}})).status,400);
  assert.equal((await a.request('/jobs')).data.jobs.length,1);
  assert.equal((await a.request('/jobs')).data.jobs[0].job_id,'R1');
});
