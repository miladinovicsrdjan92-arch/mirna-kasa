import {monthKey,months,number,esc,types,currencies,allCategories,colors,editor,canEdit} from './core.js';
import {icon} from './icons.js';
export const state={
  book:null, demo:false, keys:null, device:null, owner:'both',me:'a', currency:'RSD',
  month:monthKey(new Date()), year:false, hide:false, page:'home', query:'', kind:'',cat:'', filterOwner:'',limit:50,
  categoryType:'expense', syncText:'',syncBad:false, syncing:false,
};
export const period=()=>state.year?state.month.slice(0,4):state.month;
export const myProfile=()=>editor(state);
export const editable=owner=>canEdit(myProfile(),owner);
export const accessHint='Svi članovi vide celu kasu. Svako može da dodaje, menja i briše samo svoje i zajedničke stavke.';
export const nameOf=id=>id==='both'?'Zajednički':state.book.settings.names[id];
export const displayName=id=>esc(nameOf(id));
export const catOf=id=>allCategories(state.book).find(c=>c.id===id)||{name:'Ostalo',icon:'Tag'};
export const amt=(n,unit=false)=>`<span class="money">${state.hide?'•••••':number(n)}${unit?` <small>${state.currency}</small>`:''}</span>`;
export const dateLabel=date=>`${+date.slice(8)}. ${months[+date.slice(5,7)-1].slice(0,3).toLowerCase()}. ${date.slice(0,4)}.`;
export const act=(name,id='')=>`data-act="${name}" data-id="${esc(id)}"`;
export const btn=(name,label,ic='',cls='secondary',id='')=>`<button type="button" class="${cls}" ${act(name,id)}>${ic?icon(ic,18):''}${label}</button>`;
export const ibtn=(name,label,ic,id='',cls='icon-btn')=>`<button type="button" ${act(name,id)} class="${cls}" aria-label="${esc(label)}" title="${esc(label)}">${icon(ic)}</button>`;
export const link=(name,label,id='')=>`<button type="button" class="link" ${act(name,id)}>${label} ${icon('ArrowRight',16)}</button>`;
export const sel=(v,current)=>v===current?' selected':'';
export const opts=(pairs,current)=>pairs.map(([id,label])=>`<option value="${esc(id)}"${sel(id,current)}>${esc(label)}</option>`).join('');
export const currenciesOpts=current=>opts(currencies.map(c=>[c,c]),current);
export const ownerOpts=(current,groupText='Zajednički')=>opts([['both',groupText],...Object.entries(state.book.settings.names)],current);
export const typeOpts=current=>opts(Object.entries(types),current);
export const catOpts=(type,current)=>opts(allCategories(state.book).filter(x=>x.type===type).map(x=>[x.id,x.name]),current);
export const avatar=id=>id==='both'?`<span class="avatars">${avatar('a')}${Object.keys(state.book.settings.names).length>2?`<span class="avatar av-b">+${Object.keys(state.book.settings.names).length-1}</span>`:avatar('b')}</span>`:`<span aria-hidden="true" class="avatar av-${id==='a'||id==='b'?id:'extra'}">${esc(Array.from(nameOf(id))[0]?.toUpperCase())}</span>`;
export const catColor = id=>{
  if(['rent','reserve','salary','passive','side','save','incomeOther'].includes(id))return colors[0];
  if(['food','sport','education','invest','gifts'].includes(id))return colors[1];
  if(['fuel','transport','car','debt','card','loan'].includes(id))return '#ed9053';
  if(['home','bills','travel','pet','fun'].includes(id))return '#548de9';
  return '#cd68a3';
};
export const tile=(ic,color=colors[0],size=19)=>`<span class="tile" style="--tint:${color}">${icon(ic,size)}</span>`;
export const catTile=id=>tile(catOf(id).icon||'Tag',catColor(id));
export const brand=()=>`<span class="brand"><img width="37" height="37" src="./icon.svg" alt="">Mirna kasa</span>`;
export const nav=[['home','Pregled','LayoutDashboard'],['entries','Transakcije','ArrowLeftRight'],['plans','Plan troškova','CalendarDays'],['reports','Izveštaji','ChartNoAxesColumn'],['categories','Kategorije','Tags'],['settings','Podešavanja','Settings']];
export const navTitle=()=>state.page==='home'?'Pregled finansija':nav.find(x=>x[0]===state.page)[1];
export const empty=(ic,title,body,action='')=>`<div class="empty">${tile(ic,'#087e69',22)}<strong>${title}</strong><p>${body}</p>${action}</div>`;
export const welcomeArt=()=>`<svg viewBox="0 0 220 80" class="hills" preserveAspectRatio="none" aria-hidden="true">
<circle cx="154" cy="36" r="22" fill="#ffd38b"/>
<path fill="#c4eddf" d="M0 30Q33 4 77 34T163 30T220 22V80H0Z"/>
<path fill="#89d7bd" d="M0 29Q24 26 63 50C100 74 175 10 220 31V80H0Z"/>
<path fill="#48bb98" d="M0 54Q43 29 97 51T220 36V80H0Z"/>
<path fill="#139773" d="M0 66Q71 40 150 72L220 53V80H0Z"/>
<path d="M45 35h22v19H45z" fill="#fffaed"/><path d="m45 35 11-12 11 12" fill="#fffaed"/>
<path fill="#146453" d="m42 36 13-15h13l12 15H67L56 25l-9 11zm10 5h6v13h-6zm15-5h11v18H67z"/>
<path fill="#096f5c" d="m20 59 8-23 8 23zm63-3 8-29 8 29zm102 10 10-31 10 31zM170 65l6-19 6 19z"/>
<path d="M0 74Q46 48 86 57T170 58T220 52V80H0Z" fill="#087660"/>
<path d="M58 53Q92 54 72 65T123 80H93Q52 73 66 65T58 53" fill="#d9f8d9"/>
<path d="M96 14q4 0 6 3 2-3 6-3m10-7q3 0 5 3 2-3 5-3" fill="none" stroke="#398976" stroke-width="1.3" stroke-linecap="round"/></svg>
`;
