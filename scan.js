import {state as s,myProfile,btn,link,catOpts,displayName,opts,currenciesOpts,dateLabel} from './ui.js';
import {esc,number,inputAmount,parseAmount,active,today,requireEdit,sum} from './core.js';
import {modal,form,field,input,err,dialog,receiptGroups} from './forms.js';
import {fetchInvoice,readInvoice,readTextReceipt,categorize,rememberCategory,existingReceipt,categorizer,saveReceipt} from './receipts.js';
import {icon} from './icons.js';

let stop=()=>{};
let draft=null;
export function clearScanner(){stop();stop=()=>{};draft=null}
export function pauseScanner(){
  if(dialog.querySelector('.camera.active')){clearScanner();scanner(false)}
}
export function scanner(auto=true){
  clearScanner();
  requireEdit(myProfile(),'both');
  modal('Skeniraj račun',`<div class="scan-options">
    <div class="camera" hidden><video playsinline muted autoplay></video><span></span></div>
    <div class="scan-status" role="status">Usmeri kameru na QR kod pri dnu fiskalnog računa.</div>
    ${err()}
    <button type="button" class="secondary" id="text-only" hidden>Pročitaj tekst sa slike</button>
    ${btn('camera','Uključi kameru','ReceiptText','primary')}
    <div class="photo-actions">${btn('capture','Slikaj račun','ReceiptText')}${btn('photo','Izaberi sliku','Upload')}</div>
    <input hidden tabindex="-1" type="file" accept="image/*" capture="environment" id="capture">
    <input hidden tabindex="-1" type="file" accept="image/*" id="photo">
    <details><summary>Veza ili tekst sa računa</summary>
      <form data-form="scan-link"><textarea aria-label="Veza ili tekst sa računa" name="value" rows="3" placeholder="Nalepi vezu iz QR koda ili kopirani tekst računa" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="60000" required></textarea>
      <button type="submit" class="secondary">Pročitaj račun</button></form>
    </details>
    ${s.demo?btn('sample','Probaj sa primerom','ShoppingBasket','secondary'):''}
    <p class="hint">QR kod se proverava kod Poreske uprave preko Mirne kase. Slika ostaje na uređaju. Pre čuvanja možeš da pregledaš sve artikle.</p>
    ${link('new','Ručni unos')}
  </div>`,'scan-dialog');
  const box=dialog.querySelector('.scan-options'),camera=box.querySelector('.camera'),video=camera.querySelector('video');
  const status=box.querySelector('[role=status]'),error=box.querySelector('.error'),start=box.querySelector('[data-act=camera]');
  const controls=box.querySelectorAll('button,textarea,summary');
  let worker,stream,timer,busy=false,attempt=0;
  const controller=new AbortController();
  const live=()=>!controller.signal.aborted&&box.isConnected&&dialog.open;
  function release(){
    attempt++;clearTimeout(timer);
    if(stream)for(const track of stream.getTracks())track.stop();
    stream=null;video.srcObject=null;camera.classList.remove('active');camera.hidden=true;
    worker?.terminate();worker=null;
  }
  stop=()=>{controller.abort();release()};
  function progress(message){
    status.textContent=message;error.hidden=true;busy=true;
    controls.forEach(el=>el.disabled=true);
  }
  function failure(e){
    if(!live())return;
    release();busy=false;start.hidden=false;
    controls.forEach(el=>el.disabled=false);
    status.textContent='Pokušaj ponovo ili izaberi drugi način unosa.';
    error.hidden=false;error.textContent=e.message;
  }
  const textOnly=box.querySelector('#text-only');
  const code=async (value,photo)=>{
    release();progress('Preuzimam podatke sa fiskalnog računa…');
    try{
      const row=await fetchInvoice(value,s.device,controller.signal);
      if(live())review(row);
    }catch(e){
      failure(e);
      if(live()&&photo){
        textOnly.hidden=false;
        textOnly.onclick=()=>{textOnly.hidden=true;readText(photo)};
      }
    }
  };
  const pixels=(source,max,cropped=false)=>{
    const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
    const width=cropped?Math.min(w,h):w,height=cropped?width:h;
    const scale=Math.min(1,max/Math.max(width,height));
    const c=document.createElement('canvas');
    c.width=Math.round(width*scale);c.height=Math.round(height*scale);
    const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(source,(w-width)/2,(h-height)/2,width,height,0,0,c.width,c.height);
    return c;
  };
  function analyze(c,callback){
    worker??=new Worker(new URL('./receipt-worker.js',import.meta.url));
    worker.onerror=()=>failure(Error('Čitač nije dostupan. Ponovo otvori aplikaciju dok si na mreži.'));
    worker.onmessage=({data})=>{
      if(!live())return;
      if(data.failed)return failure(Error('Pokušaj sa jasnijom fotografijom ili nalepi vezu iz koda.'));
      callback(data.code);
    };
    const image=c.getContext('2d').getImageData(0,0,c.width,c.height);
    worker.postMessage({image},[image.data.buffer]);
  }
  function frame(){
    if(!live()||!stream)return;
    if(document.hidden){pauseScanner();return}
    try{
      if(video.readyState<2||!video.videoWidth){timer=setTimeout(frame,220);return}
      analyze(pixels(video,1200,true),result=>{if(result)code(result);else timer=setTimeout(frame,180)});
    }catch{failure(Error('Ne mogu da pročitam snimak. Izaberi fotografiju.'))}
  }
  async function openCamera(){
    release();
    textOnly.hidden=true;
    const id=attempt;
    start.hidden=true;error.hidden=true;
    try{
      const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
      if(!live()||id!==attempt||document.hidden){feed.getTracks().forEach(t=>t.stop());start.hidden=false;return}
      stream=feed;video.srcObject=feed;camera.hidden=false;camera.classList.add('active');
      status.textContent='Približi QR kod tako da ceo stane u okvir.';
      await video.play();frame();
    }catch{
      if(live()&&id===attempt)failure(Error('Kamera nije dostupna. Dozvoli pristup kameri u pregledaču ili izaberi sliku računa.'));
    }
  }
  async function readFile(file){
    if(!file||!live())return;
    textOnly.hidden=true;
    release();progress('Tražim QR kod na fotografiji…');
    if(file.size>24000000||!/^image\/(jpeg|png|webp|heic|heif|avif|bmp)$/i.test(file.type))
      return failure(Error('Izaberi fotografiju računa do 24 MB, po mogućnosti JPG ili PNG.'));
    const blob=URL.createObjectURL(file),img=new Image();
    try{
      img.src=blob;await img.decode();
      if(!live())return;
      const c=pixels(img,2600);
      analyze(pixels(img,1700),result=>{
        if(result&&/^https:\/\/suf\.purs\.gov\.rs\/v\/?\?/i.test(result)&&s.device)
          return code(result,c);
        readText(c);
      });
    }catch{failure(Error('Slika se ne otvara. Pokušaj sa JPG ili PNG fotografijom.'))}
    finally{URL.revokeObjectURL(blob)}
  }
  for(const el of box.querySelectorAll('input[type=file]'))el.onchange=()=>{readFile(el.files[0]);el.value=''};
  for(const name of ['photo','capture'])box.querySelector('[data-act='+name+']').onclick=()=>{
    if(busy)return;
    release();start.hidden=false;box.querySelector('#'+name).click();
  };
  start.onclick=openCamera;
  box.querySelector('form').onsubmit=e=>{
    e.preventDefault();e.stopPropagation();if(busy)return;
    const value=e.target.elements.value.value.trim();
    if(/^https?:/i.test(value))code(value);else pasted(value);
  };
  if(s.demo)box.querySelector('[data-act=sample]').onclick=()=>review(sample());
  if(auto&&!s.demo&&navigator.mediaDevices?.getUserMedia)openCamera();
  function pasted(value){
    try{review(readTextReceipt(value,s.currency))}catch(e){failure(e)}
  }
  async function readText(c){
    worker??=new Worker(new URL('./receipt-worker.js',import.meta.url));
    progress('Čitam tekst na uređaju. Prvi put preuzimam čitač za srpski jezik…');
    try{
      const png=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      const photo=await png.arrayBuffer();
      if(!live())return;
      worker.onmessage=({data})=>{
        if(!live())return;
        clearTimeout(timer);
        if(data.failed)return failure(Error('Čitač teksta nije dostupan. Proveri vezu i pokušaj ponovo ili nalepi tekst računa.'));
        pasted(data.text);
      };
      timer=setTimeout(()=>failure(Error('Čitanje je predugo trajalo. Iseci fotografiju oko računa i pokušaj ponovo.')),90000);
      worker.postMessage({photo},[photo]);
    }catch{failure(Error('Slika je prevelika. Pokušaj sa manjom fotografijom.'))}
  }
}

