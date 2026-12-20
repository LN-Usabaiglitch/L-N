import { localDay, combinePublic, reconcilePrivate, maskedPending, validDay as isDay } from "./ln-customer-view.js?v=20261217-sales2";
// ln-standard.js
import { MANAGERS, FIREBASE_CONFIG } from "./config.js?v=2";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeAuth, onAuthStateChanged, signInAnonymously, browserLocalPersistence, inMemoryPersistence, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// ln-standard-report.js?v=1
function eventKind(st) {
  if (st === "sold") return "sale";
  if (typeof st === "string" && /^(ຈອງ|ມັດຈຳ|ມັດຈໍາ|ວາງມັດຈຳ|ວາງມັດຈໍາ)/.test(st)) return "reserve";
  return "";
}
function events(history) {
  let prev = "";
  return history.map((e) => {
    const k = eventKind(e.st), explicit = Object.prototype.hasOwnProperty.call(e, "q"), q = Number(e.q);
    const count = explicit && Number.isSafeInteger(q) && q > 0 && e.kind === k ? q : 0;
    const unknown = !explicit && k === "sale" && prev !== "sale";
    const result = { ...e, sale: k === "sale" ? count : 0, reserve: k === "reserve" ? count : 0, unknown: unknown ? 1 : 0 };
    if (e.st) prev = k;
    return result;
  });
}
function sum(events2) {
  return events2.reduce((a, e) => ({ soldPlots: a.soldPlots + e.sale, reservedPlots: a.reservedPlots + e.reserve, unknown: a.unknown + e.unknown }), { soldPlots: 0, reservedPlots: 0, unknown: 0 });
}
function plotTotals(history) {
  return sum(events(history));
}
function quantityText(p) {
  return "ຂາຍ ".concat(p.soldPlots, " ຕອນ · ຈອງ ").concat(p.reservedPlots, " ຕອນ").concat(p.unknown ? " · ຍອດເກົ່າບໍ່ລະບຸຈຳນວນ" : "");
}
function periodData(items2, timeline2, from, to, project, projOf2, who2, noProject, selectedDates = null) {
  var _a;
  const all = [], by = /* @__PURE__ */ new Map(), activity = [];
  const selected = selectedDates ? new Set(selectedDates) : null;
  const includesDate = (d) => !!d && d >= from && d <= to && (!selected || selected.has(d));
  const byOf = (i) => i._by ?? i.by;
  for (const it of items2) {
    if (it.deleted) continue;
    const h = timeline2(it), e = events(h).filter((x) => includesDate(x.d) && (!project || (project === noProject ? !(Array.isArray(x.pj) ? x.pj : projOf2(it)).length : (Array.isArray(x.pj) ? x.pj : projOf2(it)).includes(project))));
    if (!e.length) continue;
    const last = e[e.length - 1], totals2 = sum(e), first = ((_a = h[0]) == null ? void 0 : _a.d) || it.date, fresh2 = includesDate(first);
    const row = { ...it, interests:[...new Set(e.flatMap(x=>Array.isArray(x.pj)?x.pj:projOf2(it)))], source: typeof last.source === "string" ? last.source : it.source, status: last.st || "open", _by: last.by ?? it.by, _first: first, _visit: h.findIndex((x) => x.d === last.d && x.t === last.t) + 1, _new: fresh2, _note: last.n || "", _reportDate: last.d, _plots: totals2 };
    if (Array.isArray(last.pj)) row.projects = last.pj;
    all.push(row);
    for (const a of e) {
      const em = a.by ?? it.by ?? "", id = it.id || it;
      if (!by.has(em)) by.set(em, { em, name: who2(em), ids: /* @__PURE__ */ new Set(), soldIds: /* @__PURE__ */ new Set(), soldPlots: 0, reservedPlots: 0 });
      const u = by.get(em);
      u.ids.add(id);
      u.soldPlots += a.sale;
      u.reservedPlots += a.reserve;
      if (a.sale || a.unknown) u.soldIds.add(id);
      activity.push(a);
    }
  }
  all.sort((a, b) => Number(b._new) - Number(a._new) || a._reportDate.localeCompare(b._reportDate));
  const fresh = all.filter((r) => !r.masked && r._new), upd = all.filter((r) => !r.masked && !r._new), totals = sum(activity);
  const users = [...by.values()].map((u) => ({ em: u.em, name: u.name, n: u.ids.size, sold: u.soldIds.size, soldPlots: u.soldPlots, reservedPlots: u.reservedPlots })).sort((a, b) => b.n - a.n);
  return { all, fresh, upd, users, byOf, ...totals, sold: all.filter((r) => r._plots.soldPlots > 0 || r._plots.unknown).length, nop: all.filter((i) => i.nophone || !String(i.phone || "").replace(/\D/g, "")).length };
}
function selectedPeriodData(items2, timeline2, dates, projOf2, who2, noProject) {
  const days = [...new Set(dates)].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const D = periodData(items2, timeline2, days[0] || "9999-12-31", days[days.length - 1] || "0000-01-01", null, projOf2, who2, noProject, days);
  const counts = days.map((d) => ({ date: d, count: periodData(items2, timeline2, d, d, null, projOf2, who2, noProject).all.length }));
  return { ...D, days, counts, d: days[0] || "" };
}
function shareCaption(period, total) {
  return ["ລາຍງານລູກຄ້າ — U-SABAI LAND AND HOUSE", period + " ລູກຄ້າ " + total + " ຄົນ"].join("\n");
}

