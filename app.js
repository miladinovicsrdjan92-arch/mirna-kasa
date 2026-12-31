import {state as s,myProfile,displayName,btn,nav,amt,brand,catOpts,typeOpts,opts} from './ui.js';
import {active,allCategories,addProfile,esc,monthKey,shift,today,validDate,parseAmount,checkBook,newBook,put,remove,savePlan,planKey,rev,breakdown,norm,requireEdit,checkChanges,mergeForProfile} from './core.js';
import {readLocal,writeLocal,localSession,makeKey,openBook,remoteBook,unseal,STORAGE} from './vault.js';
import {example} from './demo.js';
import {pageView,rowsList,current,filteredRows,actionRow,productList} from './views.js';
import {receiptStats} from './receipts.js';
import * as ui from './forms.js';
import {chartData,pointAt,donut} from './charts.js';
import {configured,invitationsReady,sendCode,verifyEmailLink,verifyCode,refresh,readRemote,reconcile,api,disconnect,acceptInvite,members,invite,revoke} from './sync.js';
import {readBudget,readCSV,remap,inspectImport,applyImport} from './import.js';
import {scanner,clearScanner,pauseScanner,review,commitScan} from './scan.js';

const {modal,form,input,field,dialog}=ui;
const app=document.getElementById('app'),toast=document.getElementById('toast');
let noticeTimer,sessionVersion=0,lastTouch=Date.now(),lastRevision=0,pending=true;
let staged=null,restored=null,pendingLogin=null,submitting=false,roster=[];
function notify(text){
  clearTimeout(noticeTimer);
  toast.hidden=false;toast.textContent=text;
  noticeTimer=setTimeout(()=>{toast.hidden=true},3800);
}
function clean(){
  clearScanner();
  staged=null;restored=null;roster=[];pendingLogin=null;dialog.replaceChildren();
}
function close(){
  if(dialog.open)dialog.close();
  clean();
}
function fail(error){
  const text=error.message||'Došlo je do greške. Pokušaj ponovo.';
  const box=(dialog.open?dialog:app).querySelector('.error');
  if(!box)notify(text);
  else {box.hidden=false;box.textContent=text;box.scrollIntoView({block:'nearest'})}
}
function profileKey(){return STORAGE+'-profile'}
function remember(id){
  s.me=id;
  if(!s.demo)try{localStorage.setItem(profileKey(),id)}catch{}
}
function render(){
  app.innerHTML=s.book?pageView():ui.locked();
  document.title='Mirna kasa';
}
function resetFilters(){Object.assign(s,{cat:'',kind:'',filterOwner:'',query:'',limit:50})}
function navigate(page,fields={}){
  close();resetFilters();
  Object.assign(s,{page},fields);
  render();window.scrollTo(0,0);
}
function lock(){
  sessionVersion++;lastRevision=0;pending=true;
  close();toast.hidden=true;
  Object.assign(s,{book:null,keys:null,device:null,syncBad:false,syncText:'',syncing:false,hide:false,owner:'both',page:'home'});
  resetFilters();render();
}
function latest(book){
  return active(book.entries).reduce((d,x)=>x.date>d?x.date:d,'').slice(0,7);
}
function activate(book,keys,device,me,history=false){
  sessionVersion++;lastTouch=Date.now();lastRevision=0;pending=true;
  if(device)book.linked=true;
  const recent=latest(book),month=monthKey(new Date());
  Object.assign(s,{book,keys,demo:false,device,owner:'both',syncText:'',syncBad:false,syncing:false,currency:book.settings.currency,month:recent&&history?recent:month,year:!!history});
  if(!me)try{me=localStorage.getItem(profileKey())}catch{}
  const profile=device?.profile||me;
  remember(Object.hasOwn(book.settings.names,profile)?profile:'a');
  navigate('home');
  if(device)sync();
}
async function change(mutator){
  const book=structuredClone(s.book),version=sessionVersion;
  const profile=myProfile();
  requireEdit(profile,'both');
  mutator(book);
  checkChanges(s.book,book,profile,!s.device||s.device.role==='owner');
  const result=s.demo?book:await writeLocal(s.keys,book,{actor:s.device});
  if(version!==sessionVersion)return false;
  s.book=result;pending=true;
  if(s.device)setTimeout(sync,100);
  return true;
}
function saved(msg,extra={}){
  if(!s.book)return;
  close();Object.assign(s,extra);render();notify(s.demo?msg+' · probni prikaz':msg);
}
function refreshStatus(){
  const account=document.querySelector('.account small');
  if(account)account.textContent=s.syncing?'Usklađivanje…':s.syncBad?'Proveri vezu':s.device?'Povezano':'Samo ovaj uređaj';
}
async function sync(force=false){
  if(!s.device||!s.keys||s.syncing||s.demo||!configured||document.hidden)return;
  const version=sessionVersion,keys=s.keys;
  s.syncing=true;refreshStatus();
  const run=async()=>{
    if(version!==sessionVersion)return;
    const before=await localSession(keys);
    if(version!==sessionVersion)return;
    if(!before||before.user!==s.device.user||before.profile!==s.device.profile||before.owner!==s.device.owner)return lock();
    const device=await refresh(before);
    if(version!==sessionVersion)return;
    if(device!==before){
      const next=await writeLocal(keys,s.book,{device,actor:before});
      if(version!==sessionVersion)return;
      s.book=next;
    }
    s.device=device;
    if(device.profile&&Object.hasOwn(s.book.settings.names,device.profile))remember(device.profile);
    const snapshot=s.book;
    const result=await reconcile({io:api(device),keys,book:snapshot,last:lastRevision,dirty:pending||force||!lastRevision});
    if(version!==sessionVersion)return;
    const same=snapshot===s.book;
    const changed=JSON.stringify(result.book)!==JSON.stringify(snapshot);
    if(changed||!lastRevision){
      const stored=await writeLocal(keys,result.book,{source:device,actor:device});
      if(version!==sessionVersion)return;
      s.book=stored;
    }
    pending=!same||JSON.stringify(s.book)!==JSON.stringify(result.book);
    lastRevision=result.revision;
    const hadError=s.syncBad;
    s.syncBad=false;s.syncText='Usklađeno u '+new Date().toLocaleTimeString('sr-Latn',{hour:'2-digit',minute:'2-digit'});
    if((changed||hadError||s.page==='settings')&&!document.activeElement?.matches('input,textarea,select'))render();
    if(force)notify(s.syncText);
    return true;
  };
  try{return await (navigator.locks?navigator.locks.request('mirna-sync',run):run())}
  catch(e){if(version===sessionVersion){s.syncBad=true;s.syncText=e.message;if(!document.activeElement?.matches('input,textarea,select'))render();if(force)fail(e)}}
  finally{if(version===sessionVersion){s.syncing=false;refreshStatus()}}
}
function exportBackup(){
  if(s.demo)return ui.start();
  const copy=readLocal()?.vault;
  if(!copy)throw Error('Nema sačuvane kase.');
  const url=URL.createObjectURL(new Blob([JSON.stringify(copy)],{type:'application/octet-stream'}));
  const a=document.createElement('a');a.href=url;
  a.download='Mirna-kasa-'+today()+'.pfa';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  notify('Pokrenuto je preuzimanje zaštićene kopije.');
}
function find(id,table='entries'){
  const found=s.book[table].find(x=>x.id===id&&!x.deleted);
  if(!found)throw Error('Stavka više nije dostupna. Osveži prikaz.');
  return found;
}
async function command(action,id,button){
  if(['scan','new','plan','preferences','category','add-profile','restore','import','invite'].includes(action)&&s.book&&!myProfile())return ui.signIn();
  if(['edit','delete','edit-plan','delete-plan'].includes(action)){
    const row=find(id,action.endsWith('-plan')?'plans':'entries');
    requireEdit(myProfile(),row.owner);
  }
  switch(action){
    case 'page':if(nav.some(([k])=>k===id))return navigate(id);return;
    case 'more':return modal('Još opcija',nav.slice(3).map(([id,label,ic])=>actionRow('page',ic,label,'',id)).join('')+actionRow('profile','UserRound','Moj profil',myProfile()?displayName(myProfile()):'Prijavi se za izmene')+(s.demo?actionRow('start','Wallet','Otvori svoju kasu','Iz primera u ličnu evidenciju.'):actionRow('lock','LockKeyhole','Zaključaj kasu','')));
    case 'scan':return scanner();
    case 'new':clearScanner();return ui.entryForm();
    case 'edit':return find(id).receipt?review(find(id)):ui.entryForm(find(id));
    case 'detail':return ui.detail(find(id));
    case 'product':return ui.productHistory(receiptStats(current().rows).products.find(p=>p.key===id));
    case 'products-more':return showProducts(Infinity);
    case 'delete':case 'delete-plan':{
      const plan=action==='delete-plan',item=find(id,plan?'plans':'entries');
      return form(plan?'Obriši plan?':'Obriši transakciju?','delete',input('id',id,'type="hidden"')+input('rev',item.rev,'type="hidden"')+input('table',plan?'plans':'entries','type="hidden"')+`<p>${plan?'Samo plan će biti uklonjen. Transakcije ostaju sačuvane.':esc(item.title)+' · '+amt(item.amount,true)} Ova promena važi za sve članove.</p>`,'Obriši','destructive');
    }
    case 'choose-date':return ui.chooseDate();
    case 'year':return ui.chooseDate(Math.max(1900,Math.min(2199,+id)));
    case 'go-month':close();s.month=id;s.year=false;break;
    case 'go-year':close();s.month=id+s.month.slice(4);s.year=true;break;
    case 'today':close();s.month=monthKey(new Date());s.year=false;break;
    case 'prev':case 'next':{
      const target=shift(s.month,(action==='prev'?-1:1)*(s.year?12:1));
      if(validDate(target+'-01'))s.month=target;
      break;
    }
    case 'mode':s.year=id==='y';break;
    case 'view':return ui.chooseProfile(true);
    case 'profile':return ui.chooseProfile(false);
    case 'select-me':if(s.device||s.book.linked||!Object.hasOwn(s.book.settings.names,id))return;close();remember(id);if(s.owner!=='both')s.owner=id;resetFilters();break;
    case 'select-view':close();s.owner=id;resetFilters();break;
    case 'hide':s.hide=!s.hide;break;
    case 'start':return ui.start();
    case 'create':return form('Nova kasa','create',ui.createFields(),'Napravi kasu');
    case 'lock':return lock();
    case 'close':return close();
    case 'metric':
      if(id==='net')return ui.metricDetails(id);
      return navigate('entries',{kind:id});
    case 'breakdown':{
      const {rows,plans}=current();
      return modal('Svi troškovi',donut(breakdown(rows,plans),true),'wide');
    }
    case 'drill':return navigate('entries',{cat:id});
    case 'clear':resetFilters();break;
    case 'more-rows':s.limit+=50;break;
    case 'plan':return ui.planForm(null,id);
    case 'plan-detail':return ui.planDetail(id);
    case 'edit-plan':return ui.planForm(find(id,'plans'));
    case 'preferences':return ui.preferences();
    case 'custom':{
      const custom=dialog.querySelector('#custom'),field=custom.querySelector('input');
      custom.hidden=!custom.hidden;field.required=!custom.hidden;
      dialog.querySelector('[name=category]').disabled=!custom.hidden;
      if(!custom.hidden)field.focus();else field.value='';
      return;
    }
    case 'category':return form('Nova kategorija','category',field('Vrsta',`<select name="type">${typeOpts(s.categoryType)}</select>`)+field('Naziv kategorije',input('customName','','required maxlength="70"')),'Dodaj kategoriju');
    case 'first-backup':close();return exportBackup();
    case 'export':return exportBackup();
    case 'import':return ui.importForm();
    case 'restore':return ui.restoreForm();
    case 'connect':return ui.connectForm();
    case 'sync':close();return sync(true);
    case 'sign-in':return ui.signIn(dialog.querySelector('[name=email]')?.value);
    case 'enter-code':return ui.verifyForm(dialog.querySelector('[name=email]')?.value,true);
    case 'add-profile':return ui.extraProfile(id==='invite');
    case 'members':case 'invite':return showMembers(action==='invite');
    case 'manage-member':return ui.manageMember(memberById(id));
    case 'remove-access':return ui.revokeForm(memberById(id));
    case 'resend':{
      const m=memberById(id);
      return form('Pošalji novi poziv?','invite',input('profile',m.profile,'type="hidden"')+input('email',m.email,'type="hidden"')+
        `<p>${esc(m.email)} · ${displayName(m.profile)}</p><p class="hint">Prethodni poziv će biti zamenjen. Novi važi sedam dana.</p>`,'Pošalji poziv');
    }
    case 'disconnect':return form('Odjavi se?','disconnect','<p>Na ovom uređaju ostaje šifrovana kopija samo za pregled. Za izmene će biti potrebna ponovna prijava imejlom.</p>','Odjavi se');
    default:return;
  }
  render();
}
function checkNames(f){
  if(!norm(f.a)||!norm(f.b)||norm(f.a)===norm(f.b))throw Error('Upiši dva različita imena.');
}
function requireAmount(f){
  const amount=parseAmount(f.amount);
  if(!Number.isSafeInteger(amount)||amount<=0)throw Error('Unesi iznos veći od nule, sa najviše dve decimale.');
  return amount;
}
function pickCategory(book,f,type){
  if(f.category)return f.category;
  if(!norm(f.customName))throw Error('Upiši naziv kategorije.');
  if(allCategories(book).some(c=>c.type===type&&norm(c.name)===norm(f.customName)))throw Error('Ta kategorija već postoji. Izaberi je iz liste.');
  return put(book.categories,{name:f.customName,type}).id;
}
function stale(x,f){
  if(!x||x.deleted||x.rev!==f.rev)throw Error('Drugi unos je izmenio ovu stavku. Zatvori obrazac i proveri detalje.');
}
function mapImport(reverse){
  const data=remap(staged,reverse),book=s.demo?newBook(...data.names):s.book;
  ui.importPreview(data,inspectImport(book,data.rows,s.demo?undefined:myProfile()),reverse);
}
async function create(f,rows){
  checkNames(f);
  if(f.password.length<8||f.password!==f.repeat)throw Error('Lozinke treba da budu iste i imaju najmanje osam znakova.');
  const book=newBook(f.a,f.b,f.currency);
  if(rows)applyImport(book,rows);
  const keys=await makeKey(f.password),saved=await writeLocal(keys,book,{create:true});
  const owner=pendingLogin?.session;
  activate(saved,keys,null,f.me,!!rows);
  if(owner?.role==='owner'&&!owner.profile)return continueLogin(owner,sessionVersion);
  if(rows)s.currency='RSD';
  render();
  if(rows){
    modal('Uvoz je završen',`<p>U kasu je upisano ${book.entries.length} stavki. Još su samo u ovom pregledaču. Sačuvaj zaštićenu kopiju za drugi uređaj.</p>
      <div class="form-actions">${btn('close','Pogledaj kasu')}${btn('first-backup','Preuzmi .pfa','Download','primary')}</div>`);
  }else notify('Tvoja kasa je spremna.');
}
function memberById(id){
  const m=roster.find(m=>m.id===id);
  if(!m)throw Error('Osveži listu članova.');
  return m;
}
function ownerAccount(){
  if(!s.keys||s.demo||!s.device||s.device.role!=='owner')throw Error('Za upravljanje pozivima prijavi se kao vlasnik kase.');
  return s.device;
}
async function showMembers(inviting,selected){
  if(!s.device||(inviting&&!invitationsReady))return ui.invitationSetup();
  const version=sessionVersion,account=ownerAccount();
  modal(inviting?'Pozovi člana':'Članovi i pozivi','<p>Proveravam pristup…</p>'+ui.err());
  const page=dialog.firstChild;
  const list=await members(account);
  if(version!==sessionVersion||dialog.firstChild!==page||!dialog.open)return;
  roster=list;
  if(inviting)ui.inviteForm(list,selected);else ui.memberList(list);
}
function checkAccount(device,session){
  if(device&&(device.user!==session.user||(device.owner&&device.owner!==session.owner))){
    throw Error('Na ovom uređaju već postoji drugi povezan nalog. Prvo se odjavi u podešavanjima. Kasa nije promenjena.');
  }
}
async function continueLogin(session,version){
  if(version!==sessionVersion)return;
  if(s.device&&s.device.user!==session.user)throw Error('Na ovom uređaju već postoji drugi nalog. Prvo se odjavi.');
  pendingLogin={session};
  if(session.role==='pending')return ui.acceptForm(session);
  checkAccount(s.device,session);
  if(session.role==='owner'&&!session.profile){
    if(s.demo)return modal('Prvo otvori svoju kasu',`<p>Na ovom nalogu još nema povezane kase. Ako imaš evidenciju, vrati poslednju .pfa kopiju. Zatim potvrdi povezivanje sa svojim nalogom.</p>${actionRow('restore','FileKey2','Vrati rezervnu kopiju','Za postojeću evidenciju.')}${actionRow('create','Wallet','Napravi kasu','Samo ako još nemaš podatke.')}`);
    if(!s.keys)return form('Otključaj svoju kasu','first-unlock',ui.password()+'<p class="hint">Unesi lozinku lokalne kase, pa potvrdi povezivanje.</p>','Nastavi');
    return ui.firstConnection(session);
  }
  if(!session.owner||!session.profile)throw Error('Nalog još nema povezan profil.');
  if(s.keys)return linkAccount(session,version);
  const remote=await readRemote(session);
  if(version!==sessionVersion)return;
  if(!remote)throw Error('Kasa nije pronađena. Proveri nalog.');
  if(readLocal()&&readLocal().vault?.salt!==remote.payload.salt)throw Error('Ovde je sačuvana druga kasa. Podaci nisu prepisani. Otvori povezanu kasu u drugom pregledaču.');
  pendingLogin={session,remote};
  form('Otključaj povezanu kasu','remote-unlock',ui.password()+'<p class="hint">Unesi lozinku koju koristite za ovu porodičnu kasu. Kod iz imejla već je potvrđen.</p>','Otvori kasu');
}
async function linkAccount(session,version,mayCreate=false){
  checkAccount(s.device,session);
  const keys=s.keys;
  if(!keys||s.demo||s.syncing)throw Error('Sačekaj da se kasa otključa i uskladi.');
  if(mayCreate&&(!Object.hasOwn(s.book.settings.names,session.profile)||session.role!=='owner'))throw Error('Proveri svoj profil.');
  const result=await reconcile({io:api(session),keys,book:s.book,mayCreate});
  if(version!==sessionVersion)return;
  if(!Object.hasOwn(result.book.settings.names,session.profile))throw Error('Profil nije pronađen. Zamoli vlasnika da proveri poziv.');
  const resultBook=await writeLocal(keys,result.book,{device:session,source:session,actor:s.device});
  if(version!==sessionVersion)return;
  s.device=session;s.book=resultBook;lastRevision=result.revision;s.syncBad=false;s.syncText='Nalog je povezan.';
  remember(session.profile);
  saved('Sinhronizacija je uključena.',{owner:'both'});
  sync();
}
async function submitForm(target){
  const f=Object.fromEntries(new FormData(target));
  for(const k in f)if(typeof f[k]==='string'&&!['password','repeat'].includes(k))f[k]=f[k].trim();
  const version=sessionVersion;
  switch(target.dataset.form){
    case 'receipt':{
      let row;
      if(await change(b=>{row=commitScan(target,b,myProfile())})){
        resetFilters();
        saved('Račun je sačuvan.',{currency:row.currency,month:row.date.slice(0,7),owner:s.owner===row.owner?s.owner:'both'});
      }
      return;
    }
    case 'unlock':{
      const {keys,book}=await openBook(f.password,readLocal().vault);
      const device=await localSession(keys).catch(()=>null);
      return activate(book,keys,device,undefined,latest(book)?.slice(0,4)===String(new Date().getFullYear())&&latest(book)<monthKey(new Date()));
    }
    case 'create':return create(f);
    case 'preferences':
      checkNames(f);
      if(await change(b=>{
        const names=Object.fromEntries(Object.entries(b.settings.names).map(([id,old])=>[id,f[id]??old]));
        const labels=Object.values(names).map(norm);
        if(labels.includes('')||new Set(labels).size!==labels.length)throw Error('Svaki profil treba da ima različito ime.');
        b.settings={...b.settings,names,currency:f.currency,rev:rev(b.settings.rev)};
      }))saved('Podešavanja su sačuvana.',{currency:f.currency});
      return;
    case 'add-profile':{
      let id;
      if(await change(b=>{id=addProfile(b,f.name)})){
        if(f.invite==='yes'){
          render();await showMembers(true,id);
        }else saved('Profil je dodat. Za pristup kasi pošalji poziv.');
      }
    }
      return;
    case 'entry':{
      if(!f.title||!validDate(f.date))throw Error('Upiši naziv i ispravan datum.');
      const amount=requireAmount(f);
      const ok=await change(b=>{
        const old=f.id?b.entries.find(x=>x.id===f.id):null;
        if(f.id)stale(old,f);
        if(old)requireEdit(myProfile(),old.owner);
        requireEdit(myProfile(),f.owner);
        const category=pickCategory(b,f,f.type);
        put(b.entries,{...old,id:f.id,amount,title:f.title,type:f.type,note:f.note,category,date:f.date,monthly:!!(old?.monthly&&old.date===f.date),owner:f.owner,currency:f.currency});
      });
      if(ok){
        resetFilters();
        saved(f.id?'Izmene su sačuvane.':'Unos je sačuvan.',{currency:f.currency,month:f.date.slice(0,7),owner:s.owner===f.owner?s.owner:'both'});
      }
      return;
    }
    case 'delete':
      if(!['entries','plans'].includes(f.table))throw Error('Nepoznata vrsta stavke.');
      if(await change(b=>{
        const old=b[f.table].find(x=>x.id===f.id);
        stale(old,f);requireEdit(myProfile(),old.owner);
        remove(b[f.table],f.id);
      }))saved('Stavka je obrisana.');
      return;
    case 'category':
      if(await change(b=>pickCategory(b,f,f.type)))saved('Kategorija je dodata.',{categoryType:f.type});return;
    case 'plan':{
      const amount=requireAmount(f);
      const ok=await change(b=>{
        requireEdit(myProfile(),f.owner);
        const category=pickCategory(b,f,'expense');
        if(f.id){
          const old=b.plans.find(p=>p.id===f.id);
          stale(old,f);requireEdit(myProfile(),old.owner);remove(b.plans,f.id);
        }
        for(let j=0;j<Number(f.count||1);j++){
          const p={amount,category,month:shift(f.month,j),currency:f.currency,owner:f.owner};
          if(active(b.plans).some(x=>x.id===planKey(p)))throw Error('Plan za taj mesec, profil i kategoriju već postoji. Otvori ga da izmeniš iznos.');
          savePlan(b,p);
        }
      });
      if(ok)saved('Plan je sačuvan.',{month:f.month,currency:f.currency,owner:s.owner===f.owner?s.owner:'both'});
      return;
    }
    case 'import':{
      const file=f.file;
      if(file.size>12000000)throw Error('Tabela je prevelika. Maksimum je 12 MB.');
      let data;
      if(/\.xlsx$/i.test(file.name))data=await readBudget(await file.arrayBuffer(),f.year);
      else if(!s.demo&&/\.(csv|tsv)$/i.test(file.name))data=readCSV(await file.text(),s.book);
      else throw Error('Izaberi Excel .xlsx sa listovima po mesecima.');
      if(version!==sessionVersion)return;
      staged=data;
      const reverse=!s.demo&&norm(data.names[0])===norm(s.book.settings.names.b);
      return mapImport(reverse);
    }
    case 'apply-import':{
      const data=remap(staged,f.reverse==='yes');
      if(s.demo)return create(f,data.rows);
      let count=0;
      if(await change(b=>{
        count=applyImport(b,data.rows,myProfile()).ready.length;
        if(!count)throw Error('Nema novih stavki za tvoj ili zajednički profil.');
      })){
        navigate('home',{owner:'both',currency:data.rows[0].currency,month:data.year+'-01',year:true});
        notify('Uvezeno novih stavki · '+count);
      }
      return;
    }
    case 'restore':{
      if(f.file.size>4800000)throw Error('Kopija je prevelika.');
      let e;try{e=JSON.parse(await f.file.text())}catch{throw Error('Format kopije nije prepoznat. Sačuvaj original.')}
      const result=await openBook(f.password,e);
      if(version!==sessionVersion)return;
      if(!s.demo&&(result.keys.salt!==s.keys.salt||result.book.id!==s.book.id))throw Error('Kopija pripada drugoj kasi. Podaci nisu promenjeni.');
      restored=result;
      const b=result.book;
      form('Potvrdi uvoz kopije','apply-copy',`<p>${Object.values(b.settings.names).map(esc).join(', ')} · Broj transakcija u kopiji je ${active(b.entries).length}.</p>
      ${s.demo?(b.linked?'<p>Povezana kasa će se otvoriti samo za pregled dok se ne prijaviš.</p>':field('Moj profil',`<select name="me">${opts(Object.entries(b.settings.names),'a')}</select>`)):'<p>Uvoze se samo tvoje i zajedničke izmene. Tuđe stavke ostaju nepromenjene.</p>'}`,'Uvezi kopiju');
      return;
    }
    case 'apply-copy':{
      const {book,keys}=restored;
      if(s.demo){
        const owner=pendingLogin?.session;
        activate(await writeLocal(keys,book,{create:true}),keys,null,f.me,true);
        if(owner?.role==='owner'&&!owner.profile)return continueLogin(owner,sessionVersion);
      }
      else if(await change(b=>Object.assign(b,mergeForProfile(b,book,myProfile(),!s.device||s.device.role==='owner'))))saved('Tvoje i zajedničke izmene su spojene.');
      return;
    }
    case 'sign-in':
      if(s.device?.email&&s.device.email.toLowerCase()!==f.email.toLowerCase())throw Error('Za prijavu drugim nalogom prvo se odjavi.');
      await sendCode(f.email,!s.device&&(!s.demo||!invitationsReady));
      if(version===sessionVersion){
        if(invitationsReady)ui.verifyForm(f.email);else ui.linkSent(f.email);
      }
      return;
    case 'link-confirm':
      return continueLogin(pendingLogin.session,version);
    case 'verify':
      return continueLogin(await verifyCode(f.email,f.otp),version);
    case 'accept-invite':{
      const session=await acceptInvite(pendingLogin.session);
      return continueLogin(session,version);
    }
    case 'first-unlock':{
      const {session}=pendingLogin;
      const {keys,book}=await openBook(f.password,readLocal().vault);
      const device=await localSession(keys);
      if(version!==sessionVersion)return;
      checkAccount(device,session);
      activate(book,keys,device);
      pendingLogin={session};
      return ui.firstConnection(session);
    }
    case 'first-connection':
      return linkAccount({...pendingLogin.session,profile:f.me},version,true);
    case 'remote-unlock':{
      const {session,remote}=pendingLogin;
      const keys=await makeKey(f.password,remote.payload.salt);
      const book=await remoteBook(keys,remote.payload);
      if(!Object.hasOwn(book.settings.names,session.profile))throw Error('Profil nije pronađen. Zamoli vlasnika da proveri poziv.');
      const local=readLocal();
      if(local)checkAccount(await localSession(keys),session);
      if(version!==sessionVersion)return;
      const combined=await writeLocal(keys,book,{create:!local,device:session,source:session});
      if(version===sessionVersion)activate(combined,keys,session,session.profile,true);
      return;
    }
    case 'invite':{
      const owner=ownerAccount();
      if(!Object.hasOwn(s.book.settings.names,f.profile)||owner.profile===f.profile)throw Error('Izaberi slobodan profil.');
      // A new profile must be available on the other device before the invitation is sent.
      if(s.syncing)throw Error('Usklađivanje je u toku. Pokušaj ponovo za nekoliko sekundi.');
      const ok=await sync();
      if(version!==sessionVersion)return;
      if(!ok||pending)throw Error(s.syncBad?s.syncText:'Sačekaj da se profil uskladi i pokušaj ponovo.');
      const entry=await invite(ownerAccount(),f.email,f.profile);
      if(version===sessionVersion)ui.invitationSent(entry);
      return;
    }
    case 'revoke':{
      const active=memberById(f.id).status==='active';
      await revoke(ownerAccount(),f.id);
      if(version===sessionVersion)saved(active?'Pristup je ukinut.':'Poziv je povučen.');
      return;
    }
    case 'disconnect':{
      if(s.syncing)throw Error('Sačekaj da se završi usklađivanje.');
      const currentSession=s.device;
      await writeLocal(s.keys,s.book,{device:null,actor:currentSession});
      if(version===sessionVersion){
        lock();
        notify('Uređaj je odjavljen. Kasa ostaje zaključana.');
      }
      await disconnect(currentSession).catch(()=>{});return;
    }
  }
}

