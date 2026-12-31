import {icon} from './icons.js';
import {state as s,myProfile,editable,accessHint,displayName,period,catOf,amt,dateLabel,act,btn,ibtn,link,opts,typeOpts,catOpts,currenciesOpts,avatar,catTile,tile,brand,nav,navTitle,empty,welcomeArt} from './ui.js';
import {today,monthKey,monthName,months,pad,esc,types,inputAmount,number,active,totals,breakdown,sum} from './core.js';
import {actionRow,current,progress} from './views.js';
import {configured,invitationsReady} from './sync.js';
import {categoryAmount} from './core.js';

export const dialog=document.getElementById('dialog');
export const field=(label,content,cls='')=>`<label class="field ${cls}"><span>${label}</span>${content}</label>`;
export const input=(name,value='',other='')=>`<input name="${name}" value="${esc(value)}" ${other}>`;
export const password=(name='password',newPass=false)=>field(newPass?'Lozinka kase · najmanje 8 znakova':'Lozinka kase',input(name,'',`type="password" autocomplete="${newPass?'new':'current'}-password" required ${newPass?'minlength="8"':''}`));
const notice=msg=>`<p class="notice">${msg}</p>`;
export const err=()=>'<div class="error" role="alert" hidden></div>';
export const submit=(label,ic='')=>`<button type="submit" class="primary">${ic?icon(ic,18):''}${label}</button>`;
export function modal(title,body,cls=''){
  dialog.className=cls;
  dialog.innerHTML=`<div class="modal-top"><h2 id="dialogTitle">${title}</h2>${ibtn('close','Zatvori','X')}</div><div class="modal-body">${body}</div>`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
export function form(title,id,content,save,cls='',extra=''){
  modal(title,`<form data-form="${id}" autocomplete="off">${content}${err()}<div class="form-actions">${extra}${btn('close','Otkaži')}${submit(save)}</div></form>`,cls);
}
export const locked=()=>`<div class="gate"><div class="unlock panel">${brand()}${welcomeArt()}
<h1>Otključaj kasu</h1><p>Unesi lozinku svoje kase na ovom uređaju.</p>
<form data-form="unlock">${password()}${err()}${submit('Otključaj','LockKeyholeOpen')}</form>
<div class="lock-login">${btn('connect','Prijava imejlom','Mail')}${invitationsReady?link('enter-code','Imam kod iz poziva'):''}</div>
<p class="hint">Ako ne možeš da je otključaš, sačuvaj zaštićenu kopiju pre bilo kakve promene.</p>${link('export','Preuzmi kopiju')}</div></div>`;
export const start=()=>modal('Tvoja Mirna kasa',`<p>Primer se ne prenosi. Izaberi kako želiš da počneš.</p>
  ${actionRow('connect','Mail','Prijava imejlom',configured?(invitationsReady?'Preuzmi povezanu kasu ili prihvati poziv.':'Otvori kasu preko veze iz imejla.'):'Prijava na mreži još nije podešena.')}
  ${actionRow('import','FileSpreadsheet','Počni od Excel tabele','Pregledaj postojeće podatke i zaštiti ih lozinkom.')}
  ${actionRow('create','Wallet','Napravi praznu kasu','Postavi dva profila i lozinku.')}
  ${actionRow('restore','FileKey2','Vrati rezervnu kopiju','Izaberi .pfa sa drugog uređaja.')}`);
function nameFields(names,currency){
  return `<div class="pair">${['a','b'].map((k,i)=>field('Član '+(i+1),input(k,names[i],`required maxlength="40" placeholder="Ime"`))).join('')}</div>
    ${field('Podrazumevana valuta',`<select name="currency">${currenciesOpts(currency)}</select>`)}`;
}
export function createFields(names=['','']){
  return nameFields(names,'RSD')+field('Ovaj uređaj koristi',`<select name="me">${opts([['a',names[0]||'Član 1'],['b',names[1]||'Član 2']],'a')}</select>`)+
    password('password',true)+field('Ponovi lozinku',input('repeat','','required type="password" autocomplete="new-password" minlength="8"'))+
    notice('Zapamti lozinku. Ona se ne šalje sa uređaja i bez nje nema vraćanja podataka.');
}
export function preferences(){
  const data=s.book.settings;
  form('Članovi i valuta','preferences',Object.entries(data.names).map(([id,name])=>
    field(editable(id)?'Moje ime':'Član · samo za pregled',input(id,name,editable(id)?'required maxlength="40"':'readonly'))).join('')+
    field('Podrazumevana valuta',`<select name="currency">${currenciesOpts(data.currency)}</select>`)+
    notice('Promena tvog imena važi za sve tvoje unose. Valuta menja početni prikaz za sve članove.'),'Sačuvaj');
}
export function chooseProfile(view){
  const id=view?s.owner:s.me;
  if(!view&&!myProfile())return signIn();
  if(!view&&s.device)return modal('Moj profil',`<p>${displayName(myProfile())} · ${esc(s.device.email)}</p>${notice(accessHint)}${actionRow('view','UsersRound','Izaberi pregled','Lični ili zajednički')}${actionRow('connect','Mail','Moj nalog','Prijava i sinhronizacija')}`);
  const list=[...(view?['both']:[]),...Object.keys(s.book.settings.names)].map(x=>`<button type="button" class="list-action" ${act(view?'select-view':'select-me',x)}>${avatar(x)}<span><b>${displayName(x)}</b><small>${x==='both'?'Svi članovi i zajednički unosi':x===myProfile()?'Moj profil':view?'Samo za pregled':'Lični profil'}</small></span>${x===id?icon('Check'):''}</button>`).join('');
  modal(view?'Izaberi pregled':'Ko koristi ovaj uređaj?',list+`<p class="hint">${view?'Promena pregleda ne menja tvoj profil.':accessHint}</p>${view?link('profile',s.device||s.book.linked?'Moj profil':'Promeni moj profil'):link('preferences','Uredi moje ime')}`);
}
export function chooseDate(y=Number(s.month.slice(0,4))){
  modal('Izaberi period',`<div class="year-line">${ibtn('year','Prethodna godina','ChevronLeft',y-1)}<b>${y}.</b>${ibtn('year','Sledeća godina','ChevronRight',y+1)}</div>
  <div class="months">${months.map((m,i)=>{const k=y+'-'+pad(i+1);return btn('go-month',m,'',k===s.month&&!s.year?'primary':'secondary',k)}).join('')}</div>
  <div class="form-actions">${btn('today','Tekući mesec','CalendarDays')}${btn('go-year','Cela '+y+'.','','primary',y)}</div>`);
}
const moneyField=x=>field('Iznos',input('amount',inputAmount(x?.amount),'required inputmode="decimal" maxlength="18" placeholder="0,00"'));
const curField=x=>field('Valuta',`<select name="currency">${currenciesOpts(x?.currency||s.currency)}</select>`);
const member=x=>{
  const me=myProfile(),current=editable(x?.owner)?x.owner:me;
  return field('Čiji je unos',`<select required name="owner">${opts([[me,s.book.settings.names[me]],['both','Zajednički']],current)}</select>`);
};
function categoryInput(type,selected){
  return `<div class="category-field">${field('Kategorija',`<select required name="category">${catOpts(type,selected)}</select>`)}${ibtn('custom','Nova kategorija','Plus')}</div>
    <div id="custom" hidden>${field('Naziv nove kategorije',input('customName','','maxlength="70" placeholder="Upiši naziv"'))}</div>`;
}
export function entryForm(x){
  const type=x?.type||(Object.hasOwn(types,s.kind)?s.kind:'expense');
  const date=x?.date||(today().startsWith(period())?today():s.month+'-01');
  form(x?'Izmeni transakciju':'Novi unos','entry',`
  ${s.demo?`<div class="demo-note">Probni prikaz · unos je privremen. ${link('start','Otvori svoju kasu')}</div>`:''}
  ${!x?btn('scan','Skeniraj račun','ReceiptText','scan-launch'):''}
  ${input('id',x?.id,'type="hidden"')}${input('rev',x?.rev,'type="hidden"')}
  <div class="type-tabs">${Object.entries(types).map(([id,n])=>`<label><input type="radio" name="type" value="${id}" ${id===type?'checked':''}><span>${n}</span></label>`).join('')}</div>
  <div class="pair amount-pair">${moneyField(x)}${curField(x)}</div>
  ${field('Naziv',input('title',x?.title,'required maxlength="120" placeholder="Npr. Nedeljna kupovina"'))}
  ${categoryInput(type,x?.category||((s.cat&&catOf(s.cat).type===type)?s.cat:type==='expense'?'food':''))}
  <div class="pair">${field('Datum',input('date',date,'type="date" required min="1900-01-01" max="2199-12-31"'))}${member(x)}</div>
  ${x?.monthly?'<p class="hint">Mesečni zbir je vezan za prvi dan meseca. Ako promeniš datum, biće prikazan kao pojedinačan unos.</p>':''}
  ${field('Opis (opciono)',`<textarea name="note" rows="2" maxlength="1500" placeholder="Dodaj napomenu">${esc(x?.note)}</textarea>`)}
  `,x?'Sačuvaj izmene':'Sačuvaj unos','wide');
}
export function detail(x){
  if(x.receipt)return receiptDetail(x);
  modal('Detalji transakcije',`<div class="focus-detail">${catTile(x.category)}<h3>${esc(x.title)}</h3>
   <strong class="${x.type==='income'?'positive':''}">${x.type==='income'?'+':'−'}${s.hide?'••••':number(x.amount)} ${x.currency}</strong></div>
  <dl>${[['Vrsta',types[x.type]],['Kategorija',esc(catOf(x.category).name)],['Profil',displayName(x.owner)],[x.monthly?'Mesec':'Datum',x.monthly?monthName(x.date):dateLabel(x.date)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  <p class="description">${esc(x.note||'Bez opisa')}</p>
  ${editable(x.owner)?`<div class="form-actions">${btn('delete','Obriši','Trash2','danger-text',x.id)}${btn('edit','Izmeni','Pencil','primary',x.id)}</div>`:
    `<div class="notice readonly">${icon('Eye',18)}<span><b>Samo za pregled</b><br>${myProfile()?'Ovu stavku može da menja samo član kome pripada.':'Za izmene se prijavi svojim imejlom.'}</span></div>`}`);
}
export function receiptGroups(row){
  return `<div class="receipt-groups">${breakdown([row],[]).map(g=>`<div>${catTile(g.id)}<span>${esc(catOf(g.id).name)}</span><b>${amt(g.amount)}</b></div>`).join('')}</div>`;
}
function receiptDetail(row){
  const r=row.receipt;
  modal('Detalji računa',`<div class="receipt-top"><div><h3>${esc(row.title)}</h3>
    <small>${dateLabel(row.date)} · ${displayName(row.owner)}${r.payment?' · '+esc(r.payment):''}</small></div>
    <strong>${amt(row.amount,true)}</strong></div>
    ${receiptGroups(row)}
    <h3 class="receipt-caption">Artikli <small>· ${r.items.length}</small></h3>
    <div class="receipt-list">${r.items.map(i=>`<div class="receipt-line"><div><b>${esc(i.name)}</b>
      <small>${esc(catOf(r.single?row.category:i.category).name)} · ${String(i.quantity).replace('.',',')} × ${amt(i.unit)}</small></div><b>${amt(i.amount)}</b></div>`).join('')}</div>
    <div class="receipt-sum">Ukupno <b>${amt(row.amount,true)}</b></div>
    ${r.number?`<p class="hint">PFR broj · ${esc(r.number)}</p>`:''}
    ${row.note?`<p class="description">${esc(row.note)}</p>`:''}
    ${editable(row.owner)?`<div class="form-actions">${btn('delete','Obriši','Trash2','danger-text',row.id)}${btn('edit','Izmeni','Pencil','primary',row.id)}</div>`:
      `<div class="notice readonly">${icon('Eye',18)} Samo za pregled</div>`}`,'wide');
}
export function planForm(p,category){
  form(p?'Izmeni plan':'Novi plan troškova','plan',`
    ${input('id',p?.id,'type="hidden"')}${input('rev',p?.rev,'type="hidden"')}
    <div class="pair amount-pair">${moneyField(p)}${curField(p)}</div>
    ${categoryInput('expense',p?.category||category||'food')}
    <div class="pair">${field('Mesec',input('month',p?.month||s.month,'required type="month" min="1900-01" max="2199-12"'))}${member(p||{owner:s.owner})}</div>
    ${!p?field('Broj meseci',`<select name="count">${opts(Array.from({length:12},(_,i)=>[String(i+1),i===0?'Samo izabrani mesec':(i+1)+(i<4?' uzastopna meseca':' uzastopnih meseci')]),'1')}</select>`):''}
    <p class="hint">Plan ne menja neto stanje. Stvarni troškovi se računaju iz transakcija.</p>`,
    'Sačuvaj plan','',p?btn('delete-plan','Obriši','','danger-text',p.id):'');
}
export function planDetail(id){
  const {rows,plans}=current(),list=plans.filter(p=>p.category===id).sort((a,b)=>a.month.localeCompare(b.month)),spent=rows.reduce((n,x)=>n+categoryAmount(x,id),0);
  modal(esc(catOf(id).name),`<p>Potrošeno ${amt(spent,true)} od planiranih ${amt(sum(list),true)}</p>${progress(spent,sum(list))}
    ${list.some(p=>editable(p.owner))?'<p class="hint">Izaberi svoj ili zajednički plan za izmenu.</p>':''}
    ${list.map(p=>editable(p.owner)?actionRow('edit-plan','CalendarDays',monthName(p.month)+' · '+displayName(p.owner),amt(p.amount,true),p.id):
      `<div class="list-action readonly">${tile('Eye','#657386')}<span><b>${monthName(p.month)} · ${displayName(p.owner)}</b><small>${amt(p.amount,true)} · Samo za pregled</small></span></div>`).join('')}
    <div class="form-actions">${btn('drill','Transakcije','','secondary',id)}${btn('plan','Dodaj plan','Plus','primary',id)}</div>`);
}
export function metricDetails(id){
  const d=totals(current().rows);
  if(id!=='net')return;
  modal('Neto stanje',`<p>Koliko ostaje na raspolaganju za izabrani period.</p><dl>
    ${[['Prihodi',d.income],['Troškovi',-d.expense],['Štednja',-d.saving],['Ulaganja',-d.investment],['Otplata duga',-d.debt],['Neto stanje',d.net]].map(([label,n])=>`<div><dt>${label}</dt><dd>${amt(n,true)}</dd></div>`).join('')}</dl>${link('page','Detaljan izveštaj','reports')}`);
}
export function importForm(){
  form('Uvoz tabele','import',`<p>Podaci se obrađuju na ovom uređaju. Pre čuvanja videćeš pregled i moguća ponavljanja.${s.demo?'':' Uvoze se samo tvoje i zajedničke stavke.'}</p>
    ${field('Tabela',input('file','','type="file" required accept=".xlsx,.csv,.tsv"'))}
    ${field('Godina za mesečne listove',input('year',new Date().getFullYear(),'type="number" min="1900" max="2199" required'))}
    ${notice('Za mesečne Excel listove uzimam iznos iz Actual, a kada je prazan, Budget računam kao ostvareni zajednički trošak. Zbirni redovi se preskaču.')}
    ${s.demo?'<p class="hint">Za prvu kasu izaberi Excel sa mesečnim listovima. CSV se može dodati u već otvorenu kasu.</p>':'<p class="hint">CSV kolone · Datum, Vrsta, Naziv, Kategorija, Iznos, Valuta, Profil, Opis.</p>'}`,
    'Pregledaj podatke');
}
export function importPreview(data,report,reverse){
  const {ready,skip,conflicts}=report;
  const groups=[...new Set(ready.map(x=>x.currency))];
  const names=data.names;
  const preview=`<div class="notice"><b>Broj novih stavki · ${ready.length}</b> · Preskočeno ${skip.length} · Preklapanja ${conflicts.length}</div>
    ${report.restricted?.length?`<p class="hint">Stavke drugog člana neće biti uvezene · ${report.restricted.length}</p>`:''}
    ${groups.map(c=>{const t=totals(ready.filter(r=>r.currency===c));return `<dl>${[['Prihodi',t.income],['Troškovi',t.expense],['Štednja i ulaganja',t.saved],['Otplata duga',t.debt],['Neto stanje',t.net]].map(([label,n])=>`<div><dt>${label}</dt><dd>${number(n)} ${c}</dd></div>`).join('')}</dl>`}).join('')}
    ${data.warnings.map(w=>`<p class="hint">${esc(w)}</p>`).join('')}
    ${conflicts.length?`<p class="notice warn">Iznosi koji se preklapaju sa starim unosom neće biti upisani.</p>`:''}
    ${[['Pogledaj nove stavke',ready],['Za proveru',conflicts],['Preskočene stavke',skip]].map(([text,arr])=>arr.length?`<details><summary>${text} (${arr.length})</summary><div class="preview-scroll">${arr.map(r=>`<p>${r.date.slice(0,7)} · ${esc(r.title)} · ${number(r.amount)} ${r.currency}</p>`).join('')}</div></details>`:'').join('')}
    ${s.demo?`<p class="hint">Izaberi svoj profil. Obeleženi unosi pripadaju odgovarajućem članu. Troškovi i ostale stavke bez imena su zajednički.</p><h3>Zaštiti svoju kasu</h3>${createFields(names)}`:field('Raspored profila',`<select name="reverse">${opts([['no',names[0]+' → '+s.book.settings.names.a+', '+names[1]+' → '+s.book.settings.names.b],['yes',names[0]+' → '+s.book.settings.names.b+', '+names[1]+' → '+s.book.settings.names.a]],reverse?'yes':'no')}</select>`)}`;
  if(ready.length)form('Pregled uvoza · '+esc(data.year),'apply-import',preview,s.demo?'Napravi kasu i uvezi':'Uvezi stavke','wide');
  else modal('Nema novih stavki',preview+`<div class="form-actions">${btn('close','U redu','','primary')}</div>`);
}
export function restoreForm(){
  form('Vrati rezervnu kopiju','restore',field('Datoteka .pfa',input('file','','type="file" required accept=".pfa"'))+password()+notice('Podržane su zaštićene kopije ove verzije Mirne kase. Različite kase se ne prepisuju.'),'Proveri kopiju');
}
const address=(value='',label='Tvoj imejl',autofill=true)=>field(label,input('email',value,
  `type="email" inputmode="email" autocapitalize="none" spellcheck="false" maxlength="254" autocomplete="${autofill?'email':'off'}" required`));
export function connectForm(){
  if(!configured){
    return modal('Prijava imejlom',`<p>Prijava i slanje poziva još nisu uključeni. Potrebno je povezati Supabase i podesiti slanje poruka.</p>
      ${notice('Kasa radi na ovom uređaju. Za prenos na drugi uređaj možeš koristiti šifrovanu kopiju .pfa.')}
      <div class="form-actions">${btn('close','U redu')}${s.demo?btn('start','Otvori svoju kasu','Wallet','primary'):btn('first-backup','Preuzmi kopiju','Download','primary')}</div>`);
  }
  if(!s.device)return signIn();
  modal('Moj nalog',`<div class="identity">${avatar(s.me)}<div><b>${esc(s.device.email)}</b><small>${s.device.role==='owner'?'Vlasnik':'Član'} · ${displayName(s.me)}</small></div></div>
    <p>${esc(s.syncText||'Nalog je povezan.')}</p><p class="hint">Provera na svakih 15 sekundi dok je kasa otvorena na ekranu.</p>
    ${s.device.role==='owner'?actionRow('members','UsersRound','Članovi i pozivi','Pošalji ili povuci poziv, upravljaj pristupom.') : ''}
    ${actionRow('sync','RefreshCw','Uskladi sada','Proveri ima li novih unosa.')}
    ${actionRow('sign-in','Mail','Ponovi prijavu','Zatraži novu poruku za ovaj nalog.')}
    ${actionRow('disconnect','CloudOff','Odjavi se','Lokalna kopija ostaje na uređaju.')}`);
}
export function signIn(email=s.device?.email||''){
  if(!configured)return connectForm();
  if(!invitationsReady)return form('Prijava imejlom','sign-in',`<p>Za prvu prijavu koristi imejl vlasnika Supabase naloga. U poruci ćeš dobiti vezu za prijavu.</p>
    ${address(email)}
    ${notice('Veza za prijavu je lična. Otvori je na uređaju na kojem želiš da koristiš kasu.')}
    <p class="hint">Lozinku kase unosiš samo u Mirnoj kasi. Slanje porodičnih poziva još nije uključeno.</p>`,'Pošalji vezu');
  form('Prijava imejlom','sign-in',`<p>Unesi svoj imejl. Ako prvi put pristupaš kao član, koristi adresu na koju je stigao poziv.</p>
    ${address(email)}
    ${link('enter-code','Već imam kod iz poruke')}
    <p class="hint">Kod važi 10 minuta. Unesi ga samo u Mirnoj kasi.</p>`,'Pošalji kod');
}
export function linkSent(email){
  modal('Proveri imejl',`<p>Zahtev je prihvaćen za <b>${esc(email)}</b>. Otvori najnoviju poruku od Supabase-a i izaberi dugme za potvrdu adrese ili prijavu.</p>
    ${notice('Ako se otvori drugi pregledač, možeš da vratiš poslednju .pfa kopiju. Nemoj ponovo uvoziti tabelu.')}
    <p class="hint">Ako nema poruke, proveri neželjenu poštu. Broj poruka je ograničen.</p>
    <div class="form-actions">${btn('close','U redu','','primary')}</div>`);
}
export function verifyForm(email='',fromInvite=false){
  if(!configured)return connectForm();
  form(fromInvite?'Poziv za Mirnu kasu':'Potvrdi prijavu','verify',`<p>${fromInvite?'Unesi adresu na koju je stigao kod. U sledećem koraku možeš da povežeš kasu ili prihvatiš poziv.':'Proveri adresu i upiši jednokratni kod iz najnovije poruke.'}</p>
    ${address(email)}
    ${field('Kod iz poruke',input('otp','','type="text" inputmode="numeric" minlength="6" maxlength="10" pattern="[0-9]{6,10}" required autocomplete="one-time-code"'))}
    <p class="hint">Kod važi 10 minuta. Ako u poruci dobiješ samo vezu za prijavu, otvori je na ovom uređaju.</p>
    ${link('sign-in','Zatraži novi kod')}`,'Potvrdi kod');
}
const formatDate=value=>new Date(value).toLocaleDateString('sr-Latn',{day:'2-digit',month:'2-digit',year:'numeric'});
export function acceptForm(session){
  form('Prihvati poziv','accept-invite',`<p>Poziv za <b>${esc(session.email)}</b> važi do ${formatDate(session.deadline)}</p>
    ${notice(accessHint+' Za otključavanje će ti trebati lozinka kase. Zatraži je od vlasnika uživo.')}
    <p class="hint">Prihvati samo ako očekuješ ovaj poziv.</p>`,'Prihvati poziv');
}
export function firstConnection(session){
  form('Poveži svoju kasu','first-connection',`<p>${esc(session.email)} će biti vlasnik ove kase. Proveri svoj profil pre povezivanja.</p>
    ${field('Moj profil',`<select name="me">${opts(Object.entries(s.book.settings.names),s.me)}</select>`)}
    ${notice('Na server će biti poslata šifrovana kopija kase. Posle povezivanja možeš da pozoveš druge članove.')}`,'Poveži kasu');
}
export function extraProfile(thenInvite=false){
  form('Dodaj profil','add-profile',input('invite',thenInvite?'yes':'no','type="hidden"')+
    field('Ime člana',input('name','','required maxlength="40"'))+
    notice('Profil služi za razvrstavanje unosa. Pristup kasi se dodeljuje posebno, preko poziva.'),'Dodaj profil');
}
export function invitationSetup(){
  if(configured&&!invitationsReady)return modal('Pozovi člana',`<p>Trenutno je dostupna prijava vlasnika. Za poruke članu porodice treba povezati zaseban servis za slanje imejlova.</p>
    ${notice('Već možeš da unosiš svoje i zajedničke stavke. Dodavanje profila neće poslati poziv.')}
    <div class="form-actions">${btn('close','U redu')}${s.book&&!s.demo?btn('add-profile','Dodaj profil','Plus','primary'):''}</div>`);
  modal('Pozovi člana',`<p>Vlasnik može da pozove člana na njegov imejl. Poziv važi sedam dana i daje pristup svim unosima u kasi.</p>
    ${notice(configured?'Prvo se prijavi kao vlasnik i poveži kasu.':'Za slanje poziva potrebno je uključiti prijavu imejlom i povezati servis za slanje poruka.')}
    ${!s.demo&&s.book?actionRow('add-profile','UserRoundPlus','Dodaj profil','Možeš već sada voditi odvojene unose bez slanja poziva.'):''}
    <div class="form-actions">${btn('close','Zatvori')}${configured?btn('connect','Prijava imejlom','Mail','primary'):''}</div>`);
}
const memberStatus=m=>m.status==='active'?'Aktivan član':m.status==='expired'?'Poziv je istekao':'Čeka prihvatanje do '+formatDate(m.expires);
export function memberList(list){
  modal('Članovi i pozivi',`<div class="identity">${avatar(s.me)}<div><b>${displayName(s.me)} · Vlasnik</b><small>${esc(s.device.email)}</small></div></div>
    ${list.length?list.map(m=>actionRow('manage-member',m.status==='active'?'UserRound':'Mail',
      displayName(m.profile)||'Profil člana',esc(m.email)+'<br>'+memberStatus(m),m.id)).join(''):'<p>Još nema pozvanih članova.</p>'}
    ${err()}<div class="form-actions">${btn('invite','Pozovi člana','UserRoundPlus','primary')}</div>`);
}
export function inviteForm(list,selected){
  const free=Object.entries(s.book.settings.names).filter(([id])=>id!==s.device.profile&&!list.some(m=>m.profile===id&&m.status!=='expired'));
  if(!free.length)return modal('Pozovi člana',`<p>Svi profili su zauzeti. Dodaj novi ili proveri već poslate pozive.</p>${err()}<div class="form-actions">${btn('members','Članovi i pozivi')}${btn('add-profile','Dodaj profil','Plus','primary','invite')}</div>`);
  form('Pozovi člana','invite',`${address('','Imejl novog člana',false)}
    ${field('Profil u kasi',`<select name="profile" required>${opts(free,selected)}</select>`)}
    ${link('add-profile','Dodaj novi profil','invite')}
    ${notice('Poziv važi sedam dana. '+accessHint+' Lozinka kase se ne šalje imejlom.')}
    ${link('members','Članovi i pozivi')}`,'Pošalji poziv');
}
export function manageMember(m){
  const active=m.status==='active';
  modal(displayName(m.profile)||'Profil člana',`<p>${esc(m.email)}<br>${memberStatus(m)}</p>${err()}
    ${active?'':actionRow('resend','Mail','Pošalji novi poziv','Prethodni poziv će biti zamenjen.',m.id)}
    ${actionRow('remove-access','CloudOff',active?'Ukini pristup':'Povuci poziv',active?'Zaustavi buduću sinhronizaciju.':'Ovaj poziv više neće važiti.',m.id)}
    <div class="form-actions">${btn('members','Nazad')}</div>`);
}
export function revokeForm(m){
  const active=m.status==='active',title=active?'Ukini pristup':'Povuci poziv';
  form(title+'?','revoke',input('id',m.id,'type="hidden"')+`<p>${esc(m.email)}</p>`+
    notice(active?'Prestaće razmena budućih izmena. Već preuzete kopije ostaju kod člana. Profil i njegovi unosi ostaju u kasi.':'Prekidamo važenje ovog poziva. Profil i unosi ostaju u kasi.'),title,'destructive');
}
export function invitationSent(entry){
  modal('Poziv je poslat',`<p>Poruka za <b>${esc(entry.email)}</b> predata je na slanje. Poziv važi do ${formatDate(entry.expires)}</p>${notice('Lozinku kase podeli uživo. Kod važi 10 minuta. Član može da zatraži novi kod bez novog poziva.')}
    <div class="form-actions">${btn('members','Članovi i pozivi')}${btn('close','U redu','','primary')}</div>`);
}

export function productHistory(p){
  if(!p)throw Error('Artikal više nije u ovom pregledu.');
  const low=p.cheapest;
  modal('Istorija cena',`<div class="receipt-top"><div><h3>${esc(p.name)}</h3><small>Ukupna potrošnja · ${p.count} kupovina</small></div>
    <strong>${amt(p.amount,true)}</strong></div>
    <div class="receipt-sum"><div>Najniža cena<br><small>${esc(low.shop)} · ${dateLabel(low.date)}</small></div><b>${amt(low.unit,true)}</b></div>
    <p class="hint">Prikazane su jedinične cene. ${p.key.startsWith('gtin:')?'Artikli su povezani po bar-kodu.':'Artikli su povezani po nazivu. Proveri da li je pakovanje isto.'} Izaberi kupovinu za ceo račun.</p>
    ${p.history.map(x=>`<button class="product-row" type="button" ${act('detail',x.id)}>
      <span><b>${esc(x.shop)}</b><small>${dateLabel(x.date)} · Količina ${String(x.quantity).replace('.',',')}</small></span>
      <b>${amt(x.unit,true)}</b>${icon('ChevronRight',16)}</button>`).join('')}`,'wide');
}