// ln-standard.js
import { initializeFirestore, memoryLocalCache, collection, doc, onSnapshot, serverTimestamp, writeBatch, setDoc, addDoc, increment, query, where, getDocsFromServer, getCountFromServer, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
var PROJECTS = [];
let teamProjectChoices = [];
const projectName = v => typeof v==="string" ? v.trim().replace(/\s+/g," ").normalize("NFC") : "";
const projectKey = v => projectName(v).toLowerCase();
const uniqueProjects = labels => {
  const projects=new Map();
  for(const label of labels){
    const v=projectName(label),k=projectKey(v);
    if(v && v.length<=80 && v!==NOPROJ && !["open","sold","all",ADDNEW,OTHERKEY].includes(v) && !projects.has(k)) projects.set(k,v);
  }
  return [...projects.values()];
};
var $ = (s) => document.querySelector(s);
var esc = (s) => String(s != null ? s : "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
var LS = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch (_) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch (_) {
    }
  }
};
if (FIREBASE_CONFIG.apiKey.startsWith("PASTE")) {
  $("#setup").classList.add("on");
  throw new Error("no config");
}
// An old cached HTML shell can load this new module before its own cache expires.
if(!document.querySelector('#ln-access')){
  const fresh=new URL(location.href);
  fresh.searchParams.set("v","20261217-sales7");
  if(fresh.href!==location.href)location.replace(fresh.href);
  throw Error("L-N update required");
}
const viewParams=new URLSearchParams(location.search);
let workKey=viewParams.get("view")==="work" ? location.hash.match(/^#k=([A-Za-z0-9_-]{43})$/)?.[1] : null;
const remembered="ln-sales-device-v1";
const workMode=!!workKey || LS.get(remembered)==="yes";
var publicApp = initializeApp(FIREBASE_CONFIG,workMode?"ln-sales-device":"ln-template-public");
// Choose persistence before initialization so a second tab doesn't migrate the active session.
var auth = initializeAuth(publicApp,{persistence:workMode?browserLocalPersistence:inMemoryPersistence});
var sessionReady = auth.authStateReady();
var db = initializeFirestore(publicApp, { localCache: memoryLocalCache() });
var items = [];
var staff = [];
var connected = false;
var addStatus = "open";
var editStatus = "open";
var listFilter = "all";
var addSource = "";
var editSource = "";
var picOf = () => "";
var recorderSelection = "";
var recorderUntil = 0;
var recorderVersion = 0;
var recorderChoices = () => staff.filter((s) => s.active !== false);
function setRecorder(id) {
  recorderSelection = recorderChoices().some((s) => s.id === id) ? id : "";
  recorderUntil = recorderSelection ? Date.now() + 5 * 60 * 1e3 : 0;
  recorderVersion++;
  $("#recorder").value = recorderSelection;
}
function currentRecorder() {
  if (recorderSelection && (Date.now() >= recorderUntil || !recorderChoices().some((s) => s.id === recorderSelection))) setRecorder("");
  return recorderChoices().find((s) => s.id === recorderSelection) || null;
}
var actor = () => {
  var _a;
  return ((_a = currentRecorder()) == null ? void 0 : _a.name) || "";
};
function refreshRecorderChoices() {
  for (const id of ["#recorder", "#recorder-pick"]) {
    const sel = $(id), prev = id === "#recorder" ? recorderSelection : sel.value;
    sel.replaceChildren(new Option("ເລືອກຊື່", ""), ...recorderChoices().map((s) => new Option(s.name, s.id)));
    sel.value = recorderChoices().some((s) => s.id === prev) ? prev : "";
  }
  if (recorderSelection && !recorderChoices().some((s) => s.id === recorderSelection)) setRecorder("");
  const list = $("#stafflist");
  list.replaceChildren();
  if (!recorderChoices().length) list.textContent = "ຍັງບໍ່ມີຊື່ຜູ້ບັນທຶກ";
  for (const recorder of recorderChoices()) {
    const p = document.createElement("p");
    p.className = "item";
    p.textContent = recorder.name;
    list.append(p);
  }
}
function askRecorder() {
  refreshRecorderChoices();
  const d = $("#recorder-dialog");
  if (!d.open) d.showModal();
}
async function publicSession() {
  await sessionReady;
  const u = auth.currentUser || (await signInAnonymously(auth)).user;
  if (!u.isAnonymous) throw Error("ກະລຸນາໂຫຼດໜ້າໃໝ່");
  return u;
}
var saving = false;
var PERSON = '<svg class="ico-p" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.2a5.1 5.1 0 1 0 0-10.2 5.1 5.1 0 0 0 0 10.2Zm0 1.9c-4.5 0-8.2 2.3-8.2 5.1V22h16.4v-2.8c0-2.8-3.7-5.1-8.2-5.1Z"/></svg>';
var PH_PREFIX = "020";
var NOPHONE = "ບໍ່ມີເບີ";
var digitsOf = (p) => String(p != null ? p : "").replace(/\D/g, "");
function phoneOk(v) {
  const d = digitsOf(v);
  if (!d) return false;
  const sub = d.startsWith("0") ? d.slice(3) : d;
  return sub.length >= 7;
}
function findByPhone(v) {
  const d = digitsOf(v);
  if (!d) return null;
  return alive().find((i) => digitsOf(i.phone) === d) || null;
}
function fmtPhone(p) {
  const d = String(p != null ? p : "").replace(/\D/g, "");
  if (!d) return NOPHONE;
  if (d.length === 11 && d.startsWith("0")) return "".concat(d.slice(0, 3), " ").concat(d.slice(3, 7), " ").concat(d.slice(7));
  if (d.length === 10 && d.startsWith("0")) return "".concat(d.slice(0, 3), " ").concat(d.slice(3, 6), " ").concat(d.slice(6));
  return String(p != null ? p : "");
}
var nPeople = (n) => "".concat(n, '<i class="unit">ຄົນ</i>');
var PALETTE = ["#C4620E", "#16255A", "#2E6B4C", "#8A2BE2", "#0E7490", "#B3261E", "#B7791F", "#4C51BF", "#0F766E", "#9D174D"];
var colorOf = (s, i) => PALETTE[(i >= 0 ? i : 0) % PALETTE.length];
var RESERVED = "ຈອງແລ້ວ";
var BUILTIN = { open: "ສົນໃຈ / ຖາມ", sold: "ປິດຍອດຂາຍແລ້ວ" };
var idOfLabel = (l) => l === BUILTIN.open ? "open" : l === BUILTIN.sold ? "sold" : l;
var STATUS_LIST = [BUILTIN.open, BUILTIN.sold];
var DEFAULT_SOURCES = ["ເພຈ Facebook", "ປ້າຍໂຄສະນາ", "ອື່ນໆ"];
var SOURCES = [...DEFAULT_SOURCES];
var NOSRC = "ບໍ່ໄດ້ລະບຸ";
var allStatus = () => [.../* @__PURE__ */ new Set([...STATUS_LIST, RESERVED, BUILTIN.sold])].map((l) => ({ id: idOfLabel(l), label: l }));
var statusLabel = (id) => BUILTIN[id || "open"] || id;
var statusClass = (id) => id === "sold" ? "sold" : id === "open" ? "open" : "other";
function defStatus() {
  const ids = allStatus().map((x) => x.id);
  if (ids.includes("open")) return "open";
  return ids.find((x) => x !== "sold") || ids[0] || "open";
}
var ST_PALETTE = ["#C4620E", "#8A2BE2", "#0E7490", "#B3261E", "#B7791F", "#4C51BF", "#0F766E", "#9D174D", "#A16207", "#475569"];
var hashIdx = (s, n) => {
  let h = 0;
  for (const ch of String(s)) h = h * 31 + ch.codePointAt(0) >>> 0;
  return h % n;
};
function statusColor(id) {
  id = id || "open";
  if (id === "sold") return "#2E6B4C";
  if (id === "open") return "#16255A";
  const custom = allStatus().filter((x) => x.id !== "open" && x.id !== "sold").map((x) => x.id);
  const i = custom.indexOf(id);
  return ST_PALETTE[(i >= 0 ? i : hashIdx(id, ST_PALETTE.length)) % ST_PALETTE.length];
}
var SRC_PALETTE = ["#1877F2", "#C4620E", "#2E6B4C", "#8A2BE2", "#0E7490", "#B7791F", "#9D174D", "#4C51BF"];
var sourceColor = (s) => {
  if (!s) return "#9AA0A6";
  const i = SOURCES.indexOf(s);
  return SRC_PALETTE[(i >= 0 ? i : hashIdx(s, SRC_PALETTE.length)) % SRC_PALETTE.length];
};
var ADDNEW = "__add__";
function statusOptions(withData) {
  const list = allStatus();
  if (withData) {
    const have = new Set(list.map((x) => x.id));
    items.filter((i) => !i.deleted).forEach((i) => {
      const s = i.status || "open";
      if (!have.has(s)) {
        have.add(s);
        list.push({ id: s, label: statusLabel(s), old: true });
      }
    });
  }
  return list;
}
function fillStatusSel(sel, cur, opts) {
  opts = opts || {};
  const el = $(sel);
  if (!el) return;
  const list = statusOptions(!!opts.withData);
  if (cur && cur !== "all" && cur !== ADDNEW && !list.some((x) => x.id === cur)) list.push({ id: cur, label: statusLabel(cur), old: true });
  const html = (opts.withAll ? '<option value="all">ທັງໝົດ</option>' : "") + list.map((x) => '<option value="'.concat(esc(x.id), '">').concat(esc(x.label)).concat(x.old ? " (ລຶບອອກຈາກລາຍການແລ້ວ)" : "", "</option>")).join("") + (opts.withAdd ? '<option value="'.concat(ADDNEW, '">+ ເພີ່ມລາຍການໃໝ່</option>') : "");
  if (el._sig !== html) {
    el.innerHTML = html;
    el._sig = html;
  }
  const ok = [...el.options].some((o) => o.value === cur && cur !== ADDNEW);
  el.value = ok ? cur : opts.withAll ? "all" : defStatus();
}
function fillSourceSel(sel, cur, opts) {
  opts = opts || {};
  const el = $(sel);
  if (!el) return;
  const list = [...SOURCES];
  const extra = cur && cur !== ADDNEW && !list.includes(cur);
  const html = '<option value="">— '.concat(NOSRC, " —</option>") + list.map((s) => '<option value="'.concat(esc(s), '">').concat(esc(s), "</option>")).join("") + (extra ? '<option value="'.concat(esc(cur), '">').concat(esc(cur), " (ລຶບອອກຈາກລາຍການແລ້ວ)</option>") : "") + (opts.withAdd !== false ? '<option value="'.concat(ADDNEW, '">+ ເພີ່ມລາຍການໃໝ່</option>') : "");
  if (el._sig !== html) {
    el.innerHTML = html;
    el._sig = html;
  }
  el.value = cur && cur !== ADDNEW ? cur : "";
}
var LISTS = {
  status: { field: "statusList", get: () => STATUS_LIST, set: (v) => {
    STATUS_LIST = v;
  } },
  source: { field: "sources", get: () => SOURCES, set: (v) => {
    SOURCES = v;
  } },
  project: { field: "projects", get: () => PROJECTS, set: (v) => {
    PROJECTS = v;
  } }
};
async function listAdd(kind, label) {
  const L = LISTS[kind], base = L.get();
  if (!label || label.length > 80 || ["open", "sold", "all", ADDNEW, OTHERKEY].includes(label)) throw Error("ໃຊ້ຊື່ນີ້ບໍ່ໄດ້");
  if (base.includes(label)) return false;
  L.set([...base, label]);
  saveDeviceCatalog();
  return true;
}
async function listRemove(kind, label) {
  const L = LISTS[kind];
  L.set(L.get().filter((v) => v !== label));
  saveDeviceCatalog();
}
async function listWhole(kind, list) {
  const L = LISTS[kind];
  L.set(list);
  saveDeviceCatalog();
}
function saveDeviceCatalog() {
  LS.set("ln_template_catalog_v2", JSON.stringify({ projects: PROJECTS, status: STATUS_LIST, source: SOURCES }));
}
function setDeviceBanner(line) {
  $("#banner").textContent = line;
  $("#banner").classList.toggle("hide", !line);
  $("#ad-banner").value = line;
  syncHeaderHeight();
}
$("#btnSaveBanner").onclick = () => {
  const line = $("#ad-banner").value.trim().slice(0, 180);
  LS.set("ln_template_banner", line);
  setDeviceBanner(line);
  toast("ບັນທຶກໃນເຄື່ອງນີ້ແລ້ວ");
};
var writeErr = (e) => e && e.code === "permission-denied" ? "ບໍ່ມີສິດບັນທຶກ — ຕິດຕໍ່ຜູ້ດູແລ" : "ບັນທຶກບໍ່ໄດ້: " + (e && (e.code || e.message) || "");
function bindListAdd(kind, sel, addBox, input, saveBtn, onPicked) {
  const refill = (v) => kind === "status" ? fillStatusSel(sel, v, { withAdd: true }) : fillSourceSel(sel, v);
  $(sel).addEventListener("change", () => {
    const v = $(sel).value;
    $(addBox).classList.toggle("hide", v !== ADDNEW);
    if (v === ADDNEW) {
      $(input).value = "";
      $(input).focus();
    } else onPicked(v);
  });
  const save = async () => {
    const v = $(input).value.trim().replace(/\s+/g, " ");
    if (!v) {
      toast(kind === "status" ? "ພິມຊື່ສະຖານະກ່ອນ" : "ພິມຊື່ຊ່ອງທາງກ່ອນ");
      $(input).focus();
      return;
    }
    const exists = LISTS[kind].get().includes(v);
    $(saveBtn).disabled = true;
    try {
      if (!exists) await listAdd(kind, v);
      const val = kind === "status" ? idOfLabel(v) : v;
      refill(val);
      $(addBox).classList.add("hide");
      onPicked(val);
      toast(exists ? "ມີລາຍການນີ້ແລ້ວ — ເລືອກໃຫ້ແລ້ວ" : "ເພີ່ມລາຍການແລ້ວ ✓");
    } catch (e) {
      toast(writeErr(e));
    }
    $(saveBtn).disabled = false;
  };
  $(saveBtn).onclick = save;
  $(input).addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      save();
    }
  });
}
function tagHTML(email, extra) {
  const p = picOf(email);
  return p ? '<span class="tag pic '.concat(extra || "", '" style="background-image:url(\'').concat(p, "')\"></span>") : '<span class="tag '.concat(extra || "", '">').concat(PERSON, "</span>");
}
var NOPROJ = "ບໍ່ໄດ້ລະບຸ";
var toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("on");
  setTimeout(() => t.classList.remove("on"), 2200);
};
var today = () => localDay();
var alive = () => items.filter((i) => !i.deleted);
var labelOf = (it) => it.name && it.name.trim() ? it.name.trim() : "A" + (it.autoNum || "?");
var isAuto = (it) => !(it.name && it.name.trim());
var nextNum = () => {
  const u = new Set(alive().filter((i) => isAuto(i) && i.autoNum).map((i) => i.autoNum));
  let n = 1;
  while (u.has(n)) n++;
  return n;
};
var who = (e) => {
  const value=typeof e==="string" ? e.trim() : "";
  if(!value)return "";
  const person=staff.find(x=>x.id===value || (x.email && x.email.toLowerCase()===value.toLowerCase()));
  return person?.name || value.split("@")[0];
};
var projOf = (it) => {
  if (Array.isArray(it.projects)) return it.projects.filter((p) => p && p !== NOPROJ);
  return it.project && it.project !== NOPROJ ? [it.project] : [];
};
var projText = (it) => projOf(it).join(", ");
var OTHERKEY = "__other__";
function renderChips(box, selected, extras, otherOn) {
  const el = $(box);
  if (!el) return;
  selected = selected || [];
  const list = box==="#a-projects" ? uniqueProjects([...selected,...PROJECTS,...teamProjectChoices,...(extras||[])]) : [...PROJECTS, ...(extras || []).filter((p) => p && !PROJECTS.includes(p))];
  el.innerHTML = list.map((p) => '<button type="button" class="chipbtn" data-p="'.concat(esc(p), '" aria-pressed="').concat(selected.includes(p), '">').concat(esc(p), "</button>")).join("") + '<button type="button" class="chipbtn other" data-p="'.concat(OTHERKEY, '" aria-pressed="').concat(!!otherOn, '">',box==="#a-projects"?"+ ເພີ່ມໂຄງການ":"+ ອື່ນໆ (ພິມເອງ)","</button>");
}
var chipBtns = (box) => [...$(box).querySelectorAll(".chipbtn")];
var chipsSelected = (box) => chipBtns(box).filter((b) => b.getAttribute("aria-pressed") === "true" && b.dataset.p !== OTHERKEY).map((b) => b.dataset.p);
var otherIsOn = (box) => chipBtns(box).some((b) => b.dataset.p === OTHERKEY && b.getAttribute("aria-pressed") === "true");
function bindChips(box, other) {
  $(box).addEventListener("click", (e) => {
    const b = e.target.closest(".chipbtn");
    if (!b) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on));
    if (b.dataset.p === OTHERKEY) {
      if(box==="#a-projects") $("#a-project-add-choice")?.classList.toggle("hide",!on);
      $(other).classList.toggle("hide", !on);
      if (on) $(other).focus();
    }
  });
}
function rememberProjectChoices(names){
  PROJECTS=uniqueProjects([...PROJECTS,...names]);
  saveDeviceCatalog();
}
function addProjectChoice(){
  const field=$("#a-project-other");
  const next=uniqueProjects([field.value])[0];
  if(!next){toast("ກະລຸນາໃສ່ຊື່ໂຄງການ");field.focus();return;}
  const choice=uniqueProjects([...PROJECTS,...teamProjectChoices,next]).find(v=>projectKey(v)===projectKey(next));
  const selected=uniqueProjects([...chipsSelected("#a-projects"),choice]);
  const hint=selected.join("\n");
  if(hint.length>80){toast("ຊື່ໂຄງການທີ່ເລືອກຍາວເກີນ 80 ຕົວອັກສອນ");return;}
  rememberProjectChoices([choice]);
  field.value="";
  field.classList.add("hide");
  $("#a-project-add-choice")?.classList.add("hide");
  dirty=true;
  renderChips("#a-projects",selected,selected,false);
  renderProjects();
  chipBtns("#a-projects").find(b=>b.dataset.p===choice)?.focus();
  toast("ເພີ່ມ ແລະເລືອກໂຄງການແລ້ວ ✓");
}
function confirmedProjectChoices(customers,receipts){
  return uniqueProjects([
    ...receipts.slice().sort((a,b)=>(Number(b.createdAt?.seconds)||0)-(Number(a.createdAt?.seconds)||0)).flatMap(r=>typeof r.plot==="string" ? r.plot.split("\n") : []),
    ...customers.filter(r=>!r.deleted).sort((a,b)=>String(b.lastDate||b.date||"").localeCompare(String(a.lastDate||a.date||""))).flatMap(projOf)
  ]).slice(0,50);
}
function chipsValue(box, other) {
  const sel = chipsSelected(box);
  const typed = otherIsOn(box) ? $(other).value.trim().replace(/\s+/g, " ") : "";
  if (typed && typed !== NOPROJ && !sel.includes(typed)) sel.push(typed);
  if (box==="#a-projects") return uniqueProjects(sel.map(v=>[...PROJECTS,...teamProjectChoices].find(x=>projectKey(x)===projectKey(v))||v));
  return sel;
}
function resetChips(box, other) {
  if(box==="#a-projects") $("#a-project-add-choice")?.classList.add("hide");
  renderChips(box, [], [], false);
  $(other).value = "";
  $(other).classList.add("hide");
}
function refreshChips(box) {
  const sel = chipsSelected(box);
  renderChips(box, sel, sel, otherIsOn(box));
}
async function pendingPick(kind, sel, input) {
  if ($(sel).value !== ADDNEW) return null;
  const v = $(input).value.trim().replace(/\s+/g, " ");
  if (!v) return null;
  return kind === "status" ? idOfLabel(v) : v;
}
renderChips("#a-projects");
renderChips("#e-projects");
bindChips("#a-projects", "#a-project-other");
$("#a-project-add-choice")?.addEventListener("click",addProjectChoice);
$("#a-project-other").addEventListener("keydown",e=>{
  if(e.key==="Enter" && !e.isComposing && $("#a-project-add-choice") && !$("#a-project-add-choice").classList.contains("hide")){
    e.preventDefault();addProjectChoice();
  }
});
bindChips("#e-projects", "#e-project-other");
fillStatusSel("#a-status", defStatus(), { withAdd: true });
fillStatusSel("#e-status", defStatus(), { withAdd: true });
fillStatusSel("#l-status", "all", { withAll: true, withData: true });
fillSourceSel("#a-source", "");
fillSourceSel("#e-source", "");
bindListAdd("status", "#a-status", "#a-status-add", "#a-status-new", "#a-status-save", (v) => {
  addStatus = v;
});
bindListAdd("status", "#e-status", "#e-status-add", "#e-status-new", "#e-status-save", (v) => {
  editStatus = v;
});
bindListAdd("source", "#a-source", "#a-source-add", "#a-source-new", "#a-source-save", (v) => {
  addSource = v;
});
bindListAdd("source", "#e-source", "#e-source-add", "#e-source-new", "#e-source-save", (v) => {
  editSource = v;
});
$("#l-status").addEventListener("change", () => {
  listFilter = $("#l-status").value;
  renderList();
});
var pad = (n) => String(n).padStart(2, "0");
function buildDate(py, pm, pd) {
  const ys = [];
  for (let y = (/* @__PURE__ */ new Date()).getFullYear() + 5; y >= 2e3; y--) ys.push(y);
  $(py).innerHTML = ys.map((y) => '<option value="'.concat(y, '">').concat(y, "</option>")).join("");
  $(pm).innerHTML = Array.from({ length: 12 }, (_, i) => '<option value="'.concat(pad(i + 1), '">').concat(pad(i + 1), "</option>")).join("");
  const fixDays = () => {
    const y = +$(py).value, m = +$(pm).value, keep = $(pd).value;
    const dim = new Date(y, m, 0).getDate();
    $(pd).innerHTML = Array.from({ length: dim }, (_, i) => '<option value="'.concat(pad(i + 1), '">').concat(pad(i + 1), "</option>")).join("");
    $(pd).value = +keep && +keep <= dim ? pad(+keep) : $(pd).value;
  };
  $(py).addEventListener("change", fixDays);
  $(pm).addEventListener("change", fixDays);
  fixDays();
}
function setDate(py, pm, pd, iso) {
  const [y, m, d] = (iso || today()).split("-");
  $(py).value = y;
  $(pm).value = m;
  $(py).dispatchEvent(new Event("change"));
  $(pd).value = d;
}
var getDate = (py, pm, pd) => "".concat($(py).value, "-").concat($(pm).value, "-").concat($(pd).value);
buildDate("#a-y", "#a-m", "#a-d");
buildDate("#e-y", "#e-m", "#e-d");
setDate("#a-y", "#a-m", "#a-d", today());
function syncHeaderHeight() {
  const h = document.querySelector(".topbar");
  if (h) document.documentElement.style.setProperty("--hh", h.offsetHeight + "px");
}
addEventListener("resize", syncHeaderHeight);
if (window.ResizeObserver) {
  const ro = new ResizeObserver(syncHeaderHeight);
  const hb = document.querySelector(".topbar");
  if (hb) ro.observe(hb);
}
setTimeout(syncHeaderHeight, 300);
function showApp() {
  $("#gate").classList.remove("on");
  $("#app").classList.remove("hide");
  syncHeaderHeight();
}
$("#retry-connection").onclick = () => location.reload();
$("#nav").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  $("#nav").querySelectorAll("button").forEach((x) => x.removeAttribute("aria-current"));
  b.setAttribute("aria-current", "page");
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("on"));
  $("#v-" + b.dataset.v).classList.add("on");
  scrollTo(0, 0);
});
function primePhone() {
  const el = $("#a-phone");
  if (!$("#a-nophone").checked && !el.value.trim()) el.value = PH_PREFIX + " ";
}
function bindNoPhone(chk, inp) {
  const sync = () => {
    const off = $(chk).checked;
    $(inp).disabled = off;
    $(inp).classList.toggle("off", off);
    if (off) $(inp).value = "";
    else if (!$(inp).value.trim()) $(inp).value = PH_PREFIX + " ";
  };
  $(chk).addEventListener("change", sync);
  return sync;
}
var syncAddPhone = bindNoPhone("#a-nophone", "#a-phone");
var syncEditPhone = bindNoPhone("#e-nophone", "#e-phone");
$("#a-phone").addEventListener("focus", primePhone);
primePhone();
function timeline(it) {
  let h = Array.isArray(it.history) ? it.history.filter((e) => e && e.d).map((e) => ({ ...e })) : [];
  if (!h.length) {
    const two = !!(it.lastDate && it.date && it.lastDate !== it.date);
    h = [{ d: it.date || "", st: two ? null : it.status || "open", by: it.by, synth: true }];
    if (two) h.push({ d: it.lastDate, st: it.status || "open", by: it.lastBy || it.by, synth: true });
  } else {
    h.sort((a, b) => (a.d || "").localeCompare(b.d || "") || (a.t || 0) - (b.t || 0));
    const last = h[h.length - 1];
    if (it.lastDate && it.lastDate > last.d) h.push({ d: it.lastDate, st: it.status || "open", by: it.lastBy || it.by, synth: true });
  }
  return h;
}
function histText(it) {
  const h = timeline(it);
  if (h.length < 2) return "";
  const part = (e) => e.d + (e.st ? " " + statusLabel(e.st) : "") + (e.q > 0 ? " " + e.q + " ຕອນ" : "");
  const list = h.length > 4 ? [part(h[0]), "…", ...h.slice(-2).map(part)] : h.map(part);
  return list.join(" → ");
}
function showDupNote() {
  const box = $("#a-dup");
  if (!box) return;
  const v = $("#a-phone").value;
  const d = !$("#a-nophone").checked && phoneOk(v) ? findByPhone(v) : null;
  box.classList.toggle("hide", !d);
  if (!d) return;
  const h = timeline(d);
  box.innerHTML = "ລູກຄ້າເກົ່າ: <b>".concat(esc(labelOf(d)), '</b> · ບັນທຶກຄັ້ງທຳອິດ <span class="num">').concat(esc(h[0].d), "</span> ໂດຍ ").concat(esc(who(d.by))) + "<br>ມາແລ້ວ ".concat(h.length, ' ຄັ້ງ: <span class="num">').concat(h.map((e) => esc(e.d) + (e.st ? " " + esc(statusLabel(e.st)) : "")).join(" → "), "</span>") + "<br>ກົດບັນທຶກ = ເພີ່ມການຕິດຕໍ່ຄັ້ງທີ ".concat(h.length + 1, " ໃສ່ລູກຄ້າຄົນນີ້ (ບໍ່ເພີ່ມຊ້ຳ)");
}
$("#a-phone").addEventListener("input", showDupNote);
$("#a-nophone").addEventListener("change", showDupNote);
var addStatusTouched = false;
$("#a-status").addEventListener("change", () => {
  if ($("#a-status").value !== ADDNEW) addStatusTouched = true;
});
function resetAddForm() {
  $("#a-qty").value = "0";
  $("#a-name").value = "";
  $("#a-note").value = "";
  $("#a-nophone").checked = false;
  syncAddPhone();
  $("#a-phone").value = PH_PREFIX + " ";
  setDate("#a-y", "#a-m", "#a-d", today());
  resetChips("#a-projects", "#a-project-other");
  addStatus = defStatus();
  addStatusTouched = false;
  fillStatusSel("#a-status", addStatus, { withAdd: true });
  $("#a-status-add").classList.add("hide");
  addSource = "";
  fillSourceSel("#a-source", "");
  $("#a-source-add").classList.add("hide");
  showDupNote();
}
const addFeedback = (() => {
  const button = $("#btnAdd"), label = button.textContent;
  const status = document.createElement("p");
  status.className = "customer-save-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-atomic", "true");
  button.insertAdjacentElement("afterend", status);
  return (state, message = "") => {
    button.dataset.saveState = state;
    button.setAttribute("aria-busy", String(state === "busy"));
    button.textContent = state === "busy" ? "ກຳລັງບັນທຶກ…" : label;
    status.dataset.state = state;
    status.textContent = message;
  };
})();
$("#btnAdd").onclick = async () => {
  if(workMode && !teamReady) return;
  var _a;
  if (saving || !connected) return;
  const recorder = currentRecorder();
  if (!recorder && !workMode) {
    askRecorder();
    return;
  }
  const selectionVersion = recorderVersion;
  const noPhone = $("#a-nophone").checked;
  const phone = noPhone ? "" : digitsOf($("#a-phone").value);
  const name = $("#a-name").value.trim();
  if (!noPhone && (!phoneOk(phone) || phone.length > 15)) {
    toast("ກະລຸນາໃສ່ເບີໃຫ້ຄົບ ຫຼື ເລືອກບໍ່ມີເບີໂທ");
    $("#a-phone").focus();
    return;
  }
  const btn = $("#btnAdd");
  saving = true;
  let confirmed = false;
  addFeedback("busy");
  $("#v-add").inert=true;
  btn.disabled = true;
  try {
    const st = await pendingPick("status", "#a-status", "#a-status-new");
    if (st) addStatus = st;
    const so = await pendingPick("source", "#a-source", "#a-source-new");
    if (so) addSource = so;
    const projects = chipsValue("#a-projects", "#a-project-other");
    if(workMode && (!projects.length || !name))throw Error("ໃສ່ຊື່ ແລະ ໂຄງການ ຫຼື ຕອນດິນ");
    const plot = projects.join("\n");
    const date = getDate("#a-y", "#a-m", "#a-d");
    const note = $("#a-note").value.trim();
    const qty = Number($("#a-qty").value || "0"), kind = eventKind(addStatus);
    if (!Number.isSafeInteger(qty) || qty < 0 || qty > 1e5 || qty > 0 && (!kind || projects.length > 1)) throw Error("ກວດຈຳນວນຕອນ ແລະ ເລືອກ 1 ໂຄງການ");
    if (name.length > 100 || plot.length > 80 || note.length > 300 || addStatus.length > 80 || addSource.length > 80)
      throw Error("ຂໍ້ຄວາມຍາວເກີນໄປ");
    const u = await publicSession();
    if (recorder && (selectionVersion !== recorderVersion || currentRecorder()?.id !== recorder.id)) throw Error("ກະລຸນາເລືອກຜູ້ບັນທຶກໃໝ່");
    if(workMode && !(await verifyTeam()))return;
    const docRef = doc(collection(db, "ln_intake"));
    const batch = writeBatch(db);
    batch.set(docRef, {
      name,
      phone,
      plot,
      note,
      uid: u.uid,
      createdAt: serverTimestamp(),
      status: "pending",
      noPhone,
      date,
      customerStatus: addStatus || "open",
      source: addSource,
      quantity: qty,
      quantityKind: qty > 0 ? kind : "",
      ...(recorder ? {recorderId:recorder.id} : {})
    });
    batch.set(doc(db, "ln_intake_rate", u.uid), { lastId: docRef.id, at: serverTimestamp() });
    batch.set(doc(db, "ln_public_received_daily", date), { total: increment(1) }, { merge: true });
    await batch.commit();
    confirmed = true;
    addFeedback("ok", "ບັນທຶກແລ້ວ ✓");
    if(workMode && !teamReady) return;
    if (projects.some(v=>!PROJECTS.some(p=>projectKey(p)===projectKey(v))&&!teamProjectChoices.some(p=>projectKey(p)===projectKey(v)))) rememberProjectChoices(projects.filter(v=>!teamProjectChoices.some(p=>projectKey(p)===projectKey(v))));
    resetAddForm();
    dirty=false;
    if(workMode){
      dateInput.value=date;
      $("#d-multi").checked=false;
      $("#q").value="";
      $("#m-month").value="all";
      listFilter="all";
      $("#l-status").value="all";
      renderList();renderDaily();
      $('#nav [data-v=list]').click();
    }
    if(updateReady) checkVersion();
    toast("ບັນທຶກແລ້ວ ✓" + (recorder ? " · ຜູ້ບັນທຶກ: "+recorder.name : ""));
  } catch (e) {
    const message = confirmed ? "ບັນທຶກແລ້ວ · ໂຫຼດລາຍຊື່ໃໝ່ເພື່ອກວດເບິ່ງ" : e.code === "permission-denied" ? "ຍັງບັນທຶກບໍ່ໄດ້ · ລໍຖ້າ 10 ວິນາທີ ແລ້ວລອງໃໝ່" : writeErr(e);
    addFeedback(confirmed ? "ok" : "error", message);
    toast(message);
  } finally {
    saving = false;
    $("#v-add").inert=false;
    btn.disabled = !connected || (workMode && !teamReady);
    if (btn.dataset.saveState === "busy") addFeedback("idle");
  }
};
$("#q").addEventListener("input", renderList);
$("#m-month").addEventListener("change", renderList);
function matches(it, q) {
  if (!q) return true;
  const d = q.replace(/\D/g, "");
  if (!it.masked && d && !/[^+()0-9 .-]/.test(q) && digitsOf(it.phone).includes(d)) return true;
  if (!it.masked && [projText(it),...timeline(it).flatMap(e=>Array.isArray(e.pj)?e.pj:[])].some(p=>String(p).toLowerCase().includes(q.toLowerCase()))) return true;
  return labelOf(it).toLowerCase().includes(q.toLowerCase());
}
function renderList() {
  const q = $("#q").value.trim(), mk = $("#m-month").value;
  const inM = (it) => !mk || mk === "all" || timeline(it).some((e) => (e.d || "").startsWith(mk));
  $("#ln-count-label").textContent=mk==="all"?"ລູກຄ້າທັງໝົດ":"ລູກຄ້າໃນເດືອນທີ່ເລືອກ";
  $("#m-count").innerHTML = nPeople(alive().filter(inM).length);
  const rows = alive().filter((it) => inM(it) && matches(it, q) && (listFilter === "all" || it.status === listFilter));
  $("#list").innerHTML = rows.length ? rows.map((it) => {
    const lb = labelOf(it);
    const cls = it.deleted ? "gone" : statusClass(it.status || "open");
    const tl = timeline(it), ht = it.deleted ? "" : histText(it);
    const proj = (projText(it) ? " · ".concat(esc(projText(it))) : "") + (it.source ? " · ຈາກ ".concat(esc(it.source)) : "");
    return `<button class="item ${it.deleted?"gone":""}" data-id="${esc(it.id)}">
      ${tagHTML(it.by,cls)}
      <span class="meta"><span class="nm">ຊື່ລູກຄ້າ: ${esc(lb)}${tl.length>1&&!it.deleted?` <i class="stbadge visits">ມາ ${tl.length} ຄັ້ງ</i>`:""}</span>
      <span class="ph num">ເບີ ${esc(it.masked?"—":fmtPhone(it.phone))}</span>
      <span class="sub">${it.masked?'ບໍ່ສະແດງຊື່ ຫຼື ເບີໂທ':esc(statusLabel(it.status))}${proj}</span>
      <span class="sub">${esc(quantityText(plotTotals(tl)))}</span>
      ${ht?`<span class="sub hist">ປະຫວັດ: ${esc(ht)}</span>`:""}
      </span><span class="dt num">${esc(it.date||"")}</span></button>`;
  }).join("") : '<div class="empty">'.concat(q ? "ບໍ່ພົບລະຫັດນີ້" : "ຍັງບໍ່ມີລາຍການ", "</div>");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".item[data-id], .plot[data-id]");
  if (!b) return;
  openRec(b.dataset.id);
});
let archiveRowId = null, archiving = false;
function openRec(id) {
  const it = alive().find((x) => x.id === id);
  if (!it) return;
  archiveRowId = workMode && teamReady && !it.masked ? id : null;
  $("#btnArchiveWork").hidden = !archiveRowId;
  $("#sheetTitle").textContent = labelOf(it);
  $("#viewOnly").classList.remove("hide");
  $("#editForm").classList.add("hide");
  $("#sheet").classList.add("on");
  const box=$("#roBox");
  box.replaceChildren();
  if(it.masked){
    const line=document.createElement("p");line.textContent=it.date+" · "+statusLabel(it.status);
    box.append(line);
  }else{
    const fields=[["ຊື່",labelOf(it)],["ເບີໂທ",fmtPhone(it.phone)],["ສະຖານະ",statusLabel(it.status)],
      ["ໂຄງການ",projText(it)],["ເຫັນໂຄສະນາຈາກ",it.source],["ບັນທຶກໂດຍ",who(it.by)],["ໝາຍເຫດ",it.note]];
    for(const [key,val] of fields) if(val){
      const line=document.createElement("div"),label=document.createElement("span"),content=document.createElement("b");
      label.textContent=key;content.textContent=val;line.append(label,content);box.append(line);
    }
    const heading=document.createElement("p");heading.className="histttl";heading.textContent="ປະຫວັດການຕິດຕໍ່";
    const history=document.createElement("ol");
    for(const e of timeline(it)){
      const line=document.createElement("li");
      line.textContent=[e.d,e.st?statusLabel(e.st):"",Array.isArray(e.pj)?e.pj.join(", "):"",who(e.by),e.n].filter(Boolean).join(" · ");
      history.append(line);
    }
    box.append(heading,history);
  }
}
$("#btnArchiveWork").onclick = async () => {
  if (!workMode || !teamReady || archiving || !archiveRowId) return;
  const item = alive().find(r => r.id === archiveRowId && !r.masked);
  if (!item) return;
  if (!confirm("ລຶບລາຍການນີ້ອອກຈາກລາຍຊື່ ແລະ ລາຍງານ?")) return;
  const btn=$("#btnArchiveWork");
  btn.disabled=archiving=true;
  try{
    const u=await publicSession();
    if (!teamReady || !alive().some(r=>r.id===item.id)) throw Error("ລາຍການປ່ຽນແປງ · ລອງໃໝ່");
    const rows=new Set(item._receiptIds || []);
    if(rows.size + Number(!item.receivedOnly)>500) throw Error("ລາຍການຫຼາຍເກີນໄປ");
    const changes={deleted:true,deletedAt:serverTimestamp(),deletedBy:u.uid};
    const batch=writeBatch(db);
    if (!item.receivedOnly) batch.update(doc(db,"customers",item.id),changes);
    for(const id of rows) batch.update(doc(db,"ln_intake",id),{...changes,status:"archived"});
    await batch.commit();
    $("#sheet").classList.remove("on");
    toast("ລຶບແລ້ວ ✓");
  }catch(e){toast(writeErr(e));}finally{btn.disabled=archiving=false;}
};
$("#btnCloseRo").onclick = () => $("#sheet").classList.remove("on");
$("#sheet").addEventListener("click", (e) => {
  if (e.target === $("#sheet")) $("#sheet").classList.remove("on");
});
function monthKeys() {
  const s = new Set(alive().flatMap((i) => timeline(i).map((e) => (e.d || "").slice(0, 7))).filter(Boolean));
  const d = /* @__PURE__ */ new Date();
  s.add("".concat(d.getFullYear(), "-").concat(String(d.getMonth() + 1).padStart(2, "0")));
  return [...s].sort().reverse();
}
function fillMonths(sel) {
  const el = $(sel), keep = el.value, ks = monthKeys();
  el.innerHTML = '<option value="all">ທັງໝົດ</option>' + (sel === "#s-month" ? '<option value="range">ເລືອກຊ່ວງວັນທີ</option>' : "") + ks.map((k) => '<option value="'.concat(k, '">').concat(k, "</option>")).join("");
  el.value = ks.includes(keep) || keep === "all" || sel === "#s-month" && keep === "range" ? keep : ks.includes(today().slice(0, 7)) ? today().slice(0, 7) : ks[0] || "all";
}
var sumMode = LS.get("ln_template_summode") === "day" ? "day" : "month";
function setSumMode(m) {
  sumMode = m === "day" ? "day" : "month";
  [...$("#sumtabs").querySelectorAll("button[data-m]")].forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.m === sumMode)));
  $("#sum-month").classList.toggle("hide", sumMode !== "month");
  $("#sum-day").classList.toggle("hide", sumMode !== "day");
  LS.set("ln_template_summode", sumMode);
}
$("#sumtabs").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-m]");
  if (b) setSumMode(b.dataset.m);
});
setSumMode(sumMode);
$("#s-from").value = today().slice(0, 7) + "-01";
$("#s-to").value = today();
$("#s-month").addEventListener("change", renderSummary);
$("#s-from").addEventListener("change", renderSummary);
$("#s-to").addEventListener("change", renderSummary);
$("#s-project").addEventListener("change", renderSummary);
function bar(label, n, max, color, pct) {
  const c = color || "var(--orange)";
  const p = pct == null ? "" : '<span class="pct">'.concat(pct, "%</span>");
  return '<div class="pbar"><div class="top"><span><i class="dot" style="background:'.concat(c, '"></i>').concat(esc(label), '</span><b class="num">').concat(nPeople(n)).concat(p, '</b></div>\n    <div class="track"><div class="fill" style="width:').concat(max ? Math.round(n / max * 100) : 0, "%;background:").concat(c, '"></div></div></div>');
}
var projColor = (p) => {
  if (!p || p === NOPROJ) return "#9AA0A6";
  const i = PROJECTS.indexOf(p);
  return PALETTE[(i >= 0 ? i : hashIdx(p, PALETTE.length)) % PALETTE.length];
};
function groupBy(rows, keysOf) {
  const m = /* @__PURE__ */ new Map();
  rows.forEach((r) => {
    const ks = keysOf(r);
    (ks.length ? ks : [""]).forEach((k) => m.set(k, (m.get(k) || 0) + 1));
  });
  return [...m].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n || String(a.k).localeCompare(String(b.k)));
}
function breakdowns(rows) {
  return {
    st: groupBy(rows, (r) => [r.status || "open"]).map((x) => ({ label: statusLabel(x.k), n: x.n, color: statusColor(x.k) })),
    pj: groupBy(rows, (r) => projOf(r)).map((x) => ({ label: x.k || NOPROJ, n: x.n, color: projColor(x.k) })),
    sr: groupBy(rows, (r) => [r.source || ""]).map((x) => ({ label: x.k || NOSRC, n: x.n, color: sourceColor(x.k) })),
    multi: rows.some((r) => projOf(r).length > 1)
  };
}
var MULTI_NOTE = '<p class="hint">ລູກຄ້າ 1 ຄົນ ເລືອກໄດ້ຫຼາຍໂຄງການ — ລວມເປີເຊັນຈຶ່ງອາດເກີນ 100%</p>';
function barsHTML(list, total, empty) {
  if (!list.length) return '<div class="empty">'.concat(empty || "ບໍ່ມີຂໍ້ມູນ", "</div>");
  const mx = Math.max(1, ...list.map((x) => x.n));
  return list.map((x) => bar(x.label, x.n, mx, x.color, total ? Math.round(x.n / total * 100) : 0)).join("");
}
function custRow(it, opt) {
  opt = opt || {};
  const st = it.status || "open", by = opt.by ?? it.by;
  const sub = [!it.masked && who(by) ? "(".concat(esc(who(by)), ")") : "", esc(quantityText(it._plots || plotTotals(timeline(it)))), projText(it) ? esc(projText(it)) : "", it.source ? "ຈາກ " + esc(it.source) : ""].filter(Boolean).join(" · ");
  const tl = timeline(it), ht = histText(it);
  const oldLine = opt.old ? '<span class="sub hist">ລູກຄ້າເກົ່າ ຈາກວັນທີ '.concat(esc(opt.old.first), " · ມາຄັ້ງທີ ").concat(opt.old.visit).concat(ht ? " — " + esc(ht) : "", "</span>") : ht ? '<span class="sub hist">ປະຫວັດ: '.concat(esc(ht), "</span>") : "";
  return '<button class="item" data-id="'.concat(esc(it.id), '">\n      ').concat(tagHTML(by, statusClass(st)), '\n      <span class="meta">\n        <span class="nm">').concat(esc(labelOf(it)), ' <i class="stbadge" style="background:').concat(statusColor(st), '">').concat(esc(statusLabel(st)), "</i>").concat(opt.old ? ' <i class="stbadge visits">ລູກຄ້າເກົ່າ</i>' : tl.length > 1 ? ' <i class="stbadge visits">ມາ '.concat(tl.length, " ຄັ້ງ</i>") : "", '</span>\n        <span class="ph num">').concat(esc(it.masked ? "—" : fmtPhone(it.phone)), '</span>\n        <span class="sub">').concat(sub, "</span>\n        ").concat(oldLine, "\n      </span>\n      ").concat(opt.noDate ? "" : '<span class="dt num">'.concat(esc(it._reportDate || it.date || ""), "</span>"), "</button>");
}
function monthScope() {
  const mk = $("#s-month").value || "all", pj = $("#s-project").value || "all";
  const from = mk === "range" ? $("#s-from").value : mk === "all" ? "0000-01-01" : mk + "-01";
  const to = mk === "range" ? $("#s-to").value : mk === "all" ? "9999-12-31" : mk + "-31";
  const valid = !!from && !!to && from <= to;
  const inP = (it) => pj === "all" || (pj === NOPROJ ? !projOf(it).length : projOf(it).includes(pj));
  const D = periodData(alive(), timeline, valid ? from : "9999-12-31", valid ? to : "0000-01-01", pj === "all" ? null : pj, projOf, who, NOPROJ);
  return { ...D, mk, pj, from, to, valid, rows: D.all, open: D.all.filter((r) => r.status === "open").length, period: mk === "all" ? "ທຸກເດືອນ" : mk === "range" ? from + " — " + to : "ເດືອນ " + mk };
}
function showSales(sel, D) {
  if (D.all?.some(x=>x.masked)) { $(sel).textContent=""; return; }
  const u = D.unknown ? '<p class="hint">ຂໍ້ມູນເກົ່າ: '.concat(D.unknown, " ເຫດການຂາຍບໍ່ມີຈຳນວນຕອນ — ບໍ່ນຳມາລວມ</p>") : "";
  $(sel).innerHTML = '<div class="stats"><div class="stat sold"><b class="num">'.concat(D.soldPlots, '</b><span>ຕອນຂາຍໄດ້ (ສັນຍາ)</span></div><div class="stat open"><b class="num">').concat(D.reservedPlots, "</b><span>ຕອນຈອງ</span></div></div>").concat(u);
}
function renderSummary() {
  fillMonths("#s-month");
  fillSumProjects();
  const S = monthScope(), rows = S.rows, total = rows.length;
  $("#range-fields").classList.toggle("hide", S.mk !== "range");
  $("#range-error").textContent = S.valid ? "" : "ກະລຸນາເລືອກຊ່ວງວັນທີໃຫ້ຖືກຕ້ອງ";
  showSales("#s-sales", S);
  const pc = (n) => total ? Math.round(n / total * 100) : 0;
  $("#s-total").innerHTML = nPeople(total);
  $("#s-sold").innerHTML = nPeople(S.sold);
  $("#s-open").innerHTML = nPeople(S.open);
  const B = breakdowns(rows);
  $("#bystatus").innerHTML = barsHTML(B.st, total);
  if (B.st.length) {
    $("#s-top").textContent = pc(B.st[0].n) + "%";
    $("#s-toplab").textContent = B.st[0].label;
  } else {
    $("#s-top").textContent = "—";
    $("#s-toplab").textContent = "ສະຖານະທີ່ພົບຫຼາຍສຸດ";
  }
  $("#byproject").innerHTML = barsHTML(B.pj, total) + (B.multi ? MULTI_NOTE : "");
  $("#bysource").innerHTML = barsHTML(B.sr, total);
  $("#custlist").innerHTML = rows.length ? rows.map((it) => custRow(it, { by: it._by })).join("") : '<div class="empty">ບໍ່ມີຂໍ້ມູນ</div>';
  $("#byuser").innerHTML = S.users.length ? S.users.map((u, i) => {
    const c = colorOf(u.em, i);
    return '<div class="item" style="border-left:5px solid '.concat(c, ';padding-left:10px">').concat(tagHTML(u.em), '\n      <span class="meta"><span class="nm">').concat(esc(u.name), '</span>\n      <span class="sub num">ເພີ່ມ ').concat(u.n, " ຄົນ · ຂາຍໄດ້ ").concat(u.soldPlots, " ຕອນ · ຈອງ ").concat(u.reservedPlots, " ຕອນ</span></span></div>");
  }).join("") : '<div class="empty">ບໍ່ມີຂໍ້ມູນ</div>';
}
var pickedDates = /* @__PURE__ */ new Set();
var dateInput = $("#d-day");
dateInput.value = today();
var multiMode = () => $("#d-multi").checked;
function chosenDates() {
  return multiMode() ? [...pickedDates].sort() : [dateInput.value || today()];
}
function dayData(d) {
  return { ...periodData(alive(), timeline, d, d, null, projOf, who, NOPROJ), d };
}
function chosenData() {
  return selectedPeriodData(alive(), timeline, chosenDates(), projOf, who, NOPROJ);
}
function datePeriod(D) {
  return D.days.length === 1 ? "ວັນທີ " + D.days[0] : "ເລືອກ ".concat(D.days.length, " ວັນ");
}
function drawDatePicker() {
  $("#d-multi-panel").classList.toggle("hide", !multiMode());
  if (!multiMode()) return;
  const m = (dateInput.value || today()).slice(0, 7), [y, n] = m.split("-").map(Number);
  const count = new Date(y, n, 0).getDate();
  $("#d-date-grid").innerHTML = Array.from({ length: count }, (_, i) => {
    const day = String(i + 1).padStart(2, "0"), d = m + "-" + day;
    return '<label class="date-tick"><input type="checkbox" data-date="'.concat(d, '" ').concat(pickedDates.has(d) ? "checked" : "", "><span>").concat(i + 1, "</span></label>");
  }).join("");
  $("#d-selected").innerHTML = chosenDates().map((d) => '<button type="button" class="date-chip" data-remove-date="'.concat(d, '">').concat(d, " ×</button>")).join("") || "ກະລຸນາເລືອກວັນທີ";
}
const archiveCounts=new Map();
function showDayInfo(D){
  const hint=$("#ln-day-info");
  if(!hint)return;
  hint.hidden=true;
  hint.textContent="";
  if(!teamReady||D.days.length!==1)return;
  const date=D.days[0], total=received[date];
  if(!Number.isSafeInteger(total)||total<=D.all.length)return;
  hint.hidden=false;
  const text="ຮັບເຂົ້າ "+total+" ລາຍການ · ລູກຄ້າທີ່ຍັງໃຊ້ງານ "+D.all.length+" ຄົນ";
  hint.textContent=text;
  const cacheKey=[teamCycle,date,total,D.all.length,privateReceipts.length].join("/");
  if(!archiveCounts.has(cacheKey)){
    const archived=query(collection(db,"ln_intake"),where("date","==",date),where("status","==","archived"));
    archiveCounts.set(cacheKey,getCountFromServer(archived).then(x=>x.data().count).catch(()=>null));
  }
  archiveCounts.get(cacheKey).then(count=>{
    if(teamReady && count>0 && hint.textContent===text && chosenDates()[0]===date)
      hint.textContent=text+" · ເກັບເຂົ້າຄັງແລ້ວ "+count+" ລາຍການ";
  });
}
function renderDaily() {
  if (!dateInput.value) dateInput.value = today();
  drawDatePicker();
  const D = chosenData();
  refreshShare(D);
  showDayInfo(D);
  showSales("#d-sales", D);
  const classified = teamReady || !D.all.length;
  $("#d-total").innerHTML = !teamReady && D.all.some(x=>x.status===maskedPending) ? D.all.length+" ລາຍການ" : nPeople(D.all.length);
  $("#d-caption").textContent = D.all.some(x=>x.status===maskedPending)
    ? "ລາຍການທີ່ບັນທຶກ · " + datePeriod(D)
    : D.days.length === 1 && D.d === today() ? "ລູກຄ້າໃນມື້ນີ້" : "ລູກຄ້າ · "+datePeriod(D);
  $("#d-counts").classList.toggle("hide", !multiMode());
  $("#d-counts").innerHTML = D.counts.map((x) => "<div><span>".concat(x.date, "</span><b>").concat(x.count, " ຄົນ</b></div>")).join("");
  $("#d-new").innerHTML = classified ? nPeople(D.fresh.length) : "—";
  $("#d-upd").innerHTML = classified ? nPeople(D.upd.length) : "—";
  $("#d-sold").innerHTML = classified ? nPeople(D.sold) : "—";
  $("#d-nop").innerHTML = classified ? nPeople(D.nop) : "—";
  const B = breakdowns(D.all), tot = D.all.length, none = "ບໍ່ມີຂໍ້ມູນໃນວັນທີທີ່ເລືອກ";
  $("#d-status").innerHTML = barsHTML(B.st, tot, none);
  $("#d-proj").innerHTML = barsHTML(B.pj, tot, none) + (B.multi ? MULTI_NOTE : "");
  $("#d-source").innerHTML = barsHTML(B.sr, tot, none);
  $("#d-list").innerHTML = D.all.length ? D.all.map((it) => custRow(it, { noDate: D.days.length === 1, by: D.byOf(it), old: it.masked || it._new ? null : { first: it._first, visit: it._visit } })).join("") : '<div class="empty">'.concat(none, "</div>");
  $("#btnDayPdf").disabled = $("#btnDayImg").disabled = $("#btnDayText").disabled = !D.days.length;
}
function shiftDate(n) {
  const d = /* @__PURE__ */ new Date((dateInput.value || today()) + "T12:00:00");
  d.setDate(d.getDate() + n);
  dateInput.value = "".concat(d.getFullYear(), "-").concat(String(d.getMonth() + 1).padStart(2, "0"), "-").concat(String(d.getDate()).padStart(2, "0"));
  renderDaily();
}
dateInput.addEventListener("change", renderDaily);
$("#d-prev").onclick = () => shiftDate(-1);
$("#d-next").onclick = () => shiftDate(1);
$("#d-multi").onchange = () => {
  if (multiMode()) pickedDates = /* @__PURE__ */ new Set([dateInput.value || today()]);
  renderDaily();
};
$("#d-date-grid").onchange = (e) => {
  const x = e.target;
  if (!x.dataset.date) return;
  if (x.checked) {
    if (pickedDates.size >= 31) {
      x.checked = false;
      toast("ເລືອກໄດ້ສູງສຸດ 31 ວັນ");
      return;
    }
    pickedDates.add(x.dataset.date);
  } else pickedDates.delete(x.dataset.date);
  renderDaily();
};
$("#d-selected").onclick = (e) => {
  const b = e.target.closest("[data-remove-date]");
  if (b) {
    pickedDates.delete(b.dataset.removeDate);
    renderDaily();
  }
};
$("#d-reset").onclick = () => {
  pickedDates = /* @__PURE__ */ new Set([dateInput.value || today()]);
  renderDaily();
};
function fillSumProjects() {
  const el = $("#s-project");
  if (!el) return;
  const keep = el.value;
  const set = new Set(PROJECTS);
  let none = false;
  alive().forEach((i) => {
    const p = projOf(i);
    if (!p.length) none = true;
    p.forEach((x) => set.add(x));
  });
  const present = [...set];
  if (none) present.push(NOPROJ);
  el.innerHTML = '<option value="all">ທຸກໂຄງການ</option>' + present.map((p) => '<option value="'.concat(esc(p), '">').concat(esc(p), "</option>")).join("");
  el.value = keep && (keep === "all" || present.includes(keep)) ? keep : "all";
}
function renderToday() {
  if (!$("#t-today")) return;
  const t = today(), mk = t.slice(0, 7), a = alive();
  const D = dayData(t);
  const mon = a.filter((i) => timeline(i).some((e) => (e.d || "").startsWith(mk)));
  $("#t-today").innerHTML = nPeople(D.all.length);
  $("#t-month").innerHTML = nPeople(mon.length);
  $("#t-sold").textContent = periodData(a, timeline, mk + "-01", mk + "-31", null, projOf, who, NOPROJ).soldPlots + " ຕອນ";
  const ts = (i) => i.createdAt === null || i.updatedAt === null ? 9e15 : Math.max(i.updatedAt && i.updatedAt.seconds || 0, i.createdAt && i.createdAt.seconds || 0);
  const latest = D.all.slice().sort((x, y) => ts(y) - ts(x)).slice(0, 8);
  $("#todaylist").innerHTML = latest.length ? latest.map((it) => {
    const st = it.status || "open", by = it._by ?? it.by;
    return '<button class="item" data-id="'.concat(esc(it.id), '">').concat(tagHTML(by, statusClass(st)), '\n      <span class="meta"><span class="nm">').concat(esc(labelOf(it))).concat(it._new ? "" : ' <i class="stbadge visits">ລູກຄ້າເກົ່າ</i>', '</span>\n        <span class="ph num">').concat(esc(it.masked ? "—" : fmtPhone(it.phone)), '</span>\n        <span class="sub">').concat(esc(statusLabel(st))).concat(!it.masked && who(by) ? " · "+esc(who(by)) : "").concat(it._new || it.masked ? "" : " · ຈາກວັນທີ " + esc(it._first), "</span></span></button>");
  }).join("") + (D.all.length > latest.length ? '<p class="hint" style="text-align:center">ແລະ ອີກ '.concat(D.all.length - latest.length, " ຄົນ — ເບິ່ງທັງໝົດໃນ “ສະຫຼຸບລາຍວັນ”</p>") : "") : '<div class="empty">' + "ມື້ນີ້ຍັງບໍ່ມີການບັນທຶກ" + '</div>';
}
var renderAll = () => {
  fillMonths("#m-month");
  fillStatusSel("#l-status", listFilter, { withAll: true, withData: true });
  renderList();
  renderSummary();
  renderDaily();
  renderToday();
  renderProjects();
  renderStatuses();
  renderSources();
  $("#a-hint").textContent = "A" + nextNum();
  showDupNote();
};
$("#btnMonPdf").onclick = () => makeReport("month", "pdf");
$("#btnMonImg").onclick = () => makeReport("month", "png");
$("#btnDayPdf").onclick = () => makeReport("day", "pdf");
$("#btnDayImg").onclick = () => makeReport("day", "png");
$("#btnDayText").onclick = () => copyReportText("day");
$("#btnMonText").onclick = () => copyReportText("month");
$("#report-text-close").onclick = () => $("#report-text-dialog").close();
$("#report-text-copy").onclick = () => copyReportCaption($("#report-text-value").value);
var RW = 1240;
var RH = 1754;
var RM = 64;
var IMG_MAX_ROWS = 40;
var RFONT = 'Phetsarath, "Noto Sans Lao", "Lao Sangam MN", "Lao UI", sans-serif';
var rf = (sz, w) => "".concat(w || 400, " ").concat(sz, "px ").concat(RFONT);
var C_INK = "#1A1D26";
var C_MUTED = "#6E7480";
var C_LINE = "#DCDDD8";
var C_NAVY = "#16255A";
var C_ORANGE = "#C4620E";
async function reportFonts() {
  try {
    if (document.fonts && document.fonts.load) {
      const t = "ລາຍງານ 0123456789 ABC";
      await Promise.race([
        Promise.all([document.fonts.load(rf(30, 400), t), document.fonts.load(rf(30, 700), t)]),
        new Promise((r) => setTimeout(r, 3e3))
      ]);
    }
  } catch (_) {
  }
}
var _logo;
function reportLogo() {
  if (_logo !== void 0) return Promise.resolve(_logo);
  return new Promise((res) => {
    const im = new Image();
    let done = false;
    const fin = (v) => {
      if (!done) {
        done = true;
        _logo = v;
        res(v);
      }
    };
    im.onload = () => fin(im);
    im.onerror = () => fin(null);
    im.src = "logo-white.png?v=logo4";
    setTimeout(() => fin(null), 4e3);
  });
}
var SEG = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("lo", { granularity: "grapheme" }) : null;
var graphemes = (t) => SEG ? [...SEG.segment(t)].map((x) => x.segment) : Array.from(t);
function fit(x, text, maxW) {
  text = String(text != null ? text : "");
  if (maxW <= 0) return "";
  if (x.measureText(text).width <= maxW) return text;
  const g = graphemes(text);
  let lo = 0, hi = g.length;
  while (lo < hi) {
    const mid = lo + hi + 1 >> 1;
    if (x.measureText(g.slice(0, mid).join("") + "…").width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return g.slice(0, lo).join("") + "…";
}
function rrect(x, px, py, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
}
function txt(x, t, px, py, font, color, align, maxW) {
  x.font = font;
  x.fillStyle = color;
  x.textAlign = align || "left";
  x.fillText(maxW ? fit(x, t, maxW) : String(t), px, py);
}
var nowStamp = () => {
  const d = /* @__PURE__ */ new Date();
  return today() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
};
function reportData(kind) {
  if (kind === "day") {
    const D = chosenData();
    return {
      kind: D.days.length === 1 ? kind : "multi",
      title: "ລາຍງານລູກຄ້າປະຈຳວັນ",
      period: datePeriod(D),
      sub: teamReady ? "" : "ລາຍງານສາທາລະນະ · ບໍ່ສະແດງຊື່ ແລະເບີໂທ",
      file: "U-SABAI-daily-" + D.d + (D.days.length > 1 ? "-" + D.days.length + "days" : ""),
      counts: D.counts,
      tiles: [
        ["ລູກຄ້າທັງໝົດ", D.all.length, C_NAVY],
        ["ລູກຄ້າໃໝ່", (teamReady || !D.all.length ? D.fresh.length : "—"), "#2B4C7E"],
        ["ລູກຄ້າເກົ່າກັບມາ", (teamReady || !D.all.length ? D.upd.length : "—"), C_MUTED],
        ["ຕອນຂາຍ", D.soldPlots, "#2E6B4C", "ຕອນ"],
        ["ຕອນຈອງ", D.reservedPlots, C_ORANGE, "ຕອນ"],
        ["ບໍ່ມີເບີໂທ", teamReady ? D.nop : "—", "#8A6D3B"]
      ],
      rows: D.all,
      B: breakdowns(D.all),
      users: D.users,
      byOf: D.byOf,
      day: D.days.length === 1 ? D.d : null,
      unknown: D.unknown
    };
  }
  const S = monthScope();
  const pjAll = S.pj === "all";
  return {
    kind,
    title: "ລາຍງານລູກຄ້າ",
    period: S.period,
    sub: "ໂຄງການ: " + (pjAll ? "ທຸກໂຄງການ" : S.pj),
    file: "U-SABAI-" + (S.mk === "range" ? S.from + "_" + S.to : S.mk) + (pjAll ? "" : "-" + (PROJECTS.indexOf(S.pj) + 1 || "x")),
    tiles: [
      ["ລູກຄ້າທັງໝົດ", S.rows.length, C_NAVY],
      ["ຕອນຂາຍ", S.soldPlots, "#2E6B4C", "ຕອນ"],
      ["ຕອນຈອງ", S.reservedPlots, C_ORANGE, "ຕອນ"],
      ["ຜູ້ສົນໃຈ", S.open, "#2B4C7E"],
      ["ບໍ່ມີເບີໂທ", "—", C_MUTED]
    ],
    rows: S.rows,
    B: breakdowns(S.rows),
    users: S.users,
    byOf: S.byOf,
    unknown: S.unknown
  };
}
function chartBlock(title, list, total, note) {
  const MAXB = 8;
  let L = list.slice();
  if (L.length > MAXB) {
    const rest = L.slice(MAXB - 1);
    L = L.slice(0, MAXB - 1);
    L.push({ label: "ອື່ນໆ (".concat(rest.length, " ລາຍການ)"), n: rest.reduce((a, b) => a + b.n, 0), color: "#9AA0A6" });
  }
  const h = 78 + Math.max(1, L.length) * 58 + (note ? 36 : 0) + 14;
  const draw = (x, bx, by, bw, bh) => {
    x.fillStyle = "#fff";
    rrect(x, bx, by, bw, bh, 16);
    x.fill();
    x.strokeStyle = C_LINE;
    x.lineWidth = 2;
    x.stroke();
    x.fillStyle = C_ORANGE;
    rrect(x, bx + 24, by + 24, 6, 30, 3);
    x.fill();
    txt(x, title, bx + 42, by + 49, rf(24, 700), C_NAVY, "left", bw - 66);
    if (!L.length) {
      txt(x, "ບໍ່ມີຂໍ້ມູນ", bx + bw / 2, by + bh / 2 + 14, rf(21, 400), C_MUTED, "center");
      return;
    }
    const mx = Math.max(1, ...L.map((v) => v.n)), iw = bw - 48;
    L.forEach((v, i) => {
      const y0 = by + 84 + i * 58;
      const right = v.right || v.n + " ຄົນ · " + (total ? Math.round(v.n / total * 100) : 0) + "%";
      x.font = rf(20, 400);
      const rw = x.measureText(right).width;
      x.fillStyle = v.color || C_ORANGE;
      rrect(x, bx + 24, y0 + 3, 13, 13, 3);
      x.fill();
      txt(x, v.label, bx + 46, y0 + 17, rf(21, 400), C_INK, "left", iw - rw - 40);
      txt(x, right, bx + bw - 24, y0 + 17, rf(20, 700), C_MUTED, "right");
      x.fillStyle = "#ECECE8";
      rrect(x, bx + 24, y0 + 30, iw, 12, 6);
      x.fill();
      x.fillStyle = v.color || C_ORANGE;
      rrect(x, bx + 24, y0 + 30, Math.max(12, iw * v.n / mx), 12, 6);
      x.fill();
    });
    if (note) txt(x, note, bx + 24, by + bh - 24, rf(17, 400), C_MUTED, "left", iw);
  };
  return { h, draw };
}
function tableCols(kind) {
  return kind === "day" ? [
    { k: "i", t: "#", w: 52 },
    { k: "name", t: "ລູກຄ້າ", w: 170 },
    { k: "phone", t: "ເບີໂທ", w: 160 },
    { k: "status", t: "ສະຖານະມື້ນີ້", w: 170 },
    { k: "proj", t: "ໂຄງການ", w: 170 },
    { k: "src", t: "ເຫັນຈາກ", w: 110 },
    { k: "by", t: "ຜູ້ບັນທຶກ", w: 110 },
    { k: "type", t: "ລູກຄ້າ ໃໝ່/ເກົ່າ", w: 170 }
  ] : [
    { k: "i", t: "#", w: 52 },
    { k: "date", t: "ວັນທີ", w: 120 },
    { k: "name", t: "ລູກຄ້າ", w: 196 },
    { k: "phone", t: "ເບີໂທ", w: 150 },
    { k: "status", t: "ສະຖານະ", w: 160 },
    { k: "proj", t: "ໂຄງການ", w: 180 },
    { k: "src", t: "ເຫັນຈາກ", w: 120 },
    { k: "by", t: "ຜູ້ບັນທຶກ", w: 134 }
  ];
}
function heroBlock(R, logo) {
  return { type: "hero", h: 252, draw: (x, y) => {
    x.fillStyle = C_ORANGE;
    x.fillRect(0, y, RW, 220);
    x.fillStyle = C_NAVY;
    x.fillRect(0, y, RW, 10);
    let tx = RM;
    if (logo) {
      const lh = 128, lw = logo.width * lh / logo.height;
      x.drawImage(logo, RM, y + 48, lw, lh);
      tx = RM + lw + 30;
    }
    const me = R.reporter;
    const st = "ພິມ " + nowStamp();
    x.font = rf(19, 400);
    const rw = Math.min(300, Math.max(x.measureText(st).width, me ? x.measureText("ໂດຍ " + me).width : 0));
    txt(x, st, RW - RM, y + 62, rf(19, 400), "#fff", "right");
    if (me) txt(x, "ໂດຍ " + me, RW - RM, y + 90, rf(19, 400), "#fff", "right", 300);
    txt(x, R.title, tx, y + 100, rf(44, 700), "#fff", "left", RW - RM - tx - rw - 24);
    txt(x, "ບໍລິສັດ ຢູ່ສະບາຍ ແລນ ແອນ ເຮົາສ໌ · ໂຄງການດິນຈັດສັນ", tx, y + 142, rf(23, 400), "#fff", "left", RW - RM - tx);
    txt(x, R.period + (R.sub ? "   ·   " + R.sub : ""), tx, y + 190, rf(29, 700), "#fff", "left", RW - RM - tx);
  } };
}
function tilesBlock(R) {
  return { type: "tiles", h: 172, draw: (x, y) => {
    const n = R.tiles.length, gap = 16, w = (RW - 2 * RM - gap * (n - 1)) / n;
    R.tiles.forEach(([lab, v, col, unit = "ຄົນ"], i) => {
      const bx = RM + i * (w + gap);
      x.fillStyle = "#fff";
      rrect(x, bx, y, w, 150, 16);
      x.fill();
      x.save();
      rrect(x, bx, y, w, 150, 16);
      x.clip();
      x.fillStyle = col;
      x.fillRect(bx, y, w, 8);
      x.restore();
      x.strokeStyle = C_LINE;
      x.lineWidth = 2;
      rrect(x, bx, y, w, 150, 16);
      x.stroke();
      const num = String(v);
      x.font = rf(54, 700);
      const nw = x.measureText(num).width;
      x.font = rf(22, 400);
      const uw = x.measureText(unit).width;
      const sx = bx + w / 2 - (nw + 8 + uw) / 2;
      txt(x, num, sx, y + 88, rf(54, 700), col, "left");
      txt(x, unit, sx + nw + 8, y + 88, rf(22, 400), C_MUTED, "left");
      txt(x, lab, bx + w / 2, y + 128, rf(20, 400), C_MUTED, "center", w - 20);
    });
  } };
}
function chartRowBlock(a, b) {
  const h = Math.max(a.h, b ? b.h : 0);
  return { type: "charts", h: h + 20, draw: (x, y) => {
    const w = (RW - 2 * RM - 24) / 2;
    a.draw(x, RM, y, w, h);
    if (b) b.draw(x, RM + w + 24, y, w, h);
  } };
}
function sectionBlock(t) {
  return { type: "section", h: 72, keep: true, draw: (x, y) => {
    x.fillStyle = C_ORANGE;
    rrect(x, RM, y + 22, 6, 30, 3);
    x.fill();
    txt(x, t, RM + 18, y + 47, rf(26, 700), C_NAVY, "left", RW - 2 * RM - 18);
  } };
}
function theadBlock(cols) {
  return { type: "thead", h: 50, draw: (x, y) => {
    x.fillStyle = C_NAVY;
    rrect(x, RM, y, RW - 2 * RM, 46, 8);
    x.fill();
    let cx = RM;
    cols.forEach((c) => {
      txt(x, c.t, cx + 10, y + 30, rf(18, 700), "#fff", "left", c.w - 20);
      cx += c.w;
    });
  } };
}
function rowBlock(R, cols, it, i) {
  const ht = [quantityText(it._plots || plotTotals(timeline(it))), histText(it)].filter(Boolean).join(" · "), H = ht ? 70 : 44;
  return { type: "row", h: H, draw: (x, y) => {
    if (i % 2 === 1) {
      x.fillStyle = "#F5F5F2";
      x.fillRect(RM, y, RW - 2 * RM, H);
    }
    const st = it.status || "open", old = !!(R.day && it._new === false);
    const v = {
      i: String(i + 1),
      date: it._reportDate || it.date || "",
      name: labelOf(it),
      phone: it.masked ? "—" : fmtPhone(it.phone),
      status: statusLabel(st),
      proj: projText(it) || "—",
      src: it.source || "—",
      by: who(R.byOf(it)),
      type: old ? "ເກົ່າ ຈາກ " + it._first : "ໃໝ່"
    };
    const upd = old;
    let cx = RM;
    cols.forEach((c) => {
      let tx = cx + 10, w = c.w - 20;
      if (c.k === "status") {
        x.fillStyle = statusColor(st);
        x.beginPath();
        x.arc(tx + 6, y + 22, 6, 0, Math.PI * 2);
        x.fill();
        tx += 18;
        w -= 18;
      }
      const color = c.k === "i" ? C_MUTED : c.k === "type" && upd ? C_ORANGE : C_INK;
      txt(x, v[c.k], tx, y + 29, rf(c.k === "type" && upd ? 17 : 19, c.k === "name" ? 700 : 400), color, "left", w);
      cx += c.w;
    });
    if (ht) {
      const hx = RM + cols[0].w + 10;
      txt(x, "ປະຫວັດ: " + ht, hx, y + 58, rf(16, 400), C_MUTED, "left", RW - RM - hx - 10);
    }
    x.fillStyle = "#E4E4DF";
    x.fillRect(RM, y + H - 1, RW - 2 * RM, 1);
  } };
}
function noteBlock(t, color) {
  return { type: "note", h: 58, draw: (x, y) => txt(x, t, RM + 10, y + 38, rf(20, 400), color || C_MUTED, "left", RW - 2 * RM - 20) };
}
function signBlock() {
  return { type: "sign", h: 176, draw: (x, y) => {
    const cx = RW - RM - 200;
    txt(x, "ຜູ້ລາຍງານ", cx, y + 64, rf(21, 400), C_INK, "center");
    x.strokeStyle = "#9AA0A6";
    x.lineWidth = 2;
    x.setLineDash([4, 6]);
    x.beginPath();
    x.moveTo(cx - 170, y + 124);
    x.lineTo(cx + 170, y + 124);
    x.stroke();
    x.setLineDash([]);
    txt(x, "ວັນທີ ........ / ........ / ........", cx, y + 162, rf(19, 400), C_MUTED, "center");
  } };
}
function reportBlocks(R, logo, forImage) {
  var _a;
  const tot = R.rows.length;
  const out = [heroBlock(R, logo), tilesBlock(R), noteBlock("ລາຍງານສາທາລະນະ: ບໍ່ສະແດງຊື່, ເບີໂທ ຫຼື ປະຫວັດສ່ວນຕົວ")];
  if (((_a = R.counts) == null ? void 0 : _a.length) > 1) {
    out.push(sectionBlock("ລູກຄ້າແຕ່ລະວັນ"));
    for (const c of R.counts) out.push(noteBlock("ວັນທີ ".concat(c.date, "  —  ລູກຄ້າ ").concat(c.count, " ຄົນ")));
    out.push(noteBlock("ຍອດລວມລູກຄ້າບໍ່ນັບຊ້ຳ"));
  }
  if (R.unknown) out.push(noteBlock("ຂໍ້ມູນເກົ່າ ".concat(R.unknown, " ເຫດການຂາຍບໍ່ມີຈຳນວນຕອນ — ບໍ່ນຳມາລວມ")));
  const multi = R.B.multi ? "ລູກຄ້າ 1 ຄົນ ເລືອກໄດ້ຫຼາຍໂຄງການ — ລວມເປີເຊັນອາດເກີນ 100%" : "";
  const staff2 = R.users.map((u, i) => ({ label: u.name, n: u.n, color: PALETTE[i % PALETTE.length], right: "".concat(u.n, " ຄົນ · ຂາຍ ").concat(u.soldPlots, " ຕອນ") }));
  out.push(chartRowBlock(chartBlock("ສະຖານະລູກຄ້າ", R.B.st, tot), chartBlock("ເຫັນໂຄສະນາຈາກໃສ", R.B.sr, tot)));
  out.push(chartRowBlock(
    chartBlock("ໂຄງການທີ່ສົນໃຈ", R.B.pj, tot, multi),
    chartBlock("ລາຍການບັນທຶກແຕ່ລະຄົນ", staff2, tot)
  ));
  out.push(sectionBlock("ລາຍຊື່ລູກຄ້າ (".concat(tot, " ຄົນ)")));
  if (!tot) out.push(noteBlock("ບໍ່ມີຂໍ້ມູນ"));
  else {
    const cols = tableCols(R.kind);
    out.push(theadBlock(cols));
    const lim = forImage ? Math.min(tot, IMG_MAX_ROWS) : tot;
    for (let i = 0; i < lim; i++) out.push(rowBlock(R, cols, R.rows[i], i));
    if (lim < tot) out.push(noteBlock("… ແລະ ອີກ ".concat(tot - lim, " ຄົນ — ກົດ “ບັນທຶກ PDF” ເພື່ອເບິ່ງລາຍຊື່ຄົບ"), C_ORANGE));
  }
  if (!forImage) out.push(signBlock());
  return out;
}
var PAGE_TOP_CONT = 112;
var PAGE_BOTTOM = RH - 86;
function paginate(blocks) {
  const pages = [];
  let cur, y, head = null;
  const newPage = () => {
    cur = [];
    pages.push(cur);
    y = pages.length === 1 ? 0 : PAGE_TOP_CONT;
  };
  newPage();
  blocks.forEach((b, i) => {
    if (b.type === "section") head = null;
    let need = b.h;
    if (b.keep || b.type === "thead") {
      for (let j = i + 1; j < blocks.length && j <= i + 2; j++) {
        need += blocks[j].h;
        if (blocks[j].type !== "thead") break;
      }
    }
    if (y + need > PAGE_BOTTOM && cur.length) {
      newPage();
      if (b.type === "row" && head) {
        cur.push({ b: head, y });
        y += head.h;
      }
    }
    cur.push({ b, y });
    y += b.h;
    if (b.type === "thead") head = b;
  });
  return pages;
}
function drawPageChrome(x, R, pi, pn) {
  if (pi > 0) {
    x.fillStyle = C_ORANGE;
    x.fillRect(0, 0, RW, 12);
    txt(x, R.title + " · " + R.period + (R.sub ? " · " + R.sub : ""), RM, 70, rf(24, 700), C_NAVY, "left", RW - 2 * RM - 120);
    txt(x, "(ຕໍ່)", RW - RM, 70, rf(20, 400), C_MUTED, "right");
    x.fillStyle = C_LINE;
    x.fillRect(RM, 92, RW - 2 * RM, 2);
  }
  x.fillStyle = C_LINE;
  x.fillRect(RM, RH - 68, RW - 2 * RM, 2);
  txt(x, "U-SABAI LAND AND HOUSE · ລະບົບສະຖິຕິລູກຄ້າ · " + nowStamp(), RM, RH - 32, rf(17, 400), C_MUTED, "left", RW - 2 * RM - 180);
  txt(x, "ໜ້າ " + (pi + 1) + " / " + pn, RW - RM, RH - 32, rf(18, 700), C_MUTED, "right");
}
var toBlob = (c, type, q) => new Promise((res, rej) => {
  try {
    c.toBlob((b) => b ? res(b) : rej(new Error("ຮູບໃຫຍ່ເກີນໄປ")), type, q);
  } catch (e) {
    rej(e);
  }
});
var blobBytes = async (b) => new Uint8Array(await new Response(b).arrayBuffer());
function pdfText(t) {
  let h = "FEFF";
  for (const ch of String(t)) {
    const c = ch.codePointAt(0);
    if (c > 65535) {
      const v = c - 65536;
      h += (55296 + (v >> 10)).toString(16).padStart(4, "0") + (56320 + (v & 1023)).toString(16).padStart(4, "0");
    } else h += c.toString(16).padStart(4, "0");
  }
  return "<" + h.toUpperCase() + ">";
}
function buildPdf(pages, title) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const put = (d) => {
    const b = typeof d === "string" ? enc.encode(d) : d;
    parts.push(b);
    len += b.length;
  };
  const obj = (id, body) => {
    offs[id] = len;
    put(id + " 0 obj\n");
    if (typeof body === "string") put(body);
    else body();
    put("\nendobj\n");
  };
  const PW = 595.28, PH = 841.89, n = pages.length, first = 4, total = first + n * 3;
  put("%PDF-1.4\n");
  put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [" + pages.map((_, i) => first + i * 3 + " 0 R").join(" ") + "] /Count " + n + " >>");
  obj(3, "<< /Title " + pdfText(title) + " /Producer (U-SABAI customer app) /Creator (U-SABAI) >>");
  pages.forEach((pg, i) => {
    const pid = first + i * 3, cid = pid + 1, iid = pid + 2;
    obj(pid, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ".concat(PW, " ").concat(PH, "] /Resources << /XObject << /Im").concat(i, " ").concat(iid, " 0 R >> >> /Contents ").concat(cid, " 0 R >>"));
    const cs = "q ".concat(PW, " 0 0 ").concat(PH, " 0 0 cm /Im").concat(i, " Do Q");
    obj(cid, "<< /Length ".concat(cs.length, " >>\nstream\n").concat(cs, "\nendstream"));
    obj(iid, () => {
      put("<< /Type /XObject /Subtype /Image /Width ".concat(pg.w, " /Height ").concat(pg.h, " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ").concat(pg.bytes.length, " >>\nstream\n"));
      put(pg.bytes);
      put("\nendstream");
    });
  });
  const xref = len;
  let t = "xref\n0 " + total + "\n0000000000 65535 f \n";
  for (let i = 1; i < total; i++) t += String(offs[i]).padStart(10, "0") + " 00000 n \n";
  put(t);
  put("trailer\n<< /Size " + total + " /Root 1 0 R /Info 3 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  return new Blob(parts, { type: "application/pdf" });
}
async function renderPdf(R, logo) {
  const pages = paginate(reportBlocks(R, logo, false));
  const c = document.createElement("canvas");
  c.width = RW;
  c.height = RH;
  const x = c.getContext("2d");
  const jpegs = [], previews = [];
  for (let i = 0; i < pages.length; i++) {
    x.fillStyle = "#fff";
    x.fillRect(0, 0, RW, RH);
    pages[i].forEach(({ b, y }) => {
      x.save();
      b.draw(x, y);
      x.restore();
    });
    drawPageChrome(x, R, i, pages.length);
    const blob = await toBlob(c, "image/jpeg", 0.9);
    jpegs.push({ bytes: await blobBytes(blob), w: RW, h: RH });
    previews.push(URL.createObjectURL(blob));
  }
  return { blob: buildPdf(jpegs, R.title + " " + R.period), previews };
}
// Decode the small embedded snow cap only when generating a report PNG.
let reportWinterSnow;
function loadReportWinterSnow() {
  if (!reportWinterSnow) {
    reportWinterSnow = new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = "data:image/png;base64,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";
    });
  }
  return reportWinterSnow;
}
// Seasonal layout for the existing PNG export only.
async function renderPng(R, logo, showContacts) {
  const W = RW - 2 * RM, rose = "#891733", red = "#9c1938", reportBlue = "#1b3d60";
  const total = R.rows.length;
  const summaryOnly = !showContacts || R.rows.some(r => r.masked);
  const contacts = showContacts ? R.rows.filter(r => !r.masked).slice(0,IMG_MAX_ROWS) : [];
  const contactTotal = showContacts ? R.rows.filter(r => !r.masked).length : 0;
  const normalize = s => String(s || "").normalize("NFKC").trim().toLowerCase();
  const follow = s => /^(?:ຕິດຕາມ(?:ຕໍ່)?|ติดตาม(?:ต่อ)?|follow[ -]?up)$/.test(normalize(s).replace(/\s+(?=ຕໍ່|ต่อ)/g,""));
  const palette = s => {
    s = normalize(s);
    if (/(?:facebook|เฟซบุ๊ก|ເຟສບຸກ)/.test(s) || /^(?:fb|ເພຈ fb)$/.test(s)) return ["#1877f2","#145cbe","#dceafb"];
    if (/(?:tik\s*tok|ติ๊กต็อก|ຕິກຕອກ)/.test(s)) return ["#16171a","#18191e","#ede9ea"];
    if (/(?:ປ້າຍ.*ໂຄສະນາ|ป้าย.*โฆษณา|billboard)/.test(s)) return ["#efba28","#795300","#f6ebc8"];
    return ["#93657a","#603d50","#f1e7ec"];
  };
  const limitRows = entries => entries.length <= 8 ? entries : [...entries.slice(0,7), {label:"ອື່ນໆ", n:entries.slice(7).reduce((a,r)=>a+r.n,0)}];
  const rawSource = summaryOnly ? [] : R.B.sr;
  // Keep all saved labels separate, and retain the requested channel colors even in a long catalog.
  const pinnedSource = r => palette(r.label)[0] !== "#93657a";
  const sources = limitRows(rawSource.length <= 8 ? rawSource : [...rawSource.filter(pinnedSource), ...rawSource.filter(r=>!pinnedSource(r))]);
  const keptStatuses = summaryOnly ? [] : R.B.st.filter(r => !follow(r.label));
  const statuses = limitRows(keptStatuses), projects = summaryOnly ? [] : R.B.pj.slice(0,8);
  const statusNote = !summaryOnly && keptStatuses.length !== R.B.st.length ? "ສະແດງສະເພາະສະຖານະທີ່ເລືອກ" : "";
  const projectNote = !summaryOnly ? [R.B.multi ? "1 ຄົນອາດສົນໃຈຫຼາຍໂຄງການ" : "",R.B.pj.length>8 ? "ອີກ "+(R.B.pj.length-8)+" ໂຄງການ" : ""].filter(Boolean).join(" · ") : "";
  const days = (R.counts || []).length > 1 ? R.counts : [];
  const datesH = days.length ? 88 + Math.ceil(days.length/3)*35 : 0;
  const cardH = (n,note) => 86 + 58*Math.max(1,n) + (note ? 36 : 0);
  const sourceH = cardH(sources.length,true), splitH = Math.max(cardH(statuses.length,statusNote),cardH(projects.length,projectNote));
  const listH = showContacts ? 110+52*Math.max(1,contacts.length)+(contactTotal>contacts.length?38:0) : 0;
  const H = 433+sourceH+18+splitH+(listH ? listH+18 : 0)+(datesH ? datesH+18 : 0)+80;
  const c = document.createElement("canvas");
  c.width = RW;
  c.height = H;
  const x = c.getContext("2d");
  const box = (bx,by,bw,bh,r,fill,stroke) => {
    rrect(x,bx,by,bw,bh,r);
    x.fillStyle=fill; x.fill();
    if(stroke){x.lineWidth=2;x.strokeStyle=stroke;x.stroke();}
  };
  const text = (s,px,py,size,weight,color,align,max) => txt(x,s,px,py,rf(size,weight),color,align,max);
  x.fillStyle="#fff"; x.fillRect(0,0,RW,H);
  const header=x.createLinearGradient(18,18,RW-18,255);
  header.addColorStop(0,"#780e2b");header.addColorStop(.48,"#a71838");header.addColorStop(1,"#bf2945");
  box(17,17,RW-34,261,4,header);
  let tx=RM;
  if(logo && logo.width && logo.height){
    const scale=Math.min(116/logo.width,104/logo.height), lw=logo.width*scale, lh=logo.height*scale;
    x.drawImage(logo,RM,106-lh/2,lw,lh); tx+=140;
  }
  const titleW=RW-tx-287;
  text("U-SABAI LAND AND HOUSE",tx,70,21,700,"#ffe8ee","left",titleW);
  text(R.title,tx,132,49,700,"#fff","left",titleW);
  box(tx,154,Math.min(titleW,550),52,8,"#73112c","#d98da0");
  text(R.period,tx+15,190,27,700,"#fff","left",Math.min(titleW,550)-30);
  if(R.sub && !R.sub.startsWith("ລາຍງານສາທາລະນະ")) text(R.sub,tx,242,23,400,"#fff6f8","left",titleW);
  x.save();
  x.translate(RW-217,17);
  x.strokeStyle="#fce5eb"; x.lineWidth=2;
  for(const [cx,cy,r,color] of [[78,105,30,"#fce9ef"],[145,59,21,"#db7290"]]){
    x.beginPath();x.moveTo(cx,0);x.lineTo(cx,cy-r);x.stroke();
    box(cx-6,cy-r-3,12,8,2,"#f6cc82");
    x.beginPath();x.arc(cx,cy,r,0,Math.PI*2);x.fillStyle=color;x.fill();x.stroke();
    x.strokeStyle=r===30?"#b44e68":"#ffe5ee";
    x.beginPath();x.moveTo(cx-r+4,cy-5);x.quadraticCurveTo(cx,cy+12,cx+r-4,cy-5);x.stroke();
    x.strokeStyle="#fce5eb";
  }
  for(const [cx,cy,r] of [[24,56,7],[128,132,9],[47,165,6],[180,103,5],[111,195,4]]){
    x.beginPath();x.moveTo(cx-r,cy);x.lineTo(cx+r,cy);x.moveTo(cx,cy-r);x.lineTo(cx,cy+r);x.stroke();
  }
  x.restore();
  const hero=x.createLinearGradient(RM,255,RW-RM,407);
  hero.addColorStop(0,"#152942");hero.addColorStop(1,"#233f60");
  box(RM,252,W,158,23,hero);
  const snowCap = await loadReportWinterSnow();
  if (snowCap) {
    x.save();
    x.shadowColor = "rgba(7,26,45,.28)";
    x.shadowOffsetY = 3;
    x.shadowBlur = 4;
    x.drawImage(snowCap, RM+8, R.sub && !R.sub.startsWith("ລາຍງານສາທາລະນະ") ? 244 : 240, 420, 37);
    x.restore();
  }
  text("ຍອດລວມ",RM+36,308,22,700,"#dbeafa","left");
  text("ລູກຄ້າທັງໝົດ",RM+36,363,42,700,"#fff","left",W-485);
  text(total,RW-RM-158,372,98,700,"#fff","right",340);
  text(showContacts || !R.rows.some(r=>r.status===maskedPending) ? "ຄົນ" : "ລາຍການ",RW-RM-34,369,29,700,"#fff","right");
  let y=433;
  const empty=summaryOnly && total ? "ບໍ່ສະແດງລາຍລະອຽດໃນລາຍງານນີ້" : "ບໍ່ມີຂໍ້ມູນ";
  box(RM,y,W,sourceH,17,"#f3f8fc","#cddce8");
  text("ເຫັນໂຄສະນາຈາກໃສ?",RM+26,y+49,38,700,reportBlue,"left",W-52);
  if(!sources.length) text(empty,RM+26,y+105,27,400,C_MUTED,"left",W-52);
  sources.forEach((row,i)=>{
    const py=y+105+i*58;
    const [bar,ink,track]=palette(row.label);
    const barX=RM+350, barW=W-530;
    text(row.label,RM+26,py,29,700,ink,"left",307);
    box(barX,py-17,barW,14,7,track);
    if(row.n>0) box(barX,py-17,Math.max(4,barW*Math.min(1,row.n/Math.max(1,total))),14,7,bar);
    text(row.n+" ຄົນ",RW-RM-26,py+2,33,700,ink,"right",145);
  });
  if(!summaryOnly && sources.length) text("ອີງຕາມລາຍການຫຼ້າສຸດໃນໄລຍະທີ່ເລືອກ",RM+26,y+sourceH-15,21,400,C_MUTED,"left",W-52);
  y+=sourceH+18;
  const half=(W-18)/2;
  const list = (bx,title,entries,note) => {
    box(bx,y,half,splitH,17,"#fbfdff","#cddce8");
    text(title,bx+26,y+50,34,700,reportBlue,"left",half-52);
    if(!entries.length) text(keptStatuses.length===0&&note===statusNote&&note?"ບໍ່ມີສະຖານະໃນສ່ວນນີ້":empty,bx+26,y+105,26,400,C_MUTED,"left",half-52);
    entries.forEach((row,i)=>{
      const py=y+105+i*58;
      if(i){x.fillStyle="#e2ebf3";x.fillRect(bx+26,py-38,half-52,1);}
      text(row.label,bx+26,py,29,700,C_INK,"left",half-192);
      text(row.n+" ຄົນ",bx+half-26,py,33,700,reportBlue,"right",145);
    });
    if(note) text(note,bx+26,y+splitH-15,21,400,C_MUTED,"left",half-52);
  };
  list(RM,"ສະຖານະລູກຄ້າ",statuses,statusNote);
  list(RM+half+18,"ໂຄງການທີ່ສົນໃຈ",projects,projectNote);
  y+=splitH;
  if(showContacts){
    y+=18;
    box(RM,y,W,listH,17,"#fbfdff","#cddce8");
    text("ລາຍຊື່ ແລະ ເບີໂທລູກຄ້າ",RM+26,y+47,34,700,reportBlue,"left",W-300);
    box(RW-RM-241,y+19,215,38,8,"#e5eef7");
    text("ສະເພາະທີມງານ",RW-RM-45,y+46,23,700,reportBlue,"right",185);
    box(RM+22,y+67,W-44,39,5,"#eaf2f9");
    const phoneX=RM+Math.round(W*.62);
    text("ຊື່ລູກຄ້າ",RM+36,y+95,25,700,reportBlue,"left");
    text("ເບີໂທລະສັບ",phoneX,y+95,25,700,reportBlue,"left");
    if(!contacts.length) text("ບໍ່ມີຂໍ້ມູນ",RM+36,y+145,27,400,C_MUTED,"left");
    contacts.forEach((row,i)=>{
      const py=y+143+i*52;
      if(i){x.fillStyle="#e2ebf3";x.fillRect(RM+27,py-36,W-54,1);}
      text(labelOf(row),RM+36,py,29,700,C_INK,"left",phoneX-RM-62);
      text(fmtPhone(row.phone),phoneX,py,28,700,C_INK,"left",RW-RM-phoneX-26);
    });
    if(contactTotal>contacts.length) text("ສະແດງ "+contacts.length+" / "+contactTotal+" ຄົນ · ເບິ່ງລາຍຊື່ຄົບໃນລະບົບ",RM+26,y+listH-15,22,400,C_MUTED,"left",W-52);
    y+=listH;
  }
  if(days.length){
    y+=18;
    box(RM,y,W,datesH,17,"#fbfdff","#cddce8");
    text("ວັນທີທີ່ເລືອກ",RM+26,y+45,31,700,reportBlue,"left");
    days.forEach((d,i)=>text(d.date+" · "+d.count,RM+26+(i%3)*((W-52)/3),y+82+Math.floor(i/3)*35,22,400,C_INK,"left",(W-52)/3-12));
  }
  x.strokeStyle="#cddce8";x.lineWidth=2;x.beginPath();x.moveTo(RM,H-58);x.lineTo(RW-RM,H-58);x.stroke();
  text(showContacts?"ລາຍງານພາຍໃນ · "+nowStamp():"ລາຍງານສາທາລະນະ · ບໍ່ສະແດງຊື່ ແລະເບີໂທ",RM,H-29,20,400,C_MUTED,"left",W-290);
  text("CHRISTMAS EDITION",RW-RM,H-29,18,700,rose,"right");
  x.strokeStyle=red;x.lineWidth=3;x.strokeRect(3,3,RW-6,H-6);
  x.strokeStyle="#c98a9b";x.lineWidth=1.5;x.strokeRect(11,11,RW-22,H-22);
  const blob=await toBlob(c,"image/png");
  return {blob,previews:[URL.createObjectURL(blob)]};
}
var isTouch = () => {
  try {
    return matchMedia("(pointer:coarse)").matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  } catch (_) {
    return false;
  }
};
var canShareFile = (f) => {
  try {
    return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] }));
  } catch (_) {
    return false;
  }
};
function reportReady(kind) {
  if (!connected) {
    toast("ຖານຂໍ້ມູນຍັງບໍ່ພ້ອມ");
    return false;
  }
  if (kind === "day" && !chosenDates().length) {
    toast("ກະລຸນາເລືອກວັນທີ");
    return false;
  }
  if (kind !== "day" && !monthScope().valid) {
    toast("ກວດວັນທີກ່ອນ");
    return false;
  }
  return true;
}
function captionFor(R) {
  const days = R.counts || [];
  const period = days.length > 1 ? "ວັນທີ " + days[0].date + " – " + days[days.length - 1].date + " (" + days.length + " ວັນທີ່ເລືອກ)" : R.period;
  return shareCaption(period, R.rows.length);
}
function copyReportText(kind) {
  if (reportReady(kind)) return copyReportCaption(captionFor(reportData(kind)));
}
async function copyReportCaption(value) {
  try {
    await navigator.clipboard.writeText(value);
    toast("ຄັດລອກແລ້ວ");
  } catch (_) {
    const d = $("#report-text-dialog"), t = $("#report-text-value");
    t.value = value;
    if (!d.open) d.showModal();
    t.focus();
    t.select();
    t.setSelectionRange(0, t.value.length);
    try {
      if (document.execCommand("copy")) toast("ຄັດລອກແລ້ວ");
    } catch (_2) {
    }
  }
}
var exState = null;
var reportBusy = false;
async function makeReport(kind, fmt) {
  if (reportBusy || !reportReady(kind)) return;
  const selected = actor();
  const reporter = selected ? who(selected) : "";
  const R = { ...reportData(kind), reporter };
  const privateExport = teamReady, exportCycle=teamCycle;
  const btn = $(kind === "day" ? fmt === "pdf" ? "#btnDayPdf" : "#btnDayImg" : fmt === "pdf" ? "#btnMonPdf" : "#btnMonImg");
  const label = btn.innerHTML;
  reportBusy = true;
  btn.disabled = true;
  btn.textContent = "ກຳລັງສ້າງ…";
  try {
    if(fmt === "png" && privateExport && !await verifyTeam()) return;
    await reportFonts();
    const logo = await reportLogo();
    const out = fmt === "pdf" ? await renderPdf(R, logo) : await renderPng(R, logo, privateExport);
    if(privateExport && (!teamReady || exportCycle!==teamCycle)){out.previews.forEach(u=>URL.revokeObjectURL(u));return;}
    const name = R.file + "." + fmt;
    let file;
    try {
      file = new File([out.blob], name, { type: out.blob.type });
    } catch (_) {
      file = out.blob;
    }
    openExport({ file, name, fmt, previews: out.previews, title: R.title + " · " + R.period + (R.sub ? " · " + R.sub : ""), caption: captionFor(R) });
  } catch (e) {
    console.error(e);
    toast("ສ້າງລາຍງານບໍ່ໄດ້: " + (e && e.message || e));
  } finally {
    reportBusy = false;
    btn.disabled = false;
    btn.innerHTML = label;
  }
}
function clearExport() {
  if (!exState) return;
  exState.previews.forEach((u) => URL.revokeObjectURL(u));
  if (exState.dl) URL.revokeObjectURL(exState.dl);
  $("#sheetprint").innerHTML = "";
  exState = null;
}
function openExport(st) {
  clearExport();
  exState = st;
  $("#exTitle").textContent = st.fmt === "pdf" ? "ລາຍງານ PDF ພ້ອມແລ້ວ" : "ຮູບລາຍງານພ້ອມແລ້ວ";
  $("#exImg").src = st.previews[0];
  const kb = Math.max(1, Math.round(st.file.size / 1024));
  $("#exMeta").innerHTML = "<b>".concat(esc(st.title), '</b><br><span class="num">').concat(esc(st.name), " · ").concat(kb >= 1024 ? (kb / 1024).toFixed(1) + " MB" : kb + " KB").concat(st.fmt === "pdf" ? " · " + st.previews.length + " ໜ້າ" : "", "</span>");
  $("#exText").value = st.caption;
  const touch = isTouch(), share = canShareFile(st.file);
  $("#btnExShare").classList.toggle("hide", !share);
  $("#btnExDown").classList.toggle("orange", !share);
  $("#btnExDown").classList.toggle("ghost", share);
  $("#btnExPrint").classList.toggle("hide", touch || st.fmt !== "pdf");
  $("#exHint").classList.toggle("hide", !(touch && st.fmt === "png"));
  $("#exsheet").classList.add("on");
}
function validExport() {
  if (!exState) {
    toast("ກະລຸນາສ້າງລາຍງານໃໝ່");
    return false;
  }
  return true;
}
function exDownload() {
  if (!validExport()) return;
  if (!exState.dl) exState.dl = URL.createObjectURL(exState.file);
  const a = document.createElement("a");
  a.href = exState.dl;
  a.download = exState.name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast(isTouch() ? "ກຳລັງບັນທຶກ — ເບິ່ງໃນແອັບ Files / ດາວໂຫຼດ" : "ດາວໂຫຼດແລ້ວ — ເບິ່ງໃນໂຟນເດີ Downloads");
}
$("#btnExShare").onclick = async () => {
  if (!validExport()) return;
  try {
    await navigator.share({ files: [exState.file], text: exState.caption });
  } catch (e) {
    if (e && e.name === "AbortError") return;
    exDownload();
  }
};
$("#btnExCopy").onclick = () => {
  if (validExport()) return copyReportCaption(exState.caption);
};
$("#btnExDown").onclick = exDownload;
$("#btnExPrint").onclick = () => {
  if (!validExport()) return;
  $("#sheetprint").innerHTML = exState.previews.map((u) => '<img src="'.concat(u, '" alt="">')).join("");
  const imgs = [...$("#sheetprint").querySelectorAll("img")];
  Promise.all(imgs.map((im) => im.complete ? 1 : new Promise((r) => {
    im.onload = im.onerror = r;
  }))).then(() => setTimeout(() => {
    if (validExport()) print();
  }, 80));
};
var closeEx = () => $("#exsheet").classList.remove("on");
$("#btnExClose").onclick = closeEx;
$("#exsheet").addEventListener("click", (e) => {
  if (e.target === $("#exsheet")) closeEx();
});
var ADMIN_LISTS = {
  project: { box: "#projlist", input: "#ad-proj", btn: "#btnAddProj", what: "ໂຄງການ", empty: "ຍັງບໍ່ມີໂຄງການ — ເພີ່ມຢູ່ລຸ່ມນີ້" },
  status: { box: "#statlist", input: "#ad-stat", btn: "#btnAddStat", what: "ສະຖານະ", empty: "ຍັງບໍ່ມີສະຖານະ", min: 1 },
  source: { box: "#srclist", input: "#ad-src", btn: "#btnAddSrc", what: "ຊ່ອງທາງ", empty: "ຍັງບໍ່ມີລາຍການ — ເພີ່ມຢູ່ລຸ່ມນີ້" }
};
function usageCount(kind, label) {
  const a = alive();
  if (kind === "project") return a.filter((i) => projOf(i).includes(label)).length;
  if (kind === "status") {
    const id = idOfLabel(label);
    return a.filter((i) => (i.status || "open") === id).length;
  }
  return a.filter((i) => (i.source || "") === label).length;
}
function renderAdminList(kind) {
  const A = ADMIN_LISTS[kind], el = $(A.box);
  if (!el) return;
  const list = LISTS[kind].get();
  let html = list.length ? list.map((v) => {
    let sub = "ໃຊ້ຢູ່ ".concat(usageCount(kind, v), " ຄົນ");
    if (kind === "status") {
      const id = idOfLabel(v);
      if (id === "sold") sub += " · ນັບເປັນ “ປິດຍອດຂາຍແລ້ວ” ໃນສະຫຼຸບ";
      if (id === "open") sub += " · ນັບເປັນ “ຜູ້ສົນໃຈ” ໃນສະຫຼຸບ";
      if (id === defStatus()) sub += " · ຄ່າເລີ່ມຕົ້ນຕອນບັນທຶກ";
    }
    return '<div class="item"><span class="meta"><span class="nm">'.concat(esc(v), '</span><span class="sub">').concat(sub, '</span></span>\n      <button class="btn danger sm" data-del="').concat(esc(v), '">ລຶບ</button></div>');
  }).join("") : '<div class="empty">'.concat(A.empty, "</div>");
  if (kind === "status") {
    const miss = ["open", "sold"].filter((id) => !list.includes(BUILTIN[id]));
    if (miss.length) html += '<div class="restore">'.concat(miss.map((id) => '<button class="btn ghost sm" data-restore="'.concat(id, '">↩ ເອົາ “').concat(esc(BUILTIN[id]), "” ຄືນ</button>")).join(""), "</div>");
  }
  el.innerHTML = html;
}
var renderProjects = () => renderAdminList("project");
var renderStatuses = () => renderAdminList("status");
var renderSources = () => renderAdminList("source");
function afterListChange() {
  renderProjects();
  renderStatuses();
  renderSources();
  refreshChips("#a-projects");
  if (!allStatus().some((x) => x.id === addStatus)) {
    addStatus = defStatus();
    addStatusTouched = false;
  }
  if ($("#a-status").value !== ADDNEW) fillStatusSel("#a-status", addStatus, { withAdd: true });
  if (addSource && !SOURCES.includes(addSource)) addSource = "";
  if ($("#a-source").value !== ADDNEW) fillSourceSel("#a-source", addSource);
  fillStatusSel("#l-status", listFilter, { withAll: true, withData: true });
  renderList();
  renderSummary();
  renderDaily();
}
Object.entries(ADMIN_LISTS).forEach(([kind, A]) => {
  if (!$(A.btn) || !$(A.input) || !$(A.box)) return;
  const add = async () => {
    const v = $(A.input).value.trim().replace(/\s+/g, " ");
    if (!v) {
      toast("ພິມຊື່" + A.what + "ກ່ອນ");
      $(A.input).focus();
      return;
    }
    if (kind === "project" && v === NOPROJ) {
      toast("ໃຊ້ຊື່ນີ້ບໍ່ໄດ້");
      return;
    }
    if (LISTS[kind].get().includes(v)) {
      toast("ມີ" + A.what + "ນີ້ແລ້ວ");
      return;
    }
    const b = $(A.btn);
    b.disabled = true;
    try {
      await listAdd(kind, v);
      $(A.input).value = "";
      toast("ເພີ່ມ" + A.what + "ແລ້ວ ✓");
      afterListChange();
    } catch (e) {
      toast(writeErr(e));
    }
    b.disabled = false;
  };
  $(A.btn).onclick = add;
  $(A.input).addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      add();
    }
  });
  $(A.box).addEventListener("click", async (e) => {
    const r = e.target.closest("[data-restore]");
    if (r) {
      const id = r.dataset.restore, lab = BUILTIN[id], cur = STATUS_LIST.filter((x) => x !== lab);
      let next;
      if (id === "open") next = [lab, ...cur];
      else {
        const i = cur.indexOf(BUILTIN.open);
        next = cur.slice();
        next.splice(i >= 0 ? i + 1 : 0, 0, lab);
      }
      try {
        await listWhole("status", next);
        toast("ເອົາຄືນແລ້ວ ✓");
        afterListChange();
      } catch (err) {
        toast(writeErr(err));
      }
      return;
    }
    const b = e.target.closest("[data-del]");
    if (!b) return;
    const v = b.dataset.del, list = LISTS[kind].get();
    if (A.min && list.length <= A.min) {
      toast("ຕ້ອງມີຢ່າງໜ້ອຍ 1 ລາຍການ — ເພີ່ມລາຍການໃໝ່ກ່ອນ ແລ້ວຈຶ່ງລຶບອັນນີ້");
      return;
    }
    const n = usageCount(kind, v);
    let msg = "ລຶບ “".concat(v, "” ອອກຈາກລາຍການເລືອກ?\n\nລູກຄ້າເກົ່າ ").concat(n, " ຄົນ ທີ່ໃຊ້ລາຍການນີ້ ຈະຍັງສະແດງຄືເກົ່າ (ບໍ່ຖືກລຶບ)");
    if (kind === "status" && idOfLabel(v) === "sold")
      msg += "\n\nໝາຍເຫດ: ຖ້າລຶບ ຈະເລືອກ “ປິດຍອດຂາຍແລ້ວ” ບໍ່ໄດ້ອີກ ແລະ ກ່ອງ “ປິດຍອດຂາຍແລ້ວ” ໃນໜ້າສະຫຼຸບ ຈະນັບແຕ່ລູກຄ້າເກົ່າ — ກົດ “ເອົາຄືນ” ໄດ້ທຸກເວລາ";
    if (!confirm(msg)) return;
    try {
      await listRemove(kind, v);
      toast("ລຶບແລ້ວ");
      afterListChange();
    } catch (err) {
      toast(writeErr(err));
    }
  });
});
$("#recorder").onchange = (e) => setRecorder(e.target.value);
$("#recorder-cancel").onclick = () => $("#recorder-dialog").close();
$("#recorder-confirm").onclick = () => {
  setRecorder($("#recorder-pick").value);
  if (!currentRecorder()) {
    toast("ກະລຸນາເລືອກຊື່");
    return;
  }
  $("#recorder-dialog").close();
};
function openRecorders() {
  if ($("#recorder-dialog").open) $("#recorder-dialog").close();
  $("#navAdmin").click();
  $("#ad-name").focus();
}
$("#manage-recorders").onclick = openRecorders;
$("#lnRecorderAddFromDialog").onclick = openRecorders;
$("#btnMakeStaff").onclick = async () => {
  const field = $("#ad-name"), btn = $("#btnMakeStaff");
  const name = field.value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60 || /[0-9@<>\u0000-\u001f]/.test(name)) {
    toast("ໃສ່ຊື່ຜູ້ບັນທຶກເທົ່ານັ້ນ");
    return;
  }
  const already = recorderChoices().find((s) => s.name.toLowerCase() === name.toLowerCase());
  if (already) {
    setRecorder(already.id);
    $("#nav button[data-v=add]").click();
    return;
  }
  btn.disabled = true;
  try {
    await publicSession();
    const r = await addDoc(collection(db, "ln_public_recorders"), { name, active: true });
    if (!staff.some((v) => v.id === r.id)) staff.push({ id: r.id, name, active: true });
    refreshRecorderChoices();
    setRecorder(r.id);
    field.value = "";
    toast("ເພີ່ມຊື່ຜູ້ບັນທຶກແລ້ວ ✓");
    $("#nav button[data-v=add]").click();
  } catch (e) {
    toast(writeErr(e));
  } finally {
    btn.disabled = false;
  }
};
setInterval(currentRecorder, 1e3);
onSnapshot(collection(db, "ln_public_recorders"), (snap) => {
  staff = snap.docs.map((r) => ({ id: r.id, name: r.data().name, active: r.data().active })).filter((s) => typeof s.name === "string" && s.name).sort((a, b) => a.name.localeCompare(b.name));
  refreshRecorderChoices();
  if(teamReady)repaintCustomers();
}, () => {
});
var dayKey = /^20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
var validDay = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 1e4) && v[1] + v[2] <= v[0];
STATUS_LIST = [...STATUS_LIST, "ຈອງ", "ສະຖານະອື່ນ"];
try {
  const own = JSON.parse(LS.get("ln_template_catalog_v2") || "{}");
  const sane = (x) => Array.isArray(x) ? x.filter((v) => typeof v === "string" && v.length && v.length <= 80).slice(0, 100) : null;
  PROJECTS = sane(own.projects) || PROJECTS;
  const st = sane(own.status);
  if (st == null ? void 0 : st.length) STATUS_LIST = st;
  SOURCES = sane(own.source) || SOURCES;
} catch (_) {
}
setDeviceBanner(LS.get("ln_template_banner") || "");
const teamTab = viewParams.get("tab")==="sum" ? "sum" : "list";
let teamReady=false, approved={}, received={}, realCustomers=[], privateReceipts=[];
let customersReady=false, receiptsReady=false, teamCycle=0, stopPrivate=[];
const teamBell = (() => {
  const button=$("#ln-team-bell"), badge=$("#ln-team-bell-count"), dialog=$("#ln-team-bell-dialog");
  if (!button || !badge || !dialog) return { sync(){}, clear(){} };
  const list=$("#ln-team-bell-list"), summary=$("#ln-team-bell-summary");
  const key="ln-sales-receipts-seen-v1", title="ແຈ້ງເຕືອນລູກຄ້າໃໝ່";
  const read = () => {
    const raw=LS.get(key);
    return raw!==null && /^\d+\.\d{9}$/.test(raw) ? raw : null;
  };
  const empty="000000000000.000000000";
  const stamp = t => Number.isSafeInteger(t?.seconds) && t.seconds>0
    ? String(t.seconds).padStart(12,"0")+"."+String(t.nanoseconds||0).padStart(9,"0") : null;
  let seen=read(), snapshot=[], unread=[];
  const render = () => {
    unread=snapshot.filter(entry=>entry.at>seen);
    badge.hidden=unread.length===0;
    badge.textContent=unread.length>99?"99+":String(unread.length);
    button.setAttribute("aria-label",unread.length ? title+" · "+unread.length+" ລາຍການ" : title);
  };
  const mark = value => { seen=value; LS.set(key,value); };
  function sync(receipts){
    if (!workMode || !teamReady) return;
    snapshot=receipts.map(row=>({row,at:stamp(row.createdAt)})).filter(e=>e.at)
      .sort((a,b)=> b.at.localeCompare(a.at));
    if (seen===null) mark(snapshot[0]?.at||empty);
    button.hidden=false;
    render();
  }
  function clear(){
    button.hidden=true; badge.hidden=true; badge.textContent="";
    snapshot=[]; unread=[]; list.textContent=""; summary.textContent="";
    if(dialog.open) dialog.close();
  }
  button.addEventListener("click",()=>{
    if(!workMode || !teamReady) return;
    if(typeof dialog.showModal!=="function"){
      openList();
    }else{
      list.textContent="";
      summary.textContent=unread.length ? unread.length+" ລາຍການໃໝ່" : "ບໍ່ມີລາຍການໃໝ່";
      for(const {row} of (unread.length ? unread : snapshot).slice(0,20)){
        const li=document.createElement("li");
        li.textContent=[row.name || "ລູກຄ້າ",row.plot,row.date].filter(Boolean).join(" · ");
        list.appendChild(li);
      }
      dialog.showModal();
    }
    const latest=snapshot[0]?.at;
    if(latest && latest>seen) mark(latest);
    render();
  });
  function openList(){
    $("#q").value="";
    $("#m-month").value="all";
    $("#l-status").value="all";
    listFilter="all";
    if(dialog.open) dialog.close();
    renderList();
    $('#nav [data-v=list]').click();
  }
  $("#ln-team-bell-go").addEventListener("click",openList);
  window.addEventListener("storage",e=>{
    if(e.key!==key || !workMode || !teamReady) return;
    const next=read();
    if(next!==null && next>seen){ seen=next; render(); }
  });
  return { sync, clear };
})();

