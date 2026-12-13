/* ══════════════════════════════════════════════════
   ຄ່າຕັ້ງທັງໝົດຢູ່ໄຟລ໌ config.js — ແກ້ຢູ່ນັ້ນ
   ══════════════════════════════════════════════════ */
import { FIREBASE_CONFIG } from "./config.js?v=2";

/* ═══════ 3) ລາຍຊື່ໂຄງການ — ຈັດການໄດ້ໃນແຖບ “ຜູ້ດູແລ” ═══════ */
let PROJECTS = [];
/* ═══════════════════════════════════════════════ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, setPersistence, inMemoryPersistence }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { periodData, quantityText, plotTotals, eventKind, selectedPeriodData, shareCaption } from "./ln-standard-report.js?v=1";
import { initializeFirestore, memoryLocalCache, collection, doc, onSnapshot, serverTimestamp, writeBatch, addDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = s => document.querySelector(s);
const esc = s => String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const LS = { get(k){try{return localStorage.getItem(k)}catch(_){return null}},
             set(k,v){try{localStorage.setItem(k,v)}catch(_){}} };

if (FIREBASE_CONFIG.apiKey.startsWith("PASTE")){ $("#setup").classList.add("on"); throw new Error("no config"); }

const publicApp = initializeApp(FIREBASE_CONFIG,"ln-template-public");
const auth = getAuth(publicApp);
const sessionReady=setPersistence(auth,inMemoryPersistence);
const db=initializeFirestore(publicApp,{localCache:memoryLocalCache()});
let items=[],staff=[],connected=false;
let addStatus="open",editStatus="open",listFilter="all",addSource="",editSource="";
const staffOf=()=>null;
const picOf=()=>"";
let recorderSelection="",recorderUntil=0,recorderVersion=0;
const recorderChoices=()=>staff.filter(s=>s.active!==false);
function setRecorder(id){
  recorderSelection=recorderChoices().some(s=>s.id===id)?id:"";
  recorderUntil=recorderSelection?Date.now()+5*60*1000:0;
  recorderVersion++;$("#recorder").value=recorderSelection;
}
function currentRecorder(){
  if(recorderSelection&&(Date.now()>=recorderUntil||!recorderChoices().some(s=>s.id===recorderSelection)))setRecorder("");
  return recorderChoices().find(s=>s.id===recorderSelection)||null;
}
const actor=()=>currentRecorder()?.name||"";
function refreshRecorderChoices(){
  for(const id of ["#recorder","#recorder-pick"]){
    const sel=$(id),prev=id==="#recorder"?recorderSelection:sel.value;
    sel.replaceChildren(new Option("ເລືອກຊື່",""),...recorderChoices().map(s=>new Option(s.name,s.id)));
    sel.value=recorderChoices().some(s=>s.id===prev)?prev:"";
  }
  if(recorderSelection&&!recorderChoices().some(s=>s.id===recorderSelection))setRecorder("");
  const list=$("#stafflist");list.replaceChildren();
  if(!recorderChoices().length)list.textContent="ຍັງບໍ່ມີຊື່ຜູ້ບັນທຶກ";
  for(const recorder of recorderChoices()){
    const p=document.createElement("p");p.className="item";p.textContent=recorder.name;list.append(p);
  }
}
function askRecorder(){
  refreshRecorderChoices();
  const d=$("#recorder-dialog");if(!d.open)d.showModal();
}
async function publicSession(){
  await sessionReady;const u=auth.currentUser||(await signInAnonymously(auth)).user;
  if(!u.isAnonymous)throw Error("ກະລຸນາໂຫຼດໜ້າໃໝ່");
  return u;
}
const needRecorder=()=>connected;
let saving=false;

/* ── ໄອຄອນຄົນ (ສີດຳ) ໃຊ້ແທນຕົວອັກສອນຫຍໍ້ ── */
const PERSON=`<svg class="ico-p" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.2a5.1 5.1 0 1 0 0-10.2 5.1 5.1 0 0 0 0 10.2Zm0 1.9c-4.5 0-8.2 2.3-8.2 5.1V22h16.4v-2.8c0-2.8-3.7-5.1-8.2-5.1Z"/></svg>`;

/* ── ຈັດຮູບແບບເບີໂທ: 02056997280 → 020 5699 7280 ── */
const PH_PREFIX="020";
const NOPHONE="ບໍ່ມີເບີ";
const digitsOf=p=>String(p??"").replace(/\D/g,"");
const isNoPhone=it=>!!it.nophone||!digitsOf(it.phone);
/* ເບີຖືກຕ້ອງ: ສ່ວນຫຼັງລະຫັດນຳໜ້າ ຕ້ອງ 7 ໂຕຂຶ້ນໄປ */
function phoneOk(v){
  const d=digitsOf(v);
  if(!d) return false;
  const sub=d.startsWith("0")?d.slice(3):d;
  return sub.length>=7;
}
function samePhone(a,b){const x=digitsOf(a),y=digitsOf(b);return !!x&&x===y;}
function findByPhone(v){const d=digitsOf(v);if(!d)return null;
  return alive().find(i=>digitsOf(i.phone)===d)||null;}

function fmtPhone(p){
  const d=String(p??"").replace(/\D/g,"");
  if(!d) return NOPHONE;
  if(d.length===11&&d.startsWith("0")) return `${d.slice(0,3)} ${d.slice(3,7)} ${d.slice(7)}`;
  if(d.length===10&&d.startsWith("0")) return `${d.slice(0,3)} ${d.slice(3,6)} ${d.slice(6)}`;
  return String(p??"");
}
/* ── ຕົວເລກ + ຄຳວ່າ “ຄົນ” ── */
const nPeople=n=>`${n}<i class="unit">ຄົນ</i>`;

/* ── ສີປະຈຳແຕ່ລະລາຍການ (ໂຄງການ / ພະນັກງານ) ── */
const PALETTE=["#C4620E","#16255A","#2E6B4C","#8A2BE2","#0E7490","#B3261E","#B7791F","#4C51BF","#0F766E","#9D174D"];
const colorOf=(s,i)=>PALETTE[(i>=0?i:0)%PALETTE.length];

/* ══════════════════════════════════════════════════════════════
   ລາຍການເລືອກທີ່ແກ້ໄຂໄດ້: ສະຖານະ + ເຫັນໂຄສະນາຈາກໃສ
   - ບໍ່ມີລາຍການຫຼັກທີ່ລັອກໄວ້ — ລຶບ / ເພີ່ມໄດ້ທຸກລາຍການ
   - ລູກຄ້າເກົ່າທີ່ໃຊ້ລາຍການທີ່ຖືກລຶບ ຍັງສະແດງຄືເກົ່າ
   ══════════════════════════════════════════════════════════════ */
/* ສອງສະຖານະເດີມເກັບໃນຖານຂໍ້ມູນເປັນລະຫັດ open / sold (ຂໍ້ມູນເກົ່າຈຶ່ງບໍ່ປ່ຽນ) */
const RESERVED="ຈອງແລ້ວ";
const BUILTIN={open:"ສົນໃຈ / ຖາມ",sold:"ປິດຍອດຂາຍແລ້ວ"};
const idOfLabel=l=>l===BUILTIN.open?"open":(l===BUILTIN.sold?"sold":l);
let STATUS_LIST=[BUILTIN.open,BUILTIN.sold];          /* ປ້າຍທັງໝົດ ຕາມລຳດັບ */
const DEFAULT_SOURCES=["ເພຈ Facebook","ປ້າຍໂຄສະນາ","ອື່ນໆ"];
let SOURCES=[...DEFAULT_SOURCES];
const NOSRC="ບໍ່ໄດ້ລະບຸ";
let cfgHas={statusList:false,sources:false,projects:false};

const allStatus=()=>[...new Set([...STATUS_LIST,RESERVED,BUILTIN.sold])].map(l=>({id:idOfLabel(l),label:l}));
const statusLabel=id=>BUILTIN[id||"open"]||id;
const statusClass=id=>id==="sold"?"sold":(id==="open"?"open":"other");
/* ຄ່າເລີ່ມຕົ້ນຕອນບັນທຶກ: “ສົນໃຈ / ຖາມ” ຖ້າຍັງມີ — ບໍ່ເລືອກ “ປິດຍອດ” ເອງເດັດຂາດ */
function defStatus(){
  const ids=allStatus().map(x=>x.id);
  if(ids.includes("open")) return "open";
  return ids.find(x=>x!=="sold")||ids[0]||"open";
}
const ST_PALETTE=["#C4620E","#8A2BE2","#0E7490","#B3261E","#B7791F","#4C51BF","#0F766E","#9D174D","#A16207","#475569"];
const hashIdx=(s,n)=>{let h=0;for(const ch of String(s))h=(h*31+ch.codePointAt(0))>>>0;return h%n;};
function statusColor(id){
  id=id||"open";
  if(id==="sold") return "#2E6B4C";
  if(id==="open") return "#16255A";
  const custom=allStatus().filter(x=>x.id!=="open"&&x.id!=="sold").map(x=>x.id);
  const i=custom.indexOf(id);
  return ST_PALETTE[(i>=0?i:hashIdx(id,ST_PALETTE.length))%ST_PALETTE.length];
}
const SRC_PALETTE=["#1877F2","#C4620E","#2E6B4C","#8A2BE2","#0E7490","#B7791F","#9D174D","#4C51BF"];
const sourceColor=s=>{if(!s) return "#9AA0A6";const i=SOURCES.indexOf(s);
  return SRC_PALETTE[(i>=0?i:hashIdx(s,SRC_PALETTE.length))%SRC_PALETTE.length];};

const ADDNEW="__add__";
/* ລາຍການທີ່ມີໃນຂໍ້ມູນຈິງ ແຕ່ຖືກລຶບອອກຈາກລາຍການເລືອກແລ້ວ (ໃຊ້ໃນຕົວກັ່ນຕອງ) */
function statusOptions(withData){
  const list=allStatus();
  if(withData){
    const have=new Set(list.map(x=>x.id));
    items.filter(i=>!i.deleted).forEach(i=>{const s=i.status||"open";
      if(!have.has(s)){have.add(s);list.push({id:s,label:statusLabel(s),old:true});}});
  }
  return list;
}
/* ເຕີມ <select> ສະຖານະ — ຖ້າຄ່າປັດຈຸບັນບໍ່ຢູ່ໃນລາຍການ ຈະໃສ່ໄວ້ໃຫ້ ບໍ່ໃຫ້ປ່ຽນເອງໂດຍບໍ່ຮູ້ຕົວ */
function fillStatusSel(sel,cur,opts){
  opts=opts||{};
  const el=$(sel); if(!el) return;
  const list=statusOptions(!!opts.withData);
  if(cur&&cur!=="all"&&cur!==ADDNEW&&!list.some(x=>x.id===cur)) list.push({id:cur,label:statusLabel(cur),old:true});
  const html=(opts.withAll?`<option value="all">ທັງໝົດ</option>`:"")
    +list.map(x=>`<option value="${esc(x.id)}">${esc(x.label)}${x.old?" (ລຶບອອກຈາກລາຍການແລ້ວ)":""}</option>`).join("")
    +(opts.withAdd?`<option value="${ADDNEW}">+ ເພີ່ມລາຍການໃໝ່</option>`:"");
  if(el._sig!==html){ el.innerHTML=html; el._sig=html; }
  const ok=[...el.options].some(o=>o.value===cur&&cur!==ADDNEW);
  el.value=ok?cur:(opts.withAll?"all":defStatus());
}
function fillSourceSel(sel,cur,opts){
  opts=opts||{};
  const el=$(sel); if(!el) return;
  const list=[...SOURCES];
  const extra=cur&&cur!==ADDNEW&&!list.includes(cur);
  const html=`<option value="">— ${NOSRC} —</option>`
    +list.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join("")
    +(extra?`<option value="${esc(cur)}">${esc(cur)} (ລຶບອອກຈາກລາຍການແລ້ວ)</option>`:"")
    +(opts.withAdd!==false?`<option value="${ADDNEW}">+ ເພີ່ມລາຍການໃໝ່</option>`:"");
  if(el._sig!==html){ el.innerHTML=html; el._sig=html; }
  el.value=(cur&&cur!==ADDNEW)?cur:"";
}

