import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {openDatabase} from '../src/database.mjs';
import {encryption} from '../src/auth.mjs';
import {createAI} from '../src/ai.mjs';
import {listJobs,patchJob} from '../src/jobs.mjs';
import {testDirectory,removeTestDirectory} from './helpers.mjs';

function setup(t){
  const dir=testDirectory('ai-'),db=openDatabase(dir),ai=createAI(db,encryption(dir));
  t.after(async()=>{await ai.stop();db.close();removeTestDirectory(dir);});
  ai.configure({key:'test-key-only-123456789012345',project:'test-project'});
  return {ai,db};
}
async function completed(ai,id){
  for(let i=0;i<100;i++){const task=ai.tasks().find(t=>t.id===id);if(['complete','failed'].includes(task.status))return task;await delay(10);}
  throw new Error('Task did not complete');
}
const sample=(changes={})=>({source:'Example',job_id:'R1',company:'Example',title:'Engineer',category:'ML',work_mode:'Remote',country:'Germany',apply_url:'https://example.com/jobs/1',evidence_url:'https://example.com/jobs/1',posted_date:new Date().toISOString().slice(0,10),...changes});
function response(jobs,{grounded=true,text}={}){return new Response(JSON.stringify({candidates:[{content:{parts:[{text:text??JSON.stringify({jobs})}]},...(grounded?{groundingMetadata:{groundingChunks:[{web:{uri:'https://example.com/jobs/1',title:'Example jobs'}}]}}:{})}]}),{status:200});}

test('Discovery enforces country, market, date and evidence, and cached reimports preserve decisions',async t=>{
  const {ai,db}=setup(t);let calls=0;
  t.mock.method(globalThis,'fetch',async(url,options)=>{calls++;assert.match(url,/generativelanguage.googleapis.com/);assert.ok(JSON.parse(options.body).tools[0].google_search);return response([sample(),sample({job_id:'R2',apply_url:'https://example.com/2',country:'USA'}),sample({job_id:'R3',apply_url:'https://example.com/3',work_mode:'Onsite'}),sample({job_id:'R4',apply_url:'https://example.com/4',posted_date:''}),sample({job_id:'R5',apply_url:'https://example.com/5',evidence_url:''})]);});
  const filters={market:'remote',countries:'Germany',category:'ML'};
  const first=await completed(ai,ai.enqueue('search',filters).id);assert.equal(first.status,'complete');assert.equal(first.result.added,1);assert.equal(first.result.filteredOut,4);
  patchJob(db,listJobs(db)[0].id,{status:'Applied'});
  const second=await completed(ai,ai.enqueue('search',filters).id);assert.equal(second.result.cached,true);assert.equal(second.result.suppressed,1);assert.equal(calls,1);assert.equal(listJobs(db)[0].status,'Applied');
});

test('Ungrounded or malformed Gemini output imports nothing and is not cached',async t=>{
  const {ai,db}=setup(t);let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return calls===1?response([sample()],{grounded:false}):calls===2?response([],{text:'not JSON'}):response([sample()]);});
  for(let i=0;i<2;i++)assert.equal((await completed(ai,ai.enqueue('search',{market:'remote'}).id)).status,'failed');
  assert.equal(listJobs(db).length,0);assert.equal(db.prepare('SELECT count(*) AS n FROM cache').get().n,0);
  assert.equal((await completed(ai,ai.enqueue('search',{market:'remote'}).id)).result.added,1);
});

test('Quota errors pause all credentials in a project without switching to another project',async t=>{
  const {ai}=setup(t);ai.configure({key:'test-key-two-123456789012345',project:'test-project'});ai.configure({key:'test-key-three-123456789012345',project:'different-project'});let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('{}',{status:429,headers:{'retry-after':'300'}});});
  const first=await completed(ai,ai.enqueue('search',{}).id);assert.match(first.error,/project quota/);
  const second=await completed(ai,ai.enqueue('search',{}).id);assert.match(second.error,/cooling down/);assert.equal(calls,1);assert.ok(ai.info().cooldowns['test-project']>Date.now());
});

test('Shutdown aborts an active AI request before closing its database',async t=>{
  const {ai,db}=setup(t);
  t.mock.method(globalThis,'fetch',async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true})));
  const task=ai.enqueue('search',{});await ai.stop();assert.equal(ai.tasks().find(t=>t.id===task.id).status,'failed');assert.equal(listJobs(db).length,0);assert.throws(()=>ai.enqueue('search',{}),/shutting down/);
});
