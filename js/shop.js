// ============================================================
// Public storefront logic. This page does NOT use Firebase Auth —
// it only reads the products collection, which Firestore Security
// Rules must allow to be read without login (see README). Nothing
// here can write to Firestore.
// ============================================================
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const PRODUCT_STORAGE_KEY = 'artisancrab_products_v1';
const PRODUCT_TAG_COLORS = { "In Stock": "#6B8F71", "Pre-Order": "#FDBD31", "Out of Stock": "#C6432E" };

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
function fmt(n){
  n = Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  return n.toLocaleString('en-US', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
}

async function loadShopProducts(){
  const grid = document.getElementById('shopProductGrid');
  const empty = document.getElementById('shopEmpty');
  const loading = document.getElementById('shopLoading');

  try{
    const snap = await getDocs(collection(window.firebaseDb, PRODUCT_STORAGE_KEY));
    const products = snap.docs.map(d => d.data());
    loading.style.display = 'none';

    if(products.length === 0){
      empty.style.display = 'block';
      return;
    }

    grid.innerHTML = products.map(p=>{
      const tag = p.tag || 'In Stock';
      const showBadge = tag !== 'In Stock';
      const tagColor = PRODUCT_TAG_COLORS[tag] || '#999';
      const img = p.image
        ? `<img src="${p.image}" alt="${escapeHtml(p.name)}">`
        : `<div class="shop-card-noimg">🦀</div>`;
      return `
        <div class="shop-card">
          <div class="shop-card-img-wrap">
            ${img}
            ${showBadge ? `<span class="shop-card-badge" style="background:${tagColor}">${escapeHtml(tag)}</span>` : ''}
          </div>
          <div class="shop-card-body">
            <div class="shop-card-name">${escapeHtml(p.name)}</div>
            <div class="shop-card-price">฿${fmt(p.price)}</div>
          </div>
        </div>
      `;
    }).join('');
  }catch(err){
    console.error('โหลดสินค้าไม่สำเร็จ', err);
    loading.style.display = 'none';
    empty.textContent = 'โหลดสินค้าไม่สำเร็จ ลองรีเฟรชหน้าใหม่อีกครั้งนะคะ';
    empty.style.display = 'block';
  }
}

if(window.firebaseDb){
  loadShopProducts();
}else{
  window.addEventListener('firebase-ready', loadShopProducts, { once: true });
}