/* ── ບັນທຶກລາຍການເລືອກລົງ config ──
   ຄັ້ງທຳອິດຂຽນທັງລາຍການ, ຕໍ່ໄປໃຊ້ arrayUnion/arrayRemove ເພື່ອບໍ່ໃຫ້ຫຼາຍຄົນກົດພ້ອມກັນແລ້ວທັບກັນ */
const LISTS={
  status:{field:"statusList",get:()=>STATUS_LIST,set:v=>{STATUS_LIST=v;}},
  source:{field:"sources",get:()=>SOURCES,set:v=>{SOURCES=v;}},
  project:{field:"projects",get:()=>PROJECTS,set:v=>{PROJECTS=v;}}
};
async function listAdd(kind,label){
  const L=LISTS[kind], base=L.get();
  if(!label||label.length>80||["open","sold","all",ADDNEW,OTHERKEY].includes(label))throw Error("ໃຊ້ຊື່ນີ້ບໍ່ໄດ້");
  if(base.includes(label))return false;
  L.set([...base,label]);saveDeviceCatalog();return true;
}
async function listRemove(kind,label){ const L=LISTS[kind];L.set(L.get().filter(v=>v!==label));saveDeviceCatalog(); }
async function listWhole(kind,list){const L=LISTS[kind];L.set(list);saveDeviceCatalog();}
function saveDeviceCatalog(){LS.set("ln_template_catalog_v2",JSON.stringify({projects:PROJECTS,status:STATUS_LIST,source:SOURCES}));}
function setDeviceBanner(line){$("#banner").textContent=line;$("#banner").classList.toggle("hide",!line);$("#ad-banner").value=line;syncHeaderHeight();}
$("#btnSaveBanner").onclick=()=>{
 const line=$("#ad-banner").value.trim().slice(0,180);
 LS.set("ln_template_banner",line);setDeviceBanner(line);toast("ບັນທຶກໃນເຄື່ອງນີ້ແລ້ວ");
};
const writeErr=e=>(e&&e.code==="permission-denied")?"ບໍ່ມີສິດບັນທຶກ — ຕິດຕໍ່ຜູ້ດູແລ":("ບັນທຶກບໍ່ໄດ້: "+((e&&(e.code||e.message))||""));

/* ເລືອກ “+ ເພີ່ມລາຍການໃໝ່” → ເປີດຊ່ອງພິມ; ບັນທຶກແລ້ວທຸກຄົນເຫັນ */
function bindListAdd(kind,sel,addBox,input,saveBtn,onPicked){
  const refill=v=>kind==="status"?fillStatusSel(sel,v,{withAdd:true}):fillSourceSel(sel,v);
  $(sel).addEventListener("change",()=>{
    const v=$(sel).value;
    $(addBox).classList.toggle("hide",v!==ADDNEW);
    if(v===ADDNEW){ $(input).value=""; $(input).focus(); }
    else onPicked(v);
  });
  const save=async()=>{
    const v=$(input).value.trim().replace(/\s+/g," ");
    if(!v){ toast(kind==="status"?"ພິມຊື່ສະຖານະກ່ອນ":"ພິມຊື່ຊ່ອງທາງກ່ອນ"); $(input).focus(); return; }
    const exists=LISTS[kind].get().includes(v);
    $(saveBtn).disabled=true;
    try{
      if(!exists) await listAdd(kind,v);
      const val=kind==="status"?idOfLabel(v):v;
      refill(val);
      $(addBox).classList.add("hide");
      onPicked(val);
      toast(exists?"ມີລາຍການນີ້ແລ້ວ — ເລືອກໃຫ້ແລ້ວ":"ເພີ່ມລາຍການແລ້ວ ✓");
    }catch(e){ toast(writeErr(e)); }
    $(saveBtn).disabled=false;
  };
  $(saveBtn).onclick=save;
  $(input).addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); save(); } });
}

function tagHTML(email,extra){
  const p=picOf(email);
  return p?`<span class="tag pic ${extra||""}" style="background-image:url('${p}')"></span>`
          :`<span class="tag ${extra||""}">${PERSON}</span>`;
}
/* ຫຍໍ້ຮູບໃຫ້ນ້ອຍ ແລ້ວເກັບເປັນ text ໃນ Firestore (ບໍ່ຕ້ອງໃຊ້ Storage) */
function shrinkImage(file,max=240,q=0.82){
  return new Promise((res,rej)=>{
    const fr=new FileReader();
    fr.onerror=()=>rej(new Error("ອ່ານໄຟລ໌ບໍ່ໄດ້"));
    fr.onload=()=>{
      const img=new Image();
      img.onerror=()=>rej(new Error("ຮູບບໍ່ຖືກຕ້ອງ"));
      img.onload=()=>{
        const side=Math.min(img.width,img.height);
        const sx=(img.width-side)/2, sy=(img.height-side)/2;
        const c=document.createElement("canvas"); c.width=max; c.height=max;
        c.getContext("2d").drawImage(img,sx,sy,side,side,0,0,max,max);
        let out=c.toDataURL("image/jpeg",q);
        let tries=0;
        while(out.length>180000 && tries<5){ q-=0.12; out=c.toDataURL("image/jpeg",Math.max(q,0.3)); tries++; }
        res(out);
      };
      img.src=fr.result;
    };
    fr.readAsDataURL(file);
  });
}

const NOPROJ="ບໍ່ໄດ້ລະບຸ";
const toast=m=>{const t=$("#toast");t.textContent=m;t.classList.add("on");setTimeout(()=>t.classList.remove("on"),2200);};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
const alive=()=>items.filter(i=>!i.deleted);
const labelOf=it=>(it.name&&it.name.trim())?it.name.trim():("A"+(it.autoNum||"?"));
const isAuto=it=>!(it.name&&it.name.trim());
const nextNum=()=>{const u=new Set(alive().filter(i=>isAuto(i)&&i.autoNum).map(i=>i.autoNum));let n=1;while(u.has(n))n++;return n;};
const who=e=>{const s=staff.find(x=>(x.email||"").toLowerCase()===(e||"").toLowerCase());return (s&&s.name)?s.name:(e||"").split("@")[0];};
function parseName(v,fb){const s=(v||"").trim();if(!s)return{name:"",autoNum:fb};
  const m=s.match(/^[Aa](\d+)$/);if(m)return{name:"",autoNum:parseInt(m[1],10)};return{name:s,autoNum:null};}
function segBind(sel,cb){$(sel).addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
  [...$(sel).children].forEach(x=>x.setAttribute("aria-pressed",String(x===b)));cb(b.dataset.s||b.dataset.f);});}
function segSet(sel,v){[...$(sel).children].forEach(x=>x.setAttribute("aria-pressed",String((x.dataset.s||x.dataset.f)===v)));}
/* ══ ໂຄງການ: ເລືອກໄດ້ຫຼາຍໂຄງການພ້ອມກັນ (ກົດປຸ່ມເພື່ອເລືອກ / ກົດອີກເທື່ອເພື່ອເອົາອອກ) ══
   ຂໍ້ມູນໃໝ່ເກັບເປັນ projects:[...]; ຂໍ້ມູນເກົ່າທີ່ມີ project ດຽວ ຍັງອ່ານໄດ້ຄືເກົ່າ */
const projOf=it=>{
  if(Array.isArray(it.projects)) return it.projects.filter(p=>p&&p!==NOPROJ);
  return (it.project&&it.project!==NOPROJ)?[it.project]:[];
};
const projText=it=>projOf(it).join(", ");
const OTHERKEY="__other__";
function renderChips(box,selected,extras,otherOn){
  const el=$(box); if(!el) return;
  selected=selected||[];
  const list=[...PROJECTS,...(extras||[]).filter(p=>p&&!PROJECTS.includes(p))];
  el.innerHTML=list.map(p=>`<button type="button" class="chipbtn" data-p="${esc(p)}" aria-pressed="${selected.includes(p)}">${esc(p)}</button>`).join("")
    +`<button type="button" class="chipbtn other" data-p="${OTHERKEY}" aria-pressed="${!!otherOn}">+ ອື່ນໆ (ພິມເອງ)</button>`;
}
const chipBtns=box=>[...$(box).querySelectorAll(".chipbtn")];
const chipsSelected=box=>chipBtns(box).filter(b=>b.getAttribute("aria-pressed")==="true"&&b.dataset.p!==OTHERKEY).map(b=>b.dataset.p);
const otherIsOn=box=>chipBtns(box).some(b=>b.dataset.p===OTHERKEY&&b.getAttribute("aria-pressed")==="true");
function bindChips(box,other){
  $(box).addEventListener("click",e=>{
    const b=e.target.closest(".chipbtn"); if(!b) return;
    const on=b.getAttribute("aria-pressed")!=="true";
    b.setAttribute("aria-pressed",String(on));
    if(b.dataset.p===OTHERKEY){ $(other).classList.toggle("hide",!on); if(on) $(other).focus(); }
  });
}
function chipsValue(box,other){
  const sel=chipsSelected(box);
  const typed=otherIsOn(box)?$(other).value.trim().replace(/\s+/g," "):"";
  if(typed&&typed!==NOPROJ&&!sel.includes(typed)) sel.push(typed);
  return sel;
}
function resetChips(box,other){ renderChips(box,[],[],false); $(other).value=""; $(other).classList.add("hide"); }
/* ລາຍຊື່ໂຄງການປ່ຽນ (ຜູ້ດູແລເພີ່ມ/ລຶບ) → ວາດໃໝ່ ແຕ່ຮັກສາສິ່ງທີ່ເລືອກໄວ້ແລ້ວ */
function refreshChips(box){ const sel=chipsSelected(box); renderChips(box,sel,sel,otherIsOn(box)); }

/* ຖ້າພິມລາຍການໃໝ່ໄວ້ ແຕ່ລືມກົດ “ບັນທຶກ” — ເພີ່ມໃຫ້ເລີຍຕອນບັນທຶກລູກຄ້າ */
async function pendingPick(kind,sel,input){
  if($(sel).value!==ADDNEW) return null;
  const v=$(input).value.trim().replace(/\s+/g," ");
  if(!v) return null;
  // typed entry is only used for this customer; save button adds it to the shared choices.
  return kind==="status"?idOfLabel(v):v;
}

renderChips("#a-projects"); renderChips("#e-projects");
bindChips("#a-projects","#a-project-other"); bindChips("#e-projects","#e-project-other");
fillStatusSel("#a-status",defStatus(),{withAdd:true});
fillStatusSel("#e-status",defStatus(),{withAdd:true});
fillStatusSel("#l-status","all",{withAll:true,withData:true});
fillSourceSel("#a-source",""); fillSourceSel("#e-source","");
bindListAdd("status","#a-status","#a-status-add","#a-status-new","#a-status-save",v=>{addStatus=v;});
bindListAdd("status","#e-status","#e-status-add","#e-status-new","#e-status-save",v=>{editStatus=v;});
bindListAdd("source","#a-source","#a-source-add","#a-source-new","#a-source-save",v=>{addSource=v;});
bindListAdd("source","#e-source","#e-source-add","#e-source-new","#e-source-save",v=>{editSource=v;});
$("#l-status").addEventListener("change",()=>{listFilter=$("#l-status").value;renderList();});

/* ---------- ວັນທີແບບຕົວເລກສາກົນ (ຄືກັນທຸກເຄື່ອງ) ---------- */
const pad=n=>String(n).padStart(2,"0");
function buildDate(py,pm,pd){
  const ys=[];for(let y=new Date().getFullYear()+5;y>=2000;y--)ys.push(y);
  $(py).innerHTML=ys.map(y=>`<option value="${y}">${y}</option>`).join("");
  $(pm).innerHTML=Array.from({length:12},(_,i)=>`<option value="${pad(i+1)}">${pad(i+1)}</option>`).join("");
  const fixDays=()=>{
    const y=+$(py).value,m=+$(pm).value,keep=$(pd).value;
    const dim=new Date(y,m,0).getDate();
    $(pd).innerHTML=Array.from({length:dim},(_,i)=>`<option value="${pad(i+1)}">${pad(i+1)}</option>`).join("");
    $(pd).value=(+keep&&+keep<=dim)?pad(+keep):$(pd).value;
  };
  $(py).addEventListener("change",fixDays);
  $(pm).addEventListener("change",fixDays);
  fixDays();
}
function setDate(py,pm,pd,iso){
  const [y,m,d]=(iso||today()).split("-");
  $(py).value=y; $(pm).value=m;
  $(py).dispatchEvent(new Event("change"));
  $(pd).value=d;
}
const getDate=(py,pm,pd)=>`${$(py).value}-${$(pm).value}-${$(pd).value}`;
buildDate("#a-y","#a-m","#a-d"); buildDate("#e-y","#e-m","#e-d");
setDate("#a-y","#a-m","#a-d",today());


