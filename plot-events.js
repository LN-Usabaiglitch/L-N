// Each explicitly entered quantity belongs to one contact/transaction event.
// Historical statuses without a quantity never imply one plot.
export function plotKind(status){
  if(status==="sold") return "sale";
  return typeof status==="string" && /^(ຈອງ|ມັດຈ[ຳໍ]າ?|ວາງມັດຈ[ຳໍ]າ?)/u.test(status) ? "reserve" : "";
}
export function parsePlotCount(value,status){
  const raw=String(value??"").trim();
  if(!raw) return null;
  if(!/^\d+$/.test(raw) || Number(raw)>100000) throw new Error("ຈຳນວນຕອນຕ້ອງເປັນເລກເຕັມ 0–100000");
  const count=Number(raw);
  if(count>0 && !plotKind(status)) throw new Error("ເລືອກສະຖານະຈອງ ຫຼື ປິດຍອດຂາຍກ່ອນ");
  return count;
}
export function withPlotCount(event,count){
  const kind=plotKind(event.st);
  return kind && count!==null ? {...event,plotCount:count,plotKind:kind} : event;
}
export function validPlotCount(event){
  return plotKind(event.st) && event.plotKind===plotKind(event.st) &&
    Number.isSafeInteger(event.plotCount) && event.plotCount>=0 && event.plotCount<=100000
    ? event.plotCount : 0;
}
export function updateLastPlotCount(history,{previousStatus,status,count,date,by,projects,time}){
  if(count===null || !plotKind(status)) return null;
  const list=[...history];
  const last=list.at(-1);
  if(last && plotKind(previousStatus)===plotKind(status) && plotKind(last.st)===plotKind(status)){
    list[list.length-1]=withPlotCount(last,count);
    return list;
  }
  if(count===0) return null;
  const entry={d:date,st:status,by,t:time,pj:projects};
  return [...list,withPlotCount(entry,count)];
}
export function totalsForPlots(records,timeline,{day="",month="",project="all",noProject=""}={}){
  const totals={sold:0,reserved:0};
  for(const record of records){
    if(record.deleted) continue;
    for(const event of timeline(record)){
      if(!event.d || (day && event.d!==day) || (month && month!=="all" && !event.d.startsWith(month))) continue;
      // Do not assign the full quantity to every project on a multi-project event.
      if(project!=="all"){
        const p=Array.isArray(event.pj)?[...new Set(event.pj.filter(Boolean))]:[];
        if(project===noProject?p.length!==0:p.length!==1||p[0]!==project) continue;
      }
      const n=validPlotCount(event);
      if(event.plotKind==="sale")totals.sold+=n;
      if(event.plotKind==="reserve")totals.reserved+=n;
    }
  }
  return totals;
}