document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]');
  if(!button||submitting)return;
  e.preventDefault();
  command(button.dataset.act,button.dataset.id,button).catch(fail);
});
document.addEventListener('submit',async e=>{
  e.preventDefault();
  if(submitting)return;
  submitting=true;
  const button=e.target.querySelector('[type=submit]');
  button.disabled=true;
  const box=e.target.querySelector('.error');if(box)box.hidden=true;
  try{await submitForm(e.target)}catch(err){fail(err)}
  finally{submitting=false;button.disabled=false}
});
dialog.addEventListener('cancel',e=>{e.preventDefault();if(!submitting)close()});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog||submitting)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset.select){
    s[t.dataset.select]=t.value;s.limit=50;render();
  }else if(t.name==='type'&&t.form?.dataset.form==='entry'){
    t.form.elements.category.innerHTML=catOpts(t.value,t.value==='expense'?'food':'');
  }else if(t.name==='reverse'&&staged)mapImport(t.value==='yes');
});
function showProducts(limit){
  const input=document.getElementById('product-query');
  if(input)document.getElementById('products').innerHTML=productList(receiptStats(current().rows).products,input.value,limit);
}
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='product-query')return showProducts(6);
  if(t.id==='query'){
    s.query=t.value;s.limit=50;
    const rows=filteredRows(current().rows);
    document.getElementById('rows').innerHTML=rowsList(rows);
    document.getElementById('row-count').textContent='Broj unosa · '+rows.length;
  }else if(['a','b'].includes(t.name)&&t.form?.elements.me)t.form.elements.me.options[t.name==='a'?0:1].textContent=t.value||('Član '+(t.name==='a'?1:2));
  else if(t.type==='file'&&t.form?.elements.year){
    const year=t.files[0]?.name.match(/(?:19|20|21)\d{2}/)?.[0];
    if(year)t.form.elements.year.value=year;
  }
});
function hover(e){
  const graph=e.target.closest('.graph');if(!graph)return;
  const rect=graph.getBoundingClientRect(),data=chartData(current().rows);
  const index=Math.round((e.clientX-rect.left)/rect.width*(data.length-1));
  pointAt(graph,data,Math.max(0,Math.min(index,data.length-1)));
}
app.addEventListener('pointermove',hover);
app.addEventListener('pointerdown',hover);
app.addEventListener('pointerout',e=>{
  const g=e.target.closest('.graph');
  if(g&&!g.contains(e.relatedTarget)&&e.pointerType!=='touch')g.querySelector('.pointer').hidden=true;
});
app.addEventListener('focusout',e=>{if(e.target.matches('.graph'))e.target.querySelector('.pointer').hidden=true});
app.addEventListener('keydown',e=>{
  if(e.target.matches('.graph')&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const g=e.target,data=chartData(current().rows),i=+(g.dataset.index||0)+(e.key==='ArrowLeft'?-1:1);
    pointAt(g,data,Math.max(0,Math.min(data.length-1,i)));
  }
});
function checkIdle(){
  if(Date.now()-lastTouch<600000)return false;
  if(s.keys){lock();return true}
  if(pendingLogin){sessionVersion++;close();return true}
  return false;
}
for(const ev of ['pointerdown','keydown','touchstart','scroll'])document.addEventListener(ev,()=>{checkIdle();lastTouch=Date.now()},{passive:true,capture:true});
setInterval(()=>{if(!checkIdle())sync()},15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseScanner();else if(!checkIdle())sync()});
window.addEventListener('pagehide',pauseScanner);
window.addEventListener('online',()=>sync(true));
window.addEventListener('pageshow',()=>checkIdle());
window.addEventListener('storage',async e=>{
  if(e.key!==STORAGE)return;
  if(!s.keys||!e.newValue)return lock();
  const version=sessionVersion;
  try{
    const local=readLocal(),book=checkBook(await unseal(s.keys,local.vault)),device=await localSession(s.keys);
    if(version!==sessionVersion)return;
    if(device?.user!==s.device?.user||device?.owner!==s.device?.owner||device?.profile!==s.device?.profile)return lock();
    s.book=book;s.device=device;pending=true;render();
  }catch{lock()}
});
async function fromEmail(){
  const fragment=location.hash;
  if(!fragment)return;
  const params=new URLSearchParams(fragment.slice(1));
  const auth=params.has('access_token')||params.has('refresh_token')||params.has('error')||params.has('error_code');
  if(!auth&&!['#prijava','#poziv'].includes(fragment))return;
  history.replaceState(null,'',location.pathname+location.search);
  if(submitting)return;
  if(!auth){
    if(!dialog.open)ui.verifyForm('',fragment==='#poziv');
    return;
  }
  if(dialog.open&&dialog.querySelector('form:not([data-form="sign-in"]):not([data-form="verify"])'))return fail(Error('Završi unos pre prijave. Otvori vezu u novoj kartici.'));
  const version=sessionVersion;
  lastTouch=Date.now();
  pendingLogin=null;
  modal('Prijava imejlom','<p>Proveravam vezu za prijavu…</p>');
  const page=dialog.firstChild;
  try{
    const account=await verifyEmailLink(fragment);
    if(version!==sessionVersion||!dialog.open||dialog.firstChild!==page)return;
    pendingLogin={session:account};
    form('Potvrdi svoj nalog','link-confirm',`<p>Prijavljuješ se kao <b>${esc(account.email)}</b>.</p>
      <p class="hint">Nastavi samo ako je ovo tvoj imejl i ako si upravo zatražio prijavu.</p>`,'Nastavi');
  }catch{
    if(version!==sessionVersion||!dialog.open||dialog.firstChild!==page)return;
    modal('Proveri vezu za prijavu',`<p>Prijava nije potvrđena. Proveri vezu sa internetom i otvori najnoviju poruku. Ako je veza već iskorišćena ili je istekla, zatraži novu.</p>
      <div class="form-actions">${btn('close','Zatvori')}${btn('sign-in','Nova prijava','Mail','primary')}</div>`);
  }
}
window.addEventListener('hashchange',fromEmail);
try{
  if(!readLocal()){s.demo=true;s.book=example()}
  render();fromEmail();
}catch(err){
  app.innerHTML=`<div class="gate"><div class="panel unlock">${brand()}<p>${esc(err.message)}</p></div></div>`;
}
if('serviceWorker' in navigator && location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>notify('Rad bez mreže još nije dostupan.'));
