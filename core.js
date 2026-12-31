// Amounts use the smallest unit of each supported currency. No implicit exchange rates.
export const currencies = ['RSD','EUR','USD','CHF','GBP','BAM','MKD','HUF','CAD','AUD','SEK','NOK','DKK','PLN','CZK'];
export const months = ['Januar','Februar','Mart','April','Maj','Jun','Jul','Avgust','Septembar','Oktobar','Novembar','Decembar'];
export const types = {expense:'Trošak',income:'Prihod',saving:'Štednja',investment:'Ulaganje',debt:'Otplata duga'};
export const pad = n => String(n).padStart(2,'0');
export const today = (d=new Date()) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
export const monthKey = d => today(d).slice(0,7);
export const monthName = s => `${months[Number(s.slice(5,7))-1]} ${s.slice(0,4)}.`;
export const daysIn = m => new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();
export function shift(m,n) { return monthKey(new Date(+m.slice(0,4),+m.slice(5,7)-1+n,1)) }
export function validDate(date) {
  return /^(19|20|21)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date) && +date.slice(-2) <= daysIn(date);
}
export const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const norm = x => String(x??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'dj').replace(/[^a-z0-9а-я]+/g,' ').trim();
export const uid = () => crypto.randomUUID();
export function parseAmount(input) {
  const raw=String(input??'').trim().replace(/[\s\u00a0]/g,'');
  if(!/^[+-]?\d+(?:(?:[.,]\d{3})+(?:[.,]\d{1,2})?|[.,]\d{1,2})?$/.test(raw)) return NaN;
  const match=raw.match(/([.,])(\d{1,2})$/), integer=match?raw.slice(0,-match[0].length):raw;
  if((integer.includes('.') && integer.includes(',')) || (match && integer.includes(match[1]))) return NaN;
  const cents=Number(integer.replace(/[.,+-]/g,''))*100+Number((match?.[2]||'').padEnd(2,'0'));
  return Number.isSafeInteger(cents) && cents<=99999999999999 ? (raw.startsWith('-')?-cents:cents) : NaN;
}
const intFormat=new Intl.NumberFormat('de-DE',{maximumFractionDigits:0}), decFormat=new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});
export const number = cents => (cents%100?decFormat:intFormat).format(cents/100);
export const inputAmount = cents => cents ? String(cents/100).replace('.',','):'';
export const sum = list => list.reduce((n,x)=>n+x.amount,0);
// One record (and one owner) per receipt. Only category views split it.
export const receiptId=number=>'fiscal:'+number;
export const allocations=row=>row.receipt&&!row.receipt.single?row.receipt.items:[row];
export const categoryAmount=(row,id)=>sum(allocations(row).filter(x=>x.category===id));
export function primaryCategory(items){
  const groups=new Map();
  for(const i of items)groups.set(i.category,(groups.get(i.category)||0)+i.amount);
  return [...groups].sort((a,b)=>b[1]-a[1])[0]?.[0];
}
export const colors = ['#11af8b','#9180e8','#ffab70','#65a6f6','#ed7ca7','#edc65e','#89baa6','#a5afc2'];
export const categories = [
  ['rent','Stanovanje','House','Mortgage / Rent'],
  ['repairs','Popravke u kući','Wrench','Home Maintenance and Repairs'],
  ['bills','Računi','Zap','Utilities'],
  ['fuel','Gorivo i putarine','Fuel','Fuel / Tolls'],
  ['car','Održavanje auta','Car','Auto Maintenance and Repairs'],
  ['transport','Prevoz','Bus','Public Transportation / Rideshare'],
  ['health','Zdravlje','Stethoscope','Medical Expenses'],
  ['food','Hrana i piće','Utensils','Food and Beverage'],
  ['home','Domaćinstvo','ShoppingBasket','Household Supplies'],
  ['clothes','Odeća i obuća','ShoppingBag','Clothing and Shoes'],
  ['fun','Zabava i pretplate','Ticket','Entertainment and Subscriptions'],
  ['sport','Hobiji i rekreacija','Dumbbell','Hobbies and Recreation'],
  ['travel','Putovanja','Plane','Travel / Vacation'],
  ['care','Lična nega','Scissors','Personal Care'],
  ['gifts','Pokloni i proslave','Gift','Gifts and Celebrations'],
  ['education','Obrazovanje','GraduationCap','Education and Development'],
  ['pets','Ljubimci','PawPrint','Pets'],
  ['wedding','Venčanje','Heart','Wedding'],
  ['other','Ostalo','Boxes','Other'],
  ['salary','Plata','BriefcaseBusiness','Salary','income'],
  ['passive','Pasivni prihod','Coins','Passive Income','income'],
  ['side','Dodatni posao','Laptop','Side Hustle','income'],
  ['incomeOther','Ostali prihodi','Banknote','Other income','income'],
  ['reserve','Fond za hitne slučajeve','ShieldCheck','Emergency Fund','saving'],
  ['save','Štednja','PiggyBank','Savings','saving'],
  ['invest','Investicije','TrendingUp','Investments','investment'],
  ['loan','Kredit','Landmark','Loan','debt'],
  ['card','Kreditna kartica','CreditCard','Credit card','debt'],
  ['debt','Ostali dugovi','HandCoins','Debt','debt']
].map(([id,name,icon,en,type='expense'])=>({id,name,icon,en,type}));
export const allCategories = db => [...categories,...active(db.categories)];
export const active = list => list.filter(x=>!x.deleted);
export function newBook(a,b,currency='RSD'){
  return {v:1,id:uid(),settings:{id:'settings',names:{a,b},currency,rev:rev()},entries:[],categories:[],plans:[]};
}
export function addProfile(book,name){
  name=name.trim();
  if(!norm(name)||name.length>40||Object.values(book.settings.names).some(x=>norm(x)===norm(name)))throw Error('Upiši ime koje se razlikuje od postojećih profila.');
  const id='p'+uid().replaceAll('-','');
  book.settings.names[id]=name;
  book.settings.rev=rev(book.settings.rev);
  return id;
}
export function rev(old=''){return String(Math.max(Date.now(),(Number(old?.split('-')[0])||0)+1)).padStart(13,'0')+'-'+uid()}
export function put(list, obj){
  const i=list.findIndex(x=>x.id===obj.id);
  const updated={...obj,id:obj.id||uid(),rev:rev(list[i]?.rev)};
  if(i<0) list.push(updated); else list[i]=updated;
  return updated;
}
export function remove(list,id){
  const item=list.find(x=>x.id===id);
  if(item) put(list,{id,owner:item.owner,deleted:true});
}
export const planKey = p => [p.month,p.currency,p.owner,p.category].join(':');
export function savePlan(db,p){
  const key=planKey(p);
  put(db.plans,{...p,id:key});
}
export function merge(a,b){
  if(a.id!==b.id || a.v!==b.v)throw Error('Ovo su različite kase. Spajanje je zaustavljeno.');
  const [older,newer]=b.settings.rev>a.settings.rev?[a.settings,b.settings]:[b.settings,a.settings];
  // Keep the union of profiles when a phone that was offline edits the settings.
  const profiles={...older.names,...newer.names};
  const names=Object.fromEntries(Object.keys(profiles).sort().map(id=>[id,profiles[id]]));
  const out={...a,settings:{...newer,names}};
  for(const table of ['categories','entries','plans']){
    const map=new Map(a[table].map(x=>[x.id,x]));
    for (const item of b[table]) if(!map.has(item.id)||map.get(item.id).rev<item.rev)map.set(item.id,item);
    out[table]=[...map.values()].sort((x,y)=>x.id<y.id?-1:x.id>y.id?1:0);
  }
  return out;
}
// A view filter is never an identity. A linked copy without a signed-in
// account is read-only, including after sign-out and backup recovery.
export function editor({book,device,me}){
  const profile=device?device.profile:book?.linked?null:me;
  return profile&&Object.hasOwn(book.settings.names,profile)?profile:null;
}
export const canEdit=(profile,owner)=>!!profile&&profile!=='both'&&(owner==='both'||profile===owner);
export function requireEdit(profile,owner){
  if(!profile)throw Error('Za izmene se prijavi svojim imejlom.');
  if(!canEdit(profile,owner))throw Error('Možeš da menjaš samo svoje i zajedničke stavke.');
}
export const itemOwner=x=>x.owner??(x.deleted&&/^\d{4}-\d\d:[A-Z]{3}:/.test(x.id)?x.id.split(':')[2]:null);
const identical=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Guard the complete mutation, including deleted records and edits that
// move a plan to a new composite key. Never trust a submitted owner field.
export function checkChanges(before,after,profile,canAddProfile=false){
  requireEdit(profile,'both');
  if(before.id!==after.id||before.v!==after.v||before.linked!==after.linked)throw Error('Proveri kasu.');
  const names=after.settings.names,old=before.settings.names;
  for(const key of new Set([...Object.keys(names),...Object.keys(old)])){
    if(!Object.hasOwn(names,key)||(!Object.hasOwn(old,key)&&!canAddProfile))throw Error('Samo vlasnik može da dodaje profile.');
    if(old[key]!==names[key]&&Object.hasOwn(old,key))requireEdit(profile,key);
  }
  for(const table of ['entries','plans','categories']){
    const rows=new Map(after[table].map(x=>[x.id,x]));
    for(const prev of before[table]){
      const next=rows.get(prev.id);
      rows.delete(prev.id);
      if(!next)throw Error('Stavka ne može da nestane iz evidencije.');
      if(identical(prev,next))continue;
      if(table==='categories')throw Error('Postojeća kategorija se ne može zameniti.');
      requireEdit(profile,itemOwner(prev));
      requireEdit(profile,itemOwner(next));
    }
    for(const x of rows.values())if(table!=='categories')requireEdit(profile,itemOwner(x));
  }
  return checkBook(after);
}
// The first argument is authoritative. An old offline copy must not
// resurrect, reassign or delete someone else's records, even with newer revs.
export function mergeForProfile(base,incoming,profile,canAddProfile=false){
  requireEdit(profile,'both');
  const next=merge(base,incoming);
  const names=next.settings.names;
  for(const id of Object.keys(names)){
    if(!Object.hasOwn(base.settings.names,id)){
      if(!canAddProfile)delete names[id];
    }else if(id!==profile)names[id]=base.settings.names[id];
  }
  const sameSettings=next.settings.currency===base.settings.currency&&
    Object.keys(names).every(id=>names[id]===base.settings.names[id]);
  if(sameSettings)next.settings.rev=base.settings.rev;
  for(const table of ['entries','plans','categories']){
    const old=new Map(base[table].map(x=>[x.id,x]));
    next[table]=next[table].map(x=>{
      const prev=old.get(x.id);
      if(table==='categories')return prev||x;
      if((prev&&!canEdit(profile,itemOwner(prev)))||!canEdit(profile,itemOwner(x)))return prev;
      return x;
    }).filter(Boolean);
  }
  return checkChanges(base,next,profile,canAddProfile);
}
export function checkBook(db){
  const id=x=>typeof x==='string' && /^[\w:-]{1,170}$/.test(x);
  const label=(s,n=120)=>typeof s==='string'&&s.trim().length>0&&s.length<=n;
  const bad=()=>{throw Error('Sadržaj ove kopije nije ispravan. Kasa nije izmenjena.')};
  if(!db||db.v!==1||!id(db.id)||!id(db.settings?.rev)||!label(db.settings?.names?.a,40)||!label(db.settings?.names?.b,40)||!currencies.includes(db.settings.currency))bad();
  for(const [key,name] of Object.entries(db.settings.names)){
    if(!/^(a|b|p[0-9a-f]{32})$/.test(key)||!label(name,40))bad();
  }
  const cats=new Map(categories.map(c=>[c.id,c.type]));
  for (const key of ['categories','entries','plans']){
    if(!Array.isArray(db[key]))bad();
    const seen=new Set();
    for(const item of db[key]){
      if(!item||!id(item.id)||!id(item.rev)||seen.has(item.id))bad();
      seen.add(item.id);
      if(item.deleted)continue;
      if(key==='categories'){
        if(cats.has(item.id)||!label(item.name,70)||!Object.hasOwn(types,item.type))bad();
        cats.set(item.id,item.type);
        continue;
      }
      if(typeof item.owner!=='string'||(item.owner!=='both'&&!Object.hasOwn(db.settings.names,item.owner))||!currencies.includes(item.currency)||!Number.isSafeInteger(item.amount)||item.amount<=0||item.amount>99999999999999)bad();
      if(key==='plans'){
        if(!validDate(item.month+'-01')||cats.get(item.category)!=='expense'||item.id!==planKey(item))bad();
      }else{
        if(!validDate(item.date)||!label(item.title,120)||typeof item.note!=='string'||item.note.length>1500||!Object.hasOwn(types,item.type)||cats.get(item.category)!==item.type)bad();
        if(item.receipt!==undefined){
          const r=item.receipt;
          if(item.type!=='expense'||!r||!['qr','photo'].includes(r.source)||!Array.isArray(r.items)||!r.items.length||r.items.length>1000||
            typeof r.single!=='boolean'||typeof r.payment!=='string'||r.payment.length>120||typeof r.number!=='string')bad();
          if((r.number||r.source==='qr')&&(!/^[A-Z0-9]{8}-[A-Z0-9]{8}-\d{1,12}$/.test(r.number)||item.id!==receiptId(r.number)))bad();
          if(r.source==='qr'&&item.currency!=='RSD')bad();
          for(const i of r.items){
            if(!i||!label(i.name,2048)||cats.get(i.category)!=='expense'||!Number.isFinite(i.quantity)||i.quantity<=0||i.quantity>1e10||
              ![i.unit,i.amount].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=99999999999999)||
              (i.gtin!==undefined&&(typeof i.gtin!=='string'||!/^\d{8,14}$/.test(i.gtin)))||
              (i.learned!==undefined&&!id(i.learned)))bad();
          }
          if(sum(r.items)!==item.amount||(!r.single&&item.category!==primaryCategory(r.items)))bad();
        }else if(item.id.startsWith('fiscal:'))bad();
      }
    }
  }
  return db;
}
export function scope(book, period,owner,currency){
  const match=x=>(owner==='both'||x.owner===owner)&&x.currency===currency;
  return {
    rows:active(book.entries).filter(x=>match(x)&&x.date.startsWith(period)).sort((a,b)=>b.date.localeCompare(a.date)||b.rev.localeCompare(a.rev)),
    plans:active(book.plans).filter(p=>match(p)&&p.month.startsWith(period))
  };
}
export function totals(rows){
  const t={income:0,expense:0,saving:0,investment:0,debt:0};
  for(const x of rows)t[x.type]+=x.amount;
  t.saved=t.saving+t.investment;
  t.net=t.income-t.expense-t.saved-t.debt;
  return t;
}
export function breakdown(rows,plans){
  const m=new Map();
  function add(row,key){
    if(!m.has(row.category))m.set(row.category,{id:row.category,amount:0,planned:0});
    m.get(row.category)[key]+=row.amount;
  }
  for(const p of plans)add(p,'planned');
  for(const r of rows)if(r.type==='expense')for(const item of allocations(r))add(item,'amount');
  return [...m.values()].sort((a,b)=>b.amount-a.amount||b.planned-a.planned);
}
export function series(rows,period){
  const year=period.length===4, size=year?12:daysIn(period);
  const buckets=Array.from({length:size},()=>[]);
  for(const r of rows)buckets[Number(r.date.slice(year?5:8,year?7:10))-1].push(r);
  return buckets.map(totals);
}
