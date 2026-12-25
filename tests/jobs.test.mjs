import test from 'node:test';
import assert from 'node:assert/strict';
import {testDirectory,removeTestDirectory} from './helpers.mjs';
import {openDatabase} from '../src/database.mjs';
import {normalizeJob,ingest,listJobs,patchJob,validateImport,canonicalUrl,csv,marketOf} from '../src/jobs.mjs';
const fixture=(patch={})=>({source:'Employer',job_id:'REQ-123',company:'Example Co',title:'Graduate Engineer',category:'Full Stack',country:'Germany',work_mode:'Onsite',apply_url:'https://example.com/jobs/123',...patch});
function database(t){const dir=testDirectory('jobs-'),db=openDatabase(dir);t.after(()=>{db.close();removeTestDirectory(dir);});return db;}
test('Repeat imports preserve decisions, private notes, dates and cover letters',t=>{
  const db=database(t);const first=ingest(db,[{job:normalizeJob(fixture())}]);
  patchJob(db,first.ids[0],{status:'Applied',private_notes:'My private note',cover_letter:'My approved letter',applied_date:'2026-10-22'});
  const again=ingest(db,[{job:normalizeJob(fixture({salary:'Updated salary',apply_url:'https://www.example.com/jobs/123/?utm_source=other'}))}]);
  assert.equal(again.added,0);assert.equal(again.suppressed,1);assert.equal(listJobs(db).length,1);assert.equal(listJobs(db)[0].status,'Applied');assert.equal(listJobs(db)[0].private_notes,'My private note');assert.equal(listJobs(db)[0].cover_letter,'My approved letter');assert.equal(listJobs(db)[0].salary,'Updated salary');
});
test('Each dismissal remains suppressed through changed URLs and repeated scraping',t=>{
  const db=database(t);
  for(const [i,reason] of ['Not interested','Wrong listing','Listing unavailable'].entries()){
    const original=normalizeJob(fixture({job_id:'R'+i,apply_url:'https://example.com/old/'+i}));const first=ingest(db,[{job:original}]);patchJob(db,first.ids[0],{status:'Not interested',dismissal_reason:reason});
    const updated=normalizeJob({...original,apply_url:'https://example.com/new/'+i});assert.equal(ingest(db,[{job:updated}]).suppressed,1);
    assert.equal(ingest(db,[{job:original}]).suppressed,1);assert.equal(listJobs(db).find(j=>j.id===first.ids[0]).dismissal_reason,reason);
  }
  assert.equal(listJobs(db).length,3);
});
test('Different requisitions stay distinct and ambiguous similar jobs get review flags',t=>{
  const db=database(t);ingest(db,[{job:normalizeJob(fixture())}]);const second=ingest(db,[{job:normalizeJob(fixture({job_id:'REQ-456',apply_url:'https://example.com/jobs/456'}))}]);assert.equal(second.added,1);assert.equal(second.possibleDuplicates,1);assert.equal(listJobs(db).length,2);
});
test('CSV supports BOM, quoted commas, escaped quotes and multiline text; reports invalid rows',()=>{
  const input='\uFEFFcompany,title,category,country,apply_url,notes\r\n"Example, Inc","Engineer ""Graduate""",ML,UK,https://example.com/1,"First line\nSecond line"\r\nBad,Role,ML,UK,javascript:alert(1),Bad';
  const r=validateImport(input);assert.equal(r.valid.length,1);assert.equal(r.errors.length,1);assert.equal(r.valid[0].job.company,'Example, Inc');assert.equal(r.valid[0].job.notes,'First line\nSecond line');assert.throws(()=>validateImport('company,title,category,apply_url\n"unclosed'),/Unclosed/);
});
test('Import preview rolls back writes and duplicate rows in one batch collapse',t=>{const db=database(t),job=normalizeJob(fixture());const report=ingest(db,[{job},{job}],{dryRun:true});assert.equal(report.added,1);assert.equal(report.updated,1);assert.equal(listJobs(db).length,0);});
test('Conflicting job aliases roll back an entire batch',t=>{const db=database(t);ingest(db,[{job:normalizeJob(fixture())},{job:normalizeJob(fixture({job_id:'REQ-456',apply_url:'https://example.com/jobs/456'}))}]);assert.throws(()=>ingest(db,[{job:normalizeJob(fixture({job_id:'REQ-456'}))}]),/Conflicting/);assert.equal(listJobs(db).length,2);});
test('Markets distinguish India, abroad, and remote even for foreign remote employers',()=>{
  assert.equal(marketOf(normalizeJob(fixture({country:'India'}))),'india');assert.equal(marketOf(normalizeJob(fixture())),'abroad');assert.equal(marketOf(normalizeJob(fixture({work_mode:'Remote'}))),'remote');
  assert.throws(()=>normalizeJob(fixture({posted_date:'2026-02-30'})),/valid/);assert.throws(()=>normalizeJob(fixture({country:''})),/country/);
});
test('URL identity keeps requisition parameters, removes tracking, and CSV escapes formulas',()=>{assert.equal(canonicalUrl('https://www.example.com/j?id=123&utm_campaign=test#x'),'https://example.com/j?id=123');assert.notEqual(canonicalUrl('https://example.com/j?id=123'),canonicalUrl('https://example.com/j?id=124'));assert.match(csv([{company:'=HYPERLINK("x")'}]),/"'=HYPERLINK/);});
