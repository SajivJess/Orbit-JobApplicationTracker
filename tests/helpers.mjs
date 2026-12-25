import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {dirname,join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';

const base=resolve(dirname(fileURLToPath(import.meta.url)),'../.test-data');
export function testDirectory(prefix){mkdirSync(base,{recursive:true});return mkdtempSync(join(base,prefix));}
export function removeTestDirectory(directory){
  const target=resolve(directory),part=relative(base,target);
  if(!part||part.startsWith('..')||isAbsolute(part))throw new Error('Refusing to remove a path outside the test workspace');
  rmSync(target,{recursive:true,force:true});
}
