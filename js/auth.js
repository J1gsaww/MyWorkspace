// ============================================================
// Auth gate: shows Login screen or the main app depending on
// Firebase Auth state. Fires a 'app-authenticated' event on
// window once a user is signed in, so js/app.js (classic script)
// can react to it (e.g. to load the PIN from Firestore).
// ============================================================
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";

function mapAuthError(code){
  const map = {
    'auth/invalid-email': 'อีเมลไม่ถูกต้องค่ะ',
    'auth/user-not-found': 'ไม่พบผู้ใช้นี้ในระบบค่ะ',
    'auth/wrong-password': 'รหัสผ่านไม่ถูกต้องค่ะ',
    'auth/invalid-credential': 'อีเมลหรือรหัสผ่านไม่ถูกต้องค่ะ',
    'auth/too-many-requests': 'ลองผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่ค่ะ',
    'auth/network-request-failed': 'เชื่อมต่อเครือข่ายไม่ได้ ตรวจสอบอินเทอร์เน็ตค่ะ',
    'auth/user-disabled': 'บัญชีนี้ถูกระงับการใช้งานค่ะ'
  };
  return map[code] || `เข้าสู่ระบบไม่สำเร็จ (${code || 'unknown error'})`;
}

function initAuthUI(){
  const auth = window.firebaseAuth;
  const loginScreen = document.getElementById('loginScreen');
  const townHallScreen = document.getElementById('townHallScreen');
  const appRoot = document.getElementById('appRoot');
  const jigsawRoot = document.getElementById('jigsawRoot');
  const freelanceRoot = document.getElementById('freelanceRoot');
  const loginForm = document.getElementById('loginForm');
  const loginEmail = document.getElementById('loginEmail');
  const loginPassword = document.getElementById('loginPassword');
  const loginError = document.getElementById('loginError');
  const loginBtn = document.getElementById('loginSubmitBtn');
  const loggedInAs = document.getElementById('loggedInAs');
  const jigsawLoggedInAs = document.getElementById('jigsawLoggedInAs');
  const freelanceLoggedInAs = document.getElementById('freelanceLoggedInAs');
  const townHallLogoutBtn = document.getElementById('townHallLogoutBtn');
  const townHallArtisanCrabBtn = document.getElementById('townhall-artisancrab-btn');
  const townHallJigsawBtn = document.getElementById('townhall-jigsaw-btn');
  const townHallFreelanceBtn = document.getElementById('townhall-freelance-btn');
  const backToTownHallBtn = document.getElementById('btnBackToTownHall');
  const backToTownHallJigsawBtn = document.getElementById('btnBackToTownHallJigsaw');
  const backToTownHallFreelanceBtn = document.getElementById('btnBackToTownHallFreelance');

  onAuthStateChanged(auth, (user) => {
    if(user){
      loginScreen.style.display = 'none';
      townHallScreen.style.display = 'flex';
      appRoot.style.display = 'none';
      jigsawRoot.style.display = 'none';
      freelanceRoot.style.display = 'none';
      document.body.classList.remove('jigsaw-theme','freelance-theme');
      if(loggedInAs) loggedInAs.textContent = user.email || '';
      if(jigsawLoggedInAs) jigsawLoggedInAs.textContent = user.email || '';
      if(freelanceLoggedInAs) freelanceLoggedInAs.textContent = user.email || '';
      window.currentUser = user;
      window.dispatchEvent(new Event('app-authenticated'));
    }else{
      loginScreen.style.display = 'flex';
      townHallScreen.style.display = 'none';
      appRoot.style.display = 'none';
      jigsawRoot.style.display = 'none';
      freelanceRoot.style.display = 'none';
      document.body.classList.remove('jigsaw-theme','freelance-theme');
      window.currentUser = null;
    }
  });

  loginForm.addEventListener('submit', async (e)=>{
    e.preventDefault();
    loginError.style.display = 'none';
    const email = loginEmail.value.trim();
    const password = loginPassword.value;
    if(!email || !password){
      loginError.textContent = 'กรุณากรอก Email และ Password ให้ครบค่ะ';
      loginError.style.display = 'block';
      return;
    }
    loginBtn.disabled = true;
    loginBtn.textContent = 'กำลังเข้าสู่ระบบ...';
    try{
      await signInWithEmailAndPassword(auth, email, password);
      loginPassword.value = '';
    }catch(err){
      loginError.textContent = mapAuthError(err.code);
      loginError.style.display = 'block';
    }finally{
      loginBtn.disabled = false;
      loginBtn.textContent = 'เข้าสู่ระบบ';
    }
  });

  // All logout buttons across every sidebar/root share the .logout-btn class.
  document.querySelectorAll('.logout-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> signOut(auth));
  });
  if(townHallLogoutBtn) townHallLogoutBtn.addEventListener('click', ()=> signOut(auth));

  if(townHallArtisanCrabBtn){
    townHallArtisanCrabBtn.addEventListener('click', ()=>{
      townHallScreen.style.display = 'none';
      appRoot.style.display = 'block';
      document.body.classList.remove('jigsaw-theme','freelance-theme');
      if(typeof window.showPage === 'function') window.showPage('home');
    });
  }
  if(backToTownHallBtn){
    backToTownHallBtn.addEventListener('click', ()=>{
      appRoot.style.display = 'none';
      townHallScreen.style.display = 'flex';
      document.body.classList.remove('jigsaw-theme','freelance-theme');
      if(typeof window.renderTownHallDashboard === 'function') window.renderTownHallDashboard();
    });
  }

  if(townHallJigsawBtn){
    townHallJigsawBtn.addEventListener('click', ()=>{
      townHallScreen.style.display = 'none';
      jigsawRoot.style.display = 'block';
      document.body.classList.remove('freelance-theme');
      document.body.classList.add('jigsaw-theme');
      if(typeof window.onJigsawRootShown === 'function') window.onJigsawRootShown();
    });
  }
  if(backToTownHallJigsawBtn){
    backToTownHallJigsawBtn.addEventListener('click', ()=>{
      jigsawRoot.style.display = 'none';
      townHallScreen.style.display = 'flex';
      document.body.classList.remove('jigsaw-theme');
      if(typeof window.renderTownHallDashboard === 'function') window.renderTownHallDashboard();
    });
  }

  if(townHallFreelanceBtn){
    townHallFreelanceBtn.addEventListener('click', ()=>{
      townHallScreen.style.display = 'none';
      freelanceRoot.style.display = 'block';
      document.body.classList.remove('jigsaw-theme');
      document.body.classList.add('freelance-theme');
      if(typeof window.onFreelanceRootShown === 'function') window.onFreelanceRootShown();
    });
  }
  if(backToTownHallFreelanceBtn){
    backToTownHallFreelanceBtn.addEventListener('click', ()=>{
      freelanceRoot.style.display = 'none';
      townHallScreen.style.display = 'flex';
      document.body.classList.remove('freelance-theme');
      if(typeof window.renderTownHallDashboard === 'function') window.renderTownHallDashboard();
    });
  }
}

if(window.firebaseAuth){
  initAuthUI();
}else{
  window.addEventListener('firebase-ready', initAuthUI, { once:true });
}
