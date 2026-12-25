import { randomBytes,randomUUID,scrypt,timingSafeEqual,createHash,createCipheriv,createDecipheriv } from 'node:crypto';
import { existsSync,readFileSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
export const digest=s=>createHash('sha256').update(s).digest('hex');
const scryptAsync=promisify(scrypt);let activeHashing=0;
async function derive(password,salt){
  if(activeHashing>=3){const e=new Error('Sign-in service is busy. Try again shortly.');e.status=429;throw e;}
  activeHashing++;try{return await scryptAsync(password,salt,64,{N:32768,r:8,p:1,maxmem:128*1024*1024});}finally{activeHashing--;}
}
export function publicUser(u){return {id:u.id,username:u.username,email:u.email||'',phone:u.phone||'',name:u.name,organization:u.organization,location:u.location,emailVerified:!!u.email_verified,verificationEnabled:false};}
export function validateAccount(input){
  const email=String(input.email||'').trim().toLowerCase(),phone=String(input.phone||'').trim().replace(/[\s()-]/g,'');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw new Error('Enter a valid email address');
  if(!/^\+[1-9]\d{7,14}$/.test(phone))throw new Error('Use a phone number with country code, such as +919876543210');
  const name=String(input.name||'').trim(),organization=String(input.organization||'').trim(),location=String(input.location||'').trim();
  if(!name||name.length>120||!organization||organization.length>200||!location||location.length>200)throw new Error('Enter your name, college / office, and location');
  return {email,phone,name,organization,location};
}
function validatePassword(password){if(typeof password!=='string'||password.length<10||password.length>200)throw new Error('Use a password with 10–200 characters');}
export async function createAccount(db,input,{legacy=false}={}){
  validatePassword(input.password);
  const details=legacy?{email:null,phone:null,name:input.name||input.username||'User',organization:'',location:''}:validateAccount(input);
  const username=legacy?String(input.username):null;
  if(username&&!/^[a-zA-Z0-9_.-]{1,60}$/.test(username))throw new Error('Invalid username');
  const salt=randomBytes(24).toString('hex'),hash=(await derive(input.password,salt)).toString('hex'),id=randomUUID();
  try{db.prepare('INSERT INTO users(id,username,email,phone,name,organization,location,salt,password_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,username,details.email,details.phone,details.name,details.organization,details.location,salt,hash,new Date().toISOString());}
  catch(e){if(String(e.message).includes('UNIQUE'))throw new Error('An account with these details already exists. Sign in instead.');throw e;}
  return publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(id));
}
export async function setPassword(db,userId,password){
  validatePassword(password);const salt=randomBytes(24).toString('hex'),hash=(await derive(password,salt)).toString('hex');
  db.prepare('UPDATE users SET salt=?,password_hash=? WHERE id=?').run(salt,hash,userId);db.prepare('DELETE FROM sessions WHERE user_id=?').run(userId);
}
export function issueSession(db,userId){
  const token=randomBytes(32).toString('hex'),csrf=randomBytes(24).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
  db.prepare('INSERT INTO sessions(token_hash,user_id,csrf,expires) VALUES(?,?,?,?)').run(digest(token),userId,csrf,Date.now()+12*60*60*1000);
  return {token,csrf,user:publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(userId))};
}
export async function login(db,identifier,password,ip){
  const now=Date.now();db.prepare('DELETE FROM login_attempts WHERE created<?').run(now-15*60*1000);
  if(db.prepare('SELECT count(*) AS n FROM login_attempts WHERE ip=?').get(ip).n>=10){const e=new Error('Too many login attempts. Try again in 15 minutes.');e.status=429;throw e;}
  const who=String(identifier).trim().toLowerCase();
  const user=db.prepare('SELECT * FROM users WHERE email=? OR phone=? OR username=?').get(who,who,who);
  const check=await derive(String(password).slice(0,200),user?.salt||'orbit-dummy-salt');
  if(!user||!timingSafeEqual(check,Buffer.from(user.password_hash,'hex'))){db.prepare('INSERT INTO login_attempts(ip,created) VALUES(?,?)').run(ip,now);const e=new Error('Incorrect sign-in details');e.status=401;throw e;}
  db.prepare('DELETE FROM login_attempts WHERE ip=?').run(ip);return issueSession(db,user.id);
}
export function session(db,cookie=''){
  const token=cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith('orbit_session='))?.slice(14);
  if(!token||!/^[a-f0-9]{64}$/.test(token))return null;
  const s=db.prepare('SELECT * FROM sessions WHERE token_hash=? AND expires>?').get(digest(token),Date.now());
  return s?{...s,user:publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(s.user_id))}:null;
}
export function cookie(token,secure=false,logout=false){return `orbit_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${logout?0:43200}${secure?'; Secure':''}`;}
export function encryption(directory){
  const path=join(directory,'master.key');if(!existsSync(path))writeFileSync(path,randomBytes(32),{mode:0o600,flag:'wx'});const key=readFileSync(path);
  return {
    seal(value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);return [iv.toString('base64'),cipher.getAuthTag().toString('base64'),encrypted.toString('base64')].join('.');},
    open(value){const [iv,tag,body]=value.split('.').map(x=>Buffer.from(x,'base64'));const decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAuthTag(tag);return JSON.parse(Buffer.concat([decipher.update(body),decipher.final()]).toString('utf8'));}
  };
}
