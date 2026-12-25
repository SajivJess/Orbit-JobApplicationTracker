import {cpSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const origin=process.argv[2];
if(!/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?$/.test(origin||''))throw new Error('Usage: node scripts/prepare-netlify.mjs https://api.your-domain.com (no trailing slash)');
const root=dirname(dirname(fileURLToPath(import.meta.url))),target=join(root,'netlify-site');
if(existsSync(target))throw new Error('netlify-site already exists. Rename it before generating a new upload.');
mkdirSync(target);cpSync(join(root,'public'),target,{recursive:true});
writeFileSync(join(target,'_redirects'),`/api/* ${origin}/api/:splat 200!\n`);
writeFileSync(join(target,'_headers'),`/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Cache-Control: no-store
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
`);
console.log('Static upload created in netlify-site. Configure the backend allowed frontend origin and verify login through the deployed proxy.');
