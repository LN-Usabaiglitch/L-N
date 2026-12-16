// app.js
import { MANAGERS, FIREBASE_CONFIG } from "./config.js?v=2";
import { reconcilePrivate, localDay } from "./ln-customer-view.js?v=1";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInAnonymously, setPersistence, inMemoryPersistence } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// report-model.js?v=6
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
  const byOf = (i) => i._by || i.by;
  for (const it of items2) {
    if (it.deleted) continue;
    const h = timeline2(it), e = events(h).filter((x) => includesDate(x.d) && (!project || (project === noProject ? !(Array.isArray(x.pj) ? x.pj : projOf2(it)).length : (Array.isArray(x.pj) ? x.pj : projOf2(it)).includes(project))));
    if (!e.length) continue;
    const last = e[e.length - 1], totals2 = sum(e), first = ((_a = h[0]) == null ? void 0 : _a.d) || it.date, fresh2 = includesDate(first);
    const row = { ...it, status: last.st || "open", _by: last.by || it.by, _first: first, _visit: h.findIndex((x) => x.d === last.d && x.t === last.t) + 1, _new: fresh2, _note: last.n || "", _reportDate: last.d, _plots: totals2 };
    if (Array.isArray(last.pj)) row.projects = last.pj;
    all.push(row);
    for (const a of e) {
      const em = a.by || it.by || "", id = it.id || it;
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
  const fresh = all.filter((r) => r._new), upd = all.filter((r) => !r._new), totals = sum(activity);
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

// app.js
import {
  initializeFirestore,
  memoryLocalCache,
  collection,
  addDoc,
  setDoc,
  updateDoc,
  doc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  arrayUnion,
  arrayRemove
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
var PROJECTS = [];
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
var app = initializeApp(FIREBASE_CONFIG);
var auth = getAuth(app);
var db = initializeFirestore(app, { localCache: memoryLocalCache() });
var COL = collection(db, "customers");
var RECORDERS = collection(db, "ln_public_recorders");
var CFG = doc(db, "config", "app");
var items = [];
var staff = [];
var unsub = null;
var unsubCfg = null;
var editId = null;
var addStatus = "open";
var editStatus = "open";
var listFilter = "all";
var addSource = "";
var editSource = "";
var recorders = [];
var selectedRecorder = "";
var connected = false;
var unsubRecorders = null;
var RECORDER_TTL = 5 * 60 * 1e3;
var recorderUntil = 0;
var recorderVersion = 0;
try {
  localStorage.removeItem("ln_team_recorder");
} catch (_) {
}
var picOf = (e) => "";
function setRecorder(name) {
  selectedRecorder = name || "";
  recorderUntil = selectedRecorder ? Date.now() + RECORDER_TTL : 0;
  recorderVersion++;
  $("#recorder").value = selectedRecorder;
}
function expireRecorder() {
  if (selectedRecorder && (Date.now() >= recorderUntil || !staff.some((s) => s.email === selectedRecorder && s.active !== false))) {
    setRecorder("");
    return true;
  }
  return false;
}
var actor = () => {
  expireRecorder();
  return selectedRecorder;
};
function askRecorder() {
  const d = $("#recorder-dialog"), sel = $("#recorder-pick");
  sel.innerHTML = $("#recorder").innerHTML;
  sel.value = "";
  if (!d.open) d.showModal();
}
var needRecorder = () => {
  if (!connected) {
    toast("ຖານຂໍ້ມູນຍັງບໍ່ພ້ອມ");
    return false;
  }
  if (!actor()) {
    toast("ກະລຸນາເລືອກຊື່ຜູ້ບັນທຶກກ່ອນ");
    askRecorder();
    return false;
  }
  return true;
};
function sameRecorder(version) {
  if (!needRecorder()) return false;
  if (version !== recorderVersion) {
    toast("ກະລຸນາກົດດຳເນີນການໃໝ່");
    return false;
  }
  return true;
}
var audit = () => ({ recorderUid: auth.currentUser.uid, recorderName: who(actor()) });
var PERSON = '<svg class="ico-p" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.2a5.1 5.1 0 1 0 0-10.2 5.1 5.1 0 0 0 0 10.2Zm0 1.9c-4.5 0-8.2 2.3-8.2 5.1V22h16.4v-2.8c0-2.8-3.7-5.1-8.2-5.1Z"/></svg>';
var PH_PREFIX = "020";
var NOPHONE = "ບໍ່ມີເບີ";
var digitsOf = (p) => String(p != null ? p : "").replace(/\D/g, "");
var isNoPhone = (it) => !!it.nophone || !digitsOf(it.phone);
function phoneOk(v) {
  const d = digitsOf(v);
  if (!d) return false;
  const sub = d.startsWith("0") ? d.slice(3) : d;
  return sub.length >= 7;
}
function samePhone(a, b) {
  const x = digitsOf(a), y = digitsOf(b);
  return !!x && x === y;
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
var cfgHas = { statusList: false, sources: false, projects: false };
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
  if (!needRecorder()) throw new Error("ເລືອກຜູ້ບັນທຶກກ່ອນ");
  const L = LISTS[kind], base = L.get();
  if (!label || ["open", "sold", "all", ADDNEW, OTHERKEY].includes(label)) throw new Error("ໃຊ້ຊື່ນີ້ບໍ່ໄດ້");
  if (base.includes(label)) return false;
  const meta = { by: actor(), at: serverTimestamp() };
  if (cfgHas[L.field]) await setDoc(CFG, { [L.field]: arrayUnion(label), ...meta }, { merge: true });
  else await setDoc(CFG, { [L.field]: [...base, label], ...meta }, { merge: true });
  cfgHas[L.field] = true;
  if (!L.get().includes(label)) L.set([...L.get(), label]);
  return true;
}
async function listRemove(kind, label) {
  if (!needRecorder()) throw new Error("ເລືອກຜູ້ບັນທຶກກ່ອນ");
  const L = LISTS[kind], base = L.get();
  const meta = { by: actor(), at: serverTimestamp() };
  if (cfgHas[L.field]) await setDoc(CFG, { [L.field]: arrayRemove(label), ...meta }, { merge: true });
  else await setDoc(CFG, { [L.field]: base.filter((x) => x !== label), ...meta }, { merge: true });
  cfgHas[L.field] = true;
  L.set(L.get().filter((x) => x !== label));
}
async function listWhole(kind, list) {
  if (!needRecorder()) throw new Error("ເລືອກຜູ້ບັນທຶກກ່ອນ");
  const L = LISTS[kind];
  await setDoc(CFG, { [L.field]: list, by: actor(), at: serverTimestamp() }, { merge: true });
  cfgHas[L.field] = true;
  L.set(list);
}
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
var today = () => {
  const d = /* @__PURE__ */ new Date();
  return "".concat(d.getFullYear(), "-").concat(String(d.getMonth() + 1).padStart(2, "0"), "-").concat(String(d.getDate()).padStart(2, "0"));
};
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
  const s = staff.find((x) => (x.email || "").toLowerCase() === (e || "").toLowerCase());
  return s && s.name ? s.name : (e || "").split("@")[0];
};
function parseName(v, fb) {
  const s = (v || "").trim();
  if (!s) return { name: "", autoNum: fb };
  const m = s.match(/^[Aa](\d+)$/);
  if (m) return { name: "", autoNum: parseInt(m[1], 10) };
  return { name: s, autoNum: null };
}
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
  const list = [...PROJECTS, ...(extras || []).filter((p) => p && !PROJECTS.includes(p))];
  el.innerHTML = list.map((p) => '<button type="button" class="chipbtn" data-p="'.concat(esc(p), '" aria-pressed="').concat(selected.includes(p), '">').concat(esc(p), "</button>")).join("") + '<button type="button" class="chipbtn other" data-p="'.concat(OTHERKEY, '" aria-pressed="').concat(!!otherOn, '">+ ອື່ນໆ (ພິມເອງ)</button>');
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
      $(other).classList.toggle("hide", !on);
      if (on) $(other).focus();
    }
  });
}
function chipsValue(box, other) {
  const sel = chipsSelected(box);
  const typed = otherIsOn(box) ? $(other).value.trim().replace(/\s+/g, " ") : "";
  if (typed && typed !== NOPROJ && !sel.includes(typed)) sel.push(typed);
  return sel;
}
function resetChips(box, other) {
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
var AUTH_ERR = { "permission-denied": "ບໍ່ມີສິດເຂົ້າ Firestore — ກວດ Security Rules", "auth/operation-not-allowed": "ເປີດ Anonymous Authentication ໃນ Firebase ກ່ອນ", "auth/network-request-failed": "ເຊື່ອມຕໍ່ບໍ່ໄດ້" };
var showErr = (sel, e) => {
  const b = $(sel);
  b.textContent = AUTH_ERR[e == null ? void 0 : e.code] || (e == null ? void 0 : e.message) || (e == null ? void 0 : e.code) || "Error";
  b.classList.add("on");
};
function showApp() {
  $("#gate").classList.remove("on");
  $("#app").classList.remove("hide");
  syncHeaderHeight();
}
function connectionError(e) {
  connected = false;
  $("#connection-status").textContent = AUTH_ERR[e.code] || e.message || e.code;
  $("#retry-connection").classList.remove("hide");
  $("#gate").classList.add("on");
  $("#app").classList.add("hide");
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
var stText = (e) => e.st ? statusLabel(e.st) : "—";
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
function readQuantity(prefix, st, previous) {
  const raw = $("#" + prefix + "-qty").value.trim(), q = Number(raw || 0), k = eventKind(st);
  if (!Number.isSafeInteger(q) || q < 0 || q > 1e5) throw new Error("ຈຳນວນຕອນຕ້ອງເປັນເລກເຕັມ 0–100000");
  if (q > 0 && !k) throw new Error("ເລືອກສະຖານະຈອງ ຫຼື ປິດຍອດຂາຍກ່ອນ");
  if (k && k !== eventKind(previous) && q === 0) throw new Error("ກະລຸນາໃສ່ຈຳນວນຕອນທີ່ຈອງ / ຂາຍ");
  if (q > 0 && k === eventKind(previous) && !confirm("ບັນທຶກຈຳນວນໃໝ່ເພີ່ມຈາກຍອດເກົ່າ? ຖ້າເປັນການຕິດຕໍ່ທົ່ວໄປ ໃຫ້ໃສ່ 0")) throw new Error("ຍົກເລີກການບັນທຶກ");
  if (!needRecorder()) throw new Error("ເລືອກຜູ້ບັນທຶກກ່ອນ");
  return { q, kind: q > 0 ? k : "", ...audit() };
}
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
$("#btnAdd").onclick = async () => {
  if (!needRecorder()) return;
  const version = recorderVersion;
  const noPhone = $("#a-nophone").checked;
  const phone = noPhone ? "" : $("#a-phone").value.trim();
  if (!noPhone) {
    if (!phone || phone === PH_PREFIX || phone === PH_PREFIX + " ") {
      toast("ກະລຸນາໃສ່ເບີໂທ ຫຼື ຕິກ “ບໍ່ມີເບີໂທ”");
      $("#a-phone").focus();
      return;
    }
    if (!phoneOk(phone)) {
      toast("ເບີບໍ່ຄົບ — ຫຼັງ " + PH_PREFIX + " ຕ້ອງມີຢ່າງໜ້ອຍ 7 ໂຕ");
      $("#a-phone").focus();
      return;
    }
  }
  const b = $("#btnAdd");
  b.disabled = true;
  const projs = chipsValue("#a-projects", "#a-project-other");
  const dt = getDate("#a-y", "#a-m", "#a-d");
  const note = $("#a-note").value.trim();
  const typedName = $("#a-name").value.trim();
  try {
    const pSt = await pendingPick("status", "#a-status", "#a-status-new");
    if (pSt) {
      addStatus = pSt;
      addStatusTouched = true;
    }
    const pSrc = await pendingPick("source", "#a-source", "#a-source-new");
    if (pSrc) addSource = pSrc;
    if (!sameRecorder(version)) throw new Error("ເລືອກຊື່ແລ້ວກົດບັນທຶກໃໝ່");
    const src = addSource || "";
    const candidate = noPhone ? null : findByPhone(phone);
    const dup = candidate ? official.find(x=>x.id===candidate.id&&!x.deleted) : null;
    if(candidate&&!dup) throw new Error("ລູກຄ້ານີ້ຢູ່ໃນລາຍການຮັບໃໝ່ · ບັນທຶກການຕິດຕໍ່ທີ່ໜ້າທົ່ວໄປ");
    const effective = dup && !addStatusTouched ? dup.status || "open" : addStatus;
    const qty = readQuantity("a", effective, dup == null ? void 0 : dup.status);
    if (!sameRecorder(version)) throw new Error("ເລືອກຊື່ແລ້ວກົດບັນທຶກໃໝ່");
    if (qty.q > 0 && projs.length > 1) throw new Error("ເລືອກ 1 ໂຄງການຕໍ່ລາຍການຈອງ / ຂາຍ");
    if (dup) {
      const merged = [.../* @__PURE__ */ new Set([...projOf(dup), ...projs])];
      const me = actor(), prevLast = dup.lastDate || dup.date || "";
      const patch = {
        projects: merged,
        project: merged.length ? merged.join(", ") : NOPROJ,
        lastDate: dt > prevLast ? dt : prevLast,
        lastBy: me,
        updatedAt: serverTimestamp()
      };
      if (addStatusTouched && dt >= prevLast) patch.status = addStatus;
      if (dt < prevLast) patch.lastBy = dup.lastBy || dup.by;
      const entry = { d: dt, st: effective, by: me, t: Date.now(), ...qty };
      if (note) entry.n = note;
      if (projs.length || qty.q > 0) entry.pj = projs;
      if (Array.isArray(dup.history) && dup.history.length) patch.history = arrayUnion(entry);
      else patch.history = [...timeline(dup).map((e) => ({ d: e.d, st: e.st || null, by: e.by || null, t: e.t || 0 })), entry];
      const firstDay = timeline(dup)[0].d;
      if (src) patch.source = src;
      if (typedName) {
        const p = parseName(typedName, dup.autoNum);
        patch.name = p.name;
        patch.autoNum = p.autoNum;
      }
      if (note) patch.note = (dup.note ? dup.note + "\n" : "") + dt + " — " + note;
      await updateDoc(doc(COL, dup.id), patch);
      toast("ລູກຄ້າເກົ່າ (ຈາກ " + firstDay + ") — ບັນທຶກການຕິດຕໍ່ວັນທີ " + dt + " ແລ້ວ ✓");
    } else {
      const { name, autoNum } = parseName(typedName, nextNum());
      const first = { d: dt, st: addStatus, by: actor(), t: Date.now(), ...qty };
      if (note) first.n = note;
      if (projs.length || qty.q > 0) first.pj = projs;
      await addDoc(COL, {
        phone,
        name,
        autoNum,
        nophone: noPhone,
        status: addStatus,
        projects: projs,
        project: projs.length ? projs.join(", ") : NOPROJ,
        source: src,
        history: [first],
        date: dt,
        lastDate: dt,
        note,
        by: actor(),
        ...audit(),
        deleted: false,
        createdAt: serverTimestamp()
      });
      toast("ບັນທຶກແລ້ວ ✓");
    }
    resetAddForm();
  } catch (e) {
    toast("ບັນທຶກບໍ່ໄດ້: " + (AUTH_ERR[e.code] || e.code || e.message));
  }
  b.disabled = false;
};
$("#q").addEventListener("input", renderList);
$("#m-month").addEventListener("change", renderList);
function matches(it, q) {
  if (!q) return true;
  const d = q.replace(/\D/g, "");
  if (d && String(it.phone || "").replace(/\D/g, "").includes(d)) return true;
  return labelOf(it).toLowerCase().includes(q.toLowerCase());
}
function renderList() {
  const q = $("#q").value.trim(), mk = $("#m-month").value;
  const inM = (it) => !mk || mk === "all" || timeline(it).some((e) => (e.d || "").startsWith(mk));
  $("#m-count").innerHTML = nPeople(alive().filter(inM).length);
  const rows = alive().filter((it) => inM(it) && matches(it, q) && (listFilter === "all" || it.status === listFilter));
  $("#list").innerHTML = rows.length ? rows.map((it) => {
    const lb = labelOf(it);
    const cls = it.deleted ? "gone" : statusClass(it.status || "open");
    const tl = timeline(it), ht = it.deleted ? "" : histText(it);
    const proj = (projText(it) ? " · ".concat(esc(projText(it))) : "") + (it.source ? " · ຈາກ ".concat(esc(it.source)) : "");
    return '<button class="item '.concat(it.deleted ? "gone" : "", '" data-id="').concat(esc(it.id), '">\n      ').concat(tagHTML(it.by, cls), '\n      <span class="meta"><span class="nm">ຊື່ລູກຄ້າ: ').concat(esc(lb)).concat(tl.length > 1 && !it.deleted ? ' <i class="stbadge visits">ມາ '.concat(tl.length, " ຄັ້ງ</i>") : "", '</span>\n        <span class="ph num">ເບີ ').concat(esc(fmtPhone(it.phone)), "</span>\n        ").concat(it.deleted ? '<span class="sub warn">ລຶບໂດຍ '.concat(esc(who(it.deletedBy)), "</span>") : '<span class="sub">ເພີ່ມໂດຍ '.concat(esc(who(it.by))).concat(proj, '</span><span class="sub">').concat(esc(quantityText(plotTotals(timeline(it)))), "</span>"), "\n        ").concat(ht ? '<span class="sub hist">ປະຫວັດ: '.concat(esc(ht), "</span>") : "", '\n      </span><span class="dt num">').concat(esc(it.date || ""), "</span></button>");
  }).join("") : '<div class="empty">'.concat(q ? "ບໍ່ພົບເບີ ຫຼື ຊື່ນີ້" : "ຍັງບໍ່ມີລາຍການ", "</div>");
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".item[data-id], .plot[data-id]");
  if (!b) return;
  openRec(b.dataset.id);
});
function openRec(id) {
  const it = official.find((x) => x.id === id && !x.deleted) || alive().find((x) => x.id === id);
  if (!it) return;
  if(!official.some(row=>row.id===id&&!row.deleted)){
    editId=null;
    $("#sheetTitle").textContent=labelOf(it);
    $("#editForm").classList.add("hide");
    $("#viewOnly").classList.remove("hide");
    $("#roBox").textContent=[fmtPhone(it.phone),it.date,projText(it),statusLabel(it.status),it.note].filter(Boolean).join(" · ");
    $("#sheet").classList.add("on");return;
  }
  editId = id;
  $("#editerr").classList.remove("on");
  $("#sheetTitle").textContent = "ແກ້ໄຂຂໍ້ມູນລູກຄ້າ";
  $("#viewOnly").classList.add("hide");
  $("#editForm").classList.remove("hide");
  editStatus = it.status || "open";
  $("#e-nophone").checked = isNoPhone(it);
  $("#e-phone").value = isNoPhone(it) ? "" : it.phone || "";
  syncEditPhone();
  $("#e-name").value = isAuto(it) ? "" : it.name;
  $("#e-name").placeholder = isAuto(it) ? labelOf(it) + " (ພິມຊື່ຈິງທັບໄດ້)" : "";
  const pj = projOf(it);
  renderChips("#e-projects", pj, pj, false);
  $("#e-project-other").value = "";
  $("#e-project-other").classList.add("hide");
  editSource = it.source || "";
  fillSourceSel("#e-source", editSource);
  $("#e-source-add").classList.add("hide");
  setDate("#e-y", "#e-m", "#e-d", today());
  $("#e-qty").value = "0";
  $("#e-note").value = it.note || "";
  fillStatusSel("#e-status", editStatus, { withAdd: true });
  $("#e-status-add").classList.add("hide");
  renderHist(it);
  $("#roMeta").innerHTML = "<div><span>ເພີ່ມໂດຍ</span><b>".concat(esc(who(it.by)), "</b></div>\n    ").concat(it.deleted ? '<div><span style="color:var(--red)">ຖືກລຶບໂດຍ</span><b style="color:var(--red)">'.concat(esc(who(it.deletedBy)), "</b></div>") : "");
  $("#btnDel").classList.remove("hide");
  $("#btnDel").textContent = "ລຶບ";
  $("#sheet").classList.add("on");
}
function renderHist(it) {
  const tl = timeline(it);
  const real = Array.isArray(it.history) && it.history.length > 0;
  $("#e-hist").innerHTML = '<p class="histttl">ປະຫວັດການຕິດຕໍ່ ('.concat(tl.length, " ຄັ້ງ)</p>") + tl.map((e, i) => '\n    <div class="hrow">\n      <span class="hdot" style="background:'.concat(e.st ? statusColor(e.st) : "#9AA0A6", '"></span>\n      <span class="hbody"><b class="num">').concat(esc(e.d), "</b> · ").concat(esc(stText(e))).concat(e.q > 0 ? " · ".concat(e.q, " ຕອນ") : "").concat(i === 0 ? ' <i class="stbadge visits">ຄັ້ງທຳອິດ</i>' : "", "\n        <small>").concat(esc(who(e.by))).concat(e.pj && e.pj.length ? " · " + esc(e.pj.join(", ")) : "").concat(e.n ? " · " + esc(e.n) : "", "</small></span>\n      ").concat(false ? '<button type="button" class="btn danger sm" data-delh="'.concat(e.t || 0, '" data-d="').concat(esc(e.d), '">ລຶບ</button>') : "", "\n    </div>")).join("");
}
$("#e-hist").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-delh]");
  if (!b || !editId || !needRecorder()) return;
  const cur = official.find((x) => x.id === editId && !x.deleted);
  if (!cur || !Array.isArray(cur.history)) return;
  const version = recorderVersion;
  const t = +b.dataset.delh, d = b.dataset.d;
  const hist = cur.history.slice();
  const idx = hist.findIndex((x) => (x.t || 0) === t && x.d === d);
  if (idx < 0) return;
  if (!confirm("ລຶບການຕິດຕໍ່ວັນທີ ".concat(d, " ອອກຈາກປະຫວັດ?\n(ໃຊ້ເມື່ອບັນທຶກຜິດ)"))) return;
  if (!sameRecorder(version)) return;
  const before = timeline(cur), wasLast = before[before.length - 1].d === d && (before[before.length - 1].t || 0) === t;
  hist.splice(idx, 1);
  const after = timeline({ ...cur, history: hist, lastDate: null });
  const last = after[after.length - 1];
  const patch = { history: hist, lastDate: last && last.d || cur.date, lastBy: (last == null ? void 0 : last.by) || cur.by, ...audit() };
  if (wasLast && last && last.st) patch.status = last.st;
  try {
    await updateDoc(doc(COL, editId), patch);
    Object.assign(cur, patch);
    if (patch.status) {
      editStatus = patch.status;
      fillStatusSel("#e-status", editStatus, { withAdd: true });
    }
    renderHist(cur);
    toast("ລຶບອອກຈາກປະຫວັດແລ້ວ");
  } catch (err) {
    showErr("#editerr", err);
  }
});
var closeSheet = () => {
  $("#sheet").classList.remove("on");
  editId = null;
};
$("#btnCancel").onclick = closeSheet;
$("#btnCloseRo").onclick = closeSheet;
$("#sheet").addEventListener("click", (e) => {
  if (e.target === $("#sheet")) closeSheet();
});
$("#btnSave").onclick = async () => {
  if (!editId || !needRecorder()) return;
  const version = recorderVersion;
  const cur = official.find((x) => x.id === editId && !x.deleted);
  if (!cur || cur.deleted) return;
  const { name, autoNum } = parseName($("#e-name").value, isAuto(cur) ? cur.autoNum : nextNum());
  const eNo = $("#e-nophone").checked;
  const ePh = eNo ? "" : $("#e-phone").value.trim();
  if (!eNo && !phoneOk(ePh)) {
    showErr("#editerr", { message: "ເບີບໍ່ຄົບ — ຫຼັງ " + PH_PREFIX + " ຕ້ອງມີຢ່າງໜ້ອຍ 7 ໂຕ" });
    return;
  }
  const other = eNo ? null : alive().find((x) => x.id !== editId && samePhone(x.phone, ePh));
  if (other) {
    showErr("#editerr", { message: "ເບີນີ້ມີຢູ່ແລ້ວໃນລາຍຊື່ — (" + who(other.by) + " ເປັນຜູ້ບັນທຶກ)" });
    return;
  }
  const b = $("#btnSave");
  b.disabled = true;
  try {
    const pSt = await pendingPick("status", "#e-status", "#e-status-new");
    if (pSt) editStatus = pSt;
    const pSrc = await pendingPick("source", "#e-source", "#e-source-new");
    if (pSrc) editSource = pSrc;
    if (!sameRecorder(version)) throw new Error("ເລືອກຊື່ແລ້ວກົດບັນທຶກໃໝ່");
    const projs = chipsValue("#e-projects", "#e-project-other");
    const dt = getDate("#e-y", "#e-m", "#e-d"), qty = readQuantity("e", editStatus, cur.status);
    if (!sameRecorder(version)) throw new Error("ເລືອກຊື່ແລ້ວກົດບັນທຶກໃໝ່");
    if (qty.q > 0 && projs.length > 1) throw new Error("ເລືອກ 1 ໂຄງການຕໍ່ລາຍການຈອງ / ຂາຍ");
    const patch = { phone: ePh, nophone: eNo, name, autoNum, projects: projs, project: projs.length ? projs.join(", ") : NOPROJ, source: editSource || "", note: $("#e-note").value.trim(), updatedAt: serverTimestamp(), ...audit() };
    if (qty.q > 0) {
      patch.projects = [.../* @__PURE__ */ new Set([...projOf(cur), ...projs])];
      patch.project = patch.projects.join(", ") || NOPROJ;
    }
    if (editStatus !== cur.status || qty.q > 0) {
      const entry = { d: dt, st: editStatus, by: actor(), t: Date.now(), pj: projs, ...qty };
      if (patch.note) entry.n = patch.note;
      patch.history = Array.isArray(cur.history) && cur.history.length ? arrayUnion(entry) : [...timeline(cur).map((e) => ({ d: e.d, st: e.st || null, by: e.by || null, t: e.t || 0 })), entry];
      if (dt >= (cur.lastDate || cur.date || "")) {
        patch.lastDate = dt;
        patch.lastBy = actor();
        patch.status = editStatus;
      }
    }
    await updateDoc(doc(COL, editId), patch);
    closeSheet();
    toast("ແກ້ໄຂແລ້ວ ✓");
  } catch (e) {
    showErr("#editerr", e);
  }
  b.disabled = false;
};
$("#btnDel").onclick = async () => {
  if (!editId || !needRecorder()) return;
  const id = editId, version = recorderVersion, cur = alive().find((x) => x.id === id);
  if (!cur || !official.some(row=>row.id===id&&!row.deleted)) return;
  if (!confirm("ເຊື່ອງລາຍການນີ້? ປະຫວັດຍັງເກັບໄວ້.")) return;
  if (!sameRecorder(version)) return;
  const b = $("#btnDel");
  b.disabled = true;
  try {
    await updateDoc(doc(COL,id),{deleted:true,deletedAt:serverTimestamp(),deletedBy:actor()});
    closeSheet();
    toast("ເຊື່ອງລາຍການແລ້ວ ✓");
  } catch (e) {
    showErr("#editerr", e);
  } finally {
    b.disabled = false;
  }
};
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
var sumMode = LS.get("ln_team_summode") === "day" ? "day" : "month";
function setSumMode(m) {
  sumMode = m === "day" ? "day" : "month";
  [...$("#sumtabs").querySelectorAll("button[data-m]")].forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.m === sumMode)));
  $("#sum-month").classList.toggle("hide", sumMode !== "month");
  $("#sum-day").classList.toggle("hide", sumMode !== "day");
  LS.set("ln_team_summode", sumMode);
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
  const st = it.status || "open", by = opt.by || it.by;
  const sub = ["(".concat(esc(who(by)), ")"), esc(quantityText(it._plots || plotTotals(timeline(it)))), projText(it) ? esc(projText(it)) : "", it.source ? "ຈາກ " + esc(it.source) : ""].filter(Boolean).join(" · ");
  const tl = timeline(it), ht = histText(it);
  const oldLine = opt.old ? '<span class="sub hist">ລູກຄ້າເກົ່າ ຈາກວັນທີ '.concat(esc(opt.old.first), " · ມາຄັ້ງທີ ").concat(opt.old.visit).concat(ht ? " — " + esc(ht) : "", "</span>") : ht ? '<span class="sub hist">ປະຫວັດ: '.concat(esc(ht), "</span>") : "";
  return '<button class="item" data-id="'.concat(esc(it.id), '">\n      ').concat(tagHTML(by, statusClass(st)), '\n      <span class="meta">\n        <span class="nm">').concat(esc(labelOf(it)), ' <i class="stbadge" style="background:').concat(statusColor(st), '">').concat(esc(statusLabel(st)), "</i>").concat(opt.old ? ' <i class="stbadge visits">ລູກຄ້າເກົ່າ</i>' : tl.length > 1 ? ' <i class="stbadge visits">ມາ '.concat(tl.length, " ຄັ້ງ</i>") : "", '</span>\n        <span class="ph num">').concat(esc(fmtPhone(it.phone)), '</span>\n        <span class="sub">').concat(sub, "</span>\n        ").concat(oldLine, "\n      </span>\n      ").concat(opt.noDate ? "" : '<span class="dt num">'.concat(esc(it._reportDate || it.date || ""), "</span>"), "</button>");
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
function renderDaily() {
  if (!dateInput.value) dateInput.value = today();
  drawDatePicker();
  const D = chosenData();
  showSales("#d-sales", D);
  $("#d-total").innerHTML = nPeople(D.all.length);
  $("#d-caption").textContent = D.days.length === 1 && D.d === today() ? "ລູກຄ້າໃນມື້ນີ້" : "ລູກຄ້າ · " + datePeriod(D);
  $("#d-counts").classList.toggle("hide", !multiMode());
  $("#d-counts").innerHTML = D.counts.map((x) => "<div><span>".concat(x.date, "</span><b>").concat(x.count, " ຄົນ</b></div>")).join("");
  $("#d-new").innerHTML = nPeople(D.fresh.length);
  $("#d-upd").innerHTML = nPeople(D.upd.length);
  $("#d-sold").innerHTML = nPeople(D.sold);
  $("#d-nop").innerHTML = nPeople(D.nop);
  const B = breakdowns(D.all), tot = D.all.length, none = "ບໍ່ມີຂໍ້ມູນໃນວັນທີທີ່ເລືອກ";
  $("#d-status").innerHTML = barsHTML(B.st, tot, none);
  $("#d-proj").innerHTML = barsHTML(B.pj, tot, none) + (B.multi ? MULTI_NOTE : "");
  $("#d-source").innerHTML = barsHTML(B.sr, tot, none);
  $("#d-list").innerHTML = D.all.length ? D.all.map((it) => custRow(it, { noDate: D.days.length === 1, by: D.byOf(it), old: it._new ? null : { first: it._first, visit: it._visit } })).join("") : '<div class="empty">'.concat(none, "</div>");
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
    const st = it.status || "open", by = it._by || it.by;
    return '<button class="item" data-id="'.concat(esc(it.id), '">').concat(tagHTML(by, statusClass(st)), '\n      <span class="meta"><span class="nm">').concat(esc(labelOf(it))).concat(it._new ? "" : ' <i class="stbadge visits">ລູກຄ້າເກົ່າ</i>', '</span>\n        <span class="ph num">').concat(esc(fmtPhone(it.phone)), '</span>\n        <span class="sub">').concat(esc(statusLabel(st)), " · ").concat(esc(who(by))).concat(it._new ? "" : " · ຈາກວັນທີ " + esc(it._first), "</span></span></button>");
  }).join("") + (D.all.length > latest.length ? '<p class="hint" style="text-align:center">ແລະ ອີກ '.concat(D.all.length - latest.length, " ຄົນ — ເບິ່ງທັງໝົດໃນ “ສະຫຼຸບລາຍວັນ”</p>") : "") : '<div class="empty">ມື້ນີ້ຍັງບໍ່ມີການບັນທຶກ</div>';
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
      sub: "",
      file: "U-SABAI-daily-" + D.d + (D.days.length > 1 ? "-" + D.days.length + "days" : ""),
      counts: D.counts,
      tiles: [
        ["ລູກຄ້າທັງໝົດ", D.all.length, C_NAVY],
        ["ລູກຄ້າໃໝ່", D.fresh.length, "#2B4C7E"],
        ["ລູກຄ້າເກົ່າກັບມາ", D.upd.length, C_MUTED],
        ["ຕອນຂາຍ", D.soldPlots, "#2E6B4C", "ຕອນ"],
        ["ຕອນຈອງ", D.reservedPlots, C_ORANGE, "ຕອນ"],
        ["ບໍ່ມີເບີໂທ", D.nop, "#8A6D3B"]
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
      ["ບໍ່ມີເບີໂທ", S.nop, C_MUTED]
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
    txt(x, "ບໍລິສັດ ຢູ່ສະບາຍ ແລນ ແອນ ເຮົ້າສ໌ · ໂຄງການດິນຈັດສັນ", tx, y + 142, rf(23, 400), "#fff", "left", RW - RM - tx);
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
      phone: fmtPhone(it.phone),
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
  const out = [heroBlock(R, logo), tilesBlock(R)];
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
async function renderPng(R, logo) {
  const blocks = reportBlocks(R, logo, true);
  const H = blocks.reduce((a, b) => a + b.h, 0) + 84;
  const c = document.createElement("canvas");
  c.width = RW;
  c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, RW, H);
  let y = 0;
  blocks.forEach((b) => {
    x.save();
    b.draw(x, y);
    x.restore();
    y += b.h;
  });
  x.fillStyle = C_LINE;
  x.fillRect(RM, H - 70, RW - 2 * RM, 2);
  txt(x, "ສ້າງໂດຍລະບົບສະຖິຕິລູກຄ້າ U-SABAI LAND AND HOUSE · " + nowStamp(), RW / 2, H - 30, rf(18, 400), C_MUTED, "center", RW - 2 * RM);
  const blob = await toBlob(c, "image/png");
  return { blob, previews: [URL.createObjectURL(blob)] };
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
  const btn = $(kind === "day" ? fmt === "pdf" ? "#btnDayPdf" : "#btnDayImg" : fmt === "pdf" ? "#btnMonPdf" : "#btnMonImg");
  const label = btn.innerHTML;
  reportBusy = true;
  btn.disabled = true;
  btn.textContent = "ກຳລັງສ້າງ…";
  try {
    await reportFonts();
    const logo = await reportLogo();
    const out = fmt === "pdf" ? await renderPdf(R, logo) : await renderPng(R, logo);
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
  }
  reportBusy = false;
  btn.disabled = false;
  btn.innerHTML = label;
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
$("#btnSaveBanner").onclick = async () => {
  if (!needRecorder()) return;
  try {
    await setDoc(CFG, { banner: $("#ad-banner").value.trim(), by: actor(), at: serverTimestamp() }, { merge: true });
    toast("ບັນທຶກໝາຍເຫດແລ້ວ ✓");
  } catch (e) {
    toast("ບັນທຶກບໍ່ໄດ້: " + e.code);
  }
};
function refreshRecorders() {
  staff = [...recorders.filter((r) => typeof r.name === "string" && r.name).map((r) => ({ ...r, email: r.name, isRecorder: true }))];
  const sel = $("#recorder"), active = staff.filter((s) => s.active !== false && s.email);
  sel.innerHTML = '<option value="">ເລືອກຊື່</option>' + active.map((s) => '<option value="'.concat(esc(s.email), '">').concat(esc(s.name || s.email.split("@")[0]), "</option>")).join("");
  expireRecorder();
  sel.value = selectedRecorder;
  if ($("#recorder-dialog").open) {
    const pick = $("#recorder-pick"), v = pick.value;
    pick.innerHTML = sel.innerHTML;
    pick.value = active.some((s) => s.email === v) ? v : "";
  }
  $("#stafflist").innerHTML = staff.length ? staff.map((s) => '<div class="item"><span class="meta"><span class="nm">'.concat(esc(s.name || s.email.split("@")[0]), '</span><span class="sub">').concat(s.active === false ? "ປິດໃຊ້ງານ" : "ໃຊ້ງານ", "</span></span>").concat(s.isRecorder ? '<button class="btn ghost sm" data-rec="'.concat(esc(s.id), '">').concat(s.active === false ? "ເປີດ" : "ປິດ", "</button>") : "", "</div>")).join("") : '<p class="hint">ຍັງບໍ່ມີຊື່</p>';
  $("#btnAdd").disabled = !connected;
  $("#btnSave").disabled = !connected;
  renderAll();
}
$("#recorder").onchange = () => setRecorder($("#recorder").value);
$("#recorder-confirm").onclick = () => {
  const v = $("#recorder-pick").value;
  if (!v || !staff.some((s) => s.email === v && s.active !== false)) {
    alert("ກະລຸນາເລືອກຊື່ຜູ້ບັນທຶກ");
    return;
  }
  setRecorder(v);
  $("#recorder-dialog").close();
  toast("ເລືອກຊື່ແລ້ວ — ກົດດຳເນີນການອີກຄັ້ງ");
};
$("#recorder-cancel").onclick = () => $("#recorder-dialog").close();
setInterval(expireRecorder, 1e3);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) expireRecorder();
});
window.addEventListener("pageshow", expireRecorder);
window.addEventListener("focus", expireRecorder);
$("#manage-recorders").onclick = () => {
  $("#navAdmin").click();
  $("#ad-name").focus();
};
let recorderWriter=null;
$("#btnMakeStaff").onclick = async () => {
  const nm = $("#ad-name").value.trim();
  if (!connected) return;
  if (!nm || nm.includes("@")) {
    showErr("#adminerr", { message: "ກະລຸນາໃສ່ຊື່" });
    return;
  }
  if (staff.some((s) => (s.name || "").trim().toLowerCase() === nm.toLowerCase())) {
    showErr("#adminerr", { message: "ມີຊື່ນີ້ແລ້ວ" });
    return;
  }
  const b = $("#btnMakeStaff");
  b.disabled = true;
  try {
    if (!/^[^0-9@<>]{2,60}$/.test(nm)) throw new Error("ຊື່ຕ້ອງມີ 2–60 ຕົວອັກສອນ");
    if (!recorderWriter){
      const a=initializeApp(FIREBASE_CONFIG,"ln-reference-recorder");
      const ra=getAuth(a);
      recorderWriter={auth:ra,db:initializeFirestore(a,{localCache:memoryLocalCache()}),ready:setPersistence(ra,inMemoryPersistence)};
    }
    await recorderWriter.ready;
    const session=recorderWriter.auth.currentUser || (await signInAnonymously(recorderWriter.auth)).user;
    if(!session.isAnonymous || !connected) throw new Error("ກະລຸນາເປີດໜ້າໃໝ່");
    await addDoc(collection(recorderWriter.db,"ln_public_recorders"),{name:nm,active:true});
    $("#ad-name").value = "";
    $("#adminerr").classList.remove("on");
    refreshRecorders();
    toast("ເພີ່ມຊື່ແລ້ວ");
  } catch (e) {
    showErr("#adminerr", e);
  } finally {
    b.disabled = false;
  }
};
$("#stafflist").onclick = async (e) => {
  const b = e.target.closest("[data-rec]");
  if (!b || !needRecorder()) return;
  const r = recorders.find((x) => x.id === b.dataset.rec);
  if (!r) return;
  if (!confirm("ປ່ຽນສະຖານະຜູ້ບັນທຶກ?")) return;
  try {
    await updateDoc(doc(RECORDERS, r.id), { active: r.active === false });
  } catch (e2) {
    toast(writeErr(e2));
  }
};
let official=[], pendingRecords=[], pendingUnsub=null, authCycle=0;
const params=new URLSearchParams(location.search);
function paintRecords(){
  items=reconcilePrivate(official,pendingRecords,timeline,id=>recorders.find(x=>x.id===id)?.name||"");
  renderAll();
}
function clearPrivate(){
  connected=false;
  $("#app").classList.add("hide");$("#gate").classList.add("on");
  [unsub,unsubCfg,unsubRecorders,pendingUnsub].forEach(f=>{if(f)f();});
  unsub=unsubCfg=unsubRecorders=pendingUnsub=null;official=[];pendingRecords=[];items=[];recorders=[];
  closeSheet();editId=null;
  closeEx();clearExport();$("#exImg").removeAttribute("src");$("#exText").value="";
  if($("#report-text-dialog").open) $("#report-text-dialog").close();
  $("#report-text-value").value="";
  for(const el of document.querySelectorAll("#editForm input, #editForm textarea")){if(el.type!=="checkbox")el.value="";}
  for(const id of ["list","d-list","custlist","todaylist","roBox","e-hist","a-dup"]){
    const el=document.getElementById(id);if(el)el.replaceChildren();
  }
}
onAuthStateChanged(auth,(user)=>{
  const cycle=++authCycle;
  clearPrivate();
  if(!user || user.isAnonymous || !MANAGERS.some(x=>x.toLowerCase()===user.email?.toLowerCase())){
    const guest=new URL("./",location.href);
    guest.searchParams.set("view","public");
    guest.searchParams.set("tab",params.get("tab")==="list"?"list":"sum");
    location.replace(guest.href);
    return;
  }
  const ready=new Set();
  const mark=k=>{
    ready.add(k);
    if(ready.size===4&&!connected){
      connected=true;showApp();refreshRecorders();
      if(params.get("tab")==="list") $("#nav").querySelector('[data-v="list"]')?.click();
    }
  };
  const guardedError=e=>{if(cycle===authCycle){++authCycle;clearPrivate();connectionError(e);}};
  const valid=snap=>cycle===authCycle&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
  const rows=snap=>snap.docs.map(x=>({...x.data(),id:x.id}));
  unsub=onSnapshot(COL,{includeMetadataChanges:true},snap=>{
    if(!valid(snap))return;
    official=rows(snap);paintRecords();mark("customers");
  },guardedError);
  pendingUnsub=onSnapshot(query(collection(db,"ln_intake"),where("status","==","pending")),{includeMetadataChanges:true},snap=>{
    if(!valid(snap))return;
    pendingRecords=rows(snap);paintRecords();mark("pending");
  },guardedError);
  unsubRecorders=onSnapshot(RECORDERS,{includeMetadataChanges:true},snap=>{
    if(!valid(snap))return;
    recorders=rows(snap);refreshRecorders();paintRecords();mark("recorders");
  },guardedError);
  unsubCfg = onSnapshot(CFG, {includeMetadataChanges:true}, (d) => {
    if (cycle!==authCycle || d.metadata.fromCache || d.metadata.hasPendingWrites) return;
    const c = d.data() || {};
    const t = c.banner || "";
    $("#banner").textContent = t;
    $("#banner").classList.toggle("hide", !t);
    setTimeout(syncHeaderHeight, 60);
    if (document.activeElement !== $("#ad-banner")) $("#ad-banner").value = t;
    const uniq = (a) => [...new Set(a.filter((x) => typeof x === "string" && x.trim()))];
    cfgHas = { statusList: Array.isArray(c.statusList), sources: Array.isArray(c.sources), projects: Array.isArray(c.projects) };
    PROJECTS = cfgHas.projects ? uniq(c.projects) : [];
    STATUS_LIST = cfgHas.statusList ? uniq(c.statusList) : uniq([BUILTIN.open, BUILTIN.sold, ...Array.isArray(c.statuses) ? c.statuses : []]);
    if (!STATUS_LIST.length) {
      STATUS_LIST = [BUILTIN.open, BUILTIN.sold];
      cfgHas.statusList = false;
    }
    SOURCES = cfgHas.sources ? uniq(c.sources) : [...DEFAULT_SOURCES];
    afterListChange();
    mark("config");
  }, guardedError);
});