function sample(){
  const row=readInvoice({isValid:true,invoiceRequest:{invoiceType:0,transactionType:0,locationName:'Primer market',payments:[{paymentType:2}],
    items:[['Mleko',2,180],['Hleb',1,120],['Pileće meso',1,1200],['Jabuke',2,160],['Deterdžent',1,1500],['Šampon',1,1000]]
      .map(([name,quantity,unitPrice])=>({name,quantity,unitPrice,totalPrice:quantity*unitPrice}))},
    invoiceResult:{invoiceNumber:'DEMO0001-DEMO0001-1',totalAmount:4500,sdcTime:today()+'T12:00:00'}});
  return row;
}

const newItem=()=>({name:'',quantity:1,unit:0,amount:0,category:'other'});
function lineHTML(i,photo){
  const category=`<select class="item-cat" aria-label="Kategorija artikla · ${esc(i.name)}">${catOpts('expense',i.category)}</select>`;
  if(!photo)return `<div class="receipt-line item"><div><b>${esc(i.name)}</b>
    <small>${String(i.quantity).replace('.',',')} × ${number(i.unit)}</small></div>
    <b>${number(i.amount)}</b>${category}</div>`;
  return `<div class="item photo-item">
    <input aria-label="Naziv artikla" class="item-name" required maxlength="2048" placeholder="Naziv artikla" value="${esc(i.name)}">
    <button type="button" aria-label="Ukloni artikal" class="icon-btn remove-line">${icon('Trash2',17)}</button>
    <div class="pair">
      ${field('Količina',`<input class="item-qty" required inputmode="decimal" value="${String(i.quantity).replace('.',',')}">`)}
      ${field('Iznos stavke',`<input class="item-amount" required inputmode="decimal" placeholder="0,00" value="${inputAmount(i.amount)||'0'}">`)}
    </div>${category}</div>`;
}
function lineValues(line,remember){
  const old=line.receiptItem;
  const i=rememberCategory(old,line.querySelector('.item-cat').value,remember);
  if(!line.querySelector('.item-name'))return i;
  const amount=parseAmount(line.querySelector('.item-amount').value);
  const quantity=Number(line.querySelector('.item-qty').value.replace(',','.'));
  const name=line.querySelector('.item-name').value.trim();
  return {...i,name,quantity,amount,unit:quantity===old.quantity&&amount===old.amount?old.unit:Math.round(amount/quantity)};
}
function rowValues(target,remember=false){
  const get=name=>target.elements[name].value.trim();
  const single=get('mode')==='single';
  const photo=draft.receipt.source==='photo';
  const items=[...target.querySelectorAll('.item')].map(line=>lineValues(line,!single&&remember));
  return {...draft,title:get('title'),owner:get('owner'),note:get('note'),category:get('category'),
    ...(photo?{date:get('date'),amount:parseAmount(get('amount')),currency:get('currency')}:{}),
    receipt:{...draft.receipt,single,items}};
}
export function commitScan(target,book,profile){
  if(!draft||target!==dialog.querySelector('form[data-form="receipt"]'))throw Error('Ponovo otvori račun.');
  const row=rowValues(target,target.elements.learn.checked);
  if(!row.id&&!row.receipt.number){
    const duplicate=active(book.entries).find(x=>x.type==='expense'&&x.date===row.date&&x.amount===row.amount&&x.currency===row.currency);
    if(duplicate){
      const warn=target.querySelector('.possible-copy');
      if(warn.hidden||!target.elements.confirmCopy.checked){
        warn.hidden=false;
        warn.querySelector('span').textContent='Isti datum i iznos ima unos „'+duplicate.title+'”. Ovo je druga kupovina.';
        throw Error('Proveri da li je trošak već unet. Ako je druga kupovina, potvrdi ispod.');
      }
    }
  }
  return saveReceipt(book,row,profile);
}
export function review(row){
  clearScanner();
  if(!row.id){
    const found=existingReceipt(s.book,row);
    if(found)return modal('Račun već postoji',`<p>Ovaj račun je već evidentiran. Novi trošak nije dodat.</p>
      <div class="receipt-top"><div><h3>${esc(found.title)}</h3><small>${dateLabel(found.date)} · ${displayName(found.owner)}</small></div>
      <strong>${s.hide?'••••':number(found.amount)} ${found.currency}</strong></div>
      <div class="form-actions">${btn('detail','Pogledaj račun','ReceiptText','primary',found.id)}</div>`);
    row=categorize(row,s.book,myProfile());
  }
  requireEdit(myProfile(),row.owner);
  draft=structuredClone(row);
  const {receipt:r}=row,photo=r.source==='photo',me=myProfile();
  const editing=!!row.id;
  form(editing?'Izmeni račun':'Pregled računa','receipt',`
    ${s.demo?'<div class="demo-note">Probni prikaz · unos je privremen.</div>':''}
    ${photo?`<div class="notice warn">Proveri pročitane artikle i ukupan iznos pre čuvanja. Na slici mogu da nedostaju podaci.</div>`:
      `<div class="receipt-top"><div><small>${dateLabel(row.date)}${r.payment?' · '+esc(r.payment):''}</small><h3>${esc(row.title)}</h3></div><strong>${number(row.amount)} RSD</strong></div>`}
    <div class="pair">
      ${photo||editing?field('Prodavnica',input('title',row.title,'required maxlength="120"')):input('title',row.title,'type="hidden"')}
      ${field('Čiji je unos',`<select name="owner">${opts([[me,s.book.settings.names[me]],['both','Zajednički']],row.owner)}</select>`)}
    </div>
    ${photo?field('Datum',input('date',row.date,'type="date" required min="1900-01-01" max="2199-12-31"'))+
      `<div class="pair amount-pair">${field('Ukupno sa računa',input('amount',inputAmount(row.amount),'required inputmode="decimal" placeholder="0,00"'))}
        ${field('Valuta',`<select name="currency">${currenciesOpts(row.currency)}</select>`)}</div>`:''}
    <div class="type-tabs receipt-modes">
      <label><input name="mode" type="radio" value="split" ${r.single?'':'checked'}><span>Po artiklima</span></label>
      <label><input name="mode" type="radio" value="single" ${r.single?'checked':''}><span>Jedna kategorija</span></label>
    </div>
    <div class="whole-receipt">${field('Za ceo račun',`<select name="category">${catOpts('expense',row.category)}</select>`)}</div>
    <div class="scan-breakdown"></div>
    <details class="item-review" ${photo?'open':''}>
      <summary>Pregledaj artikle <span></span></summary>
      <div class="receipt-list"></div>
      ${photo?'<button type="button" class="secondary add-line">+ Dodaj artikal</button>':''}
      <label class="check-label"><input type="checkbox" name="learn" checked>Zapamti moje ispravke kategorija za ubuduće</label>
    </details>
    <p class="receipt-check hint" aria-live="polite"></p>
    ${field('Opis (opciono)',`<textarea name="note" rows="1" maxlength="1500" placeholder="Dodaj napomenu">${esc(row.note)}</textarea>`)}
    <label class="possible-copy check-label" hidden><input type="checkbox" name="confirmCopy"><span></span></label>`,
    editing?'Sačuvaj izmene':'Sačuvaj trošak','wide receipt-editor');
  const target=dialog.querySelector('form'),list=target.querySelector('.receipt-list');
  const check=target.querySelector('.receipt-check'),suggest=categorizer(s.book);
  function update(){
    const next=rowValues(target),{single,items}=next.receipt,total=sum(items);
    target.classList.toggle('single-category',single);
    target.querySelector('.whole-receipt').hidden=!single;
    target.querySelector('.item-review summary span').textContent='('+items.length+')';
    target.querySelector('.scan-breakdown').innerHTML=!single&&Number.isSafeInteger(total)?receiptGroups(next):'';
    check.classList.toggle('negative',total!==next.amount);
    const count=items.filter(x=>x.category==='other').length;
    check.textContent=photo?`Zbir artikala · ${Number.isSafeInteger(total)?number(total):'—'} ${next.currency}${total!==next.amount?' · Proveri iznose.':''}`:
      single?'Svi artikli ostaju sačuvani.':count?'U kategoriji „Ostalo” ima još stavki za proveru ('+count+').':'';
    check.hidden=!check.textContent;
  }
  function add(i){
    list.insertAdjacentHTML('beforeend',lineHTML(i,photo));
    const line=list.lastElementChild;
    line.receiptItem=i;
    if(photo){
      line.querySelector('.remove-line').onclick=()=>{line.remove();update()};
      line.querySelector('.item-name').onchange=e=>{
        if(!line.dataset.manual)line.querySelector('.item-cat').value=suggest({name:e.target.value},target.elements.title.value);
      };
      line.querySelector('.item-cat').onchange=()=>{line.dataset.manual='yes'};
    }
  }
  r.items.forEach(add);
  if(photo)target.querySelector('.add-line').onclick=()=>{add(newItem());update();list.lastElementChild.querySelector('input').focus()};
  target.oninput=e=>{
    if(e.target.name!=='confirmCopy'){target.querySelector('.possible-copy').hidden=true;target.elements.confirmCopy.checked=false}
    if(e.target.matches('input.item-amount,[name=amount]'))update();
  };
  target.onchange=update;update();
}
