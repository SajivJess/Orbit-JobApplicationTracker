import { DatabaseSync, backup } from 'node:sqlite';
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { initJobs } from './jobs.mjs';

export function openDatabase(directory) {
  mkdirSync(directory,{recursive:true});
  const db=new DatabaseSync(join(directory,'orbit.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,type TEXT NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL,result TEXT,error TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS cache(key TEXT PRIMARY KEY,value TEXT NOT NULL,expires INTEGER NOT NULL);`);
  initJobs(db); return db;
}
export function openAccounts(directory) {
  mkdirSync(directory,{recursive:true});
  const db=new DatabaseSync(join(directory,'accounts.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE,email TEXT UNIQUE,phone TEXT UNIQUE,name TEXT NOT NULL,organization TEXT NOT NULL,location TEXT NOT NULL,salt TEXT NOT NULL,password_hash TEXT NOT NULL,email_verified INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS login_attempts(ip TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS signup_attempts(ip TEXT NOT NULL,created INTEGER NOT NULL);`);
  return db;
}
export function setting(db,key,fallback={}) { const r=db.prepare('SELECT value FROM settings WHERE key=?').get(key);return r?JSON.parse(r.value):fallback; }
export function setSetting(db,key,value) { db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key,JSON.stringify(value)); }
export async function dailyBackup(db,directory) {
  const folder=join(directory,'backups');mkdirSync(folder,{recursive:true});
  const target=join(folder,'orbit-'+new Date().toISOString().slice(0,10)+'.sqlite');
  if(!existsSync(target))await backup(db,target);
  return target;
}
