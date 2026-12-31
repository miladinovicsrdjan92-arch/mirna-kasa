import {active,types,allCategories,months,monthName,esc,scope,totals,breakdown,series,shift,number,colors,sum,monthKey,pad} from './core.js';
import {state as s,myProfile,editable,accessHint,period,nameOf,displayName,catOf,amt,dateLabel,act,btn,ibtn,link,opts,ownerOpts,typeOpts,catOpts,currenciesOpts,avatar,catTile,tile,brand,nav,navTitle,empty,welcomeArt} from './ui.js';
import {icon} from './icons.js';
import {donut,lineChart} from './charts.js';
import {configured,invitationsReady} from './sync.js';
import {allocations,categoryAmount} from './core.js';
import {receiptStats,productName} from './receipts.js';

export const current=()=>scope(s.book,period(),s.owner,s.currency);
const status=()=>s.demo?'Probni prikaz':s.syncing?'Usklađivanje…':s.syncBad?'Proveri vezu':s.device?'Povezano':'Samo ovaj uređaj';
const navItem=([id,name,ico])=>`<button type="button" ${act(id==='more'?'more':'page',id)} class="nav-item ${s.page===id||id==='more'&&['reports','settings','categories'].includes(s.page)?'active':''}" ${s.page===id?'aria-current="page"':''}>${icon(ico,20)}${name}</button>`;
function sidebar(){
  return `<aside id="sidebar">
  <button type="button" class="brand-link" ${act('page','home')}>${brand()}</button>
  <nav>${nav.slice(0,4).map(navItem).join('')}<hr>${nav.slice(4).map(navItem).join('')}</nav>
  <div class="side-bottom">
    <div class="side-card">
      <strong>${s.demo?'Ovo je primer':s.device?'Zajednička kasa':'Lokalna kasa'}</strong>
      <p>${s.demo?'Istraži aplikaciju sa probnim podacima.':s.device?'Čuvaj i svoju rezervnu kopiju.':'Sačuvaj rezervnu kopiju svojih podataka.'}</p>
      ${s.demo?link('start','Otvori svoju kasu'):link('export','Izvezi kopiju')}
      ${welcomeArt()}
    </div>
    <div class="account-bar"><button type="button" class="account" ${act('profile')}>${avatar(myProfile()||'both')}<span><b>${myProfile()?displayName(myProfile()):'Odjavljen nalog'}</b><small>${status()}</small></span></button>
      ${s.demo?ibtn('profile','Izaberi moj profil','ChevronsUpDown'):ibtn('lock','Zaključaj kasu','LockKeyhole')}</div>
  </div></aside>`;
}
function mobileNav(){
  return `<nav class="mobile-bar">${navItem(nav[0])}${navItem(nav[1])}<button class="fab" aria-label="Novi unos" ${act('new')}>${icon('Plus',26)}</button>${navItem(['plans','Plan','CalendarDays'])}${navItem(['more','Više','Menu'])}</nav>`;
}
function toolbar(){
  return `<div class="toolbar">
    <div class="period"><button ${act('choose-date')} class="period-label">${icon('CalendarDays',18)}${s.year?period()+'.':monthName(s.month)}${icon('ChevronDown',16)}</button>
      ${ibtn('prev','Prethodni period','ChevronLeft')}${ibtn('next','Sledeći period','ChevronRight')}</div>
    <div class="seg"><button class="${!s.year?'on':''}" ${act('mode','m')}>Mesečno</button><button class="${s.year?'on':''}" ${act('mode','y')}>Godišnje</button></div>
    <div class="view-options">
      ${ibtn('hide',s.hide?'Prikaži iznose':'Sakrij iznose',s.hide?'EyeOff':'Eye')}
      <label class="currency"><select aria-label="Valuta prikaza" data-select="currency">${currenciesOpts(s.currency)}</select>${icon('ChevronDown',15)}</label>
    </div>
  </div>`;
}
function header(){
  const controls= !['settings','categories'].includes(s.page);
  return `<header>
    <div class="heading"><h1>${navTitle()}</h1>${s.demo?`<button class="demo-tag" ${act('start')}>Primer</button>`:''}</div>
    <button type="button" class="mobile-logo" ${act('page','home')}>${brand()}</button>
    <div class="actions">${s.demo?btn('connect','Prijava','Mail','login-action'):''}<button type="button" class="switcher" ${act('view')}>${avatar(s.owner)}<span>${displayName(s.owner)}</span>${icon('ChevronDown',16)}</button>
    ${myProfile()?btn('scan','Skeniraj račun','ReceiptText','scan-launch'):''}
    ${btn('new','Novi unos','Plus','primary top-add')}
    ${s.demo?btn('start','Primer','','demo-tag mobile'):ibtn('lock','Zaključaj kasu','LockKeyhole','','icon-btn mobile')}</div>
    </header>${controls?toolbar():''}
    ${!myProfile()?`<button class="notice" ${act('connect')}>${icon('Eye',18)} Samo za pregled · Prijavi se za izmene ${icon('ChevronRight',16)}</button>`:
      controls&&s.owner!=='both'&&!editable(s.owner)?`<div class="notice readonly">${icon('Eye',18)}<span>${displayName(s.owner)} · Samo za pregled. Novi unos može biti tvoj ili zajednički.</span></div>`:''}
    ${s.syncBad&&s.page!=='settings'?`<button class="notice warn" ${act('page','settings')}>${icon('CloudOff',18)} ${esc(s.syncText)} ${icon('ChevronRight',16)}</button>`:''}`;
}
const metrics=[
  ['net','Neto stanje','Wallet','#fff'],
  ['income','Prihodi','ArrowDownLeft','#009976'],
  ['expense','Troškovi','ArrowUpRight','#f17754'],
  ['saved','Štednja i ulaganja','PiggyBank','#8870dc']
];
function summary(rows){
  const prev=scope(s.book,s.year?String(Number(period())-1):shift(period(),-1),s.owner,s.currency).rows;
  const before=totals(prev),now=totals(rows);
  return `<div class="metrics">${metrics.map(([id,label,ic,color],i)=>{
    const diff=now[id]-before[id],good=id==='expense'?diff<0:diff>0;
    const pct=Math.abs(diff/before[id]*100);
    const trend=before[id]?`<span class="trend ${diff===0?'same':good?'good':'bad'}">${diff!==0?icon(diff>0?'TrendingUp':'TrendingDown',14):''}${s.hide?'••':pct>999?'>999':pct.toFixed(1).replace('.',',').replace(',0','')}%</span> <span class="compared">${s.year?'prema '+(Number(period())-1)+'.':'prema '+months[Number(shift(period(),-1).slice(5))-1].slice(0,3).toLowerCase()+'.'}</span>`:`<span class="compared">${s.year?'Ove godine':'Ovog meseca'}</span>`;
    return `<button type="button" class="metric ${id}" ${act('metric',id)}>
      ${!i?`<svg class="waves" viewBox="0 0 260 150" preserveAspectRatio="none" aria-hidden="true">${Array.from({length:20},(_,j)=>`<path d="M-15 ${95+j*4} Q120 ${227+j*1.1} 177 ${130-j*1.7} T287 ${55-j*3.9}" fill="none" stroke="#86e5c1" stroke-opacity="${.09+j*.009}" stroke-width=".85"/>`).join('')}</svg>`:''}
      <span class="metric-label">${tile(ic,color,19)}${label}</span>
      <strong class="${number(now[id]).length>=10?'smaller':''}">${amt(now[id],true)}</strong>
      <span class="metric-footer" title="Poređenje sa prethodnim periodom">${trend}</span></button>`;
  }).join('')}</div>`;
}
export function filteredRows(rows){
  const query=productName(s.query);
  return rows.filter(x=>{
    if(s.kind&&s.kind!==x.type&&!(s.kind==='saved'&&['saving','investment'].includes(x.type)))return false;
    if(s.filterOwner&&x.owner!==s.filterOwner)return false;
    const parts=allocations(x);
    if(s.cat&&!parts.some(i=>i.category===s.cat))return false;
    if(!query)return true;
    const labels=[...new Set(parts.map(i=>i.category))].flatMap(id=>[catOf(id).name,catOf(id).en]);
    return productName([x.title,x.note,...labels,x.date,number(x.amount),x.receipt?.number,...(x.receipt?.items.map(i=>i.name)||[])].join(' ')).includes(query);
  });
}
export function rowView(x){
  const category=s.cat||x.category,c=catOf(category);
  const split=x.receipt&&new Set(allocations(x).map(i=>i.category)).size>1;
  const label=x.receipt?`Račun · ${split&&!s.cat?'Više kategorija':c.name} · Artikli (${x.receipt.items.length})`:c.name;
  const amount=s.cat&&x.receipt?categoryAmount(x,category):x.amount;
  return `<button type="button" ${act('detail',x.id)} class="transaction">
    ${x.receipt?tile('ReceiptText','#008466'):catTile(category)}
    <span class="tx-label"><b>${esc(x.title)}</b><small>${esc(label)}${s.page==='entries'&&x.note?' · '+esc(x.note):''}</small></span>
    <span class="tx-owner" aria-label="${displayName(x.owner)}">${avatar(x.owner)}<span>${displayName(x.owner)}</span></span>
    <span class="tx-date" ${x.monthly?'title="Mesečni iznos bez preciznog datuma"':''}>${x.monthly?months[+x.date.slice(5,7)-1].slice(0,3)+'. '+x.date.slice(0,4)+'.':dateLabel(x.date)}</span>
    <strong class="tx-amount ${x.type}">${s.hide?'':x.type==='income'?'+':'−'}${amt(amount,true)}</strong>
    </button>`;
}
export function rowsList(rows,home=false){
  if(!rows.length)return empty('ArrowLeftRight','Nema transakcija',!home&&(s.cat||s.query||s.kind||s.filterOwner)?'Promeni pretragu ili ukloni filtere.':'Proveri izabrani period i valutu ili dodaj novi unos.',!home&&(s.cat||s.query||s.kind||s.filterOwner)?btn('clear','Ukloni filtere'):btn('new','Novi unos','Plus'));
  return `<div class="tx-list">${rows.slice(0,home?5:s.limit).map(rowView).join('')}</div>${!home&&rows.length>s.limit?btn('more-rows','Prikaži još','','secondary center'):''}`;
}
function entries(rows){
  const found=filteredRows(rows);
  return `<section class="panel all-entries">
    <div class="filters">
      <label class="search">${icon('Search',18)}<input id="query" type="search" placeholder="Pretraži transakcije" aria-label="Pretraži transakcije" value="${esc(s.query)}"></label>
      <select data-select="kind" aria-label="Vrsta unosa"><option value="">Sve vrste</option>${typeOpts(s.kind)}${opts([['saved','Štednja i ulaganja']],s.kind)}</select>
      <select data-select="cat" aria-label="Kategorija"><option value="">Sve kategorije</option>${opts(allCategories(s.book).map(c=>[c.id,c.name]),s.cat)}</select>
      ${s.owner==='both'?`<select data-select="filterOwner" aria-label="Čiji je unos"><option value="">Svi unosi</option>${ownerOpts(s.filterOwner,'Samo zajednički')}</select>`:''}
      ${ibtn('clear','Očisti filtere','ListFilter')}
    </div><div class="count-line"><span id="row-count">Broj unosa · ${found.length}</span>${link('clear','Očisti filtere')}</div>
    ${s.cat?'<p class="hint">Kod podeljenih računa vidiš samo iznos izabrane kategorije. Otvori račun za sve artikle.</p>':''}<div id="rows">${rowsList(found)}</div>
  </section>`;
}
export const progress=(actual,budget,cl='#13ac86')=>`<div class="bar"><span style="width:${budget?Math.min(100,actual/budget*100):0}%;background:${actual>budget?'#ee795d':cl}"></span></div>`;
function budgetPanel(groups,small=false){
  const planned=groups.filter(x=>x.planned>0);
  const total=planned.reduce((n,x)=>x.planned+n,0),actual=sum(groups);
  const list=small?planned.slice(0,4):groups;
  return `<section class="panel budget">
    <div class="panel-title"><h2>${small?'Plan troškova':'Planirano i potrošeno'}</h2>${small?link('page','Vidi plan','plans'):btn('plan','Novi plan','Plus','primary')}</div>
    ${!small?`<div class="budget-stats"><div>Planirano<strong>${amt(total,true)}</strong></div><div>Potrošeno<strong>${amt(actual,true)}</strong></div><div>${total<actual?'Prekoračenje':'Preostalo'}<strong class="${actual>total?'negative':'positive'}">${amt(Math.abs(total-actual),true)}</strong></div></div>${progress(actual,total)}<p class="hint">Uključeni su i troškovi za koje nema plana. Izaberi kategoriju za detalje po mesecima i članovima.</p>`:''}
    ${list.length?`<div class="plan-list">${list.map((x,i)=>`<button type="button" class="plan-row" ${act('plan-detail',x.id)}>
      <span class="row-top"><b>${esc(catOf(x.id).name)}</b><span>${amt(x.amount)} <em>${x.planned?' / ':''}${x.planned?amt(x.planned):'bez plana'}</em></span></span>
      ${progress(x.amount,x.planned,colors[i%colors.length])}
      ${!small&&x.planned?`<span class="hint ${x.amount>x.planned?'negative':''}">${x.amount>x.planned?'Preko plana':'Preostalo'} ${amt(Math.abs(x.planned-x.amount),true)}</span>`:''}</button>`).join('')}</div>`:empty('Target','Nema planiranih iznosa','Odredi koliko želiš da potrošiš ovog meseca.',small?btn('plan','Dodaj plan','Plus'):'')}
  </section>`;
}
export function productList(products,query='',limit=6){
  const search=productName(query);
  const matches=products.filter(p=>!search||productName(p.name+' '+p.key).includes(search));
  if(!matches.length)return '<p class="hint">Nema takvog artikla u izabranom periodu.</p>';
  return matches.slice(0,limit).map(p=>{
    const latest=p.history[0],diff=latest.unit-p.previous;
    const change=!s.hide&&diff&&p.previous>0?`<span class="${diff>0?'negative':'positive'}">${diff>0?'+':''}${(100*diff/p.previous).toFixed(1).replace('.',',')}%</span>`:'';
    return `<button type="button" class="product-row" ${act('product',p.key)}>
      <span><b>${esc(p.name)}</b><small>Poslednja cena · ${amt(latest.unit)} ${change}</small></span>
      <span><b>${amt(p.amount,true)}</b><small>Kupovine · ${p.count}</small></span>${icon('ChevronRight',16)}</button>`;
  }).join('')+(matches.length>limit?btn('products-more','Prikaži sve artikle','','secondary center'):'');
}
function productReport(rows){
  const stats=receiptStats(rows);
  if(!stats.count)return '';
  return `<section class="panel product-panel">
    <div class="panel-title"><h2>Artikli i cene</h2>${tile('ShoppingBasket','#07846c')}</div>
    <p class="hint">Samo računi sa artiklima · ${stats.count} · ${amt(stats.amount,true)}</p>
    <details><summary>Potrošnja po prodavnicama</summary>${stats.shops.map(x=>`<div class="receipt-line"><div><b>${esc(x.name)}</b><small>Kupovine · ${x.count}</small></div><b>${amt(x.amount,true)}</b></div>`).join('')}</details>
    <label class="search">${icon('Search',18)}<input id="product-query" type="search" aria-label="Pretraži artikle" placeholder="Pretraži artikle"></label>
    <div id="products">${productList(stats.products)}</div>
    <p class="hint">Desno je ukupna potrošnja. Dodirni artikal za cene po prodavnicama i datumima. Poređenje je sa prethodnim danom kupovine u ovom periodu.</p>
  </section>`;
}
function reports(rows,plans){
  const unknown=s.year?[]:rows.filter(x=>x.monthly);
  const data=series(s.year?rows:rows.filter(x=>!x.monthly),period()), t=totals(rows);
  const line=(label,t,planned)=>`<tr><th>${label}</th>${[t.income,t.expense,t.saving,t.investment,t.debt,t.net,...(s.year?[planned]:[])].map(n=>`<td>${amt(n)}</td>`).join('')}</tr>`;
  return `<div class="grid charts">${lineChart(rows)}${donut(breakdown(rows,plans))}</div>
    ${productReport(rows)}
    <section class="panel report">
      <div class="panel-title"><h2>${s.year?'Po mesecima':'Po danima'} · ${s.currency}</h2>${ibtn('metric','Kako se računa saldo','Info','net')}</div>
      <div class="scroll"><table><thead><tr><th>${s.year?'Mesec':'Dan'}</th><th>Prihodi</th><th>Troškovi</th><th>Štednja</th><th>Ulaganja</th><th>Otplata duga</th><th>Neto</th>${s.year?'<th>Plan troškova</th>':''}</tr></thead>
      <tbody>${unknown.length?line('Bez dana',totals(unknown)):''}${data.map((d,i)=>line(s.year?`<button class="link" ${act('go-month',period()+'-'+pad(i+1))}>${months[i]}</button>`:i+1+'.',d,sum(plans.filter(p=>p.month.endsWith('-'+pad(i+1)))))).join('')}</tbody>
      <tfoot>${line('Ukupno',t,sum(plans))}</tfoot></table></div>
      ${!s.year?`<p class="hint">Plan troškova za mesec · ${amt(sum(plans),true)}</p>`:''}
    </section>`;
}
function categoryPage(){
  return `<section class="panel manager"><div class="panel-title"><select data-select="categoryType" aria-label="Vrsta kategorije">${typeOpts(s.categoryType)}</select>${btn('category','Dodaj kategoriju','Plus','primary')}</div>
    <div class="category-grid">${allCategories(s.book).filter(x=>x.type===s.categoryType).map(c=>`<button type="button" ${act('drill',c.id)} class="list-action">${catTile(c.id)}<span><b>${esc(c.name)}</b><small>${esc(c.en||'Moja kategorija')}</small></span>${icon('ChevronRight',16)}</button>`).join('')}</div></section>`;
}
export const actionRow=(action,ic,title,body,id='')=>`<button type="button" class="list-action" ${act(action,id)}>${tile(ic,'#07846c')}<span><b>${title}</b><small>${body}</small></span>${icon('ChevronRight',18)}</button>`;
function settings(){
  return `<div class="grid settings-grid">
    <section class="panel"><h2>Moja kasa</h2>
    ${s.demo?actionRow('start','Wallet','Otvori svoju kasu','Ovaj primer je privremen. U njemu nema tvojih podataka.') : ''}
    ${actionRow('profile','UserRound','Moj profil na ovom uređaju',myProfile()?displayName(myProfile()):'Prijavi se za izmene')}
    ${actionRow('preferences','UsersRound','Članovi i valuta',Object.keys(s.book.settings.names).map(displayName).join(', ')+' · '+s.book.settings.currency)}
    ${!s.demo&&myProfile()&&(!s.device||s.device.role==='owner')?actionRow('add-profile','UserRoundPlus','Dodaj profil','Za dodatnog člana ili odvojenu evidenciju.'):''}
    ${actionRow('page','Tags','Kategorije','Dodaj svoju kategoriju ili pregledaj unose.','categories')}
    ${!s.demo?actionRow('lock','LockKeyhole','Zaključaj kasu','Automatski se zaključava posle 10 minuta neaktivnosti.') : ''}
    </section>
    <section class="panel"><h2>Podaci i uređaji</h2>
    ${actionRow('connect',s.device?'CloudCheck':'Mail',s.device?'Moj nalog i sinhronizacija':'Prijava imejlom',s.device?esc(s.device.email)+' · '+esc(s.syncText||'Povezano'):(configured?(invitationsReady?'Zatraži kod ili prihvati poziv.':'Zatraži vezu za prijavu vlasnika.'):'Prijava na mreži još nije podešena.'))}
    ${myProfile()&&(!s.device||s.device.role==='owner')?actionRow('invite','UserRoundPlus','Pozovi člana',!invitationsReady?'Slanje poziva još nije uključeno.':s.device?'Pošalji poziv na imejl adresu.':'Dostupno vlasniku povezane kase.'):''}
    ${s.device?.role==='owner'?actionRow('members','UsersRound','Članovi i pozivi','Pregledaj, ponovi ili povuci poziv i upravljaj pristupom.'):''}
    ${actionRow('import','FileSpreadsheet','Uvezi tabelu','Excel ili CSV · pregled pre upisa')}
    ${actionRow('export','Download','Izvezi rezervnu kopiju','Zaštićena datoteka .pfa')}
    ${actionRow('restore','Upload','Uvezi rezervnu kopiju','Proveri kopiju pre spajanja.')}
    </section>
    <section class="panel help"><h2>Kako radi Mirna kasa</h2>
    <p>U ličnom pregledu vidiš samo unose odabranog člana. Zajednički pregled prikazuje pojedinačne i zajedničke unose, svaki samo jednom. ${accessHint} Samo vlasnik upravlja pozivima.</p>
    <p>Neto stanje je iznos posle troškova, štednje, ulaganja i otplata dugova. Valute se vode zasebno. Promena valute prikaza ne preračunava iznose.</p>
    <p>Lozinka kase ostaje na uređaju dok radiš. Sačuvaj je na sigurnom jer bez nje ne možeš da vratiš kopiju. Pre brisanja podataka pregledača ili promene uređaja izvezi .pfa.</p>
    </section></div>`;
}
export function pageView(){
  const {rows,plans}=current(),groups=breakdown(rows,plans);
  let main;
  switch(s.page){
    case 'entries': main=entries(rows);break;
    case 'plans': main=budgetPanel(groups);break;
    case 'reports': main=reports(rows,plans);break;
    case 'categories': main=categoryPage();break;
    case 'settings': main=settings();break;
    default:main=summary(rows)+(myProfile()?btn('scan','Skeniraj račun','ReceiptText','scan-launch'):'')+`<div class="grid charts">${lineChart(rows)}${donut(groups)}</div>
      <div class="grid bottom"><section class="panel recent"><div class="panel-title"><h2>Poslednje transakcije</h2>${link('page','Vidi sve','entries')}</div>${rowsList(rows,true)}</section>${budgetPanel(groups,true)}</div>`;
  }
  return `<div class="layout">${sidebar()}<main><div class="main-inner">${header()}<div class="mobile-title"><h1>${navTitle()}</h1></div>${main}
    ${s.demo?`<div class="mobile-demo">Probni podaci · izmene su privremene ${link('start','Otvori svoju kasu')}</div>`:''}
    </div></main>${mobileNav()}</div>`;
}
