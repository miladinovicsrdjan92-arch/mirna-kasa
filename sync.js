import {url,publicKey,emailMode} from './sync-config.js';
import {checkBook,merge,mergeForProfile} from './core.js';
import {seal,sealChanges,remoteBook} from './vault.js';

export const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)&&/^sb_publishable_[\w-]+$/.test(publicKey);
export const invitationsReady=configured&&emailMode==='code';
const table='/rest/v1/mirna_vaults';

const messages={
  MK_UNVERIFIED:'Potvrdi svoju imejl adresu pre povezivanja.',
  MK_NO_ACCESS:'Ovaj nalog nema pristup kasi. Proveri poziv sa vlasnikom.',
  MK_EXPIRED:'Poziv je istekao, povučen je ili pripada drugoj adresi. Zatraži novi poziv.',
  MK_OWNER_ONLY:'Samo vlasnik kase može da upravlja pozivima.',
  MK_PROFILE:'Možeš da menjaš samo svoje i zajedničke stavke.',
  MK_SETUP:'Vlasnik prvo treba da otvori i uskladi kasu u novoj verziji.',
  MK_PARTS:'Server nije prihvatio izmene. Proveri verziju aplikacije i veličinu podataka.',
  MK_BAD_INVITE:'Izaberi slobodan profil i proveri adresu novog člana.',
  MK_OCCUPIED:'Adresa ili profil već imaju nalog ili poziv. Proveri listu članova.',
  MK_WAIT:'Sačekaj minut pre ponovnog slanja.'
};
async function request(path,{method='GET',session,body}={}){
  if(!configured)throw Error('Prijava imejlom još nije podešena.');
  if(session&&session.host!==url)throw Error('Projekat je promenjen. Ponovo se prijavi.');
  const headers={apikey:publicKey,'Content-Type':'application/json'};
  if(session)headers.Authorization='Bearer '+session.access;
  if(path.startsWith(table))headers.Prefer='return=representation';
  let response,text;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    response=await fetch(url+path,{method,headers,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,body:body&&JSON.stringify(body)});
    text=await response.text();
  }catch{throw Error('Nema veze sa serverom. Pokušaj ponovo kada budeš na mreži.')}
  finally{clearTimeout(timer)}
  if(response.status===409&&path.startsWith(table))return [];
  let data;
  try{data=text?JSON.parse(text):null}catch{throw Error('Server nije vratio očekivani odgovor.')}
  if(!response.ok){
    if(Object.hasOwn(messages,data?.message))throw Error(messages[data.message]);
    if(response.status===429)throw Error('Previše zahteva. Sačekaj malo pre novog pokušaja.');
    if(path.includes('/verify'))throw Error('Proveri imejl i kod iz najnovije poruke. Ako je kod istekao, zatraži novi.');
    if(path.includes('/otp'))throw Error(invitationsReady?'Proveri imejl, poziv i podešavanje slanja poruka.':'Za sada je prijava dostupna samo na imejl vlasnika Supabase naloga. Proveri adresu ili pokušaj kasnije.');
    if(response.status===401||path.includes('/token'))throw Error('Prijava je istekla. Ponovo se prijavi.');
    throw Error('Server nije potvrdio zahtev. Proveri podešavanje projekta i pristup.');
  }
  return data;
}
const rpc=(s,name,body={})=>request('/rest/v1/rpc/mirna_'+name,{method:'POST',session:s,body});
const otp=(email,create_user)=>request('/auth/v1/otp',{method:'POST',body:{email:email.trim().toLowerCase(),create_user}});
// First login on the device with local data is gated by the project's signup hook.
export const sendCode=(email,firstDevice=false)=>otp(email,firstDevice);
function session(data){
  if(!data?.access_token||!data.refresh_token||!data.user?.id)throw Error('Prijava nije uspela.');
  return {host:url,user:data.user.id,access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000};
}
async function identify(s){
  const info=await rpc(s,'identity');
  if(!info?.email||!['owner','pending','member'].includes(info.role))throw Error('Provera naloga nije uspela.');
  if(info.role==='owner'&&info.owner!==s.user)throw Error('Provera vlasnika nije uspela.');
  const {expires:deadline,...identity}=info;
  return deadline?{...s,...identity,deadline}:{...s,...identity};
}
export async function verifyCode(email,token){
  const s=session(await request('/auth/v1/verify',{method:'POST',body:{type:'email',email:email.trim().toLowerCase(),token}}));
  return identify(s);
}
// The default Supabase emails return tokens in the fragment. Only the configured
// Auth server can validate these credentials. Never put them in URLs or storage.
export async function verifyEmailLink(fragment){
  const params=new URLSearchParams(fragment.replace(/^#/,''));
  const access=params.get('access_token'),refresh=params.get('refresh_token');
  if(!configured||!access||!refresh||params.get('token_type')!=='bearer'||
    !['signup','magiclink','email','invite'].includes(params.get('type'))||
    !/^[A-Za-z0-9_.-]{20,8192}$/.test(access)||!/^[A-Za-z0-9_.-]{6,512}$/.test(refresh)){
    throw Error('Veza za prijavu je nepotpuna ili je istekla. Zatraži novu poruku.');
  }
  const user=await request('/auth/v1/user',{session:{host:url,access}});
  if(!user?.id||!user.email_confirmed_at||!user.email)throw Error(messages.MK_UNVERIFIED);
  const verified=session(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refresh}}));
  if(verified.user!==user.id)throw Error('Neispravna prijava. Zatraži novu poruku.');
  return identify(verified);
}
export async function refresh(s){
  if(s.host!==url)throw Error('Projekat je promenjen. Ponovo se prijavi.');
  const updated=s.expires>Date.now()+90000?s:session(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh}}));
  if(updated===s&&s.role&&s.owner)return s;
  const next=await identify(updated);
  if(next.user!==s.user||next.role==='pending'||(s.owner&&s.owner!==next.owner)||(s.profile&&s.profile!==next.profile))throw Error(messages.MK_NO_ACCESS);
  return next;
}
export const disconnect=s=>request('/auth/v1/logout?scope=local',{method:'POST',session:s});
export const members=s=>rpc(s,'members');
export const revoke=(s,id)=>rpc(s,'revoke',{p_invitation:id});
export async function invite(s,email,profile){
  if(!invitationsReady)throw Error('Slanje poziva još nije uključeno.');
  const entry=await rpc(s,'invite',{p_email:email,p_profile:profile});
  // Only the address reserved by the owner can pass the database signup hook.
  try{await otp(entry.email,true)}
  catch(e){throw Error('Poziv je sačuvan, ali slanje nije potvrđeno. '+e.message+' Na listi članova možeš da ponoviš slanje ili povučeš poziv.')}
  return entry;
}
export async function acceptInvite(s){
  if(s.role!=='pending'||!s.invitation)throw Error(messages.MK_EXPIRED);
  const info=await rpc(s,'accept',{p_invitation:s.invitation});
  if(info?.role!=='member'||!info.owner||!info.profile)throw Error(messages.MK_NO_ACCESS);
  const {invitation,deadline,...rest}=s;
  return {...rest,...info};
}
export async function readRemote(s,after=0){
  const result=await rpc(s,'pull',{p_owner:s.owner,p_after:after});
  if(result&&(result.protocol!==2||result.profile!==s.profile))throw Error('Proveri prijavu i verziju kase. Slanje je zaustavljeno.');
  return result;
}
export async function pushRemote(s,revision,payload){
  if(!s.owner||(!revision&&(s.role!=='owner'||s.owner!==s.user||!s.profile)))throw Error(messages.MK_OWNER_ONLY);
  if(revision)return rpc(s,'push',{p_owner:s.owner,p_after:revision,p_profile:s.profile,p_parts:payload});
  const body={owner_id:s.owner,owner_profile:s.profile,revision:1,payload};
  const rows=await request(table+'?select=revision',{method:'POST',session:s,body});
  return rows[0]?.revision||0;
}
// Retry against the latest authoritative snapshot. Never send an entire
// replacement vault over the authenticated update path.
export async function reconcile({io,keys,book,last=0,dirty=true,mayCreate=false}){
  const {profile,role}=io.actor;
  if(!['owner','member'].includes(role)||!profile)throw Error(messages.MK_NO_ACCESS);
  for(let attempt=0;attempt<4;attempt++){
    const remote=await io.read(dirty?0:last);
    if(!remote&&!dirty&&last)return {book,revision:last};
    if(!remote){
      if(!mayCreate||role!=='owner'||last)throw Error('Na nalogu nema kase. Prvo poveži uređaj sa izvornim podacima.');
      await io.write(0,await seal(keys,checkBook(book)));
      dirty=true;
      continue;
    }
    if(remote.revision<last)throw Error('Verzija na serveru je starija. Slanje je zaustavljeno.');
    const legacy=!remote.payload.parts;
    if(legacy&&role!=='owner')throw Error(messages.MK_SETUP);
    const other=await remoteBook(keys,remote.payload);
    if(!Object.hasOwn(other.settings.names,profile))throw Error(messages.MK_PROFILE);
    const base=merge({...other,linked:true},other);
    const next=mergeForProfile(base,book,profile,role==='owner');
    const parts=await sealChanges(keys,next,legacy?null:base);
    if(!Object.keys(parts).length)return {book:next,revision:remote.revision};
    const revision=await io.write(remote.revision,parts);
    if(revision===remote.revision+1)return {book:next,revision};
    dirty=true;
  }
  throw Error('Istovremena izmena na drugom uređaju. Pokušaću ponovo.');
}
export const api=s=>({actor:s,read:after=>readRemote(s,after),write:(v,p)=>pushRemote(s,v,p)});