/* ---------- ວັດຄວາມສູງແຖບເທິງ ເພື່ອລັອກແຖບຂ້າງໃຫ້ພໍດີ ---------- */
function syncHeaderHeight(){
  const h=document.querySelector(".topbar");
  if(h) document.documentElement.style.setProperty("--hh", h.offsetHeight+"px");
}
addEventListener("resize",syncHeaderHeight);
if(window.ResizeObserver){
  const ro=new ResizeObserver(syncHeaderHeight);
  const hb=document.querySelector(".topbar"); if(hb) ro.observe(hb);
}
setTimeout(syncHeaderHeight,300);

const AUTH_ERR={"permission-denied":"ບໍ່ມີສິດເຂົ້າ Firestore — ກວດ Security Rules","auth/operation-not-allowed":"ເປີດ Anonymous Authentication ໃນ Firebase ກ່ອນ","auth/network-request-failed":"ເຊື່ອມຕໍ່ບໍ່ໄດ້"};
const showErr=(sel,e)=>{const b=$(sel);b.textContent=AUTH_ERR[e?.code]||e?.message||e?.code||"Error";b.classList.add("on");};
function showApp(){ $("#gate").classList.remove("on"); $("#app").classList.remove("hide");syncHeaderHeight(); }
function connectionError(e){connected=false;$("#connection-status").textContent=AUTH_ERR[e.code]||e.message||e.code;$("#retry-connection").classList.remove("hide");$("#gate").classList.add("on");$("#app").classList.add("hide");}
$("#retry-connection").onclick=()=>location.reload();
$("#nav").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  $("#nav").querySelectorAll("button").forEach(x=>x.removeAttribute("aria-current"));
  b.setAttribute("aria-current","page");
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("on"));
  $("#v-"+b.dataset.v).classList.add("on");scrollTo(0,0);
});

/* ── ຊ່ອງເບີ: ຕັ້ງ 020 ໄວ້ລ່ວງໜ້າ / ປຸ່ມບໍ່ມີເບີ ── */
function primePhone(){
  const el=$("#a-phone");
  if(!$("#a-nophone").checked && !el.value.trim()) el.value=PH_PREFIX+" ";
}
function bindNoPhone(chk,inp){
  const sync=()=>{
    const off=$(chk).checked;
    $(inp).disabled=off;
    $(inp).classList.toggle("off",off);
    if(off) $(inp).value=""; else if(!$(inp).value.trim()) $(inp).value=PH_PREFIX+" ";
  };
  $(chk).addEventListener("change",sync);
  return sync;
}
const syncAddPhone=bindNoPhone("#a-nophone","#a-phone");
const syncEditPhone=bindNoPhone("#e-nophone","#e-phone");
$("#a-phone").addEventListener("focus",primePhone);
primePhone();

/* ── ເບີຊ້ຳ: ບອກໃຫ້ຮູ້ລ່ວງໜ້າຕັ້ງແຕ່ພິມເບີ ── */
/* ══ ປະຫວັດການຕິດຕໍ່: ທຸກຄັ້ງທີ່ບັນທຶກເບີເກົ່າຊ້ຳ ຈະເກັບວັນທີ + ສະຖານະຂອງມື້ນັ້ນໄວ້ ══
   history:[{d:"2026-09-21",st:"ມັດຈຳ 10%",by:"...",t:ເວລາ,n:ໝາຍເຫດ,pj:[ໂຄງການ]}]
   ຂໍ້ມູນເກົ່າທີ່ຍັງບໍ່ມີ history → ສ້າງຈາກ date / lastDate ໃຫ້ອັດຕະໂນມັດ */
function timeline(it){
  let h=Array.isArray(it.history)?it.history.filter(e=>e&&e.d).map(e=>({...e})):[];
  if(!h.length){
    const two=!!(it.lastDate&&it.date&&it.lastDate!==it.date);
    h=[{d:it.date||"",st:two?null:(it.status||"open"),by:it.by,synth:true}];
    if(two) h.push({d:it.lastDate,st:it.status||"open",by:it.lastBy||it.by,synth:true});
  }else{
    h.sort((a,b)=>(a.d||"").localeCompare(b.d||"")||((a.t||0)-(b.t||0)));
    const last=h[h.length-1];
    if(it.lastDate&&it.lastDate>last.d) h.push({d:it.lastDate,st:it.status||"open",by:it.lastBy||it.by,synth:true});
  }
  return h;
}
const stText=e=>e.st?statusLabel(e.st):"—";
/* ຂໍ້ຄວາມສັ້ນ: 2026-09-21 ມັດຈຳ 10% → 2026-09-22 ປິດຍອດຂາຍແລ້ວ */
function histText(it){
  const h=timeline(it); if(h.length<2) return "";
  const part=e=>e.d+(e.st?" "+statusLabel(e.st):"")+(e.q>0?" "+e.q+" ຕອນ":"");
  const list=h.length>4?[part(h[0]),"…",...h.slice(-2).map(part)]:h.map(part);
  return list.join(" → ");
}
function showDupNote(){
  const box=$("#a-dup"); if(!box) return;
  const v=$("#a-phone").value;
  const d=(!$("#a-nophone").checked&&phoneOk(v))?findByPhone(v):null;
  box.classList.toggle("hide",!d);
  if(!d) return;
  const h=timeline(d);
  box.innerHTML=`ລູກຄ້າເກົ່າ: <b>${esc(labelOf(d))}</b> · ບັນທຶກຄັ້ງທຳອິດ <span class="num">${esc(h[0].d)}</span> ໂດຍ ${esc(who(d.by))}`
    +`<br>ມາແລ້ວ ${h.length} ຄັ້ງ: <span class="num">${h.map(e=>esc(e.d)+(e.st?" "+esc(statusLabel(e.st)):"")).join(" → ")}</span>`
    +`<br>ກົດບັນທຶກ = ເພີ່ມການຕິດຕໍ່ຄັ້ງທີ ${h.length+1} ໃສ່ລູກຄ້າຄົນນີ້ (ບໍ່ເພີ່ມຊ້ຳ)`;
}
$("#a-phone").addEventListener("input",showDupNote);
$("#a-nophone").addEventListener("change",showDupNote);
let addStatusTouched=false;
$("#a-status").addEventListener("change",()=>{ if($("#a-status").value!==ADDNEW) addStatusTouched=true; });

function resetAddForm(){
  $("#a-qty").value="0";
  $("#a-name").value="";$("#a-note").value="";
  $("#a-nophone").checked=false;syncAddPhone();$("#a-phone").value=PH_PREFIX+" ";
  setDate("#a-y","#a-m","#a-d",today());
  resetChips("#a-projects","#a-project-other");
  addStatus=defStatus();addStatusTouched=false;
  fillStatusSel("#a-status",addStatus,{withAdd:true});$("#a-status-add").classList.add("hide");
  addSource="";fillSourceSel("#a-source","");$("#a-source-add").classList.add("hide");
  showDupNote();
}

$("#btnAdd").onclick=async()=>{
  if(saving||!connected)return;
  const recorder=currentRecorder();if(!recorder){askRecorder();return;}
  const selectionVersion=recorderVersion;
  const noPhone=$("#a-nophone").checked;
  const phone=noPhone?"":digitsOf($("#a-phone").value);
  const name=$("#a-name").value.trim();
  if(!noPhone&&(!phoneOk(phone)||phone.length>15)){toast("ກະລຸນາໃສ່ເບີໃຫ້ຄົບ ຫຼື ເລືອກບໍ່ມີເບີໂທ");$("#a-phone").focus();return;}
  const btn=$("#btnAdd");saving=true;btn.disabled=true;
  try{
    const st=await pendingPick("status","#a-status","#a-status-new");
    if(st)addStatus=st;
    const so=await pendingPick("source","#a-source","#a-source-new");
    if(so)addSource=so;
    const projects=chipsValue("#a-projects","#a-project-other");
    const plot=projects.join("\n");
    const date=getDate("#a-y","#a-m","#a-d");
    const note=$("#a-note").value.trim();
    const qty=Number($("#a-qty").value||"0"),kind=eventKind(addStatus);
    if(!Number.isSafeInteger(qty)||qty<0||qty>100000||
      (qty>0&&(!kind||projects.length>1)))throw Error("ກວດຈຳນວນຕອນ ແລະ ເລືອກ 1 ໂຄງການ");
    if(name.length>100||plot.length>80||note.length>300||addStatus.length>80||addSource.length>80)
      throw Error("ຂໍ້ຄວາມຍາວເກີນໄປ");
    const u=await publicSession();
    if(selectionVersion!==recorderVersion||currentRecorder()?.id!==recorder.id)throw Error("ກະລຸນາເລືອກຜູ້ບັນທຶກໃໝ່");
    const docRef=doc(collection(db,"ln_intake"));
    const batch=writeBatch(db);
    batch.set(docRef,{name,phone,plot,note,uid:u.uid,createdAt:serverTimestamp(),status:"pending",
      noPhone,date,customerStatus:addStatus||"open",source:addSource,quantity:qty,quantityKind:qty>0?kind:"",recorderId:recorder.id});
    batch.set(doc(db,"ln_intake_rate",u.uid),{lastId:docRef.id,at:serverTimestamp()});
    await batch.commit();
    resetAddForm();
    toast("ບັນທຶກແລ້ວ ✓ · ຜູ້ບັນທຶກ: "+recorder.name);
  }catch(e){toast(e.code==="permission-denied"?"ຍັງບັນທຶກບໍ່ໄດ້ · ລໍຖ້າ 10 ວິນາທີ ແລ້ວລອງໃໝ່":writeErr(e));}
  finally{saving=false;btn.disabled=false;}
};

$("#q").addEventListener("input",renderList);
$("#m-month").addEventListener("change",renderList);
function matches(it,q){if(!q)return true;
  const d=q.replace(/\D/g,"");
  
  return labelOf(it).toLowerCase().includes(q.toLowerCase());}
function renderList(){
  const q=$("#q").value.trim(),mk=$("#m-month").value;
  const inM=it=>!mk||mk==="all"||timeline(it).some(e=>(e.d||"").startsWith(mk));
  $("#m-count").innerHTML=nPeople(alive().filter(inM).length);
  const rows=alive().filter(it=>inM(it)&&matches(it,q)&&(listFilter==="all"||it.status===listFilter));
  $("#list").innerHTML=rows.length?rows.map(it=>{
    const lb=labelOf(it);
    const cls=it.deleted?"gone":statusClass(it.status||"open");
    const tl=timeline(it), ht=it.deleted?"":histText(it);
    const proj=(projText(it)?` · ${esc(projText(it))}`:"")+(it.source?` · ຈາກ ${esc(it.source)}`:"");
    return `<button class="item ${it.deleted?"gone":""}" data-id="${it.id}">
      ${tagHTML(it.by,cls)}
      <span class="meta"><span class="nm">ຊື່ລູກຄ້າ: ${esc(lb)}${tl.length>1&&!it.deleted?` <i class="stbadge visits">ມາ ${tl.length} ຄັ້ງ</i>`:""}</span>
        <span class="ph num">ເບີ —</span>
        ${it.deleted?`<span class="sub warn">ລຶບໂດຍ ${esc(who(it.deletedBy))}</span>`
                    :`<span class="sub">ບໍ່ສະແດງຊື່ ຫຼື ເບີໂທ${proj}</span><span class="sub">${esc(quantityText(plotTotals(timeline(it))))}</span>`}
        ${ht?`<span class="sub hist">ປະຫວັດ: ${esc(ht)}</span>`:""}
      </span><span class="dt num">${esc(it.date||"")}</span></button>`;
  }).join(""):`<div class="empty">${q?"ບໍ່ພົບລະຫັດນີ້":"ຍັງບໍ່ມີລາຍການ"}</div>`;
}
document.addEventListener("click",e=>{
  const b=e.target.closest(".item[data-id], .plot[data-id]");if(!b)return;openRec(b.dataset.id);
});

