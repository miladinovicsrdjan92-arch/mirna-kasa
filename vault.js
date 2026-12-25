import {checkBook,merge,mergeForProfile,itemOwner,checkChanges} from './core.js';

const format='mirna-kasa.pfa/1';
const encoder=new TextEncoder(), decoder=new TextDecoder();
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const base64=buf=>{
  const bytes=new Uint8Array(buf);
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s);
};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export async function makeKey(password,salt=base64(random(16))){
  if(!globalThis.crypto?.subtle)throw Error('Za zaštitu podataka otvori aplikaciju preko HTTPS ili lokalnog pokretača.');
  if(bytes(salt).length!==16)throw Error('Neispravan format kopije.');
  const raw=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(salt),iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  return {key,salt};
}
export async function seal(keys,value,purpose='book'){
  const iv=random(12);
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(format+':'+purpose)},keys.key,encoder.encode(JSON.stringify(value)));
  return {format,salt:keys.salt,iv:base64(iv),data:base64(data)};
}
export function validateEnvelope(e){
  if(!e||e.format!==format||typeof e.salt!=='string'||e.salt.length!==24||typeof e.iv!=='string'||e.iv.length!==16||typeof e.data!=='string'||e.data.length>4800000) {
    throw Error('Ova kopija nije u formatu nove Mirne kase. Sačuvaj original radi provere. Ništa nije uvezeno.');
  }
  return e;
}
export async function unseal(keys,e,purpose='book'){
  validateEnvelope(e);
  if(keys.salt!==e.salt)throw Error('Uređaj i nalog imaju različite kase. Podaci nisu prepisani.');
  try{
    const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:encoder.encode(format+':'+purpose)},keys.key,bytes(e.data));
    return JSON.parse(decoder.decode(data));
  }catch{throw Error('Proveri lozinku kase. Ako je ispravna, kopija je možda oštećena.')}
}
export async function openBook(password,envelope){
  validateEnvelope(envelope);
  const keys=await makeKey(password,envelope.salt);
  return {keys,book:checkBook(await unseal(keys,envelope))};
}

// Keep .pfa and local encryption unchanged. Online each item has its own
// envelope. An opaque key hides dates and categories in plan/import IDs.
const networkFormat='mirna-kasa.sync/2';
const tables={e:'entries',p:'plans',c:'categories'};
async function recordKey(bookId,kind,id){
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify([bookId,kind,id])));
  return kind+'_'+Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}
const purpose=(key,owner)=>networkFormat+':'+key+':'+owner;
export async function sealChanges(keys,book,base=null){
  const parts={};
  async function add(key,owner,value){
    const {iv,data}=await seal(keys,value,purpose(key,owner));
    parts[key]={owner,iv,data};
  }
  const jobs=[];
  if(!base)jobs.push(add('root','both',{id:book.id,v:book.v}));
  const {currency,rev,names}=book.settings;
  if(!base||base.settings.currency!==currency||base.settings.rev!==rev)jobs.push(add('prefs','both',{currency,rev}));
  for(const [id,name] of Object.entries(names)){
    if(base?.settings.names[id]!==name)jobs.push(add('n_'+id,id,name));
  }
  for(const [kind,table] of Object.entries(tables)){
    const old=new Map(base?.[table].map(x=>[x.id,x]));
    for(const row of book[table]){
      if(JSON.stringify(old.get(row.id))===JSON.stringify(row))continue;
      const owner=kind==='c'?'both':itemOwner(row)||'both';
      jobs.push(recordKey(book.id,kind,row.id).then(key=>add(key,owner,row)));
    }
  }
  await Promise.all(jobs);
  return parts;
}
export async function remoteBook(keys,payload){
  if(payload?.format!==networkFormat)return checkBook(await unseal(keys,payload));
  const {salt,parts}=payload;
  const invalid=()=>{throw Error('Provera pripadnosti stavke nije uspela. Kasa nije prepisana.')};
  const get=async key=>{
    const {iv,data,owner}=parts[key]||{};
    return unseal(keys,{iv,data,salt,format},purpose(key,owner));
  };
  const {v,id}=await get('root'),{currency,rev}=await get('prefs');
  const book={v,id,linked:true,settings:{id:'settings',currency,rev,names:{}},entries:[],plans:[],categories:[]};
  await Promise.all(Object.entries(parts).map(async ([key,part])=>{
    if(key==='root'||key==='prefs'){if(part.owner!=='both')invalid();return}
    const value=await get(key);
    if(key.startsWith('n_')){
      if(!/^(a|b|p[0-9a-f]{32})$/.test(part.owner)||key!=='n_'+part.owner)invalid();
      book.settings.names[part.owner]=value;
      return;
    }
    const kind=key[0];
    if(!Object.hasOwn(tables,kind)||key!==await recordKey(id,kind,value.id))invalid();
    if(part.owner!==(kind==='c'?'both':itemOwner(value)||'both'))invalid();
    book[tables[kind]].push(value);
  }));
  // Parallel decryption is unordered. Canonical order also avoids sync loops.
  return checkBook(merge(book,book));
}

