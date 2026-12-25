import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Documentation-only tool: install marked separately or set ORBIT_MARKED_MODULE
// to its module URL. The application itself has no npm dependencies.
const { marked } = await import(process.env.ORBIT_MARKED_MODULE || 'marked');
const root = path.dirname(fileURLToPath(import.meta.url));
let body = marked.parse(await fs.readFile(path.join(root, 'ORBIT-Project-Documentation.md'), 'utf8'));
for (const name of await fs.readdir(path.join(root, 'screenshots'))) {
  const bytes = await fs.readFile(path.join(root, 'screenshots', name));
  body = body.replaceAll(`src="screenshots/${name}"`, `src="data:image/jpeg;base64,${bytes.toString('base64')}"`);
}
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ORBIT Project Documentation and Roadmap</title><style>
*{box-sizing:border-box}body{font:16px/1.65 system-ui,sans-serif;color:#17212b;background:#f4f6f8;margin:0}main{max-width:1040px;margin:32px auto;padding:48px;background:white;border-radius:12px}h1{font-size:2.2rem;line-height:1.2}h2{margin-top:2.4em;line-height:1.3}h3{margin-top:1.7em}a{color:#075a91}pre{overflow:auto;padding:18px;background:#f3f5f7;border-radius:6px;font-size:13px}code{font-family:Consolas,monospace;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:14px;display:block;overflow:auto}th,td{padding:10px;border:1px solid #dbe1e6;text-align:left;vertical-align:top}th{background:#f3f5f7}img{max-width:min(100%,390px);height:auto;border:1px solid #dbe1e6;border-radius:10px}blockquote{margin-left:0;padding:4px 20px;border-left:3px solid #b7c7d3;color:#475569}@media(max-width:650px){main{margin:0;padding:24px 18px;border-radius:0}h1{font-size:1.8rem}}@media print{body{background:white}main{margin:0;padding:0;max-width:none}pre{white-space:pre-wrap}h2,h3{break-after:avoid}img{max-height:700px;width:auto}table{display:table;font-size:10px}a{color:inherit}}
</style></head><body><main>${body}</main></body></html>`;
await fs.writeFile(path.join(root, 'ORBIT-Project-Documentation.html'), html);
console.log(JSON.stringify({htmlBytes:Buffer.byteLength(html),embeddedImages:(html.match(/src="data:image/g)||[]).length,sections:(body.match(/<h2/g)||[]).length}));