function openRec(id){
  const it=alive().find(x=>x.id===id);if(!it)return;
  $("#sheetTitle").textContent=labelOf(it);
  $("#viewOnly").classList.remove("hide");$("#editForm").classList.add("hide");
  $("#sheet").classList.add("on");
  $("#roBox").textContent=it.date+" · "+statusLabel(it.status);
}
$("#btnCloseRo").onclick=()=>$("#sheet").classList.remove("on");
$("#sheet").addEventListener("click",e=>{if(e.target===$("#sheet"))$("#sheet").classList.remove("on");});

function monthKeys(){
  const s=new Set(alive().flatMap(i=>timeline(i).map(e=>(e.d||"").slice(0,7))).filter(Boolean));
  const d=new Date();s.add(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`);
  return [...s].sort().reverse();
}
function fillMonths(sel){
  const el=$(sel),keep=el.value,ks=monthKeys();
  el.innerHTML=`<option value="all">ທັງໝົດ</option>`+(sel==="#s-month"?`<option value="range">ເລືອກຊ່ວງວັນທີ</option>`:"")+ks.map(k=>`<option value="${k}">${k}</option>`).join("");
  el.value=(ks.includes(keep)||keep==="all"||(sel==="#s-month"&&keep==="range"))?keep:(ks.includes(today().slice(0,7))?today().slice(0,7):(ks[0]||"all"));
}

/* ══════════ ສະຫຼຸບ: ແຖບ “ລາຍເດືອນ” / “ລາຍວັນ” ══════════ */
let sumMode=LS.get("ln_template_summode")==="day"?"day":"month";
function setSumMode(m){
  sumMode=m==="day"?"day":"month";
  [...$("#sumtabs").querySelectorAll("button[data-m]")].forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.m===sumMode)));
  $("#sum-month").classList.toggle("hide",sumMode!=="month");
  $("#sum-day").classList.toggle("hide",sumMode!=="day");
  LS.set("ln_template_summode",sumMode);
}
$("#sumtabs").addEventListener("click",e=>{const b=e.target.closest("button[data-m]");if(b)setSumMode(b.dataset.m);});
setSumMode(sumMode);

$("#s-from").value=today().slice(0,7)+"-01";$("#s-to").value=today();
$("#s-month").addEventListener("change",renderSummary);
$("#s-from").addEventListener("change",renderSummary);$("#s-to").addEventListener("change",renderSummary);
$("#s-project").addEventListener("change",renderSummary);
function bar(label,n,max,color,pct){
  const c=color||"var(--orange)";
  const p=(pct==null)?"":`<span class="pct">${pct}%</span>`;
  return `<div class="pbar"><div class="top"><span><i class="dot" style="background:${c}"></i>${esc(label)}</span><b class="num">${nPeople(n)}${p}</b></div>
    <div class="track"><div class="fill" style="width:${max?Math.round(n/max*100):0}%;background:${c}"></div></div></div>`;
}
const projColor=p=>{if(!p||p===NOPROJ) return "#9AA0A6";const i=PROJECTS.indexOf(p);
  return PALETTE[(i>=0?i:hashIdx(p,PALETTE.length))%PALETTE.length];};
function groupBy(rows,keysOf){
  const m=new Map();
  rows.forEach(r=>{const ks=keysOf(r);(ks.length?ks:[""]).forEach(k=>m.set(k,(m.get(k)||0)+1));});
  return [...m].map(([k,n])=>({k,n})).sort((a,b)=>b.n-a.n||String(a.k).localeCompare(String(b.k)));
}
/* ກຣາຟ 3 ອັນ (ສະຖານະ / ໂຄງການ / ເຫັນໂຄສະນາຈາກໃສ) — ໃຊ້ຮ່ວມກັນທັງໜ້າຈໍ ແລະ ລາຍງານ PDF/ຮູບ */
function breakdowns(rows){
  return {
    st:groupBy(rows,r=>[r.status||"open"]).map(x=>({label:statusLabel(x.k),n:x.n,color:statusColor(x.k)})),
    pj:groupBy(rows,r=>projOf(r)).map(x=>({label:x.k||NOPROJ,n:x.n,color:projColor(x.k)})),
    sr:groupBy(rows,r=>[r.source||""]).map(x=>({label:x.k||NOSRC,n:x.n,color:sourceColor(x.k)})),
    multi:rows.some(r=>projOf(r).length>1)
  };
}
const MULTI_NOTE=`<p class="hint">ລູກຄ້າ 1 ຄົນ ເລືອກໄດ້ຫຼາຍໂຄງການ — ລວມເປີເຊັນຈຶ່ງອາດເກີນ 100%</p>`;
function barsHTML(list,total,empty){
  if(!list.length) return `<div class="empty">${empty||"ບໍ່ມີຂໍ້ມູນ"}</div>`;
  const mx=Math.max(1,...list.map(x=>x.n));
  return list.map(x=>bar(x.label,x.n,mx,x.color,total?Math.round(x.n/total*100):0)).join("");
}
/* ແຖວລູກຄ້າ (ໜ້າສະຫຼຸບ) */
function custRow(it,opt){
  opt=opt||{};
  const st=it.status||"open", by=opt.by||it.by;
  const sub=[`(${esc(who(by))})`,esc(quantityText(it._plots||plotTotals(timeline(it)))),projText(it)?esc(projText(it)):"",it.source?"ຈາກ "+esc(it.source):""].filter(Boolean).join(" · ");
  const tl=timeline(it), ht=histText(it);
  const oldLine=opt.old?`<span class="sub hist">ລູກຄ້າເກົ່າ ຈາກວັນທີ ${esc(opt.old.first)} · ມາຄັ້ງທີ ${opt.old.visit}${ht?" — "+esc(ht):""}</span>`
    :(ht?`<span class="sub hist">ປະຫວັດ: ${esc(ht)}</span>`:"");
  return `<button class="item" data-id="${it.id}">
      ${tagHTML(by,statusClass(st))}
      <span class="meta">
        <span class="nm">${esc(labelOf(it))} <i class="stbadge" style="background:${statusColor(st)}">${esc(statusLabel(st))}</i>${opt.old?' <i class="stbadge visits">ລູກຄ້າເກົ່າ</i>':(tl.length>1?` <i class="stbadge visits">ມາ ${tl.length} ຄັ້ງ</i>`:"")}</span>
        <span class="ph num">${esc(it.masked?"—":fmtPhone(it.phone))}</span>
        <span class="sub">${sub}</span>
        ${oldLine}
      </span>
      ${opt.noDate?"":`<span class="dt num">${esc(it._reportDate||it.date||"")}</span>`}</button>`;
}

function monthScope(){
  const mk=$("#s-month").value||"all",pj=$("#s-project").value||"all";
  const from=mk==="range"?$("#s-from").value:mk==="all"?"0000-01-01":mk+"-01";
  const to=mk==="range"?$("#s-to").value:mk==="all"?"9999-12-31":mk+"-31";
  const valid=!!from&&!!to&&from<=to;
  const inP=it=>pj==="all"||(pj===NOPROJ?!projOf(it).length:projOf(it).includes(pj));
  const D=periodData(alive(),timeline,valid?from:"9999-12-31",valid?to:"0000-01-01",pj==="all"?null:pj,projOf,who,NOPROJ);
  return {...D,mk,pj,from,to,valid,rows:D.all,open:D.all.filter(r=>r.status==="open").length,period:mk==="all"?"ທຸກເດືອນ":mk==="range"?from+" — "+to:"ເດືອນ "+mk};
}
function showSales(sel,D){
  const u=D.unknown?`<p class="hint">ຂໍ້ມູນເກົ່າ: ${D.unknown} ເຫດການຂາຍບໍ່ມີຈຳນວນຕອນ — ບໍ່ນຳມາລວມ</p>`:"";
  $(sel).innerHTML=`<div class="stats"><div class="stat sold"><b class="num">${D.soldPlots}</b><span>ຕອນຂາຍໄດ້ (ສັນຍາ)</span></div><div class="stat open"><b class="num">${D.reservedPlots}</b><span>ຕອນຈອງ</span></div></div>${u}`;
}
function renderSummary(){
  fillMonths("#s-month");
  fillSumProjects();
  const S=monthScope(), rows=S.rows, total=rows.length;
  $("#range-fields").classList.toggle("hide",S.mk!=="range");
  $("#range-error").textContent=S.valid?"":"ກະລຸນາເລືອກຊ່ວງວັນທີໃຫ້ຖືກຕ້ອງ";
  showSales("#s-sales",S);
  const pc=n=>total?Math.round(n/total*100):0;
  $("#s-total").innerHTML=nPeople(total);
  $("#s-sold").innerHTML=nPeople(S.sold);
  $("#s-open").innerHTML=nPeople(S.open);

  const B=breakdowns(rows);
  $("#bystatus").innerHTML=barsHTML(B.st,total);
  if(B.st.length){ $("#s-top").textContent=pc(B.st[0].n)+"%"; $("#s-toplab").textContent=B.st[0].label; }
  else{ $("#s-top").textContent="—"; $("#s-toplab").textContent="ສະຖານະທີ່ພົບຫຼາຍສຸດ"; }
  $("#byproject").innerHTML=barsHTML(B.pj,total)+(B.multi?MULTI_NOTE:"");
  $("#bysource").innerHTML=barsHTML(B.sr,total);

  /* ── ລາຍຊື່ລູກຄ້າ: ຊື່ + ເບີ + (ໃຜເພີ່ມ) ── */
  $("#custlist").innerHTML=rows.length?rows.map(it=>custRow(it,{by:it._by})).join(""):`<div class="empty">ບໍ່ມີຂໍ້ມູນ</div>`;

  /* ── ຜົນງານແຕ່ລະຄົນ ── */
  $("#byuser").innerHTML=S.users.length?S.users.map((u,i)=>{
    const c=colorOf(u.em,i);
    return `<div class="item" style="border-left:5px solid ${c};padding-left:10px">${tagHTML(u.em)}
      <span class="meta"><span class="nm">${esc(u.name)}</span>
      <span class="sub num">ເພີ່ມ ${u.n} ຄົນ · ຂາຍໄດ້ ${u.soldPlots} ຕອນ · ຈອງ ${u.reservedPlots} ຕອນ</span></span></div>`;
  }).join(""):`<div class="empty">ບໍ່ມີຂໍ້ມູນ</div>`;


}

/* ══════════ ສະຫຼຸບລາຍວັນ ══════════ */
let pickedDates=new Set();
const dateInput=$("#d-day"); dateInput.value=today();
const multiMode=()=>$("#d-multi").checked;
function chosenDates(){return multiMode()?[...pickedDates].sort():[dateInput.value||today()];}
function dayData(d){return {...periodData(alive(),timeline,d,d,null,projOf,who,NOPROJ),d};}
function chosenData(){return selectedPeriodData(alive(),timeline,chosenDates(),projOf,who,NOPROJ);}
function datePeriod(D){return D.days.length===1?"ວັນທີ "+D.days[0]:`ເລືອກ ${D.days.length} ວັນ`;}
function drawDatePicker(){
  $("#d-multi-panel").classList.toggle("hide",!multiMode());
  if(!multiMode())return;
  const m=(dateInput.value||today()).slice(0,7), [y,n]=m.split("-").map(Number);
  const count=new Date(y,n,0).getDate();
  $("#d-date-grid").innerHTML=Array.from({length:count},(_,i)=>{
    const day=String(i+1).padStart(2,"0"),d=m+"-"+day;
    return `<label class="date-tick"><input type="checkbox" data-date="${d}" ${pickedDates.has(d)?"checked":""}><span>${i+1}</span></label>`;
  }).join("");
  $("#d-selected").innerHTML=chosenDates().map(d=>`<button type="button" class="date-chip" data-remove-date="${d}">${d} ×</button>`).join("")||"ກະລຸນາເລືອກວັນທີ";
}
function renderDaily(){
  if(!dateInput.value)dateInput.value=today();
  drawDatePicker();
  const D=chosenData();
  showSales("#d-sales",D);
  $("#d-total").innerHTML=nPeople(D.all.length);
  $("#d-caption").textContent=D.days.length===1&&D.d===today()?"ລູກຄ້າໃນມື້ນີ້":"ລູກຄ້າ · "+datePeriod(D);
  $("#d-counts").classList.toggle("hide",!multiMode());
  $("#d-counts").innerHTML=D.counts.map(x=>`<div><span>${x.date}</span><b>${x.count} ຄົນ</b></div>`).join("");
  $("#d-new").innerHTML=nPeople(D.fresh.length);
  $("#d-upd").innerHTML=nPeople(D.upd.length);
  $("#d-sold").innerHTML=nPeople(D.sold);
  $("#d-nop").textContent="—";
  const B=breakdowns(D.all),tot=D.all.length,none="ບໍ່ມີຂໍ້ມູນໃນວັນທີທີ່ເລືອກ";
  $("#d-status").innerHTML=barsHTML(B.st,tot,none);
  $("#d-proj").innerHTML=barsHTML(B.pj,tot,none)+(B.multi?MULTI_NOTE:"");
  $("#d-source").innerHTML=barsHTML(B.sr,tot,none);
  $("#d-list").innerHTML=D.all.length?D.all.map(it=>custRow(it,{noDate:D.days.length===1,by:D.byOf(it),old:it._new?null:{first:it._first,visit:it._visit}})).join(""):`<div class="empty">${none}</div>`;
  $("#btnDayPdf").disabled=$("#btnDayImg").disabled=$("#btnDayText").disabled=!D.days.length;
}
function shiftDate(n){const d=new Date((dateInput.value||today())+"T12:00:00");d.setDate(d.getDate()+n);dateInput.value=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;renderDaily();}
dateInput.addEventListener("change",renderDaily);
$("#d-prev").onclick=()=>shiftDate(-1);
$("#d-next").onclick=()=>shiftDate(1);
$("#d-multi").onchange=()=>{if(multiMode())pickedDates=new Set([dateInput.value||today()]);renderDaily();};
$("#d-date-grid").onchange=e=>{const x=e.target;if(!x.dataset.date)return;if(x.checked){if(pickedDates.size>=31){x.checked=false;toast("ເລືອກໄດ້ສູງສຸດ 31 ວັນ");return;}pickedDates.add(x.dataset.date);}else pickedDates.delete(x.dataset.date);renderDaily();};
$("#d-selected").onclick=e=>{const b=e.target.closest("[data-remove-date]");if(b){pickedDates.delete(b.dataset.removeDate);renderDaily();}};
$("#d-reset").onclick=()=>{pickedDates=new Set([dateInput.value||today()]);renderDaily();};

function fillSumProjects(){
  const el=$("#s-project"); if(!el) return;
  const keep=el.value;
  const set=new Set(PROJECTS); let none=false;
  alive().forEach(i=>{const p=projOf(i); if(!p.length) none=true; p.forEach(x=>set.add(x));});
  const present=[...set]; if(none) present.push(NOPROJ);
  el.innerHTML=`<option value="all">ທຸກໂຄງການ</option>`+present.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join("");
  el.value=(keep&&(keep==="all"||present.includes(keep)))?keep:"all";
}

/* ══════════ ກ່ອງ “ລາຍການທີ່ບັນທຶກ” ຂ້າງຟອມ ══════════ */
function renderToday(){
  if(!$("#t-today")) return;
  const t=today(), mk=t.slice(0,7), a=alive();
  const D=dayData(t);
  const mon=a.filter(i=>timeline(i).some(e=>(e.d||"").startsWith(mk)));
  $("#t-today").innerHTML=nPeople(D.all.length);
  $("#t-month").innerHTML=nPeople(mon.length);
  $("#t-sold").textContent=periodData(a,timeline,mk+"-01",mk+"-31",null,projOf,who,NOPROJ).soldPlots+" ຕອນ";
  /* ລ່າສຸດຢູ່ເທິງ (ລາຍການທີ່ກຳລັງບັນທຶກ ເວລາຍັງບໍ່ມາຈາກເຊີບເວີ ໃຫ້ຢູ່ເທິງສຸດ) */
  const ts=i=>(i.createdAt===null||i.updatedAt===null)?9e15:Math.max((i.updatedAt&&i.updatedAt.seconds)||0,(i.createdAt&&i.createdAt.seconds)||0);
  const latest=D.all.slice().sort((x,y)=>ts(y)-ts(x)).slice(0,8);
  $("#todaylist").innerHTML=latest.length?latest.map(it=>{
    const st=it.status||"open", by=it._by||it.by;
    return `<button class="item" data-id="${it.id}">${tagHTML(by,statusClass(st))}
      <span class="meta"><span class="nm">${esc(labelOf(it))}${it._new?"":' <i class="stbadge visits">ລູກຄ້າເກົ່າ</i>'}</span>
        <span class="ph num">${esc(it.masked?"—":fmtPhone(it.phone))}</span>
        <span class="sub">${esc(statusLabel(st))} · ${esc(who(by))}${it._new?"":" · ຈາກວັນທີ "+esc(it._first)}</span></span></button>`;
  }).join("")+(D.all.length>latest.length?`<p class="hint" style="text-align:center">ແລະ ອີກ ${D.all.length-latest.length} ຄົນ — ເບິ່ງທັງໝົດໃນ “ສະຫຼຸບລາຍວັນ”</p>`:"")
  :`<div class="empty">ມື້ນີ້ຍັງບໍ່ມີການບັນທຶກ</div>`;
}

const renderAll=()=>{
  fillMonths("#m-month");
  fillStatusSel("#l-status",listFilter,{withAll:true,withData:true});
  renderList();renderSummary();renderDaily();renderToday();
  renderProjects();renderStatuses();renderSources();
  $("#a-hint").textContent="A"+nextNum();
  showDupNote();
};

/* ── ປຸ່ມບັນທຶກລາຍງານ (PDF / ຮູບ) — ໃຊ້ໄດ້ທັງຄອມ ແລະ ໂທລະສັບ ── */
$("#btnMonPdf").onclick=()=>makeReport("month","pdf");
$("#btnMonImg").onclick=()=>makeReport("month","png");
$("#btnDayPdf").onclick=()=>makeReport("day","pdf");
$("#btnDayImg").onclick=()=>makeReport("day","png");
$("#btnDayText").onclick=()=>copyReportText("day");
$("#btnMonText").onclick=()=>copyReportText("month");
$("#report-text-close").onclick=()=>$("#report-text-dialog").close();
$("#report-text-copy").onclick=()=>copyReportCaption($("#report-text-value").value);

/* ══════════════════════════════════════════════════════════════
   ລາຍງານ PDF / ຮູບ — ວາດເອງດ້ວຍ canvas (ບໍ່ພຶ່ງໄລບຣາຣີພາຍນອກ)
   ໜ້າ A4 = 1240×1754 px (≈150 dpi) · PDF ຫຼາຍໜ້າ · ຮູບ = ແຜ່ນດຽວ
   ══════════════════════════════════════════════════════════════ */
const RW=1240, RH=1754, RM=64, IMG_MAX_ROWS=40;
const RFONT='Phetsarath, "Noto Sans Lao", "Lao Sangam MN", "Lao UI", sans-serif';
const rf=(sz,w)=>`${w||400} ${sz}px ${RFONT}`;
const C_INK="#1A1D26", C_MUTED="#6E7480", C_LINE="#DCDDD8", C_NAVY="#16255A", C_ORANGE="#C4620E";
async function reportFonts(){
  try{
    if(document.fonts&&document.fonts.load){
      const t="ລາຍງານ 0123456789 ABC";
      await Promise.race([
        Promise.all([document.fonts.load(rf(30,400),t),document.fonts.load(rf(30,700),t)]),
        new Promise(r=>setTimeout(r,3000))]);
    }
  }catch(_){}
}
let _logo;
function reportLogo(){
  if(_logo!==undefined) return Promise.resolve(_logo);
  return new Promise(res=>{
    const im=new Image(); let done=false;
    const fin=v=>{if(!done){done=true;_logo=v;res(v);}};
    im.onload=()=>fin(im); im.onerror=()=>fin(null);
    im.src="logo-white.png?v=logo4"; setTimeout(()=>fin(null),4000);
  });
}
/* ຕັດຂໍ້ຄວາມໃຫ້ພໍດີຊ່ອງ ແລ້ວໃສ່ “…” (ບໍ່ຕັດສະຫຼະອອກຈາກພະຍັນຊະນະ) */
const SEG=(typeof Intl!=="undefined"&&Intl.Segmenter)?new Intl.Segmenter("lo",{granularity:"grapheme"}):null;
const graphemes=t=>SEG?[...SEG.segment(t)].map(x=>x.segment):Array.from(t);
function fit(x,text,maxW){
  text=String(text??"");
  if(maxW<=0) return "";
  if(x.measureText(text).width<=maxW) return text;
  const g=graphemes(text); let lo=0,hi=g.length;
  while(lo<hi){const mid=(lo+hi+1)>>1; if(x.measureText(g.slice(0,mid).join("")+"…").width<=maxW) lo=mid; else hi=mid-1;}
  return g.slice(0,lo).join("")+"…";
}
function rrect(x,px,py,w,h,r){
  r=Math.max(0,Math.min(r,w/2,h/2));
  x.beginPath();
  x.moveTo(px+r,py); x.arcTo(px+w,py,px+w,py+h,r); x.arcTo(px+w,py+h,px,py+h,r);
  x.arcTo(px,py+h,px,py,r); x.arcTo(px,py,px+w,py,r); x.closePath();
}
function txt(x,t,px,py,font,color,align,maxW){
  x.font=font; x.fillStyle=color; x.textAlign=align||"left";
  x.fillText(maxW?fit(x,t,maxW):String(t),px,py);
}
const nowStamp=()=>{const d=new Date();return today()+" "+pad(d.getHours())+":"+pad(d.getMinutes());};

/* ── ຂໍ້ມູນລາຍງານ (ໃຊ້ຕົວກັ່ນຕອງດຽວກັບໜ້າຈໍ) ── */
function reportData(kind){
  if(kind==="day"){
    const D=chosenData();
    return {kind:D.days.length===1?kind:"multi",title:"ລາຍງານລູກຄ້າປະຈຳວັນ",period:datePeriod(D),sub:"",file:"U-SABAI-daily-"+D.d+(D.days.length>1?"-"+D.days.length+"days":""),counts:D.counts,
      tiles:[["ລູກຄ້າທັງໝົດ",D.all.length,C_NAVY],["ລູກຄ້າໃໝ່",D.fresh.length,"#2B4C7E"],["ລູກຄ້າເກົ່າກັບມາ",D.upd.length,C_MUTED],
             ["ຕອນຂາຍ",D.soldPlots,"#2E6B4C","ຕອນ"],["ຕອນຈອງ",D.reservedPlots,C_ORANGE,"ຕອນ"],["ບໍ່ມີເບີໂທ","—","#8A6D3B"]],
      rows:D.all,B:breakdowns(D.all),users:D.users,byOf:D.byOf,day:D.days.length===1?D.d:null,unknown:D.unknown};
  }
  const S=monthScope();
  const pjAll=S.pj==="all";
  return {kind,title:"ລາຍງານລູກຄ້າ",period:S.period,
    sub:"ໂຄງການ: "+(pjAll?"ທຸກໂຄງການ":S.pj),
    file:"U-SABAI-"+(S.mk==="range"?S.from+"_"+S.to:S.mk)+(pjAll?"":"-"+(PROJECTS.indexOf(S.pj)+1||"x")),
    tiles:[["ລູກຄ້າທັງໝົດ",S.rows.length,C_NAVY],["ຕອນຂາຍ",S.soldPlots,"#2E6B4C","ຕອນ"],["ຕອນຈອງ",S.reservedPlots,C_ORANGE,"ຕອນ"],["ຜູ້ສົນໃຈ",S.open,"#2B4C7E"],
           ["ບໍ່ມີເບີໂທ","—",C_MUTED]],
    rows:S.rows,B:breakdowns(S.rows),users:S.users,byOf:S.byOf,unknown:S.unknown};
}

/* ── ກ່ອງກຣາຟແທ່ງ ── */
function chartBlock(title,list,total,note){
  const MAXB=8; let L=list.slice();
  if(L.length>MAXB){const rest=L.slice(MAXB-1); L=L.slice(0,MAXB-1);
    L.push({label:`ອື່ນໆ (${rest.length} ລາຍການ)`,n:rest.reduce((a,b)=>a+b.n,0),color:"#9AA0A6"});}
  const h=78+Math.max(1,L.length)*58+(note?36:0)+14;
  const draw=(x,bx,by,bw,bh)=>{
    x.fillStyle="#fff"; rrect(x,bx,by,bw,bh,16); x.fill();
    x.strokeStyle=C_LINE; x.lineWidth=2; x.stroke();
    x.fillStyle=C_ORANGE; rrect(x,bx+24,by+24,6,30,3); x.fill();
    txt(x,title,bx+42,by+49,rf(24,700),C_NAVY,"left",bw-66);
    if(!L.length){ txt(x,"ບໍ່ມີຂໍ້ມູນ",bx+bw/2,by+bh/2+14,rf(21,400),C_MUTED,"center"); return; }
    const mx=Math.max(1,...L.map(v=>v.n)), iw=bw-48;
    L.forEach((v,i)=>{
      const y0=by+84+i*58;
      const right=v.right||(v.n+" ຄົນ · "+(total?Math.round(v.n/total*100):0)+"%");
      x.font=rf(20,400); const rw=x.measureText(right).width;
      x.fillStyle=v.color||C_ORANGE; rrect(x,bx+24,y0+3,13,13,3); x.fill();
      txt(x,v.label,bx+46,y0+17,rf(21,400),C_INK,"left",iw-rw-40);
      txt(x,right,bx+bw-24,y0+17,rf(20,700),C_MUTED,"right");
      x.fillStyle="#ECECE8"; rrect(x,bx+24,y0+30,iw,12,6); x.fill();
      x.fillStyle=v.color||C_ORANGE; rrect(x,bx+24,y0+30,Math.max(12,iw*v.n/mx),12,6); x.fill();
    });
    if(note) txt(x,note,bx+24,by+bh-24,rf(17,400),C_MUTED,"left",iw);
  };
  return {h,draw};
}
/* ── ສ່ວນປະກອບຂອງລາຍງານ (ແຕ່ລະກ້ອນຮູ້ຄວາມສູງຂອງຕົນ → ແບ່ງໜ້າ A4 ໄດ້) ── */
function tableCols(kind){
  return kind==="day"
    ?[{k:"i",t:"#",w:52},{k:"name",t:"ລູກຄ້າ",w:170},{k:"phone",t:"ເບີໂທ",w:160},{k:"status",t:"ສະຖານະມື້ນີ້",w:170},
      {k:"proj",t:"ໂຄງການ",w:170},{k:"src",t:"ເຫັນຈາກ",w:110},{k:"by",t:"ຜູ້ບັນທຶກ",w:110},{k:"type",t:"ລູກຄ້າ ໃໝ່/ເກົ່າ",w:170}]
    :[{k:"i",t:"#",w:52},{k:"date",t:"ວັນທີ",w:120},{k:"name",t:"ລູກຄ້າ",w:196},{k:"phone",t:"ເບີໂທ",w:150},
      {k:"status",t:"ສະຖານະ",w:160},{k:"proj",t:"ໂຄງການ",w:180},{k:"src",t:"ເຫັນຈາກ",w:120},{k:"by",t:"ຜູ້ບັນທຶກ",w:134}];
}

function heroBlock(R,logo){return {type:"hero",h:252,draw:(x,y)=>{
  x.fillStyle=C_ORANGE; x.fillRect(0,y,RW,220);
  x.fillStyle=C_NAVY; x.fillRect(0,y,RW,10);
  let tx=RM;
  if(logo){const lh=128, lw=logo.width*lh/logo.height; x.drawImage(logo,RM,y+48,lw,lh); tx=RM+lw+30;}
  const me=R.reporter;
  const st="ພິມ "+nowStamp();
  x.font=rf(19,400); const rw=Math.min(300,Math.max(x.measureText(st).width,me?x.measureText("ໂດຍ "+me).width:0));
  txt(x,st,RW-RM,y+62,rf(19,400),"#fff","right");
  if(me) txt(x,"ໂດຍ "+me,RW-RM,y+90,rf(19,400),"#fff","right",300);
  txt(x,R.title,tx,y+100,rf(44,700),"#fff","left",RW-RM-tx-rw-24);
  txt(x,"ບໍລິສັດ ຢູ່ສະບາຍ ແລນ ແອນ ເຮົາສ໌ · ໂຄງການດິນຈັດສັນ",tx,y+142,rf(23,400),"#fff","left",RW-RM-tx);
  txt(x,R.period+(R.sub?"   ·   "+R.sub:""),tx,y+190,rf(29,700),"#fff","left",RW-RM-tx);
}};}
function tilesBlock(R){return {type:"tiles",h:172,draw:(x,y)=>{
  const n=R.tiles.length, gap=16, w=(RW-2*RM-gap*(n-1))/n;
  R.tiles.forEach(([lab,v,col,unit="ຄົນ"],i)=>{
    const bx=RM+i*(w+gap);
    x.fillStyle="#fff"; rrect(x,bx,y,w,150,16); x.fill();
    x.save(); rrect(x,bx,y,w,150,16); x.clip(); x.fillStyle=col; x.fillRect(bx,y,w,8); x.restore();
    x.strokeStyle=C_LINE; x.lineWidth=2; rrect(x,bx,y,w,150,16); x.stroke();
    const num=String(v);
    x.font=rf(54,700); const nw=x.measureText(num).width;
    x.font=rf(22,400); const uw=x.measureText(unit).width;
    const sx=bx+w/2-(nw+8+uw)/2;
    txt(x,num,sx,y+88,rf(54,700),col,"left");
    txt(x,unit,sx+nw+8,y+88,rf(22,400),C_MUTED,"left");
    txt(x,lab,bx+w/2,y+128,rf(20,400),C_MUTED,"center",w-20);
  });
}};}
function chartRowBlock(a,b){const h=Math.max(a.h,b?b.h:0);return {type:"charts",h:h+20,draw:(x,y)=>{
  const w=(RW-2*RM-24)/2; a.draw(x,RM,y,w,h); if(b) b.draw(x,RM+w+24,y,w,h);
}};}
function sectionBlock(t){return {type:"section",h:72,keep:true,draw:(x,y)=>{
  x.fillStyle=C_ORANGE; rrect(x,RM,y+22,6,30,3); x.fill();
  txt(x,t,RM+18,y+47,rf(26,700),C_NAVY,"left",RW-2*RM-18);
}};}
function theadBlock(cols){return {type:"thead",h:50,draw:(x,y)=>{
  x.fillStyle=C_NAVY; rrect(x,RM,y,RW-2*RM,46,8); x.fill();
  let cx=RM; cols.forEach(c=>{txt(x,c.t,cx+10,y+30,rf(18,700),"#fff","left",c.w-20); cx+=c.w;});
}};}
/* ແຖວລູກຄ້າ — ຖ້າມາຫຼາຍຄັ້ງ ຈະມີແຖວນ້ອຍລຸ່ມ: ປະຫວັດ 2026-09-21 ມັດຈຳ → 2026-09-22 ປິດຍອດ */
function rowBlock(R,cols,it,i){
  const ht=[quantityText(it._plots||plotTotals(timeline(it))),histText(it)].filter(Boolean).join(" · "), H=ht?70:44;
  return {type:"row",h:H,draw:(x,y)=>{
  if(i%2===1){x.fillStyle="#F5F5F2"; x.fillRect(RM,y,RW-2*RM,H);}
  const st=it.status||"open", old=!!(R.day&&it._new===false);
  const v={i:String(i+1),date:it._reportDate||it.date||"",name:labelOf(it),phone:it.masked?"—":fmtPhone(it.phone),status:statusLabel(st),
    proj:projText(it)||"—",src:it.source||"—",by:who(R.byOf(it)),type:old?"ເກົ່າ ຈາກ "+it._first:"ໃໝ່"};
  const upd=old;
  let cx=RM;
  cols.forEach(c=>{
    let tx=cx+10, w=c.w-20;
    if(c.k==="status"){x.fillStyle=statusColor(st); x.beginPath(); x.arc(tx+6,y+22,6,0,Math.PI*2); x.fill(); tx+=18; w-=18;}
    const color=c.k==="i"?C_MUTED:(c.k==="type"&&upd?C_ORANGE:C_INK);
    txt(x,v[c.k],tx,y+29,rf(c.k==="type"&&upd?17:19,c.k==="name"?700:400),color,"left",w);
    cx+=c.w;
  });
  if(ht){ const hx=RM+cols[0].w+10; txt(x,"ປະຫວັດ: "+ht,hx,y+58,rf(16,400),C_MUTED,"left",RW-RM-hx-10); }
  x.fillStyle="#E4E4DF"; x.fillRect(RM,y+H-1,RW-2*RM,1);
}};}
function noteBlock(t,color){return {type:"note",h:58,draw:(x,y)=>txt(x,t,RM+10,y+38,rf(20,400),color||C_MUTED,"left",RW-2*RM-20)};}
function signBlock(){return {type:"sign",h:176,draw:(x,y)=>{
  const cx=RW-RM-200;
  txt(x,"ຜູ້ລາຍງານ",cx,y+64,rf(21,400),C_INK,"center");
  x.strokeStyle="#9AA0A6"; x.lineWidth=2; x.setLineDash([4,6]);
  x.beginPath(); x.moveTo(cx-170,y+124); x.lineTo(cx+170,y+124); x.stroke(); x.setLineDash([]);
  txt(x,"ວັນທີ ........ / ........ / ........",cx,y+162,rf(19,400),C_MUTED,"center");
}};}
function reportBlocks(R,logo,forImage){
  const tot=R.rows.length;
  const out=[heroBlock(R,logo),tilesBlock(R),noteBlock("ລາຍງານສາທາລະນະ: ບໍ່ສະແດງຊື່, ເບີໂທ ຫຼື ປະຫວັດສ່ວນຕົວ")];
  if(R.counts?.length>1){out.push(sectionBlock("ລູກຄ້າແຕ່ລະວັນ"));for(const c of R.counts)out.push(noteBlock(`ວັນທີ ${c.date}  —  ລູກຄ້າ ${c.count} ຄົນ`));out.push(noteBlock("ຍອດລວມລູກຄ້າບໍ່ນັບຊ້ຳ"));}
  if(R.unknown)out.push(noteBlock(`ຂໍ້ມູນເກົ່າ ${R.unknown} ເຫດການຂາຍບໍ່ມີຈຳນວນຕອນ — ບໍ່ນຳມາລວມ`));
  const multi=R.B.multi?"ລູກຄ້າ 1 ຄົນ ເລືອກໄດ້ຫຼາຍໂຄງການ — ລວມເປີເຊັນອາດເກີນ 100%":"";
  const staff=R.users.map((u,i)=>({label:u.name,n:u.n,color:PALETTE[i%PALETTE.length],right:`${u.n} ຄົນ · ຂາຍ ${u.soldPlots} ຕອນ`}));
  out.push(chartRowBlock(chartBlock("ສະຖານະລູກຄ້າ",R.B.st,tot),chartBlock("ເຫັນໂຄສະນາຈາກໃສ",R.B.sr,tot)));
  out.push(chartRowBlock(chartBlock("ໂຄງການທີ່ສົນໃຈ",R.B.pj,tot,multi),
    chartBlock("ລາຍການບັນທຶກແຕ່ລະຄົນ",staff,tot)));
  out.push(sectionBlock(`ລາຍຊື່ລູກຄ້າ (${tot} ຄົນ)`));
  if(!tot) out.push(noteBlock("ບໍ່ມີຂໍ້ມູນ"));
  else{
    const cols=tableCols(R.kind);
    out.push(theadBlock(cols));
    const lim=forImage?Math.min(tot,IMG_MAX_ROWS):tot;
    for(let i=0;i<lim;i++) out.push(rowBlock(R,cols,R.rows[i],i));
    if(lim<tot) out.push(noteBlock(`… ແລະ ອີກ ${tot-lim} ຄົນ — ກົດ “ບັນທຶກ PDF” ເພື່ອເບິ່ງລາຍຊື່ຄົບ`,C_ORANGE));
  }
  if(!forImage) out.push(signBlock());
  return out;
}

/* ── ແບ່ງໜ້າ A4: ຫົວຕາຕະລາງຊ້ຳທຸກໜ້າ, ຫົວຂໍ້ບໍ່ຄ້າງຢູ່ທ້າຍໜ້າຄົນດຽວ ── */
const PAGE_TOP_CONT=112, PAGE_BOTTOM=RH-86;
function paginate(blocks){
  const pages=[]; let cur, y, head=null;
  const newPage=()=>{cur=[];pages.push(cur);y=pages.length===1?0:PAGE_TOP_CONT;};
  newPage();
  blocks.forEach((b,i)=>{
    if(b.type==="section") head=null;
    let need=b.h;
    if(b.keep||b.type==="thead"){
      for(let j=i+1;j<blocks.length&&j<=i+2;j++){need+=blocks[j].h; if(blocks[j].type!=="thead") break;}
    }
    if(y+need>PAGE_BOTTOM&&cur.length){
      newPage();
      if(b.type==="row"&&head){cur.push({b:head,y}); y+=head.h;}
    }
    cur.push({b,y}); y+=b.h;
    if(b.type==="thead") head=b;
  });
  return pages;
}
function drawPageChrome(x,R,pi,pn){
  if(pi>0){
    x.fillStyle=C_ORANGE; x.fillRect(0,0,RW,12);
    txt(x,R.title+" · "+R.period+(R.sub?" · "+R.sub:""),RM,70,rf(24,700),C_NAVY,"left",RW-2*RM-120);
    txt(x,"(ຕໍ່)",RW-RM,70,rf(20,400),C_MUTED,"right");
    x.fillStyle=C_LINE; x.fillRect(RM,92,RW-2*RM,2);
  }
  x.fillStyle=C_LINE; x.fillRect(RM,RH-68,RW-2*RM,2);
  txt(x,"U-SABAI LAND AND HOUSE · ລະບົບສະຖິຕິລູກຄ້າ · "+nowStamp(),RM,RH-32,rf(17,400),C_MUTED,"left",RW-2*RM-180);
  txt(x,"ໜ້າ "+(pi+1)+" / "+pn,RW-RM,RH-32,rf(18,700),C_MUTED,"right");
}
const toBlob=(c,type,q)=>new Promise((res,rej)=>{
  try{c.toBlob(b=>b?res(b):rej(new Error("ຮູບໃຫຍ່ເກີນໄປ")),type,q);}catch(e){rej(e);}
});
const blobBytes=async b=>new Uint8Array(await new Response(b).arrayBuffer());

/* ── ສ້າງໄຟລ໌ PDF ເອງ: ແຕ່ລະໜ້າເປັນຮູບ JPEG ຂະໜາດ A4 ── */
function pdfText(t){
  let h="FEFF";
  for(const ch of String(t)){
    const c=ch.codePointAt(0);
    if(c>0xFFFF){const v=c-0x10000; h+=(0xD800+(v>>10)).toString(16).padStart(4,"0")+(0xDC00+(v&0x3FF)).toString(16).padStart(4,"0");}
    else h+=c.toString(16).padStart(4,"0");
  }
  return "<"+h.toUpperCase()+">";
}
function buildPdf(pages,title){
  const enc=new TextEncoder(), parts=[], offs=[]; let len=0;
  const put=d=>{const b=typeof d==="string"?enc.encode(d):d; parts.push(b); len+=b.length;};
  const obj=(id,body)=>{offs[id]=len; put(id+" 0 obj\n"); if(typeof body==="string") put(body); else body(); put("\nendobj\n");};
  const PW=595.28, PH=841.89, n=pages.length, first=4, total=first+n*3;
  put("%PDF-1.4\n"); put(new Uint8Array([37,226,227,207,211,10]));
  obj(1,"<< /Type /Catalog /Pages 2 0 R >>");
  obj(2,"<< /Type /Pages /Kids ["+pages.map((_,i)=>(first+i*3)+" 0 R").join(" ")+"] /Count "+n+" >>");
  obj(3,"<< /Title "+pdfText(title)+" /Producer (U-SABAI customer app) /Creator (U-SABAI) >>");
  pages.forEach((pg,i)=>{
    const pid=first+i*3, cid=pid+1, iid=pid+2;
    obj(pid,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
    const cs=`q ${PW} 0 0 ${PH} 0 0 cm /Im${i} Do Q`;
    obj(cid,`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    obj(iid,()=>{
      put(`<< /Type /XObject /Subtype /Image /Width ${pg.w} /Height ${pg.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >>\nstream\n`);
      put(pg.bytes); put("\nendstream");
    });
  });
  const xref=len;
  let t="xref\n0 "+total+"\n0000000000 65535 f \n";
  for(let i=1;i<total;i++) t+=String(offs[i]).padStart(10,"0")+" 00000 n \n";
  put(t);
  put("trailer\n<< /Size "+total+" /Root 1 0 R /Info 3 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
async function renderPdf(R,logo){
  const pages=paginate(reportBlocks(R,logo,false));
  const c=document.createElement("canvas"); c.width=RW; c.height=RH;
  const x=c.getContext("2d");
  const jpegs=[], previews=[];
  for(let i=0;i<pages.length;i++){
    x.fillStyle="#fff"; x.fillRect(0,0,RW,RH);
    pages[i].forEach(({b,y})=>{x.save(); b.draw(x,y); x.restore();});
    drawPageChrome(x,R,i,pages.length);
    const blob=await toBlob(c,"image/jpeg",0.9);
    jpegs.push({bytes:await blobBytes(blob),w:RW,h:RH});
    previews.push(URL.createObjectURL(blob));
  }
  return {blob:buildPdf(jpegs,R.title+" "+R.period),previews};
}
async function renderPng(R,logo){
  const blocks=reportBlocks(R,logo,true);
  const H=blocks.reduce((a,b)=>a+b.h,0)+84;
  const c=document.createElement("canvas"); c.width=RW; c.height=H;
  const x=c.getContext("2d");
  x.fillStyle="#fff"; x.fillRect(0,0,RW,H);
  let y=0; blocks.forEach(b=>{x.save(); b.draw(x,y); x.restore(); y+=b.h;});
  x.fillStyle=C_LINE; x.fillRect(RM,H-70,RW-2*RM,2);
  txt(x,"ສ້າງໂດຍລະບົບສະຖິຕິລູກຄ້າ U-SABAI LAND AND HOUSE · "+nowStamp(),RW/2,H-30,rf(18,400),C_MUTED,"center",RW-2*RM);
  const blob=await toBlob(c,"image/png");
  return {blob,previews:[URL.createObjectURL(blob)]};
}
/* ── ປຸ່ມກົດ → ສ້າງລາຍງານ → ເປີດໜ້າຕ່າງ ແຊຣ໌ / ດາວໂຫຼດ / ພິມ ──
   (ແຍກເປັນ 2 ຂັ້ນ ເພາະໂທລະສັບຍອມໃຫ້ແຊຣ໌ໄຟລ໌ໄດ້ສະເພາະຕອນກົດປຸ່ມໂດຍກົງ) */
const isTouch=()=>{try{return matchMedia("(pointer:coarse)").matches||/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);}catch(_){return false;}};
const canShareFile=f=>{try{return !!(navigator.share&&navigator.canShare&&navigator.canShare({files:[f]}));}catch(_){return false;}};
function reportReady(kind){
  if(!connected){toast("ຖານຂໍ້ມູນຍັງບໍ່ພ້ອມ");return false;}
  if(kind==="day"&&!chosenDates().length){toast("ກະລຸນາເລືອກວັນທີ");return false;}
  if(kind!=="day"&&!monthScope().valid){toast("ກວດວັນທີກ່ອນ");return false;}
  return true;
}
function captionFor(R){
  const days=R.counts||[];
  const period=days.length>1?"ວັນທີ "+days[0].date+" – "+days.at(-1).date+" ("+days.length+" ວັນທີ່ເລືອກ)":R.period;
  return shareCaption(period,R.rows.length);
}
function copyReportText(kind){
  if(reportReady(kind)) return copyReportCaption(captionFor(reportData(kind)));
}
async function copyReportCaption(value){
  try{
    await navigator.clipboard.writeText(value);
    toast("ຄັດລອກແລ້ວ");
  }catch(_){
    const d=$("#report-text-dialog"), t=$("#report-text-value");
    t.value=value;
    if(!d.open) d.showModal();
    t.focus();t.select();t.setSelectionRange(0,t.value.length);
    try{
      if(document.execCommand("copy")) toast("ຄັດລອກແລ້ວ");
    }catch(_){}
  }
}
let exState=null, reportBusy=false;
async function makeReport(kind,fmt){
  if(reportBusy||!reportReady(kind)) return;
  const selected=actor();
  const reporter=selected?who(selected):"";
  const R={...reportData(kind),reporter};
  const btn=$(kind==="day"?(fmt==="pdf"?"#btnDayPdf":"#btnDayImg"):(fmt==="pdf"?"#btnMonPdf":"#btnMonImg"));
  const label=btn.innerHTML;
  reportBusy=true; btn.disabled=true; btn.textContent="ກຳລັງສ້າງ…";
  try{
    await reportFonts();
    const logo=await reportLogo();
    const out=fmt==="pdf"?await renderPdf(R,logo):await renderPng(R,logo);
    const name=R.file+"."+fmt;
    let file;
    try{ file=new File([out.blob],name,{type:out.blob.type}); }catch(_){ file=out.blob; }
    openExport({file,name,fmt,previews:out.previews,title:R.title+" · "+R.period+(R.sub?" · "+R.sub:""),caption:captionFor(R)});
  }catch(e){ console.error(e); toast("ສ້າງລາຍງານບໍ່ໄດ້: "+((e&&e.message)||e)); }
  reportBusy=false; btn.disabled=false; btn.innerHTML=label;
}
function clearExport(){
  if(!exState) return;
  exState.previews.forEach(u=>URL.revokeObjectURL(u));
  if(exState.dl) URL.revokeObjectURL(exState.dl);
  $("#sheetprint").innerHTML="";
  exState=null;
}
function openExport(st){
  clearExport(); exState=st;
  $("#exTitle").textContent=st.fmt==="pdf"?"ລາຍງານ PDF ພ້ອມແລ້ວ":"ຮູບລາຍງານພ້ອມແລ້ວ";
  $("#exImg").src=st.previews[0];
  const kb=Math.max(1,Math.round(st.file.size/1024));
  $("#exMeta").innerHTML=`<b>${esc(st.title)}</b><br><span class="num">${esc(st.name)} · ${kb>=1024?(kb/1024).toFixed(1)+" MB":kb+" KB"}${st.fmt==="pdf"?" · "+st.previews.length+" ໜ້າ":""}</span>`;
  $("#exText").value=st.caption;
  const touch=isTouch(), share=canShareFile(st.file);
  $("#btnExShare").classList.toggle("hide",!share);
  $("#btnExDown").classList.toggle("orange",!share);
  $("#btnExDown").classList.toggle("ghost",share);
  $("#btnExPrint").classList.toggle("hide",touch||st.fmt!=="pdf");
  $("#exHint").classList.toggle("hide",!(touch&&st.fmt==="png"));
  $("#exsheet").classList.add("on");
}
function validExport(){
  if(!exState){toast("ກະລຸນາສ້າງລາຍງານໃໝ່");return false;}return true;
}
function exDownload(){
  if(!validExport()) return;
  if(!exState.dl) exState.dl=URL.createObjectURL(exState.file);
  const a=document.createElement("a");
  a.href=exState.dl; a.download=exState.name; a.rel="noopener";
  document.body.appendChild(a); a.click(); a.remove();
  toast(isTouch()?"ກຳລັງບັນທຶກ — ເບິ່ງໃນແອັບ Files / ດາວໂຫຼດ":"ດາວໂຫຼດແລ້ວ — ເບິ່ງໃນໂຟນເດີ Downloads");
}
$("#btnExShare").onclick=async()=>{
  if(!validExport()) return;
  try{ await navigator.share({files:[exState.file],text:exState.caption}); }
  catch(e){ if(e&&e.name==="AbortError") return; exDownload(); }
};
$("#btnExCopy").onclick=()=>{
  if(validExport()) return copyReportCaption(exState.caption);
};
$("#btnExDown").onclick=exDownload;
$("#btnExPrint").onclick=()=>{
  if(!validExport()) return;
  $("#sheetprint").innerHTML=exState.previews.map(u=>`<img src="${u}" alt="">`).join("");
  const imgs=[...$("#sheetprint").querySelectorAll("img")];
  Promise.all(imgs.map(im=>im.complete?1:new Promise(r=>{im.onload=im.onerror=r;}))).then(()=>setTimeout(()=>{if(validExport())print();},80));
};
const closeEx=()=>$("#exsheet").classList.remove("on");
$("#btnExClose").onclick=closeEx;
$("#exsheet").addEventListener("click",e=>{if(e.target===$("#exsheet"))closeEx();});

