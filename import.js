import {categories,months,types,norm,parseAmount,pad,currencies,validDate,put,active,allCategories,canEdit} from './core.js';

// Narrow, read-only XLSX reader. Never executes scripts, formulas or external links.
// Reads cached values and checks the source's own totals before proposing any changes.
const decoder=new TextDecoder();
const fail=message=>{throw Error(message)};
async function archive(buffer){
  const view=new DataView(buffer),raw=new Uint8Array(buffer);
  const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true);
  let dir=raw.length-22;
  while(dir>=0&&dir>=raw.length-65557&&u32(dir)!==0x06054b50)dir--;
  if(dir<0||dir<raw.length-65557)fail('Datoteka nije ispravan Excel dokument.');
  const files=new Map();
  let pos=u32(dir+16),total=0;
  for(let i=0;i<u16(dir+10);i++){
    if(i>1800||u32(pos)!==0x02014b50)fail('Nepodržan Excel format.');
    const method=u16(pos+10),size=u32(pos+20),length=u32(pos+24),p=u32(pos+42);
    const start=p+30+u16(p+26)+u16(p+28),name=decoder.decode(raw.subarray(pos+46,pos+46+u16(pos+28)));
    if(start+size>raw.length||files.has(name)||(total+=length)>45000000)fail('Neispravan ili prevelik Excel dokument.');
    files.set(name,async()=>{
      const bytes=raw.subarray(start,start+size);
      if(method===0)return decoder.decode(bytes);
      if(method!==8||!globalThis.DecompressionStream)fail('Otvori tabelu u novijem Chrome-u ili Safariju.');
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const out=new Uint8Array(length);
      let offset=0;
      for(;;){
        const {value,done}=await stream.read(); if(done)break;
        if(offset+value.length>length){await stream.cancel();fail('Neispravna veličina podataka.')}
        out.set(value,offset);offset+=value.length;
      }
      if(offset!==length)fail('Nepotpuna tabela.');
      return decoder.decode(out);
    });
    pos+=46+u16(pos+28)+u16(pos+30)+u16(pos+32);
  }
  return path=>files.has(path)?files.get(path)():'';
}
const decode=s=>s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g,(_,x)=>x[0]==='#'?String.fromCodePoint(x[1]==='x'?parseInt(x.slice(2),16):+x.slice(1)):({lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'}[x]));
const attr=(s,name)=>decode(s.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1]||'');
const runs=s=>Array.from(s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g),m=>decode(m[1])).join('');
function links(xml){
  return new Map(Array.from(xml.matchAll(/<Relationship\b([^>]*)>/g),m=>[attr(m[1],'Id'),attr(m[1],'Target')]));
}
function cells(xml,strings){
  const obj={};
  for(const [,attrText,text=''] of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
    const key=attr(attrText,'r'),type=attr(attrText,'t'),value=text.match(/<v\b[^>]*>([^<]*)<\/v>/)?.[1];
    if(!/^[A-Z]{1,3}\d+$/.test(key))continue;
    if(type==='inlineStr')obj[key]=runs(text);
    else if(value!=null&&value!=='')obj[key]=type==='s'?strings[+value]:type==='e'?null:type==='str'?decode(value):Number(value);
    else if(text.includes('<f'))obj[key]=null;
  }
  return obj;
}
const english='january february march april may june july august september october november december'.split(' ');
async function workbook(buffer){
  const read=await archive(buffer),manifest=await read('xl/workbook.xml');
  const rels=links(await read('xl/_rels/workbook.xml.rels'));
  const strings=Array.from((await read('xl/sharedStrings.xml')).matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g),m=>runs(m[1]));
  const sheets=[];
  for(const [,attrs] of manifest.matchAll(/<sheet\b([^>]*)>/g)){
    const name=attr(attrs,'name'),target=rels.get(attr(attrs,'r:id'))||'';
    const path=target.startsWith('/')?target.slice(1):'xl/'+target;
    if(!/^xl\/worksheets\/sheet\d+\.xml$/.test(path))continue;
    const c=cells(await read(path),strings),notes={};
    const relations=links(await read(path.replace('worksheets/','worksheets/_rels/')+'.rels'));
    for(const rel of relations.values()){
      if(!/comments\d+\.xml$/.test(rel))continue;
      const data=await read('xl/'+rel.split('/').pop());
      for(const [,a,content] of data.matchAll(/<comment\b([^>]*)>([\s\S]*?)<\/comment>/g)){
        notes[attr(a,'ref')]=runs(content).replace(/={4,}\s*\n[^\n]*\n[^\n]*\n/g,'').trim();
      }
    }
    sheets.push({name,c,notes});
  }
  return sheets;
}
const cents=v=>typeof v==='number'?Math.round(v*100):parseAmount(v);
const person=label=>String(label||'').match(/\(([^()]+)\)\s*$/)?.[1]?.trim();
const nameKey=value=>norm(value).slice(0,4);
const findName=(label,names)=>{
  const named=person(label);
  if(!named)return 'both';
  const candidates=names.map((v,i)=>[v,i]).filter(([v])=>norm(v)===norm(named)||nameKey(v)===nameKey(named));
  return candidates.length===1?(candidates[0][1]?'b':'a'):'both';
};
const defaultCat={expense:'other',income:'incomeOther',saving:'save',investment:'invest',debt:'debt'};
function matchCategory(name,type){
  const key=norm(name);
  const found=categories.find(c=>c.type===type&&[norm(c.name),norm(c.en),c.id.toLowerCase()].some(n=>n===key||key.startsWith(n+' ')));
  if(found)return found.id;
  if(type==='expense'&&key.startsWith('fuel'))return 'fuel';
  return defaultCat[type];
}
export async function readBudget(buffer,year){
  if(!/^(19|20|21)\d\d$/.test(String(year)))fail('Proveri godinu.');
  const sheets=await workbook(buffer);
  const tabs=sheets.map(t=>({...t,i:english.indexOf(norm(t.name))+1})).filter(t=>t.i);
  if(!tabs.length)fail('Očekivani su mesečni listovi January, February i ostali. Za drugačiji raspored koristi CSV.');
  const names=[person(tabs[0].c.C11)||'Član 1',person(tabs[0].c.C12)||'Član 2'];
  const rows=[],warnings=[];
  const counts={blank:0,undated:0};
  for(const {c,notes,name,i} of tabs){
    if(norm(c.D10)!=='budget'||norm(c.K10)!=='budget'||norm(c.B9)!=='income'||norm(c.G9)!=='expenses')fail('Neprepoznat raspored na listu '+name+'. Nema upisa.');
    const month=`${year}-${pad(i)}`;
    for(const [type,start,end,total] of [['income',11,18,19],['investment',23,27,28],['debt',32,36,37],['expense',11,35,36]]){
      const expense=type==='expense',col=expense?'K':'D',labelCol=expense?'J':'C';
      const actual=expense&&norm(c.L10)==='actual';
      let sub=0;
      for(let k=start;k<=end;k++){
        const cell=col+k,hasActual=actual&&c['L'+k]!==undefined&&c['L'+k]!=='',use=hasActual?'L'+k:cell;
        if(c[use]===undefined||c[use]==='')continue;
        const amount=cents(c[use]);
        if(!Number.isSafeInteger(amount)||amount<0)fail('Proveri iznos u ćeliji '+name+' '+use+'. Prekinut uvoz.');
        if(!amount)continue;
        sub+=amount;
        const original=String(c[labelCol+k]||'').trim(),kind=type==='investment'&&/life insurance|saving/i.test(original)?'saving':type;
        const title=original||'Nerazvrstano';
        const owner=expense?'both':findName(original,names);
        let date=month+'-01',monthly=true;
        if(!expense&&c['E'+k]){
          const v=c['E'+k];
          date=typeof v==='number'?new Date((v-25569)*86400000).toISOString().slice(0,10):String(v);
          if(!validDate(date)||!date.startsWith(month))fail('Proveri datum '+name+' E'+k);
          monthly=false;
        }
        if(monthly)counts.undated++;
        if(!original)counts.blank++;
        const note=[expense?c['H'+k]:'',notes[use],!original?'Naziv nedostaje u tabeli. Proveri kategoriju.':'',`${name} · ${use} · ${hasActual?'Actual':'Budget'}`].filter(Boolean).join('\n');
        if(note.length>1500)fail('Predugačak opis u ćeliji '+name+' '+use);
        rows.push({id:`budget:${month}:${cell}`,title,type:kind,category:matchCategory(title,kind),note,date,monthly,owner,currency:'RSD',amount,source:`${month} · ${use}`});
      }
      if(!actual&&c[col+total]!==undefined&&Math.abs(cents(c[col+total])-sub)>1)fail('Zbir stavki ne odgovara ukupnom iznosu u '+name+' '+col+total+'. Uvoz je zaustavljen.');
    }
  }
  if(!rows.length)fail('Nema iznosa za uvoz.');
  const summary=sheets.find(x=>norm(x.name)==='summary')?.c;
  const income=rows.reduce((n,r)=>n+(r.type==='income'?r.amount:0),0);
  const out=rows.reduce((n,r)=>n+(r.type!=='income'?r.amount:0),0);
  for(const [cell,n] of [['O7',income],['O8',out]])if(summary?.[cell]!=null&&Math.abs(cents(summary[cell])-n)>1)warnings.push('Proveri razliku u zbiru Summary '+cell+'.');
  if(counts.blank)warnings.push(`Bez naziva · ${counts.blank}. Označeno kao „Nerazvrstano“.`);
  if(counts.undated)warnings.push('Iznosi bez dana vide se kao mesečne stavke.');
  return {names,rows,warnings,year:String(year)};
}

