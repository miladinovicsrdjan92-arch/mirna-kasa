import {active,validDate,parseAmount,norm,put,requireEdit,sum,receiptId,uid,rev,primaryCategory} from './core.js';
import {url,publicKey} from './sync-config.js';

// Do not navigate to QR content or accept arbitrary URLs. Only the token goes
// to the family endpoint. It is never part of a stored entry or a cache key.
export function fiscalCode(value){
  const match=String(value).trim().match(/^https:\/\/suf\.purs\.gov\.rs\/v\/?\?vl=([^#?&\s]{24,4200})$/i);
  if(match){
    try{
      const token=decodeURIComponent(match[1]);
      if(/^[A-Za-z0-9_+/-]{24,4096}={0,2}$/.test(token))return token;
    }catch{}
  }
  throw Error('Ovo nije QR kod srpskog fiskalnog računa. Pokušaj sa kodom pri dnu računa ili izaberi fotografiju.');
}
export async function fetchInvoice(value,device,signal){
  const token=fiscalCode(value);
  if(!device?.access||device.host!==url)throw Error('Za proveru koda prijavi se imejlom. Možeš i da pročitaš tekst sa fotografije na ovom uređaju.');
  let response;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),23000);
  const cancel=()=>controller.abort();
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    response=await fetch(url+'/functions/v1/mirna-racun',{method:'POST',cache:'no-store',redirect:'error',
      credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal,
      headers:{apikey:publicKey,Authorization:'Bearer '+device.access,'Content-Type':'application/json'},
      body:JSON.stringify({token})});
    if(response.ok)response=await response.json();
  }catch{throw Error('Preuzimanje nije uspelo. Proveri vezu ili izaberi fotografiju celog računa.')}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
  if([401,403].includes(response?.status))throw Error('Proveri prijavu u podešavanjima kase i pokušaj ponovo.');
  if(response?.status===429)throw Error('Sačekaj minut i pokušaj ponovo.');
  if(response?.status)throw Error('Podaci sa računa nisu dostupni. Pokušaj kasnije ili pročitaj tekst sa slike.');
  return readInvoice(response);
}
const paymentNames=['Ostalo','Gotovina','Kartica','Ček','Prenos na račun','Vaučer','Mobilno plaćanje'];
const text=(value,max)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,max):'';
const decimal=v=>typeof v==='number'||(typeof v==='string'&&/^\d+(\.\d+)?$/.test(v))?Number(v):NaN;
const cents=v=>Math.round((decimal(v)+Number.EPSILON)*100);
const validMoney=n=>Number.isSafeInteger(n)&&n>=0&&n<=99999999999999;
export const fiscalNumber=s=>/^[A-Z0-9]{8}-[A-Z0-9]{8}-\d{1,12}$/.test(s);
function belgrade(timestamp){
  if(typeof timestamp!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(timestamp)||!validDate(timestamp.slice(0,10)))return '';
  if(!/(Z|[+-]\d\d:?\d\d)$/i.test(timestamp))return timestamp.slice(0,10);
  const d=new Date(timestamp);
  return Number.isFinite(+d)?new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Belgrade',year:'numeric',month:'2-digit',day:'2-digit'}).format(d):'';
}
export function readInvoice(data){
  const {invoiceRequest:q,invoiceResult:r,isValid,refundStatus}=data||{};
  if(isValid!==true||!q||!r)throw Error('Ispravnost računa nije potvrđena. Pokušaj kasnije.');
  if(![0,'0','Normal'].includes(q.invoiceType)||![0,'0','Sale'].includes(q.transactionType)||refundStatus!=null)
    throw Error('Podržana je samo redovna prodaja bez povraćaja. Proveri vrstu računa pre ručnog unosa.');
  const number=text(r.invoiceNumber,50).toUpperCase(),date=belgrade(r.sdcTime),amount=cents(r.totalAmount);
  const title=text(q.locationName,120).replace(/^\d{5,10}\s*-\s*/,'').trim()||text(q.businessName,120);
  if(!fiscalNumber(number)||!validDate(date)||!title||!validMoney(amount)||!amount)
    throw Error('Nedostaju osnovni podaci sa računa. Proveri kod ili pokušaj kasnije.');
  if(!Array.isArray(q.items)||!q.items.length||q.items.length>1000)
    throw Error('Artikli još nisu dostupni. Pokušaj kasnije ili učitaj sliku celog računa.');
  const items=q.items.map((line,i)=>{
    const quantity=decimal(line?.quantity),unit=cents(line?.unitPrice),amount=cents(line?.totalPrice);
    if(!Number.isFinite(quantity)||quantity<=0||quantity>1e10||!validMoney(unit)||!validMoney(amount))
      throw Error('Nedostaje cena ili količina artikla. Proveri račun pre unosa.');
    return {name:text(line.name,2048)||'Artikal '+(i+1),quantity,unit,amount,
      ...(/^\d{8,14}$/.test(line.gtin)&&+line.gtin?{gtin:String(line.gtin)}:{})};
  });
  const payment=[...new Set((q.payments||[]).map(x=>paymentNames[x?.paymentType]).filter(x=>typeof x==='string'))].join(', ');
  // Use the fiscal total as the authority. Handle sub-cent rounding on
  // weighted goods without silently inventing a discount or a missing item.
  const delta=amount-sum(items);
  if(delta){
    const exact=q.items.reduce((n,i)=>n+Math.round(decimal(i.totalPrice)*10000),0);
    if(Math.round(exact/100)!==amount||Math.abs(delta)>Math.ceil(items.length/2))
      throw Error('Zbir artikala se razlikuje od iznosa na računu. Proveri račun ili učitaj fotografiju.');
    const order=items.map((i,j)=>({i,fraction:decimal(q.items[j].totalPrice)*100-i.amount}))
      .sort((a,b)=>Math.sign(delta)*(b.fraction-a.fraction));
    for(const {i} of order.slice(0,Math.abs(delta)))i.amount+=Math.sign(delta);
  }
  return {title,date,amount,currency:'RSD',note:'',receipt:{source:'qr',number,payment,items}};
}