/* ══ ຈັດການລາຍການເລືອກ (ໜ້າຜູ້ດູແລ): ໂຄງການ / ສະຖານະ / ເຫັນໂຄສະນາຈາກໃສ ══
   ລຶບໄດ້ທຸກລາຍການ (ບໍ່ມີຄ່າຫຼັກທີ່ລັອກ) — ລູກຄ້າເກົ່າບໍ່ຖືກກະທົບ */
const ADMIN_LISTS={
  project:{box:"#projlist",input:"#ad-proj",btn:"#btnAddProj",what:"ໂຄງການ",empty:"ຍັງບໍ່ມີໂຄງການ — ເພີ່ມຢູ່ລຸ່ມນີ້"},
  status:{box:"#statlist",input:"#ad-stat",btn:"#btnAddStat",what:"ສະຖານະ",empty:"ຍັງບໍ່ມີສະຖານະ",min:1},
  source:{box:"#srclist",input:"#ad-src",btn:"#btnAddSrc",what:"ຊ່ອງທາງ",empty:"ຍັງບໍ່ມີລາຍການ — ເພີ່ມຢູ່ລຸ່ມນີ້"}
};
function usageCount(kind,label){
  const a=alive();
  if(kind==="project") return a.filter(i=>projOf(i).includes(label)).length;
  if(kind==="status"){const id=idOfLabel(label);return a.filter(i=>(i.status||"open")===id).length;}
  return a.filter(i=>(i.source||"")===label).length;
}
function renderAdminList(kind){
  const A=ADMIN_LISTS[kind], el=$(A.box); if(!el) return;
  const list=LISTS[kind].get();
  let html=list.length?list.map(v=>{
    let sub=`ໃຊ້ຢູ່ ${usageCount(kind,v)} ຄົນ`;
    if(kind==="status"){
      const id=idOfLabel(v);
      if(id==="sold") sub+=" · ນັບເປັນ “ປິດຍອດຂາຍແລ້ວ” ໃນສະຫຼຸບ";
      if(id==="open") sub+=" · ນັບເປັນ “ຜູ້ສົນໃຈ” ໃນສະຫຼຸບ";
      if(id===defStatus()) sub+=" · ຄ່າເລີ່ມຕົ້ນຕອນບັນທຶກ";
    }
    return `<div class="item"><span class="meta"><span class="nm">${esc(v)}</span><span class="sub">${sub}</span></span>
      <button class="btn danger sm" data-del="${esc(v)}">ລຶບ</button></div>`;
  }).join(""):`<div class="empty">${A.empty}</div>`;
  if(kind==="status"){
    const miss=["open","sold"].filter(id=>!list.includes(BUILTIN[id]));
    if(miss.length) html+=`<div class="restore">${miss.map(id=>`<button class="btn ghost sm" data-restore="${id}">↩ ເອົາ “${esc(BUILTIN[id])}” ຄືນ</button>`).join("")}</div>`;
  }
  el.innerHTML=html;
}
const renderProjects=()=>renderAdminList("project");
const renderStatuses=()=>renderAdminList("status");
const renderSources=()=>renderAdminList("source");

