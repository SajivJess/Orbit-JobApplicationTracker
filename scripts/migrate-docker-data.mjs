// Run inside a one-off ORBIT container with the stopped source data mounted read-only at /migration.
import {readdirSync,cpSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
if(readdirSync('/data').length)throw new Error('Destination volume is not empty; refusing to overwrite it');
for(const name of readdirSync('/migration')){
  if(name==='server.pid')continue;
  cpSync(join('/migration',name),join('/data',name),{recursive:true,force:false,errorOnExist:true});
}
const db=new DatabaseSync('/data/accounts.sqlite',{readOnly:true});
console.log('Migrated accounts:',db.prepare('SELECT count(*) AS count FROM users').get().count);
db.close();