export function existingReceipt(book,row){
  const id=row.receipt.number&&receiptId(row.receipt.number);
  return id?book.entries.find(x=>x.id===id&&!x.deleted):null;
}
export function saveReceipt(book,row,profile){
  const {receipt:r}=row;
  const id=row.id||(r.number?receiptId(r.number):uid());
  const prior=book.entries.find(x=>x.id===id);
  if(row.id){
    if(!prior?.receipt||prior.rev!==row.rev||prior.receipt.number!==r.number)
      throw Error('Račun je izmenjen na drugom uređaju. Otvori ga ponovo.');
  }else if(prior&&!prior.deleted)throw Error('Ovaj račun je već sačuvan u porodičnoj kasi.');
  if(prior)requireEdit(profile,prior.owner);
  requireEdit(profile,row.owner);
  if(!validDate(row.date)||!row.title?.trim()||!Number.isSafeInteger(row.amount)||row.amount<=0)
    throw Error('Proveri naziv, datum i ukupan iznos računa.');
  if(!r.items.length||r.items.some(x=>!x.name.trim()||!validMoney(x.amount)||!Number.isFinite(x.quantity)||x.quantity<=0))
    throw Error('Proveri naziv, količinu i iznos za svaki artikal.');
  if(sum(r.items)!==row.amount)throw Error('Zbir artikala mora da odgovara ukupnom iznosu računa.');
  const category=r.single?row.category:primaryCategory(r.items);
  return put(book.entries,{id,type:'expense',owner:row.owner,title:row.title.trim(),date:row.date,note:row.note,
    amount:row.amount,currency:row.currency,category,receipt:r});
}