/* ລາຍການປ່ຽນ → ວາດທຸກບ່ອນທີ່ກ່ຽວຂ້ອງໃໝ່ (ຮັກສາສິ່ງທີ່ກຳລັງເລືອກຢູ່) */
function afterListChange(){
  renderProjects(); renderStatuses(); renderSources();
  refreshChips("#a-projects");
  if(!allStatus().some(x=>x.id===addStatus)){ addStatus=defStatus(); addStatusTouched=false; }
  if($("#a-status").value!==ADDNEW) fillStatusSel("#a-status",addStatus,{withAdd:true});
  if(addSource&&!SOURCES.includes(addSource)) addSource="";
  if($("#a-source").value!==ADDNEW) fillSourceSel("#a-source",addSource);
  fillStatusSel("#l-status",listFilter,{withAll:true,withData:true});
  renderList(); renderSummary(); renderDaily();
}

Object.entries(ADMIN_LISTS).forEach(([kind,A])=>{
  if(!$(A.btn)||!$(A.input)||!$(A.box))return;
  const add=async()=>{
    const v=$(A.input).value.trim().replace(/\s+/g," ");
    if(!v){ toast("ພິມຊື່"+A.what+"ກ່ອນ"); $(A.input).focus(); return; }
    if(kind==="project"&&v===NOPROJ){ toast("ໃຊ້ຊື່ນີ້ບໍ່ໄດ້"); return; }
    if(LISTS[kind].get().includes(v)){ toast("ມີ"+A.what+"ນີ້ແລ້ວ"); return; }
    const b=$(A.btn); b.disabled=true;
    try{ await listAdd(kind,v); $(A.input).value=""; toast("ເພີ່ມ"+A.what+"ແລ້ວ ✓"); afterListChange(); }
    catch(e){ toast(writeErr(e)); }
    b.disabled=false;
  };
  $(A.btn).onclick=add;
  $(A.input).addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); add(); } });
  $(A.box).addEventListener("click",async e=>{
    const r=e.target.closest("[data-restore]");
    if(r){
      const id=r.dataset.restore, lab=BUILTIN[id], cur=STATUS_LIST.filter(x=>x!==lab);
      let next;
      if(id==="open") next=[lab,...cur];
      else{ const i=cur.indexOf(BUILTIN.open); next=cur.slice(); next.splice(i>=0?i+1:0,0,lab); }
      try{ await listWhole("status",next); toast("ເອົາຄືນແລ້ວ ✓"); afterListChange(); }
      catch(err){ toast(writeErr(err)); }
      return;
    }
    const b=e.target.closest("[data-del]"); if(!b) return;
    const v=b.dataset.del, list=LISTS[kind].get();
    if(A.min&&list.length<=A.min){ toast("ຕ້ອງມີຢ່າງໜ້ອຍ 1 ລາຍການ — ເພີ່ມລາຍການໃໝ່ກ່ອນ ແລ້ວຈຶ່ງລຶບອັນນີ້"); return; }
    const n=usageCount(kind,v);
    let msg=`ລຶບ “${v}” ອອກຈາກລາຍການເລືອກ?\n\nລູກຄ້າເກົ່າ ${n} ຄົນ ທີ່ໃຊ້ລາຍການນີ້ ຈະຍັງສະແດງຄືເກົ່າ (ບໍ່ຖືກລຶບ)`;
    if(kind==="status"&&idOfLabel(v)==="sold")
      msg+=`\n\nໝາຍເຫດ: ຖ້າລຶບ ຈະເລືອກ “ປິດຍອດຂາຍແລ້ວ” ບໍ່ໄດ້ອີກ ແລະ ກ່ອງ “ປິດຍອດຂາຍແລ້ວ” ໃນໜ້າສະຫຼຸບ ຈະນັບແຕ່ລູກຄ້າເກົ່າ — ກົດ “ເອົາຄືນ” ໄດ້ທຸກເວລາ`;
    if(!confirm(msg)) return;
    try{ await listRemove(kind,v); toast("ລຶບແລ້ວ"); afterListChange(); }
    catch(err){ toast(writeErr(err)); }
  });
});

