import {checkBook,merge} from './core.js';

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
export async function writeLocal(keys,book,{create=false,device=undefined}={}){
  const job=async()=>{
    const prev=readLocal();
    if(create&&prev)throw Error('Na uređaju već postoji kasa. Otključaj je pre nastavka.');
    if(!create&&!prev)throw Error('Lokalna kasa nije dostupna. Osveži stranicu.');
    const combined=prev?merge(book,checkBook(await unseal(keys,prev.vault))):book;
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