const listStatus=$("#ln-list-view-status"), listLink=$("#ln-list-view-link");
const maskedStatus="ລາຍຊື່ທົ່ວໄປ · ເຊື່ອງຊື່ ແລະເບີໂທ";
function showListStatus(status, canEdit=false){
  listStatus.textContent=status;
  listLink.hidden=!canEdit;
}
function repaintCustomers(){
  const name=id=>staff.find(x=>x.id===id)?.name || "";
  items=teamReady ? reconcilePrivate(realCustomers,privateReceipts,timeline,name) : workMode ? [] : combinePublic(approved,received);
  afterListChange();
  renderAll();
}
function openRequestedTab(){
  if(workMode || viewParams.has("tab")){
    $("#nav").querySelector('[data-v="'+teamTab+'"]')?.click();
    if(teamTab==="sum")setSumMode("day");
  }
}
function maybeTeamReady(){
  if (!customersReady || !receiptsReady) return;
  const firstLoad=!teamReady;
  teamReady=true;
  teamBell.sync(privateReceipts);
  if(workMode) teamProjectChoices=confirmedProjectChoices(realCustomers,privateReceipts);
  if(workMode) {
    $("#btnAdd").disabled=saving;
    $("#ln-info").hidden=true;
  }
  setSearchMode(true);
  showListStatus("ຂໍ້ມູນ L‑N · ທີມຂາຍ", !workMode);
  repaintCustomers();
  if(firstLoad && workMode){
    LS.set(remembered,"yes");
    $("#ln-forget").hidden=false;
    $("#m-month").value="all";
    renderList();
    // Preserve the original private fragment when a teammate copies the current URL.
    // A remembered browser session must never mint or disclose a new team key.
    document.documentElement.setAttribute("data-team-ready","");
    $("#ln-access").hidden=true;
  }
}
function setSearchMode(privateMode){
  const field=$("#q");
  const text=privateMode?"ຊື່, ເບີໂທ, ໂຄງການ ຫຼື ຕອນດິນ":"ຄົ້ນຫາຕາມລະຫັດລູກຄ້າ";
  field.setAttribute("aria-label",text);field.placeholder=text;
}
function clearTeam(){
  teamBell.clear();
  if(teamProjectChoices.length){
    const selected=chipsSelected("#a-projects").filter(p=>!teamProjectChoices.includes(p)||PROJECTS.includes(p));
    teamProjectChoices=[];
    renderChips("#a-projects",selected,selected,otherIsOn("#a-projects"));
  }
  document.documentElement.removeAttribute("data-team-ready");
  teamCycle++;
  archiveCounts.clear();
  $("#ln-info").hidden=false;
  $("#ln-info").textContent="ລິ້ງວຽກໃຊ້ບໍ່ໄດ້ · ກວດເນັດ ຫຼື ຂໍລິ້ງໃໝ່";
  $("#ln-details").checked=false;
  $("#ln-preview").textContent="";
  $("#ln-share").hidden=true;
  $("#sheetTitle").textContent="";
  $("#a-dup").textContent="";
  stopPrivate.forEach(f=>f());stopPrivate=[];
  const wasReady=teamReady;
  realCustomers=[];privateReceipts=[];customersReady=false;receiptsReady=false;teamReady=false;
  if(workMode) { $("#btnAdd").disabled=true; $("#btnArchiveWork").hidden=true; archiveRowId=null; }
  if(wasReady){setSearchMode(false); $("#q").value=""; $("#sheet").classList.remove("on");$("#roBox").textContent=""; closeEx();
    clearExport(); $("#exImg").removeAttribute("src"); $("#exText").value=""; if($("#report-text-dialog").open) $("#report-text-dialog").close();
    $("#report-text-value").value=""; repaintCustomers();}
}
function watchRealRecords(privateDb){
    const cycle=teamCycle;
    showListStatus(maskedStatus);
    const refused=()=>{if(cycle!==teamCycle)return;clearTeam();showListStatus(workMode ? "ລິ້ງວຽກນີ້ບໍ່ສາມາດເປີດລາຍຊື່ໄດ້" : maskedStatus);};
    const rows=snap=>snap.docs.map(x=>({...x.data(),id:x.id}));
    stopPrivate.push(
      onSnapshot(collection(privateDb,"customers"),{includeMetadataChanges:true},snap=>{
        if(cycle!==teamCycle || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        realCustomers=rows(snap);customersReady=true;maybeTeamReady();
      },refused),
      onSnapshot(query(collection(privateDb,"ln_intake"),where("status","==","pending")),{includeMetadataChanges:true},snap=>{
        if(cycle!==teamCycle || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        privateReceipts=rows(snap);receiptsReady=true;maybeTeamReady();
      },refused)
    );
}
// Only the Firebase session persists. Firestore evaluates the live grant on every read.
if(workMode){
  (async()=>{
    await sessionReady;
    if(workKey){
      const u=await publicSession();
      await setDoc(doc(db,"ln_work_grants",u.uid),{key:workKey});
      workKey=null;
    }
    if(!auth.currentUser?.isAnonymous){
      LS.set(remembered,"");
      throw Error("No saved team session");
    }
    const uid=auth.currentUser.uid;
    stopPrivate.push(onAuthStateChanged(auth,user=>{
      if(user?.uid!==uid)clearTeam();
    }));
    watchRealRecords(db);
  })().catch(()=>{
    workKey=null;
    clearTeam();
    showListStatus(maskedStatus);
  });
}
$("#ln-forget").onclick=async()=>{
  if(saving||archiving||!confirm("ອອກຈາກທີມໃນເຄື່ອງນີ້? ຈະຕ້ອງເປີດລິ້ງທີມອີກຄັ້ງ"))return;
  LS.set(remembered,"");
  clearTeam();
  await signOut(auth);
  location.replace("./?view=public&tab=list");
};
async function verifyTeam(){
  if(!teamReady)return false;
  const cycle=teamCycle;
  try{
    await getDocsFromServer(query(collection(db,"customers"),limit(1)));
    return cycle===teamCycle && teamReady;
  }catch(e){
    if(e.code==="permission-denied" && cycle===teamCycle)clearTeam();
    else toast("ກວດສອບເນັດ ແລ້ວລອງໃໝ່");
    return false;
  }
}
let dirty=false,updateReady=false;
const build=$('meta[name="ln-build"]').content;
async function checkVersion(){
  try{
    const response=await fetch('./index.html?check='+Date.now(),{cache:'no-store'});
    if(!response.ok)return;
    const latest=(await response.text()).match(/name="ln-build" content="([\w.-]+)"/)?.[1];
    if(!latest||latest===build||latest.localeCompare(build,'en',{numeric:true})<0)return;
    updateReady=true;
    if(dirty||saving||archiving||document.querySelector('dialog[open],.sheet.on'))return;
    const lastTry=sessionStorage.getItem('ln-last-update');
    if(lastTry===latest)return;
    sessionStorage.setItem('ln-last-update',latest);
    const next=new URL(location.href);
    next.searchParams.set('v',latest);
    location.replace(next.href);
  }catch{}
}
document.addEventListener('input',e=>{
  if(e.target.closest('#v-add,#v-admin,#sheet'))dirty=true;
});
$('#a-projects').addEventListener('click',()=>dirty=true);
window.addEventListener('pageshow',checkVersion);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkVersion();if(workMode)verifyTeam()}else if(workMode)resetShare()});
window.addEventListener('hashchange',()=>location.reload());
if('serviceWorker' in navigator)navigator.serviceWorker.register('./install-sw.js',{updateViaCache:'none'}).catch(()=>{});
function refreshShare(D){
  $('#ln-details').checked=false;
  $('#ln-share').hidden=!teamReady||!D.days.length;
  $('#ln-preview').textContent=teamReady?messageFor(D,false):'';
}
function messageFor(D,include){
  const counts=new Map();
  for(const row of D.all){
    for(const plot of row.interests.length?row.interests:['ບໍ່ລະບຸ']){
      counts.set(plot,(counts.get(plot)||0)+1);
    }
  }
  const lines=['L‑N · U-SABAI LAND AND HOUSE',D.days.join(', '),'ລູກຄ້າ '+D.all.length+' ຄົນ','ໂຄງການ / ຕອນດິນທີ່ສົນໃຈ'];
  for(const [plot,n] of counts)lines.push('• '+plot+' · '+n+' ຄົນ');
  if(include)for(const r of D.all)lines.push(labelOf(r)+' · '+(r.phone||'—'));
  return lines.join('\n');
}
function resetShare(){refreshShare(chosenData())}
$('#ln-details').onchange=()=>{
  if(teamReady)$('#ln-preview').textContent=messageFor(chosenData(),$('#ln-details').checked);
};
function shareDaily(copy){
  if(!teamReady||!reportReady('day'))return;
  const msg=messageFor(chosenData(),$('#ln-details').checked);
  resetShare();
  if(copy)return copyReportCaption(msg);
  window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer');
}
$('#ln-wa').onclick=()=>shareDaily(false);
$('#ln-copy').onclick=()=>shareDaily(true);
if(workMode){
  $('#ln-info').hidden=false;
  $('#ln-info').textContent='ກຳລັງກວດສິດ L‑N…';
  for(const id of ['#a-qty','#a-source','#a-status'])$(id).closest('.f').classList.add('hide');
  $('#btnDayText').classList.add('hide');
  $('#a-name').placeholder='ຊື່ລູກຄ້າ';
  $('#a-note').placeholder='ສະເພາະການຂາຍດິນ · ບໍ່ໃສ່ເລກເອກະສານສ່ວນຕົວ';
  $('#navSum').textContent='ລາຍງານ';
  $('#nav').addEventListener('click',e=>{
    resetShare();
    if(e.target.closest('#navSum'))setSumMode('day');
  });
  $('#sumtabs').addEventListener('click',resetShare);
  $('#btnDayText').onclick=()=>shareDaily(true);
  $('#m-month').value='all';
  $('#a-hint').classList.add('hide');
}