$("#recorder").onchange=e=>setRecorder(e.target.value);
$("#recorder-cancel").onclick=()=>$("#recorder-dialog").close();
$("#recorder-confirm").onclick=()=>{
  setRecorder($("#recorder-pick").value);if(!currentRecorder()){toast("ກະລຸນາເລືອກຊື່");return;}
  $("#recorder-dialog").close();
};
function openRecorders(){
  if($("#recorder-dialog").open)$("#recorder-dialog").close();
  $("#navAdmin").click();$("#ad-name").focus();
}
$("#manage-recorders").onclick=openRecorders;
$("#lnRecorderAddFromDialog").onclick=openRecorders;
$("#btnMakeStaff").onclick=async()=>{
  const field=$("#ad-name"),btn=$("#btnMakeStaff");
  const name=field.value.trim().replace(/\s+/g," ");
  if(name.length<2||name.length>60||/[0-9@<>\u0000-\u001f]/.test(name)){toast("ໃສ່ຊື່ຜູ້ບັນທຶກເທົ່ານັ້ນ");return;}
  const already=recorderChoices().find(s=>s.name.toLowerCase()===name.toLowerCase());
  if(already){setRecorder(already.id);$("#nav button[data-v=add]").click();return;}
  btn.disabled=true;
  try{
    await publicSession();
    const r=await addDoc(collection(db,"ln_public_recorders"),{name,active:true});
    if(!staff.some(v=>v.id===r.id))staff.push({id:r.id,name,active:true});
    refreshRecorderChoices();setRecorder(r.id);field.value="";
    toast("ເພີ່ມຊື່ຜູ້ບັນທຶກແລ້ວ ✓");$("#nav button[data-v=add]").click();
  }catch(e){toast(writeErr(e));}finally{btn.disabled=false;}
};
setInterval(currentRecorder,1000);
onSnapshot(collection(db,"ln_public_recorders"), snap=>{
 staff=snap.docs.map(r=>({id:r.id,name:r.data().name,active:r.data().active}))
  .filter(s=>typeof s.name==="string"&&s.name).sort((a,b)=>a.name.localeCompare(b.name));
 refreshRecorderChoices();
},()=>{});

