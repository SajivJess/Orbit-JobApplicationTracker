import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const origin=process.argv[2];
if(!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/.test(origin||''))throw new Error('Usage: node scripts/set-domain.mjs https://orbit.your-domain.com (no trailing slash)');
const path=join(dirname(dirname(fileURLToPath(import.meta.url))),'data','config.json');
mkdirSync(dirname(path),{recursive:true});
const config=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{port:4317,allowedOrigins:[]};
config.publicOrigin=origin;writeFileSync(path,JSON.stringify(config,null,2));console.log('Domain origin saved. Restart ORBIT, then connect the tunnel to http://127.0.0.1:4317.');
