import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('Delayed frontend responses from a previous account are discarded',async()=>{
  const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8').split('function connection(ok)')[0];
  let reply;
  const sandbox={fetch:()=>new Promise(resolve=>{reply=resolve;}),connection:()=>{},signedOut:()=>{},Map,Set};
  vm.runInNewContext(source+'\nglobalThis.request=api;globalThis.switchAccount=()=>sessionVersion++;',sandbox);
  const pending=sandbox.request('/jobs');sandbox.switchAccount();
  reply({ok:true,json:async()=>({jobs:[{private_notes:'Previous account only'}]})});
  await assert.rejects(pending,/session changed/);
  const current=sandbox.request('/jobs');reply({ok:true,json:async()=>({jobs:[]})});
  assert.equal((await current).jobs.length,0);
});