const dayKey=/^20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
const validDay=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=10000)&&v[1]+v[2]<=v[0];
function projectDayRows(days){
 const enriched=[];
 for(const [date,counts] of Object.entries(days).sort(([a],[b])=>b.localeCompare(a))){
  if(!dayKey.test(date)||!validDay(counts))continue;
  const [total,open,sold]=counts;
  for(let i=0;i<total&&enriched.length<10000;i++){
    const status=i<sold?"sold":i<sold+open?"open":"masked-other";
    const n=enriched.length+1;
    enriched.push({id:"mask-"+n,name:"ລູກຄ້າ "+String(n).padStart(2,"0"),phone:"",
      nophone:false,masked:true,date,lastDate:date,by:"",projects:[],note:"",source:"",status,history:[{d:date,st:status,t:i}]});
  }
 }
 return enriched;
}
STATUS_LIST=[...STATUS_LIST,"ຈອງ","ສະຖານະອື່ນ"];
try{
 const own=JSON.parse(LS.get("ln_template_catalog_v2")||"{}");
 const sane=x=>Array.isArray(x)?x.filter(v=>typeof v==="string"&&v.length&&v.length<=80).slice(0,100):null;
 PROJECTS=sane(own.projects)||PROJECTS;
 const st=sane(own.status);if(st?.length)STATUS_LIST=st;
 SOURCES=sane(own.source)||SOURCES;
}catch(_){}
setDeviceBanner(LS.get("ln_template_banner")||"");
function renderMaskedMonth(days){items=projectDayRows(days).map(x=>{
 if(x.status==="masked-other"){x.status="ສະຖານະອື່ນ";x.history[0].st=x.status;}return x;
});afterListChange();renderAll();}
connected=true;$("#btnAdd").disabled=false;showApp();afterListChange();
fetch("ln-public-days.json?v=1").then(r=>{if(!r.ok)throw Error("snapshot unavailable");return r.json();}).then(seed=>{
 renderMaskedMonth(seed);
 onSnapshot(collection(db,"ln_public_daily"),snap=>{
  const all={...seed};
  for(const r of snap.docs){const d=r.data();if(dayKey.test(r.id)){const v=[d.total,d.open,d.sold];if(validDay(v))all[r.id]=v;}}
  renderMaskedMonth(all);
 },()=>{});
}).catch(()=>toast("ໂຫຼດສະຖິຕິບໍ່ໄດ້"));