const latin={а:'a',б:'b',в:'v',г:'g',д:'d',ђ:'dj',е:'e',ж:'z',з:'z',и:'i',ј:'j',к:'k',л:'l',љ:'lj',м:'m',н:'n',њ:'nj',о:'o',п:'p',р:'r',с:'s',т:'t',ћ:'c',у:'u',ф:'f',х:'h',ц:'c',ч:'c',џ:'dz',ш:'s'};
const folded=value=>String(value).toLowerCase().replace(/[а-яђјљњћџ]/g,c=>latin[c]||c);
export const productName=value=>norm(folded(value));
const categoryRules=[
  ['pets',/\b(pedigree|whiskas|friskies|granule za|posip za|za ps[ea]|za mack|hrana za ljubim|pet cent)/],
  ['home',/\b(deterd?zent|prasak za ves|omeksivac|sudove|za pranje|domestos|fairy|ariel|perwoll|persil|faks|sanitar|ubr[ou]s|toaletni|salvet|krp[ae]|sundjer|za ciscenje|kesa|kese za|folij|za smece|osvezivac|wc |sijalic|baterij)/],
  ['care',/\b(sampon|sapun|dezodorans|deodorant|kupka|gel za tus|balzam|regenerator|losion|krema za|pasta za zub|cetkica|brijac|pelene|vlazne maram|toaletna voda|parfem|nivea|ulo[sž]ci|nega kos)/],
  ['fuel',/\b(euro ?di[ez]|dizel|diesel|gorivo|bmb|benzin|evro ?dizel|autogas|tng|putarin|g drive|optimi[sz]ed)/],
  ['health',/\b(lekovi|lek za|brufen|ibuprofen|paracetamol|aspirin|probiotik|sirup za|vitamin |tablete|kapsule|medicinsk|flaster|pregled lek)/],
  ['clothes',/\b(majica|pantalon|patik|farmerk|carape|jakna|haljina|duks|kosulja|cipele)/],
  ['education',/\b(knjiga|udzbenik|svesk|olovk|flomaster|skolarina|kurs )/],
  ['transport',/\b(taksi|taxi|autobuska|prevoz|busplus)/],
  ['fun',/\b(netflix|spotify|bioskop|ulaznica|pretplata)/],
  ['food',/\b(mlek|mlijek|jogurt|pavlak|kefir|sir\b|kackavalj|maslac|put[ea]r|jaj[ae]|meso|pilet|pilec|junec|svinj|sunk|kobasic|slanina|salama|riba|tuna|pasta\b|makaron|hleb|hljeb|pecivo|kifla|burek|brasno|kvasac|secer|pirinac|testenin|pasulj|jabuk|banan|voce|povrce|krompir|paradajz|salat|pomorandz|limun|krastav|morkov|sargarep|paprika|luk\b|cokolad|keks|cips|sladoled|kafa|espresso|caj|pivo|vino|sok|voda|coca cola|pepsi|fanta|sendvic|pica|pizza|pljeskavic|obrok|nutella|plazma|ulje sunc|suncokretovo)/]
];
const storeRules=[
  ['health',/\b(apotek|benu|dr max|pharmacy)/],
  ['fuel',/\b(nis petrol|gazprom|omv|mol serbia|lukoil|eko serbia|knez petrol)/],
  ['food',/\b(lidl|maxi|idea|roda|univerexport|dis\b|aman|super vero|delhaize|merkator|mercator|gomex|pekar|restoran|kafeterij|market|starbucks|mcdonald)/],
  ['care',/\b(dm drogerie|lilly|drogerija|frizer)/],
  ['pets',/\b(pet cent|pet shop|veterin)/],['home',/\b(ikea|jysk)/],
  ['clothes',/\b(zara|deichmann|fashion|sport vision|office shoes)/]
];
// Corrections live with the encrypted item and sync under its owner's normal
// permissions. No separate unencrypted product database or tracking service.
const keysFor=(i,shop)=>[
  ...(i.gtin?['code:'+i.gtin]:[]),
  ...(productName(i.name)&&!/^artikal \d+$/.test(productName(i.name))?['shop:'+productName(shop)+'|'+productName(i.name)]:[])
];
export function categorizer(book){
  const known=new Map();
  for(const x of active(book.entries)){
    if(!x.receipt)continue;
    for(const i of x.receipt.items)if(i.learned){
      for(const key of keysFor(i,x.title))if((known.get(key)?.learned||'')<i.learned)known.set(key,i);
    }
  }
  return (i,title)=>{
    for(const key of keysFor(i,title))if(known.has(key))return known.get(key).category;
    return categoryRules.find(([,re])=>re.test(productName(i.name)))?.[0]||
      storeRules.find(([,re])=>re.test(productName(title)))?.[0]||'other';
  };
}
export function categorize(row,book,profile){
  const suggest=categorizer(book);
  const items=row.receipt.items.map(i=>({...i,category:suggest(i,row.title)}));
  return {...row,type:'expense',owner:profile,category:primaryCategory(items)||'other',receipt:{...row.receipt,items,single:false}};
}
export function rememberCategory(item,category,remember){
  if(item.category===category)return item;
  const {learned,...rest}=item;
  return {...rest,category,...(remember?{learned:rev(learned)}:{})};
}

