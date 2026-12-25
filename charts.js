import {months,sum,series,esc,colors,number,totals} from './core.js';
import {state as s,period,amt,catOf,empty,act,link,btn} from './ui.js';
import {icon} from './icons.js';
const short=n=>n>=100000000?number(n/1000000)+' mil.':n>=100000?number(n/1000)+'k':number(n);
const dot=(color,text)=>`<span class="legend"><i style="background:${color}"></i>${text}</span>`;
const green='#00a580',orange='#ff916a';
function curve(values,max){
  const dx=600/(values.length-1),y=v=>200-200*v/max;
  return values.map((v,i)=>!i?`M0 ${y(v)}`:`C${(i-.55)*dx} ${y(values[i-1])} ${(i-.45)*dx} ${y(v)} ${i*dx} ${y(v)}`).join(' ');
}
export function chartData(rows) {
  const data=series(s.year?rows:rows.filter(r=>!r.monthly),period());
  let income=0,expense=0;
  return data.map((d,i)=>({income:income+=d.income,expense:expense+=d.expense,
    label:s.year?months[i]:`${i+1}. ${months[Number(s.month.slice(5))-1].toLowerCase()}`}));
}
export function lineChart(rows){
  const points=chartData(rows);
  const monthly=s.year?[]:rows.filter(r=>r.monthly),values=totals(monthly);
  const monthOnly=monthly.length?`<div class="monthly-note">Mesečni unosi bez tačnog dana · ${monthly.length}</div>`:'';
  const high=Math.max(0,...points.flatMap(p=>[p.income,p.expense]));
  const rough=high/4,base=10**Math.floor(Math.log10(rough||1)),scale=[1,1.25,1.5,2,2.5,3,4,5,6,7.5,8,10].find(n=>n*base>=rough);
  const max=Math.max(4,Math.ceil(scale*base)*4);
  const labels=points.map((p,i)=>{
    const last=i===points.length-1;
    if(!s.year&&i!==0&&!last&&((i+1)%5!==0||points.length-1-i<4))return '';
    return `<span style="left:${100*i/(points.length-1)}%">${s.year?months[i].slice(0,3):i+1+'.'}</span>`;
  }).join('');
  const draw=(key,color,opacity)=>{
    const d=curve(points.map(p=>p[key]),max);
    return `<defs><linearGradient id="area-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="${opacity}"/><stop offset="100%" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>
    <path d="${d} L600 200 H0Z" fill="url(#area-${key})"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  };
  return `<section class="panel flow">
    <div class="panel-title"><h2>Tok novca</h2><div class="legends">${dot(green,'Prihodi')}${dot(orange,'Troškovi')}</div></div>
    ${!high&&monthly.length?`<div class="monthly-data">${monthOnly}${[['Prihodi',values.income,green],['Troškovi',values.expense,orange]].map(([label,value,color])=>`<div><div class="row-top">${label} <b>${amt(value,true)}</b></div><div class="bar"><span style="width:${100*value/Math.max(values.income,values.expense,1)}%;background:${color}"></span></div></div>`).join('')}<p class="hint">Za ove iznose u tabeli nije naveden dan.</p></div>`:!high?empty('ChartSpline','Nema prihoda i troškova','Promeni period ili dodaj prvi unos.',btn('new','Novi unos','Plus')):
    `${monthly.length?'<div class="monthly-note">Grafikon prikazuje samo unose sa tačnim datumom.</div>':''}<div class="graph ${s.year?'annual':''}" data-max="${max}" tabindex="0" role="img" aria-label="Zbir prihoda i troškova od početka perioda. Koristi strelice levo i desno za detalje.">
      ${[4,3,2,1,0].map(i=>`<div class="gridline" style="top:${i*25}%"><span>${s.hide?'••':short((4-i)*max/4)}</span></div>`).join('')}
      <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">${draw('income',green,.18)}${draw('expense',orange,.16)}</svg>
      <div class="xaxis">${labels}</div>
      <div class="pointer" hidden><b class="point"></b><b class="point cost"></b><div class="tip"></div></div>
    </div>`}
  </section>`;
}
export function pointAt(graph,data,index){
  const point=data[index],x=index/(data.length-1)*100, max=Number(graph.dataset.max);
  if(!point)return;
  const p=graph.querySelector('.pointer');
  p.hidden=false;p.style.left=x+'%';graph.dataset.index=index;
  p.querySelector('.point').style.top=(100-100*point.income/max)+'%';
  p.querySelector('.cost').style.top=(100-100*point.expense/max)+'%';
  const tip=p.querySelector('.tip');
  tip.classList.toggle('left',x>50);
  tip.innerHTML=`<b>Do kraja ${s.year?'meseca · ': 'dana · '}${point.label}</b><div>${dot(green,'Prihodi')}${amt(point.income)}</div><div>${dot(orange,'Troškovi')}${amt(point.expense)}</div>`;
}
export function donut(split,full=false){
  const cats=split.filter(x=>x.amount>0),total=sum(cats);
  const groups=cats.length>5&&!full?[...cats.slice(0,4),{id:'',amount:sum(cats.slice(4))}]:cats;
  const circumference=2*Math.PI*78;
  let start=0;
  const parts=groups.map((c,i)=>{
    const ratio=c.amount/total,title=c.id?catOf(c.id).name:'Ostale kategorije',color=colors[i%colors.length],length=ratio*circumference;
    const gap=groups.length>1?Math.min(3.2,length*.3):0;
    const arc=`<circle cx="94" cy="94" r="78" fill="none" stroke="${color}" stroke-width="26" stroke-dasharray="${length-gap} ${circumference-length+gap}" stroke-dashoffset="${-start}" transform="rotate(-90 94 94)"><title>${esc(title)} · ${(ratio*100).toFixed(1)}%</title></circle>`;
    start+=length;
    const label=`<button class="legend-row" ${act(c.id?'drill':'breakdown',c.id)}>${dot(color,`<span>${esc(title)}</span>`)}${full?amt(c.amount):''}<b>${ratio<.005?'&lt;1':Math.round(ratio*100)}%</b></button>`;
    return {arc,label};
  });
  return `<section class="panel pie ${full?'expanded':''}">
    <div class="panel-title"><h2>Troškovi po kategorijama</h2>${!full?`<button type="button" class="icon-btn small" ${act('breakdown')} aria-label="Sve kategorije troškova">${icon('ArrowUpRight',19)}</button>`:''}</div>
    ${!total?empty('ChartPie','Još nema troškova','Ovde ćeš videti na šta najviše trošiš.'):
    `<div class="pie-body">
      <div class="donut"><svg viewBox="0 0 188 188" role="img" aria-label="Udeo troškova po kategorijama">${parts.map(x=>x.arc).join('')}</svg>
      <div><span>Ukupno</span><strong class="${number(total).length>9?'smaller':''}">${amt(total)}</strong><small>${s.currency}</small></div></div>
      <div class="key">${parts.map(x=>x.label).join('')}</div></div>`}
    </section>`;
}