function csv(text,sep){
  let result=[],row=[],value='',quoted=false;
  for(let i=0;i<=text.length;i++){
    let ch=i===text.length?'\n':text[i];
    if(ch==='"'){
      if(quoted&&text[i+1]==='"'){value+='"';i++}else quoted=!quoted;
    }else if(!quoted&&(ch===sep||ch==='\n')){
      row.push(value.trim());value='';
      if(ch==='\n'){if(row.some(Boolean))result.push(row);row=[]}
    }else value+=ch;
  }
  if(quoted)fail('Nezatvoreni navodnici u tabeli.');
  return result;
}
export function readCSV(text,book){
  const header=text.split('\n')[0],sep=header.includes(';')?';':header.includes('\t')?'\t':',';
  const [h,...data]=csv(text,sep),fields=h?.map(norm)||[];
  const rows=[],warnings=[];
  const names=[book.settings.names.a,book.settings.names.b];
  for(const [i,row] of data.entries()){
    const col=(...keys)=>row[fields.findIndex(f=>keys.includes(f))]||'';
    const date=col('date','datum').replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?$/,(_,d,m,y)=>y+'-'+pad(m)+'-'+pad(d));
    const label=col('name','naziv','title','description','opis','category','kategorija');
    const kind=norm(col('type','vrsta','tip')||'expense');
    const type=Object.keys(types).find(k=>kind===k||kind===norm(types[k]))||({investicija:'investment',dug:'debt',savings:'saving',expenses:'expense',investments:'investment'})[kind];
    const currency=(col('currency','valuta')||'RSD').toUpperCase();
    const paid=col('actual','stvarno','amount','iznos'),budget=col('budget','budzet');
    const amount=Math.abs(parseAmount(paid||budget));
    const member=norm(col('profil','clan','owner'));
    let owner=Object.keys(book.settings.names).find(id=>id===member||norm(book.settings.names[id])===member)||'both';
    if(type==='expense'&&!paid&&budget)owner='both';
    if(!validDate(date)||!label||!Object.hasOwn(types,type)||!currencies.includes(currency)||!Number.isFinite(amount))fail(`Proveri datum, vrstu, naziv, iznos i valutu u redu ${i+2}. Nije bilo upisa.`);
    if(!amount)continue;
    const cat=col('category','kategorija');
    const category=allCategories(book).find(c=>c.type===type&&norm(c.name)===norm(cat))?.id||matchCategory(cat||label,type);
    rows.push({date,title:label,note:col('note','napomena','opis','description'),category,type,currency,owner,amount});
  }
  if(!rows.length)fail('Nema redova za uvoz.');
  return {rows,names,warnings,year:rows[0].date.slice(0,4)};
}
export function remap(result,reverse){
  if(!reverse)return result;
  return {...result,rows:result.rows.map(r=>({...r,owner:r.owner==='a'?'b':r.owner==='b'?'a':r.owner}))};
}
export function inspectImport(book,rows,profile=undefined){
  const seen=new Set(),ids=new Map(book.entries.map(x=>[x.id,x])),known=active(book.entries);
  const fingerprint=r=>[r.type,r.date,r.currency,r.amount,r.owner,norm(r.title)].join('|');
  const knownKeys=new Set(known.map(fingerprint));
  const ready=[],skip=[],conflicts=[],restricted=[];
  for(const r of rows){
    const key=fingerprint(r),existing=r.id&&ids.get(r.id);
    if(existing){
      if(existing.deleted||fingerprint(existing)===key)skip.push(r);else conflicts.push(r);
      continue;
    }
    if(profile!==undefined&&!canEdit(profile,r.owner)){restricted.push(r);continue}
    if((!r.id&&seen.has(key))||knownKeys.has(key)){skip.push(r);continue}
    if(r.monthly&&known.some(x=>x.date.slice(0,7)===r.date.slice(0,7)&&x.currency===r.currency&&x.amount===r.amount&&x.type===r.type&&(x.category===r.category||norm(x.title)===norm(r.title)))){
      conflicts.push(r);continue;
    }
    seen.add(key);ready.push(r);
  }
  return {ready,skip,conflicts,restricted};
}
export function applyImport(book,rows,profile=undefined){
  const check=inspectImport(book,rows,profile);
  for(const r of check.ready)put(book.entries,r);
  return check;
}
