// Pure reporting functions. A sale belongs to the event date, never the customer's first-contact date.
export function eventKind(st){
  if(st==='sold')return 'sale';
  if(typeof st==='string'&&(/^(ຈອງ|ມັດຈຳ|ມັດຈໍາ|ວາງມັດຈຳ|ວາງມັດຈໍາ)/.test(st)))return 'reserve';
  return '';
}
function events(history){
  let prev='';
  return history.map(e=>{
    const k=eventKind(e.st), explicit=Object.hasOwn(e,'q'), q=Number(e.q);
    const count=explicit&&Number.isSafeInteger(q)&&q>0&&e.kind===k?q:0;
    const unknown=!explicit&&k==='sale'&&prev!=='sale';
    const result={...e,sale:k==='sale'?count:0,reserve:k==='reserve'?count:0,unknown:unknown?1:0};
    if(e.st)prev=k;
    return result;
  });
}
function sum(events){return events.reduce((a,e)=>({soldPlots:a.soldPlots+e.sale,reservedPlots:a.reservedPlots+e.reserve,unknown:a.unknown+e.unknown}),{soldPlots:0,reservedPlots:0,unknown:0});}
export function plotTotals(history){return sum(events(history));}
export function quantityText(p){return `ຂາຍ ${p.soldPlots} ຕອນ · ຈອງ ${p.reservedPlots} ຕອນ${p.unknown?' · ຍອດເກົ່າບໍ່ລະບຸຈຳນວນ':''}`;}
export function periodData(items,timeline,from,to,project,projOf,who,noProject,selectedDates=null){
  const all=[], by=new Map(), activity=[];
  const selected=selectedDates?new Set(selectedDates):null;
  const includesDate=d=>!!d&&d>=from&&d<=to&&(!selected||selected.has(d));
  const byOf=i=>i._by||i.by;
  for(const it of items){
    if(it.deleted)continue;
    const h=timeline(it), e=events(h).filter(x=>includesDate(x.d)&&(!project||(project===noProject?!(Array.isArray(x.pj)?x.pj:projOf(it)).length:(Array.isArray(x.pj)?x.pj:projOf(it)).includes(project))));
    if(!e.length)continue;
    const last=e.at(-1), totals=sum(e), first=h[0]?.d||it.date, fresh=includesDate(first);
    const row={...it,status:last.st||'open',_by:last.by||it.by,_first:first,_visit:h.findIndex(x=>x.d===last.d&&x.t===last.t)+1,_new:fresh,_note:last.n||'',_reportDate:last.d,_plots:totals};
    if(Array.isArray(last.pj))row.projects=last.pj;
    all.push(row);
    for(const a of e){
      const em=a.by||it.by||'', id=it.id||it;
      if(!by.has(em))by.set(em,{em,name:who(em),ids:new Set(),soldIds:new Set(),soldPlots:0,reservedPlots:0});
      const u=by.get(em);u.ids.add(id);u.soldPlots+=a.sale;u.reservedPlots+=a.reserve;if(a.sale||a.unknown)u.soldIds.add(id);
      activity.push(a);
    }
  }
  all.sort((a,b)=>Number(b._new)-Number(a._new)||a._reportDate.localeCompare(b._reportDate));
  const fresh=all.filter(r=>r._new),upd=all.filter(r=>!r._new), totals=sum(activity);
  const users=[...by.values()].map(u=>({em:u.em,name:u.name,n:u.ids.size,sold:u.soldIds.size,soldPlots:u.soldPlots,reservedPlots:u.reservedPlots})).sort((a,b)=>b.n-a.n);
  return {all,fresh,upd,users,byOf,...totals,sold:all.filter(r=>r._plots.soldPlots>0||r._plots.unknown).length,nop:all.filter(i=>i.nophone||!String(i.phone||'').replace(/\D/g,'')).length};
}

export function selectedPeriodData(items,timeline,dates,projOf,who,noProject){
  const days=[...new Set(dates)].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const D=periodData(items,timeline,days[0]||"9999-12-31",days.at(-1)||"0000-01-01",null,projOf,who,noProject,days);
  const counts=days.map(d=>({date:d,count:periodData(items,timeline,d,d,null,projOf,who,noProject).all.length}));
  return {...D,days,counts,d:days[0]||""};
}
export function shareCaption(period,total){
  return ["ລາຍງານລູກຄ້າ — U-SABAI LAND AND HOUSE", period+" ລູກຄ້າ "+total+" ຄົນ"].join("\n");
}
