const dateFmt = new Intl.DateTimeFormat("en-CA", {timeZone:"Asia/Vientiane",year:"numeric",month:"2-digit",day:"2-digit"});
export function localDay(d = new Date()) {
  const p = Object.fromEntries(dateFmt.formatToParts(d).map(x => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day;
}
export const validDay = s => typeof s === "string" && /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);
export const maskedPending = "ຮັບລາຍການແລ້ວ";
const safeTotal = n => Number.isSafeInteger(n) && n >= 0 && n <= 10000;
export function combinePublic(approved, received) {
  const rows = [];
  const keys = new Set([...Object.keys(approved), ...Object.keys(received)]);
  for (const date of [...keys].filter(validDay).sort().reverse()) {
    const [known, open, sold] = approved[date] || [0,0,0];
    if (![known,open,sold].every(safeTotal) || open + sold > known) continue;
    const total = Math.max(known, safeTotal(received[date]) ? received[date] : 0);
    for (let i = 0; i < total; i++) {
      const status = i < sold ? "sold" : i < sold + open ? "open" : i < known ? "ສະຖານະອື່ນ" : maskedPending;
      rows.push({id:"mask-"+date+"-"+(i+1),name:"ລູກຄ້າ "+String(i+1).padStart(2,"0"),
        phone:"",masked:true,date,lastDate:date,by:"",projects:[],note:"",source:"",status,
        history:[{d:date,st:status,t:i}]});
    }
  }
  return rows;
}
const s = x => typeof x === "string" ? x : "";
const phoneKey = p => s(p).replace(/\D/g,"").replace(/^(?:00)?856(20|30)(?=\d{7,8}$)/,"0$1");
const projectsOf = v => [...new Set((Array.isArray(v) ? v : s(v).split("\n")).map(s).map(x=>x.trim()).filter(Boolean))];
const ts = v => typeof v?.toMillis === "function" ? v.toMillis() : 0;
const sortDate = (a,b) => s(a.d).localeCompare(s(b.d)) || ((Number(a.t)||0) - (Number(b.t)||0));
const signature = e => JSON.stringify([e.d,s(e.st),s(e.n).trim(),projectsOf(e.pj).sort(),Number(e.q)||0]);
export function reconcilePrivate(customers, receipts, timeline, recorderName) {
  const ids = new Set(customers.map(c=>c.id));
  const out = customers.filter(c=>!c.deleted).map(c=>({...c,history:timeline(c),_receiptIds:[]}));
  const byPhone = new Map();
  for (const c of out.slice().sort((a,b)=>s(a.date).localeCompare(s(b.date)))) {
    const key = c.nophone ? "" : phoneKey(c.phone);
    if (key && !byPhone.has(key)) byPhone.set(key,c);
  }
  for (const r of receipts.slice().sort((a,b)=>ts(a.createdAt)-ts(b.createdAt) || s(a.id).localeCompare(s(b.id)))) {
    if (r.status !== "pending" || ids.has("intake_"+r.id)) continue;
    const time = ts(r.createdAt);
    const day = validDay(r.date) ? r.date : time ? localDay(new Date(time)) : "";
    if (!day) continue;
    const phone = r.noPhone ? "" : phoneKey(r.phone);
    const status = s(r.customerStatus) || "open";
    const pj = projectsOf(r.plot), source=s(r.source), note=s(r.note), by=recorderName(r.recorderId);
    const e={receiptId:r.id,d:day,t:time,st:status,pj,n:note,by,source};
    if (Number.isSafeInteger(r.quantity) && r.quantity > 0 && ["sale","reserve"].includes(r.quantityKind)) {
      e.q=r.quantity;e.kind=r.quantityKind;
    }
    const c = phone ? byPhone.get(phone) : null;
    if (!c) {
      const row={id:"receipt-"+r.id,name:s(r.name),phone:s(r.phone),nophone:!!r.noPhone, status,
        by,source,note,projects:pj,date:day,lastDate:day,history:[e],createdAt:r.createdAt,receivedOnly:true,_receiptIds:[r.id]};
      out.push(row);if(phone)byPhone.set(phone,row);
      continue;
    }
    c._receiptIds.push(r.id);
    if (c.history.some(old=>old.receiptId===r.id)) continue;
    c.history=[...c.history,e].sort(sortDate);
    c.date=c.history[0].d;
    const last=c.history[c.history.length-1];
    c.lastDate=last.d;
    if (last===e) Object.assign(c,{status,source,note,projects:pj,updatedAt:r.createdAt});
  }
  return out;
}