if(!workMode){
  const notice=$("#ln-access");
  notice.hidden=false;
  notice.textContent=(viewParams.get("view")==="work" ? "ລິ້ງທີມບໍ່ຄົບ" : "ໂໝດສາທາລະນະ")+" · ເຫັນແຕ່ຍອດລວມ. ເປີດລິ້ງທີມສະບັບເຕັມໃນເບຣົາເຊີນີ້ເພື່ອເບິ່ງຊື່ ແລະ ເບີໂທ.";
  const refreshAccess=()=>{
    if(LS.get(remembered)!=="yes" || document.hidden)return;
    if(!dirty && !saving && !document.querySelector("dialog[open],.sheet.on"))location.reload();
    else notice.textContent="ທີມພ້ອມແລ້ວ · ຫຼັງບັນທຶກໃຫ້ໂຫຼດໜ້າໃໝ່";
  };
  window.addEventListener("storage",e=>{if(e.key===remembered)refreshAccess()});
  document.addEventListener("visibilitychange",refreshAccess);
}
openRequestedTab();
connected = true;
$("#btnAdd").disabled = workMode;
showApp();
afterListChange();
let seed={};
function refreshApproved(snap){
  approved={...seed};
  for(const r of snap?.docs || []){
    const d=r.data(), v=[d.total,d.open,d.sold];
    if(isDay(r.id) && validDay(v)) approved[r.id]=v;
  }
  if(!teamReady && !workMode) repaintCustomers();
}
let approvedSnap;
onSnapshot(collection(db,"ln_public_daily"),snap=>{approvedSnap=snap;refreshApproved(snap);},()=>{});
onSnapshot(collection(db,"ln_public_received_daily"),{includeMetadataChanges:true},snap=>{
  if(snap.metadata.hasPendingWrites || snap.metadata.fromCache)return;
  received=Object.fromEntries(snap.docs.filter(x=>isDay(x.id)).map(x=>[x.id,x.data().total]));
  if(!teamReady && !workMode) repaintCustomers();
  else if(teamReady)showDayInfo(chosenData());
},()=>{});
fetch("ln-public-days.json?v=1").then(r=>r.ok?r.json():{}).then(x=>{seed=x;refreshApproved(approvedSnap);}).catch(()=>{});
