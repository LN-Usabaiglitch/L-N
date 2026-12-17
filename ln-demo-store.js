const key="ln-public-demo-v1";
const metadata={fromCache:false,hasPendingWrites:false};
const clone=value=>JSON.parse(JSON.stringify(value));
const handlers=new Set();
let data, canSave=true;
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Vientiane",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export async function loadDemo(){
 // Aggregate counts only, snapshot verified 2026-12-17 Asia/Vientiane.
 const totals={"2026-08-28":[2,1,1],"2026-08-29":[1,1,0],"2026-09-02":[1,0,1],"2026-09-08":[3,2,1],"2026-09-11":[1,1,0],"2026-09-12":[1,1,0],"2026-09-15":[1,0,0],"2026-09-19":[2,2,0],"2026-09-20":[2,0,0],"2026-09-21":[2,2,0],"2026-09-22":[3,0,1],"2026-09-23":[2,2,0],"2026-09-26":[1,0,1],"2026-09-27":[6,4,0],"2026-09-28":[5,2,1],"2026-09-29":[1,0,0],"2026-09-30":[2,1,0],"2026-10-01":[4,0,3],"2026-10-03":[1,0,0],"2026-10-04":[2,2,0],"2026-10-05":[3,3,0],"2026-10-06":[2,0,0],"2026-10-08":[1,0,0],"2026-10-10":[1,0,0],"2026-10-11":[2,1,0],"2026-10-12":[4,2,0],"2026-10-14":[1,1,0],"2026-10-15":[3,1,0],"2026-10-17":[3,1,0],"2026-10-18":[2,1,0],"2026-10-22":[2,0,0],"2026-10-24":[6,2,0],"2026-10-28":[1,0,0],"2026-10-29":[3,1,2],"2026-10-30":[1,0,0],"2026-10-31":[2,1,1],"2026-11-04":[2,0,0],"2026-11-05":[1,1,0],"2026-11-07":[1,0,0],"2026-11-08":[1,0,0],"2026-11-09":[1,0,1],"2026-11-13":[2,2,0],"2026-11-14":[2,0,0],"2026-11-16":[1,0,0],"2026-11-19":[1,0,0],"2026-11-20":[2,0,0],"2026-11-22":[1,0,0],"2026-11-23":[1,0,0],"2026-11-24":[6,5,0],"2026-11-25":[3,0,2],"2026-11-28":[3,2,0],"2026-11-29":[2,1,0],"2026-12-06":[1,1,0],"2026-12-07":[1,1,0],"2026-12-10":[4,1,0],"2026-12-11":[4,3,0],"2026-12-13":[2,0,0],"2026-12-16":[2,0,0],"2026-12-17":[1,0,0]};
 const customers={};let n=0;
 for(const [day,values] of Object.entries(totals).sort(([a],[b])=>a.localeCompare(b))){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Array.isArray(values)||!values.every(Number.isSafeInteger)) continue;
   const [total,open,sold]=values;
   for(let j=0;j<Math.max(0,Math.min(total,200));j++){
     const index=++n,id="demo-"+index,status=j<sold?"sold":j<sold+open?"open":"ອື່ນໆ";
     const phone=String(index).padStart(11,"0");
     customers[id]={name:"ລູກຄ້າຕົວຢ່າງ "+String(index).padStart(3,"0"),autoNum:index,phone,date:day,lastDate:day,by:"demo-recorder",status,history:[{d:day,t:index,st:status,by:"demo-recorder"}],demoSeed:true};
   }
 }
 const base={customers,ln_public_recorders:{"demo-recorder":{name:"ທີມ L‑N",active:true}},config:{app:{projects:[],statuses:["ອື່ນໆ"]}},ln_intake:{}};
 data=base;
 try{
   const prior=JSON.parse(localStorage.getItem(key)||"null");
   if(prior?.customers&&prior?.config&&prior?.ln_public_recorders) data=prior;
 }catch(_){ }
 const recorder=data.ln_public_recorders["demo-recorder"];
 if(recorder?.name==="ທີມຕົວຢ່າງ")recorder.name="ທີມ L‑N";
 const projects=data.config.app?.projects;
 if(Array.isArray(projects)) data.config.app.projects=projects.filter(p=>p!=="ໂຄງການຕົວຢ່າງ");
 return {seedCount:n,today:today()};
}
export function resetDemo(){try{localStorage.removeItem(key);}catch(_){} location.reload();}
export const db={path:[]};
export const collection=(ref,...parts)=>({path:[...ref.path,...parts]});
export const doc=(ref,...parts)=>collection(ref,...parts);
export const query=(ref,filter)=>({...ref,filter});
export const where=(field,op,v)=>({field,op,v});
export const serverTimestamp=()=>Date.now();
export const arrayUnion=(...values)=>({op:"union",values});
export const arrayRemove=(...values)=>({op:"remove",values});
function snapshot(ref){
 const [name,id]=ref.path;
 const rows=data[name]||{};
 const make=(id,row)=>({id,data:()=>row===undefined?undefined:clone(row)});
 if(id)return {...make(id,rows[id]),metadata};
 const docs=Object.entries(rows).filter(([,v])=>!ref.filter||v[ref.filter.field]===ref.filter.v).map(([id,value])=>make(id,value));
 return {docs,metadata};
}
export function onSnapshot(ref,options,callback,error){
 const update=()=>{try{callback(snapshot(ref));}catch(e){if(error)error(e);else throw e;}};
 handlers.add(update);queueMicrotask(()=>{if(handlers.has(update))update();});
 return ()=>handlers.delete(update);
}
function save(){
 try{localStorage.setItem(key,JSON.stringify(data));}catch(_){canSave=false;}
 for(const update of handlers)queueMicrotask(()=>{if(handlers.has(update))update();});
 if(!canSave)document.querySelector("#demo-local-warning").hidden=false;
}
export async function setDoc(ref,values,options={}){
 const [name,id]=ref.path;if(!id||!Object.hasOwn(data,name))throw new Error("ບໍ່ພົບລາຍການ");
 const out=options.merge?{...data[name][id]}:{};
 for(const [k,v] of Object.entries(values)){
  if(v?.op==="union") {const list=Array.isArray(out[k])?out[k]:[];out[k]=[...list,...v.values.filter(x=>!list.some(y=>JSON.stringify(y)===JSON.stringify(x)))];}
  else if(v?.op==="remove")out[k]=(Array.isArray(out[k])?out[k]:[]).filter(x=>!v.values.some(y=>JSON.stringify(y)===JSON.stringify(x)));
  else out[k]=v;
 }
 data[name][id]=out;save();
}
export async function addDoc(ref,values){const id="trial-"+(globalThis.crypto?.randomUUID?.()??(Date.now()+"-"+Math.random().toString(36).slice(2)));await setDoc(doc(ref,id),values);return{id};}
export async function updateDoc(ref,values){
 const [name,id]=ref.path;if(!data[name]?.[id])throw new Error("ບໍ່ພົບລາຍການ");
 await setDoc(ref,values,{merge:true});
}