// A photo is a draft, never a verified fiscal record. Keep both the printed
// total and the line sum so the user can correct recognition mistakes.
const printed=/\d+(?:[.,]\d{3})*[.,]\d{2}/;
const parseQuantity=value=>Number(value.replace(',','.'));
const moneyEnd=new RegExp(`(?:^|[\\s:])(${printed.source})\\s*(?:RSD|РСД|EUR|din\\.?|дин\\.?|€)?$`,'iu');
const priceQty=new RegExp(`(?:^|\\s)(${printed.source})\\s*[x×*]?\\s+(\\d+(?:[.,]\\d{1,4})?)$`,'iu');
const qtyPrice=new RegExp(`(?:^|\\s)(\\d+(?:[.,]\\d{1,4})?)\\s*[x×*]\\s*(${printed.source})$`,'iu');
const totalLine=/^(?:ukupan iznos|ukupno(?: za (?:uplatu|naplatu|placanje))?|svega|iznos za (?:uplatu|placanje)|za (?:uplatu|placanje|naplatu)|total|grand total)\b/;
const ignored=/^(?:fiskalni|pfr\b|brojac|promet|artikli|naziv|kolicina|cena\b|kartica|gotovina|porez|osnovica|oznaka|pdv\b|datum|vreme|kasir|pib\b|kupac|adresa|id kupca|racun\b|hvala|subtotal|povracaj|kusur|uplata|tax\b|cash\b|card\b|tel\b|www\b)/;
export function readTextReceipt(raw,currency='RSD'){
  const content=String(raw||'').slice(0,60000);
  const lines=content.split(/\r?\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
  const simple=productName(content);
  if(!lines.length||!/\d/.test(content)||!/\p{L}/u.test(content))throw Error('Ne vidim tekst računa. Slikaj ceo račun izbliza, na ravnoj podlozi.');
  if(/\b(refundacija|predracun|kopija racuna|promet povracaj|refunded)\b/.test(simple))
    throw Error('Proveri da li je u pitanju povraćaj ili kopija. Za ovu vrstu koristi ručni unos.');
  const match=content.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20|21)\d{2})\b/);
  const day=match?match[3]+'-'+match[2].padStart(2,'0')+'-'+match[1].padStart(2,'0'):content.match(/\b\d{4}-\d\d-\d\d\b/)?.[0];
  const number=content.toUpperCase().match(/\b[A-Z0-9]{8}-[A-Z0-9]{8}-\d{1,12}\b/)?.[0]||'';
  const payment=/\b(kartica|card)\b/.test(simple)?'Kartica':/\b(gotovina|cash)\b/.test(simple)?'Gotovina':'';
  const heading=lines.findIndex(x=>/^(naziv .*(cena|kol|ukupno)|artikli|promet prodaja)/.test(productName(x)));
  const title=text(lines.find(x=>/\p{L}{2}/u.test(x)&&!ignored.test(productName(x))&&!moneyEnd.test(x)&&!totalLine.test(productName(x))),120);
  const items=[];
  let pending='',amount=0;
  for(let i=Math.max(0,heading+1);i<lines.length;i++){
    const line=lines[i],clean=productName(line);
    if(!clean||ignored.test(clean)||/\b\d{1,2}[./-]\d\d[./-]\d{4}\b/.test(line))continue;
    if(totalLine.test(clean)){
      const price=line.match(moneyEnd)?.[1]||lines[i+1]?.match(moneyEnd)?.[1];
      if(price){amount=parseAmount(price);break}
      continue;
    }
    const end=line.match(moneyEnd);
    if(!end){
      if(/\p{L}/u.test(line)&&line!==title)pending=line;
      continue;
    }
    const value=parseAmount(end[1]);
    const before=line.slice(0,end.index).trim(),pq=before.match(priceQty),qp=before.match(qtyPrice);
    const label=(before.slice(0,pq?.index??qp?.index??before.length).trim()||pending).replace(/\s*\(\p{L}\)\s*$/u,'').trim();
    pending='';
    if(!/\p{L}/u.test(label)||!validMoney(value))continue;
    const quantity=pq?parseQuantity(pq[2]):qp?parseQuantity(qp[1]):1;
    const unit=pq?parseAmount(pq[1]):qp?parseAmount(qp[2]):value;
    items.push({name:label.slice(0,2048),quantity:quantity||1,unit,amount:value});
  }
  if(!items.length&&!amount)throw Error('Ne vidim cene artikala ni ukupan iznos. Probaj jasniju sliku ili ručni unos.');
  if(!items.length)items.push({name:'',quantity:1,unit:0,amount:0});
  const code=number||/\b(rsd|din)\b/.test(simple)?'RSD':/\beur\b/.test(simple)||content.includes('€')?'EUR':currency;
  return {title,date:validDate(day)?day:'',currency:code,amount:amount||0,note:'',receipt:{source:'photo',number,payment,items}};
}

