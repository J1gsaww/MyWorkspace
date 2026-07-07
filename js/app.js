import {
  collection, doc, getDocs, getDoc, setDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

/* ============================================================
   FIRESTORE — generic "whole collection" load/save helpers.
   Each domain (expenses, orders, products, board cards) keeps its
   existing in-memory array + the exact same load/save function
   names as before; only the body of those functions changed to
   talk to Firestore instead of localStorage. Nothing else in this
   file needed to change.

   Design choice: this loads once on page load and saves the whole
   list on every mutation (matching the app's original localStorage
   pattern) rather than using live onSnapshot listeners. That means
   changes made in another tab/device won't appear until a refresh —
   a deliberate simplification for a small-team tool, not a full
   real-time sync system. Say the word if that's not good enough.
   ============================================================ */
function fsDb(){ return window.firebaseDb; }

/* ============================================================
   SAVE-BUTTON GUARD — Firestore writes take a real network round
   trip (unlike the old instant localStorage saves), so without this
   a double-click (or an impatient re-click while waiting) fires the
   save function twice and creates duplicate records. This disables
   the button + shows a loading label for the duration of the save.
   ============================================================ */
async function withButtonLoading(button, loadingText, fn){
  if(button.disabled) return; // already saving — ignore extra clicks
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = loadingText;
  try{
    await fn();
  }finally{
    button.disabled = false;
    button.textContent = originalText;
  }
}

/* ============================================================
   GLOBAL ERROR BADGE — surfaces real error messages (like the
   error count in DevTools Console) instead of making people open
   F12 to see what actually went wrong.
   ============================================================ */
let errorLog = [];
function logAppError(label, err){
  console.error(label, err);
  const detail = err && err.message ? err.message : String(err || '');
  errorLog.unshift({ label, detail, time: new Date() });
  if(errorLog.length > 20) errorLog.length = 20;
  renderErrorBadge();
}
function renderErrorBadge(){
  const badge = document.getElementById('errorBadge');
  const countEl = document.getElementById('errorBadgeCount');
  if(!badge) return;
  if(errorLog.length === 0){ badge.style.display = 'none'; return; }
  badge.style.display = 'flex';
  countEl.textContent = errorLog.length;
  const list = document.getElementById('errorBadgeList');
  list.innerHTML = errorLog.map(e=>`
    <div class="error-badge-item">
      <div class="error-badge-time">${e.time.toLocaleTimeString('th-TH')}</div>
      <div>${escapeHtml(e.label)}</div>
      <div class="error-badge-msg">${escapeHtml(e.detail)}</div>
    </div>
  `).join('');
}

// DOMContentLoaded fires regardless of login state, but Firestore reads/writes should only
// run after Firebase confirms an authenticated user (both because Security Rules will reject
// unauthenticated requests, and because there's no point loading data for a screen the user
// can't see yet behind the login gate). Every DOMContentLoaded block below that touches
// Firestore starts by awaiting this.
let _authReadyResolve;
const authReadyPromise = new Promise(res => { _authReadyResolve = res; });
window.addEventListener('app-authenticated', () => _authReadyResolve(), { once:true });

let _boardsReadyResolve;
const boardsReadyPromise = new Promise(res => { _boardsReadyResolve = res; });


async function fsLoadCollection(name){
  const snap = await getDocs(collection(fsDb(), name));
  return snap.docs.map(d => d.data());
}

async function fsSaveCollection(name, list, idField='id'){
  const db = fsDb();
  const snap = await getDocs(collection(db, name));
  const existingIds = new Set(snap.docs.map(d => d.id));
  const newIds = new Set(list.map(item => String(item[idField])));
  const batch = writeBatch(db);
  list.forEach(item=>{
    batch.set(doc(db, name, String(item[idField])), item);
  });
  existingIds.forEach(id=>{
    if(!newIds.has(id)) batch.delete(doc(db, name, id));
  });
  await batch.commit();
}

const TAGS = ["Instrument","Fix Cost","Production Cost","Convenience","Future usage","Waste"];
const TAG_COLOR = {
  "Instrument":"var(--tag-instrument)",
  "Fix Cost":"var(--tag-fixcost)",
  "Production Cost":"var(--tag-production)",
  "Convenience":"var(--tag-convenience)",
  "Future usage":"var(--tag-future)",
  "Waste":"var(--tag-waste)"
};
const THAI_MONTHS = ["","ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."];

const MIGRATE_DATA = [{"date": "2026-05-08", "details": "Elegoo Printer & Cleanner", "tag": "Instrument", "costPerPiece": 23690, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Sync Innovation", "note": ""}, {"date": "2026-05-08", "details": "Elegoo Resin - Red Cray", "tag": "Production Cost", "costPerPiece": 790, "amount": 2, "shippingFee": 0, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-10", "details": "Gel Nail Dryer", "tag": "Instrument", "costPerPiece": 178, "amount": 1, "shippingFee": 82, "discount": -100, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-11", "details": "IPA Alcohol 500ml", "tag": "Fix Cost", "costPerPiece": 725, "amount": 1, "shippingFee": 52, "discount": -125, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-11", "details": "Beaker", "tag": "Convenience", "costPerPiece": 48, "amount": 1, "shippingFee": 29, "discount": -3, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-11", "details": "UV Torch", "tag": "Instrument", "costPerPiece": 159, "amount": 1, "shippingFee": 29, "discount": -16, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-11", "details": "Eproxy Glue", "tag": "Future usage", "costPerPiece": 108, "amount": 2, "shippingFee": 32, "discount": -22, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-11", "details": "Nail Brush", "tag": "Instrument", "costPerPiece": 99, "amount": 1, "shippingFee": 29, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-11", "details": "Keycap Cherry Mold Set", "tag": "Waste", "costPerPiece": 690, "amount": 1, "shippingFee": 0, "discount": -70, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-12", "details": "Silicone Spray", "tag": "Fix Cost", "costPerPiece": 160, "amount": 1, "shippingFee": 29, "discount": -17, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-12", "details": "Primer Spray", "tag": "Waste", "costPerPiece": 510, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-12", "details": "Sculpting Equipment", "tag": "Convenience", "costPerPiece": 159, "amount": 1, "shippingFee": 29, "discount": -16, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-13", "details": "Foggy", "tag": "Instrument", "costPerPiece": 19, "amount": 5, "shippingFee": 29, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-13", "details": "Tray", "tag": "Convenience", "costPerPiece": 185, "amount": 1, "shippingFee": 35, "discount": -5, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-13", "details": "Funnel", "tag": "Instrument", "costPerPiece": 86, "amount": 1, "shippingFee": 29, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-13", "details": "Silicone", "tag": "Fix Cost", "costPerPiece": 350, "amount": 1, "shippingFee": 48, "discount": -35, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-14", "details": "IPA Alcohol 500ml", "tag": "Fix Cost", "costPerPiece": 595, "amount": 2, "shippingFee": 52, "discount": -171, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-15", "details": "Cutting Pliers", "tag": "Instrument", "costPerPiece": 105, "amount": 1, "shippingFee": 112, "discount": -60, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-15", "details": "Black Rubber Gloves", "tag": "Waste", "costPerPiece": 79, "amount": 1, "shippingFee": 29, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-16", "details": "Acrylic Plate", "tag": "Waste", "costPerPiece": 109, "amount": 3, "shippingFee": 82, "discount": -137, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-16", "details": "UV Resin 60g", "tag": "Fix Cost", "costPerPiece": 129, "amount": 2, "shippingFee": 112, "discount": -129, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-17", "details": "Cutting Pliers", "tag": "Instrument", "costPerPiece": 170, "amount": 1, "shippingFee": 29, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-19", "details": "UV Resin 100g", "tag": "Fix Cost", "costPerPiece": 125, "amount": 2, "shippingFee": 23, "discount": -26, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-22", "details": "Keycap Switch", "tag": "Production Cost", "costPerPiece": 40, "amount": 6, "shippingFee": 29, "discount": -24, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-27", "details": "Waccum Resin", "tag": "Waste", "costPerPiece": 5100, "amount": 1, "shippingFee": 62, "discount": -300, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-27", "details": "Tweezaers", "tag": "Instrument", "costPerPiece": 180, "amount": 1, "shippingFee": 29, "discount": -60, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-28", "details": "Digital Scale", "tag": "Instrument", "costPerPiece": 167, "amount": 1, "shippingFee": 29, "discount": -46, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-28", "details": "Sand Paper Set", "tag": "Fix Cost", "costPerPiece": 224, "amount": 1, "shippingFee": 0, "discount": -39, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-29", "details": "Modeling Clay", "tag": "Convenience", "costPerPiece": 49, "amount": 2, "shippingFee": 48, "discount": -54, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-05-29", "details": "Syling", "tag": "Fix Cost", "costPerPiece": 66, "amount": 1, "shippingFee": 35, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-03", "details": "Beaker Set", "tag": "Future usage", "costPerPiece": 954, "amount": 1, "shippingFee": 42, "discount": -680, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-06", "details": "Apron", "tag": "Convenience", "costPerPiece": 73, "amount": 1, "shippingFee": 35, "discount": -6, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-07", "details": "Syling Box Set - 50 ps", "tag": "Fix Cost", "costPerPiece": 365, "amount": 2, "shippingFee": 0, "discount": -147, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-07", "details": "Medical Mask Box", "tag": "Fix Cost", "costPerPiece": 104, "amount": 3, "shippingFee": 0, "discount": -61, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-08", "details": "Silicone", "tag": "Fix Cost", "costPerPiece": 350, "amount": 2, "shippingFee": 0, "discount": -141, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-10", "details": "Silica Gel", "tag": "Future usage", "costPerPiece": 272, "amount": 1, "shippingFee": 42, "discount": -59, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-10", "details": "Plastic Box", "tag": "Instrument", "costPerPiece": 44, "amount": 3, "shippingFee": 29, "discount": -22, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-10", "details": "Dried Flower Set", "tag": "Production Cost", "costPerPiece": 95, "amount": 5, "shippingFee": 35, "discount": -95, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-10", "details": "Dried Flower Set", "tag": "Production Cost", "costPerPiece": 140, "amount": 2, "shippingFee": 12, "discount": -74, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-10", "details": "Dried Flower Set", "tag": "Production Cost", "costPerPiece": 53, "amount": 4, "shippingFee": 11, "discount": -53, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-15", "details": "Elegoo Resin - Grey", "tag": "Production Cost", "costPerPiece": 790, "amount": 3, "shippingFee": 0, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-15", "details": "Elegoo Resin - Grey", "tag": "Production Cost", "costPerPiece": 790, "amount": 5, "shippingFee": 0, "discount": 0, "purchaseFrom": "Sync Innovation", "note": ""}, {"date": "2026-06-15", "details": "Resin Filter", "tag": "Production Cost", "costPerPiece": 50, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Sync Innovation", "note": ""}, {"date": "2026-06-15", "details": "Pressure Pot", "tag": "Instrument", "costPerPiece": 5000, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Resin Art", "note": ""}, {"date": "2026-06-15", "details": "Eproxy Resin", "tag": "Production Cost", "costPerPiece": 300, "amount": 2, "shippingFee": 0, "discount": 0, "purchaseFrom": "Resin Art", "note": ""}, {"date": "2026-06-15", "details": "Lighting Set", "tag": "Instrument", "costPerPiece": 2500, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Klong Tom", "note": ""}, {"date": "2026-06-15", "details": "Grind Stone", "tag": "Instrument", "costPerPiece": 300, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Klong Tom", "note": ""}, {"date": "2026-06-15", "details": "Glove", "tag": "Fix Cost", "costPerPiece": 200, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Resin Art", "note": ""}, {"date": "2026-06-17", "details": "Foam Cutter", "tag": "Future usage", "costPerPiece": 155, "amount": 1, "shippingFee": 29, "discount": -18, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-17", "details": "Goods Package", "tag": "Production Cost", "costPerPiece": 13, "amount": 100, "shippingFee": 100, "discount": -156, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-18", "details": "Grinder", "tag": "Instrument", "costPerPiece": 362, "amount": 1, "shippingFee": 35, "discount": -2, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-19", "details": "Polishing Cream", "tag": "Waste", "costPerPiece": 59, "amount": 5, "shippingFee": 35, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-19", "details": "Shock Absorbing Foam 30*50", "tag": "Production Cost", "costPerPiece": 75, "amount": 4, "shippingFee": 115, "discount": -31, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-22", "details": "Modeling Brush", "tag": "Instrument", "costPerPiece": 549, "amount": 1, "shippingFee": 35, "discount": -66, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-22", "details": "Grinder", "tag": "Instrument", "costPerPiece": 196, "amount": 1, "shippingFee": 112, "discount": -19, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-22", "details": "Turntable", "tag": "Instrument", "costPerPiece": 96, "amount": 1, "shippingFee": 63, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-22", "details": "Airbrush", "tag": "Instrument", "costPerPiece": 299, "amount": 1, "shippingFee": 112, "discount": -3, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-25", "details": "IPA Alcohol 500ml", "tag": "Fix Cost", "costPerPiece": 547, "amount": 3, "shippingFee": 0, "discount": -433, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-06-25", "details": "Dryer", "tag": "Instrument", "costPerPiece": 459, "amount": 1, "shippingFee": 63, "discount": -69, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-07-01", "details": "Magniftying Glass + Light", "tag": "Instrument", "costPerPiece": 309, "amount": 1, "shippingFee": 0, "discount": -57, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-07-02", "details": "Desk Set", "tag": "Convenience", "costPerPiece": 1205, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-07-02", "details": "Vellojo Color White", "tag": "Production Cost", "costPerPiece": 115, "amount": 5, "shippingFee": 35, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-07-04", "details": "New Ari Brush", "tag": "Instrument", "costPerPiece": 580, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Shopee", "note": ""}, {"date": "2026-07-04", "details": "Keyboard - Showing", "tag": "Instrument", "costPerPiece": 1350, "amount": 1, "shippingFee": 0, "discount": 0, "purchaseFrom": "Klong Tom", "note": ""}];

let expenses = [];
let filters = { from:"", to:"", tag:"all" };

/* ============================================================
   GENERIC PAGINATION (20 rows/page) — used by Expenses, Orders,
   Products, and the Content Planner / Workflow List views.
   ============================================================ */
const PAGE_SIZE = 20;

function paginate(list, page, perPage = PAGE_SIZE){
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  const clampedPage = Math.min(Math.max(1, page), totalPages);
  const start = (clampedPage - 1) * perPage;
  return { items: list.slice(start, start + perPage), page: clampedPage, totalPages };
}

function scrollMainToTop(){
  const main = document.querySelector('.main');
  if(main) main.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderPaginationControls(containerIds, page, totalPages, onPageChange){
  const ids = Array.isArray(containerIds) ? containerIds : [containerIds];
  ids.forEach(id=>{
    const el = document.getElementById(id);
    if(!el) return;
    if(totalPages <= 1){ el.innerHTML = ''; return; }
    el.innerHTML = `
      <button class="btn btn-ghost pg-prev" ${page<=1?'disabled':''}>← ก่อนหน้า</button>
      <span class="pg-info">หน้า ${page} / ${totalPages}</span>
      <button class="btn btn-ghost pg-next" ${page>=totalPages?'disabled':''}>ถัดไป →</button>
    `;
    el.querySelector('.pg-prev').addEventListener('click', ()=>{ onPageChange(page - 1); scrollMainToTop(); });
    el.querySelector('.pg-next').addEventListener('click', ()=>{ onPageChange(page + 1); scrollMainToTop(); });
  });
}

let expensePage = 1;
let orderPage = 1;
let productPage = 1;
let editingId = null;
let editingOriginalDate = null;

function fmt(n){
  n = Math.round((n + Number.EPSILON) * 100) / 100;
  return n.toLocaleString('en-US', {minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits:2});
}
function computeRow(r){
  const sumItemsCost = r.costPerPiece * r.amount;
  const net = sumItemsCost + r.shippingFee + r.discount;
  return { ...r, sumItemsCost, net };
}
function uid(){ return 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

const TAG_LETTER = {
  "Instrument":"I","Fix Cost":"F","Production Cost":"P","Convenience":"C","Future usage":"U","Waste":"W"
};
function generateExpenseId(dateStr, tag, excludeId){
  const [y,m,d] = dateStr.split('-').map(Number);
  const code = dateHashCode(d, m, y);
  const letter = TAG_LETTER[tag] || 'X';
  const countSameDate = expenses.filter(e=> e.date === dateStr && e.id !== excludeId).length;
  const seq = String(countSameDate).padStart(3, '0');
  return `CSA-${code}-${letter}${seq}`;
}
function migrateExpenseFields(list){
  const seenPerDate = {};
  list.sort((a,b)=> a.date.localeCompare(b.date)).forEach(e=>{
    if(!e.expenseId){
      const count = seenPerDate[e.date] || 0;
      const [y,m,d] = e.date.split('-').map(Number);
      const letter = TAG_LETTER[e.tag] || 'X';
      e.expenseId = `CSA-${dateHashCode(d,m,y)}-${letter}${String(count).padStart(3,'0')}`;
      seenPerDate[e.date] = count + 1;
    }else{
      seenPerDate[e.date] = (seenPerDate[e.date]||0) + 1;
    }
  });
}

const STORAGE_KEY = 'artisancrab_expenses_v1';

async function loadExpenses(){
  try{
    const list = await fsLoadCollection(STORAGE_KEY);
    if(list.length > 0){
      migrateExpenseFields(list);
      return list;
    }
    // Empty in Firestore — seed once from the original Excel-migrated dataset.
    const migrated = MIGRATE_DATA.map(d => computeRow({ id: uid(), ...d }));
    migrateExpenseFields(migrated);
    await saveExpenses(migrated);
    return migrated;
  }catch(err){
    logAppError('โหลดข้อมูลรายจ่ายจาก Firebase ไม่สำเร็จ', err);
    alert('โหลดข้อมูลรายจ่ายจาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ');
    return [];
  }
}
async function saveExpenses(list){
  try{
    await fsSaveCollection(STORAGE_KEY, list);
  }catch(e){
    logAppError('บันทึกรายจ่ายไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}

function populateTagSelects(){
  const filterTag = document.getElementById('filterTag');
  const fTag = document.getElementById('fTag');
  TAGS.forEach(t=>{
    const o1 = document.createElement('option'); o1.value=t; o1.textContent=t; filterTag.appendChild(o1);
    const o2 = document.createElement('option'); o2.value=t; o2.textContent=t; fTag.appendChild(o2);
  });
}

function populatePurchaseFromList(){
  const list = document.getElementById('purchaseFromList');
  list.innerHTML = '';
  const set = new Set(expenses.map(e=>e.purchaseFrom).filter(Boolean));
  ['Shopee','Sync Innovation','Resin Art','Klong Tom'].forEach(s=>set.add(s));
  [...set].forEach(s=>{
    const o = document.createElement('option'); o.value = s; list.appendChild(o);
  });
}

function getFiltered(){
  return expenses.filter(e=>{
    if(filters.from && e.date < filters.from) return false;
    if(filters.to && e.date > filters.to) return false;
    if(filters.tag !== 'all' && e.tag !== filters.tag) return false;
    return true;
  }).sort((a,b)=> b.date.localeCompare(a.date));
}

function renderExpenseTable(){
  const list = getFiltered();
  const tbody = document.getElementById('expenseTbody');
  const empty = document.getElementById('expenseEmpty');
  const table = document.getElementById('expenseTable');
  if(list.length === 0){
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    document.getElementById('expensePaginationTop').innerHTML = '';
    document.getElementById('expensePagination').innerHTML = '';
  }else{
    table.style.display = '';
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(list, expensePage);
    expensePage = page;
    tbody.innerHTML = pageItems.map(r=>{
      const d = new Date(r.date+'T00:00:00');
      const dateLabel = isNaN(d) ? r.date : (d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1]+' '+d.getFullYear());
      return `<tr data-id="${r.id}">
        <td style="font-weight:700; color:var(--c-magenta); white-space:nowrap;">${escapeHtml(r.expenseId||'-')}</td>
        <td>${dateLabel}</td>
        <td>${escapeHtml(r.details)}</td>
        <td><span class="pill" style="background:${TAG_COLOR[r.tag]||'#999'}">${r.tag}</span></td>
        <td class="num">${fmt(r.costPerPiece)}</td>
        <td class="num">${fmt(r.amount)}</td>
        <td class="num">${fmt(r.sumItemsCost)}</td>
        <td class="num">${fmt(r.shippingFee)}</td>
        <td class="num ${r.discount<0?'neg':''}">${fmt(r.discount)}</td>
        <td class="num" style="font-weight:700;">${fmt(r.net)}</td>
        <td>${escapeHtml(r.purchaseFrom||'-')}</td>
        <td>${escapeHtml(r.note||'-')}</td>
        <td style="white-space:nowrap;">
          <button class="btn-icon edit-btn" title="แก้ไข">✏️</button>
          <button class="btn-icon del-btn" title="ลบ">🗑️</button>
        </td>
      </tr>`;
    }).join('');
    renderPaginationControls(['expensePaginationTop','expensePagination'], page, totalPages, (p)=>{ expensePage = p; renderExpenseTable(); });
  }
  document.getElementById('rowCount').textContent = list.length;
  document.getElementById('footTotal').textContent = fmt(list.reduce((s,r)=>s+r.net,0));
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function getMonthKey(dateStr){ return dateStr ? dateStr.slice(0,7) : ''; }

function populateSummaryMonths(){
  const sel = document.getElementById('summaryMonth');
  const months = [...new Set(expenses.map(e=>getMonthKey(e.date)))].filter(Boolean).sort().reverse();
  sel.innerHTML = '<option value="all">ทั้งหมด (All time)</option>' +
    months.map(m=>{
      const [y,mo] = m.split('-');
      return `<option value="${m}">${THAI_MONTHS[parseInt(mo,10)]} ${y}</option>`;
    }).join('');
}

function getSummaryList(){
  const monthVal = document.getElementById('summaryMonth').value;
  if(monthVal === 'all' || !monthVal) return expenses;
  return expenses.filter(e=>getMonthKey(e.date) === monthVal);
}

function renderSummary(){
  const list = getSummaryList();
  const totals = {};
  TAGS.forEach(t=>totals[t]=0);
  list.forEach(e=>{ totals[e.tag] = (totals[e.tag]||0) + e.net; });
  const grand = Object.values(totals).reduce((a,b)=>a+b,0);

  const tbody = document.getElementById('summaryTbody');
  tbody.innerHTML = TAGS.map(t=>{
    const pct = grand !== 0 ? (totals[t]/grand*100) : 0;
    return `<tr>
      <td><span class="pill" style="background:${TAG_COLOR[t]}">${t}</span></td>
      <td class="num">${fmt(totals[t])}</td>
      <td class="num">${pct.toFixed(1)}%</td>
    </tr>`;
  }).join('');
  document.getElementById('summaryTotal').textContent = fmt(grand);

  const cardsEl = document.getElementById('summaryCards');
  const count = list.length;
  const avg = count ? grand/count : 0;
  cardsEl.innerHTML = `
    <div class="stat-card"><div class="label">รวมรายจ่าย (สุทธิ)</div><div class="value">${fmt(grand)} ฿</div></div>
    <div class="stat-card"><div class="label">จำนวนรายการ</div><div class="value">${count}</div></div>
    <div class="stat-card"><div class="label">เฉลี่ยต่อรายการ</div><div class="value">${fmt(avg)} ฿</div></div>
  `;
}

function openModal(row){
  editingId = row ? row.id : null;
  editingOriginalDate = row ? row.date : null;
  document.getElementById('modalTitle').textContent = row ? 'แก้ไขรายการรายจ่าย' : 'เพิ่มรายการรายจ่าย';
  document.getElementById('fId').value = row ? row.id : '';
  document.getElementById('fDetails').value = row ? row.details : '';
  document.getElementById('fDate').value = row ? row.date : new Date().toISOString().slice(0,10);
  document.getElementById('fTag').value = row ? row.tag : TAGS[0];
  document.getElementById('fCostPerPiece').value = row ? row.costPerPiece : 0;
  document.getElementById('fAmount').value = row ? row.amount : 1;
  document.getElementById('fShipping').value = row ? row.shippingFee : 0;
  document.getElementById('fDiscount').value = row ? Math.abs(row.discount) : 0;
  document.getElementById('fPurchaseFrom').value = row ? (row.purchaseFrom||'') : '';
  document.getElementById('fNote').value = row ? (row.note||'') : '';
  populatePurchaseFromList();
  updatePreview();
  updateExpenseIdPreview();
  document.getElementById('modalOverlay').classList.add('show');
}
function closeModal(){
  document.getElementById('modalOverlay').classList.remove('show');
}
function updateExpenseIdPreview(){
  const date = document.getElementById('fDate').value;
  const tag = document.getElementById('fTag').value;
  const preview = document.getElementById('fIdPreview');
  if(!date){ preview.textContent = '-'; return; }
  if(editingId && date === editingOriginalDate){
    const row = expenses.find(e=>e.id===editingId);
    preview.textContent = row ? row.expenseId : '-';
  }else{
    preview.textContent = generateExpenseId(date, tag, editingId);
  }
}
function updatePreview(){
  const cpp = parseFloat(document.getElementById('fCostPerPiece').value)||0;
  const amt = parseFloat(document.getElementById('fAmount').value)||0;
  const ship = parseFloat(document.getElementById('fShipping').value)||0;
  const disc = -Math.abs(parseFloat(document.getElementById('fDiscount').value)||0);
  const sum = cpp*amt;
  const net = sum+ship+disc;
  document.getElementById('previewSum').textContent = fmt(sum);
  document.getElementById('previewNet').textContent = fmt(net);
}

async function saveModal(){
  const details = document.getElementById('fDetails').value.trim();
  const date = document.getElementById('fDate').value;
  const tag = document.getElementById('fTag').value;
  const costPerPiece = parseFloat(document.getElementById('fCostPerPiece').value)||0;
  const amount = parseFloat(document.getElementById('fAmount').value)||0;
  const shippingFee = parseFloat(document.getElementById('fShipping').value)||0;
  const discount = -Math.abs(parseFloat(document.getElementById('fDiscount').value)||0);
  const purchaseFrom = document.getElementById('fPurchaseFrom').value.trim();
  const note = document.getElementById('fNote').value.trim();

  if(!details){ alert('กรุณากรอกรายละเอียดรายการ'); return; }
  if(!date){ alert('กรุณาเลือกวันที่'); return; }
  if(amount <= 0){ alert('จำนวนต้องมากกว่า 0'); return; }

  const rowData = computeRow({
    id: editingId || uid(),
    date, details, tag, costPerPiece, amount, shippingFee, discount, purchaseFrom, note
  });
  if(editingId && date === editingOriginalDate){
    const existing = expenses.find(e=>e.id===editingId);
    rowData.expenseId = existing ? existing.expenseId : generateExpenseId(date, tag, editingId);
  }else{
    rowData.expenseId = generateExpenseId(date, tag, editingId);
  }

  if(editingId){
    expenses = expenses.map(e=> e.id === editingId ? rowData : e);
  }else{
    expenses.push(rowData);
  }
  await saveExpenses(expenses);
  closeModal();
  refreshAll();
}

async function deleteExpense(id){
  if(!confirm('ลบรายการนี้ใช่ไหมคะ?')) return;
  expenses = expenses.filter(e=>e.id !== id);
  await saveExpenses(expenses);
  refreshAll();
}

function refreshAll(){
  renderExpenseTable();
  populateSummaryMonths();
  renderSummary();
}

function switchTab(tab){
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  document.getElementById('tab-expense').style.display = tab==='expense' ? 'block':'none';
  document.getElementById('tab-summary').style.display = tab==='summary' ? 'block':'none';
  document.getElementById('tab-revenue').style.display = tab==='revenue' ? 'block':'none';
  document.getElementById('tab-orderstatus').style.display = tab==='orderstatus' ? 'block':'none';
  document.getElementById('tab-invoicestatus').style.display = tab==='invoicestatus' ? 'block':'none';
  document.getElementById('tab-products').style.display = tab==='products' ? 'block':'none';
  if(tab==='summary') renderSummary();
  if(tab==='revenue') renderOrdersTable();
  if(tab==='orderstatus') renderOrderKanban('orderStatus', ORDER_STATUSES, 'orderstatus-kanban');
  if(tab==='invoicestatus') renderOrderKanban('invoiceStatus', INVOICE_STATUSES, 'invoicestatus-kanban');
  if(tab==='products'){ unlockedState.products = false; refreshGate('products', onProductsUnlock); }
}

function exportExcel(){
  const list = getSummaryList();
  const totals = {};
  TAGS.forEach(t=>totals[t]=0);
  list.forEach(e=>{ totals[e.tag] = (totals[e.tag]||0) + e.net; });
  const grand = Object.values(totals).reduce((a,b)=>a+b,0);
  const monthLabel = document.getElementById('summaryMonth').selectedOptions[0].textContent;

  const summaryRows = [["Tag","Net Total"], ...TAGS.map(t=>[t, totals[t]]), ["Sum", grand]];
  const detailRows = [["Date","Details","Tag","Cost Per Piece","Amount","Sum Items Cost","Shipping Fee","Discount","Net","Purchase From","Note"]]
    .concat(list.sort((a,b)=>a.date.localeCompare(b.date)).map(r=>[r.date,r.details,r.tag,r.costPerPiece,r.amount,r.sumItemsCost,r.shippingFee,r.discount,r.net,r.purchaseFrom,r.note]));

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet(summaryRows);
  const ws2 = XLSX.utils.aoa_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, ws1, "Cost Summary");
  XLSX.utils.book_append_sheet(wb, ws2, "Detail");
  XLSX.writeFile(wb, `ArtisanCrab_CostSummary_${monthLabel.replace(/\s+/g,'_')}.xlsx`);
}

function exportPdf(){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const list = getSummaryList();
  const totals = {};
  TAGS.forEach(t=>totals[t]=0);
  list.forEach(e=>{ totals[e.tag] = (totals[e.tag]||0) + e.net; });
  const grand = Object.values(totals).reduce((a,b)=>a+b,0);
  const monthLabel = document.getElementById('summaryMonth').selectedOptions[0].textContent;

  doc.setFontSize(16);
  doc.text("Artisan Crab - Monthly Cost Summary", 14, 18);
  doc.setFontSize(10);
  doc.setTextColor(120);
  doc.text(`Period: ${monthLabel}  |  Generated: ${new Date().toLocaleDateString('en-GB')}`, 14, 25);

  doc.autoTable({
    startY: 32,
    head: [["Tag", "Net Total (THB)"]],
    body: TAGS.map(t=>[t, fmt(totals[t])]),
    foot: [["Sum", fmt(grand)]],
    theme: 'grid',
    headStyles: { fillColor: [251,117,98] },
    footStyles: { fillColor: [39,39,39], textColor:255, fontStyle:'bold' },
  });

  doc.save(`ArtisanCrab_CostSummary_${monthLabel.replace(/\s+/g,'_')}.pdf`);
}

function initFilterListeners(){
  document.getElementById('filterFrom').addEventListener('change', e=>{ filters.from = e.target.value; expensePage = 1; renderExpenseTable(); });
  document.getElementById('filterTo').addEventListener('change', e=>{ filters.to = e.target.value; expensePage = 1; renderExpenseTable(); });
  document.getElementById('filterTag').addEventListener('change', e=>{ filters.tag = e.target.value; expensePage = 1; renderExpenseTable(); });
  document.getElementById('btnClearFilter').addEventListener('click', ()=>{
    filters = { from:"", to:"", tag:"all" };
    document.getElementById('filterFrom').value = '';
    document.getElementById('filterTo').value = '';
    document.getElementById('filterTag').value = 'all';
    expensePage = 1;
    renderExpenseTable();
  });
}

document.addEventListener('DOMContentLoaded', async ()=>{
  await authReadyPromise;
  populateTagSelects();
  expenses = await loadExpenses();
  refreshAll();
  initFilterListeners();

  document.querySelectorAll('.tab-btn').forEach(b=>{
    b.addEventListener('click', ()=> switchTab(b.dataset.tab));
  });

  document.getElementById('btnAddExpense').addEventListener('click', ()=> openModal(null));
  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('btnCancel').addEventListener('click', closeModal);
  document.getElementById('btnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveModal));
  document.getElementById('modalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='modalOverlay') closeModal(); });

  ['fCostPerPiece','fAmount','fShipping','fDiscount'].forEach(id=>{
    document.getElementById(id).addEventListener('input', updatePreview);
  });
  document.getElementById('fDate').addEventListener('change', updateExpenseIdPreview);
  document.getElementById('fTag').addEventListener('change', updateExpenseIdPreview);

  document.getElementById('expenseTbody').addEventListener('click', (e)=>{
    const tr = e.target.closest('tr');
    if(!tr) return;
    const id = tr.dataset.id;
    if(e.target.classList.contains('edit-btn')){
      const row = expenses.find(x=>x.id===id);
      openModal(row);
    }else if(e.target.classList.contains('del-btn')){
      deleteExpense(id);
    }
  });

  document.getElementById('summaryMonth').addEventListener('change', renderSummary);
  document.getElementById('btnExportExcel').addEventListener('click', exportExcel);
  document.getElementById('btnExportPdf').addEventListener('click', exportPdf);
});

/* ============================================================
   CONTENT PLANNER + WORKFLOW (Kanban + Calendar)
   ============================================================ */
const BOARDS = {
  content: {
    key: 'content',
    storageKey: 'artisancrab_content_cards_v1',
    statuses: ["Idea","Voting","In Production","Editing","Ready to Post","Scheduled","Posted"],
    terminal: ["Posted"],
    completeStatus: "Posted",
    excludeDueDateStatuses: [],
    colors: {
      "Idea":"#9B8B78","Voting":"#FDBD31","In Production":"#FB7562","Editing":"#C97B4E",
      "Ready to Post":"#E0A100","Scheduled":"#7C6A55","Posted":"#6B8F71"
    },
    cards: [], calDate: new Date(), listFilters: { status:'all', from:'', to:'' }, listPage: 1,
    completedFilters: { search:'', from:'', to:'' }, completedPage: 1
  },
  workflow: {
    key: 'workflow',
    storageKey: 'artisancrab_workflow_cards_v1',
    statuses: ["Backlog","To Do","Modeling","Printing","Coloring/Preparation","Pressure Pot","Done","On Hold","Cancelled"],
    terminal: ["Done","On Hold","Cancelled"],
    completeStatus: "Done",
    excludeDueDateStatuses: ["On Hold","Cancelled"],
    colors: {
      "Backlog":"#9B8B78","To Do":"#FDBD31","Modeling":"#FB7562","Printing":"#D98C4A","Coloring/Preparation":"#C97B4E",
      "Pressure Pot":"#7C6A55","Done":"#6B8F71","On Hold":"#B0A28C","Cancelled":"#8A7A6E"
    },
    cards: [], calDate: new Date(), listFilters: { status:'all', from:'', to:'' }, listPage: 1,
    completedFilters: { search:'', from:'', to:'' }, completedPage: 1
  },
  jigsaw: {
    key: 'jigsaw',
    storageKey: 'jigsaw_tasks_v1',
    statuses: ["To Do","In Progress","Done","On Hold","Cancelled"],
    terminal: ["Done","On Hold","Cancelled"],
    completeStatus: "Done",
    excludeDueDateStatuses: ["On Hold","Cancelled"],
    colors: {
      "To Do":"#FDBD31","In Progress":"#FB7562","Done":"#6B8F71","On Hold":"#B0A28C","Cancelled":"#8A7A6E"
    },
    categoryOptions: ["Solo Traveling","Friend","Family","Couple","Hobby","Business Meeting","Important Task","Shopping"],
    cards: [], calDate: new Date(), listFilters: { status:'all', from:'', to:'' }, listPage: 1,
    completedFilters: { search:'', from:'', to:'' }, completedPage: 1
  },
  freelance: {
    key: 'freelance',
    storageKey: 'freelance_tasks_v1',
    statuses: ["Backlog","Gathering Requirement","Refine Requirement","Requirement Confirmation","Dev do","Test","Demo","UAT","Go Live","On Hold","Canceled"],
    terminal: ["Go Live","On Hold","Canceled"],
    completeStatus: "Go Live",
    excludeDueDateStatuses: ["On Hold","Canceled"],
    colors: {
      "Backlog":"#9B8BA8","Gathering Requirement":"#A873B5","Refine Requirement":"#8B4F9E",
      "Requirement Confirmation":"#6B3577","Dev do":"#92278F","Test":"#C0479E","Demo":"#D881C4",
      "UAT":"#E4A6D6","Go Live":"#6B8F71","On Hold":"#B0A28C","Canceled":"#8A7A6E"
    },
    cards: [], calDate: new Date(), listFilters: { status:'all', from:'', to:'' }, listPage: 1,
    completedFilters: { search:'', from:'', to:'' }, completedPage: 1
  }
};

const CATEGORY_COLORS = {
  "Solo Traveling":"#4A90A4","Friend":"#FDBD31","Family":"#FB7562","Couple":"#D46A9F",
  "Hobby":"#6B8F71","Business Meeting":"#272727","Important Task":"#C6432E","Shopping":"#8A7A6E"
};
let jigsawListCategoryFilter = 'all';

function getDueDateEligibleStatuses(board){
  return board.statuses.filter(s => !board.excludeDueDateStatuses.includes(s));
}
function getActiveDueDate(card, board){
  return (card.dueDates && card.dueDates[card.status]) || '';
}

let cardEditing = null;
let cardImageData = null;

function cardUid(){ return 'card_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

/* ============================================================
   NOTES ("ความคิดสะเปะสะปะ") — simple Topic + free-text notes,
   scoped to the Jigsaw Room only.
   ============================================================ */
const NOTES_STORAGE_KEY = 'jigsaw_notes_v1';
let notes = [];
let noteEditingId = null;

async function loadNotes(){
  try{
    return await fsLoadCollection(NOTES_STORAGE_KEY);
  }catch(e){
    logAppError('โหลดโน้ตจาก Firebase ไม่สำเร็จ', e);
    alert('โหลดโน้ตจาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ');
    return [];
  }
}
async function saveNotes(list){
  try{
    await fsSaveCollection(NOTES_STORAGE_KEY, list);
  }catch(e){
    logAppError('บันทึกโน้ตไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}
function noteUid(){ return 'note_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

function renderNotesList(){
  const wrap = document.getElementById('notesListWrap');
  const empty = document.getElementById('notesEmpty');
  if(!wrap) return;
  if(notes.length === 0){
    wrap.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';
  const sorted = [...notes].sort((a,b)=> (b.updatedAt||'').localeCompare(a.updatedAt||''));
  wrap.innerHTML = sorted.map(n=>`
    <div class="notes-list-item" data-id="${n.id}">
      <span class="notes-list-topic">${escapeHtml(n.topic)}</span>
      <span class="notes-list-arrow">›</span>
    </div>
  `).join('');
  wrap.querySelectorAll('.notes-list-item').forEach(el=>{
    el.addEventListener('click', ()=>{
      const note = notes.find(n=>n.id===el.dataset.id);
      if(note) openNoteModal(note);
    });
  });
}

function openNoteModal(note){
  noteEditingId = note ? note.id : null;
  document.getElementById('noteModalTitle').textContent = note ? 'แก้ไขโน้ต' : 'เพิ่มโน้ต';
  document.getElementById('noteId').value = note ? note.id : '';
  document.getElementById('noteTopic').value = note ? note.topic : '';
  document.getElementById('noteContent').value = note ? (note.content || '') : '';
  document.getElementById('noteBtnDelete').style.display = note ? 'inline-flex' : 'none';
  document.getElementById('noteModalOverlay').classList.add('show');
}
function closeNoteModal(){
  document.getElementById('noteModalOverlay').classList.remove('show');
}
async function saveNoteModal(){
  const topic = document.getElementById('noteTopic').value.trim();
  const content = document.getElementById('noteContent').value;
  if(!topic){ alert('กรุณากรอก Topic ก่อนนะคะ'); return; }

  const id = noteEditingId || noteUid();
  const noteData = { id, topic, content, updatedAt: new Date().toISOString() };

  if(noteEditingId){
    notes = notes.map(n=> n.id === id ? noteData : n);
  }else{
    notes.push(noteData);
  }
  await saveNotes(notes);
  closeNoteModal();
  renderNotesList();
}
async function deleteNoteModal(){
  if(!noteEditingId) return;
  if(!confirm('ลบโน้ตนี้ใช่ไหมคะ?')) return;
  notes = notes.filter(n=> n.id !== noteEditingId);
  await saveNotes(notes);
  closeNoteModal();
  renderNotesList();
}

/* ============================================================
   FREELANCE NOTES — same idea as the Jigsaw notes above, kept as
   a separate module (own storage/state/modal) so the two "Note"
   features never mix data.
   ============================================================ */
const FREELANCE_NOTES_STORAGE_KEY = 'freelance_notes_v1';
let freelanceNotes = [];
let freelanceNoteEditingId = null;

async function loadFreelanceNotes(){
  try{
    return await fsLoadCollection(FREELANCE_NOTES_STORAGE_KEY);
  }catch(e){
    logAppError('โหลดโน้ต Freelance จาก Firebase ไม่สำเร็จ', e);
    alert('โหลดโน้ตจาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ');
    return [];
  }
}
async function saveFreelanceNotes(list){
  try{
    await fsSaveCollection(FREELANCE_NOTES_STORAGE_KEY, list);
  }catch(e){
    logAppError('บันทึกโน้ต Freelance ไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}
function freelanceNoteUid(){ return 'fnote_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

function renderFreelanceNotesList(){
  const wrap = document.getElementById('freelanceNotesListWrap');
  const empty = document.getElementById('freelanceNotesEmpty');
  if(!wrap) return;
  if(freelanceNotes.length === 0){
    wrap.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';
  const sorted = [...freelanceNotes].sort((a,b)=> (b.updatedAt||'').localeCompare(a.updatedAt||''));
  wrap.innerHTML = sorted.map(n=>`
    <div class="notes-list-item" data-id="${n.id}">
      <span class="notes-list-topic">${escapeHtml(n.topic)}</span>
      <span class="notes-list-arrow">›</span>
    </div>
  `).join('');
  wrap.querySelectorAll('.notes-list-item').forEach(el=>{
    el.addEventListener('click', ()=>{
      const note = freelanceNotes.find(n=>n.id===el.dataset.id);
      if(note) openFreelanceNoteModal(note);
    });
  });
}

function openFreelanceNoteModal(note){
  freelanceNoteEditingId = note ? note.id : null;
  document.getElementById('freelanceNoteModalTitle').textContent = note ? 'แก้ไขโน้ต' : 'เพิ่มโน้ต';
  document.getElementById('freelanceNoteId').value = note ? note.id : '';
  document.getElementById('freelanceNoteTopic').value = note ? note.topic : '';
  document.getElementById('freelanceNoteContent').value = note ? (note.content || '') : '';
  document.getElementById('freelanceNoteBtnDelete').style.display = note ? 'inline-flex' : 'none';
  document.getElementById('freelanceNoteModalOverlay').classList.add('show');
}
function closeFreelanceNoteModal(){
  document.getElementById('freelanceNoteModalOverlay').classList.remove('show');
}
async function saveFreelanceNoteModal(){
  const topic = document.getElementById('freelanceNoteTopic').value.trim();
  const content = document.getElementById('freelanceNoteContent').value;
  if(!topic){ alert('กรุณากรอก Topic ก่อนนะคะ'); return; }

  const id = freelanceNoteEditingId || freelanceNoteUid();
  const noteData = { id, topic, content, updatedAt: new Date().toISOString() };

  if(freelanceNoteEditingId){
    freelanceNotes = freelanceNotes.map(n=> n.id === id ? noteData : n);
  }else{
    freelanceNotes.push(noteData);
  }
  await saveFreelanceNotes(freelanceNotes);
  closeFreelanceNoteModal();
  renderFreelanceNotesList();
}
async function deleteFreelanceNoteModal(){
  if(!freelanceNoteEditingId) return;
  if(!confirm('ลบโน้ตนี้ใช่ไหมคะ?')) return;
  freelanceNotes = freelanceNotes.filter(n=> n.id !== freelanceNoteEditingId);
  await saveFreelanceNotes(freelanceNotes);
  closeFreelanceNoteModal();
  renderFreelanceNotesList();
}

/* ============================================================
   FREELANCE BILLING — Invoice/Payment tracker.
   ============================================================ */
const BILLING_STORAGE_KEY = 'freelance_billing_v1';
const INVOICE_STATUSES_FL = ["Quotation","Invoice","Complete"];
const PAYMENT_MODES_FL = ["Partial Pay","Full Payment"];
const PAYMENT_STATUSES_FL = ["Not yet","Partial Pay","Paid"];
const BILLING_STATUS_COLORS = {
  "Quotation":"#9B8BA8","Invoice":"#A873B5","Complete":"#6B8F71",
  "Partial Pay":"#FDBD31","Full Payment":"#6B8F71",
  "Not yet":"#C6432E","Paid":"#6B8F71"
};
let billing = [];
let billingEditingId = null;
let billingFilters = { invoiceStatus:'all', paymentStatus:'all' };
let billingPage = 1;

function billingUid(){ return 'bill_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

async function loadBilling(){
  try{
    return await fsLoadCollection(BILLING_STORAGE_KEY);
  }catch(e){
    logAppError('โหลดข้อมูล Billing จาก Firebase ไม่สำเร็จ', e);
    alert('โหลดข้อมูล Billing จาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ');
    return [];
  }
}
async function saveBilling(list){
  try{
    await fsSaveCollection(BILLING_STORAGE_KEY, list);
  }catch(e){
    logAppError('บันทึกข้อมูล Billing ไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}

function openBillingModal(item){
  billingEditingId = item ? item.id : null;
  document.getElementById('billingModalTitle').textContent = item ? 'แก้ไขรายการ Billing' : 'เพิ่มรายการ Billing';
  document.getElementById('billingId').value = item ? item.id : '';
  document.getElementById('billingDate').value = item ? item.date : new Date().toISOString().slice(0,10);
  document.getElementById('billingAmount').value = item ? item.amount : 0;
  document.getElementById('billingTopic').value = item ? item.topic : '';
  document.getElementById('billingNote').value = item ? (item.note || '') : '';

  const invSel = document.getElementById('billingInvoiceStatus');
  invSel.innerHTML = INVOICE_STATUSES_FL.map(s=>`<option value="${s}">${s}</option>`).join('');
  invSel.value = item ? item.invoiceStatus : INVOICE_STATUSES_FL[0];

  const modeSel = document.getElementById('billingPaymentMode');
  modeSel.innerHTML = PAYMENT_MODES_FL.map(s=>`<option value="${s}">${s}</option>`).join('');
  modeSel.value = item ? item.paymentMode : PAYMENT_MODES_FL[0];

  const paySel = document.getElementById('billingPaymentStatus');
  paySel.innerHTML = PAYMENT_STATUSES_FL.map(s=>`<option value="${s}">${s}</option>`).join('');
  paySel.value = item ? item.paymentStatus : PAYMENT_STATUSES_FL[0];

  document.getElementById('billingBtnDelete').style.display = item ? 'inline-flex' : 'none';
  document.getElementById('billingModalOverlay').classList.add('show');
}
function closeBillingModal(){
  document.getElementById('billingModalOverlay').classList.remove('show');
}
async function saveBillingModal(){
  const date = document.getElementById('billingDate').value;
  const amount = parseFloat(document.getElementById('billingAmount').value) || 0;
  const topic = document.getElementById('billingTopic').value.trim();
  const note = document.getElementById('billingNote').value.trim();
  const invoiceStatus = document.getElementById('billingInvoiceStatus').value;
  const paymentMode = document.getElementById('billingPaymentMode').value;
  const paymentStatus = document.getElementById('billingPaymentStatus').value;

  if(!date){ alert('กรุณาเลือกวันที่'); return; }
  if(!topic){ alert('กรุณากรอกงาน/ลูกค้า'); return; }

  const id = billingEditingId || billingUid();
  const billingData = { id, date, amount, topic, note, invoiceStatus, paymentMode, paymentStatus };

  if(billingEditingId){
    billing = billing.map(b=> b.id === id ? billingData : b);
  }else{
    billing.push(billingData);
  }
  await saveBilling(billing);
  closeBillingModal();
  renderBillingTable();
}
async function deleteBillingModal(){
  if(!billingEditingId) return;
  if(!confirm('ลบรายการนี้ใช่ไหมคะ?')) return;
  billing = billing.filter(b=> b.id !== billingEditingId);
  await saveBilling(billing);
  closeBillingModal();
  renderBillingTable();
}

function populateBillingFilterSelects(){
  const invSel = document.getElementById('billing-filter-invoice-status');
  if(!invSel.dataset.populated){
    INVOICE_STATUSES_FL.forEach(s=>{ const o=document.createElement('option'); o.value=s; o.textContent=s; invSel.appendChild(o); });
    invSel.dataset.populated = '1';
  }
  const paySel = document.getElementById('billing-filter-payment-status');
  if(!paySel.dataset.populated){
    PAYMENT_STATUSES_FL.forEach(s=>{ const o=document.createElement('option'); o.value=s; o.textContent=s; paySel.appendChild(o); });
    paySel.dataset.populated = '1';
  }
}

function renderBillingTable(){
  populateBillingFilterSelects();
  const list = billing.filter(b=>{
    if(billingFilters.invoiceStatus !== 'all' && b.invoiceStatus !== billingFilters.invoiceStatus) return false;
    if(billingFilters.paymentStatus !== 'all' && b.paymentStatus !== billingFilters.paymentStatus) return false;
    return true;
  }).sort((a,b)=> b.date.localeCompare(a.date));

  const tbody = document.getElementById('billingTbody');
  const empty = document.getElementById('billingEmpty');

  if(list.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
    document.getElementById('billing-pagination').innerHTML = '';
    document.getElementById('billing-pagination-top').innerHTML = '';
    return;
  }
  empty.style.display = 'none';
  const { items: pageItems, page, totalPages } = paginate(list, billingPage);
  billingPage = page;

  tbody.innerHTML = pageItems.map(b=>{
    const d = new Date(b.date+'T00:00:00');
    const dateLabel = isNaN(d) ? b.date : (d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1]+' '+d.getFullYear());
    return `<tr data-id="${b.id}">
      <td>${dateLabel}</td>
      <td>${escapeHtml(b.topic)}</td>
      <td class="num">${fmt(b.amount)}</td>
      <td><span class="pill" style="background:${BILLING_STATUS_COLORS[b.invoiceStatus]||'#999'}">${escapeHtml(b.invoiceStatus)}</span></td>
      <td><span class="pill" style="background:${BILLING_STATUS_COLORS[b.paymentMode]||'#999'}">${escapeHtml(b.paymentMode)}</span></td>
      <td><span class="pill" style="background:${BILLING_STATUS_COLORS[b.paymentStatus]||'#999'}">${escapeHtml(b.paymentStatus)}</span></td>
      <td>${escapeHtml(b.note||'-')}</td>
      <td style="white-space:nowrap;">
        <button class="btn-icon billing-edit-btn" title="แก้ไข">✏️</button>
        <button class="btn-icon billing-del-btn" title="ลบ">🗑️</button>
      </td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('.billing-edit-btn').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const id = e.target.closest('tr').dataset.id;
      const item = billing.find(b=>b.id===id);
      if(item) openBillingModal(item);
    });
  });
  tbody.querySelectorAll('.billing-del-btn').forEach(btn=>{
    btn.addEventListener('click', async (e)=>{
      const id = e.target.closest('tr').dataset.id;
      if(!confirm('ลบรายการนี้ใช่ไหมคะ?')) return;
      billing = billing.filter(b=>b.id!==id);
      await saveBilling(billing);
      renderBillingTable();
    });
  });
  renderPaginationControls(['billing-pagination-top','billing-pagination'], page, totalPages, (p)=>{ billingPage = p; renderBillingTable(); });
}


async function loadBoardCards(board){
  try{
    return await fsLoadCollection(board.storageKey);
  }catch(e){
    logAppError('โหลดการ์ดจาก Firebase ไม่สำเร็จ', e);
    alert(`โหลดข้อมูล ${board.key} จาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ`);
    return [];
  }
}
async function saveBoardCards(board){
  try{
    await fsSaveCollection(board.storageKey, board.cards);
  }catch(e){
    logAppError('บันทึกการ์ดไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}

function getCardTaskInstances(board){
  const instances = [];
  const eligible = getDueDateEligibleStatuses(board);
  board.cards.forEach(c=>{
    eligible.forEach(task=>{
      const date = c.dueDates && c.dueDates[task];
      if(date){
        instances.push({
          cardId: c.id,
          topic: c.topic,
          task,
          currentStatus: c.status,
          category: c.category,
          date,
          overdue: (task === c.status) && !board.terminal.includes(c.status) && daysUntilDue(date) < 0
        });
      }
    });
  });
  return instances;
}

function isCardOverdue(card, board){
  const due = getActiveDueDate(card, board);
  return !!(due && !board.terminal.includes(card.status) && daysUntilDue(due) < 0);
}

function migrateLegacyOverdueStatus(board){
  // Older versions of the app overwrote card.status to the literal string "Overdue" when a
  // due date passed. "Overdue" is now a computed flag instead of a real status, so any card
  // still carrying that old literal value (or any status no longer in board.statuses) gets
  // reset to the board's first status here — the original stage was already overwritten
  // and can't be recovered, so this is just a safe fallback, not a guess at the true value.
  let changed = false;
  board.cards.forEach(c=>{
    if(!board.statuses.includes(c.status)){
      c.status = board.statuses[0];
      changed = true;
    }
    // Migrate the old single card.dueDate field into the new per-status dueDates map.
    if(!c.dueDates){
      c.dueDates = {};
      if(c.dueDate && !board.excludeDueDateStatuses.includes(c.status)){
        c.dueDates[c.status] = c.dueDate;
      }
      delete c.dueDate;
      changed = true;
    }
  });
  if(changed) saveBoardCards(board);
}

function renderKanban(board){
  const container = document.getElementById(board.key + '-kanban');
  container.innerHTML = board.statuses.map(status=>{
    const isCompletePortal = status === board.completeStatus;
    // Cards that reach the "complete" status live in the Completed sub-page, not on the
    // Board — this column stays visible only as a drop target: drag a card in here and
    // it disappears from the Board (moves to Completed) instead of piling up forever.
    const cards = isCompletePortal ? [] : board.cards.filter(c=>c.status===status);
    const color = board.colors[status] || '#999';
    return `<div class="kcol" data-status="${escapeHtml(status)}" data-board="${board.key}">
      <div class="kcol-head">
        <span class="kcol-dot" style="background:${color}"></span>
        <span>${escapeHtml(status)}</span>
        <span class="kcol-count">${cards.length}</span>
        ${isCompletePortal ? '' : `<button class="kcol-add" data-board="${board.key}" data-status="${escapeHtml(status)}" title="เพิ่มการ์ดในสถานะนี้">+</button>`}
      </div>
      ${isCompletePortal ? '<div class="kcol-hint">ลากการ์ดมาวางที่นี่ → ย้ายไปหน้า Completed อัตโนมัติ</div>' : ''}
      <div class="kcol-body">
        ${cards.length===0 ? '<div class="kcol-empty">ไม่มีการ์ด</div>' : cards.map(c=>renderCardHtml(c, board)).join('')}
      </div>
    </div>`;
  }).join('');

  container.querySelectorAll('.kcard').forEach(el=>{
    el.addEventListener('dragstart', e=>{
      e.dataTransfer.setData('text/plain', el.dataset.id);
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', ()=> el.classList.remove('dragging'));
  });
  container.querySelectorAll('.kcol').forEach(col=>{
    col.addEventListener('dragover', e=>{ e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', ()=> col.classList.remove('drag-over'));
    col.addEventListener('drop', e=>{
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      const newStatus = col.dataset.status;
      const card = board.cards.find(c=>c.id===id);
      if(card && card.status !== newStatus){
        card.status = newStatus;
        saveBoardCards(board);
        renderKanban(board);
        renderCalendar(board);
      }
    });
  });
}

function renderCardHtml(c, board){
  const overdue = isCardOverdue(c, board);
  const color = board.colors[c.status] || '#999';
  const activeDue = getActiveDueDate(c, board);
  let dueLabel = '';
  if(activeDue){
    const d = new Date(activeDue+'T00:00:00');
    dueLabel = d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1];
  }
  return `<div class="kcard" draggable="true" data-id="${c.id}" data-board="${board.key}">
    <div class="kcard-actions">
      <button class="kcard-edit" title="แก้ไข">✏️</button>
      <button class="kcard-del" title="ลบ">🗑️</button>
    </div>
    ${c.image ? `<img src="${c.image}" alt="">` : ''}
    <div class="kcard-topic">${escapeHtml(c.topic)}</div>
    <div class="kcard-status-row">
      <span class="kcard-status" style="color:${color}">${escapeHtml(c.status)}</span>
      ${overdue ? '<span class="overdue-badge">⚠️ เลยกำหนด</span>' : ''}
      ${c.category ? `<span class="pill" style="background:${CATEGORY_COLORS[c.category]||'#999'}; font-size:9.5px;">${escapeHtml(c.category)}</span>` : ''}
    </div>
    <div class="kcard-details">${escapeHtml(c.details||'')}</div>
    ${dueLabel ? `<div class="kcard-foot"><span class="due-pill ${overdue?'overdue':''}">${dueLabel}</span></div>` : ''}
  </div>`;
}

function getMonthMatrix(date){
  const year = date.getFullYear();
  const month = date.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month+1, 0).getDate();
  let startOffset = firstDay.getDay() - 1;
  if(startOffset < 0) startOffset = 6;
  const cells = [];
  for(let i=0;i<startOffset;i++) cells.push(null);
  for(let d=1; d<=daysInMonth; d++){
    const iso = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    cells.push({ day:d, iso });
  }
  while(cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function renderCalendar(board){
  const label = document.getElementById(board.key + '-cal-label');
  const grid = document.getElementById(board.key + '-calendar');
  const y = board.calDate.getFullYear();
  const m = board.calDate.getMonth();
  label.textContent = `${THAI_MONTHS[m+1]} ${y}`;

  const todayIso = new Date().toISOString().slice(0,10);
  const cells = getMonthMatrix(board.calDate);
  const instances = getCardTaskInstances(board);

  grid.innerHTML = cells.map(cell=>{
    if(!cell) return `<div class="cal-cell empty"></div>`;
    const todayInstances = instances.filter(inst=> inst.date === cell.iso);
    const isToday = cell.iso === todayIso;
    return `<div class="cal-cell ${isToday?'today':''}" data-iso="${cell.iso}" data-board="${board.key}">
      <div class="cal-daynum">${cell.day}</div>
      <div class="cal-cell-chips">
      ${todayInstances.map(inst=>{
        const color = board.categoryOptions
          ? (CATEGORY_COLORS[inst.category] || '#999')
          : (board.colors[inst.task] || '#999');
        return `<div class="cal-chip ${inst.overdue?'overdue':''}" draggable="true" style="background:${color}" data-id="${inst.cardId}" data-task="${escapeHtml(inst.task)}" data-board="${board.key}" title="${escapeHtml(inst.topic)} — Task: ${escapeHtml(inst.task)} — Current Status: ${escapeHtml(inst.currentStatus)}${inst.category?' — Category: '+escapeHtml(inst.category):''}${inst.overdue?' — เลยกำหนด':''}">
          <div class="cal-chip-topic">${escapeHtml(inst.topic)}</div>
          <div class="cal-chip-status-row"><span class="cal-chip-status">Task: ${escapeHtml(inst.task)}</span></div>
          <div class="cal-chip-status-row">
            <span class="cal-chip-status">Current: ${escapeHtml(inst.currentStatus)}</span>
            ${inst.overdue ? '<span class="cal-chip-overdue-badge">เลยกำหนด</span>' : ''}
          </div>
        </div>`;
      }).join('')}
      </div>
    </div>`;
  }).join('');

  grid.querySelectorAll('.cal-chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      const b = BOARDS[chip.dataset.board];
      const card = b.cards.find(c=>c.id===chip.dataset.id);
      if(card) openCardModal(b, card);
    });
    chip.addEventListener('dragstart', (e)=>{
      e.dataTransfer.setData('text/plain', JSON.stringify({ id: chip.dataset.id, task: chip.dataset.task }));
      chip.classList.add('dragging');
    });
    chip.addEventListener('dragend', ()=> chip.classList.remove('dragging'));
  });

  grid.querySelectorAll('.cal-cell[data-iso]').forEach(cell=>{
    cell.addEventListener('dragover', (e)=>{ e.preventDefault(); cell.classList.add('drag-over'); });
    cell.addEventListener('dragleave', ()=> cell.classList.remove('drag-over'));
    cell.addEventListener('drop', (e)=>{
      e.preventDefault();
      cell.classList.remove('drag-over');
      let payload;
      try{ payload = JSON.parse(e.dataTransfer.getData('text/plain')); }catch(err){ return; }
      const newIso = cell.dataset.iso;
      const card = board.cards.find(c=>c.id===payload.id);
      if(card && payload.task && card.dueDates && card.dueDates[payload.task] !== newIso){
        card.dueDates[payload.task] = newIso;
        saveBoardCards(board);
        refreshBoard(board);
      }
    });
  });
}

/* ============================================================
   TOWN HALL DASHBOARD — aggregated calendar + upcoming deadlines
   across all back-offices (currently just Artisan Crab's
   Content Planner + Workflow boards; add more sources here later).
   ============================================================ */
let townHallCalDate = new Date();
const TOWNHALL_SOURCES = [
  { boardKey: 'content', boardLabel: 'Content Planner', source: 'Artisan Crab' },
  { boardKey: 'workflow', boardLabel: 'Workflow', source: 'Artisan Crab' },
  { boardKey: 'jigsaw', boardLabel: 'ไดอารี่ส่วนตัว', source: '🛏️ ห้องนอนของ Jigsaw' },
  { boardKey: 'freelance', boardLabel: 'Project', source: '💼 Freelance' }
];

function getTownHallCards(){
  const items = [];
  TOWNHALL_SOURCES.forEach(({ boardKey, boardLabel, source })=>{
    const board = BOARDS[boardKey];
    board.cards.forEach(c=> items.push({ ...c, boardKey, boardLabel, source, activeDueDate: getActiveDueDate(c, board) }));
  });
  return items;
}

function getTownHallTaskInstances(){
  const items = [];
  TOWNHALL_SOURCES.forEach(({ boardKey, boardLabel, source })=>{
    const board = BOARDS[boardKey];
    getCardTaskInstances(board).forEach(inst=> items.push({ ...inst, boardKey, boardLabel, source }));
  });
  return items;
}

function jumpToCard(boardKey, cardId){
  const board = BOARDS[boardKey];
  const card = board.cards.find(c=>c.id===cardId);
  if(!card) return;
  document.getElementById('townHallScreen').style.display = 'none';
  document.body.classList.remove('jigsaw-theme','freelance-theme');
  if(boardKey === 'jigsaw'){
    document.getElementById('jigsawRoot').style.display = 'block';
    document.body.classList.add('jigsaw-theme');
    showJigsawPage('jigsawdiary');
  }else if(boardKey === 'freelance'){
    document.getElementById('freelanceRoot').style.display = 'block';
    document.body.classList.add('freelance-theme');
    showFreelancePage('freelanceproject');
  }else{
    document.getElementById('appRoot').style.display = 'block';
    showPage(boardKey);
  }
  openCardModal(board, card);
}

function renderTownHallCalendar(){
  const label = document.getElementById('townhall-cal-label');
  const grid = document.getElementById('townhall-calendar');
  if(!label || !grid) return;
  const y = townHallCalDate.getFullYear();
  const m = townHallCalDate.getMonth();
  label.textContent = `${THAI_MONTHS[m+1]} ${y}`;

  const todayIso = new Date().toISOString().slice(0,10);
  const cells = getMonthMatrix(townHallCalDate);
  const allInstances = getTownHallTaskInstances();

  grid.innerHTML = cells.map(cell=>{
    if(!cell) return `<div class="cal-cell empty"></div>`;
    const todayInstances = allInstances.filter(inst=>inst.date === cell.iso);
    const isToday = cell.iso === todayIso;
    return `<div class="cal-cell ${isToday?'today':''}" data-iso="${cell.iso}">
      <div class="cal-daynum">${cell.day}</div>
      <div class="cal-cell-chips">
      ${todayInstances.map(inst=>{
        const board = BOARDS[inst.boardKey];
        const color = board.categoryOptions
          ? (CATEGORY_COLORS[inst.category] || '#999')
          : (board.colors[inst.task] || '#999');
        return `<div class="cal-chip ${inst.overdue?'overdue':''}" draggable="true" style="background:${color}" data-id="${inst.cardId}" data-task="${escapeHtml(inst.task)}" data-board="${inst.boardKey}" title="${escapeHtml(inst.topic)} — ${escapeHtml(inst.source)}/${escapeHtml(inst.boardLabel)} — Task: ${escapeHtml(inst.task)} — Current: ${escapeHtml(inst.currentStatus)}${inst.category?' — Category: '+escapeHtml(inst.category):''}${inst.overdue?' — เลยกำหนด':''}">
          <div class="cal-chip-topic">${escapeHtml(inst.topic)}</div>
          <div class="cal-chip-status-row"><span class="cal-chip-status">Task: ${escapeHtml(inst.task)}</span></div>
          <div class="cal-chip-status-row">
            <span class="cal-chip-status">Current: ${escapeHtml(inst.currentStatus)}</span>
            ${inst.overdue ? '<span class="cal-chip-overdue-badge">เลยกำหนด</span>' : ''}
          </div>
        </div>`;
      }).join('')}
      </div>
    </div>`;
  }).join('');

  // Town Hall calendar is drag-to-reschedule only — no click-to-edit, so nobody can
  // accidentally jump into a project and change details from this aggregated view.
  grid.querySelectorAll('.cal-chip').forEach(chip=>{
    chip.addEventListener('dragstart', (e)=>{
      e.dataTransfer.setData('text/plain', JSON.stringify({ id: chip.dataset.id, task: chip.dataset.task, board: chip.dataset.board }));
      chip.classList.add('dragging');
    });
    chip.addEventListener('dragend', ()=> chip.classList.remove('dragging'));
  });

  grid.querySelectorAll('.cal-cell[data-iso]').forEach(cell=>{
    cell.addEventListener('dragover', (e)=>{ e.preventDefault(); cell.classList.add('drag-over'); });
    cell.addEventListener('dragleave', ()=> cell.classList.remove('drag-over'));
    cell.addEventListener('drop', (e)=>{
      e.preventDefault();
      cell.classList.remove('drag-over');
      let payload;
      try{ payload = JSON.parse(e.dataTransfer.getData('text/plain')); }catch(err){ return; }
      const newIso = cell.dataset.iso;
      const board = BOARDS[payload.board];
      if(!board) return;
      const card = board.cards.find(c=>c.id===payload.id);
      if(card && payload.task && card.dueDates && card.dueDates[payload.task] !== newIso){
        card.dueDates[payload.task] = newIso;
        saveBoardCards(board);
        refreshBoard(board);
        renderTownHallCalendar();
      }
    });
  });
}

function getTownHallDeadlineItems(){
  const items = getTownHallTaskInstances().filter(inst=>{
    const board = BOARDS[inst.boardKey];
    if(inst.currentStatus === board.completeStatus) return false;
    if(!isTaskPending(board, inst.task, inst.currentStatus)) return false;
    return daysUntilDue(inst.date) <= 2;
  });
  items.sort((a,b)=> a.date.localeCompare(b.date));
  return items;
}

function renderTownHallDeadlineList(){
  const container = document.getElementById('townhall-deadline-list');
  if(!container) return;
  const items = getTownHallDeadlineItems();

  if(items.length === 0){
    container.innerHTML = `<div class="empty-state" style="padding:20px 6px;"><div class="big">✅</div>ไม่มี Task ใกล้ถึงในไม่กี่วันนี้</div>`;
    return;
  }

  container.innerHTML = items.map(inst=>{
    const board = BOARDS[inst.boardKey];
    const taskColor = board.colors[inst.task] || '#999';
    const statusColor = board.colors[inst.currentStatus] || '#999';
    const d = new Date(inst.date+'T00:00:00');
    const dueLabel = d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1];
    const overdue = daysUntilDue(inst.date) < 0;
    return `<div class="townhall-deadline-item" data-id="${inst.cardId}" data-board="${inst.boardKey}">
      <div class="td-topic">${escapeHtml(inst.topic)}</div>
      <div class="td-meta">
        <span class="td-source">${escapeHtml(inst.source)} · ${escapeHtml(inst.boardLabel)}</span>
        <span class="td-due ${overdue?'overdue':''}">${dueLabel}</span>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <span class="pill" style="background:${taskColor}">Task: ${escapeHtml(inst.task)}</span>
        <span class="pill" style="background:${statusColor}">Current: ${escapeHtml(inst.currentStatus)}</span>
      </div>
    </div>`;
  }).join('');

}

function renderTownHallDashboard(){
  renderTownHallCalendar();
  renderTownHallDeadlineList();
}
window.renderTownHallDashboard = renderTownHallDashboard;

document.addEventListener('DOMContentLoaded', ()=>{
  window.addEventListener('app-authenticated', async ()=>{
    await boardsReadyPromise;
    renderTownHallDashboard();
  });

  document.getElementById('townhall-cal-prev')?.addEventListener('click', ()=>{
    townHallCalDate = new Date(townHallCalDate.getFullYear(), townHallCalDate.getMonth()-1, 1);
    renderTownHallCalendar();
  });
  document.getElementById('townhall-cal-next')?.addEventListener('click', ()=>{
    townHallCalDate = new Date(townHallCalDate.getFullYear(), townHallCalDate.getMonth()+1, 1);
    renderTownHallCalendar();
  });
  document.getElementById('townhall-cal-today')?.addEventListener('click', ()=>{
    townHallCalDate = new Date();
    renderTownHallCalendar();
  });
});

function populateListFilterStatus(boardKey){
  const board = BOARDS[boardKey];
  const sel = document.getElementById(boardKey + '-list-filter-status');
  if(sel.dataset.populated) return;
  board.statuses.forEach(s=>{
    const o = document.createElement('option'); o.value = s; o.textContent = s; sel.appendChild(o);
  });
  sel.dataset.populated = '1';
}

function renderCardList(boardKey){
  const board = BOARDS[boardKey];
  const eligible = getDueDateEligibleStatuses(board);
  populateListFilterStatus(boardKey);
  const f = board.listFilters;
  const list = board.cards.filter(c=>{
    if(c.status === board.completeStatus) return false;
    if(f.status !== 'all' && c.status !== f.status) return false;
    if(board.categoryOptions && jigsawListCategoryFilter !== 'all' && c.category !== jigsawListCategoryFilter) return false;
    const due = getActiveDueDate(c, board);
    if(f.from && (!due || due < f.from)) return false;
    if(f.to && (!due || due > f.to)) return false;
    return true;
  }).sort((a,b)=>{
    const dueA = getActiveDueDate(a, board), dueB = getActiveDueDate(b, board);
    if(!dueA && !dueB) return 0;
    if(!dueA) return 1;
    if(!dueB) return -1;
    return dueA.localeCompare(dueB);
  });

  const tbody = document.getElementById(boardKey + '-list-tbody');
  const empty = document.getElementById(boardKey + '-list-empty');

  if(list.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
    document.getElementById(boardKey + '-list-pagination').innerHTML = '';
    document.getElementById(boardKey + '-list-pagination-top').innerHTML = '';
  }else{
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(list, board.listPage || 1);
    board.listPage = page;
    tbody.innerHTML = pageItems.map(c=>{
      const currentColor = board.colors[c.status] || '#999';
      const overdue = isCardOverdue(c, board);
      const dateCells = eligible.map(status=>{
        const raw = c.dueDates && c.dueDates[status];
        if(!raw) return `<td>-</td>`;
        const d = new Date(raw+'T00:00:00');
        const label = d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1]+' '+d.getFullYear();
        const isCurrentCol = status === c.status;
        const showOverdue = isCurrentCol && overdue;
        return `<td style="${isCurrentCol ? 'background:'+board.colors[status]+'22; font-weight:700;' : ''}">
          ${label}
          ${showOverdue ? '<span class="overdue-badge" style="margin-left:6px;">⚠️ เลยกำหนด</span>' : ''}
        </td>`;
      }).join('');
      return `<tr data-id="${c.id}">
        <td>${escapeHtml(c.topic)}</td>
        <td>
          <select class="card-list-status-select" style="background:${currentColor}; color:#fff; border:none; font-weight:700; font-size:11.5px;">
            ${board.statuses.map(s=>`<option value="${s}" ${s===c.status?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        ${board.categoryOptions ? `<td>${c.category ? `<span class="pill" style="background:${CATEGORY_COLORS[c.category]||'#999'}">${escapeHtml(c.category)}</span>` : '-'}</td>` : ''}
        ${dateCells}
        <td style="white-space:nowrap;"><button class="btn-icon list-card-edit" title="แก้ไข">✏️</button></td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('.card-list-status-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        const card = board.cards.find(c=>c.id===id);
        if(card){
          card.status = e.target.value;
          saveBoardCards(board);
          refreshBoard(board);
        }
      });
    });
    tbody.querySelectorAll('.list-card-edit').forEach(btn=>{
      btn.addEventListener('click', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        const card = board.cards.find(c=>c.id===id);
        if(card) openCardModal(board, card);
      });
    });
    renderPaginationControls([boardKey + '-list-pagination-top', boardKey + '-list-pagination'], page, totalPages, (p)=>{ board.listPage = p; renderCardList(boardKey); });
  }
}

function renderCompletedList(boardKey){
  const board = BOARDS[boardKey];
  const f = board.completedFilters;
  const list = board.cards.filter(c=>{
    if(c.status !== board.completeStatus) return false;
    if(f.search && !c.topic.toLowerCase().includes(f.search.toLowerCase())) return false;
    const due = getActiveDueDate(c, board);
    if(f.from && (!due || due < f.from)) return false;
    if(f.to && (!due || due > f.to)) return false;
    return true;
  }).sort((a,b)=>{
    const dueA = getActiveDueDate(a, board), dueB = getActiveDueDate(b, board);
    if(!dueA && !dueB) return 0;
    if(!dueA) return 1;
    if(!dueB) return -1;
    return dueB.localeCompare(dueA); // most recently completed first
  });

  const tbody = document.getElementById(boardKey + '-completed-tbody');
  const empty = document.getElementById(boardKey + '-completed-empty');

  if(list.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
    document.getElementById(boardKey + '-completed-pagination').innerHTML = '';
    document.getElementById(boardKey + '-completed-pagination-top').innerHTML = '';
  }else{
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(list, board.completedPage || 1);
    board.completedPage = page;
    tbody.innerHTML = pageItems.map(c=>{
      const color = board.colors[c.status] || '#999';
      const activeDue = getActiveDueDate(c, board);
      let dueLabel = '-';
      if(activeDue){
        const d = new Date(activeDue+'T00:00:00');
        dueLabel = d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1]+' '+d.getFullYear();
      }
      return `<tr data-id="${c.id}">
        <td>${escapeHtml(c.topic)}</td>
        <td>
          <select class="completed-status-select" style="background:${color}; color:#fff; border:none; font-weight:700; font-size:11.5px;">
            ${board.statuses.map(s=>`<option value="${s}" ${s===c.status?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        <td>${dueLabel}</td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('.completed-status-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        const card = board.cards.find(c=>c.id===id);
        if(card){
          card.status = e.target.value;
          saveBoardCards(board);
          refreshBoard(board);
        }
      });
    });
    renderPaginationControls([boardKey + '-completed-pagination-top', boardKey + '-completed-pagination'], page, totalPages, (p)=>{ board.completedPage = p; renderCompletedList(boardKey); });
  }
}

let notifSettings = { advanceDays: 3 };

async function loadNotifSettings(){
  try{
    const snap = await getDoc(doc(fsDb(), 'settings', 'notifications'));
    if(snap.exists() && [1,3,5].includes(snap.data().advanceDays)){
      notifSettings.advanceDays = snap.data().advanceDays;
    }
  }catch(e){ logAppError('โหลดค่าตั้งค่าแจ้งเตือนจาก Firebase ไม่สำเร็จ', e); }
}
async function saveNotifSettings(){
  try{ await setDoc(doc(fsDb(), 'settings', 'notifications'), notifSettings); }
  catch(e){ logAppError('บันทึกค่าตั้งค่าแจ้งเตือนไม่สำเร็จ', e); }
}
function renderNotifSettingsUI(){
  document.querySelectorAll('.notif-days-btn').forEach(btn=>{
    btn.classList.toggle('active', parseInt(btn.dataset.days,10) === notifSettings.advanceDays);
  });
}
let notifFilters = { type: 'all', status: 'all' };
let deadlineToastShown = false;

function daysUntilDue(dateStr){
  const today = new Date(); today.setHours(0,0,0,0);
  const due = new Date(dateStr + 'T00:00:00');
  return Math.round((due - today) / 86400000);
}

function isTaskPending(board, task, currentStatus){
  // A Task's due date is only worth surfacing as a reminder if that stage hasn't
  // already been passed by the card's real current status in the pipeline order.
  return board.statuses.indexOf(task) >= board.statuses.indexOf(currentStatus);
}

function getNearDeadlineItems(){
  const items = [];
  [['content','Content'], ['workflow','Workflow']].forEach(([key, label])=>{
    const board = BOARDS[key];
    getCardTaskInstances(board).forEach(inst=>{
      if(inst.currentStatus === board.completeStatus) return;
      if(!isTaskPending(board, inst.task, inst.currentStatus)) return;
      if(daysUntilDue(inst.date) <= notifSettings.advanceDays){
        items.push({ id: inst.cardId, topic: inst.topic, type: label, typeKey: key, status: inst.currentStatus, task: inst.task, dueDate: inst.date });
      }
    });
  });
  items.sort((a,b)=>{
    if(a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if(a.type !== b.type) return a.type.localeCompare(b.type);
    return a.status.localeCompare(b.status);
  });
  return items;
}

function populateNotifStatusFilter(){
  const sel = document.getElementById('notifFilterStatus');
  if(sel.dataset.populated) return;
  const statuses = [...new Set([...BOARDS.content.statuses, ...BOARDS.workflow.statuses])];
  statuses.forEach(s=>{
    const o = document.createElement('option'); o.value = s; o.textContent = s; sel.appendChild(o);
  });
  sel.dataset.populated = '1';
}

function getStockAlerts(){
  const alerts = [];
  PRODUCTS.forEach(p=>{
    const tag = p.tag || 'In Stock';
    if(p.stock <= 0 && tag !== 'Out of Stock'){
      alerts.push({ product: p, reason: 'out' });
    }else if(p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD && tag === 'In Stock'){
      alerts.push({ product: p, reason: 'low' });
    }
  });
  alerts.sort((a,b)=> a.product.stock - b.product.stock);
  return alerts;
}

function renderStockAlerts(){
  const tbody = document.getElementById('stockAlertTbody');
  const empty = document.getElementById('stockAlertEmpty');
  if(!tbody) return;
  const alerts = getStockAlerts();

  if(alerts.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';
  tbody.innerHTML = alerts.map(({product: p, reason})=>{
    const thumb = p.image
      ? `<img class="product-thumb" src="${p.image}" alt="">`
      : `<div class="product-thumb-placeholder">🏷️</div>`;
    const tag = p.tag || 'In Stock';
    const tagColor = PRODUCT_TAG_COLORS[tag] || '#999';
    const reasonLabel = reason === 'out'
      ? '<span class="overdue-badge">หมดสต๊อกแล้ว</span>'
      : '<span class="cal-chip-overdue-badge" style="background:var(--c-coral); color:#fff; padding:2px 8px; border-radius:999px; font-weight:700;">ใกล้หมด</span>';
    return `<tr data-id="${p.id}">
      <td>${thumb}</td>
      <td>${escapeHtml(p.name)} <span style="color:var(--c-muted); font-size:11px;">(${escapeHtml(p.sku)})</span></td>
      <td class="num stock-low">${p.stock}</td>
      <td>${reasonLabel}</td>
      <td><span class="pill" style="background:${tagColor}">${escapeHtml(tag)}</span></td>
      <td><button class="btn btn-ghost stock-alert-manage-btn">🔒 จัดการ</button></td>
    </tr>`;
  }).join('');

  tbody.querySelectorAll('.stock-alert-manage-btn').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const id = e.target.closest('tr').dataset.id;
      goToProductForStockAlert(id);
    });
  });
}

function renderNotificationPage(){
  renderStockAlerts();
  populateNotifStatusFilter();
  const items = getNearDeadlineItems().filter(it=>{
    if(notifFilters.type !== 'all' && it.typeKey !== notifFilters.type) return false;
    if(notifFilters.status !== 'all' && it.status !== notifFilters.status) return false;
    return true;
  });
  const tbody = document.getElementById('notifTbody');
  const empty = document.getElementById('notifEmpty');
  if(items.length === 0){
    tbody.innerHTML = '';
    empty.style.display = 'block';
  }else{
    empty.style.display = 'none';
    tbody.innerHTML = items.map(it=>{
      const board = BOARDS[it.typeKey];
      const statusColor = board.colors[it.status] || '#999';
      const taskColor = board.colors[it.task] || '#999';
      const d = new Date(it.dueDate+'T00:00:00');
      const dueLabel = d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1]+' '+d.getFullYear();
      return `<tr>
        <td>${escapeHtml(it.topic)}</td>
        <td>${it.type}</td>
        <td><span class="pill" style="background:${taskColor}">${escapeHtml(it.task)}</span></td>
        <td><span class="pill" style="background:${statusColor}">${escapeHtml(it.status)}</span></td>
        <td>${dueLabel}</td>
      </tr>`;
    }).join('');
  }
}

function updateNotificationBadge(){
  const count = getNearDeadlineItems().length + getStockAlerts().length;
  const fab = document.getElementById('notifFab');
  const fabCount = document.getElementById('notifFabCount');
  const fabDot = document.getElementById('notifFabDot');
  const navDot = document.getElementById('navAlertDot');
  fab.style.display = 'flex';
  fabCount.textContent = count;
  fabDot.style.display = count > 0 ? 'block' : 'none';
  navDot.style.display = count > 0 ? 'block' : 'none';

  if(document.getElementById('page-notification').style.display !== 'none'){
    renderNotificationPage();
  }
}

function showDeadlineToastIfNeeded(){
  if(deadlineToastShown) return;
  deadlineToastShown = true;
  const items = getNearDeadlineItems();
  if(items.length === 0) return;
  const toast = document.getElementById('deadlineToast');
  const list = document.getElementById('deadlineToastList');
  const shown = items.slice(0, 5);
  list.innerHTML = shown.map(it=> `<div class="dt-item">${escapeHtml(it.topic)} — ${it.type}</div>`).join('')
    + (items.length > 5 ? `<div class="dt-more">และอีก ${items.length - 5} รายการ</div>` : '');
  toast.style.display = 'block';
  setTimeout(()=>{ toast.style.display = 'none'; }, 5000);
}

const TAG_HEX = {
  "Instrument":"#272727",
  "Fix Cost":"#FB7562",
  "Production Cost":"#FDBD31",
  "Convenience":"#FF9C86",
  "Future usage":"#C98A2E",
  "Waste":"#8A7A6E"
};

let expenseBarChartInstance = null;
let salesLineChartInstance = null;
let expensePieChartInstance = null;

function getMonthKeyGeneric(dateStr){ return dateStr.slice(0,7); }
function monthLabelFromKey(key){
  const [y,m] = key.split('-');
  return `${THAI_MONTHS[parseInt(m,10)]} ${y}`;
}
function getAllMonthsRange(){
  const months = new Set();
  expenses.forEach(e=> months.add(getMonthKeyGeneric(e.date)));
  orders.forEach(o=> months.add(getMonthKeyGeneric(o.date)));
  const arr = [...months].sort();
  if(arr.length === 0) arr.push(new Date().toISOString().slice(0,7));
  return arr;
}

function populatePieMonthSelect(months){
  const sel = document.getElementById('pieMonthSelect');
  const prevValue = sel.value;
  sel.innerHTML = months.map(m=>`<option value="${m}">${monthLabelFromKey(m)}</option>`).join('');
  sel.value = months.includes(prevValue) ? prevValue : months[months.length-1];
}

function renderExpensePieChart(){
  const monthKey = document.getElementById('pieMonthSelect').value;
  const list = expenses.filter(e=> getMonthKeyGeneric(e.date) === monthKey);
  const totals = {};
  TAGS.forEach(t=> totals[t] = 0);
  list.forEach(e=>{ totals[e.tag] = (totals[e.tag]||0) + e.net; });
  const labels = TAGS.filter(t=> totals[t] > 0);
  const data = labels.map(t=> totals[t]);
  const colors = labels.map(t=> TAG_HEX[t] || '#999');

  const ctx = document.getElementById('expensePieChart').getContext('2d');
  if(expensePieChartInstance) expensePieChartInstance.destroy();
  if(labels.length === 0){
    return;
  }
  expensePieChartInstance = new Chart(ctx, {
    type: 'pie',
    data: { labels, datasets: [{ data, backgroundColor: colors, borderColor:'#fff', borderWidth:2 }] },
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{ position:'bottom', labels:{ boxWidth:12, font:{ size:11 } } } }
    }
  });
}

function renderHomeTaskList(containerId, board){
  const list = board.cards
    .filter(c=> getActiveDueDate(c, board) && !board.terminal.includes(c.status))
    .sort((a,b)=> getActiveDueDate(a, board).localeCompare(getActiveDueDate(b, board)))
    .slice(0, 10);
  const container = document.getElementById(containerId);
  if(list.length === 0){
    container.innerHTML = `<div class="empty-state"><div class="big">✅</div>ไม่มี Task ที่ใกล้ถึง</div>`;
    return;
  }
  container.innerHTML = list.map((c,i)=>{
    const color = board.colors[c.status] || '#999';
    const isOverdue = isCardOverdue(c, board);
    const activeDue = getActiveDueDate(c, board);
    const d = new Date(activeDue+'T00:00:00');
    const dueLabel = d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1];
    return `<div class="task-item">
      <div class="task-rank">${i+1}</div>
      <div class="task-topic">${escapeHtml(c.topic)}</div>
      <span class="task-status-pill" style="background:${color}">${escapeHtml(c.status)}</span>
      <span class="task-due ${isOverdue?'overdue':''}">${dueLabel}</span>
    </div>`;
  }).join('');
}

let chartFilters = { month:'all', year:'all' };

function getAllYearsFromMonths(months){
  return [...new Set(months.map(m=> m.split('-')[0]))].sort();
}

function populateChartYearSelect(months){
  const sel = document.getElementById('chartYearSelect');
  if(sel.dataset.populated === JSON.stringify(months)) return;
  const years = getAllYearsFromMonths(months);
  const prevValue = sel.value;
  sel.innerHTML = '<option value="all">ทั้งหมด</option>' + years.map(y=>`<option value="${y}">${y}</option>`).join('');
  sel.value = (prevValue === 'all' || years.includes(prevValue)) ? prevValue : 'all';
  sel.dataset.populated = JSON.stringify(months);
}

function getFilteredMonths(){
  return getAllMonthsRange().filter(m=>{
    const [y, mo] = m.split('-');
    if(chartFilters.year !== 'all' && y !== chartFilters.year) return false;
    if(chartFilters.month !== 'all' && mo !== chartFilters.month) return false;
    return true;
  });
}

function renderHomeDashboard(){
  const allMonths = getAllMonthsRange();
  populateChartYearSelect(allMonths);
  const months = getFilteredMonths();
  const monthLabels = months.map(monthLabelFromKey);

  const expenseTotals = months.map(m=>
    expenses.filter(e=> getMonthKeyGeneric(e.date) === m).reduce((s,e)=> s + e.net, 0)
  );
  const ctxBar = document.getElementById('expenseBarChart').getContext('2d');
  if(expenseBarChartInstance) expenseBarChartInstance.destroy();
  expenseBarChartInstance = new Chart(ctxBar, {
    type: 'bar',
    data: { labels: monthLabels, datasets: [{ label:'รายจ่าย (฿)', data: expenseTotals, backgroundColor:'#FB7562', borderRadius:6, maxBarThickness:48 }] },
    options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{ display:false } }, scales:{ y:{ beginAtZero:true } } }
  });

  const salesTotals = months.map(m=>
    orders.filter(o=> getMonthKeyGeneric(o.date) === m).map(computeOrder).reduce((s,o)=> s + o.net, 0)
  );
  const ctxLine = document.getElementById('salesLineChart').getContext('2d');
  if(salesLineChartInstance) salesLineChartInstance.destroy();
  salesLineChartInstance = new Chart(ctxLine, {
    type: 'line',
    data: { labels: monthLabels, datasets: [{ label:'ยอดขาย (฿)', data: salesTotals, borderColor:'#FDBD31', backgroundColor:'rgba(253,189,49,0.15)', fill:true, tension:0.3, pointBackgroundColor:'#FDBD31' }] },
    options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{ display:false } }, scales:{ y:{ beginAtZero:true } } }
  });

  populatePieMonthSelect(months.length ? months : allMonths);
  renderExpensePieChart();

  renderHomeTaskList('homeContentTaskList', BOARDS.content);
  renderHomeTaskList('homeWorkflowTaskList', BOARDS.workflow);
}

function refreshBoard(board){
  renderKanban(board);
  renderCalendar(board);
  renderCardList(board.key);
  renderCompletedList(board.key);
  if(typeof updateNotificationBadge === 'function') updateNotificationBadge();
  if(document.getElementById('page-notification') && document.getElementById('page-notification').style.display !== 'none'){
    renderNotificationPage();
  }
}

function renderCardDueDatesList(board, card){
  const container = document.getElementById('cardDueDatesList');
  const eligible = getDueDateEligibleStatuses(board);
  container.innerHTML = eligible.map(status=>{
    const color = board.colors[status] || '#999';
    const isComplete = status === board.completeStatus;
    const value = card && card.dueDates ? (card.dueDates[status] || '') : '';
    return `<div class="card-duedate-row" data-status="${escapeHtml(status)}">
      <div class="cdr-label">
        <span class="cdr-dot" style="background:${color}"></span>
        ${escapeHtml(status)} ${isComplete ? '<span class="cdr-required">* บังคับกรอก</span>' : ''}
      </div>
      <input type="date" class="cdr-input" data-status="${escapeHtml(status)}" value="${value}">
    </div>`;
  }).join('');
}

function openCardModal(board, card, presetStatus){
  cardEditing = card ? { boardKey: board.key, id: card.id } : { boardKey: board.key, id: null };
  cardImageData = card ? (card.image || null) : null;
  document.getElementById('cardModalTitle').textContent = card ? 'แก้ไขการ์ด' : 'เพิ่มการ์ด';
  document.getElementById('cardId').value = card ? card.id : '';
  document.getElementById('cardBoard').value = board.key;
  document.getElementById('cardTopic').value = card ? card.topic : '';
  document.getElementById('cardDetails').value = card ? card.details : '';

  const statusSel = document.getElementById('cardStatus');
  statusSel.innerHTML = board.statuses.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  statusSel.value = card ? card.status : (presetStatus || board.statuses[0]);

  const categoryField = document.getElementById('cardCategoryField');
  const categorySel = document.getElementById('cardCategory');
  if(board.categoryOptions){
    categoryField.style.display = 'block';
    categorySel.innerHTML = board.categoryOptions.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    categorySel.value = card ? (card.category || board.categoryOptions[0]) : board.categoryOptions[0];
  }else{
    categoryField.style.display = 'none';
  }

  renderCardDueDatesList(board, card);

  const previewWrap = document.getElementById('cardImagePreviewWrap');
  const previewImg = document.getElementById('cardImagePreview');
  if(cardImageData){
    previewImg.src = cardImageData;
    previewWrap.style.display = 'block';
  }else{
    previewWrap.style.display = 'none';
  }
  document.getElementById('cardImageInput').value = '';

  document.getElementById('cardModalOverlay').classList.add('show');
}
function closeCardModal(){
  document.getElementById('cardModalOverlay').classList.remove('show');
}

function saveCardModal(){
  const boardKey = document.getElementById('cardBoard').value;
  const board = BOARDS[boardKey];
  const topic = document.getElementById('cardTopic').value.trim();
  const details = document.getElementById('cardDetails').value.trim();
  const status = document.getElementById('cardStatus').value;

  if(!topic){ alert('กรุณากรอกหัวข้อ (Topic)'); return; }
  if(!details){ alert('กรุณากรอกรายละเอียด (Details)'); return; }

  const dueDates = {};
  document.querySelectorAll('#cardDueDatesList .cdr-input').forEach(inp=>{
    if(inp.value) dueDates[inp.dataset.status] = inp.value;
  });

  if(!dueDates[board.completeStatus]){
    alert(`กรุณากรอก Due Date ของสถานะ "${board.completeStatus}" ด้วยค่ะ (บังคับกรอก)`);
    return;
  }

  const id = cardEditing.id || cardUid();
  const cardData = { id, topic, details, status, dueDates, image: cardImageData || null };
  if(board.categoryOptions){
    cardData.category = document.getElementById('cardCategory').value;
  }

  if(cardEditing.id){
    board.cards = board.cards.map(c=> c.id === id ? cardData : c);
  }else{
    board.cards.push(cardData);
  }
  saveBoardCards(board);
  closeCardModal();
  refreshBoard(board);
}

function deleteCard(board, id){
  if(!confirm('ลบการ์ดนี้ใช่ไหมคะ?')) return;
  board.cards = board.cards.filter(c=>c.id!==id);
  saveBoardCards(board);
  refreshBoard(board);
}

function switchView(boardKey, view){
  document.querySelectorAll(`.view-tab-btn[data-board="${boardKey}"]`).forEach(b=>{
    b.classList.toggle('active', b.dataset.view === view);
  });
  document.getElementById(boardKey + '-view-board').style.display = view==='board' ? 'block':'none';
  document.getElementById(boardKey + '-view-calendar').style.display = view==='calendar' ? 'block':'none';
  document.getElementById(boardKey + '-view-list').style.display = view==='list' ? 'block':'none';
  document.getElementById(boardKey + '-view-completed').style.display = view==='completed' ? 'block':'none';
  if(view==='calendar') renderCalendar(BOARDS[boardKey]);
  if(view==='list') renderCardList(boardKey);
  if(view==='completed') renderCompletedList(boardKey);
}

function showPage(pageKey){
  ['home','accounting','content','workflow','notification','interface'].forEach(k=>{
    document.getElementById('page-'+k).style.display = (k===pageKey) ? 'block' : 'none';
  });
  document.getElementById('nav-home').classList.toggle('active', pageKey==='home');
  document.getElementById('nav-accounting').classList.toggle('active', pageKey==='accounting');
  document.getElementById('nav-content').classList.toggle('active', pageKey==='content');
  document.getElementById('nav-workflow').classList.toggle('active', pageKey==='workflow');
  document.getElementById('nav-notification').classList.toggle('active', pageKey==='notification');
  document.getElementById('nav-interface').classList.toggle('active', pageKey==='interface');
  if(pageKey==='home') renderHomeDashboard();
  if(pageKey==='notification') renderNotificationPage();
  if(pageKey==='interface'){ unlockedState.interface = false; refreshGate('interface', null); }
}

function showJigsawPage(pageKey){
  ['jigsawdiary','jigsawnotes'].forEach(k=>{
    document.getElementById('page-'+k).style.display = (k===pageKey) ? 'block' : 'none';
  });
  document.getElementById('nav-jigsawdiary').classList.toggle('active', pageKey==='jigsawdiary');
  document.getElementById('nav-jigsawnotes').classList.toggle('active', pageKey==='jigsawnotes');
  if(pageKey==='jigsawnotes') renderNotesList();
}

function onJigsawRootShown(){
  showJigsawPage('jigsawdiary');
}
window.onJigsawRootShown = onJigsawRootShown;

function showFreelancePage(pageKey){
  ['freelanceproject','freelancenote','freelancebilling'].forEach(k=>{
    document.getElementById('page-'+k).style.display = (k===pageKey) ? 'block' : 'none';
  });
  document.getElementById('nav-freelanceproject').classList.toggle('active', pageKey==='freelanceproject');
  document.getElementById('nav-freelancenote').classList.toggle('active', pageKey==='freelancenote');
  document.getElementById('nav-freelancebilling').classList.toggle('active', pageKey==='freelancebilling');
  if(pageKey==='freelancenote') renderFreelanceNotesList();
  if(pageKey==='freelancebilling') renderBillingTable();
}

function onFreelanceRootShown(){
  showFreelancePage('freelanceproject');
}
window.onFreelanceRootShown = onFreelanceRootShown;


document.addEventListener('DOMContentLoaded', async ()=>{
  await authReadyPromise;
  await loadNotifSettings();

  for(const board of Object.values(BOARDS)){
    board.cards = await loadBoardCards(board);
    migrateLegacyOverdueStatus(board);
    refreshBoard(board);
  }
  _boardsReadyResolve();

  notes = await loadNotes();
  renderNotesList();

  freelanceNotes = await loadFreelanceNotes();
  renderFreelanceNotesList();

  billing = await loadBilling();
  renderBillingTable();

  updateNotificationBadge();
  showDeadlineToastIfNeeded();
  document.getElementById('notifFab').addEventListener('click', ()=> showPage('notification'));

  document.getElementById('errorBadge').addEventListener('click', (e)=>{
    if(e.target.id === 'errorBadgeClear') return; // handled separately below
    const panel = document.getElementById('errorBadgePanel');
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });
  document.getElementById('errorBadgeClear').addEventListener('click', (e)=>{
    e.stopPropagation();
    errorLog = [];
    renderErrorBadge();
  });

  renderNotifSettingsUI();
  document.querySelectorAll('.notif-days-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      notifSettings.advanceDays = parseInt(btn.dataset.days, 10);
      saveNotifSettings();
      renderNotifSettingsUI();
      updateNotificationBadge();
      renderNotificationPage();
    });
  });

  document.querySelectorAll('.list-notif-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> showPage('notification'));
  });

  document.getElementById('cardNotifSettingsLink').addEventListener('click', ()=>{
    closeCardModal();
    showPage('notification');
  });

  document.getElementById('notifFilterType').addEventListener('change', e=>{
    notifFilters.type = e.target.value;
    renderNotificationPage();
  });
  document.getElementById('notifFilterStatus').addEventListener('change', e=>{
    notifFilters.status = e.target.value;
    renderNotificationPage();
  });
  document.getElementById('btnClearNotifFilter').addEventListener('click', ()=>{
    notifFilters = { type:'all', status:'all' };
    document.getElementById('notifFilterType').value = 'all';
    document.getElementById('notifFilterStatus').value = 'all';
    renderNotificationPage();
  });

  document.getElementById('nav-home').addEventListener('click', ()=> showPage('home'));
  document.getElementById('btnOpenShop').addEventListener('click', ()=> window.open('shop.html', '_blank'));
  document.getElementById('pieMonthSelect').addEventListener('change', renderExpensePieChart);
  document.getElementById('chartMonthSelect').addEventListener('change', e=>{
    chartFilters.month = e.target.value;
    renderHomeDashboard();
  });
  document.getElementById('chartYearSelect').addEventListener('change', e=>{
    chartFilters.year = e.target.value;
    renderHomeDashboard();
  });
  document.getElementById('btnClearChartFilter').addEventListener('click', ()=>{
    chartFilters = { month:'all', year:'all' };
    document.getElementById('chartMonthSelect').value = 'all';
    document.getElementById('chartYearSelect').value = 'all';
    renderHomeDashboard();
  });
  document.getElementById('nav-accounting').addEventListener('click', ()=> showPage('accounting'));
  document.getElementById('nav-content').addEventListener('click', ()=> showPage('content'));
  document.getElementById('nav-workflow').addEventListener('click', ()=> showPage('workflow'));
  document.getElementById('nav-notification').addEventListener('click', ()=> showPage('notification'));

  document.querySelectorAll('.view-tab-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> switchView(btn.dataset.board, btn.dataset.view));
  });

  document.querySelectorAll('.list-filter-status').forEach(sel=>{
    sel.addEventListener('change', (e)=>{
      const board = BOARDS[e.target.dataset.board];
      board.listFilters.status = e.target.value;
      board.listPage = 1;
      renderCardList(board.key);
    });
  });
  document.querySelectorAll('.list-filter-from').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const board = BOARDS[e.target.dataset.board];
      board.listFilters.from = e.target.value;
      board.listPage = 1;
      renderCardList(board.key);
    });
  });
  document.querySelectorAll('.list-filter-to').forEach(inp=>{
    inp.addEventListener('change', (e)=>{
      const board = BOARDS[e.target.dataset.board];
      board.listFilters.to = e.target.value;
      board.listPage = 1;
      renderCardList(board.key);
    });
  });
  document.querySelectorAll('.list-filter-clear').forEach(btn=>{
    btn.addEventListener('click', (e)=>{
      const boardKey = e.target.dataset.board;
      const board = BOARDS[boardKey];
      board.listFilters = { status:'all', from:'', to:'' };
      board.listPage = 1;
      document.getElementById(boardKey + '-list-filter-status').value = 'all';
      document.getElementById(boardKey + '-list-filter-from').value = '';
      document.getElementById(boardKey + '-list-filter-to').value = '';
      if(board.categoryOptions){
        jigsawListCategoryFilter = 'all';
        document.getElementById(boardKey + '-list-filter-category').value = 'all';
      }
      renderCardList(boardKey);
    });
  });

  const jigsawCategoryFilterSel = document.getElementById('jigsaw-list-filter-category');
  if(jigsawCategoryFilterSel){
    BOARDS.jigsaw.categoryOptions.forEach(c=>{
      const o = document.createElement('option'); o.value = c; o.textContent = c; jigsawCategoryFilterSel.appendChild(o);
    });
    jigsawCategoryFilterSel.addEventListener('change', (e)=>{
      jigsawListCategoryFilter = e.target.value;
      BOARDS.jigsaw.listPage = 1;
      renderCardList('jigsaw');
    });
  }

  ['content','workflow','jigsaw','freelance'].forEach(boardKey=>{
    const board = BOARDS[boardKey];
    document.getElementById(boardKey + '-completed-search').addEventListener('input', (e)=>{
      board.completedFilters.search = e.target.value;
      board.completedPage = 1;
      renderCompletedList(boardKey);
    });
    document.getElementById(boardKey + '-completed-from').addEventListener('change', (e)=>{
      board.completedFilters.from = e.target.value;
      board.completedPage = 1;
      renderCompletedList(boardKey);
    });
    document.getElementById(boardKey + '-completed-to').addEventListener('change', (e)=>{
      board.completedFilters.to = e.target.value;
      board.completedPage = 1;
      renderCompletedList(boardKey);
    });
    document.getElementById(boardKey + '-completed-clear').addEventListener('click', ()=>{
      board.completedFilters = { search:'', from:'', to:'' };
      board.completedPage = 1;
      document.getElementById(boardKey + '-completed-search').value = '';
      document.getElementById(boardKey + '-completed-from').value = '';
      document.getElementById(boardKey + '-completed-to').value = '';
      renderCompletedList(boardKey);
    });
  });

  document.querySelectorAll('[data-action="add"]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const board = BOARDS[btn.dataset.board];
      openCardModal(board, null);
    });
  });

  ['content-kanban','workflow-kanban','jigsaw-kanban','freelance-kanban'].forEach(containerId=>{
    document.getElementById(containerId).addEventListener('click', (e)=>{
      const addBtn = e.target.closest('.kcol-add');
      if(addBtn){
        const board = BOARDS[addBtn.dataset.board];
        openCardModal(board, null, addBtn.dataset.status);
        return;
      }
      const editBtn = e.target.closest('.kcard-edit');
      const delBtn = e.target.closest('.kcard-del');
      const cardEl = e.target.closest('.kcard');
      if(!cardEl) return;
      const board = BOARDS[cardEl.dataset.board];
      const card = board.cards.find(c=>c.id===cardEl.dataset.id);
      if(!card) return;
      if(delBtn){
        deleteCard(board, card.id);
      }else{
        openCardModal(board, card);
      }
    });
  });

  document.querySelectorAll('.cal-nav').forEach(btn=>{
    if(!btn.dataset.board) return; // Town Hall's own nav buttons share this class but have no board
    btn.addEventListener('click', ()=>{
      const board = BOARDS[btn.dataset.board];
      const dir = parseInt(btn.dataset.dir,10);
      board.calDate = new Date(board.calDate.getFullYear(), board.calDate.getMonth() + dir, 1);
      renderCalendar(board);
    });
  });
  document.querySelectorAll('.cal-today').forEach(btn=>{
    if(!btn.dataset.board) return; // Town Hall's own "today" button shares this class but has no board
    btn.addEventListener('click', ()=>{
      const board = BOARDS[btn.dataset.board];
      board.calDate = new Date();
      renderCalendar(board);
    });
  });

  document.getElementById('cardModalClose').addEventListener('click', closeCardModal);
  document.getElementById('cardBtnCancel').addEventListener('click', closeCardModal);
  document.getElementById('cardBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveCardModal));

  document.getElementById('btnAddNote').addEventListener('click', ()=> openNoteModal(null));
  document.getElementById('noteModalClose').addEventListener('click', closeNoteModal);
  document.getElementById('noteBtnCancel').addEventListener('click', closeNoteModal);
  document.getElementById('noteBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveNoteModal));
  document.getElementById('noteBtnDelete').addEventListener('click', deleteNoteModal);
  document.getElementById('noteModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='noteModalOverlay') closeNoteModal(); });

  document.getElementById('btnAddFreelanceNote').addEventListener('click', ()=> openFreelanceNoteModal(null));
  document.getElementById('freelanceNoteModalClose').addEventListener('click', closeFreelanceNoteModal);
  document.getElementById('freelanceNoteBtnCancel').addEventListener('click', closeFreelanceNoteModal);
  document.getElementById('freelanceNoteBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveFreelanceNoteModal));
  document.getElementById('freelanceNoteBtnDelete').addEventListener('click', deleteFreelanceNoteModal);
  document.getElementById('freelanceNoteModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='freelanceNoteModalOverlay') closeFreelanceNoteModal(); });

  document.getElementById('btnAddBilling').addEventListener('click', ()=> openBillingModal(null));
  document.getElementById('billingModalClose').addEventListener('click', closeBillingModal);
  document.getElementById('billingBtnCancel').addEventListener('click', closeBillingModal);
  document.getElementById('billingBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveBillingModal));
  document.getElementById('billingBtnDelete').addEventListener('click', deleteBillingModal);
  document.getElementById('billingModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='billingModalOverlay') closeBillingModal(); });
  document.getElementById('billing-filter-invoice-status').addEventListener('change', (e)=>{ billingFilters.invoiceStatus = e.target.value; billingPage = 1; renderBillingTable(); });
  document.getElementById('billing-filter-payment-status').addEventListener('change', (e)=>{ billingFilters.paymentStatus = e.target.value; billingPage = 1; renderBillingTable(); });
  document.getElementById('btnClearBillingFilter').addEventListener('click', ()=>{
    billingFilters = { invoiceStatus:'all', paymentStatus:'all' };
    document.getElementById('billing-filter-invoice-status').value = 'all';
    document.getElementById('billing-filter-payment-status').value = 'all';
    billingPage = 1;
    renderBillingTable();
  });
  document.getElementById('cardModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='cardModalOverlay') closeCardModal(); });

  document.getElementById('cardImageInput').addEventListener('change', (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = ()=>{
      cardImageData = reader.result;
      document.getElementById('cardImagePreview').src = cardImageData;
      document.getElementById('cardImagePreviewWrap').style.display = 'block';
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('cardImageRemove').addEventListener('click', ()=>{
    cardImageData = null;
    document.getElementById('cardImageInput').value = '';
    document.getElementById('cardImagePreviewWrap').style.display = 'none';
  });
});


/* ============================================================
   REVENUE / ORDERS (Invoice + Packing List)
   ============================================================ */
const ORDER_STORAGE_KEY = 'artisancrab_orders_v1';
let orders = [];
let orderFilters = { from:"", to:"", orderStatus:"all", invoiceStatus:"all", tag:"all" };
let orderEditingId = null;
let orderEditingOriginalDate = null;
let orderItemsState = []; // [{id, productName, qty, price}]

const ORDER_STATUSES = ["Quotation","Confirmed","Deposit Received","In Production","Ready to Ship","Shipped","Completed"];
const INVOICE_STATUSES = ["Draft","Sent","Partially paid","Paid"];
const ORDER_STATUS_COLORS = {
  "Quotation":"#9B8B78","Confirmed":"#FDBD31","Deposit Received":"#E0A100","In Production":"#FB7562",
  "Ready to Ship":"#C97B4E","Shipped":"#7C6A55","Completed":"#6B8F71"
};
const INVOICE_STATUS_COLORS = {
  "Draft":"#9B8B78","Sent":"#FDBD31","Partially paid":"#FB7562","Paid":"#6B8F71"
};
const ORDER_TAGS = ["From Stock","Pre-Order"];
const ORDER_TAG_COLORS = {
  "From Stock":"#6B8F71","Pre-Order":"#FDBD31"
};

function orderUid(){ return 'ord_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }
function itemUid(){ return 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

/* ---- Invoice number: ATSC-$$$$-###  ($$$$ = date hash code, ### = daily sequence) ---- */
function dateHashCode(day, month, year){
  const HASH_CONSTANT = 2654435761n;
  const MOD32 = 4294967296n;
  const x = BigInt(year)*10000n + BigInt(month)*100n + BigInt(day);
  const h = (x * HASH_CONSTANT) % MOD32;
  const lettersPart = Number(h % 676n);
  const digitsPart = Number((h / 676n) % 100n);
  const l1 = String.fromCharCode(65 + Math.floor(lettersPart/26));
  const l2 = String.fromCharCode(65 + (lettersPart%26));
  const digits = String(digitsPart).padStart(2,'0');
  return `${l1}${l2}${digits}`;
}
function generateInvoiceNumber(dateStr, excludeOrderId){
  const [y,m,d] = dateStr.split('-').map(Number);
  const code = dateHashCode(d, m, y);
  const countSameDate = orders.filter(o=> o.date === dateStr && o.id !== excludeOrderId).length;
  const seq = String(countSameDate + 1).padStart(3, '0');
  return `ATSC-${code}-${seq}`;
}

async function updateOrderStatusField(id, field, value){
  const order = orders.find(o=>o.id===id);
  if(!order) return;
  order[field] = value;
  await saveOrders(orders);
  renderOrdersTable();
  renderOrderKanban('orderStatus', ORDER_STATUSES, 'orderstatus-kanban');
  renderOrderKanban('invoiceStatus', INVOICE_STATUSES, 'invoicestatus-kanban');
}

function computeOrder(o){
  const itemsTotal = o.items.reduce((s,it)=> s + (it.qty*it.price), 0);
  const net = itemsTotal - o.discount;
  return { ...o, itemsTotal, net };
}

async function loadOrders(){
  try{
    const list = await fsLoadCollection(ORDER_STORAGE_KEY);
    migrateOrderFields(list);
    return list;
  }catch(e){
    logAppError('โหลดข้อมูลออเดอร์จาก Firebase ไม่สำเร็จ', e);
    alert('โหลดข้อมูลออเดอร์จาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ');
    return [];
  }
}
function migrateOrderFields(list){
  // backfill fields for orders saved before Order/Invoice Status + invoice numbers existed
  const seenPerDate = {};
  list.sort((a,b)=> a.date.localeCompare(b.date)).forEach(o=>{
    if(!o.orderStatus) o.orderStatus = ORDER_STATUSES[0];
    if(!o.invoiceStatus) o.invoiceStatus = INVOICE_STATUSES[0];
    if(!o.tag) o.tag = ORDER_TAGS[0];
    if(!o.invoiceNumber){
      const count = seenPerDate[o.date] || 0;
      const [y,m,d] = o.date.split('-').map(Number);
      o.invoiceNumber = `ATSC-${dateHashCode(d,m,y)}-${String(count+1).padStart(3,'0')}`;
      seenPerDate[o.date] = count + 1;
    }else{
      seenPerDate[o.date] = (seenPerDate[o.date]||0) + 1;
    }
  });
}
async function saveOrders(list){
  try{
    await fsSaveCollection(ORDER_STORAGE_KEY, list);
  }catch(e){
    logAppError('บันทึกออเดอร์ไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}

function getFilteredOrders(){
  return orders.filter(o=>{
    if(orderFilters.from && o.date < orderFilters.from) return false;
    if(orderFilters.to && o.date > orderFilters.to) return false;
    if(orderFilters.orderStatus !== 'all' && o.orderStatus !== orderFilters.orderStatus) return false;
    if(orderFilters.invoiceStatus !== 'all' && o.invoiceStatus !== orderFilters.invoiceStatus) return false;
    if(orderFilters.tag !== 'all' && o.tag !== orderFilters.tag) return false;
    return true;
  }).sort((a,b)=> b.date.localeCompare(a.date));
}

function itemsSummary(items){
  return items.map(it=> `${it.productName} x${it.qty}`).join(', ');
}

function renderOrdersTable(){
  const list = getFilteredOrders().map(computeOrder);
  const tbody = document.getElementById('ordersTbody');
  const table = document.getElementById('ordersTable');
  const empty = document.getElementById('ordersEmpty');

  if(list.length === 0){
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    document.getElementById('orderPaginationTop').innerHTML = '';
    document.getElementById('orderPagination').innerHTML = '';
  }else{
    table.style.display = '';
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(list, orderPage);
    orderPage = page;
    tbody.innerHTML = pageItems.map(o=>{
      const d = new Date(o.date+'T00:00:00');
      const dateLabel = isNaN(d) ? o.date : (d.getDate().toString().padStart(2,'0')+' '+THAI_MONTHS[d.getMonth()+1]+' '+d.getFullYear());
      const osColor = ORDER_STATUS_COLORS[o.orderStatus] || '#999';
      const isColor = INVOICE_STATUS_COLORS[o.invoiceStatus] || '#999';
      const tagColor = ORDER_TAG_COLORS[o.tag] || '#999';
      return `<tr data-id="${o.id}">
        <td>${dateLabel}</td>
        <td style="font-weight:700; color:var(--c-magenta); white-space:nowrap;">${escapeHtml(o.invoiceNumber||'-')}</td>
        <td>${escapeHtml(o.customerName)}</td>
        <td>${escapeHtml(o.platform||'-')}</td>
        <td>${escapeHtml(itemsSummary(o.items))}</td>
        <td class="num">${fmt(o.discount)}</td>
        <td class="num" style="font-weight:700;">${fmt(o.net)}</td>
        <td>
          <select class="order-tag-select" style="background:${tagColor}; color:#fff; border:none; font-weight:700; font-size:11.5px;">
            ${ORDER_TAGS.map(t=>`<option value="${t}" ${t===o.tag?'selected':''}>${t}</option>`).join('')}
          </select>
        </td>
        <td>
          <select class="order-status-select" style="background:${osColor}; color:#fff; border:none; font-weight:700; font-size:11.5px;">
            ${ORDER_STATUSES.map(s=>`<option value="${s}" ${s===o.orderStatus?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        <td>
          <select class="invoice-status-select" style="background:${isColor}; color:#fff; border:none; font-weight:700; font-size:11.5px;">
            ${INVOICE_STATUSES.map(s=>`<option value="${s}" ${s===o.invoiceStatus?'selected':''}>${s}</option>`).join('')}
          </select>
        </td>
        <td style="white-space:nowrap;">
          <button class="btn-icon order-edit-btn" title="แก้ไข">✏️</button>
          <button class="btn-icon order-del-btn" title="ลบ">🗑️</button>
        </td>
      </tr>`;
    }).join('');

    tbody.querySelectorAll('.order-tag-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        updateOrderStatusField(id, 'tag', e.target.value);
      });
    });

    tbody.querySelectorAll('.order-status-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        updateOrderStatusField(id, 'orderStatus', e.target.value);
      });
    });
    tbody.querySelectorAll('.invoice-status-select').forEach(sel=>{
      sel.addEventListener('change', (e)=>{
        const id = e.target.closest('tr').dataset.id;
        updateOrderStatusField(id, 'invoiceStatus', e.target.value);
      });
    });
    renderPaginationControls(['orderPaginationTop','orderPagination'], page, totalPages, (p)=>{ orderPage = p; renderOrdersTable(); });
  }
  document.getElementById('orderRowCount').textContent = list.length;
  document.getElementById('orderFootDiscount').textContent = fmt(list.reduce((s,o)=>s+o.discount,0));
  document.getElementById('orderFootTotal').textContent = fmt(list.reduce((s,o)=>s+o.net,0));
}

/* ---- Order item row: searchable product autocomplete backed by PRODUCTS catalog ---- */

function addItemRow(item){
  const container = document.getElementById('orderItemsContainer');
  const row = document.createElement('div');
  row.className = 'order-item-row';
  row.dataset.rowId = item ? item.id : itemUid();
  row.dataset.productId = item ? (item.productId || '') : '';

  const initialName = item ? escapeHtml(item.productName) : '';
  const initialPriceLabel = item ? `฿${fmt(item.price)}/ชิ้น` : 'เลือกสินค้าก่อน';
  const initialQty = item ? item.qty : '';

  row.innerHTML = `
    <div class="item-autocomplete">
      <input type="text" class="item-search" placeholder="พิมพ์เพื่อค้นหาสินค้า..." value="${initialName}" autocomplete="off">
      <div class="item-suggestions"></div>
    </div>
    <div class="item-price-label">${initialPriceLabel}</div>
    <input type="number" class="item-qty" min="1" step="1" value="${initialQty}" placeholder="จำนวน" ${item ? '' : 'disabled'}>
    <div class="subtotal">0</div>
    <button type="button" class="remove-item" title="ลบรายการนี้">✕</button>
  `;
  container.appendChild(row);

  const searchInput = row.querySelector('.item-search');
  const suggestionsBox = row.querySelector('.item-suggestions');
  const priceLabel = row.querySelector('.item-price-label');
  const qtyInput = row.querySelector('.item-qty');

  function selectProduct(p){
    row.dataset.productId = p.id;
    searchInput.value = p.name;
    priceLabel.textContent = `฿${fmt(p.price)}/ชิ้น`;
    qtyInput.disabled = false;
    if(!qtyInput.value) qtyInput.value = '';
    suggestionsBox.classList.remove('show');
    recalcOrderPreview();
  }

  function renderSuggestions(query){
    const q = query.trim().toLowerCase();
    const matches = PRODUCTS.filter(p=>
      p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)
    ).slice(0, 8);
    if(PRODUCTS.length === 0){
      suggestionsBox.innerHTML = `<div class="item-suggestion no-match">ยังไม่มีสินค้าในระบบ ไปเพิ่มที่หน้า "จัดการสินค้า" ก่อนนะคะ</div>`;
    }else if(matches.length === 0){
      suggestionsBox.innerHTML = `<div class="item-suggestion no-match">ไม่พบสินค้าที่ตรงกับ "${escapeHtml(query)}"</div>`;
    }else{
      suggestionsBox.innerHTML = matches.map(p=>
        `<div class="item-suggestion" data-id="${p.id}">
          <span class="s-name">${escapeHtml(p.name)}</span>
          <span class="s-meta">${escapeHtml(p.sku)} · ฿${fmt(p.price)} · สต๊อก ${p.stock}</span>
        </div>`
      ).join('');
      suggestionsBox.querySelectorAll('.item-suggestion').forEach(el=>{
        el.addEventListener('mousedown', (e)=>{
          e.preventDefault();
          const p = PRODUCTS.find(x=>x.id===el.dataset.id);
          if(p) selectProduct(p);
        });
      });
    }
    suggestionsBox.classList.add('show');
  }

  searchInput.addEventListener('focus', ()=> renderSuggestions(searchInput.value));
  searchInput.addEventListener('input', ()=>{
    row.dataset.productId = '';
    priceLabel.textContent = 'เลือกสินค้าก่อน';
    qtyInput.disabled = true;
    renderSuggestions(searchInput.value);
    recalcOrderPreview();
  });
  searchInput.addEventListener('blur', ()=>{
    setTimeout(()=> suggestionsBox.classList.remove('show'), 150);
  });

  qtyInput.addEventListener('input', recalcOrderPreview);
  row.querySelector('.remove-item').addEventListener('click', ()=>{
    row.remove();
    recalcOrderPreview();
  });

  recalcOrderPreview();
}

function recalcOrderPreview(){
  const rows = document.querySelectorAll('#orderItemsContainer .order-item-row');
  let itemsTotal = 0;
  rows.forEach(row=>{
    const productId = row.dataset.productId;
    const product = PRODUCTS.find(p=>p.id===productId);
    const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
    const price = product ? product.price : 0;
    const subtotal = qty * price;
    row.querySelector('.subtotal').textContent = fmt(subtotal);
    itemsTotal += subtotal;
  });
  const discount = -Math.abs(parseFloat(document.getElementById('orderDiscount').value)||0);
  const net = itemsTotal + discount;
  document.getElementById('orderPreviewItemsTotal').textContent = fmt(itemsTotal);
  document.getElementById('orderPreviewNet').textContent = fmt(net);
}

let orderEditingSnapshotItems = []; // items of the order being edited, for stock restore

function updateOrderInvoicePreview(){
  const date = document.getElementById('orderDate').value;
  const preview = document.getElementById('orderInvoicePreview');
  if(!date){ preview.textContent = '-'; return; }
  if(orderEditingId && date === orderEditingOriginalDate){
    const order = orders.find(o=>o.id===orderEditingId);
    preview.textContent = order ? order.invoiceNumber : '-';
  }else{
    preview.textContent = generateInvoiceNumber(date, orderEditingId);
  }
}

function openOrderModal(order){
  orderEditingId = order ? order.id : null;
  orderEditingOriginalDate = order ? order.date : null;
  orderEditingSnapshotItems = order ? JSON.parse(JSON.stringify(order.items)) : [];
  document.getElementById('orderModalTitle').textContent = order ? 'แก้ไขออเดอร์' : 'เพิ่มออเดอร์';
  document.getElementById('orderId').value = order ? order.id : '';
  document.getElementById('orderDate').value = order ? order.date : new Date().toISOString().slice(0,10);
  document.getElementById('orderPlatform').value = order ? (order.platform||'') : '';
  document.getElementById('orderCustomerName').value = order ? order.customerName : '';
  document.getElementById('orderCustomerAddress').value = order ? order.customerAddress : '';
  document.getElementById('orderDiscount').value = order ? Math.abs(order.discount) : 0;
  document.getElementById('orderNote').value = order ? (order.note||'') : '';

  const osSel = document.getElementById('orderOrderStatus');
  osSel.innerHTML = ORDER_STATUSES.map(s=>`<option value="${s}">${s}</option>`).join('');
  osSel.value = order ? order.orderStatus : ORDER_STATUSES[0];

  const isSel = document.getElementById('orderInvoiceStatus');
  isSel.innerHTML = INVOICE_STATUSES.map(s=>`<option value="${s}">${s}</option>`).join('');
  isSel.value = order ? order.invoiceStatus : INVOICE_STATUSES[0];

  document.getElementById('orderTag').value = order ? order.tag : ORDER_TAGS[0];

  updateOrderInvoicePreview();

  const container = document.getElementById('orderItemsContainer');
  container.innerHTML = '';
  if(order && order.items.length){
    order.items.forEach(it=> addItemRow(it));
  }else{
    addItemRow(null);
  }
  recalcOrderPreview();
  document.getElementById('orderModalOverlay').classList.add('show');
}
function closeOrderModal(){
  document.getElementById('orderModalOverlay').classList.remove('show');
}

function adjustStock(items, sign){
  // sign = +1 to restore stock, -1 to deduct stock
  items.forEach(it=>{
    const product = PRODUCTS.find(p=>p.id===it.productId);
    if(product) product.stock = product.stock + sign * it.qty;
  });
}

async function saveOrderModal(){
  const date = document.getElementById('orderDate').value;
  const platform = document.getElementById('orderPlatform').value.trim();
  const customerName = document.getElementById('orderCustomerName').value.trim();
  const customerAddress = document.getElementById('orderCustomerAddress').value.trim();
  const discount = -Math.abs(parseFloat(document.getElementById('orderDiscount').value)||0);
  const note = document.getElementById('orderNote').value.trim();
  const orderStatus = document.getElementById('orderOrderStatus').value;
  const invoiceStatus = document.getElementById('orderInvoiceStatus').value;
  const tag = document.getElementById('orderTag').value;

  if(!date){ alert('กรุณาเลือกวันที่'); return; }
  if(!customerName){ alert('กรุณากรอกชื่อผู้รับ'); return; }
  if(!customerAddress){ alert('กรุณากรอกที่อยู่ผู้รับ'); return; }

  const rows = document.querySelectorAll('#orderItemsContainer .order-item-row');
  const items = [];
  let hasInvalidRow = false;
  rows.forEach(row=>{
    const productId = row.dataset.productId;
    const qty = parseFloat(row.querySelector('.item-qty').value) || 0;
    const product = PRODUCTS.find(p=>p.id===productId);
    if(productId && product && qty > 0){
      items.push({ id: row.dataset.rowId, productId, productName: product.name, qty, price: product.price });
    }else if(row.querySelector('.item-search').value.trim()){
      hasInvalidRow = true;
    }
  });
  if(items.length === 0){ alert('กรุณาเลือกสินค้าและกรอกจำนวนอย่างน้อย 1 รายการ'); return; }
  if(hasInvalidRow){ if(!confirm('มีบางรายการยังเลือกสินค้าไม่ครบ (จะไม่ถูกบันทึก) ต้องการดำเนินการต่อไหมคะ?')) return; }

  const id = orderEditingId || orderUid();
  let invoiceNumber;
  if(orderEditingId && date === orderEditingOriginalDate){
    const existing = orders.find(o=>o.id===orderEditingId);
    invoiceNumber = existing ? existing.invoiceNumber : generateInvoiceNumber(date, orderEditingId);
  }else{
    invoiceNumber = generateInvoiceNumber(date, orderEditingId);
  }
  const orderData = { id, date, platform, customerName, customerAddress, discount, note, items, orderStatus, invoiceStatus, tag, invoiceNumber };

  // stock adjustment: restore old quantities first (if editing), then deduct new quantities
  if(orderEditingId){
    adjustStock(orderEditingSnapshotItems, +1);
  }
  adjustStock(items, -1);
  await saveProducts(PRODUCTS);

  if(orderEditingId){
    orders = orders.map(o=> o.id === id ? orderData : o);
  }else{
    orders.push(orderData);
  }
  await saveOrders(orders);
  closeOrderModal();
  renderOrdersTable();
  renderProductsTable();
  renderStockAlerts();
  updateNotificationBadge();
}

async function deleteOrder(id){
  if(!confirm('ลบออเดอร์นี้ใช่ไหมคะ? (สต๊อกสินค้าจะถูกคืนกลับให้อัตโนมัติ)')) return;
  const order = orders.find(o=>o.id===id);
  if(order){
    adjustStock(order.items, +1);
    await saveProducts(PRODUCTS);
  }
  orders = orders.filter(o=>o.id!==id);
  await saveOrders(orders);
  renderOrdersTable();
  renderProductsTable();
  renderStockAlerts();
  updateNotificationBadge();
}

function populateOrderFilterSelects(){
  const osSel = document.getElementById('orderFilterOrderStatus');
  ORDER_STATUSES.forEach(s=>{
    const o = document.createElement('option'); o.value = s; o.textContent = s; osSel.appendChild(o);
  });
  const isSel = document.getElementById('orderFilterInvoiceStatus');
  INVOICE_STATUSES.forEach(s=>{
    const o = document.createElement('option'); o.value = s; o.textContent = s; isSel.appendChild(o);
  });
}

function initOrderFilterListeners(){
  populateOrderFilterSelects();
  document.getElementById('orderFilterFrom').addEventListener('change', e=>{ orderFilters.from = e.target.value; orderPage = 1; renderOrdersTable(); });
  document.getElementById('orderFilterTo').addEventListener('change', e=>{ orderFilters.to = e.target.value; orderPage = 1; renderOrdersTable(); });
  document.getElementById('orderFilterOrderStatus').addEventListener('change', e=>{ orderFilters.orderStatus = e.target.value; orderPage = 1; renderOrdersTable(); });
  document.getElementById('orderFilterInvoiceStatus').addEventListener('change', e=>{ orderFilters.invoiceStatus = e.target.value; orderPage = 1; renderOrdersTable(); });
  document.getElementById('orderFilterTag').addEventListener('change', e=>{ orderFilters.tag = e.target.value; orderPage = 1; renderOrdersTable(); });
  document.getElementById('btnClearOrderFilter').addEventListener('click', ()=>{
    orderFilters = { from:"", to:"", orderStatus:"all", invoiceStatus:"all", tag:"all" };
    document.getElementById('orderFilterFrom').value = '';
    document.getElementById('orderFilterTo').value = '';
    document.getElementById('orderFilterOrderStatus').value = 'all';
    document.getElementById('orderFilterInvoiceStatus').value = 'all';
    document.getElementById('orderFilterTag').value = 'all';
    orderPage = 1;
    renderOrdersTable();
  });
}

/* ---- Thai font for PDF (Sarabun, embedded, supports Thai + Latin + digits) ---- */
const SARABUN_REGULAR_B64 = "AAEAAAAPAIAAAwBwRFNJRwAAAAEAAWBkAAAACEdERUYtZC3gAAAA/AAAAJJHUE9Tl3fZ3wAAAZAAAFYYR1NVQoENTAMAAFeoAAALNE9TLzJfFZJ7AABi3AAAAGBjbWFwfii2pAAAYzwAAAggZ2FzcAAAABAAAWBcAAAACGdseWYUcTpMAABrXAAAw4ZoZWFkEJFVvwABLuQAAAA2aGhlYQZtBkgAAS8cAAAAJGhtdHiqHDUOAAEvQAAAC85sb2NhCz4+HwABOxAAAAYUbWF4cAMYAN0AAUEkAAAAIG5hbWX+jCYuAAFBRAAABrRwb3N0lAy++wABR/gAABhiAAEAAAAMAAAAAABqAAIADwAEAIgAAQCKAPUAAQD3ASgAAQEqAaUAAQGnAagAAgGwAbsAAQG+AeYAAQHpAekAAQJXAloAAQJcAl4AAQJgAmAAAQJjAmYAAQJpAmkAAQKwAsMAAwLdAwgAAwACAAYCsAK7AAICvQLAAAECwgLDAAEC3QL8AAIC/QMCAAEDAwMIAAIAAAABAAAACgCEAZoAA0RGTFQAFGxhdG4AJHRoYWkAagAEAAAAAP//AAMAAAAGAAwAFgADQ0FUIAAiTU9MIAAuUk9NIAA6AAD//wADAAEABwANAAD//wADAAIACAAOAAD//wADAAMACQAPAAD//wADAAQACgAQAAQAAAAA//8AAwAFAAsAEQASa2VybgBua2VybgB0a2VybgB6a2VybgCAa2VybgCGa2VybgCMbWFyawCSbWFyawCcbWFyawCmbWFyawCwbWFyawC6bWFyawDEbWttawDObWttawDabWttawDmbWttawDybWttawD+bWttawEKAAAAAQAAAAAAAQAAAAAAAQAAAAAAAQAAAAAAAQAAAAAAAQAAAAAAAwABAAIAAwAAAAMAAQACAAMAAAADAAEAAgADAAAAAwABAAIAAwAAAAMAAQACAAMAAAADAAEAAgADAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAgAEgAgACgAMAA4AEAASABQAAIACAAEAEYjNCk0LNwABAAAAAEs/AAEAAAAAS8IAAQAAAABRg4ABgEAAAFKBgAGAgAAAUp6AAYBAAABTAYABgIAAAFMgAABTlYABAAAAKMBUAFWAaQB8gJAAo4C3AMqA3gDxgQUBGIEsAT+BUwFmgXoBjYGhAbSByAHbge8CAoIWAhiCHgIjgikCLoI0AlKCVQJXgmkCaoJ2AoGCjQKYgqQCr4K7AsaCzQLTgtoC4ILnAu2C9AL6gwEDB4MOAxSDGwMhgygDLoM1AzuDQgNIg08DVYNcA2KDiwOOg5IDlYOZA5yDoAOjg6cDqoOuA7GDtQO4g7oDzYPhA/SECAQbhC8FGIUbBTKFSgVhhXkGFIYeBieGPgZBhkUGSIZMBk+GWQZihmwGdYZ/BoiGkgabhqUGroa4BsGGywbUht4G54bxB0iHUgdVh1kHXIdgB2qHdQd3h3wHgIeFB4mHjgeSh5cHm4egB6SHrge8h78HxYfMB9KH2Qffh+YH7IfwB/OH9wf6h/4IAYgFCBiIfwiXiKsIsIi2AABAkf/zgATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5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AIH/zgCC/84Ag//OAIT/zgCF/84Ahv/OAIf/zgCI/84Alf/iAJb/4gCX/+IAmP/iAJn/4gCa/+IAm//iANT/sADV/7AA1v+wANf/sADY/7AA2f+wANr/sADb/7AA3P+wAN3/sADe/7AA3/+wAOD/sADh/7AA4v+wAOP/sADk/7AA5f+wAOb/sADn/7AA6P+wAOn/sADq/7AA6/+wAOz/sADt/7AA8P+wAPH/sADy/7AA8/+wAPT/sAD2/7AA9/+wAPj/sAD5/7AA+v+wAPz/sAD9/7AA/v+wAP//sAEA/7ABAf+wAQL/sAED/7ABBP+wAQX/sAEG/7ABB/+wAQj/sAEJ/7ABCv+wAQv/sAEM/7ABEP+wARH/sAES/7ABE/+wART/sAEV/7ABKf+wASr/sAEr/7ABOf/OATv/zgE8/84BPf/OAT7/zgE//84BQP/OAUH/zgFC/84BQ//OAUX/xAFG/8QBR//EAUj/xAFJ/8QBSv/EAUv/xAFM/8QBTf/EAU7/xAFP/8QBUP/EAVH/xAFS/8QBU//EAVT/xAFV/8QBVv/EAVf/xAFY/8QBWf/EAVr/xAFb/8QBXP/EAV7/zgFi/84BY//OAWT/zgFl/84BZv/OAWf/zgFp/84Bav/OAWv/zgFs/84Bbf/OAW7/zgFv/84BcP/YAXL/zgFz/84BdP/OAXX/zgF2/84Bd//OAXj/zgF6/84Be//OAXz/zgF9/84Bfv/OAX//zgGA/84Bgf/OAYL/zgGD/84BhP/OAYX/zgGG/84Bh//OAYj/zgGJ/84Biv/OAYv/zgGM/84Bjf/OAY7/zgGP/84BkP/OAZH/xAGT/84BlP/OAZX/zgGW/84Bl//OAZn/zgGa/84Bm//OAZz/zgGd/84Bnv/OAZ//zgGg/84Bov/YAaP/2AGk/9gBp//YAaj/2AHw/7ACI/+cAiT/nAIn/5wAAgIj/7ACJP+wABcABP+cAB//2AA+/9gAWP/EAHD/2ADT/8QA7//EAPX/xAD7/8QBDv/YAQ//xAEp/9gBOP/YAUT/xAFo/9gBcf/YAXn/zgGR/84Bkv/OAZf/zgGY/84Bof/YAiT/nAAXAAT/nAAf/9gAPv/YAFj/xABw/9gA0//EAO//xAD1/8QA+//EAQ7/2AEP/8QBKf/YATj/2AFE/8QBaP/YAXH/2AF5/84Bkf/OAZL/zgGX/84BmP/OAaH/2AIk/5wAFwAE/5wAH//YAD7/2ABY/8QAcP/YANP/xADv/8QA9f/EAPv/xAEO/9gBD//EASn/2AE4/9gBRP/EAWj/2AFx/9gBef/OAZH/zgGS/84Bl//OAZj/zgGh/9gCJP+cABcABP+cAB//2AA+/9gAWP/EAHD/2ADT/8QA7//EAPX/xAD7/8QBDv/YAQ//xAEp/9gBOP/YAUT/xAFo/9gBcf/YAXn/zgGR/84Bkv/OAZf/zgGY/84Bof/YAiT/nACbACD/2AAh/9gAIv/YACP/2AAk/9gAP//YAED/2ABB/9gAQv/YAEP/2ABE/9gAcf/YAHL/2ABz/9gAdP/YAHX/2AB2/9gAd//YAHj/2AB5/9gAev/YAHv/2AB8/9gAff/YAH7/2AB//9gAgP/YAIH/2ACC/9gAg//YAIT/2ACF/9gAhv/YAIf/2ACI/9gA1P/OANX/zgDW/84A1//OANj/zgDZ/84A2v/OANv/zgDc/84A3f/OAN7/zgDf/84A4P/OAOH/zgDi/84A4//OAOT/zgDl/84A5v/OAOf/zgDo/84A6f/OAOr/zgDr/84A7P/OAO3/zgDw/84A8f/OAPL/zgDz/84A9P/OAPb/zgD3/84A+P/OAPn/zgD6/84A/P/OAP3/zgD+/84A///OAQD/zgEB/84BAv/OAQP/zgEE/84BBf/OAQb/zgEH/84BCP/OAQn/zgEK/84BC//OAQz/zgFF/8QBRv/EAUf/xAFI/8QBSf/EAUr/xAFL/8QBTP/EAU3/xAFO/8QBT//EAVD/xAFR/8QBUv/EAVP/xAFU/8QBVf/EAVb/xAFX/8QBWP/EAVn/xAFa/8QBW//EAVz/xAFy/+IBc//iAXT/4gF1/+IBdv/iAXf/4gF4/+IBev/iAXv/4gF8/+IBff/iAX7/4gF//+IBgP/iAYH/4gGC/+IBg//iAYT/4gGF/+IBhv/iAYf/4gGI/+IBif/iAYr/4gGL/+IBjP/iAY3/4gGO/+IBj//iAZD/4gGR/84Bk//OAZT/zgGV/84Blv/OAZn/ugGa/7oBm/+6AZz/ugGd/7oBnv+6AZ//ugGg/7oACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iABYAvf+wAL//xADA/8QAwf/EAML/xADE/7AAxf+wAMb/sADH/7AAyP+wAMn/sADK/7AAy/+wAMz/sAGZ/9gBmv/YAZv/2AGc/9gBnf/YAZ7/2AGf/9gBoP/YAAMAvf/YAL7/2ADE/8QAAwC9/9gAvv/YAMT/xAADAL3/2AC+/9gAxP/EAAMAvf/YAL7/2ADE/8QAAwC9/9gAvv/YAMT/xAAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IAVwDU/9gA1f/YANb/2ADX/9gA2P/YANn/2ADa/9gA2//YANz/2ADd/9gA3v/YAN//2ADg/9gA4f/YAOL/2ADj/9gA5P/YAOX/2ADm/9gA5//YAOj/2ADp/9gA6v/YAOv/2ADs/9gA7f/YAPD/2ADx/9gA8v/YAPP/2AD0/9gA9v/YAPf/2AD4/9gA+f/YAPr/2AD8/9gA/f/YAP7/2AD//9gBAP/YAQH/2AEC/9gBA//YAQT/2AEF/9gBBv/YAQf/2AEI/9gBCf/YAQr/2AEL/9gBDP/YARD/2AER/9gBEv/YARP/2AEU/9gBFf/YAUX/2AFG/9gBR//YAUj/2AFJ/9gBSv/YAUv/2AFM/9gBTf/YAU7/2AFP/9gBUP/YAVH/2AFS/9gBU//YAVT/2AFV/9gBVv/YAVf/2AFY/9gBWf/YAVr/2AFb/9gBXP/YAfD/2AIj/8QCJP/EAif/xAAJAL3/2ADF/8QAxv/EAMf/xADI/8QAyf/EAMr/xADL/8QAzP/EAAMAvf+wAL7/xADE/7AAAwC9/7AAvv/EAMT/sAADAL3/sAC+/8QAxP+wAAMAvf+wAL7/xADE/7AACgCe/8QAvf+mAL7/ugDE/8QA0//YAO//2AD1/9gA+//YAUT/2AGY/+IACgCe/8QAvf+mAL7/ugDE/8QA0//YAO//2AD1/9gA+//YAUT/2AGY/+IAAgGR/+IBkv/sAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IADgCe/8QAn//EAKD/xACh/8QAov/EAKP/xACk/8QAvf/EAL7/xAC//8QAwP/EAMH/xADC/8QAw//OAAICI//EAiT/xAAGAJ7/xAC9/84Avv/YAMP/2ADE/8QA+wAUAAYAnv/EAL3/zgC+/9gAw//YAMT/xAD7ABQABgCe/8QAvf/OAL7/2ADD/9gAxP/EAPsAFAAGAJ7/xAC9/84Avv/YAMP/2ADE/8QA+wAUAAYAnv/EAL3/zgC+/9gAw//YAMT/xAD7ABQABgCe/8QAvf/OAL7/2ADD/9gAxP/EAPsAFAAGAJ7/xAC9/84Avv/YAMP/2ADE/8QA+wAUAAMAvf/EAL7/xADE/7AAAwC9/8QAvv/EAMT/sAADAL3/xAC+/8QAxP+wAAMAvf/EAL7/xADE/7AAAwC9/8QAvv/EAMT/sAADAL3/xAC+/8QAxP+wAAMAvf/EAL7/xADE/7AAEwCf/7AAoP+wAKH/sACi/7AAo/+wAKT/sAC9/84Av//OAMD/zgDB/84Awv/OAMX/xADG/8QAx//EAMj/xADJ/8QAyv/EAMv/xADM/8QAZgAF/5wABv+cAAf/nAAI/5wACf+cAAr/nAAL/5wADP+cAA3/nAAO/5wAD/+cABD/nAAR/5wAEv+cABP/nAAU/5wAFf+cABb/nAAX/5wAGP+cABn/nAAa/5wAG/+cABz/nAAd/5wAWf+wAJ//2ACg/9gAof/YAKL/2ACj/9gApP/YAL3/xAC//84AwP/OAMH/zgDC/84Aw//OAMX/xADG/8QAx//EAMj/xADJ/8QAyv/EAMv/xADM/8QA1P/YANX/2ADW/9gA1//YANj/2ADZ/9gA2v/YANv/2ADc/9gA3f/YAN7/2ADf/9gA4P/YAOH/2ADi/9gA4//YAOT/2ADl/9gA5v/YAOf/2ADo/9gA6f/YAOr/2ADr/9gA7P/YAO3/2ADw/9gA8f/YAPL/2ADz/9gA9P/YAPb/2AD3/9gA+P/YAPn/2AD6/9gA/P/iAP3/4gD+/+IA///iAQD/4gEB/+IBAv/iAQP/4gEE/+IBBf/iAQb/4gEH/+IBCP/iAQn/4gEK/+IBC//iAQz/4gIj/8QCJP/EAif/xAAYAJ//2ACg/9gAof/YAKL/2ACj/9gApP/YAL3/zgC//84AwP/OAMH/zgDC/84Axf+wAMb/sADH/7AAyP+wAMn/sADK/7AAy/+wAMz/sAD2/9gA9//YAPj/2AD5/9gA+v/YABMAn//sAKD/7ACh/+wAov/sAKP/7ACk/+wAvf/YAL//2ADA/9gAwf/YAML/2ADF/9gAxv/YAMf/2ADI/9gAyf/YAMr/2ADL/9gAzP/YAAUAnv+cAL3/nADE/5wBkf/EAZL/xAAFAJ7/nAC9/5wAxP+cAZH/xAGS/8QABQCe/5wAvf+cAMT/nAGR/8QBkv/EAAIsIAAEAAAt3i6EABQAJgAA/+L/4v/Y/8T/xP+c/8T/4v/i/+L/4v/i/7D/2P+w/9j/zv/i/9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/xP/OAAAAAAAAAAAAAAAAAAAAAAAA/8QAAAAA/9j/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/E/9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/87/zv/YAAAAAP/O/87/2P/E/8T/xP/EAAD/2P+c/5z/zgAA/5wAAAAA/87/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/i/84AAP+S/+L/sP+c/+z/7P/s/+z/7P+wAAD/sP+w/5z/sP/EAAAAAP/iAAD/4v/YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/9j/2AAAAAAAAAAAAAAAAAAAAAAAAP/i//YAAP/i/9gAAAAAAAAAAP/YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/Y/8QAAAAAAAAAAAAAAAAAAAAAAAD/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/iAAAAAAAAAAAAAAAAAAAAAAAA/+IAAAAA/+IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2AAAAAAAAAAAAAAAAP+w/8T/sP+w/7AAAP/E/9j/2AAAAAD/xP/E/8QAAAAAAAD/2AAA/8T/xP/Y/7r/7P+c/87/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2AAAAAD/2AAAAAAAAP/Y/9gAAAAAAAAAAAAA/8T/xP/E/8T/xAAA/87/zv/OAAAAAP/O/5z/xP/Y/9gAAAAAAAD/xP/YAAD/2P/YAAD/zgAAAAD/2AAAAAD/zv/Y/+IAAAAAAAAAAP/E/8T/xP/E/8QAAP/E/7D/xAAAAAD/xP/E/7D/xP/EAAAAAAAA/7D/xP/E/8T/zv+c/7AAAP+cAAD/ugAAAAAAAAAAAAAAAAAA/9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/7AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/5z/2AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/i/+z/7P/sAAAAAAAAAAD/2AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+L/4v/i/+IAAP/iAAAAAAAAAAAAAAAAAAD/sP/EAAAAAAAAAAAAAAAAAAAAAP/sAAAAAAAAAAAAAAAAAAAAAP/Y/+L/4gAAAAAAAAAA/7D/sP+w/7D/xAAA/87/zv/OAAAAAAAA/87/xP/Y/84AAAAAAAD/sP/O/87/zv/YAAAAAAAAAAAAAAAAAAAAAP/2AAAAAAAAAAAAAP/s/+z/7P/s/+wAAAAAAAAAAAAAAAAAAP/iAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/9j/2AAAAAAAAAAAAAD/zv/i/+L/2P/iAAD/4v/O/7oAAAAAAAAAAAAA/+L/4gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/7P/s/+z/7AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAImhAAEAAApripOABcAFAAA/8T/sP/E/8QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+z/4v/iAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2P/EAAD/2AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/8T/sP/s/7D/7P/i/+L/2AAUABT/zv/iAAAAAAAAAAAAAAAAAAAAAP/E/7AAAP+wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/uv/EAAD/pv/iAAAAAAAAAAAAAAAAAAD/xP/Y/9j/2P/s/+wAAAAA/7r/sAAA/7oAAAAAAAAAAAAAAAAAAAAA/8QAAAAAAAAAAAAAAAAAAP/E/7oAAP/E//b/4v/i/9gAAAAAAAD/9v/EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/2/+L/4gAAAAAAAAAA/+wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2AAAAAAAAP/Y/8QAAP/OAAAAAP/iAAAAAAAA/9gAAP/EAAAAAAAAABQAAAAAAAD/xP+wAAD/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/87/sAAAAAAAAAAAAAD/sAAAAAAAAAAA/9j/2AAA/9j/7AAA/7oAAP/O/8QAAAAAAAD/2P/Y/7AAAAAA/8QAAP/Y/+IAAP/2//b/9v+wAAAAAAAAAAAAAAAAAAAAAAAA/9gAAAAAAAAAAP/Y/9j/2P/i/9gAAAAAAAD/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+IAAAAAAAAAAP/sAAAAAAAAAAD/7P/s/+L/4gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/iAAAAAP/O/8QAAAAAAAAAAAAAAAAAAAAAAAAAAP+wAAAAAAAAAAAAAAAAAAD/zv/EAAAAAAAAAAAAAP+cAAAAAAAAAAD/2P/i/+L/7P/s//b/sAAA/87/sAAAAAAAAAAAAAAAAAAAAAAAAAAA/9gAAAAA/+IAAAAAAAAAAP/Y/9gAAAAAAAAAAAAAAAAAAAAAAAAAAP/sAAAAAAAAAAAAAAAAAAIjIgAEAAAnRidQAAMABQAA/87/sAAAAAAAAAAAAAD/4v/iAAAAAAAA/+L/4gABIwAjFgADAAwBCgA/AAEBWgABAVoAAQFaAAEBWgABAVoAAQFaAAEBWgABAVoAAQFaAAEBWgABAVoAAQFaAAIBeAAAAUgAAAFIAAABSAAAAUgAAAFIAAABSAABAWAAAQFmAAEBbAABAXIAAQFmAAEBYAABAXIAAQFmAAEBYAABAXIAAQFmAAEBYAABAXIAAQFgAAEBcgABAWYAAQFgAAEBZgABAWAAAQFgAAEBZgABAWAAAQFmAAEBYAABAWYAAQFgAAEBZgABAWAAAQFgAAEBYAABAWAAAQFgAAABTgAAAVQAAAFOAAABVAAAAU4AAAFUAAEBZgABAWYAAQFmAAEBZgABAWYAAQFmAAwAgACGAEoAjACSAEoAgACGAEoAmACeAEoApACqALAAtgC8AEoAwgDIAEoAzgDUAEoA2gDgAEoA5gDsAEoA8gD4AEoA/gEEAEoAAQAAAAAAAf+2AAAAAf+2/xUAAQAAAfQAAf+2AkAAAf8qAkAAAf+1AkAAAf+2A7gAAf+5AU8AAQFYAAAAAQFQArwAAQEPAEYAAQEPAjoAAQEJAAAAAQEJArwAAQET/4UAAQEJAuYAAQIEAfQAAQF6AAAAAQFyArwAAQFRAAAAAQFRArwAAQGQAAAAAQGQArwAAQErAAAAAQErArwAAQFCAAAAAQFCArwAAQEkAAAAAQEkArwAAQEhAAAAAQEhArwAASEeIS4ABAAMAQ4AQAACDg4AAg4OAAIODgACDg4AAg4OAAIODgACDg4AAg4OAAIODgACDg4AAg4OAAIODgADDiwAAA38AAAN/AAADfwAAA38AAEN/AAADfwAAA38AAIOFAACDhoAAg4gAAIOJgACDhoAAg4UAAIOJgACDhoAAg4UAAIOJgACDhoAAg4UAAIOJgACDhQAAg4mAAIOGgACDhQAAg4aAAIOFAACDhQAAg4aAAIOFAACDhoAAg4UAAIOGgACDhQAAg4aAAIOFAACDhQAAg4UAAIOFAACDhQAAA4CAAAOCAAADgIAAA4IAAAOAgAADggAAg4aAAIOGgACDhoAAg4aAAIOGgACDhoBnw0wDTYNPAz6DTANNg1CDPoNMA02DUgM+g0wDTYNTgz6DVQNNg1IDPoNMA02DU4M+g0wDTYNWgz6DTANNg1gDPoNMA02DWYM+g0wDTYNZgz6DTANNg1sDPoNVA02DWYM+g0wDTYNbAz6DTANNg1sDPoNMA02DXIM+g0wDTYNeAz6DVQNNg08DPoNMA02DUIM+g0wDTYNfgz6DTANNg2EDPoNMA02DTwM+g0wDTYNigz6DTANNg2KDPoNMA02DZAM+g2WDPoNnAz6DZYM+g2iDPoNqAz6Da4M+g20DPoNugz6DbQM+g3ADPoNtAz6DcYM+g3MDPoM+gz6DbQM+g3GDPoNtAz6DdIM+g3YDPoN3gz6DeQM+g3qDPoN2Az6DfAM+g3kDPoN6gz6DfYM+g3eDPoN/Az6Dd4M+g4CDggODgz6DgIOCA4UDPoOAg4IDhoM+g4CDggOIAz6DgIOCA4gDPoOAg4IDiYM+g4sDggOIAz6DgIOCA4mDPoOAg4IDiYM+g4CDggOMgz6DgIOCA44DPoOAg4IDjgM+g4sDggODgz6DgIOCA4UDPoOAg4IDj4M+g4CDggORAz6DgIOCA4ODPoOAg4IDkoM+g5QDPoOVgz6DlwM+g5iDPoOXAz6DmgM+g5cDPoObgz6DlwM+g5uDPoOdAz6DmIM+g5cDPoOegz6DlwM+g6ADPoOhgz6DowM+g6SDPoOmAz6Dp4M+g6MDPoOhgz6DqQM+g6qDPoOjAz6DrAOtg68DPoOwg62DsgM+g6wDrYOzgz6DrAOtg7UDPoOsA62DtoM+g6wDrYO2gz6DrAOtg7gDPoOsA62DuAM+g7mDrYOvAz6DrAOtg7ODPoOsA62DuwM+g6wDrYO8gz6DrAOtg68DPoOsA62DvgM+g7+DPoPBAz6Dv4M+g8KDPoPEAz6DxYM+g8cDPoPFgz6DyIM+g8oDy4PIgz6DzQPLg8iDPoPKA8uDzoM+g8oDy4PIgz6DygPLg9ADPoPKA8uD0AM+g9GDy4PTAz6DygPLg8iDPoPKA8uD1IM+g9YDPoPXgz6D1gM+g9kDPoPagz6D2QM+g9wDPoPZAz6D3YM+g98DPoPagz6D2QM+g+CDPoPiAz6D2oM+g+ODPoPagz6D5QM+g9qDPoPZAz6D5oM+g+gD6YPrA+yD6APpg+4D7IPoA+mD74Psg+gD6YPxA+yD6APpg/ED7IPoA+mD8oPsg/QD6YPxA+yD6APpg/KD7IPoA+mD8oPsg+gD6YP1g+yD6APpg/cD7IP0A+mD6wPsg+gD6YPuA+yD6APpg/iD7IPoA+mD6wPsg+gD6YPuA+yD9APpg+sD7IPoA+mD7gPsg+gD6YP4g+yD6APpg/oD7IPoA+mD7gPsg+gD6YP7g+yD6APpg+sD7IPoA+mD7gPsg+gD6YP6A+yD/QM+g/6DPoQAAz6EAYM+hAMD6YQEg+yEBgM+hAeDPoQGAz6ECQM+hAYDPoQKgz6EDAM+hAeDPoQNgz6EB4M+hA2DPoQPAz6EEIM+hAeDPoQSAz6EE4M+hBIDPoQVAz6EEgM+hBaDPoQYAz6DPoM+hBIDPoQWgz6EGYM+hBODPoQSAz6EGwM+hByDPoQTgz6EHgM+hB+DPoQhAz6EIoM+hCQDPoQlgz6EJAM+hCWDPoQkAz6EJwM+hCiDPoM+gz6EKgM+hCWDPoQrgz6EJYM+hC0DPoQlgz6ELoQwBDGEMwQuhDAENIQzBC6EMAQ2BDMELoQwBDeEMwQuhDAEN4QzBC6EMAQ5BDMELoQwBDqEMwQuhDAEPAQzBC6EMAQ9hDMELoQwBD8EMwRAhDAEMYQzBC6EMAQ0hDMELoQwBEIEMwQuhDAEMYQzBC6EMAQ0hDMEQIQwBDGEMwQuhDAENIQzBC6EMARCBDMELoQwBEOEMwQuhDAENIQzBC6EMARFBDMELoQwBDGEMwQuhDAERoQzBC6EMARDhDMESAM+hEmDPoRLAz6ETIM+hEsDPoROAz6ESwM+hE+DPoRLAz6EUQM+hEsDPoROAz6EUoM+hFQDPoRVgz6EVwM+hFWDPoRYgz6EVYM+hFoDPoRVgz6EW4M+hFWDPoRbgz6EXQM+hFcDPoRVgz6EWIM+hFWDPoRegz6EVYM+hGADPoRhgz6EYwM+hGGDPoRkgz6EYYM+hGYDPoRhgz6EZ4M+hGkDPoRjAz6EaoM+hGwDPoRthG8EcIM+hG2EbwRyAz6EbYRvBHODPoRthG8EdQM+hHaEbwRzgz6EbYRvBHUDPoRthG8EeAM+hG2EbwR5gz6EbYRvBHsDPoRthG8EewM+hG2EbwR8gz6EdoRvBHsDPoRthG8EfIM+hG2EbwR8gz6EbYRvBH4DPoRthG8Ef4M+hHaEbwRwgz6EbYRvBHIDPoRthG8EgQM+hIKDPoSEAz6EbYRvBIWDPoRthG8EcIM+hG2EbwSHAz6EbYRvBIcDPoRthG8EiIM+hIoDPoSLgz6EigM+hI0DPoSOgz6EkAM+hJGDPoSTAz6EkYM+hJSDPoSRgz6ElgM+hJeDPoM+gz6EkYM+hJYDPoSRgz6EmQM+hI6DPoSahJwEjoM+hJqEnASOgz6EmoScBJ2DPoSahJwEnwM+hJqEnASChKCEogM+hIKEoISjgz6EgoSghKUDPoSChKCEpoM+hIKEoISmgz6EgoSghKgDPoSphKCEpoM+hIKEoISoAz6EgoSghKgDPoSChKCEqwM+hIKEoISsgz6EgoSghKyDPoSphKCEogM+hIKEoISjgz6EgoSghK4DPoSChKCEr4M+hIKEoISiAz6EgoSghLEDPoSygz6EtAM+hLWDPoS3Az6EuIM+hLoDPoS4gz6Eu4M+hLiDPoS9Az6EuIM+hL0DPoS4gz6EugM+hLiDPoS+gz6EuIM+hMADPoQkAz6EwYM+hCQDPoTBgz6EwwM+hMGDPoQkAz6ExIM+hCuDPoTBgz6ExgTHgz6DPoTJBMqEzAM+hMkEyoPKAz6EyQTKhM2DPoTJBMqEzwM+hMkEyoTPAz6EyQTKhNCDPoTSBMeDPoM+hMkEyoPKAz6EyQTKhNODPoTGBMeDPoM+hMkEyoTVAz6ExgTHgz6DPoTJBMqE1oM+hNgDPoTZgz6E2AM+hNsDPoTcgz6E3gM+hN+DPoTeAz6E3IM+hOEDPoTigz6E5ATlhOKDPoTnBOWE4oM+hOQE5YTogz6E5ATlhOKDPoTkBOWE6gM+hOQE5YTqAz6E64TlhO0DPoTkBOWE4oM+hOQE5YTugz6E8AM+hPGDPoTwAz6E8wM+hPSDPoTzAz6E9gM+hPeDPoT5Az6E8wM+hPqDPoT8Az6E9IM+hPMDPoT9gz6E/wM+hPSDPoUAgz6E9IM+hQIDPoT0gz6E8wM+hQODPoRqhQUFBoUIBGqFBQRsBQgEaoUFBQmFCARqhQUFCwUIBGqFBQULBQgEaoUFBQyFCAUOBQUFCwUIBGqFBQUMhQgEaoUFBQyFCARqhQUFD4UIBGqFBQURBQgFDgUFBQaFCARqhQUEbAUIBGqFBQUShQgEaoUFBQaFCARqhQUEbAUIBQ4FBQUGhQgEaoUFBGwFCARqhQUFEoUIBGqFBQUUBQgDPoUFBRWFCARqhQUFFwUIBGqFBQUGhQgEaoUFBGwFCARqhQUFFAUIBRiDPoUaAz6FG4M+hR0DPoUegz6FIAM+hSGDPoUjAz6FJIM+hSYDPoUkgz6FJ4M+hSSDPoUpAz6FKoM+hSYDPoUsAz6FJgM+hSwDPoUtgz6FLwM+hSYDPoUwgz6FMgM+hTCDPoUzgz6FMIM+hTUDPoU2gz6DPoM+hTCDPoU1Az6FOAM+hTIDPoUwgz6FOYM+hTsDPoUyAz6EYYM+hGMDPoU8gz6FPgU/hTyDPoU+BT+FPIM+hT4FP4VBAz6DPoU/hUKDPoU+BT+FPIM+hUQFP4VFgz6FPgU/hUcDPoU+BT+EJAVIhUoFS4QkBUiEJYVLhCQFSIVNBUuEJAVIhU6FS4QkBUiFToVLhCQFSIVQBUuEJAVIhVGFS4QkBUiFUwVLhCQFSIVUhUuEJAVIhVYFS4QrhUiFSgVLhCQFSIQlhUuEJAVIhVeFS4QkBUiFSgVLhCQFSIQlhUuEK4VIhUoFS4QkBUiEJYVLhCQFSIVXhUuEJAVIhVkFS4QkBUiEJYVLhCQFSIVahUuEJAVIhUoFS4QkBUiFXAVLhCQFSIVZBUuFXYM+hV8DPoVggz6FYgM+hWCDPoVjgz6FYIM+hWUDPoVggz6FZoM+hWCDPoVjgz6FaAM+hWmDPoVrAz6FbIM+hWsDPoVuAz6FawM+hW+DPoVrAz6FcQM+hWsDPoVxAz6FcoM+hWyDPoVrAz6FbgM+hWsDPoV0Az6FawM+hXWDPoV3Az6FeIM+hXcDPoV6Az6FdwM+hXuDPoV3Az6FfQM+hX6DPoV4gz6AAEAAAAAAAH/tgAAAAH/tv8VAAEAAAH0AAH/tgJAAAH/KgJAAAH/tQJAAAH/tgO4AAH/uQFPAAEBKgAAAAECCQAAAAEBKgK8AAEBKgOEAAEBKgN3AAEBKgP6AAEBKv9SAAEBMQQmAAEBKgP4AAEBKgOBAAEBKgPiAAEBKgQBAAEBKgNYAAEBKgPEAAEBKgM3AAEBKgOAAAEBKgNXAAEBkQAAAAEByQK8AAEByQOEAAEBKAAAAAEBKAK8AAEBWAAAAAEBUAK8AAEBUAOEAAEBUAOBAAEBWP8jAAEBUANYAAEBLAAAAAEBOAK8AAEBLgAAAAEBOgK8AAEBOAOBAAEBLP9SAAEBLP+FAAEBJwAAAAEB1wAAAAEBJwK8AAEBJwOEAAEBJwN3AAEBJwOBAAEBJwPiAAEBJ/9SAAEBJwQBAAEBJwNYAAEBJwPEAAEBJwM3AAEBJwNXAAEAgAAAAAEBKwK8AAEBUQAAAAEBUQK8AAEBUQN3AAEBUQOBAAEBUf7vAAEBUQNYAAEBUQM3AAEBUwAAAAEBUwK8AAEBXQAAAAEBXQK8AAEBU/80AAEBUwOBAAEBU/9SAAEAkwAAAAEAkQAAAAEAkwK8AAEBwwAAAAECCQK8AAEAkwOEAAEAkwN3AAEAkwOBAAEAkwNYAAEAk/9SAAEAkwPEAAEAkwM3AAEAkwNXAAEAnwAAAAEA5QK8AAEA5QOBAAEBMAAAAAEBMAK8AAEBMP7vAAEBJQAAAAEAfgK8AAECCQK8AAEAfgOEAAEBJf7vAAEBJf9SAAEAfgM3AAEBJf+FAAEBjwAAAAEBjwK8AAEBj/9SAAEBVQAAAAEBVQK8AAEBVQOEAAEBVQOBAAEBVf7vAAEBVQNYAAEBVf9SAAEBVf76AAEBVf+FAAEBVQNXAAEBSwAAAAEBYQAAAAEBSwK8AAECPwHlAAEBSwOEAAEBSwN3AAEBSwOBAAEBSwPiAAEBS/9SAAEBSwQBAAEBSwNYAAEBSwPEAAEBSwNXAAEBSwM3AAEBIAAAAAEBIAK8AAEBHAAAAAEBHAK8AAEBNwAAAAEBNwK8AAEBIwAAAAEBIwK8AAEBIwOEAAEBIwOBAAEBI/7vAAEBI/9SAAEBIwM3AAEBI/+FAAEBCQAAAAEBCQK8AAEBCQOEAAEBCQOBAAEBCf8jAAEBCf7vAAEBCQNYAAEBCf9SAAEBOQAAAAEBOQK8AAEBTwAAAAEBTwK8AAEBFwAAAAEBFwK8AAEBFwOBAAEBF/8jAAEBF/7vAAEBF/9SAAEBF/+FAAEBSQAAAAEBXQAAAAEBSQK8AAECQwHlAAEBSQOEAAEBSQN3AAEBSQOBAAEBSQNYAAEBSQPWAAEBSQPjAAEBSQPaAAEBSQO2AAEBSf9SAAEBSQPEAAEBSQNXAAEBSQM3AAEBSQOUAAEBLQAAAAEBLQK8AAEBnwAAAAEBnwK8AAEBnwOEAAEBnwOBAAEBnwNYAAEBLwAAAAEBLwK8AAEBHgAAAAEBHgK8AAEBHgOEAAEBHgOBAAEBHgNYAAEBHv9SAAEBHgPEAAEBHgNXAAEBGwAAAAEBGwK8AAEBGwOEAAEBGwOBAAEBGwNYAAEBG/9SAAEBFgAAAAEBFgK8AAEA/wAAAAEBoAAAAAEA/gH0AAEA/gK8AAEA/gKvAAEA/gMyAAEA//9SAAEBBQNeAAEA/gMwAAEA/gK5AAEA/gMaAAEA/gM5AAEA/gKQAAEA/gL8AAEBDAAAAAEBDAH0AAEA/gJvAAEA/gLMAAEA/gKPAAEBoAAAAAEBoAH0AAEBoAK8AAEBEwAAAAEBFwLmAAEBDwAAAAEBDwH0AAEBDwK8AAEBDwK5AAEBD/8jAAEBDwKQAAEBCQLmAAECBAH0AAEBE/9SAAEBE/+FAAEBkQAxAAEBCgH0AAEBCgK8AAEBCgKvAAEBCgK5AAEBCgMaAAEBDP9SAAEBCgM5AAEBCgKQAAEBCgL8AAEBCgJvAAEBCgKPAAEBAgAAAAEBAwH0AAEAhwAAAAEAtgLNAAEBBP8mAAEA/wH0AAEA/wKvAAEA/wK5AAEA/wKQAAEA/wJvAAEAywLmAAEBF/80AAEAywOrAAEAegAAAAEAewAAAAEAfgAAAAEAfgAAAAEAfgH0AAEAfgKvAAEAfgK5AAEAfgKQAAEAev9SAAEAfgL8AAEAfgJvAAEAfgKPAAEAaP9CAAEAgQH0AAEAgQK5AAEA9AAAAAEA9ALmAAEA9P7vAAEA9AH0AAEAsAAAAAEAcQLmAAEBHQLmAAEAcQOuAAEAsP7vAAEAsP9SAAEAcQNhAAEAsP+FAAEBogAAAAEBogH0AAEBov9SAAEBEgAAAAEBEgH0AAEBEgK8AAEBZAAAAAEBZAH0AAEBEgK5AAEBEv7vAAEBEgKQAAEBEv9SAAEBHf9EAAEBEv+FAAEBEgKPAAEBKgAAAAEBFgH0AAEB3wEdAAEBFgKvAAEBFgK5AAEBFgMaAAEBFv9SAAEBFgM5AAEBFgKQAAEBFgL8AAEBFgKPAAEBFgKwAAEBFgJvAAEBsQAJAAEBsQHrAAEAav8OAAEBAgH0AAEBCP8WAAEBCALmAAEBuf8OAAEBEQH0AAEAbwAAAAEAvwH0AAEAvwK8AAEAvwK5AAEAb/7vAAEAb/9SAAEAvwJvAAEAwf+FAAEA0QAAAAEA0QH0AAEA0QK8AAEA0QK5AAEA0f8jAAEA0f7vAAEA0QKQAAEA0f9SAAEA6AAAAAEAjwKSAAEBLAH0AAEA6P8jAAEA6P7vAAEAjwMuAAEA6P9SAAEA6P+FAAEBxAAAAAEBFwH0AAEB4AEdAAEBFwKvAAEBFwK5AAEBFwKQAAEBFwMOAAEBFwMbAAEBFwMSAAEBFwLuAAEBFwL8AAEBFwKPAAEBFwJvAAEBFwLMAAEA7wAAAAEA7wH0AAEBTgAAAAEBTgH0AAEBTgK8AAEBTgK5AAEBTgKQAAEA5gAAAAEA5gH0AAEBaAAAAAEA7AH0AAEA7AK8AAEA7AK5AAEA7AKQAAEBaP9SAAEA7AL8AAEA7AKPAAEA4QAAAAEA4QH0AAEA4QK8AAEA4QK5AAEA4QKQAAEA4f9SAAEKPApYAAIADAEGAD4AAQHqAAEB6gABAeoAAQHqAAEB6gABAeoAAQHqAAEB6gABAeoAAQHqAAEB6gABAeoAAAHYAAAB2AAAAdgAAAHYAAAB2AAAAdgAAQHwAAEB9gABAfwAAQICAAEB9gABAfAAAQICAAEB9gABAfAAAQICAAEB9gABAfAAAQICAAEB8AABAgIAAQH2AAEB8AABAfYAAQHwAAEB8AABAfYAAQHwAAEB9gABAfAAAQH2AAEB8AABAfYAAQHwAAEB8AABAfAAAQHwAAEB8AAAAd4AAAHkAAAB3gAAAeQAAAHeAAAB5AABAfYAAQH2AAEB9gABAfYAAQH2AAEB9gA3AQ4BFAEaASABJgEsATIBOAE+AUQBSgFQAVYBXAFiAWgBbgF0ASYBLAF6AYABhgGMAZIBmAGeAZgBpAGqAbABqgGkAaoBsAGqAbYBvAHCAbwByAHOAdQB2gHUAdoB4AHmAT4BRAHsAfIB+AH+AgQCCgIQAhYCHAIiAigCLgI0AjoCNAJAAkYCTAJGAlICWAEsAl4CZAJqAnACdgJ8AoIB8gKIAfICjgF0ApQBqgKaAaoCoAKmAqwBqgKyArgCjgJSAr4CxAJGAsoCRgJMAtAC1gLcAuIA3gLoAu4C9AABAAAAAAAB/7YAAAAB/7b/FQABAAAB9AAB/7YCQAAB/yoCQAAB/7UCQAAB/7YDuAABAfYAAAABAewCQAABAf4AAAABAggCQAABAgoAAAABAhQCQAABAhEAAAABAgcCQAABAhUAAAABAgsCQAABAjQAAAABAjQCQAABAXwAAAABAXICQAABAdgAAAABAdgCQAABAfAAAAABAfACQAABAhQAAAABAh4CQAABAt0AAAABAt0CQAABAur++wABAvQCQAABAuoAAAABAhr+xAABAhACQAABAhr/FQABAcv+ygABAdECQAABAcMAAAABAnoAAAABAnACQAABAvUAAAABAvUCQAABAgYAAAABAfwCQAABAfsAAAABAfECQAABAkcAAAABAj0CQAABAcoAAAABAdQCQAABAjMAAAABAjMCQAABAjEAAAABAjsCQAABAjsAAAABAbkCQAABAiQAAAABAiQCQAABAZgCQAABAoYAAAABAoYCQAABAfoCQAABAh4AAAABAhwAAAABAhwCQAABAegAAAABAfICQAABAX8AAAABAZoCQAABAfv/BgABAfv/QgABAfoAAAABAhr/BgABAhr/QgABAawAAAABAawCQAABAhAAAAABAkEAAAABAksCQAABAjIAAAABAjICQAABAoYCYAABAfcAAAABAfcCQAABAd4AAAABAegCQAAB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ACY1NDYzMhYVFAYjNjY1NCYjIgYVFBYz/nRBQTQ0QkI0HCIiHBsiIhsCmkEyMkFBMjJBNCMcHCMjHBwj///+MwKa/x4EeAADAvn/IgAAAAD///3gApr/QgSqAAMC+v8iAAAAAP///coCmv96BJ0AAwL7/yIAAAAA///+JQKa/yUEkAADAvz/IgAAAAAAAQAAAAEAAPCjrttfDzz1AAcD6AAAAADXf927AAAAANe4NEb9av3pBNQE8QAAAAcAAgAAAAAAAAABAAAELP8YAAAFA/1q/04E1AABAAAAAAAAAAAAAAAAAAAC3gK8AGQAAAAAAPMAAADzAAACVAARAlQAEQJUABECVAARAlQAEQJUABECVAARAlQAEQJUABECVAARAlQAEQJUABECVAARAlQAEQJUABECVAARAlQAEQJUABECVAARAlQAEQJUABECVAARAlQAEQJUABEDIAARAyAAEQJNAFECSQAiAkkAIgJJACICSQAiAkkAIgJJACICbwBRAnEACAJvAFECcQAIAm8AUQJvAFECKABRAigAUQIoAFECKABRAigAUQIoAFECKABRAigAUQIoAFECKABRAigAUQIoAFECKABRAigAUQIoAFECKABRAigAUQIoAFECJgBRAnwAIgJ8ACICfAAiAnwAIgJ8ACICfAAiAnwAIgKmAFACugAeAqYAUAKmAFACpgBQASQAZALcAGQBJABkASQAAgEkAAYBJAAGAST/+wEkAF8BJABfASQAEAEkACsBJP/3ASQAIAEkAAEBuAAHAbgABwJdAFACXQBQAiQAUAIkAFACJABQAiQAUAIkAFACJABQAiT/4gIkAFACJAARAx4AUQMeAFECqgBQAqoAUAKqAFACqgBQAqoAUAKqAFACqgBQAqoAUAKqAFAClQAiApUAIgKVACIClQAiApUAIgKVACIClQAiApUAIgKVACIClQAiApUAIgKVACIClQAiApUAIgK5ACICuQAiArkAIgK5ACICuQAiArkAIgKVACIClQAiApUAIgKVACIClQAiA3kAIgI9AFECNwBRApUAIgJFAFECRQBRAkUAUQJFAFECRQBRAkUAUQJFAFECEQAmAhEAJgIRACYCEQAmAhEAJgIRACYCEQAmAhEAJgJvAFACngAiAi4AEQIuABECLgARAi4AEQIuABECLgARAi4AEQKRAE0CkQBNApEATQKRAE0CkQBNApEATQKRAE0CkQBNApEATQKRAE0CkQBNApEATQKRAE0CtgBNArYATQK2AE0CtgBNArYATQK2AE0CkQBNApEATQKRAE0CkQBNApEATQJaABEDPwAbAz8AGwM/ABsDPwAbAz8AGwJdACICPQARAj0AEQI9ABECPQARAj0AEQI9ABECPQARAj0AEQI9ABECNwAiAjcAIgI3ACICNwAiAjcAIgI8AFECAgAoAgIAKAICACgCAgAoAgIAKAICACgCAgAoAgIAKAICACgCAgAoAgIAKAICACgCAgAoAgIAKAICACgCAgAoAgIAKAICACgCAgAoAhgAIgICACgCAgAoAgIAKAICACgCAgAoAz4AKAM+ACgCHgA7AdkAIgHZACIB2QAiAdkAIgHZACIB2QAiAh4AIgHyACQClwAiAi4AIgIeACICHgAiAgYAJAIGACQCBgAkAgYAJAIGACQCBgAkAgYAJAIGACQCBgAkAgYAJAIGACQCBgAkAgYAJAIGACQCBgAkAgYAJAIGACQCBgAkAgYAJAFLAAgCHQAiAh0AIgIdACICHQAiAh0AIgIdACICHQAiAi4APQIuAAQCLgA9Ai4APQIuAD0A9QA+AP0AVAD9AFQA/f/tAP3/8QD9//EA/f/mAPUAPgD9//sA/QAWAewAPgD9/+IA9QAKAP3/7AD3/9AA9//QAPf/0AHnAD0B5wA9AecAPQEjAEYBIwBGAUwARgEjAEYBUABGASMARgEj/9UBIwAUASMAEwNHADgDRwA4AiUAOAIlADgCdwAJAiUAOAIlADgCJQA4AiUAOAIlADgCJQA4AiUAOAItACQCLQAkAi0AJAItACQCLQAkAi0AJAItACQCLQAkAi0AJAItACQCLQAkAi0AJAItACQCLQAkAlYAJAJWACQCVgAkAlYAJAJWACQCVgAkAi0AJAItACQCLQAkAi0AJAItACQDYwAkAiEAOwIWADsCIQAkAV4AQAFeAEABXgAyAV4AOAFeADsBXgAjAV4AJQGgACIBoAAiAaAAIgGgACIBoAAiAaAAIgGgACIBoAAiAjUAPAF5AAoBeQAKAcoACgF5AAoBeQAKAXn/9wF5AAoBeQAKAigAPQIoAD0CKAA9AigAPQIoAD0CKAA9AigAPQIoAD0CKAA9AigAPQIoAD0CKAA9AigAPQJXAD0CVwA9AlcAPQJXAD0CVwA9AlcAPQIoAD0CKAA9AigAPQIoAD0CKAA9Ad8ACwKcAAsCnAALApwACwKcAAsCnAALAcwACwHOAAEBzgABAc4AAQHOAAEBzgABAc4AAQHOAAEBzgABAc4AAQHDABoBwwAaAcMAGgHDABoBwwAaAeEAHQI1AAgCZwAIAWoAKAGGACEBhgAqAogABQMFACsCKAA9ApcAGQJAACsCUgARAl4AEQJbACoCXwAqAn4AEQHGABUCLAAdAjoAIAJeABECaAARAycAKwNwACsDjwAXAz4AKwM+ACsCZAAXAmQAFwJkABcCZAAXAhv//QIbACYCxAARAz8AKgM/ACsCUAAqAl8AKgJFACsCkQAXAh4ALwJ9ABcChQAXAo8AFwJuAEYCbgBGAtAAFwLQABcCaAAXAmYAJQI8ADUB5AAiAkUAKwJFACsCRAAjAmQAFwJkABcCAAASAloAKgKlABcCRAAjAnwAFwLQABcC0AAXAksAKwI1ADUCFgAtAeUAHgHl/xEBNgBOAkMATgF7/9QBev+/AYb/vwEl/18B4QAdAiYAJgImAG8CJgAuAiYAMQImAB0CJgAtAiYALQImADUCJgAoAiYALQGQAB4BkABIAZAAIgGQACUBkAAXAZAAIQGQACEBkAAnAZAAHgGQACEBkAAeAZAASAGQACIBkAAlAZAAFwGQACEBkAAhAZAAJwGQAB4BkAAhAOL/gwPHAEcDxwBHA8cAOgPHAEcDxwAoA8cARwPHACEDxwA7A8cAVAKUADUCpAA1Aq0AFwK2ADUCpgA1AqYANQKjABUC6AA1AqIANQK0ADUA/ABAAPwAOgD8AEAA/AA7AtMAPADtADIA7QAyAcYAIQHGACEA+wA/AXAAMgHAACECrgA1AZ//6AF+/+gA7AAcAOwAFwE+ACgBPgAhAUAAJQFAACMBNAA8ATQAGwDsABwA7AAXAVQAIQFUACECHAAhA0QAIQIcACEDRAAhAVQAIQFDAAABUgBjAhYAYwIWAGMCFgBjAVIAYwFSAGMCAwAlAgMAJQFDACUBQwAlAWIAMgDAADIC/wAZAm0APAP8AEkCbQBQAiIAGQImAAAA8wAAAk0AUQJQACIB2QAiAlAAIgJnAB8CEQAmAi4AIgJrABQBxwAeAnsAIgIYADcCNQAdAx4AGwJjAB8CiwAUAjcAHwJhAFACGAA3AkIAFAEXADUApP9WAl8AMwJfADMCXwA+Al8AMwJfAEICXwBCAl8APAJfADwCXwA7Al8APAJfADMCXwA8Al8APgJfACYCSQArA1MAKQFg//0CiAAFApoAUgJ1ACYCMAAdAeoAJQIoAD0DhwAvBQMALwH0AIQDhACaAfQAhAOEAJoD0QDdAicAIQJYADwClAAoApQAWgKUACgClAAoApQAKAKUAFoClAAoApQAKAK8AGQDGwAiApwAJgIYACgCEwAvAyQAKAIGADUDJAAoArAAGwE7ABsA+QAoAZsAKADyAFAA8gBQAZ0AIwINACUCDQAlAvMALwKrACgAyAAtAMgAKQH5AEMAAP+aAAD/oQAAAAAAAP+ZAAD/0gAA/9IAAP9oAAD/zAAA/30AAP/iAAD/iwAA/3MAAP9zAAD/bwAA/6EAAP9uAAD/ZAAA/5gAAP+mAAD/zAAA/2EAAP/JAAD/pQAA/48AAP9vAAD/ZAGQAHsBkAA3AAD+dAAA/nQAAP50AAD+dAGQADsBkABvAZAAOwAA/ngAAP54AAD+eAAA/ngBkAAwAAD/aAAA/2gAAP9oAAD/aAGQAJQBkABfAZAALgGQACEBkABpAZAAaQGQADkAAP6S/gD/Zf9v/q3+nf7N/gD+Nv6j/c7/Dv8S/s7+5P5L/iL9vv7T/fX9av31/Wr99f1q/fX9av8R/xH+vv6o/wP/Vf9W/vn++f5h/mf+L/4z/jP94P3K/iUAAAAAABYAFgAWABYAMAA8AEgAVABkAHAAfACIAJQAoACsALwAyADUAOAA7AD4AQQBEAEcAUwBWAGYAaQByAHUAgYCMAI8AkgCjgKaAqYCxgLwAvwDBAMQAxwDNANAA0wDWANkA3ADgAOMA5gDpAOwA7wDyAPUA+AD7AQYBCQEOgRuBHoEhgSSBJ4EqgS2BM4E9AUABQwFGAUmBTIFPgVKBVYFYgVuBXoFhgWSBZ4FqgXMBdgF9AYABhoGJgY2BkIGTgZaBmYGcgaCBo4GqAbEBtAG6Ab0BwAHDAcYByQHTAdYB2QHlgeiB64HugfGB9IH4gfuB/oIBggSCB4IKgg2CHYIggiOCJoIpgiyCL4IygkOCRoJJglcCX4JoAnaCggKFAogCiwKOApIClQKkgqeCqoLAgsOCxoLJgsyC14LkAuiC74Lygv4DAQMEAwcDDgMRAxQDFwMaAx0DIAMjAyYDKQMsAy8DMgM8Az8DQgNFA0gDSwNOA1EDXYNgg2ODaINwA3MDdgN5A3wDgwOIg4uDjoORg5SDl4Oag52DoIOmg6mDrIOvg7KDu4PLA84D0QPUA9gD2wPeA+ED5APnA+oD7gPxA/QD9wP6A/0EAAQDBA+EEoQnhCqEQ4RGhF0EYARshHcEegR9BI4EkQSUBKEEsgS1BMQExwTKBNWE2ITbhN6E4YTkhOiE64TuhPGE9IT3hPqE/YUAhQOFFAUXBSKFK4U6hT2FQIVDhUaFSYVMhVUFYAVjBWYFaQVwBXOFdoV5hXyFf4WChYWFiIWLhY6FkYWeBaEFq4WyBbUFuwW+BcQFygXNBdAF0wXWBdkF3QXgBeiF9wX6BgQGBwYKBg0GEAYTBhYGIoYlhiiGMoY1hjiGO4Y+hkGGRYZIhkuGToZRhlSGV4ZahmiGa4ZuhnGGdIZ3hoUGiAaYBpsGngawhr4GygbXhuAG4wbmBukG7AbwBvMHAQcEBwcHHAcfByIHJQcoBzqHQ4dOB1EHYQdkB2cHagdtB3aHeYd8h3+HgoeFh4iHi4eOh5GHlIeXh5qHpweqB60HsAezB7YHuQe8B8sHzgfRB9YH3Yfgh+OH5ofph++H94f6h/2IAIgDiAaICYgMiA+IFYgYiBuIHoghiDmIPIg/iE2IVwhgCGYIcoh8iIUIkQinCL8I0ojnCQUJEQkjiT6JWAlzCZCJqInCCeSJ+4obijsKW4p8CqqKw4rciv+LHgs0C0sLXgtuC4CLlwumC7ULwovQC+AL8AwEjBoMLQxBDFQMZwx6DI6MowyxDMiM44z6jRINKg1CDVQNa42DjYqNmY2jjaaNug3TDeAN5w3pDfKN+A4BjhCOF44kDjGON45JDlaOYA5ljm6OfY6EDpAOnI6iDrOOwA7CjsUOx47KDsyOzw7RjtQO1o7ZDtyO648ADxiPJI86D1GPco+QD6ePso/Hj92P8ZAJECeQOpBUEGyQhxCMkJSQnhCqELcQvpDGENUQ5JDqEO+Q+BEEEQeRCxERkRgRHpElETCRPBFAkUURS5FSEVWRWRFckWARY5FnEWqRbZF1kYORkZGfkaeRr5G2EbyRwJHEkcmRzRHgkfSSDJIcEiqSKpIqkjkSRxJTkmgSfBKNEpASoJKqkroSyJLTkt2S6ZL3EwITDRMakyQTKZMtEzITNZM8E0eTTJNUk1mTXpNlE2uTcpOGk5GTlZOak6qTtZO3k7yTxBPJk9iT2pPuFAmUDxQUlBmUHpQilCkULJQwFDOUNxQ6lEAURZRKlE+UVRRwFIWUjJSmFLqUypTclOUU7pTyFPcU+pT/FQ0VExUbFSgVOhVBlUiVTBVRlVeVXZVjFWYVaRVylXgVe5V/FYQViJWNFZOVnRWnFaqVtJW5lb8VyJXQFdkV4JXnFeqV7hX0lfyWBRYUliOWKBYxljYWPBZCFk8WW5ZeFmkWdRaAFosWkJaUFpkWnJajlq0WtpbEFtEW1BbXFtqW6Rb3FwUXGBcqlz0XQhdHF1UXYhdwF4OXlxekl64Xt5fCl82X3pfvl/wYCJgSGBUYGBgbGB4YI5gpGDMYPRhLGFiYXZhnGGmYbBhumHDAAEAAAMJAIgABwBTAAQAAAAAAAAAAAAAAAAAAAADAAIAAAAaAT4AAQAAAAAAAABTAAAAAQAAAAAAAQAHAFMAAQAAAAAAAgAHAFoAAQAAAAAAAwAaAGEAAQAAAAAABAAPAHsAAQAAAAAABQAhAIoAAQAAAAAABgAPAKsAAQAAAAAACAAVALoAAQAAAAAACQAoAM8AAQAAAAAACwAaAPcAAQAAAAAADAAXAREAAQAAAAAADQCQASgAAQAAAAAADgAaAbgAAwABBAkAAACmAdIAAwABBAkAAQAOAngAAwABBAkAAgAOAoYAAwABBAkAAwA0ApQAAwABBAkABAAeAsgAAwABBAkABQBCAuYAAwABBAkABgAeAygAAwABBAkACAAqA0YAAwABBAkACQBQA3AAAwABBAkACwA0A8AAAwABBAkADAAuA/QAAwABBAkADQEgBCIAAwABBAkADgA0BUJDb3B5cmlnaHQgMjAxOCBUaGUgU2FyYWJ1biBQcm9qZWN0IEF1dGhvcnMgKGh0dHBzOi8vZ2l0aHViLmNvbS9jYWRzb25kZW1hay9TYXJhYnVuKVNhcmFidW5SZWd1bGFyMS4wMDA7Q0RLIDtTYXJhYnVuLVJlZ3VsYXJTYXJhYnVuIFJlZ3VsYXJWZXJzaW9uIDEuMDAwOyB0dGZhdXRvaGludCAodjEuNilTYXJhYnVuLVJlZ3VsYXJDYWRzb24gRGVtYWsgQ28uLEx0ZC5TdXBwYWtpdCBDaGFsZXJtbGFycCB8IEthdGF0cmFkIENvLixMdGQuaHR0cDovL3d3dy5jYWRzb25kZW1hay5jb21odHRwOi8vd3d3LmthdGF0cmFkLmNvbVRoaXMgRm9udCBTb2Z0d2FyZSBpcyBsaWNlbnNlZCB1bmRlciB0aGUgU0lMIE9wZW4gRm9udCBMaWNlbnNlLCBWZXJzaW9uIDEuMS4gVGhpcyBsaWNlbnNlIGlzIGF2YWlsYWJsZSB3aXRoIGEgRkFRIGF0OiBodHRwOi8vc2NyaXB0cy5zaWwub3JnL09GTGh0dHA6Ly9zY3JpcHRzLnNpbC5vcmcvT0ZMAEMAbwBwAHkAcgBpAGcAaAB0ACAAMgAwADEAOAAgAFQAaABlACAAUwBhAHIAYQBiAHUAbgAgAFAAcgBvAGoAZQBjAHQAIABBAHUAdABoAG8AcgBzACAAKABoAHQAdABwAHMAOgAvAC8AZwBpAHQAaAB1AGIALgBjAG8AbQAvAGMAYQBkAHMAbwBuAGQAZQBtAGEAawAvAFMAYQByAGEAYgB1AG4AKQBTAGEAcgBhAGIAdQBuAFIAZQBnAHUAbABhAHIAMQAuADAAMAAwADsAQwBEAEsAIAA7AFMAYQByAGEAYgB1AG4ALQBSAGUAZwB1AGwAYQByAFMAYQByAGEAYgB1AG4AIABSAGUAZwB1AGwAYQByAFYAZQByAHMAaQBvAG4AIAAxAC4AMAAwADAAOwAgAHQAdABmAGEAdQB0AG8AaABpAG4AdAAgACgAdgAxAC4ANgApAFMAYQByAGEAYgB1AG4ALQBSAGUAZwB1AGwAYQByAEMAYQBkAHMAbwBuACAARABlAG0AYQBrACAAQwBvAC4ALABMAHQAZAAuAFMAdQBwAHAAYQBrAGkAdAAgAEMAaABhAGwAZQByAG0AbABhAHIAcAAgAHwAIABLAGEAdABhAHQAcgBhAGQAIABDAG8ALgAsAEwAdABkAC4AaAB0AHQAcAA6AC8ALwB3AHcAdwAuAGMAYQBkAHMAbwBuAGQAZQBtAGEAawAuAGMAbwBtAGgAdAB0AHAAOgAvAC8AdwB3AHcALgBrAGEAdABhAHQAcgBhAGQALgBjAG8AbQBUAGgAaQBzACAARgBvAG4AdAAgAFMAbwBmAHQAdwBhAHIAZQAgAGkAcwAgAGwAaQBjAGUAbgBzAGUAZAAgAHUAbgBkAGUAcgAgAHQAaABlACAAUwBJAEwAIABPAHAAZQBuACAARgBvAG4AdAAgAEwAaQBjAGUAbgBzAGUALAAgAFYAZQByAHMAaQBvAG4AIAAxAC4AMQAuACAAVABoAGkAcwAgAGwAaQBjAGUAbgBzAGUAIABpAHMAIABhAHYAYQBpAGwAYQBiAGwAZQAgAHcAaQB0AGgAIABhACAARgBBAFEAIABhAHQAOgAgAGgAdAB0AHAAOgAvAC8AcwBjAHIAaQBwAHQAcwAuAHMAaQBsAC4AbwByAGcALwBPAEYATABoAHQAdABwADoALwAvAHMAYwByAGkAcAB0AHMALgBzAGkAbAAuAG8AcgBnAC8ATwBGAEwAAgAAAAAAAP+1ADIAAAAAAAAAAAAAAAAAAAAAAAAAAAMJAAABAgACAAMAJADJAQMBBAEFAQYBBwEIAQkAxwEKAQsBDAENAQ4AYgEPAK0BEAERARIAYwETAK4AkAEUACUAJgD9AP8AZAEVARYAJwDpARcBGAEZARoAKABlARsBHADIAR0BHgEfASABIQDKASIBIwDLASQBJQEmAScAKQAqAPgBKAEpASoBKwEsACsBLQEuAS8BMAAsATEAzAEyATMAzQDOAPoBNADPATUBNgE3ATgALQE5AC4BOgAvATsBPAE9AT4BPwFAAUEA4gAwAUIAMQFDAUQBRQFGAUcBSAFJAGYAMgDQAUoBSwDRAUwBTQFOAU8BUABnAVEA0wFSAVMBVAFVAVYBVwFYAVkBWgCRAVsArwCwADMA7QA0ADUBXAFdAV4BXwFgAWEANgFiAOQA+wFjAWQBZQFmAWcBaAA3AWkBagFrAWwBbQFuADgA1AFvAXAA1QBoAXEBcgFzAXQBdQDWAXYBdwF4AXkBegF7AXwBfQF+AX8BgAGBADkAOgGCAYMBhAGFADsAPADrAYYAuwGHAYgBiQGKAYsAPQGMAOYBjQGOAY8ARABpAZABkQGSAZMBlAGVAZYAawGXAZgBmQGaAZsAbAGcAGoBnQGeAZ8BoABuAaEAbQCgAaIARQBGAP4BAABvAaMBpABHAOoBpQEBAaYBpwBIAHABqAGpAHIBqgGrAawBrQGuAHMBrwGwAHEBsQGyAbMBtAG1AEkASgD5AbYBtwG4AbkBugBLAbsBvAG9Ab4ATADXAHQBvwHAAHYAdwHBAHUBwgHDAcQBxQHGAE0BxwHIAE4ByQHKAE8BywHMAc0BzgHPAdAB0QDjAFAB0gBRAdMB1AHVAdYB1wHYAdkB2gB4AFIAeQHbAdwAewHdAd4B3wHgAeEAfAHiAHoB4wHkAeUB5gHnAegB6QHqAesAoQHsAH0AsQBTAO4AVABVAe0B7gHvAfAB8QHyAFYB8wDlAPwB9AH1AfYB9wCJAFcB+AH5AfoB+wH8Af0B/gBYAH4B/wIAAIAAgQIBAgICAwIEAgUAfwIGAgcCCAIJAgoCCwIMAg0CDgIPAhACEQBZAFoCEgITAhQCFQBbAFwA7AIWALoCFwIYAhkCGgIbAF0CHADnAh0CHgIfAMAAwQCdAJ4CIAIhAiICIwCbAiQCJQImAicCKAIpAioCKwIsAi0CLgIvAjACMQIyAjMCNAI1AjYCNwI4AjkCOgI7AjwCPQI+Aj8CQAJBAkICQwJEAkUCRgJHAkgCSQJKAksCTAJNAk4CTwJQAlECUgJTAlQCVQJWAlcCWAJZAloCWwJcAl0CXgJfAmACYQJiAmMCZAATABQAFQAWABcAGAAZABoAGwAcAmUCZgJnAmgCaQJqAmsCbAJtAm4CbwJwAnECcgJzAnQCdQJ2AncCeAC8APQCeQJ6APUA9gJ7AnwCfQJ+An8CgAKBAoICgwKEAoUChgKHAogAEQAPAB0AHgCrAAQAowAiAKIAwwCHAA0ABgASAD8CiQKKAAsADABeAGAAPgBAAosCjAAQAo0AsgCzAo4CjwKQAEIAxADFALQAtQC2ALcAqQCqAL4AvwAFAAoCkQKSApMClAKVApYClwKYApkAhAKaAL0ABwKbApwApgKdAp4CnwKgAqECogKjAqQAhQCWAqUCpgAOAO8A8AC4ACAAjwAhAB8AlQCUAJMApwBhAKQAQQCSAJwCpwCaAJkApQCYAqgACADGAqkCqgKrAqwCrQC5Aq4CrwKwArECsgKzArQCtQK2ArcAIwAJAIgAhgCLAIoCuACMAIMCuQK6AF8A6AK7AIIAwgK8Ar0CvgK/AsACwQLCAsMCxALFAsYCxwLIAskCygLLAswCzQLOAs8C0ALRAtIC0wLUAtUC1gLXAtgC2QLaAI0A2wLbAtwC3QLeAOEA3gDYAt8C4ALhAuIAjgLjAuQC5QLmANwAQwDfANoA4ADdANkC5wLoAukC6gLrAuwC7QLuAu8C8ALxAvIC8wL0AvUC9gL3AvgC+QL6AvsC/AL9Av4C/wMAAwEDAgMDAwQDBQMGAwcDCAMJAwoDCwMMAw0DDgMPAxADEQMSBE5VTEwGQWJyZXZlB3VuaTFFQUUHdW5pMUVCNgd1bmkxRUIwB3VuaTFFQjIHdW5pMUVCNAd1bmkwMUNEB3VuaTFFQTQHdW5pMUVBQwd1bmkxRUE2B3VuaTFFQTgHdW5pMUVBQQd1bmkxRUEwB3VuaTFFQTIHQW1hY3JvbgdBb2dvbmVrCkFyaW5nYWN1dGUHQUVhY3V0ZQtDY2lyY3VtZmxleApDZG90YWNjZW50BkRjYXJvbgZEY3JvYXQHdW5pMUUwQwd1bmkxRTBFBkVicmV2ZQZFY2Fyb24HdW5pMUVCRQd1bmkxRUM2B3VuaTFFQzAHdW5pMUVDMgd1bmkxRUM0CkVkb3RhY2NlbnQHdW5pMUVCOAd1bmkxRUJBB0VtYWNyb24HRW9nb25lawd1bmkxRUJDBkdjYXJvbgtHY2lyY3VtZmxleAd1bmkwMTIyCkdkb3RhY2NlbnQHdW5pMUUyMARIYmFyB3VuaTFFMkELSGNpcmN1bWZsZXgHdW5pMUUyNAJJSgZJYnJldmUHdW5pMDFDRgd1bmkxRUNBB3VuaTFFQzgHSW1hY3JvbgdJb2dvbmVrBkl0aWxkZQtKY2lyY3VtZmxleAd1bmkwMTM2BkxhY3V0ZQZMY2Fyb24HdW5pMDEzQgRMZG90B3VuaTFFMzYHdW5pMUUzOAd1bmkxRTNBB3VuaTFFNDIGTmFjdXRlBk5jYXJvbgd1bmkwMTQ1B3VuaTFFNDQHdW5pMUU0NgNFbmcHdW5pMUU0OAZPYnJldmUHdW5pMDFEMQd1bmkxRUQwB3VuaTFFRDgHdW5pMUVEMgd1bmkxRUQ0B3VuaTFFRDYHdW5pMUVDQwd1bmkxRUNFBU9ob3JuB3VuaTFFREEHdW5pMUVFMgd1bmkxRURDB3VuaTFFREUHdW5pMUVFMA1PaHVuZ2FydW1sYXV0B09tYWNyb24LT3NsYXNoYWN1dGUGUmFjdXRlBlJjYXJvbgd1bmkwMTU2B3VuaTFFNUEHdW5pMUU1Qwd1bmkxRTVFBlNhY3V0ZQtTY2lyY3VtZmxleAd1bmkwMjE4B3VuaTFFNjAHdW5pMUU2Mgd1bmkxRTlFB3VuaTAxOEYEVGJhcgZUY2Fyb24HdW5pMDE2Mgd1bmkwMjFBB3VuaTFFNkMHdW5pMUU2RQZVYnJldmUHdW5pMDFEMwd1bmkwMUQ3B3VuaTAxRDkHdW5pMDFEQgd1bmkwMUQ1B3VuaTFFRTQHdW5pMUVFNgVVaG9ybgd1bmkxRUU4B3VuaTFFRjAHdW5pMUVFQQd1bmkxRUVDB3VuaTFFRUUNVWh1bmdhcnVtbGF1dAdVbWFjcm9uB1VvZ29uZWsFVXJpbmcGVXRpbGRlBldhY3V0ZQtXY2lyY3VtZmxleAlXZGllcmVzaXMGV2dyYXZlC1ljaXJjdW1mbGV4B3VuaTFFOEUHdW5pMUVGNAZZZ3JhdmUHdW5pMUVGNgd1bmkxRUY4BlphY3V0ZQpaZG90YWNjZW50B3VuaTFFOTIGUi5zczAxBmFicmV2ZQd1bmkxRUFGB3VuaTFFQjcHdW5pMUVCMQd1bmkxRUIzB3VuaTFFQjUHdW5pMDFDRQd1bmkxRUE1B3VuaTFFQUQHdW5pMUVBNwd1bmkxRUE5B3VuaTFFQUIHdW5pMUVBMQd1bmkxRUEzB3VuaTAyNTEHYW1hY3Jvbgdhb2dvbmVrCmFyaW5nYWN1dGUHYWVhY3V0ZQtjY2lyY3VtZmxleApjZG90YWNjZW50BmRjYXJvbgd1bmkxRTBEB3VuaTFFMEYGZWJyZXZlBmVjYXJvbgd1bmkxRUJGB3VuaTFFQzcHdW5pMUVDMQd1bmkxRUMzB3VuaTFFQzUKZWRvdGFjY2VudAd1bmkxRUI5B3VuaTFFQkIHZW1hY3Jvbgdlb2dvbmVrB3VuaTFFQkQHdW5pMDI1OQZnY2Fyb24LZ2NpcmN1bWZsZXgHdW5pMDEyMwpnZG90YWNjZW50B3VuaTFFMjEEaGJhcgd1bmkxRTJCC2hjaXJjdW1mbGV4B3VuaTFFMjUGaWJyZXZlB3VuaTAxRDAHdW5pMUVDQgd1bmkxRUM5AmlqB2ltYWNyb24HaW9nb25lawZpdGlsZGUHdW5pMDIzNwtqY2lyY3VtZmxleAd1bmkwMTM3DGtncmVlbmxhbmRpYwZsYWN1dGUGbGNhcm9uB3VuaTAxM0MEbGRvdAd1bmkxRTM3B3VuaTFFMzkHdW5pMUUzQgd1bmkxRTQzBm5hY3V0ZQtuYXBvc3Ryb3BoZQZuY2Fyb24HdW5pMDE0Ngd1bmkxRTQ1B3VuaTFFNDcDZW5nB3VuaTFFNDkGb2JyZXZlB3VuaTAxRDIHdW5pMUVEMQd1bmkxRUQ5B3VuaTFFRDMHdW5pMUVENQd1bmkxRUQ3B3VuaTFFQ0QHdW5pMUVDRgVvaG9ybgd1bmkxRURCB3VuaTFFRTMHdW5pMUVERAd1bmkxRURGB3VuaTFFRTENb2h1bmdhcnVtbGF1dAdvbWFjcm9uC29zbGFzaGFjdXRlBnJhY3V0ZQZyY2Fyb24HdW5pMDE1Nwd1bmkxRTVCB3VuaTFFNUQHdW5pMUU1RgZzYWN1dGULc2NpcmN1bWZsZXgHdW5pMDIxOQd1bmkxRTYxB3VuaTFFNjMEdGJhcgZ0Y2Fyb24HdW5pMDE2Mwd1bmkwMjFCB3VuaTFFOTcHdW5pMUU2RAd1bmkxRTZGBnVicmV2ZQd1bmkwMUQ0B3VuaTAxRDgHdW5pMDFEQQd1bmkwMURDB3VuaTAxRDYHdW5pMUVFNQd1bmkxRUU3BXVob3JuB3VuaTFFRTkHdW5pMUVGMQd1bmkxRUVCB3VuaTFFRUQHdW5pMUVFRg11aHVuZ2FydW1sYXV0B3VtYWNyb24HdW9nb25lawV1cmluZwZ1dGlsZGUGd2FjdXRlC3djaXJjdW1mbGV4CXdkaWVyZXNpcwZ3Z3JhdmULeWNpcmN1bWZsZXgHdW5pMUU4Rgd1bmkxRUY1BnlncmF2ZQd1bmkxRUY3B3VuaTFFRjkGemFjdXRlCnpkb3RhY2NlbnQHdW5pMUU5MwZnLnNzMDEHdW5pMjA3Rgd1bmkwMzk0B3VuaTAzQTkHdW5pMDNCQwd1bmkwRTAxB3VuaTBFMDIHdW5pMEUwMwd1bmkwRTA0B3VuaTBFMDUHdW5pMEUwNgd1bmkwRTA3B3VuaTBFMDgHdW5pMEUwOQd1bmkwRTBBB3VuaTBFMEIHdW5pMEUwQwt1bmkwRTI0MEU0NQt1bmkwRTI2MEU0NQd1bmkwRTBED3lvWWluZ3RoYWkubGVzcwd1bmkwRTBFEWRvQ2hhZGF0aGFpLnNob3J0B3VuaTBFMEYRdG9QYXRha3RoYWkuc2hvcnQHdW5pMEUxMBB0aG9UaGFudGhhaS5sZXNzB3VuaTBFMTEHdW5pMEUxMgd1bmkwRTEzB3VuaTBFMTQHdW5pMEUxNQd1bmkwRTE2B3VuaTBFMTcHdW5pMEUxOAd1bmkwRTE5B3VuaTBFMUEHdW5pMEUxQgd1bmkwRTFDB3VuaTBFMUQHdW5pMEUxRQd1bmkwRTFGB3VuaTBFMjAHdW5pMEUyMQd1bmkwRTIyB3VuaTBFMjMHdW5pMEUyNA11bmkwRTI0LnNob3J0B3VuaTBFMjUHdW5pMEUyNg11bmkwRTI2LnNob3J0B3VuaTBFMjcHdW5pMEUyOAd1bmkwRTI5B3VuaTBFMkEHdW5pMEUyQgd1bmkwRTJDEWxvQ2h1bGF0aGFpLnNob3J0B3VuaTBFMkQHdW5pMEUyRQd1bmkwRTMwB3VuaTBFMzIHdW5pMEUzMwd1bmkwRTQwB3VuaTBFNDEHdW5pMEU0Mgd1bmkwRTQzB3VuaTBFNDQHdW5pMEU0NQd1bmkyMTBBB3VuaTIwODAHdW5pMjA4MQd1bmkyMDgyB3VuaTIwODMHdW5pMjA4NAd1bmkyMDg1B3VuaTIwODYHdW5pMjA4Nwd1bmkyMDg4B3VuaTIwODkHdW5pMjA3MAd1bmkwMEI5B3VuaTAwQjIHdW5pMDBCMwd1bmkyMDc0B3VuaTIwNzUHdW5pMjA3Ngd1bmkyMDc3B3VuaTIwNzgHdW5pMjA3OQd1bmkyMTUzB3VuaTIxNTQJb25lZWlnaHRoDHRocmVlZWlnaHRocwtmaXZlZWlnaHRocwxzZXZlbmVpZ2h0aHMHdW5pMEU1MAd1bmkwRTUxB3VuaTBFNTIHdW5pMEU1Mwd1bmkwRTU0B3VuaTBFNTUHdW5pMEU1Ngd1bmkwRTU3B3VuaTBFNTgHdW5pMEU1OQd1bmkyMDhEB3VuaTIwOEUHdW5pMjA3RAd1bmkyMDdFB3VuaTAwQUQKZmlndXJlZGFzaAd1bmkyMDE1B3VuaTIwMTAHdW5pMEU1QQd1bmkwRTRGB3VuaTBFNUIHdW5pMEU0Ngd1bmkwRTJGB3VuaTIwMDcHdW5pMDBBMAd1bmkwRTNGB3VuaTIwQjUNY29sb25tb25ldGFyeQRkb25nBEV1cm8HdW5pMjBCMgRsaXJhB3VuaTIwQkEHdW5pMjBBNgZwZXNldGEHdW5pMjBCMQd1bmkyMEJEB3VuaTIwQjkHdW5pMjIxOQd1bmkyMjE1B3VuaTIyMDYHdW5pMDBCNQdhcnJvd3VwCmFycm93cmlnaHQJYXJyb3dkb3duCWFycm93bGVmdAd1bmkyNUM2CWZpbGxlZGJveAd0cmlhZ3VwB3VuaTI1QjYHdHJpYWdkbgd1bmkyNUMwB3VuaTI1QjMHdW5pMjVCNwd1bmkyNUJEB3VuaTI1QzEHdW5pRjhGRgd1bmkyMTE3Bm1pbnV0ZQZzZWNvbmQHdW5pMjExMwllc3RpbWF0ZWQHdW5pMjEyMAd1bmkwMkJDB3VuaTAyQkIHdW5pMDJDOQd1bmkwMkNCB3VuaTAyQkYHdW5pMDJCRQd1bmkwMkNBB3VuaTAyQ0MHdW5pMDJDOAd1bmkwMzA4B3VuaTAzMDcJZ3JhdmVjb21iCWFjdXRlY29tYgd1bmkwMzBCB3VuaTAzMDIHdW5pMDMwQwd1bmkwMzA2B3VuaTAzMEEJdGlsZGVjb21iB3VuaTAzMDQNaG9va2Fib3ZlY29tYgd1bmkwMzFCDGRvdGJlbG93Y29tYgd1bmkwMzI0B3VuaTAzMjYHdW5pMDMyNwd1bmkwMzI4B3VuaTAzMkUHdW5pMDMzMQticmV2ZV9hY3V0ZQticmV2ZV9ncmF2ZQ9icmV2ZV9ob29rYWJvdmULYnJldmVfdGlsZGUQY2lyY3VtZmxleF9hY3V0ZRBjaXJjdW1mbGV4X2dyYXZlFGNpcmN1bWZsZXhfaG9va2Fib3ZlEGNpcmN1bWZsZXhfdGlsZGUOZGllcmVzaXNfYWN1dGUOZGllcmVzaXNfY2Fyb24OZGllcmVzaXNfZ3JhdmUPZGllcmVzaXNfbWFjcm9uB3VuaTBFMzEOdW5pMEUzMS5uYXJyb3cHdW5pMEU0OA11bmkwRTQ4LnNtYWxsDnVuaTBFNDgubmFycm93B3VuaTBFNDkNdW5pMEU0OS5zbWFsbA51bmkwRTQ5Lm5hcnJvdwd1bmkwRTRBDXVuaTBFNEEuc21hbGwOdW5pMEU0QS5uYXJyb3cHdW5pMEU0Qg11bmkwRTRCLnNtYWxsB3VuaTBFNEMNdW5pMEU0Qy5zbWFsbA51bmkwRTRDLm5hcnJvdwd1bmkwRTQ3DnVuaTBFNDcubmFycm93B3VuaTBFNEUHdW5pMEUzNA51bmkwRTM0Lm5hcnJvdwd1bmkwRTM1DnVuaTBFMzUubmFycm93B3VuaTBFMzYOdW5pMEUzNi5uYXJyb3cHdW5pMEUzNw51bmkwRTM3Lm5hcnJvdwd1bmkwRTREC3VuaTBFNEQwRTQ4C3VuaTBFNEQwRTQ5C3VuaTBFNEQwRTRBC3VuaTBFNEQwRTRCB3VuaTBFM0ENdW5pMEUzQS5zbWFsbAd1bmkwRTM4DXVuaTBFMzguc21hbGwHdW5pMEUzOQ11bmkwRTM5LnNtYWxsDnVuaTBFNEIubmFycm93DnVuaTBFNEQubmFycm93EnVuaTBFNEQwRTQ4Lm5hcnJvdxJ1bmkwRTREMEU0OS5uYXJyb3cSdW5pMEU0RDBFNEEubmFycm93EnVuaTBFNEQwRTRCLm5hcnJvdwAAAAEAAf//AA8AAAABAAAAAA==";
const SARABUN_BOLD_B64 = "AAEAAAAPAIAAAwBwRFNJRwAAAAEAAV7EAAAACEdERUYtZC3gAAAA/AAAAJJHUE9TbeU2TAAAAZAAAFXQR1NVQoENTAMAAFdgAAALNE9TLzJgQZVzAABilAAAAGBjbWFwfii2pAAAYvQAAAggZ2FzcAAAABAAAV68AAAACGdseWaHmBHDAABrFAAAwlJoZWFkEMJVtwABLWgAAAA2aGhlYQadBnYAAS2gAAAAJGhtdHjppxtrAAEtxAAAC85sb2NhocXURQABOZQAAAYUbWF4cAMYANwAAT+oAAAAIG5hbWURVpJoAAE/yAAABpBwb3N0lAy++wABRlgAABhiAAEAAAAMAAAAAABqAAIADwAEAIgAAQCKAPUAAQD3ASgAAQEqAaUAAQGnAagAAgGwAbsAAQG+AeYAAQHpAekAAQJXAloAAQJcAl4AAQJgAmAAAQJjAmYAAQJpAmkAAQKwAsMAAwLdAwgAAwACAAYCsAK7AAICvQLAAAECwgLDAAEC3QL8AAIC/QMCAAEDAwMIAAIAAAABAAAACgCEAZoAA0RGTFQAFGxhdG4AJHRoYWkAagAEAAAAAP//AAMAAAAGAAwAFgADQ0FUIAAiTU9MIAAuUk9NIAA6AAD//wADAAEABwANAAD//wADAAIACAAOAAD//wADAAMACQAPAAD//wADAAQACgAQAAQAAAAA//8AAwAFAAsAEQASa2VybgBua2VybgB0a2VybgB6a2VybgCAa2VybgCGa2VybgCMbWFyawCSbWFyawCcbWFyawCmbWFyawCwbWFyawC6bWFyawDEbWttawDObWttawDabWttawDmbWttawDybWttawD+bWttawEKAAAAAQAAAAAAAQAAAAAAAQAAAAAAAQAAAAAAAQAAAAAAAQAAAAAAAwABAAIAAwAAAAMAAQACAAMAAAADAAEAAgADAAAAAwABAAIAAwAAAAMAAQACAAMAAAADAAEAAgADAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAAABAAEAAUABgAHAAgAEgAgACgAMAA4AEAASABQAAIACAAEAEYjNCk0LNwABAAAAAEs/AAEAAAAAS8IAAQAAAABRa4ABgEAAAFJsgAGAgAAAUomAAYBAAABS74ABgIAAAFMOAABTg4ABAAAAKMBUAFWAaQB8gJAAo4C3AMqA3gDxgQUBGIEsAT+BUwFmgXoBjYGhAbSByAHbge8CAoIWAhiCHgIjgikCLoI0AlKCVQJXgmkCaoJ2AoGCjQKYgqQCr4K7AsaCzQLTgtoC4ILnAu2C9AL6gwEDB4MOAxSDGwMhgygDLoM1AzuDQgNIg08DVYNcA2KDiwOOg5IDlYOZA5yDoAOjg6cDqoOuA7GDtQO4g7oDzYPhA/SECAQbhC8FGIUbBTKFSgVhhXkGFIYeBieGPgZBhkUGSIZMBk+GWQZihmwGdYZ/BoiGkgabhqUGroa4BsGGywbUht4G54bxB0iHUgdVh1kHXIdgB2qHdQd3h3wHgIeFB4mHjgeSh5cHm4egB6SHrge8h78HxYfMB9KH2Qffh+YH7IfwB/OH9wf6h/4IAYgFCBiIfwiXiKsIsIi2AABAkf/zgATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5/9gBkf+cAZL/sAGY/7ACR//OAkn/sAATAB//xABw/84AlP/YAJ7/nACl/8QAvf9qAL7/nADE/4gA0//YAO//2AD1/9gA+//YAUT/2AF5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AIH/zgCC/84Ag//OAIT/zgCF/84Ahv/OAIf/zgCI/84Alf/iAJb/4gCX/+IAmP/iAJn/4gCa/+IAm//iANT/sADV/7AA1v+wANf/sADY/7AA2f+wANr/sADb/7AA3P+wAN3/sADe/7AA3/+wAOD/sADh/7AA4v+wAOP/sADk/7AA5f+wAOb/sADn/7AA6P+wAOn/sADq/7AA6/+wAOz/sADt/7AA8P+wAPH/sADy/7AA8/+wAPT/sAD2/7AA9/+wAPj/sAD5/7AA+v+wAPz/sAD9/7AA/v+wAP//sAEA/7ABAf+wAQL/sAED/7ABBP+wAQX/sAEG/7ABB/+wAQj/sAEJ/7ABCv+wAQv/sAEM/7ABEP+wARH/sAES/7ABE/+wART/sAEV/7ABKf+wASr/sAEr/7ABOf/OATv/zgE8/84BPf/OAT7/zgE//84BQP/OAUH/zgFC/84BQ//OAUX/xAFG/8QBR//EAUj/xAFJ/8QBSv/EAUv/xAFM/8QBTf/EAU7/xAFP/8QBUP/EAVH/xAFS/8QBU//EAVT/xAFV/8QBVv/EAVf/xAFY/8QBWf/EAVr/xAFb/8QBXP/EAV7/zgFi/84BY//OAWT/zgFl/84BZv/OAWf/zgFp/84Bav/OAWv/zgFs/84Bbf/OAW7/zgFv/84BcP/YAXL/zgFz/84BdP/OAXX/zgF2/84Bd//OAXj/zgF6/84Be//OAXz/zgF9/84Bfv/OAX//zgGA/84Bgf/OAYL/zgGD/84BhP/OAYX/zgGG/84Bh//OAYj/zgGJ/84Biv/OAYv/zgGM/84Bjf/OAY7/zgGP/84BkP/OAZH/xAGT/84BlP/OAZX/zgGW/84Bl//OAZn/zgGa/84Bm//OAZz/zgGd/84Bnv/OAZ//zgGg/84Bov/YAaP/2AGk/9gBp//YAaj/2AHw/7ACI/+cAiT/nAIn/5wAAgIj/7ACJP+wABcABP+cAB//2AA+/9gAWP/EAHD/2ADT/8QA7//EAPX/xAD7/8QBDv/YAQ//xAEp/9gBOP/YAUT/xAFo/9gBcf/YAXn/zgGR/84Bkv/OAZf/zgGY/84Bof/YAiT/nAAXAAT/nAAf/9gAPv/YAFj/xABw/9gA0//EAO//xAD1/8QA+//EAQ7/2AEP/8QBKf/YATj/2AFE/8QBaP/YAXH/2AF5/84Bkf/OAZL/zgGX/84BmP/OAaH/2AIk/5wAFwAE/5wAH//YAD7/2ABY/8QAcP/YANP/xADv/8QA9f/EAPv/xAEO/9gBD//EASn/2AE4/9gBRP/EAWj/2AFx/9gBef/OAZH/zgGS/84Bl//OAZj/zgGh/9gCJP+cABcABP+cAB//2AA+/9gAWP/EAHD/2ADT/8QA7//EAPX/xAD7/8QBDv/YAQ//xAEp/9gBOP/YAUT/xAFo/9gBcf/YAXn/zgGR/84Bkv/OAZf/zgGY/84Bof/YAiT/nACbACD/2AAh/9gAIv/YACP/2AAk/9gAP//YAED/2ABB/9gAQv/YAEP/2ABE/9gAcf/YAHL/2ABz/9gAdP/YAHX/2AB2/9gAd//YAHj/2AB5/9gAev/YAHv/2AB8/9gAff/YAH7/2AB//9gAgP/YAIH/2ACC/9gAg//YAIT/2ACF/9gAhv/YAIf/2ACI/9gA1P/OANX/zgDW/84A1//OANj/zgDZ/84A2v/OANv/zgDc/84A3f/OAN7/zgDf/84A4P/OAOH/zgDi/84A4//OAOT/zgDl/84A5v/OAOf/zgDo/84A6f/OAOr/zgDr/84A7P/OAO3/zgDw/84A8f/OAPL/zgDz/84A9P/OAPb/zgD3/84A+P/OAPn/zgD6/84A/P/OAP3/zgD+/84A///OAQD/zgEB/84BAv/OAQP/zgEE/84BBf/OAQb/zgEH/84BCP/OAQn/zgEK/84BC//OAQz/zgFF/8QBRv/EAUf/xAFI/8QBSf/EAUr/xAFL/8QBTP/EAU3/xAFO/8QBT//EAVD/xAFR/8QBUv/EAVP/xAFU/8QBVf/EAVb/xAFX/8QBWP/EAVn/xAFa/8QBW//EAVz/xAFy/+IBc//iAXT/4gF1/+IBdv/iAXf/4gF4/+IBev/iAXv/4gF8/+IBff/iAX7/4gF//+IBgP/iAYH/4gGC/+IBg//iAYT/4gGF/+IBhv/iAYf/4gGI/+IBif/iAYr/4gGL/+IBjP/iAY3/4gGO/+IBj//iAZD/4gGR/84Bk//OAZT/zgGV/84Blv/OAZn/ugGa/7oBm/+6AZz/ugGd/7oBnv+6AZ//ugGg/7oACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iABYAvf+wAL//xADA/8QAwf/EAML/xADE/7AAxf+wAMb/sADH/7AAyP+wAMn/sADK/7AAy/+wAMz/sAGZ/9gBmv/YAZv/2AGc/9gBnf/YAZ7/2AGf/9gBoP/YAAMAvf/YAL7/2ADE/8QAAwC9/9gAvv/YAMT/xAADAL3/2AC+/9gAxP/EAAMAvf/YAL7/2ADE/8QAAwC9/9gAvv/YAMT/xAAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IACQC9/7AAvv/EAMP/zgDE/7ABDwAUAWgAFAGR/+IBkv/sAZj/4gAJAL3/sAC+/8QAw//OAMT/sAEPABQBaAAUAZH/4gGS/+wBmP/iAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IAVwDU/9gA1f/YANb/2ADX/9gA2P/YANn/2ADa/9gA2//YANz/2ADd/9gA3v/YAN//2ADg/9gA4f/YAOL/2ADj/9gA5P/YAOX/2ADm/9gA5//YAOj/2ADp/9gA6v/YAOv/2ADs/9gA7f/YAPD/2ADx/9gA8v/YAPP/2AD0/9gA9v/YAPf/2AD4/9gA+f/YAPr/2AD8/9gA/f/YAP7/2AD//9gBAP/YAQH/2AEC/9gBA//YAQT/2AEF/9gBBv/YAQf/2AEI/9gBCf/YAQr/2AEL/9gBDP/YARD/2AER/9gBEv/YARP/2AEU/9gBFf/YAUX/2AFG/9gBR//YAUj/2AFJ/9gBSv/YAUv/2AFM/9gBTf/YAU7/2AFP/9gBUP/YAVH/2AFS/9gBU//YAVT/2AFV/9gBVv/YAVf/2AFY/9gBWf/YAVr/2AFb/9gBXP/YAfD/2AIj/8QCJP/EAif/xAAJAL3/2ADF/8QAxv/EAMf/xADI/8QAyf/EAMr/xADL/8QAzP/EAAMAvf+wAL7/xADE/7AAAwC9/7AAvv/EAMT/sAADAL3/sAC+/8QAxP+wAAMAvf+wAL7/xADE/7AACgCe/8QAvf+mAL7/ugDE/8QA0//YAO//2AD1/9gA+//YAUT/2AGY/+IACgCe/8QAvf+mAL7/ugDE/8QA0//YAO//2AD1/9gA+//YAUT/2AGY/+IAAgGR/+IBkv/sAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAQAnv/EAL3/ugC+/7oAxP+wAAkAvf+wAL7/xADD/84AxP+wAQ8AFAFoABQBkf/iAZL/7AGY/+IADgCe/8QAn//EAKD/xACh/8QAov/EAKP/xACk/8QAvf/EAL7/xAC//8QAwP/EAMH/xADC/8QAw//OAAICI//EAiT/xAAGAJ7/xAC9/84Avv/YAMP/2ADE/8QA+wAUAAYAnv/EAL3/zgC+/9gAw//YAMT/xAD7ABQABgCe/8QAvf/OAL7/2ADD/9gAxP/EAPsAFAAGAJ7/xAC9/84Avv/YAMP/2ADE/8QA+wAUAAYAnv/EAL3/zgC+/9gAw//YAMT/xAD7ABQABgCe/8QAvf/OAL7/2ADD/9gAxP/EAPsAFAAGAJ7/xAC9/84Avv/YAMP/2ADE/8QA+wAUAAMAvf/EAL7/xADE/7AAAwC9/8QAvv/EAMT/sAADAL3/xAC+/8QAxP+wAAMAvf/EAL7/xADE/7AAAwC9/8QAvv/EAMT/sAADAL3/xAC+/8QAxP+wAAMAvf/EAL7/xADE/7AAEwCf/7AAoP+wAKH/sACi/7AAo/+wAKT/sAC9/84Av//OAMD/zgDB/84Awv/OAMX/xADG/8QAx//EAMj/xADJ/8QAyv/EAMv/xADM/8QAZgAF/5wABv+cAAf/nAAI/5wACf+cAAr/nAAL/5wADP+cAA3/nAAO/5wAD/+cABD/nAAR/5wAEv+cABP/nAAU/5wAFf+cABb/nAAX/5wAGP+cABn/nAAa/5wAG/+cABz/nAAd/5wAWf+wAJ//2ACg/9gAof/YAKL/2ACj/9gApP/YAL3/xAC//84AwP/OAMH/zgDC/84Aw//OAMX/xADG/8QAx//EAMj/xADJ/8QAyv/EAMv/xADM/8QA1P/YANX/2ADW/9gA1//YANj/2ADZ/9gA2v/YANv/2ADc/9gA3f/YAN7/2ADf/9gA4P/YAOH/2ADi/9gA4//YAOT/2ADl/9gA5v/YAOf/2ADo/9gA6f/YAOr/2ADr/9gA7P/YAO3/2ADw/9gA8f/YAPL/2ADz/9gA9P/YAPb/2AD3/9gA+P/YAPn/2AD6/9gA/P/iAP3/4gD+/+IA///iAQD/4gEB/+IBAv/iAQP/4gEE/+IBBf/iAQb/4gEH/+IBCP/iAQn/4gEK/+IBC//iAQz/4gIj/8QCJP/EAif/xAAYAJ//2ACg/9gAof/YAKL/2ACj/9gApP/YAL3/zgC//84AwP/OAMH/zgDC/84Axf+wAMb/sADH/7AAyP+wAMn/sADK/7AAy/+wAMz/sAD2/9gA9//YAPj/2AD5/9gA+v/YABMAn//sAKD/7ACh/+wAov/sAKP/7ACk/+wAvf/YAL//2ADA/9gAwf/YAML/2ADF/9gAxv/YAMf/2ADI/9gAyf/YAMr/2ADL/9gAzP/YAAUAnv+cAL3/nADE/5wBkf/EAZL/xAAFAJ7/nAC9/5wAxP+cAZH/xAGS/8QABQCe/5wAvf+cAMT/nAGR/8QBkv/EAAIr2AAEAAAtli48ABQAJgAA/+L/4v/Y/8T/xP+c/8T/4v/i/+L/4v/i/7D/2P+w/9j/zv/i/9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/xP/OAAAAAAAAAAAAAAAAAAAAAAAA/8QAAAAA/9j/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/E/9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/87/zv/YAAAAAP/O/87/2P/E/8T/xP/EAAD/2P+c/5z/zgAA/5wAAAAA/87/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/i/84AAP+S/+L/sP+c/+z/7P/s/+z/7P+wAAD/sP+w/5z/sP/EAAAAAP/iAAD/4v/YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/9j/2AAAAAAAAAAAAAAAAAAAAAAAAP/i//YAAP/i/9gAAAAAAAAAAP/YAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/Y/8QAAAAAAAAAAAAAAAAAAAAAAAD/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/iAAAAAAAAAAAAAAAAAAAAAAAA/+IAAAAA/+IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2AAAAAAAAAAAAAAAAP+w/8T/sP+w/7AAAP/E/9j/2AAAAAD/xP/E/8QAAAAAAAD/2AAA/8T/xP/Y/7r/7P+c/87/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2AAAAAD/2AAAAAAAAP/Y/9gAAAAAAAAAAAAA/8T/xP/E/8T/xAAA/87/zv/OAAAAAP/O/5z/xP/Y/9gAAAAAAAD/xP/YAAD/2P/YAAD/zgAAAAD/2AAAAAD/zv/Y/+IAAAAAAAAAAP/E/8T/xP/E/8QAAP/E/7D/xAAAAAD/xP/E/7D/xP/EAAAAAAAA/7D/xP/E/8T/zv+c/7AAAP+cAAD/ugAAAAAAAAAAAAAAAAAA/9gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/7AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/5z/2AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/i/+z/7P/sAAAAAAAAAAD/2AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+L/4v/i/+IAAP/iAAAAAAAAAAAAAAAAAAD/sP/EAAAAAAAAAAAAAAAAAAAAAP/sAAAAAAAAAAAAAAAAAAAAAP/Y/+L/4gAAAAAAAAAA/7D/sP+w/7D/xAAA/87/zv/OAAAAAAAA/87/xP/Y/84AAAAAAAD/sP/O/87/zv/YAAAAAAAAAAAAAAAAAAAAAP/2AAAAAAAAAAAAAP/s/+z/7P/s/+wAAAAAAAAAAAAAAAAAAP/iAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/9j/2AAAAAAAAAAAAAD/zv/i/+L/2P/iAAD/4v/O/7oAAAAAAAAAAAAA/+L/4gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/7P/s/+z/7AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAImPAAEAAApZioGABcAFAAA/8T/sP/E/8QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/+z/4v/iAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/2P/EAAD/2AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/8T/sP/s/7D/7P/i/+L/2AAUABT/zv/iAAAAAAAAAAAAAAAAAAAAAP/E/7AAAP+wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/uv/EAAD/pv/iAAAAAAAAAAAAAAAAAAD/xP/Y/9j/2P/s/+wAAAAA/7r/sAAA/7oAAAAAAAAAAAAAAAAAAAAA/8QAAAAAAAAAAAAAAAAAAP/E/7oAAP/E//b/4v/i/9gAAAAAAAD/9v/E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DgIODgz6DfwOAg4ODPoN/A4CDhoM+g4gDgIODgz6DfwOAg4aDPoN/A4CDiYM+g38DgIOLAz6DfwOAg4yDPoN/A4CDjgM+g4gDgIOCAz6DfwOAg4ODPoN/A4CDj4M+g38DgIORAz6DfwOAg4IDPoN/A4CDkoM+g5QDPoOVgz6DlwM+g5iDPoOXAz6DmgM+g5cDPoObgz6DlwM+g5uDPoOdAz6DmIM+g5cDPoOegz6DlwM+g6ADPoOhgz6DowM+g6SDPoNxgz6DpgM+g6MDPoOhgz6Dp4M+g6kDPoOjAz6DqoOsA62DPoOvA6wDsIM+g6qDrAOyAz6DqoOsA7ODPoOqg6wDsgM+g6qDrAOyAz6DqoOsA7UDPoOqg6wDtoM+g7gDrAOtgz6DqoOsA7IDPoOqg6wDuYM+g6qDrAO7Az6DqoOsA62DPoOqg6wDvIM+g74DPoO/gz6DvgM+g8EDPoPCgz6DxAM+g8WDPoPEAz6DxwM+g8iDygPHAz6Dy4PKA8cDPoPIg8oDzQM+g8iDygPHAz6DyIPKA86DPoPIg8oDzoM+g9ADygPRgz6DyIPKA8cDPoPIg8oD0wM+g9SDPoPWAz6D1IM+g9eDPoPZAz6D14M+g9qDPoPXgz6D2oM+g9wDPoPZAz6D14M+g92DPoPfAz6D2QM+g+CDPoPZAz6D4gM+g9kDPoPXgz6D44M+g+UD5oPoA+mD5QPmg+sD6YPlA+aD7IPpg+UD5oPrA+mD5QPmg+sD6YPlA+aD7gPpg++D5oPrA+mD5QPmg+4D6YPlA+aD8QPpg+UD5oPyg+mD5QPmg/QD6YPvg+aD6APpg+UD5oPrA+mD5QPmg/WD6YPlA+aD6APpg+UD5oPrA+mD74Pmg+gD6YPlA+aD6wPpg+UD5oP1g+mD5QPmg/cD6YPlA+aD6wPpg+UD5oP4g+mD5QPmg+gD6YPlA+aD6wPpg+UD5oP3A+mDxwM+g/oDPoP7gz6D/QM+g/6D5oQAA+mDxwM+g/oDPoPHAz6EAYM+g8cDPoQBgz6DzQM+g/oDPoPOgz6D+gM+g86DPoQDAz6D0YM+g/oDPoQEgz6EBgM+hASDPoQHgz6EBIM+hAeDPoQJAz6DPoM+hASDPoQHgz6ECoM+hAYDPoQEgz6EDAM+hA2DPoQGAz6EDwM+hBCDPoQSAz6EE4M+hBUDPoQWgz6EFQM+hBaDPoQVAz6EGAM+hBmDPoM+gz6EGwM+hBaDPoQcgz6EFoM+hB4DPoQWgz6EH4QhBCKEJAQfhCEEJYQkBB+EIQQnBCQEH4QhBCWEJAQfhCEEJYQkBB+EIQQohCQEH4QhBCoEJAQfhCEEK4QkBB+EIQQrhCQEH4QhBC0EJAQuhCEEIoQkBB+EIQQlhCQEH4QhBDAEJAQfhCEEIoQkBB+EIQQlhCQELoQhBCKEJAQfhCEEJYQkBB+EIQQwBCQEH4QhBDGEJAQfhCEEJYQkBB+EIQQzBCQEH4QhBCKEJAQfhCEENIQkBB+EIQQxhCQENgM+hDeDPoQ5Az6EOoM+hDkDPoQ8Az6EOQM+hDwDPoQ5Az6EPYM+hDkDPoQ8Az6EPwM+hECDPoRCAz6EQ4M+hEIDPoRFAz6EQgM+hEUDPoRCAz6ERoM+hEIDPoRIAz6ESYM+hEODPoRCAz6ERQM+hEIDPoRLAz6EQgM+hEyDPoROAz6ET4M+hE4DPoRRAz6ETgM+hFEDPoROAz6EUoM+hFQDPoRPgz6EVYM+g/0DPoRXBFiEWgM+hFcEWIRbgz6EVwRYhF0DPoRXBFiEXoM+hGAEWIRdAz6EVwRYhGGDPoRXBFiEYwM+hFcEWIRkgz6EVwRYhFuDPoRXBFiEW4M+hFcEWIRmAz6EYARYhFuDPoRXBFiEZgM+hFcEWIRngz6EVwRYhGkDPoRXBFiEaoM+hGAEWIRaAz6EVwRYhFuDPoRXBFiEbAM+hG2DPoRvAz6EVwRYhHCDPoRXBFiEWgM+hFcEWIRyAz6EVwRYhHIDPoRXBFiEc4M+hHUDPoR2gz6EdQM+hHgDPoRVgz6EeYM+hHsDPoR8gz6EewM+hH4DPoR7Az6EfgM+hH+DPoM+gz6EewM+hH4DPoR7Az6EgQM+g/uDPoSChIQD+4M+hIKEhAP7gz6EgoSEBIWDPoSChIQEhwM+hIKEhASIhIoEi4M+hIiEigSNAz6EiISKBI6DPoSIhIoEjQM+hIiEigSNAz6EiISKBJADPoSRhIoEjQM+hIiEigSQAz6EiISKBJMDPoSIhIoElIM+hIiEigSWAz6EiISKBJeDPoSRhIoEi4M+hIiEigSNAz6EiISKBJkDPoSIhIoEmoM+hIiEigSLgz6EiISKBJwDPoSdgz6EnwM+hKCDPoSiAz6Eo4M+hKUDPoSjgz6EpoM+hKODPoSoAz6Eo4M+hKgDPoSjgz6EpQM+hKODPoSpgz6Eo4M+hKsDPoSsgz6ErgM+hKyDPoSuAz6Er4M+hK4DPoSsgz6EsQM+hLKDPoSuAz6EtAS1gz6DPoS3BLiEugM+hLcEuIS7gz6EtwS4hL0DPoS3BLiEu4M+hLcEuIS7gz6EtwS4hL6DPoTABLWDPoM+hLcEuIS7gz6EtwS4hMGDPoS0BLWDPoM+hLcEuITDAz6EtAS1gz6DPoS3BLiExIM+hMYDPoTHgz6ExgM+hMkDPoTKgz6EzAM+hM2DPoTMAz6EyoM+hM8DPoTQgz6E0gTThNCDPoTVBNOE0IM+hNIE04TWgz6E0gTThNCDPoTSBNOE2AM+hNIE04TYAz6E2YTThNsDPoTSBNOE3IM+hN4E34ThAz6E4oM+hOQDPoTigz6EiIM+hOWDPoSIgz6E5wM+hOiDPoTqAz6EiIM+hOcDPoTrgz6E5YM+hIiDPoTtAz6EkYM+hOWDPoTugz6E5YM+hPADPoTlgz6EiIM+hPGDPoP7hPME9IT2A/uE8wT3hPYD+4TzBPkE9gP7hPME94T2A/uE8wT3hPYD+4TzBPqE9gSFhPME94T2A/uE8wT6hPYD+4TzBPwE9gP7hPME/YT2A/uE8wT/BPYEhYTzBPSE9gP7hPME94T2A/uE8wUAhPYD+4TzBPSE9gP7hPME94T2BIWE8wT0hPYD+4TzBPeE9gP7hPMFAIT2A/uE8wUCBPYDPoTzBQOE9gP7hPMFBQT2A/uE8wT0hPYD+4TzBPeE9gP7hPMFAgT2BQaDPoUIAz6FCYM+hQsDPoUMgz6EzAM+hQ4DPoUPgz6FEQM+hRKDPoURAz6FFAM+hREDPoUUAz6FFYM+hRKDPoUXAz6FEoM+hRcDPoUYgz6FGgM+hRKDPoUbgz6FHQM+hRuDPoUegz6FG4M+hR6DPoUgAz6DPoM+hRuDPoUegz6FIYM+hR0DPoUbgz6FIwM+hSSDPoUdAz6EVYM+hSYDPoUngz6FKQUqhSeDPoUpBSqFJ4M+hSkFKoUsAz6DPoUqhS2DPoUpBSqFJ4M+hS8FKoUwgz6FKQUqhTIDPoUpBSqEVYUzhTUFNoRVhTOFOAU2hFWFM4U5hTaEVYUzhTgFNoRVhTOFOAU2hFWFM4U7BTaEVYUzhTyFNoRVhTOFPgU2hFWFM4U+BTaEVYUzhT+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AfAAAQHwAAEB8AAAAd4AAAHkAAAB3gAAAeQAAAHeAAAB5AABAfYAAQH2AAEB9gABAfYAAQH2AAEB9gA3ARQBGgEgASYBLAEyATgBPgFEAUoBUAFWAVwBYgFoAW4BdAF6AYABhgGMAZIBmAGeAaQBqgGwAaoBtgG8AcIBvAG2AbwBwgG8AcgBzgHUAc4B2gHgAeYB7AHmAewB8gH4AUQBSgH+AgQBUAIKAhACFgIcAiICKAIuAjQCOgJAAYYCQAJGAkwCUgJMAlgCXgJkAmoCcAJ2ARoCfAKCAogCBAKOAgQClAKaAqABvAKmAbwCrAKyArgCvgLEAsoClALQASwC1gJMAtwCTAJSAuIC6ALuAhYA3gL0AvoDAAABAAAAAAAB/8AAAAAB/8D/CgABAAAB9AAB/8ACQAAB/woCQAAB/8ADugAB/64DtwAB/64CQAABAhYAAAABAgwCQAABAi4AAAABAjgCQAABAkYAAAABAlACQAABAjEAAAABAicCQAABAjUAAAABAisCQAABAmcAAAABAmcCQAABAaIAAAABAZgCQAABAfIAAAABAfICQAABAgsAAAABAgQCQAABAkAAAAABAkoCQAABAlIAAAABAlwCQAABAwAAAAABAwACQAABAwf+4gABAxECQAABAwcAAAABAi7+xAABAiQCQAABAi7/CgABAfT+ygABAgECQAABAecAAAABArkAAAABAq8CQAABAy0AAAABAy0CQAABAiYAAAABAhwCQAABAhcAAAABAg0CQAABAl0CQAABAekAAAABAgACQAABAkMAAAABAkMCQAABAkIAAAABAkwCQAABAlMAAAABAaYCQAABAkoAAAABAZMCQAABAqMAAAABAqMCQAABAe0CQAABAjcAAAABAi0CQAABAjYAAAABAjYCQAABAgIAAAABAZ8AAAABAcgCQAABAhf/BgABAhf/OgABAhkAAAABAg8CQAABAi7/BgABAi7/QgABAc0AAAABAc0CQAABAjAAAAABAj8CQAABAlwAAAABAmYCQQABAhkCQAABAkYCQAABAqMCYAABAhAAAAABAhACQAABAfYAAAAB/7QDiwABATMAAAABATMCvAABBoAGlgABAAwAPgAMAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAARgAAAEwAAABGAAAATAAAAEYAAABMAAYAIAAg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//8AH//2AlwDlQAiAD4AAAAHArYBXADI//8AH//2AlwDlQAiAD4AAAAHArUBXADI//8AH/7LAlwCxgAiAD4AAAADAr8BVwAA//8AH//2AlwDdwAiAD4AAAAHArEBXADI//8AH//2AlwDVwAiAD4AAAAHAroBXADIAAEARAAAAnACvAALAAATMxEhETMRIxEhESNEkAENj4/+85ACvP7iAR79RAEr/tUAAAIAEQAAArUCvAATABcAAAEjESMRIREjESM1MzUzFSE1MxUzByEVIQK1PJD+8488PI8BDZA8zP7zAQ0B8P4QASv+1QHwWnJycnJaUv//AET/IAJwArwAIgBFAAAAAwLCAVsAAP//AEQAAAJwA5UAIgBFAAAABwK1AVsAyP//AET/NAJwArwAIgBFAAAAAwK9AVsAAAABAFoAAADpArwAAwAAEzMRI1qPjwK8/UQAAAD//wBa//YC7AK8ACIASgAAAAMAWAFDAAD//wBaAAABQAOVACIASgAAAAcCswCiAMj//wAAAAABRAOLACIASgAAAAcCtwCiAMj////3AAABTQOVACIASgAAAAcCtgCiAMj////3AAABTQOVACIASgAAAAcCtQCiAMj////2AAABTgN3ACIASgAAAAcCsACiAMj//wBaAAAA6QN3ACIASgAAAAcCsQCiAMj//wBa/zQA6QK8ACIASgAAAAMCvQCiAAD//wADAAAA6QOVACIASgAAAAcCsgCiAMj//wAmAAABFwPbACIASgAAAAcCuwCiAMj////3AAABTQNXACIASgAAAAcCugCiAMgAAQAj/xYA/wK8ABQAAAUGBiMiJjU0NyMRMxEjBhUUFjMyNwD/EzoeNTxeJ48RWRgYEyvCExU1MlEyArz9RD01DxUQAP////gAAAFFA3UAIgBKAAAABwK5AKIAyAABAAX/9gGpArwADwAAFiYnNxYWMzI2NREzERQGI41lIzkcQiIxKpBwdAomImEaHEBIAcv+JXd0//8ABf/2AbYDlQAiAFgAAAAHArUBCwDIAAEARAAAAoUCvAALAAAhAwcVIxEzERMzAxMB5blYkJDoqNr7ATptzQK8/ssBNf7y/lIAAP//AET+ywKFArwAIgBaAAAAAwK/AUwAAAABAEQAAAIeArwABQAAEzMRIRUhRJABSv4mArz9t3MA//8ARAAAAh4DlQAiAFwAAAAHArMAjQDI//8ARAAAAh4CxgAiAFwAAAAHAqcBUv/W//8ARP7LAh4CvAAiAFwAAAADAr8BKwAA//8ARAAAAh4CvAAiAFwAAAAHAiwA3ABV//8ARP80Ah4CvAAiAFwAAAADAr0BKwAA////4v80Ah4DVwAiAFwAAAAjAr0BKwAAAAcCugCNAMj//wBE/2UCHgK8ACIAXAAAAAMCwwErAAAAAQADAAACHgK8AA0AACUVIREHNTcRMxE3FQcVAh7+JkFBkJubc3MBABtwGwFM/vFBdD/IAAEARAAAAuwCvAAMAAABESMRAyMDESMRMxMTAuyOk2aTjpe9vQK8/UQBnP5kAZz+ZAK8/eMCHQD//wBE/zQC7AK8ACIAZQAAAAMCvQGYAAAAAQBEAAACdwK8AAkAAAERIwERIxEzARECd4X+4Y+LARkCvP1EAcz+NAK8/jsBxQD//wBEAAACdwOVACIAZwAAAAcCswFdAMj//wBEAAACdwOVACIAZwAAAAcCtgFdAMj//wBE/ssCdwK8ACIAZwAAAAMCvwFdAAD//wBEAAACdwN3ACIAZwAAAAcCsQFdAMj//wBE/zQCdwK8ACIAZwAAAAMCvQFdAAAAAQBE/vACdwK8ABQAABMzAREzERQGIyInNxYzMjY1JwERI0SLARmPaWNdOi41KSYkAf7qjwK8/jwBxP0DZWoyWSQ0NU4Bvv40AAAA//8ARP9lAncCvAAiAGcAAAADAsMBXQAA//8ARAAAAncDdQAiAGcAAAAHArkBXQDIAAIAH//2ApMCxgAPABsAABYmJjU0NjYzMhYWFRQGBiM2NjU0JiMiBhUUFjP4jktLjmFijUtLjWJQW1tQT1tbTwpWonBwolZWonBwolZyg3Nzg4Nzc4MAAP//AB//9gKTA5UAIgBwAAAABwKzAVkAyP//AB//9gKTA4sAIgBwAAAABwK3AVkAyP//AB//9gKTA5UAIgBwAAAABwK2AVkAyP//AB//9gKTA5UAIgBwAAAABwK1AVkAyP//AB//9gKTA+sAIgBwAAAABwLNAlQAyP//AB//NAKTA5UAIgBwAAAAIwK9AVkAAAAHArUBWQDI//8AH//2ApMD6wAiAHAAAAAHAs4CVADI//8AH//2ApMEIQAiAHAAAAAHAs8CVADI//8AH//2ApMEHgAiAHAAAAAHAtACVADI//8AH//2ApMDdwAiAHAAAAAHArABWQDI//8AH/80ApMCxgAiAHAAAAADAr0BWQAA//8AH//2ApMDlQAiAHAAAAAHArIBWQDI//8AH//2ApMD2wAiAHAAAAAHArsBWQDIAAIAH//2AwwCxgAZACUAAAEVFAYHFhUUBgYjIiYmNTQ2NjMyFhc2NjU1AjY1NCYjIgYVFBYzAwxGOwhLjWJhjktLjmFmkSQZFflbW1BPW1tPArw0Q2sbMDFwolZWonBwolZdWBc4KDT9rINzc4ODc3ODAAD//wAf//YDDAOVACIAfgAAAAcCswFZAMj//wAf/zQDDALGACIAfgAAAAMCvQFZAAD//wAf//YDDAOVACIAfgAAAAcCsgFZAMj//wAf//YDDAPbACIAfgAAAAcCuwFZAMj//wAf//YDDAN1ACIAfgAAAAcCuQFZAMj//wAf//YCkwOVACIAcAAAAAcCtAFZAMj//wAf//YCkwNXACIAcAAAAAcCugFZAMgAAwAf/9UCkwLVABcAHwAnAAAAFhUUBgYjIicHIzcmJjU0NjYzMhc3MwcAFxMmIyIGFRY2NTQnAxYzAlg7S41iTTwgbz0uMUuOYT0wEHMq/pAYxhgcT1v6WyjSIi0CWJZkcKJWGzx0L41ZcKJWEB9P/oU4AXgJg3P2g3NqQf51Fv//AB//1QKTA5UAIgCGAAAABwKzAVkAyP//AB//9gKTA3UAIgBwAAAABwK5AVkAyAACAB//9wNQAsUAFgAiAAABFTMVIxUhFSE1BiMiJjU0NjMyFzUhFQA2NTQmIyIGFRQWMwJE7OwBDP5lPk6AioqATz0Bm/4hRENBQ0BAQwJJpWjJcyQtua6uuSsic/4ffnh5fXl9fXkAAAIARAAAAikCvAAKABMAABMzMhYVFAYjIxUjEzI2NTQmIyMVROl8gIN+VJDwNDU5OFgCvHFudHnwAWI9Ojc55wACAEQAAAIYArwADAAVAAATMxUzMhYVFAYjIxUjEzI2NTQmIyMVRI9LeoCDfEaP4TI2OTdKArxcb2pwd6ABEjo3NTfdAAIAH/9+ApMCxgATAB8AACQGBxYXByYmJyYmNTQ2NjMyFhYVBBYzMjY1NCYjIgYVApN0a1d/FmLUOm14S45hYo1L/hxbT1BbW1BPW9G1Gx0EYgVMMBq3jnCiVlaicHODg3Nzg4NzAAAAAgBEAAACTQK8ABQAHAAAEzMyFhUUBgcVFhYXEyMnJiYjIxEjEzI2NTQjIxVE93d2OjcTFQdnmVAMJi8vkOg3OXJWArxhYkViFgIOGRD+/dUgFf72AXw3NWHNAP//AEQAAAJNA5UAIgCNAAAABwKzASsAyP//AEQAAAJNA5UAIgCNAAAABwK2ASsAyP//AET+ywJNArwAIgCNAAAAAwK/ASsAAP//AET/NAJNArwAIgCNAAAAAwK9ASsAAP//AET/NAJNA1cAIgCNAAAAIwK9ASsAAAAHAroBKwDI//8ARP9lAk0CvAAiAI0AAAADAsMBKwAAAAEAHP/2AgsCxgAqAAAWJic3FhYzMjY1NCYmJy4CNTQ2NjMyFhcHJiMiBhUUFhYXHgIVFAYGI8N/KFMhXikuOBIyOUtWKTpqRUx1G1sySS4yGUJCQEkgPXFLCkA8UCcyKiIZICEcJUBLMjdULjozRD4kIRQgJh8ePEozPFsxAAD//wAc//YCCwOVACIAlAAAAAcCswEWAMj//wAc//YCCwOVACIAlAAAAAcCtgEWAMgAAQAc/w4CCwLGAD4AACQGBwcyFhUUBiMiJic3FjMyNjU0JgcnNyYmJzcWFjMyNjU0JiYnLgI1NDY2MzIWFwcmIyIGFRQWFhceAhUCC25fISo0QTUZNRANICIVFiUeHSpCayJTIV4pLjgSMjlLVik6akVMdRtbMkkuMhlCQkBJIGxpCzopJCw3DAk3DBEPEBECIUoIPjRQJzIqIhkgIRwlQEsyN1QuOjNEPiQhFCAmHx48SjP//wAc//YCCwOVACIAlAAAAAcCtQEWAMj//wAc/ssCCwLGACIAlAAAAAMCvwEWAAD//wAc//YCCwN3ACIAlAAAAAcCsQEWAMj//wAc/zQCCwLGACIAlAAAAAMCvQEWAAAAAQBE//YCZAK8ABsAAAQmJzcWMzI2NTQmJic1NyMRIxEhFQcWFRQGBiMBUlUUTB85JiwkU0tirI8B1XfCNWE+CjIvODM3LiUwIw8+w/23ArxQ2i2iPF00AAIAH//3ApECxQAWAB4AAAAWFhUUBgYjIiY1NSEmJiMiBgcnNjYzEjY3BRUUFjMBsJNOTpBikqAB4AtcTDtiIlElkFpUWAn+sFZOAsVWo3FuoVW5pjxdZTg3VEFL/aNkXgEJWGAAAAAAAQAPAAACPwK8AAcAABMjNSEVIxEj39ACMNCQAlJqav2uAAAAAQAPAAACPwK8AA8AAAEVMxUjESMRIzUzNSM1IRUBb5eXkJaW0AIwAlLRYP7fASFg0Wpq//8ADwAAAj8DlQAiAJ4AAAAHArYBJwDIAAEAD/8OAj8CvAAdAAAhBzIWFRQGIyImJzcWMzI2NTQmByc3IxEjNSEVIxEBVCYqNEE1GTUQDR8jFRYlHh0vItACMNBCKSQsNwwJNwwRDxARAiFSAlJqav2uAAD//wAP/ssCPwK8ACIAngAAAAMCvwEnAAD//wAP/zQCPwK8ACIAngAAAAMCvQEnAAD//wAP/2UCPwK8ACIAngAAAAMCwwEnAAAAAQA8//YCWwK8AA8AABYmNREzERQzMjURMxEUBiPFiZB/gJCKhgqQiwGr/leqqgGp/lWLkAAAAP//ADz/9gJbA5UAIgClAAAABwKzAUsAyP//ADz/9gJbA4sAIgClAAAABwK3AUsAyP//ADz/9gJbA5UAIgClAAAABwK2AUsAyP//ADz/9gJbA5UAIgClAAAABwK1AUsAyP//ADz/9gJbA3cAIgClAAAABwKwAUsAyP//ADz/9gJbBAwAIgClAAAABwLSAUsAyP//ADz/9gJbBAwAIgClAAAABwLTAUsAyP//ADz/9gJbBAwAIgClAAAABwLUAUsAyP//ADz/9gJbA+4AIgClAAAABwLVAUsAyP//ADz/NAJbArwAIgClAAAAAwK9AUsAAP//ADz/9gJbA5UAIgClAAAABwKyAUsAyP//ADz/9gJbA9sAIgClAAAABwK7AUsAyAABADz/9gMPArwAGQAAARUUBgcVFAYjIiY1ETMRFDMyNREzFTY2NTUDD2RQioaGiZB/gJApIQK8NFF4EZ2LkJCLAav+V6qqAanBHEAxNAAA//8APP/2Aw8DlQAiALIAAAAHArMBSwDI//8APP80Aw8CvAAiALIAAAADAr0BSwAA//8APP/2Aw8DlQAiALIAAAAHArIBSwDI//8APP/2Aw8D2wAiALIAAAAHArsBSwDI//8APP/2Aw8DdQAiALIAAAAHArkBSwDI//8APP/2AlsDlQAiAKUAAAAHArQBSwDI//8APP/2AlsDVwAiAKUAAAAHAroBSwDIAAEAPP8WAlsCvAAfAAABERQGBwYVFBYzMjcXBgYjIiY1NDcmJjURMxEUMzI1EQJbbGhQGBgTKxITOh41PE92eJB/gAK8/lV7jQ86Mg8VEDwTFTUySy8JjoMBq/5XqqoBqQAAAP//ADz/9gJbA7cAIgClAAAABwK4AUsAyP//ADz/9gJbA3UAIgClAAAABwK5AUsAyAABAA8AAAJ4ArwABgAAAQMjAzMTEwJ484Pzlp+eArz9RAK8/fsCBQAAAQAZAAADUQK8AAwAAAEDIwMDIwMzExMzExMDUZOJgICJk5lMc4hzTAK8/UQCCf33Arz+MQHP/jEBzwD//wAZAAADUQOVACIAvgAAAAcCswG1AMj//wAZAAADUQOVACIAvgAAAAcCtQG1AMj//wAZAAADUQN3ACIAvgAAAAcCsAG1AMj//wAZAAADUQOVACIAvgAAAAcCsgG1AMgAAQAbAAACdQK8AAsAABMDMxc3MwMTIycHI/XRooKBo9HaoI2NoAFmAVbj4/6q/prv7wAAAAEADwAAAmUCvAAIAAATAzMTEzMDESPy45yPj5zjkAEYAaT+3gEi/lz+6AD//wAPAAACZQOVACIAxAAAAAcCswE6AMj//wAPAAACZQOVACIAxAAAAAcCtQE6AMj//wAPAAACZQN3ACIAxAAAAAcCsAE6AMj//wAPAAACZQN3ACIAxAAAAAcCsQE6AMj//wAP/zQCZQK8ACIAxAAAAAMCvQE6AAD//wAPAAACZQOVACIAxAAAAAcCsgE6AMj//wAPAAACZQPbACIAxAAAAAcCuwE6AMj//wAPAAACZQN1ACIAxAAAAAcCuQE6AMgAAQAbAAACNQK8AAkAADcBITUhFQEhFSEbAVn+wwHx/qoBY/3mRgIDc0j9/3MAAAD//wAbAAACNQOVACIAzQAAAAcCswEoAMj//wAbAAACNQOVACIAzQAAAAcCtgEoAMj//wAbAAACNQN3ACIAzQAAAAcCsQEoAMj//wAb/zQCNQK8ACIAzQAAAAMCvQEoAAAAAgBEAAACPAK8AA0AFgAAIScjIxUjETMyFhUUBxMBMzI2NTQmIyMBp4wCRo/feXt0mf6XUTI2ODJP/f0CvGtqmzX+6QFvOzgxNgAAAAIAHv/2AeMB/gAgACsAABYmJjU0NjMzNTQmIyIGByc2NjMyFhUVFBYXIyYmJyMGIzY2NTUjIgYVFBYzmE4senFOLystUho4KXA8ZHIHBXEGBgICOWBPP1IzNykkCilJLU1SFSgrIBxKJy1eU+QXPhQNGRZGYDEmMiYkHiEAAAD//wAe//YB4wLNACIA0wAAAAMCswEFAAD//wAe//YB4wLDACIA0wAAAAMCtwEFAAD//wAe//YB4wNKACIA0wAAAAMCxgIAAAD//wAe/zQB4wLDACIA0wAAACMCvQEHAAAAAwK3AQUAAP//AB7/9gHjA0oAIgDTAAAAAwLHAgAAAP//AB7/9gHjA48AIgDTAAAAAwLIAgAAAP//AB7/9gHjA1IAIgDTAAAAAwLJAgAAAP//AB7/9gHjAs0AIgDTAAAAAwK2AQUAAP//AB7/9gHjAs0AIgDTAAAAAwK1AQUAAP//AB7/9gH3AyMAIgDTAAAAAwLNAgAAAP//AB7/NAHjAs0AIgDTAAAAIwK9AQcAAAADArUBBQAA//8AHv/2AeMDIwAiANMAAAADAs4CAAAA//8AHv/2Ag4DWQAiANMAAAADAs8CAAAA//8AHv/2AeMDVgAiANMAAAADAtACAAAA//8AHv/2AeMCrwAiANMAAAADArABBQAA//8AHv80AeMB/gAiANMAAAADAr0BBwAA//8AHv/2AeMCzQAiANMAAAADArIBBQAA//8AHv/2AeMDEwAiANMAAAADArsBBQAAAAIAG//2Ae0B/gAWACMAABYmNTQ2NjMyFhczNTMRFBcjJjUjBgYjNjY1NTQmIyIGFRQWM4dsM109LD4YAn4DdwICFUwrST0/LjI0NTEKj31Ncj0eHzP+kWUgGCojKWI8M2cwQVJNUVf//wAe//YB4wKPACIA0wAAAAMCugEFAAAAAgAe/xYB+QH+ADEAPAAABQYGIyImNTQ3IyYmJyMGIyImJjU0NjMzNTQmIyIGByc2NjMyFhUVFBYXIwYVFBYzMjcDIyIGFRQWMzI2NQH5EzoeNTxeCQYGAgI5YDFOLHpxTi8rLVIaOClwPGRyBwURWRgYEyuQUjM3KSQwP8ITFTUyUTINGRZGKUktTVIVKCsgHEonLV5T5Bc+FD01DxUQAWUmJB4hMSb//wAe//YB4wLvACIA0wAAAAMCuAEFAAAABQAe//YB4wN+AAMADwAbADwARwAAATMHIwYmNTQ2MzIWFRQGIzY2NTQmIyIGFRQWMwImJjU0NjMzNTQmIyIGByc2NjMyFhUVFBYXIyYmJyMGIzY2NTUjIgYVFBYzARJsR10EOzsvLjs7LhYbGxYWGxsWbU4senFOLystUho4KXA8ZHIHBXEGBgICOWBPP1IzNykkA35t6jgsLDg4LCw4MRwXFxwcFxcc/Z4pSS1NUhUoKyAcSictXlPkFz4UDRkWRmAxJjImJB4hAAD//wAe//YB4wKtACIA0wAAAAMCuQEFAAAAAwAe//YDFgH+ACkAMQA8AAAlIRYzMjY3FwYGIyImJwYGIyImNTQ2MzM1NCYjIgYHJzY2MzIXNjMyFhUnNCYjIgYHMwUjIgYVFBYzMjY1Axb+sg5oKT0gRBxyRDRWHyJbMVdqamtVKyktSxo3KGk8ajY/Xmt2fTUxKzYIz/6vTDIwJiIsOtZ1HiNCMDoiIB8jV0dMSx4pKh8dSikrOTmDeS4wNjc0VSAiHiAyJQAAAP//AB7/9gMWAs0AIgDsAAAAAwKzAZwAAAACADH/9gITAuYAFAAhAAAEJicjFAcjNjURMxEzNjMyFhUUBiM2NjU0JiMiBhUVFBYzARRRFwIBeAN/AitmYG1xYhw4ODUyQj81CioiMBIdaAJh/ts9hnZ9j2JXUU1SQDFnMj0AAQAb//YB3gH+ABkAABYmNTQ2MzIWFwcmJiMiBhUUFjMyNjcXBgYjoIWFdEZoHE0TPyU8REQ8JT4UTRxoRgqLeXqKNDBDISRWTExWJSBDMDQAAAD//wAb//YB3gLNACIA7wAAAAMCswEaAAD//wAb//YB3gLNACIA7wAAAAMCtgEaAAAAAQAb/w4B3gH+AC4AACQ2NxcGBgcHMhYVFAYjIiYnNxYzMjY1NCYHJzcmJjU0NjMyFhcHJiYjIgYVFBYzAT8+FE0XUDQiKjRBNRk1EA0hIhQWJB4dKWRwhXRGaBxNEz8lPEREPFglIEMoMgc7KSQsNwwJNwwRDxARAiFKC4dweoo0MEMhJFZMTFYAAP//ABv/9gHeAs0AIgDvAAAAAwK1ARoAAP//ABv/9gHeAq8AIgDvAAAAAwKxARoAAAACABv/9gH9AuYAFgAjAAAWJjU0NjYzMhYXMxEzERQXIyY1IwYGIzY2NTU0JiMiBhUUFjOMcTRhQSxDGQJ/A3gBAhdRLE4/QjI1ODg1Co99THI+Hh8BJf2faB0RMSIqYj0yZzFAUk1RVwAAAAACACD/9gHiAswAHQApAAAAFhUUBgYjIiYmNTQ2NjMyFyYnByc3Jic3Fhc3FwcCNjU0JiMiBhUUFjMBkFI5aEZAZDc3Yz4jIh0wfi5kNDIKYlB3LlwYNzcvLjQ0LgIOr2JPd0E4ZkJDajwSOyxSREEcCEwLLU1FO/4NRTw9R0Y+O0YAAP//ABv/9gLcAvwAIgD1AAAABwKnAioADAACABv/9gI2AuYAHgArAAABERQXIyY1IwYGIyImNTQ2NjMyFhczNSM1MzUzFTMVAzQmIyIGFRQWMzI2NQH6A3gBAhdRLGJxNGFBLEMZAoyMfzy7QjI1ODg1NT8CSP49aB0RMSIqj31Mcj4eH4dXR0dX/uYxQFJNUVc9MgD//wAb/zQB/QLmACIA9QAAAAMCvQEhAAD//wAb/2UB/QLmACIA9QAAAAMCwwEhAAAAAgAg//YB/wH+ABMAGwAAJSEWMzI2NxcGBiMiJjU0NjMyFhUnNCYjIgYHMwH//qQQayxBH0UddUZ1goNzbnt9OzQvOgjgy2oeI0IwOol5eoyKey8zOz03//8AIP/2Af8CzQAiAPsAAAADArMBEgAA//8AIP/2Af8CwwAiAPsAAAADArcBEgAA//8AIP/2Af8CzQAiAPsAAAADArYBEgAA//8AIP/2Af8CzQAiAPsAAAADArUBEgAA//8AIP/2AgQDIwAiAPsAAAADAs0CDQAA//8AIP80Af8CzQAiAPsAAAAjAr0BFwAAAAMCtQESAAD//wAg//YB/wMjACIA+wAAAAMCzgINAAD//wAg//YCGwNZACIA+wAAAAMCzwINAAD//wAg//YB/wNWACIA+wAAAAMC0AINAAD//wAg//YB/wKvACIA+wAAAAMCsAESAAD//wAg//YB/wKvACIA+wAAAAMCsQESAAD//wAg/zQB/wH+ACIA+wAAAAMCvQEXAAD//wAg//YB/wLNACIA+wAAAAMCsgESAAD//wAg//YB/wMTACIA+wAAAAMCuwESAAD//wAg//YB/wKPACIA+wAAAAMCugESAAAAAgAg/00B/wH+ACQALAAAJSEWMzI2NxcGBwYVFBYzMjcXBgYjIiY1NDcGIyImNTQ2MzIWFSc0JiMiBgczAf/+pBBrLEEfRRYtNxgYFSkTEzofNTwTBw51goNzbnt9OzQvOgjgy2oeI0ImHC4rDxURPBMWNjIlHQGJeXqMinsvMzs9NwD//wAg//YB/wKtACIA+wAAAAMCuQESAAAAAgAg//YB/wH+ABMAGwAAABYVFAYjIiY1NSEmIyIGByc2NjMSNjcjFRQWMwF8g4NzbnsBXBBsK0IfRRx3RTM7COE7NAH+iHp6jIp7LmoeIkEwOv5gPTcGMzsAAAABAAsAAAGCAs0AFwAAEyM1MzU0NjMyFhcHJiYjIgYVFTMVIxEjXVJSXFAlQBQsDCAQHSGNjX8BnVc8SVQXFEwLDCYhMlf+YwACABv/FAH6Af4AHAApAAABERQGIyImJzcWFjMyNjU1BgYjIiY1NDYzMhczNwc0JiMiBhUUFjMyNjUB+n58OmcoKyRQJERCFEYwaHNuZGgvAgoVODU4PDs5NTgB9P4gf4EcGlcSFVVWEBsdiHx4hUk/20FFU05OUD86AAD//wAb/xQB+gLDACIBDwAAAAMCtwEJAAD//wAb/xQB+gLNACIBDwAAAAMCtgEJAAD//wAb/xQB+gLNACIBDwAAAAMCtQEJAAD//wAb/xQB+gMYACIBDwAAAAMCqAClAAD//wAb/xQB+gKvACIBDwAAAAMCsQEJAAD//wAb/xQB+gKPACIBDwAAAAMCugEJAAAAAQAwAAACBwLmABMAABMzETY2MzIWFREjETQmIyIGFREjMIAXUzFVZ4AyLDdCgALm/tMgJXBi/tQBIzpCTUL+8AAAAAAB//UAAAIHAuYAGwAAABYVESMRNCYjIgYVESMRIzUzNTMVMxUjFTY2MwGgZ4AyLDdCgDs7gISEF1MxAf5wYv7UASM6Qk1C/vACSFdHR1ePICUAAP//ADD/IAIHAuYAIgEWAAAAAwLCARsAAP//ADAAAAIHA78AIgEWAAAABwK1AN0A8v//ADD/NAIHAuYAIgEWAAAAAwK9ARsAAAACADcAAADaAsQACwAPAAASJjU0NjMyFhUUBiMHMxEjYywsJSUtLCY/f38CLikiIikpIiIpOv4MAAEATQAAAMsB9AADAAATMxEjTX5+AfT+DAAAAP//AE0AAAEqAs0AIgEcAAAAAwKzAIwAAP///+oAAAEuAsMAIgEcAAAAAwK3AIwAAP///+EAAAE3As0AIgEcAAAAAwK2AIwAAP///+EAAAE3As0AIgEcAAAAAwK1AIwAAP///+AAAAE4Aq8AIgEcAAAAAwKwAIwAAP//ADf/NADaAsQAIgEbAAAAAwK9AIgAAP///+0AAADLAs0AIgEcAAAAAwKyAIwAAP//ABAAAAEBAxMAIgEcAAAAAwK7AIwAAP//ADf/MwH6AsQAIgEbAAAAAwEpAREAAP///+EAAAE3Ao8AIgEcAAAAAwK6AIwAAAACAAT/FgDgAsQACwAgAAASJjU0NjMyFhUUBiMTBgYjIiY1NDcjETMRIwYVFBYzMjdjLCwlJS0sJlgTOh41PF4Zfw9ZGBgTKwIuKSIiKSkiIin9EBMVNTJRMgH0/gw9NQ8VEAD////iAAABLwKtACIBHAAAAAMCuQCMAAAAAv+//zMA6QLEAAsAGAAAEiY1NDYzMhYVFAYjAic3FjMyNjURMxEUI3IuLiUkLi0lqi4HICArKYC5Ai4qISArKiEhKv0FDFkDKCkCDv30tQAB/7//MwDMAfQADAAABic3FjMyNREzERQGIxcqBxskSH9TWs0MWQNRAg799FhdAP///7//MwE5As0AIgEqAAAAAwK1AI4AAAABADIAAAISAuYACwAAIScHFSMRMxE3MwcTAYKUPICAsJ25zOk7rgLm/mGttf7BAP//ADL+ywISAuYAIgEsAAAAAwK/AQoAAAABADIAAAISAfQACwAAIScHFSMRMxU3MwcTAYKHSYCAsZyvwtdQhwH00tLA/swAAAABADn/9gEyAuYADQAAFiY1ETMRFBYzMjcXBiN8Q38XFxciEy1JCkVBAmr9lBYVDUQiAAD//wA5//YBMgO/ACIBLwAAAAcCswB5APL//wA5//YBkgLoACIBLwAAAAcCpwDg//j//wA5/ssBMgLmACIBLwAAAAMCvwC4AAD//wA5//YBigLmACIBLwAAAAcCLACkAEz//wA5/zQBMgLmACIBLwAAAAMCvQC4AAD////O/zQBMgOBACIBLwAAACMCvQC4AAAABwK6AHkA8v//AA3/ZQFjAuYAIgEvAAAAAwLDALgAAAABABL/9gE7AuYAFQAAJQYjIiY1NQc1NxEzETcVBxUUFjMyNwE7LUlAQzAwf11dFxcXIhgiRUGyFF0UAVv+2idbKOoWFQ0AAAABACwAAAMZAf4AJgAAEzQnMxYVMzY2MzIWFzY2MzIWFREjETQmIyIGFREjETQmIyIGFREjMARwBQIQVDg2TA0UUjNTX38uKCw1fiwoKzd/AW9kISgvLTQvKSkva17+ywEnNTs9NP7aASM3PUEz/t3//wAs/zQDGQH+ACIBOAAAAAMCvQGkAAAAAQArAAAB/gH+ABcAABM0JzMWFTM2NjMyFhURIxE0JiMiBhURIy8EeAUDEls4Vlh/Ki41Q4ABcFspKi0sNXRx/ucBGkE8Szv+7wAA//8AKwAAAf4CzQAiAToAAAADArMBFwAA//8ACwAAAnYCxgAmAqfu1gACATp4AAAA//8AKwAAAf4CzQAiAToAAAADArYBFwAA//8AK/7LAf4B/gAiAToAAAADAr8BFwAA//8AKwAAAf4CrwAiAToAAAADArEBFwAA//8AK/80Af4B/gAiAToAAAADAr0BFwAAAAEAK/8zAf4B/gAfAAAEJzcWMzI1ETQmIyIGFREjETQnMxYVMzY2MzIWFREUIwEcKwceIEkqLjVDgAR4BQMSWzhWWK7NDFkDUQE0QTxLO/7vAXBbKSotLDV0cf7OtAAA//8AK/9lAf4B/gAiAToAAAADAsMBFwAA//8AKwAAAf4CrQAiAToAAAADArkBFwAAAAIAIP/2AiMB/gALABcAABYmNTQ2MzIWFRQGIzY2NTQmIyIGFRQWM6iIiHl5iYl5PUZGPT1FRT0Kinp6iop6eopfWE1NWFhNTVgAAP//ACD/9gIjAs0AIgFEAAAAAwKzASEAAP//ACD/9gIjAsMAIgFEAAAAAwK3ASEAAP//ACD/9gIjAs0AIgFEAAAAAwK2ASEAAP//ACD/9gIjAs0AIgFEAAAAAwK1ASEAAP//ACD/9gIjAyMAIgFEAAAAAwLNAhwAAP//ACD/NAIjAs0AIgFEAAAAIwK9ASEAAAADArUBIQAA//8AIP/2AiMDIwAiAUQAAAADAs4CHAAA//8AIP/2AioDWQAiAUQAAAADAs8CHAAA//8AIP/2AiMDVgAiAUQAAAADAtACHAAA//8AIP/2AiMCrwAiAUQAAAADArABIQAA//8AIP80AiMB/gAiAUQAAAADAr0BIQAA//8AIP/2AiMCzQAiAUQAAAADArIBIQAA//8AIP/2AiMDEwAiAUQAAAADArsBIQAAAAIAIP/2AqYB/gAVACEAAAEVFAYHFRQGIyImNTQ2MzIWFzY2NTUCNjU0JiMiBhUUFjMCpkc8iXl5iIh5X38XFBLeRkY9PUVFPQH8NERrGwR6iop6eopWTxY0JTT+WVhNTVhYTU1YAAD//wAg//YCpgLNACIBUgAAAAMCswEhAAD//wAg/zQCpgH+ACIBUgAAAAMCvQEhAAD//wAg//YCpgLNACIBUgAAAAMCsgEhAAD//wAg//YCpgMTACIBUgAAAAMCuwEhAAD//wAg//YCpgKtACIBUgAAAAMCuQEhAAAABAAg//YCIwLAAAMABwATAB8AABMzByM3MwcjAiY1NDYzMhYVFAYjNjY1NCYjIgYVFBYz3nRkYPR0ZGCKiIh5eYmJeT1GRj09RUU9AsCZmZn9z4p6eoqKenqKX1hNTVhYTU1Y//8AIP/2AiMCjwAiAUQAAAADAroBIQAAAAMAIP/VAiMCFwAVAB0AJQAAABYVFAYjIicHIzcmJjU0NjMyFzczBwAXEyYjIgYVFjY1NCcDFjMB7zSJeTEpGFgpLzGIeS8lElwk/uAZjRISPUW/Rh2QFBYBsm5KeooMLU4hbkh6igojRP7nLAEMBVhNpVhNRiv+8AYAAP//ACD/1QIjAs0AIgFaAAAAAwKzASEAAP//ACD/9gIjAq0AIgFEAAAAAwK5ASEAAAADACD/9gM+Af4AHQApADEAACUhFjMyNjcXBgYjIiYnBiMiJjU0NjMyFzY2MzIWFQQ2NTQmIyIGFRQWMyU0JiMiBgczAz7+sg1pKT0gRBxyRDVYHzdxc3d3c3I3H1c0a3b9/jQ0MjU3NzUBtzUxKzYIz9Z1HiNCMDokIUWEgICERiIkg3mtU1JSU1RRUVTbMDY3NAAAAgAx/w4CFQH+ABUAIQAAEzQnMxYVMzY2MzIWFRQGIyImJyMRIwA2NTQjIgYVFRQWMzUEeAMCGVAxX25vYjBKEgOAASg4azRBQjEBb1E0HiQkKIx5eYogHf7bAUdXUZ89MmcwQQAAAAACADH/IgH/AuYAEQAeAAATMxE2NjMyFhUUBgYjIiYnFSMANjU0JiMiBhUVFBYzMX4TRyhhbTVjQiY/EX4BFjo4MjA4NS8C5v7oFhqHd1F4QRUS+wEzW09MVEE2TT9HAAACACD/DgIEAf4AFQAiAAAlIwYGIyImNTQ2MzIWFzM0NzMGFREjAjY1NTQmIyIGFRQWMwGAAxRML2BubmIyThYCA3kFf0JCQTQ1Nzk1OB8ji3l6iiYiJhhIPf2fAUdBMGcxPlBPUVcAAAEAMwAAAYMB/gAVAAATNCczFhUVMzY2MzIXFSYjIgYGFRUjNgN5BAQTYD4MEgQUMFMygAF6VSUnMQoxOwNlAjRXMtv//wAzAAABgwLNACIBYQAAAAMCswDHAAD//wAcAAABgwLNACIBYQAAAAMCtgDHAAD//wAy/ssBgwH+ACIBYQAAAAICv3kAAAD//wAz/zQBgwH+ACIBYQAAAAICvXkAAAD//wAc/zQBgwKPACIBYQAAACICvXkAAAMCugDHAAAAAP//ABj/ZQGDAf4AIgFhAAAAAwLDAMMAAAABABv/9gGeAf4AJwAAFiYnNxYWMzI2NTQmJyYmNTQ2MzIWFwcmIyIGFRQWFhceAhUUBgYjkmMUTxI4HSIsIDRbSmVUOFocSiM8HiEOKCw7QRszXDwKNCs3GR4jGhUZFCNINT5MKyg3KxUUDhIUERcrMyQwSSkAAP//ABv/9gGeAs0AIgFoAAAAAwKzAN4AAP//ABv/9gGeAs0AIgFoAAAAAwK2AN4AAAABABv/DgGeAf4AOwAAJAYHBzIWFRQGIyImJzcWMzI2NTQmByc3JiYnNxYWMzI2NTQmJyYmNTQ2MzIWFwcmIyIGFRQWFhceAhUBnlFGIio0QTUZNRANICIVFiUeHSo2URFPEjgdIiwgNFtKZVQ4WhxKIzweIQ4oLDtBG1tUDTwpJCw3DAk3DBEPEBECIUoGMSY3GR4jGhUZFCNINT5MKyg3KxUUDhIUERcrMyT//wAb//YBngLNACIBaAAAAAMCtQDeAAD//wAb/ssBngH+ACIBaAAAAAMCvwDeAAD//wAb//YBngKvACIBaAAAAAMCsQDeAAD//wAb/zQBngH+ACIBaAAAAAMCvQDeAAAAAQAt//YCJALGADEAAAQmJzcWFjMyNjU0JicmNTQ2NzY2NTQmIyIVESMRNDYzMhYVFAYHBgYVFBYXFhYVFAYjAS9ZFVIRKBsdIiErah8fGhorJmZ+dmpkbyglFhMoKjI2ZVMKLzA3Gh0lGhsiESlXIi4eGCUXICOI/iEB5Gt3VU0qOB8TFg0RIBQYRDRJWQAAAQAM//YBhwKZABYAABYmNTUjNTM1NzMVMxUjFRQWMzI3FwYjvVZbW3wEkZEoKSciBi1QClRM/1+BJKVf7CsoDFcVAAABAAz/9gGHApkAHgAAJQYjIiY1NSM1MzUjNTM1NzMVMxUjFTMVIxUUFjMyNwGHLVBNVkpKW1t8BJGRaGgoKSciCxVUTEpSY1+BJKVfY1I3KygMAP//AAz/9gIRAu0AIgFxAAAABwKnAV///QABAAz/DgGHApkAKwAABBYVFAYjIiYnNxYzMjY1NCYHJzcmJjU1IzUzNTczFTMVIxUUFjMyNxcGBwcBNjRBNRk1EA0hIhQWJB4dKzg9W1t8BJGRKCknIgYfOyFCKSQsNwwJNwwRDxARAiFNC1BA/1+BJKVf7CsoDFcPBTn//wAM/ssBhwKZACIBcQAAAAMCvwEFAAD////7//YBhwNUACIBcQAAAAcCsACnAKX//wAM/zQBhwKZACIBcQAAAAMCvQEFAAD//wAM/2UBsAKZACIBcQAAAAMCwwEFAAAAAQAw//YCBwH0ABcAABYmNREzERQWMzI2NREzERQXIyYnIwYGI4lZgCosNUSACHkIAQISWTkKdHABGv7lQDxRPAEK/oszTC0rLTUA//8AMP/2AgcCzQAiAXkAAAADArMBIAAA//8AMP/2AgcCwwAiAXkAAAADArcBIAAA//8AMP/2AgcCzQAiAXkAAAADArYBIAAA//8AMP/2AgcCzQAiAXkAAAADArUBIAAA//8AMP/2AgcCrwAiAXkAAAADArABIAAA//8AMP/2AgcDRAAiAXkAAAADAtIBIAAA//8AMP/2AgcDRAAiAXkAAAADAtMBIAAA//8AMP/2AgcDRAAiAXkAAAADAtQBIAAA//8AMP/2AgcDJgAiAXkAAAADAtUBIAAA//8AMP80AgcB9AAiAXkAAAADAr0BIAAA//8AMP/2AgcCzQAiAXkAAAADArIBIAAA//8AMP/2AgcDEwAiAXkAAAADArsBIAAAAAEAMP/2AqQB9QAhAAABFRQGBxUUFyMmJyMGBiMiJjURMxEUFjMyNjURMxU2NjU1AqRbSgh5CAECElk5VlmAKiw1RIAgGwH1NE11FGwzTC0rLTV0cAEa/uVAPFE8AQq1GTwtNP//ADD/9gKkAs0AIgGGAAAAAwKzASAAAP//ADD/NAKkAfUAIgGGAAAAAwK9ASAAAP//ADD/9gKkAs0AIgGGAAAAAwKyASAAAP//ADD/9gKkAxMAIgGGAAAAAwK7ASAAAP//ADD/9gKkAq0AIgGGAAAAAwK5ASAAAP//ADD/9gIHAs0AIgF5AAAAAwK0ASAAAP//ADD/9gIHAo8AIgF5AAAAAwK6ASAAAAABADD/FgIdAfQAKAAABQYGIyImNTQ3IyYnIwYGIyImNREzERQWMzI2NREzERQXIwYVFBYzMjcCHRM6HzU8XxEIAQISWTlWWYAqLDVEgAgSWRgYEyvCExU1MlEyLSstNXRwARr+5UA8UTwBCv6LM0w9NQ8VEAAAAP//ADD/9gIHAu8AIgF5AAAAAwK4ASAAAP//ADD/9gIHAq0AIgF5AAAAAwK5ASAAAAABAA0AAAIDAfQABgAAAQMjAzMTEwIDxG7EhHd3AfT+DAH0/qgBWAAAAQANAAACtgH0AAwAAAEDIwMDIwMzExMzExMCtoBwZGRxgIU/WHFYPwH0/gwBav6WAfT+yQE3/skBNwD//wANAAACtgLNACIBkgAAAAMCswFiAAD//wANAAACtgLNACIBkgAAAAMCtQFiAAD//wANAAACtgKvACIBkgAAAAMCsAFiAAD//wANAAACtgLNACIBkgAAAAMCsgFiAAAAAQANAAAB+wH0AAsAADcnMxc3MwcXIycHI8KnjVxcjaa0j2hoj/72lJT2/qOjAAAAAQAD/0AB7AH0ABEAAAEDBgYjIic1FhYzMjY3AzMTEwHsvx9tTCgqDCQOLD8ZuohuYwH0/fVUVQtlBAY9QgHP/sABQP//AAP/QAHsAs0AIgGYAAAAAwKzAP8AAP//AAP/QAHsAs0AIgGYAAAAAwK1AP8AAP//AAP/QAHsAq8AIgGYAAAAAwKwAP8AAP//AAP/QAHsAq8AIgGYAAAAAwKxAP8AAP//AAP/NAHsAfQAIgGYAAAAAwK9AYoAAP//AAP/QAHsAs0AIgGYAAAAAwKyAP8AAP//AAP/QAHsAxMAIgGYAAAAAwK7AP8AAP//AAP/QAHsAq0AIgGYAAAAAwK5AP8AAAABABUAAAHHAfQACQAANwEjNSEVASEVIRUBDP4Bmf74ARP+TkQBUGA+/qpg//8AFQAAAccCzQAiAaEAAAADArMA7gAA//8AFQAAAccCzQAiAaEAAAADArYA7gAA//8AFQAAAccCrwAiAaEAAAADArEA7gAA//8AFf80AccB9AAiAaEAAAADAr0A7gAAAAMAG/86AegB/gAoADQAQQAAAScWFhUUBiMiJwYVFBYXHgIVFAYjIiY1NDcmNTQ3JiY1NDYzMhYXNwI2NTQmIyIGFRQWMxImJyYnBhUUFjMyNjUB6E0RE2pbMSMSMUJMTy9za2hwOik+HR5qXQ4jCrfOKCgjIigoIlotNS0qHjU0NTkBngQQNB5WYw0LDQsPDA4ZNTFGSUI+PCsaIjImGEcsWGUGBAv+5zMsLDIyLCwz/ugUDAoNHiIdHRkYAAAA//8ACwAAAkMCzQAiAQ4AAAADARsBaQAA//8AC//2ApsC5gAiAQ4AAAADAS8BaQAAAAIAHQFpAUsCwwAcACYAABImNTQ2MzM1NCMiByc2NjMyFhUVFBYXIyYnBgYjNjY1NSMiFRQWM1k8REBANzQiLBhILUZIBQNaAwUKNyA5ICk6FhMBaTsvMTQNNygyHh8+O5MOKREMGxQZQCMZGSsUFgACABcBaQFvAsMACwAXAAASJjU0NjMyFhUUBiM2NjU0JiMiBhUUFjNyW1tRUVtbUSMmJiMjJiYjAWlcUVFcXFFRXEU3MTE3NzExNwAAAQAfAXABWQLDABYAABMnJjUzFgczNjMyFhUVIzU0IyIGFRUjIQEBYAMBAxpJQy9kMRwjZAJkPwsOKBFAUyzUu0ksI7UAAAAAAgAJAAAChwK8AAUACAAANwEzARUhJQMDCQEbSAEb/YIB5KWmOQKD/X05ZgGP/nEAAQAhAAAC5wLGACEAADczJiY1NDY2MzIWFhUUBgczFSE1NjY1NCYjIgYVFBYXFSEhkjtEUZhoZ5hRRDuR/shGUGdZWmhRRv7Hai+ZV2GPTU2PYVaaL2pvEpBsZHJyZG2QEHAAAAEAMP80AgcB9AAYAAATMxEUFjMyNjURMxEUFyMmJyMGBiMiJxUjMIArLTRDgAh4CAICFDsuMiZ+AfT+5T89UjwBCf6LM0wbLCkoHN4AAAAAAQAS//YCewH0ABQAAAQmNREjESMRIzUhFSMRFDMyNxUGIwHfPrWAWgJpWicTGzAzCjQ0ATb+awGVYGD+8ygIWhcAAAABACEAAAIWAkoAHwAANzQ2NyYnPgIzMhYWFREjETQmIyIGBxYWFxUGBhUVI0IlISBHAUJ2TEdtPIBDNy5LDSE/FCMlgOgkOg8JCUNnOTRdPf6EAW41QyggBxYNJA0yI+4AAAAAAgAM//YCOAJKADAAPAAAAREUBiMiJjU1NDY3NjY1NCYjIgcWFhUUBiMiJjU0NjMyFhUUBgcGBhUVFBYzMjY1EQQmIyIGFRQWMzI2NQI4YVpbXxQVFhUqJSEUJjU6NDY+aFpYZRUUEBAfHRwe/vQYFBQZGRQUGAJA/k5JT09JRB4sHyEwIiQlCQIzLiw+RD5LXExEKTclGycYThkaGhkBs6MYGBQUGBkTAAAAAAIADP/2AlACSgA0AEAAAAERFAYjIiY1NTQ2NzY2NTQnBycGBzMyFhUUBiMiJjU0NjcXNxYWFRQGBwYGFRUUFjMyNjURBCYjIgYVFBYzMjY1AlBhWltfFBYWFhw5PhYJBS06PS8zQFBBP0A7ThYVEBAfHRwe/twZFBMZGBQUGQJA/k5JT09JPB8tIiEzIjEVKyoOGzotLjhNP0dsDjMzC0g6KjwmHSgYRxkaGhkBs8gYGBQUGRkUAAACAB4AAAIxAkoAJwAzAAAAFhURIxE0JiMiBhUUFzY2MzIWFRQGIyImJwYGFRUjNTQnJiY1NDYzBgYVFBYzMjY1NCYjAaWMgEc+RE8LEUUxMTc0LRcnCxAUfBMMDI9/DhcXEhIWFhICSmlb/noBeTM6PjcgQjtBMi0sMhAPF0MhcpYWRDA4GGR29RYSExYWExIWAAAAAgAeAAACNQJKACsANwAAABYVESMRNCYnBycGBhUUFzY2MzIWFRQGIyImJwYGFRUjNTQnJiY1NDY3FzcCBhUUFjMyNjU0JiMB4VSAERRfaBkXDBJFMTA4NC4WJwsRFXwTDAxXWGVoexYWExIWFhICQGxQ/nwBhCUtDjo/ETgtH1g5QDEtLDMSDxdAIWGWFkQwOBhSdhJFRf71FhITFhYTEhYAAAADAAz/9gJnAkoAOABEAFAAAAERIyYmJxUUBiMiJjU0Njc2Njc2NjU0JicHJwYHMzIWFRQGIyImNTQ2Nxc3FhYVFAYHBgYVFRYXEQQmIyIGFRQWMzI2NRI2NTQmIyIGFRQWMwJndQ9CKUs4OkY+LAETExUVEA83PBYJBS06PS8zQFBBPT46ThUUDw5eL/7FGRQTGRgUFBlaGRkUFBkZFAJB/b8jPRIFNENBMzA/AhkqHCMxIBckCysqDhs6LS44TT9HbA4zMwtIOig4JBsiFBATNAGwyRgYFBQZGRT+2BkTFBkZFBQYAAAAAgANAAABogJKAA8AGwAAABYVESMBNxc1IyImNTQ2MxY2NTQmIyIGFRQWMwFdRX/+6kXRBTE9QjQLGRkUExoaEwJKQTP+KgEnSOHlOzAvPZkZFBQZGRQTGgAAAAACABP/9gH8AkoAJwAzAAAEJicnBiMiJjU0NjMyFhcXFhYzMjURNCYjIgYHIzY2MzIWFhURFAYjJjY1NCYjIgYVFBYzASJKCQ4KCDE+QS8nOwcgAhMOID0yMUQHfgaHcEZrO1BNohcXExMYGBMKMC9PAjktLzYqJKwNDh4BHyUsLCNRYilMMf7PPUDpFxMTFxcTExcAAwAX//YCGgJKADcAQwBPAAAkFhUUBiMiJicGBgcjNTQ3JiY1NDYzMhYVFAYHBhUVNjY3NjY1NTQmIyIGByM+AjMyFhYVFRQHJDY1NCYjIgYVFBYzBDY1NCYjIgYVFBYzAf8bPzEyRAUYKw94DSQuOjAzNwgHCxVKJBUaQDQ0SAd+BERzSEdtPSX+tRcXExIXFxIBMBkZFBMZGBSsMBsvPDIpDioZdhsVBTUoKzczLA8dFR0QKBssDQckHYUkLCwkNVItK08yiDoiJBcTExYWExMXqhkUFBgYFBQZAAIADP/2AmYCYwA9AEkAAAAWFRUUBiMiJjU1NDY3NjY1NCYjIgcWFhUUBiMiJjU0NjMyFhUUBgcGBhUVFBYzMjY1NTQmJzU2NjczBgYHBCYjIgYVFBYzMjY1AikhaFxcZxQVFhUqJSEUJjU6NDY+aFpXXRISDg4lICAjFx0nJAKDBDgf/qEYFBQZGRQUGAG9MiXYSFBQSEQeLB8hMCIkJQkCMy4sPkQ+S1xLRSk5IxooGE4YGxsY0h8gCD4ROjQ0VREsGBgUFBgYFAAAAAIADP/2AngCYwBAAEwAAAAWFRUUBiMiJjU1NDY3NjY1NCcHJwYHMzIWFRQGIyImNTQ2Nxc3FhYVFAYHBgYVFRQWMzI1NTQmJzU2NjczBgYHBCYjIgYVFBYzMjY1AjoiZF1cZBQVFhYfNzwWCQUtOj0vM0BQQT0+PEwVEw8PJB5AERsmHQKDBDgg/pAZFBMZGBQUGQG9MiXYSU9QSDwfLiEhMyIxFSsqDhs6LS44TT9HbA4zMwtHOys8JR0oGEcYGzPSIR4IPhA5NjRVEVEYGBQUGRkUAAAAAAMAIf/2AwACSgA6AEYAUgAAAREjJiYnFRQGIyImNTQ2NzU0JiMiBgcWFxUGBhUVFhYVFAYjIiY1NDc1NDY3Jic+AjMyFhUVFhYXEQI2NTQmIyIGFRQWMyYmIyIGFRQWMzI2NQMAcRA9J0AzNEMtJDk1LkIOSykiJiUvQDM0QBMlISZBAT5yS2p6HkQeyRkZFBQZGRTVGRQUGBkTFBkCQf2/ITcTAjJBQDIjOgyeN0AmIhAaJAwyJCIFPCkwPDwwIhxIJDoPCwdDZzlwXawHIBcBrv37GRQTGRgUFBk6GRkUFBkZFAAAAAACACH/BgNMAkoANQBBAAAAFhURIxE0JiMiBgcRIxE0JiMiBgcWFhcVBgYVFTMyFhUUBiMiJjU1NDY3Jic+AjMyFhc2MwAGFRQWMzI2NTQmIwLccIAsKS0yAYBDNy9LDSE/FCMlBTA9QjQ3RSUhIEcBQnZMNlogO2f+OxkZFBQZGRQCSlpR/WcCkSYpOTH9igJoNUMoIAcWDSQNMiMhOzAvPUE0fSQ6DwkJQ2c5Hxw7/kQZExQZGRQTGQAAAAIADf8GA2MCSgA5AEUAAAAWFREjETQmIyIGBxEjETQmIyIGBxYWFxUGFRQXFhUUBiMiJjU0NjMyFyY1NDY3Jic+AjMyFhc2MwA2NTQmIyIGFRQWMwL0b4AsKSwyAn9ANStHDiFEFEEFDEg6NEA6Lw0JCBUTJkEBPnNMNlgfOWf9/xkZFBMaGhMCSlpR/WcCkSYpOTH9igJoOEAkJAcXDCQYNQwcQSk4QzsvMTwEGxkaLw8LB0JnOh0cOf3rGhMUGRkUExoAAAAABAAh/uIDEQJKADMAPwBVAGEAAAERFAYjIiY1NTQmIyIGBxYWFxUGFRUzMhYVFAYjIiY1NTQ2NyYnNjYzMhYVFRQWMzI2NREABhUUFjMyNjU0JiMANjczFAYjIiYmNTQ2MzIWFRQGBxYzJhYzMjY1NCYjIgYVAxFvXFxwOTMrPw4gPxVIBTA9QjQ3RSUhJ0ACgXNreCoiIir+IRkZFBQZGRQBoUEBZ3hsN1UvNywuNRAODg2HFhARFRURERUCQP5DQE1NQeo5PyYiBhgMJBpIITswLz1BNH0kOg8LB2t4bWHvGBsbGAGz/k4ZExQZGRQTGf6cVUJodyE7JSw0LioRIgsDKxUVEREVFREAAAIAIf/2AxECSgAzAD8AAAERFAYjIiY1NTQmIyIGBxYWFxUGFRUzMhYVFAYjIiY1NTQ2NyYnNjYzMhYVFRQWMzI2NREABhUUFjMyNjU0JiMDEW9cXHA5Mys/DiA/FUgFMD1CNDdFJSEnQAKBc2t4KiIiKv4hGRkUFBkZFAJA/kNATU1B6jk/JiIGGAwkGkghOzAvPUE0fSQ6DwsHa3htYe8YGxsYAbP+ThkTFBkZFBMZAAAAAAMADf6/Ai4CSgBAAEwAVgAAABYVESMmJicGBiMiJjU0NjMyFzY3FwYHFhcRNCYjIgYHFhYXFQYVFBcWFRQGIyImNTQ2MzIXJjU0NjcmJz4CMwI2NTQmIyIGFRQWMxI2NyYjIgYVFDMBroB8EDkjDE05N0tSShwlDBpBGQo1J0A1K0cOIUQUQQUMSDo0QDovDQkIFRMmQQE+c0y0GRkUExoaE1YmCR4cHyIwAkpuYP1IHjcUMjwzMTY8CiQSGBIoGicCQDhAJCQHFwwkGDUMHEEpOEM7LzE8BBsZGi8PCwdCZzr96xoTFBkZFBMa/sspIggXFScAAAAAAwAN/wUCLgJKAEAATABWAAAAFhURIyYmJwYGIyImNTQ2MzIXNjcXBgcWFxE0JiMiBgcWFhcVBhUUFxYVFAYjIiY1NDYzMhcmNTQ2NyYnPgIzAjY1NCYjIgYVFBYzFjY3JiMiBhUUMwGugHwQOSMMTTk3S1JKHCUMGkEYCzgkQDUrRw4hRBRBBQxIOjRAOi8NCQgVEyZBAT5zTLQZGRQTGhoTViYJHhweIzACSm5g/Y4eNxQyPDMxNjsKJRIZEicdJAH6OEAkJAcXDCQYNQwcQSk4QzsvMTwEGxkaLw8LB0JnOv3rGhMUGRkUExrvKCMIFxUnAAMADf69Ai4CSgBEAFAAWgAAABYVESMnByYmJwYGIyImNTQ2MzIXNjcXBgcWFzcXETQmIyIGBxYWFxUGFRQXFhUUBiMiJjU0NjMyFyY1NDY3Jic+AjMCNjU0JiMiBhUUFjMSNyYjIgYVFBYzAa6AdUozBCYSDT4oOT9BOBwgDy03LggcFS9IQDUrRw4hRBRBBQxIOjRAOi8NCQgVEyZBAT5zTLQZGRQTGhoTRQQWGhkcFxUCSm5g/UhcXAYzEycsNjAxNwouGSAdLRYdT1ACRDhAJCQHFwwkGDUMHEEpOEM7LzE8BBsZGi8PCwdCZzr96xoTFBkZFBMa/sZDDBUTExQAAAAAAwAN/wMCLgJKAEQAUABaAAAAFhURIycHJiYnBgYjIiY1NDYzMhc2NxcGBxYXNxcRNCYjIgYHFhYXFQYVFBcWFRQGIyImNTQ2MzIXJjU0NjcmJz4CMwI2NTQmIyIGFRQWMxY3JiMiBhUUFjMBroB1SjMEJhINPig5P0E4HCAOLjcuCBwVL0hANStHDiFEFEEFDEg6NEA6Lw0JCBUTJkEBPnNMtBkZFBQZGhNFBBgYGRwXFQJKbmD9jlxcBjMTJyw2LzI2Ci0aHx0uFh1QUAH+OEAkJAcXDCQYNQwcQSk4QzsvMTwEGxkaLw8LB0JnOv3rGRQUGRkUExr0QwsUExMUAAUAB/7EAg4CTwA6AEYAbgB6AIUAAAAmJyYmJzQ2MzIWFxYzMjcXBgYjIicmJiMiBgcWFhcWFhUVFAYjIiY1NSYmNTQ2MzIWFRUUFjMyNjU1BBYzMjY1NCYjIgYVABYVFSMnByYnBgYjIiY1NDYzMhc2NjcXBgYHFhc3FzUGIyImNTQ2MwY2NTQmIyIGFRQWMwY2NyYjIgYVFBYzAXENESm6T11PF00iMQklBVcFPTYXUBw1DRIYAzWWIDAyYU9OYC44PTQ1ORsXFxz++hcTExcXExMXAVQ1YzdFHxwPNS8rNUE2HBQGFBZBExQLGhw7OAUIICkuKggPDwsMDw8M/BYGEhQTFxEOAS8SBxEkBlhvDAcJIRQzPRYIDBMPBh8MEDYhxzlFRTkbATcuLzg7NGoTFhYTnTwXFxMTFxcT/sEnHqkkKC4ZIicxIycrByIuDCMLKSUUJCAkKQEnHh4mXw8NDRAQDQ0PVhcVBg0NCw0AAgAh//YCEQJPADkARQAAABYVFRQGIyImNTUmJjU0NjMyFhUVFBYzMjY1NTQmJyYmJzQ2MzIWFxYzMjcXBgYjIicmIyIGBxYWFwQWMzI2NTQmIyIGFQG/MmFPTmAuOD00NTkbFxccDREpuk9dTxdOIzIJJQVXBjw2F1JMExIYAzWWIP7cFxMTFxcTExcBkjYhxzlFRTkbATcuLzg7NGoTFhYTnQ8SBxEkBlhvDAcJIRQzPRYUEw8GHwy+FxcTExcXEwAAAAIADAAAArkCSgA5AEUAAAAWFREjETQmIyIHAyM1NDY3NjY1NCcHJwYHMzIWFRQGIyImNTQ2Nxc3FhYVFAYHBgYVFAYHNzc2NjMEJiMiBhUUFjMyNjUCfD2ACAkOCLCHFRMQDx4uOBYJBS06PS8zQFBBP0A5QA8ODw8DBCNFEEAz/m4ZFBMZGBQUGQJKP0L+NwHKDg4U/i7KIkAsJCsUJRQrKg4bOi0uOE0/R2wOMzMKRj0aMCAlLxsfLSKW2TMy0hgYFBQZGRQAAwAe//YDLQJKAEUAUQBdAAABESMmJicVFAYjIiY1NDY3NTQmJwcnBgYVFBYXFhYVFTY3NyYmNTQ2MzIWFRQGBwYGByM1NCYnJiY1NDY3FzcWFhUVFhcRABYzMjY1NCYjIgYVFjY1NCYjIgYVFBYzAy1yDzsnQDM1QiwkERRcZhkXCQoKCw4dIR8kNywrNSwvNDYCfBACDQ1YV2RlRlRBPP5VFxISFxcSEhfkGRkUExkYFAJB/b8gOhMEMkFAMiI7C7QkLQ86PxA6LBYqKCI0GgIQFh0FLSEpMjQqJTgrLEcxkRBBCDI8GFB4EkVFCm1Psw8vAa7+3BYWEhMWFhPzGRQUGBgUFBkAAwAh//YDSAJKAEAATABYAAAkFhUUBiMiJicGBgcjETQmIyIGBxYXFQYGFRUzMhYVFAYjIiY1NTQ2NyYmJz4CMzIWFhUVNjY3NjY1ETMRFAYHBjY1NCYjIgYVFBYzJAYVFBYzMjY1NCYjAyUjPzU0PgIZMhR4OzYvRg1LKSImBTA9QjQ3RSUhFDccAUBzS0ZpOQ4tFyspfxYTHRkZExQZGRT93xkZFBQZGRS8MSA2PzsyDTQiAW83QCchEBokDTIjITwvMDxBNH0kOg8GCQNDZzkzXD76FCQLFiQeASP+4B0uDJUZFBQZGRQUGVkZExQZGRQTGQAAAAACAB0AAAImAkoALAA4AAAAFhURIxE0JiMiBhUUFxYWFRU2NyYmNTQ2MzIWFRQGBwYGByM1NCcmNTQ2NjMCFjMyNjU0JiMiBhUBm4t/SDw9SREKCRwxICk1Kys4LC0xNQN8EhtBd00lFhMSFhYSExYCSnZl/pEBdTQ9PzMdQikxGAYhJgQwJCgzNSklPSsvTDGUFUNkLTpdNv7fFhYTEhYWEgAAAAIAHgAAAjUCSgAzAD8AAAAWFREjETQmJwcnBgYVFBYXFhYVFTY3NyYmNTQ2MzIWFRQGBwYGByM1NCYnJiY1NDY3FzcCFjMyNjU0JiMiBhUB4VSAERRfaBkXCgoKCgwjGhwjOCsrNSwvMzcDfBACDQ1XWGVolxYTEhYWEhMWAkBsUP58AYQlLQ46PxE4LRcwJCQsFQoOHRYELCAoMzQqJTcoK0cxlBFABzE7GFJ2EkVF/s4WFhISFxcSAAAAAgAh//YCFwJKACgANAAAABYWFREjETQmIyIGBxYWFxUGBhUVMzIWFRQGIyImNTU0NjcmJz4CMwIGFRQWMzI2NTQmIwFtbjyAQzcvSw0hPxQjJQUwPUI0N0UlISBHAUJ2THMZGRQUGRkUAko0XT3+hAFuNUMoIAcWDSQNMiMhPC8wPEE0fSQ6DwkJQ2c5/kQZExQZGRQTGQACAA0AAAJnAkoAHgAqAAAAFhURIxE0IyIHAyMRIyImNTQ2MzIWFRUUBzc3NjYzBDY1NCYjIgYVFBYzAiVCgBUSCLOFBTE9QjQ3RQgiSBBFMf6nGRkUExoaEwJKQ0D+OQHFIBP+LgFzOzAvPUEz5jNDk9kxM5kZFBQZGRQTGgAAAAEAKv/3AhACTAA0AAAWJjU1MxUUFjMyNjU1NCYmJyYmJzQ2MzIWFxYWMzI3FwYGIyInJiYjIgYHFhYXFhYVFRQGI7Z2fy8rKy8IHiEunTdiVxwrIREgDSYJWA45LRs2HCURHSUCP4cmLyN4YglKPrChGBsbGIMQEQ8HCRYCaXgJCQUIIRc5NhAICBkSBRkMDy8ksD5KAAAAAwAN//YCXQJKACMALwA7AAAkFhUUBiMiJicGBgcjESMiJjU0NjMyFhURNjc2NjURMxEUBgckNjU0JiMiBhUUFjMANjU0JiMiBhUUFjMCOiM/NTQ/ASdCE3kFMT1CNDdFFFUwK4AWE/50GRkUExoaEwGDGRkUExoaE7wyHzY/PDMRNR8BczswLz1BM/6qHScVJx4BI/7gHS4M5xkUFBkZFBMa/oQaExQZGRQTGgAAAAACAA3/9gJMAkoAGgAmAAABERQGIyImNTUjIiY1NDYzMhYVERQWMzI2NREENjU0JiMiBhUUFjMCTHtra3sFMT1CNDdFNzAvN/7CGRkUExoaEwJB/kFBS0tB8TswLz1BM/6/GyAgGwGskBkUFBkZFBMaAAAAAAIADf/2Al0DMgAaACYAAAERFAYjIiY1NSMiJjU0NjMyFhURFBYzMjY1EQA2NTQmIyIGFRQWMwJdfnBvgAUxPUI0N0U8NDQ6/rEZGRQTGhoTAzL9UEFLS0HxOzAvPUEz/sAcICAcApz+fxkUFBkZFBMaAAAAAgA/AAACSgJKABUAIQAAAREjJwcjETQ2MzIWFRQGIyMVNzMXEQQGFRQWMzI2NTQmIwJKgIaGf0Q3NEI8MQVbV1r+5hkZFBMZGRMCQP3A1dUB1jNBPS8wO8KGhgGPNRkUFBkZFBQZAAACAD8AAAJKAzIAFQAhAAABESMnByMRNDYzMhYVFAYjIxU3MxcRAAYVFBYzMjY1NCYjAkqAhoZ/RDc0QjwxBVtXWv7mGRkUExkZEwMy/M7V1QHWM0E9LzA7woaGAoH+2RkUFBkZFBQZAAIADQAAAqMCSgAbACcAAAERIwMDIxEjIiY1NDYzMhYVFRQHNxMzExcmNREENjU0JiMiBhUUFjMCo4yFhI0GMT1CNDdFBRVVXVQVBf5pGRkUExoaEwJA/cABq/5VAXM7MC89QTPTGTlWATX+y1Y5GQE9jxkUFBkZFBMaAAACAA0AAAKjAzIAGwAnAAABESMDAyMRIyImNTQ2MzIWFRUUBzcTMxMXJjURADY1NCYjIgYVFBYzAqOMhYSNBjE9QjQ3RQUVVV1UFQX+aRkZFBMaGhMDMvzOAav+VQFzOzAvPUEz0xk5VgE1/stWORkCL/5/GRQUGRkUExoAAgAN//YCNwJKACsANwAAABYVESMRNCYjIgYHFhYXFQYVFBcWFRQGIyImNTQ2MzIXJjU0NjcmJz4CMwI2NTQmIyIGFRQWMwG2gYBCNytLDiFEFEEFDEc7NEA6Lw0JCBUTJkEBQXRMuBkZFBMaGhMCSm5g/oQBbjhAJSMHFwwkGDUMHEEpOEM7LzE8BBsZGi8PCwdCZzr96xoTFBkZFBMaAAMAIP/2AjYCSgAeACoANgAAAREjJiYnBgYjIiY1NDY3NSMiJjU0NjMyFhURFhYXEQQ2NTQmIyIGFRQWMxI2NTQmIyIGFRQWMwI2byJaLARJNTdFPTQFMD1CNDdFLlod/ukZGRQTGRkTHxkZFBQZGRQCQf2+HzMQLzxCMzA9BJc7MC89QTP++BAnEgG8kBkUFBkZFBQZ/osZFBQZGRQUGQACACv/9gIMAkoAKQA1AAABERQGIyImNTU0NjcmJjU0NjMyFhUUBiMiJxYzMxUjIgYVFRQWMzI2NREGBhUUFjMyNjU0JiMCDH1va4EdIiYiSkE1PToxBw4FLmxtEhU5NDQ45BkZExQYGBQCQP5RSVJTSDgfLxEUSi5EUjcvLTUCMFwXFDAgIyMgAaMtGBQTGRkTFBgAAgAY//YB2AJPACkANQAAEgYHFhYVFRQGIyImNTQ2MzM1NCYnNjYzMhYXFhYzMjY3FwYGIyImJyYjEjY1NCYjIgYVFBYzwSEBepBFNzRCPDEFq2YBWk0bKRgOHQwQGAVYDTsmER4ZMBtgGRkUExkZEwHmGBMLRzPLNEE9LzA7VB0rBWh0CQgFBxMPGzQ6CAgQ/k8ZFBQZGRQUGQAAAgAh/wYCFwJKACgANAAAABYWFREjETQmIyIGBxYWFxUGBhUVMzIWFRQGIyImNTU0NjcmJz4CMwIGFRQWMzI2NTQmIwFtbjyAQzcvSw0hPxQjJQUwPUI0N0UlISBHAUJ2THMZGRQUGRkUAko0XT39igJoNUMoIAcWDSQNMiMhPC8wPEE0fSQ6DwkJQ2c5/kQZExQZGRQTGQACACH/OgIXAkoAKAA0AAAAFhYVESMRNCYjIgYHFhYXFQYGFRUzMhYVFAYjIiY1NTQ2NyYnPgIzAgYVFBYzMjY1NCYjAW1uPIBDNy9LDSE/FCMlBTA9QjQ3RSUhIEcBQnZMcxkZFBQZGRQCSjRdPf2+AjQ1QyggBxYNJA0yIyE8LzA8QTR9JDoPCQlDZzn+RBkTFBkZFBMZAAIAHP/2AhkCSgAqADYAAAAWFhURIzU0JiMiBhUVMzIWFRQGIyImNTU0NjYzMhYXNTQmIyIGByM2NjMCJiMiBhUUFjMyNjUBanE+gEEvMDkFMD1CNDdFOGI8KEQXQjg3SQd8BYl1LRkUExoaExQZAkosUTX+aNwlLCkiFTswLz1BNHYyTCkXFT8iKSskUmH+LBkZFBMaGRQAAgAN/wYCLgJKACsANwAAABYVESMRNCYjIgYHFhYXFQYVFBcWFRQGIyImNTQ2MzIXJjU0NjcmJz4CMwI2NTQmIyIGFRQWMwGugH9ANStHDiFEFEEFDEg6NEA6Lw0JCBUTJkEBPnNMtBkZFBMaGhMCSm5g/YoCaDhAJCQHFwwkGDUMHEEpOEM7LzE8BBsZGi8PCwdCZzr96xoTFBkZFBMaAAIADf9CAi4CSgArADcAAAAWFREjETQmIyIGBxYWFxUGFRQXFhUUBiMiJjU0NjMyFyY1NDY3Jic+AjMCNjU0JiMiBhUUFjMBroB/QDUrRw4hRBRBBQxIOjRAOi8NCQgVEyZBAT5zTLQZGRQTGhoTAkpuYP3GAiw4QCQkBxcMJBg1DBxBKThDOy8xPAQbGRovDwsHQmc6/esaExQZGRQTGgACAA//9gHXAkoAGAAkAAAAFhURFAYjIiY1NDYzMzU0JiMiBgcjNjYzEjY1NCYjIgYVFBYzAWN0RTc0Qj0wBTEvLDcGfwR9aW0ZGRQUGRkUAkpfVf7VNEE9LzA7wiotMy1caP3rGhMUGRkUFBkAAAAAAwAeAAACSwJ4ACUAMQA9AAAABxYVESMRNCcGBxYVFAYjIiYnBgYVFSM1NCcmJjU0NjMyFzY3MwA2NzY3JiMiBhUUFxY2NTQmIyIGFRQWMwI+Nih/BxMqJjQtFycLEBR8EwwMj39GOQ8FjP5nNyc7IR4iRE8LnhYWEhIXFxICOT8wRP56AXkUFQ4aGTUsMhAPF0MhcpYWRDA4GGR2Ex8i/so+CC4mCj43IEILFhMSFhYSExYAAwAN//YC1QJKADMAPwBLAAAABxUUBiMiJjU1IyImNTQ2MzIWFREUFjMyNjU1BiMiJiY1NDYzMhYVFAcWMzI3ETMVNjcXJDY1NCYjIgYVFBYzBDY1NCYjIgYVFBYzArFLgHJxgwUxPUI0N0U/NjY8CRI2VC82Kis0FQ4IDQeAGhJD/bkZGRQTGhoTAQcWFREQFRUQASIrdUFLS0HxOzAvPUEz/r8bICAbOwEhOyYpNC8mJhQCAQEj4B0nNUEZFBQZGRQTGoUWEREVFRERFgAAAAMAHP/2AjgCeAArADIAPgAAAAcWFREjNTQmIyIGFRUzMhYVFAYjIiY1NTQ2NzY3JiMiBgcjNjYzMhc2NzMGJwYHFhc1AiYjIgYVFBYzMjY1AjVCJoBBLzA5BTA9QjQ3RVFDRzYXGzdJB3wFiXVFMxQEiZ8GKzI+JacZFBMaGhMUGQI/QSw6/mjTJSwpIws7MC89QTRtPFUPMTgFKyRSYRIhH9AMHBsIIkj+2xkZFBMaGRQAAAMADQAAAk0CSgAmADIAPgAAABURIxE0IyIHAyMRIyImNTQ2MzIWFRUUBzc2NyY1NDYzMhYVFAYHJDY1NCYjIgYVFBYzJAYVFBYzMjY1NCYjAkaAEw4OpnEFMT1CNDdFCWYUHxs9Ly8+FRL+aBkZFBMaGhMBUxkZExQZGRQBbzX+xgEqHxn+0AFzOzAvPUEzzTYvvCYQHiwuPDwuGioPJBkUFBkZFBMaWhkUFBkZFBQZAAAAAAMADQAAAtUCiwAoADQAQAAAAAcWFREjAwMjESMiJjU0NjMyFhUVFAc3MxcmNTUjIiY1NDYzMhc2NzMGNjU0JiMiBhUUFjMENjU0JiMiBhUUFjMCzzcLlH18lQYxPUI0N0UFal1pBQYxPEI0Ew8SAXijGRkUExkZE/5wGRkUExoaEwJJKxga/hQBE/7tAXM7MC89QTPlIjnp6TkimDswLz0EEh3EGRQUGRkUFBkWGRQUGRkUExoAAAADAA0AAALVAnUAKAA0AEAAAAAHFhURIycHIxEjIiY1NDYzMhYVFRQHNzMXJjU1IyImNTQ2MzIXNjczBDY1NCYjIgYVFBYzIDY1NCYjIgYVFBYzAskxC5R9fJUGMT1CNDdFBWpdaQUGMTxCNBMPEgF4/bkZGRQTGhoTAbgZGRQTGRkTAjAnGBv+Kvr6AXM7MC89QTPuIjnZ2TkiizswLz0EEh3EGRQUGRkUExoZFBQZGRQUGQACACH/9gIaAkoAKAA0AAAAFhYVERQGIyImNTU0NjMyFhUUBiMjFRQWMzI2NTU0JiMiBgcjPgIzAgYVFBYzMjY1NCYjAW5vPXtpanhENjVAPS8FOS0xMUE2NEsHfAREc0lhGBgUExkZEwJKLVA1/vRGUFFFgjQ/Oy8vORwbHiMe+CUuKyQ2USz++RgTFBgYFBMYAAAAAwAz//YCLgJNACoANABAAAAABxYVFRQGIyImNTU0NjMyFhUUBiMjFRQWMzI2NTUGIyImNTQ2MzIXNjUzBjcmIyIGFRQWMwYGFRQWMzI2NTQmIwIrNwx6amp5RDY0QDwvBTktMTI8SVttd2FlQwpx8y8eSyw0KyZJGRkTFBgYFAH/Mh4k/kdQUUZyND87Ly85DRseIx71ETQwMDcuFxqAESQSDQsLmRgUExkZExQYAAAEACkADAH+AjoAEwAfADMAPwAAEiYmNTQ2MzIWFRQHNjY3MxQGBiMmBhUUFjMyNjU0JiMSNjczFAYGIyImJjU0NjMyFhUUByY2NTQmIyIGFRQWM71fNUU0M0QOOjkBf0J3TWoZGRMUGRkUpDkBf0J3TTxeNUU0M0QOVhkZFBMZGBQBOiNAKTBBQTAcFApPS0p1QbsYFBMZGBQUGP5/TktLdUEkQCkwQUEwGhYGGRQUGBgUFBkAAAAAAQAPAAABvgJKAA8AAAE0JiMiBhUjNDYzMhYVESMBPy4oLTJ7dGZkcX8BmCUpMy1caFpQ/mAAAAAD/v0AAAG+A4sACwAXACcAAAImNTQ2MzIWFRQGIzY2NTQmIyIGFRQWMwE0JiMiBhUjNDYzMhYVESO7SEg6OklJOhkgIBkZHx8ZAcAuKC0ye3RmZHF/ApNFNzdFRTc3RUMgGRkfHxkZIP7CJSkzLVxoWlD+YAAAAAACAEj/9gE6AkAADAAYAAA2FhUUBiMiJjURMxEzFjY1NCYjIgYVFBYz/T1CNDdFgAUUGRkUExoaE808LzA8QTQB1f6NmBkUFBkZFBMaAAAA//8ASP/2AlwCQAAiAeoAAAADAeoBIgAAAAL/zv/2AYcD4wArADcAACQWFRQGIyImNRE0JiYnNDY2MzIWFxYzMjY3FwYGIyImJyYmIyIGBxYWFREzFjY1NCYjIgYVFBYzATg+QjQ3RThUKjFPLR4wGx4ODBIDVgY4LBckGRQcDxcfBVpbBRQZGRQTGhoTzT0uMDxBNAJJHi8bAkBZLBANEBUSEDFCCwoICRQSFkk2/giYGRQUGRkUExoAAAAAA/+///YBjQPtAC0AOQBFAAAkFhUUBiMiJjURNDY3NjY1NCYjIgczMhYVFAYjIiY1NDY2MzIWFRQGBwYGFREzAiYjIgYVFBYzMjY1EjY1NCYjIgYVFBYzAU4/QjQ3RRUUDQ0xJi4aBic2PTMzQDFdQVd3Dw8REgXEFhMSFhYSExbYGRkUExoaE809LjA8QTQCCitCJxkiESAiHDMpKzk+OzRUMVFEGykYHjQn/koCYhcXEhIXFxL9GBoTFBkZFBMaAAAAAAL/v//2AaUD8wAUACAAACQWFRQGIyImNREHJyYnMxYXNzMRMxY2NTQmIyIGFRQWMwFoPUI0N0VoYBEbZxcFd3oFFBkZFBMaGhPNPC8wPEE0AuecH5yCck+y/OmYGhMUGRkUExoAAAAAAf9C/wYA8QJKAA8AABM0JiMiBhUjNDYzMhYVESNxLSgtM3pzZ2RxgAGYJSkzLVxoWlD9ZgAAAP//ABv/OgHoAf4AAgGmAAAAAgAa//YCGwLGAAsAFwAAFiY1NDYzMhYVFAYjNjY1NCYjIgYVFBYznoSEfX2Dg304ODc5OTg4OQq4sLC4uLCwuGh+goN9fYOCfgAAAAEAZAAAAeYCvAAKAAA3MxEHNTczETMVIXVxgrRecP6PawGwTYBu/a9rAAAAAQAlAAACEALGABcAADc+AjU0JiMiBgcnNjYzMhYVFAYHIRUhOEOKYjAqLlMaTSN7S219incBGf4oaC+DmEUrMjEpUDtBa19Yym9rAAEAK//3Ag0CxQAqAAAWJic3FhYzMjY1NCYjIzUzMjY1NCYjIgYHJzY2MzIWFhUUBgcWFhUUBgYjxXofRhxWKjI9SkE8OzRAMC4tTh5DJIBKQWQ2ODZEQz5xSgk5NE4hKDkvMjhmOSwlKCYjTzI6LE80NVQZGFY/Pl40AAACABMAAAIiArwACgANAAAlITUBMxEzFSMVIzURAwFI/ssBLJlKSpCubWQB6/4jcm3fARr+5gAAAAEAJf/2AhACvAAgAAAWJic3FhYzMjY1NCYjIgYHIxMhFSEHNjYzMhYWFRQGBiPEfiE+JFQsOEE5Mh43DnciAZ3+4g0OPx8/YTVBdk4KPDFbKixJQDtEIx0BjHKYERc5aUVMcj8AAAAAAgAl//YCEQLLABQAIAAAFiYmNTQ2NjcXBgYHNjMyFhUUBgYjNjY1NCYjIgYVFBYz1XI+c8V3Dk+DJRwgbX08bUgtNzcuLjg4LgpDe1ByyoEKbA1RQA6AbUZrO3NDNzdCQjc4QgAAAAABAC0AAAIJArwACgAANhI3ITUhFQYCFSOwUFz+0QHcZGuQtwEZenJdbP7CtQAAAAADACD/9gIVAsYAGwAnADMAABYmJjU0NjcmJjU0NjYzMhYWFRQGBxYWFRQGBiMSNjU0JiMiBhUUFjMSNjU0JiMiBhUUFjPPcT4+NCgzOWdERGc4Myc0PT5xSyYvLyYnLy8nMTo6MTE7OzEKNF4/OF8VEFcuOVYvL1Y5LlcQFV84Pl80Aa8wJygwMCgnMP7DPDIxOzoyMjwAAAIAJf/xAhECxQAVACEAADc2NjcGIyImJjU0NjYzMhYWFRQGBgcSNjU0JiMiBhUUFjNUVIwfIiJGajo8bUhLcj5qwH3bODguLjc3LV4QUzsOPGtFRWs7RHtSe8N4DQFmRzs4QkM3OkgAAgAa/14BlQFXAAsAFwAAFiY1NDYzMhYVFAYjNjY1NCYjIgYVFBYzfmRkWVllZVkcICAcHCAfHaKGdnaHh3Z2hltVTExVVUxMVQAAAAEAT/9oAXIBUgAKAAAXMzUHNTczETMVIVpMV4JXSv7oOv0zclD+dF4AAAAAAQAi/2gBjAFZABYAABc+AjU0JiMiByc2NjMyFhUUBgczFSEwK19DHhs2K0EbXDhTW1FRr/6kRx1ZZy0WGzxCLjFNRTR/Tl4AAQAm/14BigFZACgAABYmJzcWFjMyNjU0JiMjNTMyNjU0JiMiBgcnNjYzMhYVFAYHFhYVFAYjm1oXPhc2GRsgJiE4NxoeHRkYNhU6HF43S1gjHSUrYlSiKyVEFhkhGxwfVx8ZFBcaFUYlKUc8HzoSEj8lRlEAAAAAAgAW/2gBmgFSAAoADQAAFyM1EzMRMxUjFSM1NQfn0cyHMTGCaVNYAU3+t1xFobCwAAAAAAEAH/9eAYwBUgAdAAAWJic3FhYzMjY1NCYjIgYHIxMhFSMHNjMyFhUUBiObYRs1GEAbISMfGxEcCWsZATTVBx8wRlZiV6ImIlIYHSomIScVFQEhZVEdXElTYwAAAgAi/14BjAFbABMAHwAAJBYVFAYjIiYmNTQ2NjcXBgYHNjMWNjU0JiMiBhUUFjMBOFRiUDZULlWTVw0qUh0EBxAdHRcXHB0WsFpPTF0wWDlRj1kDYAQoIAHsJh4eJSUeHiYAAAEAJ/9lAYYBUgAKAAAWNjcjNSEVBgYVI39BQNkBX0JIgRy9TGVMROF8AAAAAwAf/14BjwFXABgAJAAwAAAWJiY1NDY3JiY1NDYzMhYVFAYHFhYVFAYjEjY1NCYjIgYVFBYzFjY1NCYjIgYVFBYzoVMvLSIbJV5LTF0kGiEsZlISFxcSERcXERkfHxkZHx8ZoidFLCRBDAw8HT5NTT4eOwwMQSRDVQE1GxQUGxsUFBvQIxsaIyMaGyMAAAAAAgAi/1wBjAFZABIAHgAAABYWFRQGBgcnNjY3IyImNTQ2MwYWMzI2NTQmIyIGFQEKVC5JiFsUKEoaCkxgY08zHRcXHR0XFx0BWTFXOFaKVAlgCSgaX0pLXsglJR4eJiYeAAAA//8AGgDGAZUCvwAHAfsAAAFoAAD//wBPANABcgK6AAcB/AAAAWgAAP//ACIA0AGMAsEABwH9AAABaAAA//8AJgDGAYoCwQAHAf4AAAFoAAD//wAWANABmgK6AAcB/wAAAWgAAP//AB8AxgGMAroABwIAAAABaAAA//8AIgDGAYwCwwAHAgEAAAFoAAD//wAnAM0BhgK6AAcCAgAAAWgAAP//AB8AxgGPAr8ABwIDAAABaAAA//8AIgDEAYwCwQAHAgQAAAFoAAAAAf97/9oBZwLPAAMAABMzASP+af59aQLP/QsAAAMATf/aA7sCzwADAA4AIwAAATMBIwMzNQc1NzMRMxUjBTY2NTQmIyIHJzY2MzIWFRQHMxUhAntp/n5pokROdE1C+QIuQXYbGDAmOhhTMUpRkJv+ygLP/QsBheIuZUj+n1PELYU6FBg2OyksRT5Zi1MAAAAAAwBN/9oDwALPAAMADgA3AAABMwEjAzM1BzU3MxEzFSMAJic3FhYzMjY1NCYjIzUzMjY1NCYjIgYHJzY2MzIWFRQGBxYWFRQGIwKAaf59aKdETnRNQvkClFAUNxQwFhgcIh0xMBcbGRYWMBI0GVQwQ04fGiEnWEsCz/0LAYXiLmVI/p9T/ukmIT0UFh0YGRxNGxcRFRcTPiElQDUcMxAQOCE+SAADADj/2gPDAs8AAwAZAEIAAAEzASMDNjY1NCYjIgcnNjYzMhYVFAYHMxUhACYnNxYWMzI2NTQmIyM1MzI2NTQmIyIGByc2NjMyFhUUBgcWFhUUBiMCjWn+fmnHQXYbGDAmOhhTMUlRSEic/soCqlAUNxUwFRgdIh0yMRYbGRYWLxM0GVQxQk4fGiImV0sCz/0LAXsthToUGDY7KSxEPi5xRlP+6CYhPRQWHRgZHE0bFxEVFxM+ISVANRwzEBA4IT5IAAAABABN/9oDvQLPAAMADgAZABwAAAEzASMDMzUHNTczETMVIwUjNRMzETMVIxUjNTUHAplp/n1owEROdE1C+QLHurV5Kyt0XgLP/QsBheIuZUj+n1POTQEo/txRPo+dnQAABAAy/9oDrALPAAMALAA3ADoAAAEzASMCJic3FhYzMjY1NCYjIzUzMjY1NCYjIgYHJzY2MzIWFRQGBxYWFRQGIwUjNRMzETMVIxUjNTUHAodo/n5paVITNxUwFRgdIh0yMRcbGhYWLxM0GVQxQk8fGyImV0sCQLq2eCsrdF0Cz/0LASomIT0UFh0YGRxNGxcRFRcTPiElPzUdMxAQOCE+SMZNASj+3FE+j52dAAUATf/aA8cCzwADAA4AJgAyAD4AAAEzASMDMzUHNTczETMVIwAmNTQ2NyYmNTQ2MzIWFRQGBxYWFRQGIxI2NTQmIyIGFRQWMxY2NTQmIyIGFRQWMwKAaf59aKdETnRNQvkCg1soHhggU0NDUx8YHidbSRAUFBAQFBQQFhwcFhYcHBYCz/0LAYXiLmVI/p9T/uhMOyA6Cwo2GjdDQzcbNQoLOiA7TAETGBISFxcSEhi5HxgXHx8XGB8AAAAABQAh/9oDvwLPAAMALABEAFAAXAAAATMBIwImJzcWFjMyNjU0JiMjNTMyNjU0JiMiBgcnNjYzMhYVFAYHFhYVFAYjACY1NDY3JiY1NDYzMhYVFAYHFhYVFAYjEjY1NCYjIgYVFBYzFjY1NCYjIgYVFBYzAm9p/n5pY1AUNhUwFhgcIh0xMBcbGRYWMBM0GVQxQk8fGiEmV0sCF1soHhkgU0RDUyAYHidbSA8UFA8QFBQQFhsbFhYcHBYCz/0LASomIT0UFh0YGRxNGxcRFRcTPiElPzUcNBAQOCE+SP7wSzwgOgsKNRs3Q0M3GzUKCzogO0wBExgSEhcXEhIYuR8YFx8eGBgfAAAABQA5/9oDwgLPAAMAIAA4AEQAUAAAATMBIwImJzcWFjMyNjU0JiMiByMTIRUjBzYzMhYVFAYjACY1NDY3JiY1NDYzMhYVFAYHFhYVFAYjEjY1NCYjIgYVFBYzFjY1NCYjIgYVFBYzAoJp/n5pWFcYMBU4GR0gHRcgEGAXARG9BhsrPk1XTQH7WygeGCBTQ0NTHxgeJ1tJEBQUEBAUFBAWHBwWFhwcFgLP/QsBKSEfSRUaJiEdIyYBAlpIGVFBSlj+8Uw7IDoLCjYaN0NDNxs1Cgs6IDtMARMYEhIXFxISGLkfGBcfHxcYHwAAAAAFAFT/2gPDAs8AAwAOACYAMgA+AAABMwEjAjY3IzUhFQYGFSMAJjU0NjcmJjU0NjMyFhUUBgcWFhUUBiMSNjU0JiMiBhUUFjMWNjU0JiMiBhUUFjMCamn+fmlGOjnBATg7QHICN1soHhggU0NDUx8YHidbSRAUFBAQFBQQFhwcFhYcHBYCz/0LAaGpQ1pEPcht/ulMOyA6Cwo2GjdDQzcbNQoLOiA7TAETGBISFxcSEhi5HxgXHx8XGB8AAAIALf/2Am0BsgAPABsAABYmJjU0NjYzMhYWFRQGBiM2NjU0JiMiBhUUFjP5g0lJg1RUg0lJg1RKXFxKSlxcSgo5ZUBAZTk5ZUBAZTlgRjg4R0c4OEYAAAACAC3/6QKGAbIAKwA3AAAAFhYVFAYHIzY2NTQmIyIGFRQWMzI2NyMiJjU0NjMyFhUUBgYjIiY1NDY2MwIWMzI2NTQmIyIGFQGtik8sJoUsMmdRTWI9MRQhCQEpNzkuMDwxWTthcU2IVCcXERIWFhIRFwGyPnNNOG8kJWo1SlxOPjhIEQ40KCkzPTE0VTFwX0ZsO/7/FxcREhYWEgACABb/9gKfAmAAOQBFAAAAFhUUBiMiJjURNCYnNTMyFhURFBYzMjY1NCYjIgYHIyYmIyIGBzYzMhYVFAYjIiY1NDYzMhYXNjYzBiYjIgYVFBYzMjY1AlhHlZKWohYUODU4X2BfWBkXERYBNgQcFBIcBw0MKDM5LTQ7TT8bLw0LLh2iFRERFRURERUBsmhjeHlpZQEPERQBZzMw/sw9NklQND0dGhoeGRUFMykoM0U+TWEcGBkbwhUVEREVFREAAAACAC3/9gKOAbIAKgA2AAAAFhURIxE0JiMiBhURIxE0JiMiBwYWFTYzMhYVFAYjIiY1NDYzMhYXNjYzACYjIgYVFBYzMjY1AjxSehoYFxxwIh1NCAEBEA4pMz0wQ0hsXC9EEBBAK/7yFxESFhYSERcBsk9H/uQBHxcdHxj+5AENHyd9CBQEBzgtKzdqY2+AIR4eIf65FxcREhYXEQACAC3/5gK5AmAANgBCAAAEJiMiBwYGIyImJjU0Njc2Njc2NjczDgIHBgYjIgYVFBYzMjc2NyYmNTQ2MzIWFRQGBxYWFwcmNjU0JiMiBhUUFjMCSUsZED0kThlBZjmbjFk6GiAsAmoHJz0uIVxPUF1BMhYuCiBARTwuLToYE1RvNC/1FhYREhYWEgMWCwYMMmBDcXMEAwULDU8+Tl80EQwGSUk6QwYBAw1ELSs2NCcYLwsRJiJKyhYREhYWEhEWAAADAC3/5gK5AmAAPwBLAFcAACQGBxYWFwcmJiMiBwYGIyImJjU0NjcmNTQ2MzIWFRQHNjc2NjczDgIHBgYjIgYVFBYzMjc2NyYmNTQ2MzIWFQIGFRQWMzI2NTQmIxI2NTQmIyIGFRQWMwHUGBNUbzQvKEsZED0kThlBZjl7cg8+MTJACBANICwCagcnPS4hXE9QXUEyFi4KIEBFPC4tOm0ZGRQUGRkUARYWERIWFhLDLwsRJiJKFxYLBgwyYENkcg4YGzA9PTATEwUFDU8+Tl80EQwGSUk6QwYBAw1ELSs2NCcBNRkUFBgYFBQZ/qAWERIWFhIRFgAAAAIAEf/2AnQCYAAoADQAABYmNTQ2MzIWFRQGBxcyNjU0JiMiBgcjJiYnMxYWFzY2MzIWFhUUBgYjJjY1NCYjIgYVFBYz4XQ8LzA8CQgQVWNTRThaH1EFMBt8FB0FH1kuUHlCSodZYRcXEhEXFxEKUEQsODcrEB8LAURAPEIhHVrDLil3OBQWNmJCQ2Y5axYSEhYWEhIWAAAAAgAt//YDAwJgADoARgAAAQYGFQYGByc2NTQmIyIGFRUjNTQmIyIGBwYWFTYzMhYVFAYjIiY1NDYzMhYXNjMyFhUUBzY2NzU0NjcAJiMiBhUUFjMyNjUDAxIJAYN+PS0YFBIVYRwVHyMEAQENDio2PTFDSGRXIDsRI0JGTRYjGQELEf5WFhISFhYSEhYCYDKJcJWgCSt0ZSUtHhxfXxkhOD8HFAQFOCwrN2xhb4AgIEBgWT9IJ0ZEaE5iJf4LFxcSERcXEQAAAAACAC3/9gKAAmAANwBDAAASBhUUFhc2NjceAjMyNyYmNTQ2MzIWFRQGIyImJwYGByMmNTQ2MzIXFjMyNjU1MxUUBiMiJyYjFgYVFBYzMjY1NCYj7kcMChY/Jg81PBgKBRcbNywvO1xQL1kuEiYLS12Jgg08Gw4sNXVjXgs0LxbEFhYSERYWEQFLOUMaNA8dNxInQCMBCiweKzU6L0lbLjYQMhhBinB3BQM9PTxAZ3cEBX8WEhEXFxESFgAAAAIALf/1AqwCYAA8AEgAAAAGBxYWFwcmJicmJiMiBhUUFzY2MzIWFRQGIyImJjU0NjYzMhYXNjYzMhYXFjMyNjU0JzMWFRQjIiYnJiMGBhUUFjMyNjU0JiMB4AwCGlk1R0RzGAgvHy45EQU3Ii88RjhAYTU4ZUAjThkEHxYRHRQXDQ0MDmIMaxAYDxQL6BYWEhEXFxEBUhISS3osSD2gSBYeQjsqIBokOS0uOzlkP0BmOhkYFB0ODhItJT5MRTyuCgoNyxYSERcXERIWAAEAPf/3AOYAogALAAAWJjU0NjMyFhUUBiNtMDAlJS8vJQkwJSYwMCYlMAAAAQA0/0EA8ACcABEAADYWFRQGByc2NjcGIyImNTQ2M70zSTo5GCoLAwcbJzUpnDswP4cqQRM/IwErIigxAAAAAAIAPf/2AOYB7wALABcAABImNTQ2MzIWFRQGIwImNTQ2MzIWFRQGI20wMCUlLy8lJTAwJSUvLyUBRDAlJjAwJiUw/rIwJiYvMCUmMAACADT/QQDwAe8ACwAdAAASJjU0NjMyFhUUBiMWFhUUBgcnNjY3BiMiJjU0NjNtMDAlJS8vJSszSDs5GSoLBAcbJzUpAUQwJSYwMCYlMKg7MD+HKkETPyMBKyIoMQAAAAADADX/9gLqAKEACwAXACMAABYmNTQ2MzIWFRQGIzImNTQ2MzIWFRQGIzImNTQ2MzIWFRQGI2QvLyUlMC8m4S8vJSUwLybiMDAlJS8vJQowJSYwMCYlMDAlJjAwJiUwMCUmMDAmJTAAAAIAI//2AN0CvAADAA8AABMzAyMWJjU0NjMyFhUUBiMzmQ97FTQ0KSk0NCkCvP4f5TEnJzExJycxAAAAAAIAI/84AN0B/gALAA8AABImNTQ2MzIWFRQGIwczEyNXNDQpKTQ0KT57D5kBTjEoJjExJigxNf4fAAAAAAIAF//2AcACxgAdACkAADY1NDY3NjY1NCYjIgYHJzY2MzIWFRQGBwYGFRQXIxYmNTQ2MzIWFRQGI6klJCEgLykkRRdEHXBHY3IqKSUmAngcLS0lJC4uJMQWKUgxLD0hKi4vKE41PGJULUkxLEEmCxa/KyIiKysiIisAAAACABf/LgHAAf4ACwApAAASJjU0NjMyFhUUBiMCJjU0Njc2NjU0JzMWFRQGBwYGFRQWMzI2NxcGBiPGLS0lJC4uJGJyKikmJgN4BCYkIh8uKiVEGEMdcEYBZCsiIisrIiIr/cphVC5JMS1AJgYbDxYpSTAvOiEqLi4pTzU7AAAAAAEAPQCwAOYBWwALAAA2JjU0NjMyFhUUBiNsLy8lJTAvJrAwJSYwMCYlMAAAAQAqAJgBRgG0AAsAADYmNTQ2MzIWFRQGI3tRUD4+UFA+mFE9PlBQPj5QAAABABcBXAGpAukAEQAAEzcHNRcnNxc3Fwc3FScXBycHSVmLi1lYPz9YWYuLWVg/PwGPbwlbCG8yf38ybwhbCW8zgIAAAAIAKwAAApgCvAAbAB8AAAEHMxUjByM3IwcjNyM1MzcjNTM3MwczNzMHMxUjIwczAkIPUl8XiBeaF4gXUV4PWmcXiBeaF4gXSd6aD5oBnoBnt7e3t2eAZ7e3t7dngAAAAAH/6//VAekC1QADAAABMwEjAWeC/oSCAtX9AAAB/+v/1QHpAtUAAwAAAzMBIxWCAXyCAtX9AAAAAQAc/0YA/QF9AA0AABYmNTQ2NzMGBhUUFhcjVzs7MXUqMzMqdZKdVladKSadWVucJAAAAAEAE/9GAPMBfQANAAAWNjU0JiczFhYVFAYHIz0zMyp1MTo7MHWWnFtZnSYpnFdXnCgAAAABACj/wwFLAu4ADQAANiY1NDY3MwYGFRQWFyN5UVFPg0ZQUUWDBs+DhM5EO9qBgdk7AAAAAQAX/8MBOgLuAA0AABY2NTQmJzMWFhUUBgcjXFFQRoNPUVFPgwLZgYHaO0TOhIPPQwAAAAEAIP+OAUMCxgAgAAAWNTU0Jic1NjY1NTQzMxUjIgYVFRQGBxYWFRUUFjMzFSNgIx0dI6Y9OhAQHikpHhEPOj1ynp8ZIANHAiAZn55lFBKzHy8QDzAfsxIUZQAAAQAb/44BPgLGACAAABczMjY1NTQ3JiY1NTQmIyM1MzIWFRUUFhcVBgYVFRQjIxs6DxFIKh0REDo9U1QiHR0jpj0NFBKzRBoQLx+zEhRlUE6fGiABRwMgGZ+eAAABAC3/lwEnArwABwAAEzMVIxEzFSMt+m1t+gK8ZP2jZAAAAAABACX/lwEfArwABwAAFzMRIzUzESMlbW36+gUCXWT82wAAAAABABwArwD9AucADQAANiY1NDY3MwYGFRQWFyNXOzsxdSozMyp12JxXVp0pJp1ZW5wlAAAAAQATAK8A8wLnAA0AADY2NTQmJzMWFhUUBgcjPTMzKnUxOjoxddScW1ieJimcV1ecKQAAAAEAFwDeAT0BNgADAAATIRUhFwEm/toBNlgAAAABABcA3gE9ATYAAwAAEyEVIRcBJv7aATZYAAAAAQAXAN4CBQE2AAMAABMhFSEXAe7+EgE2WAAAAAEAFwDeAy0BNgADAAATIRUhFwMW/OoBNlgAAAABABcA3gIFATYAAwAAEyEVIRcB7v4SATZYAAAAAQAXAN4DLQE2AAMAABMhFSEXAxb86gE2WAAAAAEAFwDeAT0BNgADAAATIRUhFwEm/toBNlgAAAABAAD+wQFm/yEAAwAAFSEVIQFm/prfYAABAEb/QwECAJ8AEQAANhYVFAYHJzY2NwYjIiY1NDYzzzNJOjkYKgsDBxsnNCqfOzE+hytBE0AjASoiKDIAAAAAAgBG/0MB7gCfABEAIwAANhYVFAYHJzY2NwYjIiY1NDYzIBYVFAYHJzY2NwYjIiY1NDYzzzNJOjkYKgsDBxsnNCoBFjNIOzkYKwsEBxsmNCmfOzE+hytBE0AjASoiKDI7MT+GK0ETQCMBKiIoMgAAAAIARgGPAe4C6gARACMAABIGBzYzMhYVFAYjIiY1NDY3FxYWFRQGIyImNTQ2NxcGBgc2M+orCwQHGyc1KSozSDs5xSY0KSo0STo5GCsKAwcClkAjASoiKDE7MD+GK0F1KiIoMTswPocrQRQ/IwEAAAACAEYBfgHuAtoAEQAjAAASFhUUBgcnNjY3BiMiJjU0NjMgFhUUBgcnNjY3BiMiJjU0NjPPM0k6ORgqCwMHGyc0KgEWM0g7ORkqCwQHGyY0KQLaOzA+iCtBFD8jASsiKDE7MD+HK0EUPyMBKyIoMQAAAQBGAY8BAgLqABEAABIWFRQGIyImNTQ2NxcGBgc2M9onNSkqM0g7ORgrCwQHAjQqIigxOzA/hitBE0AjAQAAAAEARgF8AQIC2AARAAASFhUUBgcnNjY3BiMiJjU0NjPPM0k6ORgqCwMHGyc0KgLYOzA+iCtBFD8jASsiKDEAAAACACAAPAIpAcwABQALAAATNzMHFyM3NzMHFyMgloqTk4pTloqTk4oBBMjIyMjIyMgAAAAAAgAgADwCKQHMAAUACwAAEyczFwcjJSczFwcjs5OKlpaKAXyTipaWigEEyMjIyMjIyAAAAAEAIAA8AUABzAAFAAATNzMHFyMgloqTk4oBBMjIyAAAAQAgADwBQAHMAAUAABMnMxcHI7OTipaWigEEyMjIAAACACMBwAFyAsYAAwAHAAATMwMjEzMDIyOHC3K+hwpyAsb++gEG/voAAQAjAcAAqgLGAAMAABMzAyMjhwtyAsb++gAAAAIAEgAAAv8CSgAoADQAAAAWFREjETQnBgcRIxE0JwYGIyImNTQ2MzIWFRQHNjY3MzIWFRU2NjczBDY1NCYjIgYVFBYzAss0fxMpRn8SIms9Q05BNjZBAh8nBlUrNB4pBlX9+xkZExQZGRQCQDIp/hsBxRECSR7+jwHFEQI7P0I4Mz89MAcKEj0lMikXFDwijxkUFBkZFBQZAAAAAAQAPP/2AjYB7wAPAB8AKwA3AAAWJiY1NDY2MzIWFhUUBgYjPgI1NCYmIyIGBhUUFhYzJiY1NDYzMhYVFAYjNjY1NCYjIgYVFBYz73NAQHNKSnNAQHNKNlUwMFU2NlUwMFU2P1BQP0BQUEAlLy8lJS8vJQpAc0pJc0BAc0lKc0BBMFY2NlUwMFU2NlYwLFBAP1BQP0BQOzAlJS8vJSUwAAACAD8ABwQAAg0AOQBFAAABFSMnByMnByMnDgIjIiYmNTQ2NjMyFhUUBiMiJjU0NjMyFyYmIyIGFRQWMzI2NjU1Mxc3Mxc3MxcENjU0JiMiBhUUFjMEAHskKTwlI08fDk9zQkpvPDVgQFNdRjotODYqFxQCLCcyPUtENFg0cCogSiIfRCr9qRQUEBAVFRABK0xAbF5uUUxrNkN4Tk1yPmZaSlo2Kio1CiYpV0lMWTllPmCCYVxPS0cVDxAVFBEPFQACAEn/BgJHAkoAGwAnAAAAFREjETQnBycGBzYzMhYVFAYjIiY1NDY2Nxc3AiYjIgYVFBYzMjY1AkeAIVdgIggCBjZFRTZARCdMNF9VqhkUFBkZFBQZAh2I/XECjzAcPDwWLAE+MDE+UUc0Y0oOQkL++hkZFBMZGRMAAAAAAgASAAAB/gJKABkAJQAAABYVESMRNCcGBiMiJjU0NjMyFhUUBzY2NzMENjU0JiMiBhUUFjMByjR/EiJrPUNOQTY2QQIfJwZV/vwZGRMUGRkUAkAyKf4bAcURAjs/QjgzPz0wBwoSPSWPGRQUGRkUFBkAAAADAET/sQI4AwEAFQAeACcAACQGBxUjNSMRMzUzFRYWFRQGBxUWFhUlMzI2NTQmIyMSNjU0JiMjFTMCOG9qbq2tbl5hLjFAOf6cYCovNTdNozM+RVN0bWoDT08CvEVICldLMkgZAxhQQdcvKikm/iI2MjUwzQAAAAACAB//sAJTAwEAGgAhAAAkNxcGBgcVIzUuAjU0NjY3NTMVFhYXByYnESYWFxEGBhUB2ClSGmdGT1iBRUWCV09GZxpSKUzdSUVGSHlASDM+CEhICFycZmabXQg9PQg+M0g/Dv4ciHsNAeMOeWoAAAAAAQAb/+QB3gKcAB8AACQ2NxcGBgcVIzUmJjU0Njc1MxUWFhcHJiYjIgYVFBYzAT8+FE0YVjpPYGxsYE86VhhNEz8lPEREPJ4lIEMqMwVaWw2HbW6GDVtaBTMqQyEkVkxMVgAAAAMAH/+wAlMDAQAjACkALwAAJDcXBgYjIwcjNyYnByM3JiY1NDY2NzczBxYXNzMHFhcHJicDJhcTJiMDJhcTBgYVAdMuUh59VQQRSRMlGhhJIjtARYJXD0kPIx4SSRkwGlIHEG1rIncfInJJFFo2OHNGSDtARk0JC2GHLphhZptdCD08AwlIZh4ySAsS/koLBwHaC/44hjYBaxd0XQAAAAACAB4ALQJYAmkAIQAtAAA2JwcnNyYmNTQ2Nyc3FzYzMhYXNxcHFhYVFAYHFwcnBgYjNjY1NCYjIgYVFBYz8EQ7UzcWGhoWN1M7REkkTh89UTcVGRkVN1E9H04kRlVWQ0NWVkM+KTpPOB9UJCRVHjhPOikWEzpXMBxUJydUHDhOORMWb1lGRlpaRkZZAAEAHP+xAgsDAQAuAAAkBgcVIzUmJic3FhYzMjY1NCYmJy4CNTQ2NzUzFRYWFwcmIyIGFRQWFhceAhUCC2dZbj1jIVMhXikuOBIyOUtWKVpNbj1cF1sySS4yGUJCQEkgb2gNSUkJPjFQJzIqIhkgIRwlQEsyRV8PQT4INytEPiQhFCAmHx48SjMAAAD//wAb/2UCNgLmACIA+AAAAAMCwwEhAAAAAQAU//YCiQLGACoAACQ3FwYGIyImJyM1MyY1NDcjNTM2NjMyFhcHJiMiBzMVIwYVFBczFSMWFjMCBDNSHX5Vc6EfUkMCAUJQHaN2VH4dUjVmfyfl9QEC9OMUUTtpUEg7QHlsWBwPGAtXcH5BOkhQe1cLGA8cWDg6AAAAAAEAFf+iAdgCxgAWAAAABwczFSMDIxMjNTM3NjYzMhYXByYmIwExDwiHnGONZVhtDw1UWiVGFC4KIxICX0IpZv4UAexmSUBJFhBWCgsAAAAAAwAf/7ACXAMBABoAIQAmAAABESMnBgcVIzUmJjU0NjY3NTMVFhYXByYmJxUGFhcRBgYVFzY3NSMCXG0NLjxPfoxAeFJPTXMcUhZHLck+PDw+yTMjVgF8/oQnIQtLRwm8omKYXgw/PAQ/N0gjKATWiH0RAeQTeGH8CBaWAAEAMAAAAfYCxgArAAAkByEVITU2NjcjNTMmJycjNTMmNTQ2MzIWFwcmJiMiBhUUFzMVIxcWFzMVIwEYLQEJ/jwnOwxaXgEEBFVHB3BdLlscLRU6GSYuB6aYBAQBj5OMJWdREj8lVQgZHlU1GVttJB5eFRo0KhYxVR0ZCVUAAAAAAQAYAAACMwK8ABwAACUUBgYjIzUHNTc1BzU3NTMVNxUHFTcVBxUzMjY1AjNIh1mlTk5OTpCioqKiEUVc+ERyQuIbWxtWG10bzJs4WzlWOFw4oEo7AAAAAAEAFgAAAxQCvAAZAAABFTMVIxUjAREjNSM1MzUjNTM1MwERMxUzFQKxY2OE/uCPaGhoaIsBGY9jAX5kVcUBzP40xVVkVen+PAHE6VUAAAAAAwAXAAAChwK8ABEAFgAcAAABIwYGIyMVIxEjNTM1MzIWFzMhMyYjIxY2NyMVMwKHRw5/b1SQSUnpcH4LRf5pxBRYWIczCcNfAapcXvABqli6XlxH5yUjSAAAAAACABQAAAK1ArwAGgAjAAABIxYVFAczFSMGIyMVIxEjNTM1IzUzNTMyFzMENjU0JiMjFTMCtVUBBFh1PaNUkGhoaGjpqjlt/uo2OThYXwH8ChUfFVVk8AFUVVNVa2vvPTo3OecAAgAXAAACMwK8ABYAHwAANzMVIxUjNSM1MzUjNTMRMzIWFRQGIyM1MzI2NTQmIyPec3OQNzc3N+l8gIN+VGA0NTk4WLRiUlJiPHEBW3FudHlyPTo3OQAAAAEAQQAAAlQCvAAaAAABFhczFSMGBxMjAyM1MzI2NyE1ISYmIyM1IRUB+xMEQkUVW5qVjtXgKjAJ/r0BRQgyLt0CEwJWISdbaCz+4QEFaSEkWyMhamYAAAABADAAAAH2AsYAIwAAJAchFSE1NjY1NCcjNTMmNTQ2MzIWFwcmJiMiBhUUFzMVIxYVAS1CAQn+PDRCBV1PD3BdLlscLRU6GSYuD56RBJ43Z1EXXS4QJVVcJVttJB5eFRo0KiRWVRcWAAEAFgAAAmwCvAAYAAABMxUjBxUzFSMVIzUjNTM1JyM1MwMzExMzAcdvogutrZCxsQumc6Wcj4+cAYteFTRciIhcNBVdATL+3gEiAAABACsA+AD7Ab4ACwAANiY1NDYzMhYVFAYjZTo6Li46Oi74NywsNzcsLDcAAAH/dAAAAY8CwgADAAABMwEjARp1/lt2AsL9PgABAC8AAAI6AgwACwAANyM1MzUzFTMVIxUj98jIesnJetZg1tZg1gAAAQAvANYCOgE2AAMAABMhFSEvAgv99QE2YAAAAAEANgACAjMCCwALAAAlByc3JzcXNxcHFwcBM61QsbFPrq9RsrJRubdIvbtJtrZJu71IAAADAC8ACQI6AgMACwAPABsAAAAmNTQ2MzIWFRQGIwUhFSEWJjU0NjMyFhUUBiMBEywsIiMrKyP++gIL/fXkLCwiIyssIgFzKCAgKCggICg9YM0pIB8oKB8gKQAAAAIAOQBgAjABoAADAAcAABMhFSEVIRUhOQH3/gkB9/4JAaBocGgAAAABADkAAAIwAggAEwAAAQczFSEHIzcjNTM3IzUzNzMHMxUBgTbl/ugugC9gkzfK/TN8Mn0BOHBoYGBocGhoaGgAAQA3AAACMgJGAAYAADclJTUBFQE3AWH+nwH7/gVst7ds/vg1/vcAAAEANwAAAjICRgAGAAATNQEVBQUVNwH7/p8BYQEJNQEIbLe3bAAAAAACADYAAAIzAjcABgAKAAA3JSU1BRUFFSEVITYBV/6pAfr+BgH9/gPQf4BozDfMD1kAAAAAAgA2AAACMwI3AAYACgAAEzUlFQUFFQUhFSE2Afz+qAFY/gUB/P4EATQ3zGiAf2gPWQAAAAIALwAAAjoCMQALAA8AAAEVIzUjNTM1MxUzFQUhFSEBcXrIyHrJ/f0B/P4EATKlpVmmplnZWQAAAgA3AGMCMgHtABsANwAAEzQ2MzIWFxYWMzI2NTMVFAYjIiYnJiYjIgYHIxU0NjMyFhcWFjMyNjUzFRQGIyImJyYmIyIGByM3UkEbPScfIA0WGW5QQBw5LRsjDBUaAm5SQRs9Jx8gDRYZblBAHDktHSEMFRoCbgFdQFAXFQ8OKCEfQVEWFg4PKCG5QFAXFQ8OKSAfQVAWFg8NKCAAAQA3ALMCMgFkABsAADc0NjMyFhcWFjMyNiczFRQGIyImJyYmIyIGByM3U0EbOSocIw0WGgFuT0AdPigdIQsVHAFu1EBQFhUPDykgH0FRGBUODighAAAAAAEALAB5Aj8BmAAFAAABITUhESMBwf5rAhN+AUBY/uEAAQAhAN8CNgK8AAYAABMzEyMDAyP4adV+jIuAArz+IwFO/rIAAwArAHUDMQHjABsAJwAzAAA2JiY1NDY2MzIWFzY2MzIWFhUUBgYjIiYnBgYjNjY3JiYjIgYVFBYzBDY1NCYjIgYHFhYztlkyL1Y2Km4yKmgtOFkxL1U2MW4rJmcyHz0cIkMXGyQnIAGcIyYgGz0cIkMXdS9UNjVTLTgvLzgvVDc1Ui04Ly84Zy0lJCstJCQsASwkJSwtJSQrAAAAAf/4/zgBaALGABkAABYmJzcWMzI2NRE0NjMyFhcHJiMiBhURFAYjPzsMKRIXEhVQTBQ7DCkSFxIVUEvIDAhfDxwYAmhDSwwIXw8cGP2YQ0sAAAD//wAJAAAChwK8AAIBrAAAAAEAV/+cAlMCvAAHAAAFESERIxEhEQHg/ulyAfxkAsf9OQMg/OAAAAABACb/lAJzArwADAAAFwEBNSEVIRMVAyEVISYBE/7tAjn+ee7xAZ79sxIBQgEzWWj+9DH+5WgAAAEAFv/OAvwCvAAKAAATIzUzExMzFSMDI2tVsGjR/Z3slgFHVf6qAnZK/VwAAgAg//YB1ALGABkAJQAAFiY1NDY3Njc2JiMiBgcnNjYzMhYWFRQGBiM+AjcGBw4CFRQzdVWOeRcIAhwZGCoLXxlgQjVQLUN8UiMzIQYRCSNDKzIKZlRrkBEDAUNRMSgxR1NEflN9ynRvVX08AgQLNUwrUf//ADD/NAIHAfQAAgGuAAAABQAq//MDnwLGAA8AEwAfAC8AOwAAEiYmNTQ2NjMyFhYVFAYGIwEzASMSNjU0JiMiBhUUFjMAJiY1NDY2MzIWFhUUBgYjNjY1NCYjIgYVFBYzp1AtLVA0NFEtLVE0AZOT/lSTNCEhGxsgIBsB3lEsLFE0NFEtLVE0GyAgGxsgIBsBKTVePDxeNDRePDxfNAGT/TcBmTwwLzw7MDA8/ms0Xjw8XzQ0Xzw8XjRjOzAwPDwwMDsABwAq//MFOQLGAA8AEwAfAC8APwBLAFcAABImJjU0NjYzMhYWFRQGBiMBMwEjEjY1NCYjIgYVFBYzACYmNTQ2NjMyFhYVFAYGIyAmJjU0NjYzMhYWFRQGBiMkNjU0JiMiBhUUFjMgNjU0JiMiBhUUFjOnUC0tUDQ0US0tUTQBk5P+VJM0ISEbGyAgGwHeUSwsUTQ0US0tUTQBZlEsLFE0NFEtLVE0/oEgIBsbICAbAbUgIBsbICAbASk1Xjw8XjQ0Xjw8XzQBk/03AZk8MC88OzAwPP5rNF48PF80NF88PF40NF48PF80NF88PF40YzswMDw8MDA7OzAwPDwwMDsAAAEAgAAAAXUCTwAJAAATBzU3MxcVJxEj2lprHW1bQAHqSiqFhSpK/hYAAAAAAQCbAI8C6gGEAAkAACUhNSEnMxcVByMChf4WAepKKoWFKulAW2wdbAAAAAABAIAAAAF1Ak8ACQAANzUXETMRNxUHI4BaQFttHYUqSgHq/hZKKoUAAQCbAI8C6gGEAAkAADc1NzMHIRUhFyObhSpKAer+Fkoq+x1sW0BaAAEA3QA+Au8CVwADAAATCQLdAQgBCv72AUoBDf7z/vQAAgAXAAACHgKkAAUACQAAExMzEwMjEycHFxfKc8rKc6lvcHABUgFS/q7+rgFSysrKAAAAAAEAPAB3AhwCWwADAAATIREhPAHg/iACW/4cAAABACgAAAJsAkwAAgAAAQEhAUoBIv28Akz9tAAAAQBa//4CbAJKAAIAABMBAVoCEv3uAkr+2v7aAAEAKP/7AmwCSAACAAATIQEoAkT+3gJI/bMAAAABACj//gI6AkoAAgAAEwERKAISASQBJv20AAAAAgAoAAACbAJMAAIABQAAAQEhJQMDAUoBIv28AbqYmQJM/bRTAT/+wQAAAAACAFr//gJsAkoAAgAFAAATCQIlEVoCEv3uAXD+5gJK/tr+2gEmkv7bAAAAAAIAKAAAAmwCTAACAAUAABMhARMhEygCRP7emP7PmQJM/bQB+f7BAAACACj//gI6AkoAAgAFAAATAREDBQUoAhJW/uYBGgEkASb9tAG4kpMAAgBkAAACWALuAAMABwAAEyERISURIRFkAfT+DAHI/mQC7v0SKQKc/WQAAAACACL/aQL/AlcAQwBPAAAEJiY1NDY2MzIWFhUUBgYHIycGBiMiJjU0NjMzNTQmIyIGByc2NjMyFhUVFBYXNjY1NCYmIyIGBhUUFhYzMjY3FwYGIz4CNTUjIgYVFBYzARedWGKwcGWeWDJaOh0bGU8lQVJiTk0oICNHFC0dXzBEVwsJKTRAdEtUg0lBdEouXBsjH3Q8GS0cSCoxJR6XWqJoc7NkVJZgR28/ATwdJEw9PUwOHyYfGTIjK1ZEehQqDAtfQUdvPU2LWU96RBgTRxsh7xYiDkYoIB8lAAAAAwAi//YCmwLGAB8AKgA2AAAFJicGIyImJjU0NjcmNTQ2NjMyFhYVFAcWFzY3MwYHFwAGFRQXNjY1NCYjEjcmJyYnBgYVFBYzAkw4HFt0TnhBRz8xMFU3NlUvizFeGwh7BjpM/n4hMCEjHRo5LmlCBAYYGkQ7CioWQDZhPztmIlFBMEsqKUgvcFA6TzJEblU9AgshHSxGHD0dGx/+DBpbTgQIFTUcMTgAAQAo/6MBxgK8AA4AAAEjIiY1NDYzMxEjESMRIwELBmh1jYmIQUE5AQtsY29z/OcC6/0VAAIAKv+UAfgCxgAzAEQAACQVFAYGIyImJzcWFjMyNjU0JicnLgI1NDcmNTQ2NjMyFhcHJiYjIgYVFBYWFx4CFRQHJBYfAhYXNjU0JiYnJicGFQH4PWpDSncjTiJOJigzNT0kPUAmLy86ZkBMbBtJFUUoKi8YNjY5RzUn/toxNjEXBRYOFTw7KBQQhkI1UCs1L08kJiYdHiYbEBslNys9Kyw6MkwpNTE3GRsiFhQdHxkaKUMtNC2cHxkXCwILFxANFyIaEgoTFwAAAwAo//YDAgLGAA8AHwA5AAAEJiY1NDY2MzIWFhUUBgYjPgI1NCYmIyIGBhUUFhYzLgI1NDYzMhYXByYjIgYVFBYzMjY3FwYGIwErpl1dpmpqpl1dpmpQfUZGfVBQfEZGfFAxUy5oVTFMDzMiNysyMCgeLBQzEFEwClykaGmkW1ukaWikXE9If1JSf0hIf1JSf0hKNV8+YnAtIzQyRjo5SBsbNyEvAAAABAArARAB5wLGAA8AGwAnADAAAAAWFhUUBgYjIiYmNTQ2NjMSNjU0JiMiBhUUFjM2BxcjJyMVIzUzMhUHMzI2NTQmIyMBSmU4OGVBQWU4OGVBSV5bSkteW0pfMzE5Lxg1YlWCIhcVExsgAsY3ZEBAZDc3ZEBAZDf+fVtLTF5bS0xemg9cV1f1TSMQExINAAAABAAo//YDAgLGAA8AHwAqADMAAAQmJjU0NjYzMhYWFRQGBiM+AjU0JiYjIgYGFRQWFjMDMzIWFRQGIyMVIzcyNjU0JiMjFQErpl1dpmpqpl1dpmpQfUZGfVBQfEZGfFB+gk1QUU8gX4YfGxwiIwpcpGhppFtbpGlopFxPSH9SUn9ISH9SUn9IAe1GQ0pNhtcfJSAafgAAAAACABYBdwKTArwABwAUAAATIzUzFSMRIxMzFzczESM1ByMnFSNwWvlaRcBJaGlJRF0gXkQChDg4/vMBReTk/rvIyMjIAAIAFgG4ASwCxgALABcAABImNTQ2MzIWFRQGIzY2NTQmIyIGFRQWM2NNTT4+TU0+ICcnIB8oKB8BuEs8PEtLPDxLQCgfICcnIB8oAAABACgBywEAArwAAwAAEzMHI2eZYnYCvPEAAAAAAgAoAcsBvwK8AAMABwAAEzMHIyUzByNnkWJuAQaRYm4CvPHx8QAAAAEAQf9gAMACvAADAAATMxEjQX9/Arz8pAAAAAACAEH/YADAArwAAwAHAAATMxEjFTMRI0F/f39/Arz+eEz+eAACABv/9gG+AsYAHAAlAAAkNxcGBiMiJjU1BgcnNjc1NDYzMhYVFAYHFRQWMwM2NTQmIyIGFQFCGSEZSSQ9RCYUIC8rWExMWWpgHBo2XBgVFBtaD1EQEklERBIIQxUY/lBbUERMlEGEGRoBHVdgFRwgHAAAAAEAIAAAAgMCvAALAAATBzUXNTMVNxUnESPPr6+Fr6+FAbAGawatrQZrBv5QAAAAAAEAIAAAAgMCvAATAAA3BzUXNQc1FzUzFTcVJxU3FScVI8+vr6+vha+vr6+FrQZsBqMGawatrQZrBqMGbAatAAACAC//9gLCAmkAFwAgAAAEJiY1NDY2MzIWFhUhFRYWMzI2NzMGBiMTNSYmIyIGBxUBGpdUVZhgZJNP/dYgd0tKdyFQJKRr4SF1Skt2HwpRj1paj1BYn2lXOUBAOlhlAVlkNzs8N2MAAAIAGQFtAoUCxgAlADIAABImJzcWFjMyNjU0JicmJjU0NjMyFhcHJiYjIgYVFBYXFhYVFAYjEzMXNzMRIzUHIycVI2Q8Dy0QIBcUFhcfKjM6MSY4DS0KGxUWFB4gKylAL5ZJaGlJRF0gXkQBbSMbJBQUFhAOGg4SLiwnMB8dHQ8QEAwQGA4ULScrOgFP5OT+u8jIyMgAAAAAAQAdAgQAsgLwAA4AABIWFRQGByc2NyYmNTQ2M4crKyMzHg0cIycfAvAtJCZWHyYkGQMlHB8mAAABABwCKwCxAxgADgAAEhYVFAYjIiY1NDY3FwYHjyImHyQsLCMzHg0CsSUcHyYtJCZXHyckGQAAAAEAOQJgAdQCtwADAAATIRUhOQGb/mUCt1cAAAAB/4gCLAB6AvYACgAAAyYmNTQ2MzIXFwdFGRohGyUfci4CfA4jEhodHG1BAAH/lgInAAAC7wANAAACJjU0NjMVIgYVFBYzFS87Oy8WGxsWAic4LCw4MRwXFxwxAAEAAAInAGoC7wANAAARMjY1NCYjNTIWFRQGIxYbGxYvOzsvAlgcFxccMTgsLDgAAAH/iAIsAHoC9gAJAAADNzYzMhYVFAcHeHIfJRshM5ECbWwdHRomHVAAAAAAAf/H/yQAOf/YAAMAAAczFSM5cnIotAAAAf/HAkQAOQL4AAMAAAMzFSM5cnIC+LQAAv9UAisArAKvAAsAFwAAAiY1NDYzMhYVFAYjMiY1NDYzMhYVFAYjhiYmHR0mJh21JiYdHSYmHQIrJR0dJSYcHCYmHBwmJR0dJQAAAAH/vQIrAEMCrwALAAACJjU0NjMyFhUUBiMdJiYdHSYmHQIrJhwcJiYcHCYAAf9hAisAMgLNAAMAAAMzFyOffFVmAs2iAAAAAAH/zQIrAJ4CzQADAAATMwcjInxrZgLNogAAAAAC/2MCKwDjAs0AAwAHAAADMwcjJTMHI0h8a2YBBHxrZgLNoqKiAAAAAf9VAisAqwLNAAYAAAMzFyMnByMlSoZvPDxvAs2iTk4AAAAAAf9VAisAqwLNAAYAAAMzFzczByOrbzw8b4ZKAs1OTqIAAAAAAf9eAisAogLDAA0AAAImJzMWFjMyNjczFAYjTVQBVQEoJCQoAVVUTgIrTkoiJiYiSU8AAAL/lgInAGoC7wALABcAAAImNTQ2MzIWFRQGIzY2NTQmIyIGFRQWMy87Oy8vOzsvFhsbFhYbGxYCJzgsLDg4LCw4MRwXFxwcFxccAAAB/1YCKwCjAq0AFwAAAjYzMhYXFhYzMjUzFAYjIiYnJiMiBgcjqj0sFCQVDBcJG1A/LRUiHRkJCw8BUAJnQg8NBwwzQEIPEBAaFQAAAf9VAjwAqwKPAAMAAAMhFSGrAVb+qgKPUwAAAAH/hAIrAHUDEwAXAAACNjc2NjU0IyIHJzY2MzIWFRQGBwYGFSMvFhQPDyEmGTUTQyg2PRQTEBFcAkgjEg4WDxoyMSMnMSsZIhQRGxEAAAAAAf+XATQAXQJFAAoAAAM2NjU1MxUUBgYHaTQoajNaOQF5H0I3NDQ4YD4HAAAB/73/NABD/7gACwAABiY1NDYzMhYVFAYjHSYmHR0mJh3MJhwcJiYcHCYAAAL/Uv80AK7/uAALABcAAAYmNTQ2MzIWFRQGIzImNTQ2MzIWFRQGI4gmJh0dJiYduSYmHR0mJh3MJhwcJiYcHCYmHBwmJhwcJgAAAAAB/7n+ywBO/7gADgAAFhYVFAYHJzY3JiY1NDYzIysrJDIaERwjJx9ILSQnVx4nIB0DJRwfJgAAAAH/kf8OAGUADQAVAAAGJic3FjMyNjU0JgcnNzMHMhYVFAYjKjUQDR8jFRYlHh02Uy0qNEE18gwJNwwRDxARAiFfTykkLDcAAAH/e/8WAFgABgARAAAGJjU0NzMVBhUUFjMyNxcGBiNJPGtKWRgZFCkTEzof6jUyVjMGPTUPFRA8ExUAAAH/Xv8gAKL/uAANAAAGJiczFhYzMjY3MxQGI01UAVYBJyQkKAFVVE7gTkoiJiYiSU8AAAAB/1X/ZQCr/7gAAwAAByEVIasBVv6qSFMAAAAAAQBrAisBQwLbAAMAABMzByPIe3NlAtuwAAAAAAEAJgIrAWoCwwANAAASJiczFhYzMjY3MxQGI3tUAVUBKCQkKAFVVE4CK05KIiYmIklPAAAC/mMCK/+nA0oAAwARAAADMwcjBiYnMxYWMzI2NzMUBiPzW0BLJVQBVQEoJCQoAVVUTgNKbbJOSiImJiJJTwAAAv5jAiv/pwNKAAMAEQAAATMXIwYmJzMWFjMyNjczFAYj/p1bMEwkVAFVASgkJCgBVVROA0ptsk5KIiYmIklPAAL+YwIr/6cDjwAZACcAAAA2NzY2NTQmIyIGByc2NjMyFhUUBgcGBgcjBiYnMxYWMzI2NzMUBiP+4xMTDQwODQ8eCCcPNh4mMBAPDw4BRCtUAVUBKCQkKAFVVE4C9BwPCQ4LCAsQDSUXHCkgFBgNDhQQsE5KIiYmIklPAAAC/mMCK/+nA1IAFwAlAAACJicmJiMiBgcjNjMyFhcWFjMyNzMGBiMGJiczFhYzMjY3MxQGI9gcFQ8RCQwUBDwQThEhFQwaCR0FOgU0K4JUAVUBKCQkKAFVVE4C6A0NCgkVE2UNDAcLKjM2vU5KIiYmIklPAAEAHQIrAXMCzQAGAAATMxc3MwcjHXA7PG+GSQLNTk6iAAAAAAEAXv7/ATIADQAWAAASJic3FhYzMjY1NCYHJzczBzIWFRQGI6M1EBINJQ8RFiUeIjlXLSoyQjT+/wwJQAcJEQ8PEQEkZk8wJC0+AAABAB0CKwFzAs0ABgAAEzMXIycHI6RJhm88O3ACzaJOTgAAAAAC/loCK//3AyMAAwAKAAADMwcjJzMXIycHI2RbP0uNSYdwOzxvAyNsFqJOTgAAAAAC/loCK//ZAyMAAwAKAAADMxcjJzMXIycHI7FbL0uuSYdwOzxvAyNsFqJOTgAAAAAC/loCKwAOA1kAGQAgAAACNjc2NjU0JiMiBgcnNjYzMhYVFAYHBgYHIyczFyMnByNzFBINDA8MDx0JJw83HSYwEA8PDgFErUmHcDs8bwK/HA4KDgsICg8OJRccKCAUGA0OFBEook5OAAL+WgIr/7ADVgAWAB0AAAImJyYjIgYHIzYzMhYXFhYzMjczBgYjBzMXIycHI9gcFRsODBQEPBBOER4XAyEMHQU6BTQsWUmHcDs8bwLsDQ0TFRNlDAwCECkzNh+iTk4A//8AHAIrAXQCrwADArAAyAAAAAAAA/9UAisArANEAAMADwAbAAATMwcjBiY1NDYzMhYVFAYjMiY1NDYzMhYVFAYjAmM/U1kmJh0dJiYdtSYmHR0mJh0DRG2sJR0dJSYcHCYmHBwmJR0dJQAAAAP/VAIrAKwDRAAGABIAHgAAAzMXNzMHIwYmNTQ2MzIWFRQGIzImNTQ2MzIWFRQGI55jOztjekhiJiYdHSYmHbUmJh0dJiYdA0RGRoKXJR0dJSYcHCYmHBwmJR0dJQAAAAP/VAIrAKwDRAADAA8AGwAAAzMXIwYmNTQ2MzIWFRQGIzImNTQ2MzIWFRQGI2ljL1NcJiYdHSYmHbUmJh0dJiYdA0RtrCUdHSUmHBwmJhwcJiUdHSUAAAAD/1QCKwCsAyYAAwAPABsAAAMhFSEWJjU0NjMyFhUUBiMyJjU0NjMyFhUUBiOUASn+1w4mJh0dJiYdtSYmHR0mJh0DJkK5JR0dJSYcHCYmHBwmJR0dJQAAAQCFAisBCwKvAAsAABImNTQ2MzIWFRQGI6smJh0dJiYdAismHBwmJhwcJgABAEYCKwEfAtsAAwAAEzMXI0Z8XWYC27AAAAAAAgAHAisBmgLbAAMABwAAEzMHIyUzByNse3pmARd8e2YC27CwsAAAAAEAFwI+AXkCgAADAAATIRUhFwFi/p4CgEIAAAABAFj/FgE0AAQAEQAAFiY1NDczBgYVFBYzMjcXBgYjlDxqWDsrGBgTKxITOh7qNTJUMyY4GA8VEDwTFQACAF8CJwEyAu8ACwAXAAASJjU0NjMyFhUUBiM2NjU0JiMiBhUUFjOaOzsuLzs7LxYbGxYWGxsWAic4LCw4OCwsODEcFxccHBcXHAAAAQAmAisBaQKtABcAABI2MzIWFxYWMzI1MxQGIyImJyYjIgYHIyc3LBQkFQwXCRtLOywVIh0ZCQsPAUsCZ0IPDQcMM0FBDxAQGhUAAAL+bwKiAFMDnwASAB4AABMUBgYjIiY1NDYzMhYVFAcyNjcEFjMyNjU0JiMiBhVTSX1OYm49MDA+E1ddAf7DGRQTGhkUFBkDn09yPEw/Lzg5LyUbZ0yFGRoTExgYEwAAAAL96QKi/7QDnwASAB4AAAMUBgYjIiY1NDYzMhYVFAcyNjcEFjMyNjU0JiMiBhVMRHJFYm49MDA+E0tQAf7cGRQTGhkUFBkDn09yPEw/Lzg5LyUbZ0yFGRoTExgYEwAAAAH/RgKs/7wDhwADAAADMxUjunZ2A4fbAAH/WQP5/8AEvwADAAADMxUjp2dnBL/GAAH+eAKs/u0DhwADAAABMxUj/nh1dQOH2wAAAAAC/owCrAAkA8sAGQAlAAATDgIjIzU2NyMiJjU0NjMyFhUUBgc+AjcGFjMyNjU0JiMiBhUkBl+dYDI0JQMpMTcqKzYTFSpDJgPzFBAPFBQPEBQDv1J9RDUVIjAqJzI1LBk6Fws+UCZfExMQEBQUEAAAAv69A/kANwT9ABkAJQAAEw4CIyM1NjcjIiY1NDYzMhYVFAYHPgI3BhYzMjY1NCYjIgYVNwVakVcwLCcEJiwyJicyEhMqQSUC5hIODhITDQ4SBPFJcT4wDiQrJiQtMCcXOBUMOUgiVBMTDg4SEg4AAAL91gKs/10DywAYACQAAAMOAiMjNTY3IyImNTQ2MzIWFRQGBzY2NwYWMzI2NTQmIyIGFaMFV5VfMzMmAikyNisrNxMWOUkD4RMQEBQUEBATA79TfEQ1FCMwKSkxNSwZOhcRcT1fExMQEBQUEAAAAAAC/h0CrAAVA7sAJgAyAAATFAYjNTY2NTQmJwcnBgcyFhUUBiMiJjU0NjY3FzcWFhUUBgc2NjUEJiMiBhUUFjMyNjUVi4MWGhAOPDwWDyUwMCYuMCA7KD09ODcOESod/ukRDw8REQ8PEQO6fpA6DC8aFCEHKykNGS4kJC07LSVIMwcsKwlALBUjFB9fQ64QEA8OEhIOAAAAAAL+hQP5AGEE5gAjAC8AABMUBiM1NjY1NCcHJwYHFhYVFAYjIiY1NDY3FzcWFhUUBzY2NQQmIyIGFRQWMzI2NWGBeBMZHDw9Eg0iKi0jJzBDNz09NDIcJxr+9BANDRAQDQ0QBOVvfTMLKRYhECMgChACJx8gKTIpM1YJJiUIOCYkHxtTO5kREQwNERAOAAAAAAL9ogKs/4sDuwAnADMAAAMUBiM1NjY1NCYnBycGBzMyFhUUBiMiJjU0NjY3FzcWFhUUBgc2NjUEJiMiBhUUFjMyNjV1gYEVGhAOOkAVDAElMC8mLjAgOyg7Ozg3DhAjGP74EQ8PEREPDhIDuoCOOgwvGhMfCCkmDRYuJCQtOi4lSDMHLCsJQCwVIxQeX0SuEBAPDhISDgAAAf7yAqwADwObAAsAABMjFSM1IzUzNTMVMw9XblhYblcC+k5OVE1NAAH/AQP5ABkE2gALAAATIxUjNSM1MzUzFTMZWWdYWGdZBEVMTElMTAAC/r8CrAAEA9cAEwAfAAASBgcHFhUUBiMiJjU0NjY3NjY3MwY2NTQmIyIGFRQWMwQ8SBIdOS0uODI0PCIhAV/MFRUQEBQUEAOmMhcGHSosODovLDUVEwoWGfAWEREUFRARFgAAAv7HA/n/7gUBABIAHgAAAgYHBxYVFAYjIiY1NDY3NjY3MwY2NTQmIyIGFRQWMxI4QhEeNCkpNFFAHxsBW7kSEg8OEhIOBNQsFQYWKCcvMik2MhEJFBfUEg4OEREODhIAAv4XAqz/XAPXABMAHwAAAgYHBxYVFAYjIiY1NDY2NzY2NTMGNjU0JiMiBhUUFjOkPEcTHTguLTkyNDwiIl/MFhUREBQUEAOmMhcGHSosODsuLDUVEwoWGfAWERAVFRARFgAAAAL+BQKj/6oECwAmADIAAAIWFRQGIyImJwYHJiY1NDY2MzMyNzMUIyMiBhUUFhc2NxYXNTQ2MxY2NTQmIyIGFRQWM4cvNS8lUB4gJTM0KksxajcCXI14GyMIBRwyFicvJQ0REQ0NERENA1EpJScwJCAXNg9NMiY+I1OlHxgMGAgnFh0fAiIpbxENDhISDg0RAAL9hgKj/x8ECwAmADIAAAAWFRQGIyImJwYGByYmNTQ2MzMyNTMUIyMiBhUUFhc2NjcWFzQ2MxY2NTQmIyIGFRQWM/7uMDUvJUseDyMNMjVaRmQ5XI1sGyMIBQ4pERQjLyUNERENDRERDQNRKSUnMCMhDSsVDUw1O0xTpR8YDBgIFCIHHB0hKW8RDQ4SEg4NEQAAAAAB/sQCqf/tA/sAJQAAAiY1NDY3JiY1NDYzMhcHJiYjIgYVFBYXByYjIgYVFBYzMjcXBiP6QjQtDhFMPDItGA8oEBQWIywaHh8cHyIaGhgEJjECqTIpJDQHCSERKDUWQgcJEA0QFAo2CxQUExYKOhMAAv3cAoz/xwOPAAsAFgAAAiYjIgc+AjMyFhcmJiMiBgc2MzIWF3jfYzowATpqRXWHBX5MMy5DCw8fOnkuAqckCD1cM4l6iy4hHQEQDgAAAAAC/TUCjP8JA48ACwAVAAAAJiMiBz4CMzIWFyYmIyIGBzYzMhf+zNReNy4BOGRCb4EFfEUxKj0KDh5xXAKnJAg9XDOJeosuIR0BHgAAAv3cAoz/xwO6AA8AGgAAAhcmJiMiBz4CMzIXNTMVJBYXJiYjIgYHNjM7Aj/fYzowATpqRVQ8av72eS4UTDMuQwsPHwKvIxskCD1cMyVQ80EQDi0uIR0BAAL9NQKM/wkDugAOABgAAAMmJiMiBz4CMzIXNTMRJhcmJiMiBgc2M/c91F43LgE4ZEJPOGvDXBJFMSo9Cg4eAowbJAg9XDMkT/72WB4tLiEdAQAAAAP93AKM/+sDxgAVACEALAAAAgYHFhcmJiMiBz4CMzIXNjYzMhYVBjY1NCYjIgYVFBYzBhYXJiYjIgYHNjMVJyAgAz/fYzowATpqRT0zBDElKDNMFBQPDxQUD9p5LhRMMy5DCw8fA00wBjpRGyQIPVwzFCIpMSckFBAPFBQPEBRCEA4tLiEdAQAD/TUCjP8wA8YAFQAhACsAAAIGBxYXJiYjIgc+AjMyFzY2MzIWFQY2NTQmIyIGFRQWMwYXJiYjIgYHNjPQJyEeAz3UXjcuAThkQjgwBTAkKDNLExMQDxMTD5JcEkUxKj0KDh4DSy8FPk0bJAg9XDMTISkxJyQUEA8UFA8QFEIeLS4hHQEAAAAAAv3cAoz/xwO6ABQAHwAAAhcmJiMiBz4CMzIXNTMVFhc1MxUkFhcmJiMiBgc2MzsCP99jOjABOmpFCxZRIRZR/vZ5LhRMMy5DCw8fAq8jGyQIPVwzAi1ADxNi80EQDi0uIR0BAAL9NQKM/wkDugATAB0AAAMmJiMiBz4CMzIXNTMVFhc1MxEmFyYmIyIGBzYz9z3UXjcuAThkQhAIUSEWUsNcEkUxKj0KDh4CjBskCD1cMwEsPw8TYf72WB4tLiEdAQAAAAL+/QKTAAIDiwALABcAAAImNTQ2MzIWFRQGIzY2NTQmIyIGFRQWM7tISDo6SUk6GSAgGRkfHxkCk0U3N0VFNzdFQyAZGR8fGRkgAP///v0CkwACBI8AIgL4AAAABgLg89AAAP///rACkwAqBM0AIgL4AAAABgLj89AAAP///owCkwBoBLoAIgL4AAAABgLmB9QAAP///vQCkwAMBKoAIgL4AAAABgLp89AAAAAB/zX/Lv/L/8QACwAABiY1NDYzMhYVFAYjoSoqISEqKiHSKiEhKiohISoAAAH/Nv5H/8z+3QALAAACJjU0NjMyFhUUBiOgKiohISoqIf5HKiEhKiohISoAAv7h/p//wP/EAA0AGQAABwYjIiY1NDYzMhYVFSMmNjU0JiMiBhUUFjOmCBUpMzsxNT5mCRcXEREXFxH4AzUqKzU0KseeFhESFhYSERYAAAAC/uH95//A/t0ADQAZAAADBiMiJjU0NjMyFhUVIyY2NTQmIyIGFRQWM6YHFikzOzE1PmYJFxcRERcXEf4hAzUqKzU0KphvFhESFhYSERYAAAL+N/6i/8D/xAAbACcAAAAmNTUGIyImNTQ2MzIWFRUUFjMyNjU1MxUUBiMmNjU0JiMiBhUUFjP+8UoJEiYvNy0vNRkWFRlkUUKPFRUQERQUEf6iMCYeAzEoJzEvJl4RFBQRrscmMKUUERAVFRARFAAC/kn90f/A/t0AGwAnAAAAJjU1BiMiJjU0NjMyFhUVFBYzMjY1NTMVFAYjJjY1NCYjIgYVFBYz/v5FCRImLzYtLzUVFRQVXUg/iRUVEBEUFBH90S8nCAMxKCcxLyZIERQUEZitKjCPFBEQFRUQERQAAf3wAqz/DAObAAsAAAMjFSM1IzUzNTMVM/RWb1dXb1YC+k5OVE1NAAL98wKT/vgDiwALABcAAAAmNTQ2MzIWFRQGIzY2NTQmIyIGFRQWM/48SUk6OkhIOhkfHxkZICAZApNFNzdFRTc3RUMgGRkfHxkZIP///fMCk/74BI8AAwL5/vYAAAAA///9pgKT/yAEzQADAvr+9gAAAAD///2CApP/XgS6AAMC+/72AAAAAP///eoCk/8CBKoAAwL8/vYAAAAAAAEAAAABAACIp3/nXw889QAHA+gAAAAA13/duwAAAADXuDRG/TX90QU5BQEAAQAHAAIAAAAAAAAAAQAABCz/GAAABWL9Nf8dBTkAAQAAAAAAAAAAAAAAAAAAAt4CvABkAAAAAADpAAAA6QAAAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAoEADwKBAA8CgQAPAzsADwM7AA8CXgBEAmwAHwJsAB8CbAAfAmwAHwJsAB8CbAAfAoIARAKIAAoCggBEAogACgKCAEQCggBEAjsARAI7AEQCOwBEAjsARAI7AEQCOwBEAjsARAI7AEQCOwBEAjsARAI7AEQCOwBEAjsARAI7AEQCOwBEAjsARAI7AEQCOwBEAj4ARAKNAB8CjQAfAo0AHwKNAB8CjQAfAo0AHwKNAB8CtABEAsUAEQK0AEQCtABEArQARAFDAFoDLwBaAUMAWgFDAAABQ//3AUP/9wFD//YBQwBaAUMAWgFDAAMBQwAmAUP/9wFDACMBQ//4AewABQHsAAUCkABEApAARAI1AEQCNQBEAjUARAI1AEQCNQBEAjUARAI1/+ICNQBEAjUAAwMwAEQDMABEArsARAK7AEQCuwBEArsARAK7AEQCuwBEArsARAK7AEQCuwBEArIAHwKyAB8CsgAfArIAHwKyAB8CsgAfArIAHwKyAB8CsgAfArIAHwKyAB8CsgAfArIAHwKyAB8C4gAfAuIAHwLiAB8C4gAfAuIAHwLiAB8CsgAfArIAHwKyAB8CsgAfArIAHwN2AB8CTgBEAj4ARAKyAB8CVABEAlQARAJUAEQCVABEAlQARAJUAEQCVABEAicAHAInABwCJwAcAicAHAInABwCJwAcAicAHAInABwCgABEArAAHwJOAA8CTgAPAk4ADwJOAA8CTgAPAk4ADwJOAA8ClgA8ApYAPAKWADwClgA8ApYAPAKWADwClgA8ApYAPAKWADwClgA8ApYAPAKWADwClgA8AucAPALnADwC5wA8AucAPALnADwC5wA8ApYAPAKWADwClgA8ApYAPAKWADwChwAPA2oAGQNqABkDagAZA2oAGQNqABkCjwAbAnQADwJ0AA8CdAAPAnQADwJ0AA8CdAAPAnQADwJ0AA8CdAAPAlAAGwJQABsCUAAbAlAAGwJQABsCRABEAhEAHgIRAB4CEQAeAhEAHgIRAB4CEQAeAhEAHgIRAB4CEQAeAhEAHgIRAB4CEQAeAhEAHgIRAB4CEQAeAhEAHgIRAB4CEQAeAhEAHgIdABsCEQAeAhEAHgIRAB4CEQAeAhEAHgM2AB4DNgAeAi4AMQHsABsB7AAbAewAGwHsABsB7AAbAewAGwIuABsCAQAgAuYAGwJKABsCLgAbAi4AGwIeACACHgAgAh4AIAIeACACHgAgAh4AIAIeACACHgAgAh4AIAIeACACHgAgAh4AIAIeACACHgAgAh4AIAIeACACHgAgAh4AIAIeACABeQALAisAGwIrABsCKwAbAisAGwIrABsCKwAbAisAGwI3ADACN//1AjcAMAI3ADACNwAwAREANwEXAE0BFwBNARf/6gEX/+EBF//hARf/4AERADcBF//tARcAEAInADcBF//hAREABAEX/+IBF/+/ARX/vwEV/78CFQAyAhUAMgIVADIBLQA5AS0AOQGEADkBLQA5AZoAOQEtADkBLf/OAS0ADQFGABIDTgAsA04ALAIzACsCMwArAqsACwIzACsCMwArAjMAKwIzACsCMwArAjMAKwIzACsCQwAgAkMAIAJDACACQwAgAkMAIAJDACACQwAgAkMAIAJDACACQwAgAkMAIAJDACACQwAgAkMAIAKLACACiwAgAosAIAKLACACiwAgAosAIAJDACACQwAgAkMAIAJDACACQwAgA14AIAI1ADECHgAxAjUAIAGNADMBjQAzAY0AHAGNADIBjQAzAY0AHAGNABgBuQAbAbkAGwG5ABsBuQAbAbkAGwG5ABsBuQAbAbkAGwI/AC0BpAAMAaQADAIcAAwBpAAMAaQADAGk//sBpAAMAaQADAIxADACMQAwAjEAMAIxADACMQAwAjEAMAIxADACMQAwAjEAMAIxADACMQAwAjEAMAIxADACiQAwAokAMAKJADACiQAwAokAMAKJADACMQAwAjEAMAIxADACMQAwAjEAMAIQAA0CwwANAsMADQLDAA0CwwANAsMADQIIAA0B+QADAfkAAwH5AAMB+QADAfkAAwH5AAMB+QADAfkAAwH5AAMB3AAVAdwAFQHcABUB3AAVAdwAFQH3ABsCZwALAo0ACwFqAB0BhgAXAYYAHwKQAAkDCAAhAjEAMAKXABICVQAhAngADAKQAAwCcAAeAnQAHgKnAAwB4gANAjsAEwJSABcCigAMApsADANAACEDiwAhA6MADQNRACEDUQAhAm4ADQJuAA0CbgANAm4ADQI9AAcCPQAhAvkADANsAB4DdAAhAmYAHQJ0AB4CVgAhAqYADQJIACoCigANAosADQKdAA0CiQA/AokAPwLjAA0C4wANAnYADQJ2ACACSwArAfIAGAJWACECVgAhAlgAHAJuAA0CbgANAhcADwJwAB4CzgANAlgAHAKFAA0C4wANAuMADQJZACECSAAzAiQAKQH+AA8B/v79AUYASAJoAEgBmf/OAan/vwHB/78BMP9CAfcAGwI1ABoCNQBkAjUAJQI1ACsCNQATAjUAJQI1ACUCNQAtAjUAIAI1ACUBrgAaAa4ATwGuACIBrgAmAa4AFgGuAB8BrgAiAa4AJwGuAB8BrgAiAa4AGgGuAE8BrgAiAa4AJgGuABYBrgAfAa4AIgGuACcBrgAfAa4AIgDi/3sD/gBNA/4ATQP+ADgD/gBNA/4AMgP+AE0D/gAhA/4AOQP+AFQCmgAtArMALQLMABYCxQAtArAALQKwAC0CoQARAxkALQKsAC0CvAAtASMAPQEjADQBIwA9ASMANAMfADUBAAAjAQAAIwHXABcB1wAXASMAPQFwACoBwAAXAsMAKwHU/+sBgf/rAQ8AHAEPABMBYgAoAWIAFwFeACABXgAbAUwALQFMACUBDwAcAQ8AEwFUABcBVAAXAhwAFwNEABcCHAAXA0QAFwFUABcBZgAAAUgARgI0AEYCNABGAjQARgFIAEYBSABGAkkAIAJJACABYAAgAWAAIAGVACMAzQAjAz8AEgJyADwEHwA/ApoASQI+ABICNQAAAOkAAAJbAEQCZgAfAekAGwJmAB8CdwAeAh0AHAJKABsCogAUAeUAFQKEAB8CJwAwAlQAGAMqABYCmwAXAskAFAI9ABcCeQBBAicAMAJ+ABYBJwArAQP/dAJpAC8CaQAvAmkANgJpAC8CaQA5AmkAOQJpADcCaQA3AmkANgJpADYCaQAvAmkANwJpADcCZwAsAlcAIQNdACsBYP/4ApAACQKpAFcCjwAmAnQAFgINACACMQAwA8gAKgViACoB9ACAA4QAmwH0AIADhACbA9EA3QI1ABcCWAA8ApQAKAKUAFoClAAoApQAKAKUACgClABaApQAKAKUACgCvABkAyUAIgK5ACICIAAoAiIAKgMqACgCEgArAyoAKAK+ABYBQgAWASgAKAHnACgBAQBBAQEAQQHYABsCIwAgAiMAIALzAC8CsAAZAMgAHQDIABwCDQA5AAD/iAAA/5YAAAAAAAD/iAAA/8cAAP/HAAD/VAAA/70AAP9hAAD/zQAA/2MAAP9VAAD/VQAA/14AAP+WAAD/VgAA/1UAAP+EAAD/lwAA/70AAP9SAAD/uQAA/5EAAP97AAD/XgAA/1UBkABrAZAAJgAA/mMAAP5jAAD+YwAA/mMBkAAdAZAAXgGQAB0AAP5aAAD+WgAA/loAAP5aAZAAHAAA/1QAAP9UAAD/VAAA/1QBkACFAZAARgGQAAcBkAAXAZAAWAGQAF8BkAAmAAD+b/3p/0b/Wf54/oz+vf3W/h3+hf2i/vL/Af6//sf+F/4F/Yb+xP3c/TX93P01/dz9Nf3c/TX+/f79/rD+jP70/zX/Nv7h/uH+N/5J/fD98/3z/ab9gv3qAAAAAAAWABYAFgAWADAAPABIAFQAZABwAHwAiACUAKAArAC8AMgA1ADgAOwA+AEEARABHAFKAVYBlgGiAcYB0gIGAjACPAJIAo4CmgKmAsgC8gL+AwYDEgMeAzYDQgNOA1oDZgNyA4IDjgOaA6YDsgO+A8oD1gPiA+4EGgQmBDwEbAR4BIQEkAScBKgEtATMBPIE/gUKBRYFJAUwBTwFSAVUBWAFbAV4BYQFkAWcBagFygXWBfIF/gYYBiQGNAZABkwGWAZkBnAGgAaMBqYGwgbOBuYG8gb+BwoHFgciB0gHVAdgB4wHmAekB7AHvAfIB9gH5AfwB/wICAgUCCAILAhmCHIIfgiKCJYIogiuCLoI+gkGCRIJRglmCYgJvAnqCfYKAgoOChoKKgo2CnYKggqOCugK9AsACwwLGAtEC3gLigukC7AL3gvqC/YMAgweDCoMNgxCDE4MWgxmDHIMfgyKDJYMogyuDNYM4gzuDPoNBg0SDR4NKg1cDWgNdA2IDaYNsg2+DcoN1g3wDgYOEg4eDioONg5CDk4OWg5mDn4Oig6WDqIOrg7UDxQPIA8sDzgPSA9UD2APbA94D4QPkA+gD6wPuA/ED9AP3A/oD/QQKBA0EIgQlBD6EQYRXhFqEZwRxhHSEd4SJBIwEjwSchK0EsAS/hMKExYTQhNOE1oTZhNyE34TjhOaE6YTshO+E8oT1hPiE+4T+hQ8FEgUdhSaFNgU5BTwFPwVCBUUFSAVQhVsFXgVhBWQFawVuhXGFdIV3hXqFfYWAhYOFhoWJhYyFmQWcBaYFrAWvBbUFuAW+BcSFx4XKhc2F0IXThdeF2oXjhfGF9IX+BgEGBAYHBgoGDQYQBhwGHwYiBiuGLoYxhjSGN4Y6hj6GQYZEhkeGSoZNhlCGU4ZghmOGZoZphmyGb4Z8Bn8GjoaRhpSGpwa0BsAGzQbVhtiG24behuGG5Ybohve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ACkAUwBhAHIAYQBiAHUAbgBCAG8AbABkADEALgAwADAAMAA7AEMARABLACAAOwBTAGEAcgBhAGIAdQBuAC0AQgBvAGwAZABTAGEAcgBhAGIAdQBuACAAQgBvAGwAZABWAGUAcgBzAGkAbwBuACAAMQAuADAAMAAwADsAIAB0AHQAZgBhAHUAdABvAGgAaQBuAHQAIAAoAHYAMQAuADYAKQBTAGEAcgBhAGIAdQBuAC0AQgBvAGwAZABDAGEAZABzAG8AbgAgAEQAZQBtAGEAawAgAEMAbwAuACwATAB0AGQALgBTAHUAcABwAGEAawBpAHQAIABDAGgAYQBsAGUAcgBtAGwAYQByAHAAIAB8ACAASwBhAHQAYQB0AHIAYQBkACAAQwBvAC4ALABMAHQAZAAuAGgAdAB0AHAAOgAvAC8AdwB3AHcALgBjAGEAZABzAG8AbgBkAGUAbQBhAGsALgBjAG8AbQBoAHQAdABwADoALwAvAHcAdwB3AC4AawBhAHQAYQB0AHIAYQBkAC4AYwBvAG0AVABoAGkAcwAgAEYAbwBuAHQAIABTAG8AZgB0AHcAYQByAGUAIABpAHMAIABsAGkAYwBlAG4AcwBlAGQAIAB1AG4AZABlAHIAIAB0AGgAZQAgAFMASQBMACAATwBwAGUAbgAgAEYAbwBuAHQAIABMAGkAYwBlAG4AcwBlACwAIABWAGUAcgBzAGkAbwBuACAAMQAuADEALgAgAFQAaABpAHMAIABsAGkAYwBlAG4AcwBlACAAaQBzACAAYQB2AGEAaQBsAGEAYgBsAGUAIAB3AGkAdABoACAAYQAgAEYAQQBRACAAYQB0ADoAIABoAHQAdABwADoALwAvAHMAYwByAGkAcAB0AHMALgBzAGkAbAAuAG8AcgBnAC8ATwBGAEwAaAB0AHQAcAA6AC8ALwBzAGMAcgBpAHAAdABzAC4AcwBpAGwALgBvAHIAZwAvAE8ARgBMAAIAAAAAAAD/tQAyAAAAAAAAAAAAAAAAAAAAAAAAAAADCQAAAQIAAgADACQAyQEDAQQBBQEGAQcBCAEJAMcBCgELAQwBDQEOAGIBDwCtARABEQESAGMBEwCuAJABFAAlACYA/QD/AGQBFQEWACcA6QEXARgBGQEaACgAZQEbARwAyAEdAR4BHwEgASEAygEiASMAywEkASUBJgEnACkAKgD4ASgBKQEqASsBLAArAS0BLgEvATAALAExAMwBMgEzAM0AzgD6ATQAzwE1ATYBNwE4AC0BOQAuAToALwE7ATwBPQE+AT8BQAFBAOIAMAFCADEBQwFEAUUBRgFHAUgBSQBmADIA0AFKAUsA0QFMAU0BTgFPAVAAZwFRANMBUgFTAVQBVQFWAVcBWAFZAVoAkQFbAK8AsAAzAO0ANAA1AVwBXQFeAV8BYAFhADYBYgDkAPsBYwFkAWUBZgFnAWgANwFpAWoBawFsAW0BbgA4ANQBbwFwANUAaAFxAXIBcwF0AXUA1gF2AXcBeAF5AXoBewF8AX0BfgF/AYABgQA5ADoBggGDAYQBhQA7ADwA6wGGALsBhwGIAYkBigGLAD0BjADmAY0BjgGPAEQAaQGQAZEBkgGTAZQBlQGWAGsBlwGYAZkBmgGbAGwBnABqAZ0BngGfAaAAbgGhAG0AoAGiAEUARgD+AQAAbwGjAaQARwDqAaUBAQGmAacASABwAagBqQByAaoBqwGsAa0BrgBzAa8BsABxAbEBsgGzAbQBtQBJAEoA+QG2AbcBuAG5AboASwG7AbwBvQG+AEwA1wB0Ab8BwAB2AHcBwQB1AcIBwwHEAcUBxgBNAccByABOAckBygBPAcsBzAHNAc4BzwHQAdEA4wBQAdIAUQHTAdQB1QHWAdcB2AHZAdoAeABSAHkB2wHcAHsB3QHeAd8B4AHhAHwB4gB6AeMB5AHlAeYB5wHoAekB6gHrAKEB7AB9ALEAUwDuAFQAVQHtAe4B7wHwAfEB8gBWAfMA5QD8AfQB9QH2AfcAiQBXAfgB+QH6AfsB/AH9Af4AWAB+Af8CAACAAIECAQICAgMCBAIFAH8CBgIHAggCCQIKAgsCDAINAg4CDwIQAhEAWQBaAhICEwIUAhUAWwBcAOwCFgC6AhcCGAIZAhoCGwBdAhwA5wIdAh4CHwDAAMEAnQCeAiACIQIiAiMAmwIkAiUCJgInAigCKQIqAisCLAItAi4CLwIwAjECMgIzAjQCNQI2AjcCOAI5AjoCOwI8Aj0CPgI/AkACQQJCAkMCRAJFAkYCRwJIAkkCSgJLAkwCTQJOAk8CUAJRAlICUwJUAlUCVgJXAlgCWQJaAlsCXAJdAl4CXwJgAmECYgJjAmQAEwAUABUAFgAXABgAGQAaABsAHAJlAmYCZwJoAmkCagJrAmwCbQJuAm8CcAJxAnICcwJ0AnUCdgJ3AngAvAD0AnkCegD1APYCewJ8An0CfgJ/AoACgQKCAoMChAKFAoYChwKIABEADwAdAB4AqwAEAKMAIgCiAMMAhwANAAYAEgA/AokCigALAAwAXgBgAD4AQAKLAowAEAKNALIAswKOAo8CkABCAMQAxQC0ALUAtgC3AKkAqgC+AL8ABQAKApECkgKTApQClQKWApcCmAKZAIQCmgC9AAcCmwKcAKYCnQKeAp8CoAKhAqICowKkAIUAlgKlAqYADgDvAPAAuAAgAI8AIQAfAJUAlACTAKcAYQCkAEEAkgCcAqcAmgCZAKUAmAKoAAgAxgKpAqoCqwKsAq0AuQKuAq8CsAKxArICswK0ArUCtgK3ACMACQCIAIYAiwCKArgAjACDArkCugBfAOgCuwCCAMICvAK9Ar4CvwLAAsECwgLDAsQCxQLGAscCyALJAsoCywLMAs0CzgLPAtAC0QLSAtMC1ALVAtYC1wLYAtkC2gCNANsC2wLcAt0C3gDhAN4A2ALfAuAC4QLiAI4C4wLkAuUC5gDcAEMA3wDaAOAA3QDZAucC6ALpAuoC6wLsAu0C7gLvAvAC8QLyAvMC9AL1AvYC9wL4AvkC+gL7AvwC/QL+Av8DAAMBAwIDAwMEAwUDBgMHAwgDCQMKAwsDDAMNAw4DDwMQAxEDEgROVUxMBkFicmV2ZQd1bmkxRUFFB3VuaTFFQjYHdW5pMUVCMAd1bmkxRUIyB3VuaTFFQjQHdW5pMDFDRAd1bmkxRUE0B3VuaTFFQUMHdW5pMUVBNgd1bmkxRUE4B3VuaTFFQUEHdW5pMUVBMAd1bmkxRUEyB0FtYWNyb24HQW9nb25lawpBcmluZ2FjdXRlB0FFYWN1dGULQ2NpcmN1bWZsZXgKQ2RvdGFjY2VudAZEY2Fyb24GRGNyb2F0B3VuaTFFMEMHdW5pMUUwRQZFYnJldmUGRWNhcm9uB3VuaTFFQkUHdW5pMUVDNgd1bmkxRUMwB3VuaTFFQzIHdW5pMUVDNApFZG90YWNjZW50B3VuaTFFQjgHdW5pMUVCQQdFbWFjcm9uB0VvZ29uZWsHdW5pMUVCQwZHY2Fyb24LR2NpcmN1bWZsZXgHdW5pMDEyMgpHZG90YWNjZW50B3VuaTFFMjAESGJhcgd1bmkxRTJBC0hjaXJjdW1mbGV4B3VuaTFFMjQCSUoGSWJyZXZlB3VuaTAxQ0YHdW5pMUVDQQd1bmkxRUM4B0ltYWNyb24HSW9nb25lawZJdGlsZGULSmNpcmN1bWZsZXgHdW5pMDEzNgZMYWN1dGUGTGNhcm9uB3VuaTAxM0IETGRvdAd1bmkxRTM2B3VuaTFFMzgHdW5pMUUzQQd1bmkxRTQyBk5hY3V0ZQZOY2Fyb24HdW5pMDE0NQd1bmkxRTQ0B3VuaTFFNDYDRW5nB3VuaTFFNDgGT2JyZXZlB3VuaTAxRDEHdW5pMUVEMAd1bmkxRUQ4B3VuaTFFRDIHdW5pMUVENAd1bmkxRUQ2B3VuaTFFQ0MHdW5pMUVDRQVPaG9ybgd1bmkxRURBB3VuaTFFRTIHdW5pMUVEQwd1bmkxRURFB3VuaTFFRTANT2h1bmdhcnVtbGF1dAdPbWFjcm9uC09zbGFzaGFjdXRlBlJhY3V0ZQZSY2Fyb24HdW5pMDE1Ngd1bmkxRTVBB3VuaTFFNUMHdW5pMUU1RQZTYWN1dGULU2NpcmN1bWZsZXgHdW5pMDIxOAd1bmkxRTYwB3VuaTFFNjIHdW5pMUU5RQd1bmkwMThGBFRiYXIGVGNhcm9uB3VuaTAxNjIHdW5pMDIxQQd1bmkxRTZDB3VuaTFFNkUGVWJyZXZlB3VuaTAxRDMHdW5pMDFENwd1bmkwMUQ5B3VuaTAxREIHdW5pMDFENQd1bmkxRUU0B3VuaTFFRTYFVWhvcm4HdW5pMUVFOAd1bmkxRUYwB3VuaTFFRUEHdW5pMUVFQwd1bmkxRUVFDVVodW5nYXJ1bWxhdXQHVW1hY3JvbgdVb2dvbmVrBVVyaW5nBlV0aWxkZQZXYWN1dGULV2NpcmN1bWZsZXgJV2RpZXJlc2lzBldncmF2ZQtZY2lyY3VtZmxleAd1bmkxRThFB3VuaTFFRjQGWWdyYXZlB3VuaTFFRjYHdW5pMUVGOAZaYWN1dGUKWmRvdGFjY2VudAd1bmkxRTkyBlIuc3MwMQZhYnJldmUHdW5pMUVBRgd1bmkxRUI3B3VuaTFFQjEHdW5pMUVCMwd1bmkxRUI1B3VuaTAxQ0UHdW5pMUVBNQd1bmkxRUFEB3VuaTFFQTcHdW5pMUVBOQd1bmkxRUFCB3VuaTFFQTEHdW5pMUVBMwd1bmkwMjUxB2FtYWNyb24HYW9nb25lawphcmluZ2FjdXRlB2FlYWN1dGULY2NpcmN1bWZsZXgKY2RvdGFjY2VudAZkY2Fyb24HdW5pMUUwRAd1bmkxRTBGBmVicmV2ZQZlY2Fyb24HdW5pMUVCRgd1bmkxRUM3B3VuaTFFQzEHdW5pMUVDMwd1bmkxRUM1CmVkb3RhY2NlbnQHdW5pMUVCOQd1bmkxRUJCB2VtYWNyb24HZW9nb25lawd1bmkxRUJEB3VuaTAyNTkGZ2Nhcm9uC2djaXJjdW1mbGV4B3VuaTAxMjMKZ2RvdGFjY2VudAd1bmkxRTIxBGhiYXIHdW5pMUUyQgtoY2lyY3VtZmxleAd1bmkxRTI1BmlicmV2ZQd1bmkwMUQwB3VuaTFFQ0IHdW5pMUVDOQJpagdpbWFjcm9uB2lvZ29uZWsGaXRpbGRlB3VuaTAyMzcLamNpcmN1bWZsZXgHdW5pMDEzNwxrZ3JlZW5sYW5kaWMGbGFjdXRlBmxjYXJvbgd1bmkwMTNDBGxkb3QHdW5pMUUzNwd1bmkxRTM5B3VuaTFFM0IHdW5pMUU0MwZuYWN1dGULbmFwb3N0cm9waGUGbmNhcm9uB3VuaTAxNDYHdW5pMUU0NQd1bmkxRTQ3A2VuZwd1bmkxRTQ5Bm9icmV2ZQd1bmkwMUQyB3VuaTFFRDEHdW5pMUVEOQd1bmkxRUQzB3VuaTFFRDUHdW5pMUVENwd1bmkxRUNEB3VuaTFFQ0YFb2hvcm4HdW5pMUVEQgd1bmkxRUUzB3VuaTFFREQHdW5pMUVERgd1bmkxRUUxDW9odW5nYXJ1bWxhdXQHb21hY3Jvbgtvc2xhc2hhY3V0ZQZyYWN1dGUGcmNhcm9uB3VuaTAxNTcHdW5pMUU1Qgd1bmkxRTVEB3VuaTFFNUYGc2FjdXRlC3NjaXJjdW1mbGV4B3VuaTAyMTkHdW5pMUU2MQd1bmkxRTYzBHRiYXIGdGNhcm9uB3VuaTAxNjMHdW5pMDIxQgd1bmkxRTk3B3VuaTFFNkQHdW5pMUU2RgZ1YnJldmUHdW5pMDFENAd1bmkwMUQ4B3VuaTAxREEHdW5pMDFEQwd1bmkwMUQ2B3VuaTFFRTUHdW5pMUVFNwV1aG9ybgd1bmkxRUU5B3VuaTFFRjEHdW5pMUVFQgd1bmkxRUVEB3VuaTFFRUYNdWh1bmdhcnVtbGF1dAd1bWFjcm9uB3VvZ29uZWsFdXJpbmcGdXRpbGRlBndhY3V0ZQt3Y2lyY3VtZmxleAl3ZGllcmVzaXMGd2dyYXZlC3ljaXJjdW1mbGV4B3VuaTFFOEYHdW5pMUVGNQZ5Z3JhdmUHdW5pMUVGNwd1bmkxRUY5BnphY3V0ZQp6ZG90YWNjZW50B3VuaTFFOTMGZy5zczAxB3VuaTIwN0YHdW5pMDM5NAd1bmkwM0E5B3VuaTAzQkMHdW5pMEUwMQd1bmkwRTAyB3VuaTBFMDMHdW5pMEUwNAd1bmkwRTA1B3VuaTBFMDYHdW5pMEUwNwd1bmkwRTA4B3VuaTBFMDkHdW5pMEUwQQd1bmkwRTBCB3VuaTBFMEMLdW5pMEUyNDBFNDULdW5pMEUyNjBFNDUHdW5pMEUwRA95b1lpbmd0aGFpLmxlc3MHdW5pMEUwRRFkb0NoYWRhdGhhaS5zaG9ydAd1bmkwRTBGEXRvUGF0YWt0aGFpLnNob3J0B3VuaTBFMTAQdGhvVGhhbnRoYWkubGVzcwd1bmkwRTExB3VuaTBFMTIHdW5pMEUxMwd1bmkwRTE0B3VuaTBFMTUHdW5pMEUxNgd1bmkwRTE3B3VuaTBFMTgHdW5pMEUxOQd1bmkwRTFBB3VuaTBFMUIHdW5pMEUxQwd1bmkwRTFEB3VuaTBFMUUHdW5pMEUxRgd1bmkwRTIwB3VuaTBFMjEHdW5pMEUyMgd1bmkwRTIzB3VuaTBFMjQNdW5pMEUyNC5zaG9ydAd1bmkwRTI1B3VuaTBFMjYNdW5pMEUyNi5zaG9ydAd1bmkwRTI3B3VuaTBFMjgHdW5pMEUyOQd1bmkwRTJBB3VuaTBFMkIHdW5pMEUyQxFsb0NodWxhdGhhaS5zaG9ydAd1bmkwRTJEB3VuaTBFMkUHdW5pMEUzMAd1bmkwRTMyB3VuaTBFMzMHdW5pMEU0MAd1bmkwRTQxB3VuaTBFNDIHdW5pMEU0Mwd1bmkwRTQ0B3VuaTBFNDUHdW5pMjEwQQd1bmkyMDgwB3VuaTIwODEHdW5pMjA4Mgd1bmkyMDgzB3VuaTIwODQHdW5pMjA4NQd1bmkyMDg2B3VuaTIwODcHdW5pMjA4OAd1bmkyMDg5B3VuaTIwNzAHdW5pMDBCOQd1bmkwMEIyB3VuaTAwQjMHdW5pMjA3NAd1bmkyMDc1B3VuaTIwNzYHdW5pMjA3Nwd1bmkyMDc4B3VuaTIwNzkHdW5pMjE1Mwd1bmkyMTU0CW9uZWVpZ2h0aAx0aHJlZWVpZ2h0aHMLZml2ZWVpZ2h0aHMMc2V2ZW5laWdodGhzB3VuaTBFNTAHdW5pMEU1MQd1bmkwRTUyB3VuaTBFNTMHdW5pMEU1NAd1bmkwRTU1B3VuaTBFNTYHdW5pMEU1Nwd1bmkwRTU4B3VuaTBFNTkHdW5pMjA4RAd1bmkyMDhFB3VuaTIwN0QHdW5pMjA3RQd1bmkwMEFECmZpZ3VyZWRhc2gHdW5pMjAxNQd1bmkyMDEwB3VuaTBFNUEHdW5pMEU0Rgd1bmkwRTVCB3VuaTBFNDYHdW5pMEUyRgd1bmkyMDA3B3VuaTAwQTAHdW5pMEUzRgd1bmkyMEI1DWNvbG9ubW9uZXRhcnkEZG9uZwRFdXJvB3VuaTIwQjIEbGlyYQd1bmkyMEJBB3VuaTIwQTYGcGVzZXRhB3VuaTIwQjEHdW5pMjBCRAd1bmkyMEI5B3VuaTIyMTkHdW5pMjIxNQd1bmkyMjA2B3VuaTAwQjUHYXJyb3d1cAphcnJvd3JpZ2h0CWFycm93ZG93bglhcnJvd2xlZnQHdW5pMjVDNglmaWxsZWRib3gHdHJpYWd1cAd1bmkyNUI2B3RyaWFnZG4HdW5pMjVDMAd1bmkyNUIzB3VuaTI1QjcHdW5pMjVCRAd1bmkyNUMxB3VuaUY4RkYHdW5pMjExNwZtaW51dGUGc2Vjb25kB3VuaTIxMTMJZXN0aW1hdGVkB3VuaTIxMjAHdW5pMDJCQwd1bmkwMkJCB3VuaTAyQzkHdW5pMDJDQgd1bmkwMkJGB3VuaTAyQkUHdW5pMDJDQQd1bmkwMkNDB3VuaTAyQzgHdW5pMDMwOAd1bmkwMzA3CWdyYXZlY29tYglhY3V0ZWNvbWIHdW5pMDMwQgd1bmkwMzAyB3VuaTAzMEMHdW5pMDMwNgd1bmkwMzBBCXRpbGRlY29tYgd1bmkwMzA0DWhvb2thYm92ZWNvbWIHdW5pMDMxQgxkb3RiZWxvd2NvbWIHdW5pMDMyNAd1bmkwMzI2B3VuaTAzMjcHdW5pMDMyOAd1bmkwMzJFB3VuaTAzMzELYnJldmVfYWN1dGULYnJldmVfZ3JhdmUPYnJldmVfaG9va2Fib3ZlC2JyZXZlX3RpbGRlEGNpcmN1bWZsZXhfYWN1dGUQY2lyY3VtZmxleF9ncmF2ZRRjaXJjdW1mbGV4X2hvb2thYm92ZRBjaXJjdW1mbGV4X3RpbGRlDmRpZXJlc2lzX2FjdXRlDmRpZXJlc2lzX2Nhcm9uDmRpZXJlc2lzX2dyYXZlD2RpZXJlc2lzX21hY3Jvbgd1bmkwRTMxDnVuaTBFMzEubmFycm93B3VuaTBFNDgNdW5pMEU0OC5zbWFsbA51bmkwRTQ4Lm5hcnJvdwd1bmkwRTQ5DXVuaTBFNDkuc21hbGwOdW5pMEU0OS5uYXJyb3cHdW5pMEU0QQ11bmkwRTRBLnNtYWxsDnVuaTBFNEEubmFycm93B3VuaTBFNEINdW5pMEU0Qi5zbWFsbAd1bmkwRTRDDXVuaTBFNEMuc21hbGwOdW5pMEU0Qy5uYXJyb3cHdW5pMEU0Nw51bmkwRTQ3Lm5hcnJvdwd1bmkwRTRFB3VuaTBFMzQOdW5pMEUzNC5uYXJyb3cHdW5pMEUzNQ51bmkwRTM1Lm5hcnJvdwd1bmkwRTM2DnVuaTBFMzYubmFycm93B3VuaTBFMzcOdW5pMEUzNy5uYXJyb3cHdW5pMEU0RAt1bmkwRTREMEU0OAt1bmkwRTREMEU0OQt1bmkwRTREMEU0QQt1bmkwRTREMEU0Qgd1bmkwRTNBDXVuaTBFM0Euc21hbGwHdW5pMEUzOA11bmkwRTM4LnNtYWxsB3VuaTBFMzkNdW5pMEUzOS5zbWFsbA51bmkwRTRCLm5hcnJvdw51bmkwRTRELm5hcnJvdxJ1bmkwRTREMEU0OC5uYXJyb3cSdW5pMEU0RDBFNDkubmFycm93EnVuaTBFNEQwRTRBLm5hcnJvdxJ1bmkwRTREMEU0Qi5uYXJyb3cAAAABAAH//wAPAAAAAQAAAAA=";

function registerThaiFont(doc){
  doc.addFileToVFS('Sarabun-Regular.ttf', SARABUN_REGULAR_B64);
  doc.addFont('Sarabun-Regular.ttf', 'Sarabun', 'normal');
  doc.addFileToVFS('Sarabun-Bold.ttf', SARABUN_BOLD_B64);
  doc.addFont('Sarabun-Bold.ttf', 'Sarabun', 'bold');
  doc.setFont('Sarabun', 'normal');
}

function exportOrdersExcel(){
  const list = getFilteredOrders().map(computeOrder);
  if(list.length === 0){ alert('ไม่มีออเดอร์ในช่วงวันที่ที่เลือกค่ะ'); return; }

  const rows = [["เลขบิล","วันที่","ผู้รับ","ที่อยู่","แพลตฟอร์ม","รายการสินค้า","ส่วนลด","สุทธิ","Order Status","Invoice Status"]]
    .concat(list.sort((a,b)=>a.date.localeCompare(b.date)).map(o=>[
      o.invoiceNumber, o.date, o.customerName, o.customerAddress, o.platform||'-',
      itemsSummary(o.items), o.discount, o.net, o.orderStatus, o.invoiceStatus
    ]));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, "Orders");
  XLSX.writeFile(wb, `ArtisanCrab_Orders_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function exportPackingListPdf(){
  const list = getFilteredOrders().map(computeOrder);
  if(list.length === 0){ alert('ไม่มีออเดอร์ในช่วงวันที่ที่เลือกค่ะ'); return; }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  registerThaiFont(doc);

  const rangeLabel = (orderFilters.from || orderFilters.to)
    ? `${orderFilters.from || '...'} ถึง ${orderFilters.to || '...'}`
    : 'ทั้งหมด';

  doc.setFont('Sarabun', 'bold');
  doc.setFontSize(16);
  doc.text('Artisan Crab - Packing List', 14, 18);
  doc.setFont('Sarabun', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`ช่วงวันที่: ${rangeLabel}  |  พิมพ์เมื่อ: ${new Date().toLocaleDateString('th-TH')}  |  ทั้งหมด ${list.length} ออเดอร์`, 14, 25);
  doc.setTextColor(0);

  let y = 34;
  const pageHeight = doc.internal.pageSize.getHeight();

  list.sort((a,b)=> a.date.localeCompare(b.date)).forEach((o, idx)=>{
    const itemRows = o.items.map(it=> [it.productName, String(it.qty)]);
    const blockHeight = 22 + itemRows.length * 7 + 10;
    if(y + blockHeight > pageHeight - 15){
      doc.addPage();
      y = 20;
    }

    doc.setFont('Sarabun', 'bold');
    doc.setFontSize(11);
    doc.text(`#${idx+1}  ${o.date}  —  ${o.customerName}`, 14, y);
    y += 6;
    doc.setFont('Sarabun', 'normal');
    doc.setFontSize(9.5);
    doc.text(`ที่อยู่: ${o.customerAddress}`, 14, y);
    y += 5;
    doc.text(`Platform: ${o.platform || '-'}   |   สุทธิ: ${fmt(o.net)} บาท`, 14, y);
    y += 3;

    doc.autoTable({
      startY: y,
      head: [['สินค้า','จำนวน']],
      body: itemRows,
      theme: 'grid',
      styles: { font: 'Sarabun', fontSize: 9.5 },
      headStyles: { font: 'Sarabun', fontStyle: 'bold', fillColor: [251,117,98], textColor: 255 },
      margin: { left: 14, right: 14 },
      tableWidth: 120,
    });
    y = doc.lastAutoTable.finalY + 10;
  });

  doc.save(`ArtisanCrab_PackingList_${new Date().toISOString().slice(0,10)}.pdf`);
}

/* ============================================================
   ORDER STATUS / INVOICE STATUS BOARDS (Kanban, linked to orders)
   ============================================================ */
function renderOrderKanban(statusField, statusList, containerId){
  const container = document.getElementById(containerId);
  const colorMap = statusField === 'orderStatus' ? ORDER_STATUS_COLORS : INVOICE_STATUS_COLORS;

  container.innerHTML = statusList.map(status=>{
    const ordersInStatus = orders.filter(o=>o[statusField]===status).map(computeOrder);
    const color = colorMap[status] || '#999';
    return `<div class="kcol" data-status="${escapeHtml(status)}" data-field="${statusField}">
      <div class="kcol-head">
        <span class="kcol-dot" style="background:${color}"></span>
        <span>${escapeHtml(status)}</span>
        <span class="kcol-count">${ordersInStatus.length}</span>
      </div>
      <div class="kcol-body">
        ${ordersInStatus.length===0 ? '<div class="kcol-empty">ไม่มีออเดอร์</div>' : ordersInStatus.map(o=>`
          <div class="kcard" draggable="true" data-id="${o.id}">
            <div class="kcard-topic">${escapeHtml(o.invoiceNumber||'-')}</div>
            <div class="kcard-details">${escapeHtml(itemsSummary(o.items))}</div>
            <div class="kcard-foot">
              <span class="due-pill">${o.items.reduce((s,it)=>s+it.qty,0)} ชิ้น</span>
              <span style="font-weight:700;">฿${fmt(o.net)}</span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
  }).join('');

  container.querySelectorAll('.kcard').forEach(el=>{
    el.addEventListener('dragstart', e=>{
      e.dataTransfer.setData('text/plain', el.dataset.id);
      el.classList.add('dragging');
    });
    el.addEventListener('dragend', ()=> el.classList.remove('dragging'));
  });
  container.querySelectorAll('.kcol').forEach(col=>{
    col.addEventListener('dragover', e=>{ e.preventDefault(); col.classList.add('drag-over'); });
    col.addEventListener('dragleave', ()=> col.classList.remove('drag-over'));
    col.addEventListener('drop', e=>{
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      updateOrderStatusField(id, col.dataset.field, col.dataset.status);
    });
  });
}

/* ============================================================
   PRODUCT CATALOG (PIN-locked management page)
   ============================================================ */
const PRODUCT_STORAGE_KEY = 'artisancrab_products_v1';
// PIN used to access both the Product Management page and the Interface (Import/Export) page.
// This is now stored in Firestore (settings/security.appPin) instead of hardcoded, so it can be
// changed from the Firebase console without editing code. It's still a soft "don't peek" gate on
// top of real Firebase Auth login — not a substitute for it.
let APP_PIN = null;

async function loadAppPin(){
  try{
    const db = fsDb();
    const ref = doc(db, 'settings', 'security');
    const snap = await getDoc(ref);
    if(snap.exists() && snap.data().appPin){
      APP_PIN = String(snap.data().appPin);
    }else{
      // First run: seed a default PIN in Firestore so the app is usable immediately.
      // Change it any time in the Firestore console: settings/security.appPin
      APP_PIN = '544729';
      await setDoc(ref, { appPin: APP_PIN }, { merge: true });
    }
  }catch(err){
    logAppError('โหลด PIN จาก Firebase ไม่สำเร็จ ใช้ค่าเริ่มต้นแทนชั่วคราว', err);
    APP_PIN = '544729';
  }
}
window.addEventListener('app-authenticated', loadAppPin, { once:true });

let PRODUCTS = [];
let productEditingId = null;
let productImageData = null;

function productUid(){ return 'prod_' + Date.now() + '_' + Math.random().toString(36).slice(2,8); }

async function loadProducts(){
  try{
    const list = await fsLoadCollection(PRODUCT_STORAGE_KEY);
    list.forEach(p=>{ if(!p.tag) p.tag = 'In Stock'; });
    return list;
  }catch(e){
    logAppError('โหลดข้อมูลสินค้าจาก Firebase ไม่สำเร็จ', e);
    alert('โหลดข้อมูลสินค้าจาก Firebase ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วรีเฟรชหน้าใหม่นะคะ');
    return [];
  }
}
async function saveProducts(list){
  try{
    await fsSaveCollection(PRODUCT_STORAGE_KEY, list);
  }catch(e){
    logAppError('บันทึกข้อมูลสินค้าไม่สำเร็จ', e);
    alert('บันทึกข้อมูลไม่สำเร็จ (Firebase) ลองใหม่อีกครั้งนะคะ');
  }
}

let pinBuffers = { products: '', interface: '' };
let unlockedState = { products: false, interface: false };

function updatePinDots(key){
  document.querySelectorAll('#' + key + 'PinDots .pin-dot').forEach((dot, i)=>{
    dot.classList.toggle('filled', i < pinBuffers[key].length);
  });
}

function refreshGate(key, onUnlock){
  const locked = !unlockedState[key];
  document.getElementById(key + 'LockScreen').style.display = locked ? 'block' : 'none';
  document.getElementById(key + 'Content').style.display = locked ? 'none' : 'block';
  if(!locked && onUnlock) onUnlock();
  if(locked){
    pinBuffers[key] = '';
    updatePinDots(key);
    document.getElementById(key + 'PinError').style.display = 'none';
  }
}

function pressPinKey(key, digit, onUnlock){
  document.getElementById(key + 'PinError').style.display = 'none';
  if(digit === 'back'){
    pinBuffers[key] = pinBuffers[key].slice(0, -1);
  }else if(digit === 'clear'){
    pinBuffers[key] = '';
  }else if(pinBuffers[key].length < 6){
    pinBuffers[key] += digit;
  }
  updatePinDots(key);
  if(pinBuffers[key].length === 6){
    tryUnlock(key, onUnlock);
  }
}

function tryUnlock(key, onUnlock){
  if(APP_PIN === null){
    document.getElementById(key + 'PinError').textContent = 'กำลังโหลดข้อมูลระบบ กรุณารอสักครู่แล้วลองใหม่ค่ะ';
    document.getElementById(key + 'PinError').style.display = 'block';
    pinBuffers[key] = '';
    updatePinDots(key);
    return;
  }
  if(pinBuffers[key] === APP_PIN){
    unlockedState[key] = true;
    pinBuffers[key] = '';
    refreshGate(key, onUnlock);
  }else{
    document.getElementById(key + 'PinError').textContent = 'PIN ไม่ถูกต้องค่ะ ลองใหม่อีกครั้ง';
    document.getElementById(key + 'PinError').style.display = 'block';
    setTimeout(()=>{ pinBuffers[key] = ''; updatePinDots(key); }, 350);
  }
}

let pendingProductHighlightId = null;

function onProductsUnlock(){
  renderProductsTable();
  if(pendingProductHighlightId){
    const id = pendingProductHighlightId;
    pendingProductHighlightId = null;
    const p = PRODUCTS.find(x=>x.id===id);
    if(p) openProductModal(p);
  }
}
function refreshProductsGate(){ refreshGate('products', onProductsUnlock); }

function goToProductForStockAlert(productId){
  pendingProductHighlightId = productId;
  showPage('accounting');
  switchTab('products');
}

function orderCountForProduct(productId){
  return orders.filter(o=> o.items.some(it=>it.productId===productId)).length;
}

const PRODUCT_TAGS = ["In Stock","Pre-Order","Out of Stock"];
const PRODUCT_TAG_COLORS = { "In Stock":"#6B8F71", "Pre-Order":"#FDBD31", "Out of Stock":"#C6432E" };
const LOW_STOCK_THRESHOLD = 3;

function renderProductsTable(){
  const tbody = document.getElementById('productsTbody');
  const table = document.getElementById('productsTable');
  const empty = document.getElementById('productsEmpty');
  if(PRODUCTS.length === 0){
    tbody.innerHTML = '';
    table.style.display = 'none';
    empty.style.display = 'block';
    document.getElementById('productPagination').innerHTML = '';
    document.getElementById('productPaginationTop').innerHTML = '';
  }else{
    table.style.display = '';
    empty.style.display = 'none';
    const { items: pageItems, page, totalPages } = paginate(PRODUCTS, productPage);
    productPage = page;
    tbody.innerHTML = pageItems.map(p=>{
      const thumb = p.image
        ? `<img class="product-thumb" src="${p.image}" alt="">`
        : `<div class="product-thumb-placeholder">🏷️</div>`;
      const lowStock = p.stock <= 0;
      const tag = p.tag || 'In Stock';
      const tagColor = PRODUCT_TAG_COLORS[tag] || '#999';
      return `<tr data-id="${p.id}">
        <td>${thumb}</td>
        <td>${escapeHtml(p.sku)}</td>
        <td>${escapeHtml(p.name)}</td>
        <td class="num">${fmt(p.cost)}</td>
        <td class="num">${fmt(p.price)}</td>
        <td class="num ${lowStock?'stock-low':''}">${p.stock}</td>
        <td><span class="pill" style="background:${tagColor}">${escapeHtml(tag)}</span></td>
        <td class="num">${orderCountForProduct(p.id)}</td>
        <td style="white-space:nowrap;">
          <button class="btn-icon product-edit-btn" title="แก้ไข">✏️</button>
          <button class="btn-icon product-del-btn" title="ลบ">🗑️</button>
        </td>
      </tr>`;
    }).join('');
    renderPaginationControls(['productPaginationTop','productPagination'], page, totalPages, (p)=>{ productPage = p; renderProductsTable(); });
  }
}

function openProductModal(product){
  productEditingId = product ? product.id : null;
  productImageData = product ? (product.image || null) : null;
  document.getElementById('productModalTitle').textContent = product ? 'แก้ไขสินค้า' : 'เพิ่มสินค้า';
  document.getElementById('productId').value = product ? product.id : '';
  document.getElementById('productSku').value = product ? product.sku : '';
  document.getElementById('productName').value = product ? product.name : '';
  document.getElementById('productCost').value = product ? product.cost : 0;
  document.getElementById('productPrice').value = product ? product.price : 0;
  document.getElementById('productStock').value = product ? product.stock : 0;
  document.getElementById('productTag').value = product ? (product.tag || 'In Stock') : 'In Stock';

  const previewWrap = document.getElementById('productImagePreviewWrap');
  const previewImg = document.getElementById('productImagePreview');
  if(productImageData){
    previewImg.src = productImageData;
    previewWrap.style.display = 'block';
  }else{
    previewWrap.style.display = 'none';
  }
  document.getElementById('productImageInput').value = '';

  document.getElementById('productModalOverlay').classList.add('show');
}
function closeProductModal(){
  document.getElementById('productModalOverlay').classList.remove('show');
}

async function saveProductModal(){
  const sku = document.getElementById('productSku').value.trim();
  const name = document.getElementById('productName').value.trim();
  const cost = parseFloat(document.getElementById('productCost').value) || 0;
  const price = parseFloat(document.getElementById('productPrice').value) || 0;
  const stock = parseInt(document.getElementById('productStock').value) || 0;
  const tag = document.getElementById('productTag').value;

  if(!sku){ alert('กรุณากรอกรหัสสินค้า'); return; }
  if(!name){ alert('กรุณากรอกชื่อสินค้า'); return; }

  const id = productEditingId || productUid();
  const productData = { id, sku, name, cost, price, stock, tag, image: productImageData || null };

  if(productEditingId){
    PRODUCTS = PRODUCTS.map(p=> p.id === id ? productData : p);
  }else{
    PRODUCTS.push(productData);
  }
  await saveProducts(PRODUCTS);
  closeProductModal();
  renderProductsTable();
  renderStockAlerts();
  updateNotificationBadge();
}

async function deleteProduct(id){
  if(!confirm('ลบสินค้านี้ใช่ไหมคะ? (ออเดอร์เก่าที่เคยขายสินค้านี้จะยังเก็บชื่อ/ราคาไว้ตามเดิม)')) return;
  PRODUCTS = PRODUCTS.filter(p=>p.id!==id);
  await saveProducts(PRODUCTS);
  renderProductsTable();
  renderStockAlerts();
  updateNotificationBadge();
}

document.addEventListener('DOMContentLoaded', async ()=>{
  await authReadyPromise;
  PRODUCTS = await loadProducts();
  renderStockAlerts();
  updateNotificationBadge();

  document.querySelectorAll('#productsPinKeypad .pin-key').forEach(btn=>{
    btn.addEventListener('click', ()=> pressPinKey('products', btn.dataset.key, onProductsUnlock));
  });
  document.querySelectorAll('#interfacePinKeypad .pin-key').forEach(btn=>{
    btn.addEventListener('click', ()=> pressPinKey('interface', btn.dataset.key, null));
  });
  document.getElementById('nav-interface').addEventListener('click', ()=> showPage('interface'));
  document.getElementById('nav-jigsawdiary').addEventListener('click', ()=> showJigsawPage('jigsawdiary'));
  document.getElementById('nav-jigsawnotes').addEventListener('click', ()=> showJigsawPage('jigsawnotes'));
  document.getElementById('nav-freelanceproject').addEventListener('click', ()=> showFreelancePage('freelanceproject'));
  document.getElementById('nav-freelancenote').addEventListener('click', ()=> showFreelancePage('freelancenote'));
  document.getElementById('nav-freelancebilling').addEventListener('click', ()=> showFreelancePage('freelancebilling'));

  document.getElementById('btnAddProduct').addEventListener('click', ()=> openProductModal(null));
  document.getElementById('productModalClose').addEventListener('click', closeProductModal);
  document.getElementById('productBtnCancel').addEventListener('click', closeProductModal);
  document.getElementById('productBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveProductModal));
  document.getElementById('productModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='productModalOverlay') closeProductModal(); });

  document.getElementById('productsTbody').addEventListener('click', (e)=>{
    const tr = e.target.closest('tr');
    if(!tr) return;
    const id = tr.dataset.id;
    if(e.target.classList.contains('product-edit-btn')){
      const p = PRODUCTS.find(x=>x.id===id);
      openProductModal(p);
    }else if(e.target.classList.contains('product-del-btn')){
      deleteProduct(id);
    }
  });

  document.getElementById('productImageInput').addEventListener('change', (e)=>{
    const file = e.target.files[0];
    if(!file) return;
    const reader = new FileReader();
    reader.onload = ()=>{
      productImageData = reader.result;
      document.getElementById('productImagePreview').src = productImageData;
      document.getElementById('productImagePreviewWrap').style.display = 'block';
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('productImageRemove').addEventListener('click', ()=>{
    productImageData = null;
    document.getElementById('productImageInput').value = '';
    document.getElementById('productImagePreviewWrap').style.display = 'none';
  });
});

document.addEventListener('DOMContentLoaded', async ()=>{
  await authReadyPromise;
  orders = await loadOrders();
  initOrderFilterListeners();

  document.getElementById('btnAddOrder').addEventListener('click', ()=> openOrderModal(null));
  document.getElementById('btnAddOrderItem').addEventListener('click', ()=> addItemRow(null));
  document.getElementById('orderModalClose').addEventListener('click', closeOrderModal);
  document.getElementById('orderBtnCancel').addEventListener('click', closeOrderModal);
  document.getElementById('orderBtnSave').addEventListener('click', (e)=> withButtonLoading(e.target, 'กำลังบันทึก...', saveOrderModal));
  document.getElementById('orderModalOverlay').addEventListener('click', (e)=>{ if(e.target.id==='orderModalOverlay') closeOrderModal(); });
  document.getElementById('orderDiscount').addEventListener('input', recalcOrderPreview);
  document.getElementById('orderDate').addEventListener('change', updateOrderInvoicePreview);
  document.getElementById('btnExportPackingPdf').addEventListener('click', exportPackingListPdf);
  document.getElementById('btnExportOrdersExcel').addEventListener('click', exportOrdersExcel);

  document.getElementById('ordersTbody').addEventListener('click', (e)=>{
    const tr = e.target.closest('tr');
    if(!tr) return;
    const id = tr.dataset.id;
    if(e.target.classList.contains('order-edit-btn')){
      const order = orders.find(x=>x.id===id);
      openOrderModal(order);
    }else if(e.target.classList.contains('order-del-btn')){
      deleteOrder(id);
    }
  });
});

/* ============================================================
   INTERFACE PAGE — Export / Import / Template (PIN-locked)
   ============================================================ */
const SHEET_NAMES = {
  expense: 'รายจ่าย',
  order: 'รายรับ-ออกบิล',
  product: 'จัดการสินค้า',
  content: 'Content Planner',
  workflow: 'Workflow'
};
const EXPENSE_HEADERS = ["ID","วันที่","รายการ","Tag","ต้นทุนต่อชิ้น","จำนวน","ค่าส่ง","ส่วนลด","ร้าน/ที่ซื้อ","Note"];
const ORDER_HEADERS = ["เลขบิล","วันที่","ชื่อผู้รับ","ที่อยู่","Platform","รายการสินค้า (SKU:จำนวน:ราคา;...)","ส่วนลดรวม","Order Status","Invoice Status","Tag","Note"];
const PRODUCT_HEADERS = ["รหัสสินค้า","ชื่อสินค้า","ต้นทุน","ราคาขาย","จำนวนใน Stock","Tag"];
function getCardHeaders(board){
  return ["Card ID","Topic","Details","Status", ...getDueDateEligibleStatuses(board).map(s=>s+" Due Date")];
}

function encodeOrderItems(items){
  return items.map(it=>{
    const p = PRODUCTS.find(x=>x.id===it.productId);
    const sku = p ? p.sku : '';
    return `${sku}:${it.qty}:${it.price}`;
  }).join(';');
}
function decodeOrderItemsString(str, warnings, rowLabel){
  if(!str) return [];
  const parts = String(str).split(';').map(s=>s.trim()).filter(Boolean);
  const items = [];
  parts.forEach(p=>{
    const bits = p.split(':');
    if(bits.length < 2){
      warnings.push(`${rowLabel}: รูปแบบรายการสินค้า "${p}" ไม่ถูกต้อง (ต้องเป็น SKU:จำนวน:ราคา) ข้ามรายการนี้`);
      return;
    }
    const sku = bits[0].trim();
    const qty = parseFloat(bits[1]);
    const price = parseFloat(bits[2]);
    const product = PRODUCTS.find(x=> x.sku === sku);
    if(!product){
      warnings.push(`${rowLabel}: ไม่พบสินค้ารหัส "${sku}" ในระบบ ข้ามรายการนี้`);
      return;
    }
    if(isNaN(qty) || qty <= 0){
      warnings.push(`${rowLabel}: จำนวนของสินค้า "${sku}" ไม่ถูกต้อง ข้ามรายการนี้`);
      return;
    }
    items.push({ id: itemUid(), productId: product.id, productName: product.name, qty, price: isNaN(price) ? product.price : price });
  });
  return items;
}

function exportAllDataExcel(){
  const wb = XLSX.utils.book_new();

  const expenseRows = [EXPENSE_HEADERS].concat(expenses.map(e=>[
    e.expenseId, e.date, e.details, e.tag, e.costPerPiece, e.amount, e.shippingFee, e.discount, e.purchaseFrom||'', e.note||''
  ]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expenseRows), SHEET_NAMES.expense);

  const orderRows = [ORDER_HEADERS].concat(orders.map(o=>[
    o.invoiceNumber, o.date, o.customerName, o.customerAddress, o.platform||'', encodeOrderItems(o.items),
    o.discount, o.orderStatus, o.invoiceStatus, o.tag, o.note||''
  ]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(orderRows), SHEET_NAMES.order);

  const productRows = [PRODUCT_HEADERS].concat(PRODUCTS.map(p=>[p.sku, p.name, p.cost, p.price, p.stock, p.tag || 'In Stock']));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(productRows), SHEET_NAMES.product);

  const contentHeaders = getCardHeaders(BOARDS.content);
  const contentEligible = getDueDateEligibleStatuses(BOARDS.content);
  const contentRows = [contentHeaders].concat(BOARDS.content.cards.map(c=>[
    c.id, c.topic, c.details, c.status, ...contentEligible.map(s=> (c.dueDates && c.dueDates[s]) || '')
  ]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(contentRows), SHEET_NAMES.content);

  const workflowHeaders = getCardHeaders(BOARDS.workflow);
  const workflowEligible = getDueDateEligibleStatuses(BOARDS.workflow);
  const workflowRows = [workflowHeaders].concat(BOARDS.workflow.cards.map(c=>[
    c.id, c.topic, c.details, c.status, ...workflowEligible.map(s=> (c.dueDates && c.dueDates[s]) || '')
  ]));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(workflowRows), SHEET_NAMES.workflow);

  XLSX.writeFile(wb, `ArtisanCrab_FullExport_${new Date().toISOString().slice(0,10)}.xlsx`);
}

function downloadImportTemplate(){
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([EXPENSE_HEADERS]), SHEET_NAMES.expense);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([ORDER_HEADERS]), SHEET_NAMES.order);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([PRODUCT_HEADERS]), SHEET_NAMES.product);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([getCardHeaders(BOARDS.content)]), SHEET_NAMES.content);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([getCardHeaders(BOARDS.workflow)]), SHEET_NAMES.workflow);
  XLSX.writeFile(wb, 'ArtisanCrab_Import_Template.xlsx');
}

function excelDateToIso(raw){
  if(raw === '' || raw === null || raw === undefined) return '';
  if(typeof raw === 'number'){
    const d = XLSX.SSF.parse_date_code(raw);
    if(!d) return '';
    return `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;
  }
  return String(raw).trim();
}

function processExpenseSheet(wb, mode){
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[SHEET_NAMES.expense], { defval:'' });
  const result = { title: SHEET_NAMES.expense, added:0, updated:0, deleted:0, warnings:[] };

  rows.forEach((row, idx)=>{
    const rowLabel = `แถวที่ ${idx+2}`;
    const id = String(row['ID']||'').trim();

    if(mode === 'delete'){
      if(!id){ result.warnings.push(`${rowLabel}: ไม่มี ID ให้ลบ ข้ามแถวนี้`); return; }
      const before = expenses.length;
      expenses = expenses.filter(e=> e.expenseId !== id);
      if(expenses.length === before) result.warnings.push(`${rowLabel}: ไม่พบ ID "${id}" ในระบบ ข้ามการลบ`);
      else result.deleted++;
      return;
    }

    const date = excelDateToIso(row['วันที่']);
    const details = String(row['รายการ']||'').trim();
    const tag = String(row['Tag']||'').trim();

    if(!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)){ result.warnings.push(`${rowLabel}: วันที่ไม่ถูกต้องหรือว่างเปล่า (ต้องเป็น YYYY-MM-DD) ข้ามแถวนี้`); return; }
    if(!details){ result.warnings.push(`${rowLabel}: ไม่มีรายการ ข้ามแถวนี้`); return; }
    if(!TAGS.includes(tag)){ result.warnings.push(`${rowLabel}: Tag "${tag}" ไม่ถูกต้อง (ต้องเป็นหนึ่งใน ${TAGS.join(', ')}) ข้ามแถวนี้`); return; }

    const costPerPiece = parseFloat(row['ต้นทุนต่อชิ้น']);
    const amount = parseFloat(row['จำนวน']);
    const shippingFee = parseFloat(row['ค่าส่ง']) || 0;
    const discount = -Math.abs(parseFloat(row['ส่วนลด']) || 0);
    const purchaseFrom = String(row['ร้าน/ที่ซื้อ']||'').trim();
    const note = String(row['Note']||'').trim();

    if(isNaN(costPerPiece) || costPerPiece < 0){ result.warnings.push(`${rowLabel}: ต้นทุนต่อชิ้นไม่ใช่ตัวเลขที่ถูกต้อง ข้ามแถวนี้`); return; }
    if(isNaN(amount) || amount <= 0){ result.warnings.push(`${rowLabel}: จำนวนไม่ใช่ตัวเลขที่ถูกต้อง ข้ามแถวนี้`); return; }

    const existing = id ? expenses.find(e=> e.expenseId === id) : null;
    if(existing){
      const updatedRow = computeRow({ ...existing, date, details, tag, costPerPiece, amount, shippingFee, discount, purchaseFrom, note });
      Object.assign(existing, updatedRow);
      result.updated++;
    }else{
      const expenseId = id || generateExpenseId(date, tag, null);
      const newRow = computeRow({ id: uid(), expenseId, date, details, tag, costPerPiece, amount, shippingFee, discount, purchaseFrom, note });
      expenses.push(newRow);
      result.added++;
    }
  });

  return result;
}

function processOrderSheet(wb, mode){
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[SHEET_NAMES.order], { defval:'' });
  const result = { title: SHEET_NAMES.order, added:0, updated:0, deleted:0, warnings:[] };

  rows.forEach((row, idx)=>{
    const rowLabel = `แถวที่ ${idx+2}`;
    const invoiceNumber = String(row['เลขบิล']||'').trim();

    if(mode === 'delete'){
      if(!invoiceNumber){ result.warnings.push(`${rowLabel}: ไม่มีเลขบิลให้ลบ ข้ามแถวนี้`); return; }
      const before = orders.length;
      orders = orders.filter(o=> o.invoiceNumber !== invoiceNumber);
      if(orders.length === before) result.warnings.push(`${rowLabel}: ไม่พบเลขบิล "${invoiceNumber}" ในระบบ ข้ามการลบ`);
      else result.deleted++;
      return;
    }

    const date = excelDateToIso(row['วันที่']);
    const customerName = String(row['ชื่อผู้รับ']||'').trim();
    const customerAddress = String(row['ที่อยู่']||'').trim();
    if(!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)){ result.warnings.push(`${rowLabel}: วันที่ไม่ถูกต้องหรือว่างเปล่า ข้ามแถวนี้`); return; }
    if(!customerName){ result.warnings.push(`${rowLabel}: ไม่มีชื่อผู้รับ ข้ามแถวนี้`); return; }
    if(!customerAddress){ result.warnings.push(`${rowLabel}: ไม่มีที่อยู่ ข้ามแถวนี้`); return; }

    const platform = String(row['Platform']||'').trim();
    const itemsStr = String(row['รายการสินค้า (SKU:จำนวน:ราคา;...)'] ?? '').trim();
    const discount = -Math.abs(parseFloat(row['ส่วนลดรวม']) || 0);
    let orderStatus = String(row['Order Status']||'').trim();
    let invoiceStatus = String(row['Invoice Status']||'').trim();
    let tag = String(row['Tag']||'').trim();
    const note = String(row['Note']||'').trim();

    if(!ORDER_STATUSES.includes(orderStatus)){
      if(orderStatus) result.warnings.push(`${rowLabel}: Order Status "${orderStatus}" ไม่ถูกต้อง ใช้ค่าเริ่มต้นแทน`);
      orderStatus = ORDER_STATUSES[0];
    }
    if(!INVOICE_STATUSES.includes(invoiceStatus)){
      if(invoiceStatus) result.warnings.push(`${rowLabel}: Invoice Status "${invoiceStatus}" ไม่ถูกต้อง ใช้ค่าเริ่มต้นแทน`);
      invoiceStatus = INVOICE_STATUSES[0];
    }
    if(!ORDER_TAGS.includes(tag)){
      if(tag) result.warnings.push(`${rowLabel}: Tag "${tag}" ไม่ถูกต้อง ใช้ค่าเริ่มต้นแทน`);
      tag = ORDER_TAGS[0];
    }

    const items = decodeOrderItemsString(itemsStr, result.warnings, rowLabel);
    if(items.length === 0){ result.warnings.push(`${rowLabel}: ไม่มีรายการสินค้าที่ถูกต้องเลย ข้ามทั้งออเดอร์นี้`); return; }

    const existing = invoiceNumber ? orders.find(o=> o.invoiceNumber === invoiceNumber) : null;
    if(existing){
      existing.date = date; existing.platform = platform; existing.customerName = customerName;
      existing.customerAddress = customerAddress; existing.discount = discount; existing.note = note;
      existing.items = items; existing.orderStatus = orderStatus; existing.invoiceStatus = invoiceStatus; existing.tag = tag;
      result.updated++;
    }else{
      orders.push({
        id: orderUid(), invoiceNumber: invoiceNumber || generateInvoiceNumber(date, null),
        date, platform, customerName, customerAddress, discount, note, items, orderStatus, invoiceStatus, tag
      });
      result.added++;
    }
  });

  return result;
}

function processProductSheet(wb, mode){
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[SHEET_NAMES.product], { defval:'' });
  const result = { title: SHEET_NAMES.product, added:0, updated:0, deleted:0, warnings:[] };

  rows.forEach((row, idx)=>{
    const rowLabel = `แถวที่ ${idx+2}`;
    const sku = String(row['รหัสสินค้า']||'').trim();

    if(mode === 'delete'){
      if(!sku){ result.warnings.push(`${rowLabel}: ไม่มีรหัสสินค้าให้ลบ ข้ามแถวนี้`); return; }
      const before = PRODUCTS.length;
      PRODUCTS = PRODUCTS.filter(p=> p.sku !== sku);
      if(PRODUCTS.length === before) result.warnings.push(`${rowLabel}: ไม่พบสินค้ารหัส "${sku}" ในระบบ ข้ามการลบ`);
      else result.deleted++;
      return;
    }

    const name = String(row['ชื่อสินค้า']||'').trim();
    if(!sku){ result.warnings.push(`${rowLabel}: ไม่มีรหัสสินค้า ข้ามแถวนี้`); return; }
    if(!name){ result.warnings.push(`${rowLabel}: ไม่มีชื่อสินค้า ข้ามแถวนี้`); return; }

    const cost = parseFloat(row['ต้นทุน']) || 0;
    const price = parseFloat(row['ราคาขาย']) || 0;
    const stock = parseInt(row['จำนวนใน Stock']) || 0;
    let tag = String(row['Tag']||'').trim();
    if(!PRODUCT_TAGS.includes(tag)){
      if(tag) result.warnings.push(`${rowLabel}: Tag "${tag}" ไม่ถูกต้อง ใช้ "In Stock" แทน`);
      tag = 'In Stock';
    }

    const existing = PRODUCTS.find(p=> p.sku === sku);
    if(existing){
      existing.name = name; existing.cost = cost; existing.price = price; existing.stock = stock; existing.tag = tag;
      result.updated++;
    }else{
      PRODUCTS.push({ id: productUid(), sku, name, cost, price, stock, tag, image: null });
      result.added++;
    }
  });

  return result;
}

function processCardSheet(wb, mode, boardKey){
  const board = BOARDS[boardKey];
  const sheetName = SHEET_NAMES[boardKey];
  const eligible = getDueDateEligibleStatuses(board);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval:'' });
  const result = { title: sheetName, added:0, updated:0, deleted:0, warnings:[] };

  rows.forEach((row, idx)=>{
    const rowLabel = `แถวที่ ${idx+2}`;
    const cardId = String(row['Card ID']||'').trim();

    if(mode === 'delete'){
      if(!cardId){ result.warnings.push(`${rowLabel}: ไม่มี Card ID ให้ลบ ข้ามแถวนี้`); return; }
      const before = board.cards.length;
      board.cards = board.cards.filter(c=> c.id !== cardId);
      if(board.cards.length === before) result.warnings.push(`${rowLabel}: ไม่พบ Card ID "${cardId}" ในระบบ ข้ามการลบ`);
      else result.deleted++;
      return;
    }

    const topic = String(row['Topic']||'').trim();
    const details = String(row['Details']||'').trim();
    let status = String(row['Status']||'').trim();

    if(!topic){ result.warnings.push(`${rowLabel}: ไม่มี Topic ข้ามแถวนี้`); return; }
    if(!details){ result.warnings.push(`${rowLabel}: ไม่มี Details ข้ามแถวนี้`); return; }
    if(!board.statuses.includes(status)){
      if(status) result.warnings.push(`${rowLabel}: Status "${status}" ไม่ถูกต้องสำหรับ ${sheetName} ใช้ "${board.statuses[0]}" แทน`);
      status = board.statuses[0];
    }

    const dueDates = {};
    eligible.forEach(s=>{
      let d = excelDateToIso(row[s + ' Due Date']);
      if(d && !/^\d{4}-\d{2}-\d{2}$/.test(d)){
        result.warnings.push(`${rowLabel}: รูปแบบ "${s} Due Date" ("${d}") ไม่ถูกต้อง ข้ามค่านี้`);
        d = '';
      }
      if(d) dueDates[s] = d;
    });
    if(!dueDates[board.completeStatus]){
      result.warnings.push(`${rowLabel}: ไม่มี "${board.completeStatus} Due Date" (บังคับกรอก) ข้ามแถวนี้`);
      return;
    }

    const existing = cardId ? board.cards.find(c=> c.id === cardId) : null;
    if(existing){
      existing.topic = topic; existing.details = details; existing.status = status; existing.dueDates = dueDates;
      result.updated++;
    }else{
      board.cards.push({ id: cardId || cardUid(), topic, details, status, dueDates, image: null });
      result.added++;
    }
  });

  return result;
}

function renderImportSection(sec){
  let html = `<div class="log-section"><h4>${escapeHtml(sec.title)}</h4>`;
  html += `<div class="log-ok">✅ เพิ่มใหม่: ${sec.added} &nbsp;|&nbsp; อัปเดต: ${sec.updated} &nbsp;|&nbsp; ลบ: ${sec.deleted}</div>`;
  if(sec.warnings.length){
    html += `<div class="log-warn">⚠️ คำเตือน (${sec.warnings.length} รายการ):<ul>${sec.warnings.map(w=>`<li>${escapeHtml(w)}</li>`).join('')}</ul></div>`;
  }
  html += `</div>`;
  return html;
}
function showImportLog(htmlSections){
  const el = document.getElementById('importResultsLog');
  el.style.display = 'block';
  el.innerHTML = htmlSections.join('');
}

function handleImportFile(){
  const fileInput = document.getElementById('importFileInput');
  const mode = document.getElementById('importMode').value;
  const file = fileInput.files[0];

  if(!file){
    showImportLog(['<div class="log-error">กรุณาเลือกไฟล์ก่อนค่ะ</div>']);
    return;
  }

  const reader = new FileReader();
  reader.onload = async (e)=>{
    let wb;
    try{
      const data = new Uint8Array(e.target.result);
      wb = XLSX.read(data, { type:'array' });
    }catch(err){
      showImportLog([`<div class="log-error">ไม่สามารถอ่านไฟล์นี้ได้ ตรวจสอบว่าเป็นไฟล์ .xlsx, .xls หรือ .csv ที่ถูกต้อง (${escapeHtml(err.message||'')})</div>`]);
      return;
    }

    const knownSheets = Object.values(SHEET_NAMES);
    const foundSheets = wb.SheetNames.filter(n=> knownSheets.includes(n));
    if(foundSheets.length === 0){
      showImportLog([`<div class="log-error">ไม่พบ Sheet ที่ระบบรู้จักในไฟล์นี้เลย ไฟล์ต้องมีชื่อ Sheet ตรงกับ Template อย่างน้อย 1 Sheet: ${knownSheets.join(', ')}</div>`]);
      return;
    }

    let hadAnyIssue = false;
    const sections = [];
    try{
      if(wb.SheetNames.includes(SHEET_NAMES.expense)) sections.push(processExpenseSheet(wb, mode));
      if(wb.SheetNames.includes(SHEET_NAMES.order)) sections.push(processOrderSheet(wb, mode));
      if(wb.SheetNames.includes(SHEET_NAMES.product)) sections.push(processProductSheet(wb, mode));
      if(wb.SheetNames.includes(SHEET_NAMES.content)) sections.push(processCardSheet(wb, mode, 'content'));
      if(wb.SheetNames.includes(SHEET_NAMES.workflow)) sections.push(processCardSheet(wb, mode, 'workflow'));
    }catch(err){
      showImportLog([`<div class="log-error">เกิดข้อผิดพลาดที่ไม่คาดคิดระหว่างประมวลผลไฟล์: ${escapeHtml(err.message||String(err))} — กรุณาตรวจสอบไฟล์อีกครั้ง (ข้อมูลที่ประมวลผลไปแล้วก่อนเกิด error จะยังถูกบันทึกไว้)</div>`]);
      hadAnyIssue = true;
    }

    await saveExpenses(expenses);
    await saveOrders(orders);
    await saveProducts(PRODUCTS);
    await saveBoardCards(BOARDS.content);
    await saveBoardCards(BOARDS.workflow);

    renderExpenseTable(); populateSummaryMonths(); renderSummary();
    renderOrdersTable();
    renderProductsTable();
    renderStockAlerts();
    refreshBoard(BOARDS.content);
    refreshBoard(BOARDS.workflow);
    updateNotificationBadge();

    if(!hadAnyIssue){
      showImportLog(sections.map(renderImportSection));
    }
    fileInput.value = '';
  };
  reader.onerror = ()=>{
    showImportLog(['<div class="log-error">เกิดข้อผิดพลาดขณะอ่านไฟล์ ลองใหม่อีกครั้งนะคะ</div>']);
  };
  reader.readAsArrayBuffer(file);
}

document.addEventListener('DOMContentLoaded', ()=>{
  document.getElementById('btnExportAllData').addEventListener('click', exportAllDataExcel);
  document.getElementById('btnDownloadTemplate').addEventListener('click', downloadImportTemplate);
  document.getElementById('btnRunImport').addEventListener('click', handleImportFile);
});
