// All entries here are fictional and only exist in the temporary tour.
import {newBook,put,pad,monthKey,shift,daysIn,savePlan} from './core.js';
export function example(){
  const book=newBook('Ana','Marko');
  const now=monthKey(new Date());
  for(let back=14;back>=0;back--){
    const m=shift(now,-back),factor=back?1+Math.sin(back*2.15)*0.15:1;
    function entry(d,title,n,category,owner='both',type='expense',note=''){
      const amount=Math.round(n*(type==='income'?2-factor:factor)/5)*500;
      put(book.entries,{title,amount,category,owner,type,note,currency:'RSD',date:m+'-'+pad(Math.min(daysIn(m),d))});
    }
    entry(1,'Plata',86000,'salary','a','income','Prvi deo');
    entry(1,'Mesečna karta',3400,'transport','a');
    entry(2,'Maxi',4280,'food','both','expense','Nedeljna nabavka');
    entry(3,'Kirija',48000,'rent');
    entry(4,'Dodatni projekat',18000,'side','b','income');
    entry(4,'Pijaca',2600,'food');
    entry(5,'Teretana',3600,'sport','b');
    entry(6,'Kafa',620,'food','a');
    entry(7,'Rata kredita',12000,'loan','b','debt');
    entry(8,'Gorivo',6850,'fuel','b');
    entry(8,'Plata',78000,'salary','b','income','Prvi deo');
    entry(9,'Internet',3290,'bills');
    entry(10,'Račun za struju',6750,'bills');
    entry(11,'Fond za odmor',15000,'save','both','saving');
    entry(12,'Lidl',7280,'food');
    entry(13,'Ručak',3400,'food','b');
    entry(14,'Poklon za rođendan',4500,'gifts','a');
    entry(14,'Honorar',12500,'side','a','income');
    entry(15,'Pretplata za filmove',1250,'fun','both');
    entry(16,'Infostan',7200,'bills','both');
    entry(16,'Plata',46500,'salary','a','income','Drugi deo');
    entry(17,'Investicioni fond',20000,'invest','a','investment');
    entry(17,'Gorivo',5200,'fuel','b');
    entry(18,'Večera',3350,'food');
    entry(19,'Bioskop',1800,'fun');
    entry(20,'Prevoz',1280,'transport','b');
    entry(21,'Plata',34000,'salary','b','income','Drugi deo');
    entry(21,'Nabavka za kuću',3800,'home');
    entry(22,'Edukacija',4200,'education','b');
    entry(22,'Štednja',10000,'save','b','saving');
    entry(23,'NIS Petrol',4500,'fuel','b','expense','Gorivo');
    entry(23,'Dizajn sajta',17500,'side','a','income','Završen projekat');
    entry(24,'Maxi',3250,'food','both','expense','Namirnice za kuću');
    for(const [category,n,owner] of [['food',40000],['rent',48000],['fuel',22000,'b'],['bills',20000],['sport',5000,'b'],['gifts',7000,'a'],['transport',6000],['fun',5000],['home',8000],['education',5000,'b']]){
      savePlan(book,{category,amount:n*100,currency:'RSD',owner:owner||'both',month:m});
    }
  }
  return book;
}