// Call only on scoped rows, so neither price history nor store totals cross
// currency, date, or profile boundaries. Never group by a partial product name.
export function receiptStats(rows){
  const products=new Map(),shops=new Map();
  let count=0,amount=0;
  for(const row of rows){
    if(row.deleted||!row.receipt)continue;
    count++;amount+=row.amount;
    const store=productName(row.title)||row.title;
    if(!shops.has(store))shops.set(store,{name:row.title,amount:0,count:0});
    const shop=shops.get(store);
    shop.amount+=row.amount;shop.count++;
    for(const [index,i] of row.receipt.items.entries()){
      const key=i.gtin?'gtin:'+i.gtin:/^artikal \d+$/.test(productName(i.name))?'unknown:'+row.id+':'+index:'name:'+(productName(i.name)||i.name);
      if(!products.has(key))products.set(key,{key,name:i.name,amount:0,history:[]});
      const item=products.get(key);
      item.amount+=i.amount;
      item.history.push({id:row.id,date:row.date,shop:row.title,quantity:i.quantity,unit:i.unit,amount:i.amount});
    }
  }
  for(const p of products.values()){
    p.history.sort((a,b)=>b.date.localeCompare(a.date));
    p.count=new Set(p.history.map(x=>x.id)).size;
    const last=p.history[0],previous=p.history.find(x=>x.date<last.date);
    p.previous=previous?.unit;
    p.cheapest=p.history.reduce((a,b)=>a.unit<=b.unit?a:b);
  }
  const byAmount=(a,b)=>b.amount-a.amount;
  return {count,amount,shops:[...shops.values()].sort(byAmount),products:[...products.values()].sort(byAmount)};
}