export const STORAGE='mirna-kasa-v1';
export function readLocal(){
  let raw;
  try{raw=localStorage.getItem(STORAGE)}catch{throw Error('Pregledač ne dozvoljava lokalno čuvanje podataka.')}
  if(raw===null)return null;
  try{return JSON.parse(raw)}catch{throw Error('Lokalni zapis ne može da se pročita. Ne briši podatke pregledača.')}
}
export async function localSession(keys){
  const device=readLocal()?.device;
  return device?unseal(keys,device,'device'):null;
}
// Serialize browser tabs as well as clicks. Save a single atomic record; a quota
// failure must leave the previous ciphertext and the caller's state untouched.
export async function writeLocal(keys,book,{create=false,device=undefined,source=null,actor=null}={}){
  const job=async()=>{
    const prev=readLocal();
    if(create&&prev)throw Error('Na uređaju već postoji kasa. Otključaj je pre nastavka.');
    if(!create&&!prev)throw Error('Lokalna kasa nije dostupna. Osveži stranicu.');
    const prior=prev&&checkBook(await unseal(keys,prev.vault));
    const current=prev?.device?await unseal(keys,prev.device,'device'):null;
    if(current&&prior)prior.linked=true;
    if(current&&!actor&&!source&&device===undefined)throw Error('Nalog se promenio. Ponovo otključaj kasu.');
    if(actor&&(current?.user!==actor.user||current?.profile!==actor.profile||current?.owner!==actor.owner)){
      throw Error('Nalog se promenio. Ponovo otključaj kasu.');
    }
    if(device&&current&&(current.user!==device.user||current.owner!==device.owner||current.profile!==device.profile)){
      throw Error('Na uređaju je prijavljen drugi profil. Prvo se odjavi.');
    }
    let combined=book;
    if(prior){
      // For a server result, the server is authoritative for other members.
      // For an ordinary tab write, recheck against what is actually on disk.
      if(source)combined=mergeForProfile(book,prior,source.profile,source.role==='owner');
      else if(actor){
        combined=merge(prior,book);
        checkChanges(prior,combined,actor.profile,actor.role==='owner');
      }else combined=merge(book,prior);
    }
    if(device||current||prior?.linked)combined={...combined,linked:true};
    checkBook(combined);
    const vault=await seal(keys,combined);
    const local=device===undefined?(prev?.device??null):device?await seal(keys,device,'device'):null;
    const next=JSON.stringify({vault,device:local});
    if(next.length>4650000)throw Error('Kasa je prevelika za lokalno čuvanje. Prethodna verzija je sačuvana.');
    if(!navigator.locks && JSON.stringify(readLocal())!==JSON.stringify(prev))throw Error('Kasa je promenjena u drugoj kartici. Pokušaj ponovo.');
    try{localStorage.setItem(STORAGE,next)}catch{throw Error('Nema prostora za čuvanje. Izmena nije upisana. Izvezi rezervnu kopiju.')}
    return combined;
  };
  return navigator.locks?navigator.locks.request(STORAGE,job):job();
}
