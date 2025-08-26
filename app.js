// app.js
// Ricardo Michele — Frontend interactions (save as app.js)
//
// Features:
// - Robust smooth scrolling with fixed-nav offset + fallback animation
// - Intro cinematic overlay (skipable)
// - Hero parallax (subtle) and reveal animations (IntersectionObserver)
// - Product quick-view modal with small image carousel
// - Card 3D tilt effect on mouse
// - Fully working cart with localStorage, quantity controls + subtotal
// - Small UI polish: animations, badges, accessible controls

(() => {
  const STORAGE_KEY = 'ricardo_michele_cart_v1';

  /* -------------------- Utilities -------------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeInOutQuad(t){ return t<0.5 ? 2*t*t : -1 + (4 - 2*t)*t; }

  function animateScrollTo(targetY = 0, duration = 600){
    const startY = window.scrollY || window.pageYOffset;
    const diff = targetY - startY;
    const start = performance.now();
    return new Promise(resolve => {
      function step(now){
        const elapsed = Math.min(1, (now - start) / duration);
        const eased = easeInOutQuad(elapsed);
        window.scrollTo(0, Math.round(startY + diff * eased));
        if (elapsed < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  function setNavHeightVar(){
    const nav = document.querySelector('header.nav');
    const h = nav ? nav.offsetHeight : 76;
    document.documentElement.style.setProperty('--nav-height', h + 'px');
  }

  /* -------------------- Smooth Scrolling -------------------- */
  function smoothScrollToElement(el){
    if(!el) return;
    const navHeight = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 76;
    const rect = el.getBoundingClientRect();
    const targetY = Math.round(window.scrollY + rect.top - navHeight - 14);

    // try native
    try {
      if ('scrollBehavior' in document.documentElement.style){
        window.scrollTo({ top: targetY, behavior: 'smooth' });
        // still move focus
        el.setAttribute('tabindex','-1');
        el.focus({ preventScroll:true });
      } else {
        animateScrollTo(targetY, 600).then(()=>{ el.setAttribute('tabindex','-1'); el.focus({preventScroll:true}); });
      }
    } catch (e){
      animateScrollTo(targetY, 600).then(()=>{ el.setAttribute('tabindex','-1'); el.focus({preventScroll:true}); });
    }
  }

  function attachAnchorHandlers(){
    document.querySelectorAll('a[href^="#"]').forEach(a => {
      a.addEventListener('click', function(ev){
        const href = this.getAttribute('href');
        if(!href || href === '#') return;
        const target = document.querySelector(href);
        if(!target) return;
        ev.preventDefault();
        smoothScrollToElement(target);
        // update URL with no jump
        history.pushState(null, '', href);
      });
    });

    // also hero CTA button(s) that use data-target
    document.querySelectorAll('[data-target]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sel = btn.getAttribute('data-target');
        const el = document.querySelector(sel);
        if(el) smoothScrollToElement(el);
      });
    });
  }

  /* -------------------- Intro overlay -------------------- */
  function initIntro(){
    const intro = document.getElementById('intro');
    const enter = document.getElementById('intro-enter');

    // show (already visible). Auto-hide after 1600ms
    const HIDE_AFTER = 1600;
    let hideTimeout = setTimeout(hideIntro, HIDE_AFTER);

    function hideIntro(){
      if(!intro) return;
      intro.classList.add('hide');
      setTimeout(()=> {
        if(intro && intro.parentNode) intro.parentNode.removeChild(intro);
      }, 800);
    }

    if(enter){
      enter.addEventListener('click', ()=> {
        clearTimeout(hideTimeout);
        hideIntro();
      });
    }
    // allow skipping by click anywhere
    if(intro){
      intro.addEventListener('click', (e)=>{
        if(e.target === intro) { clearTimeout(hideTimeout); hideIntro(); }
      });
    }
  }

  /* -------------------- Reveal on scroll -------------------- */
  function initReveal(){
    const obs = new IntersectionObserver((entries)=>{
      entries.forEach(en => {
        if(en.isIntersecting){
          en.target.classList.add('in-view');
          obs.unobserve(en.target);
        }
      });
    }, { threshold: 0.12 });

    document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
  }

  /* -------------------- Hero parallax -------------------- */
  function initHeroParallax(){
    const layers = document.querySelectorAll('.hero-media .layer');
    const hero = document.querySelector('.hero');

    if(!hero || layers.length === 0) return;

    hero.addEventListener('mousemove', e=>{
      const rect = hero.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 .. 0.5
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      layers.forEach(layer => {
        const speed = parseFloat(layer.dataset.speed || 0.03);
        const tx = x * 40 * speed;
        const ty = y * 30 * speed;
        layer.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(1.02)`;
      });
    });

    hero.addEventListener('mouseleave', ()=>{
      layers.forEach(layer => layer.style.transform = '');
    });
  }

  /* -------------------- Card tilt -------------------- */
  function initCardTilt(){
    document.querySelectorAll('.product').forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const cx = rect.left + rect.width/2;
        const cy = rect.top + rect.height/2;
        const dx = (e.clientX - cx) / rect.width;
        const dy = (e.clientY - cy) / rect.height;
        const tiltX = clamp(dy * 12, -12, 12);
        const tiltY = clamp(dx * -12, -12, 12);
        card.style.transform = `rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateZ(8px)`;
        card.style.transition = 'transform 0.08s';
      });
      card.addEventListener('mouseleave', ()=>{
        card.style.transform = '';
        card.style.transition = 'transform 0.45s cubic-bezier(.2,.9,.3,1)';
      });
    });
  }

  /* -------------------- Quick view modal (small carousel) -------------------- */
  function initQuickView(){
    const modal = document.getElementById('quick-modal');
    const modalImage = document.getElementById('modal-image');
    const modalTitle = document.getElementById('modal-title');
    const modalPrice = document.getElementById('modal-price');
    const modalAdd = document.getElementById('modal-add');
    const modalPrev = document.getElementById('modal-prev');
    const modalNext = document.getElementById('modal-next');
    const modalClose = document.getElementById('modal-close');

    let images = [];
    let idx = 0;
    let currentProduct = null;

    function openForProduct(prodEl){
      const name = prodEl.dataset.name;
      const price = prodEl.dataset.price;
      const imgs = (prodEl.dataset.images || '').split('|').map(s => s.trim()).filter(Boolean);
      images = imgs.length ? imgs : [ prodEl.querySelector('img')?.src ];
      idx = 0;
      currentProduct = { name, price: Number(price) || 0 };
      modalTitle.textContent = name;
      modalPrice.textContent = `$${price}`;
      modalImage.src = images[idx] || '';
      modalAdd.onclick = ()=> {
        addToCart(currentProduct.name, currentProduct.price);
        closeModal();
      };
      modal.setAttribute('aria-hidden','false');
      modal.classList.add('open');
    }

    function closeModal(){
      modal.setAttribute('aria-hidden','true');
      modal.classList.remove('open');
    }

    modalPrev.addEventListener('click', ()=> {
      idx = (idx - 1 + images.length) % images.length;
      modalImage.src = images[idx];
    });
    modalNext.addEventListener('click', ()=> {
      idx = (idx + 1) % images.length;
      modalImage.src = images[idx];
    });
    modalClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e)=>{
      if(e.target === modal) closeModal();
    });
    window.addEventListener('keydown', (e)=> {
      if(e.key === 'Escape') closeModal();
      if(modal.classList.contains('open')){
        if(e.key === 'ArrowLeft') { idx = (idx - 1 + images.length) % images.length; modalImage.src = images[idx]; }
        if(e.key === 'ArrowRight') { idx = (idx + 1) % images.length; modalImage.src = images[idx]; }
      }
    });

    document.querySelectorAll('.quick-view').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.product');
        if(card) openForProduct(card);
      });
    });
  }

  /* -------------------- Cart -------------------- */
  function initCart(){
    const openBtn = document.getElementById('cart-toggle');
    const closeBtn = document.getElementById('cart-close');
    const panel = document.getElementById('cart-panel');
    const itemsWrap = document.getElementById('cart-items');
    const badge = document.getElementById('cart-badge');
    const subtotalEl = document.getElementById('cart-subtotal');
    const checkoutBtn = document.getElementById('checkout');

    let cart = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');

    function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); }

    function render(){
      itemsWrap.innerHTML = '';
      let total = 0;
      let count = 0;
      cart.forEach((it, i) => {
        const el = document.createElement('div');
        el.className = 'cart-item';
        el.innerHTML = `
          <div style="flex:1">
            <div style="font-weight:700">${it.name}</div>
            <div style="color:var(--muted-ink); font-size:0.95rem;">$${it.price} each</div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px;">
            <div class="qty">
              <button data-action="dec" data-index="${i}">−</button>
              <div style="min-width:28px;text-align:center">${it.quantity}</div>
              <button data-action="inc" data-index="${i}">+</button>
            </div>
            <div style="font-weight:700;">$${(it.price*it.quantity).toFixed(2)}</div>
            <button data-action="remove" data-index="${i}" style="background:transparent;border:none;color:#a33;cursor:pointer;margin-top:6px;">Remove</button>
          </div>
        `;
        itemsWrap.appendChild(el);
        total += it.price * it.quantity;
        count += it.quantity;
      });

      badge.textContent = count;
      subtotalEl.textContent = total.toFixed(2);
      save();
    }

    function addItem(name, price){
      const existing = cart.find(i => i.name === name);
      if(existing) existing.quantity += 1;
      else cart.push({ name, price: Number(price), quantity: 1 });
      render();
      // quick cue
      panel.classList.add('open');
      setTimeout(()=> panel.classList.remove('open'), 900);
    }

    // wire up add-to-cart buttons
    document.querySelectorAll('.add-to-cart').forEach(btn => {
      btn.addEventListener('click', (e)=>{
        const card = btn.closest('.product');
        const name = card?.dataset?.name;
        const price = Number(card?.dataset?.price || 0);
        if(name) addItem(name, price);
      });
    });

    // handle quantity and remove via event delegation
    itemsWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if(!btn) return;
      const action = btn.dataset.action;
      const index = Number(btn.dataset.index);
      if(isNaN(index)) return;
      if(action === 'inc') { cart[index].quantity += 1; render(); }
      if(action === 'dec') { cart[index].quantity = Math.max(1, cart[index].quantity - 1); render(); }
      if(action === 'remove') { cart.splice(index, 1); render(); }
    });

    openBtn.addEventListener('click', ()=> { panel.classList.add('open'); });
    closeBtn.addEventListener('click', ()=> { panel.classList.remove('open'); });

    checkoutBtn.addEventListener('click', () => {
      if(cart.length === 0) { alert('Your bag is empty.'); return; }
      alert('Checkout is a demo. Implement real checkout on the server with Stripe or similar.');
    });

    // initialize count & render
    render();
  }

  /* -------------------- Sorting products -------------------- */
  function initSorting(){
    const select = document.getElementById('sort-select');
    if(!select) return;
    select.addEventListener('change', ()=>{
      const val = select.value;
      const grid = document.getElementById('product-grid');
      const cards = Array.from(grid.querySelectorAll('.product'));
      if(val === 'price-asc') cards.sort((a,b)=> (Number(a.dataset.price) - Number(b.dataset.price)));
      else if(val === 'price-desc') cards.sort((a,b)=> (Number(b.dataset.price) - Number(a.dataset.price)));
      else cards.sort((a,b)=> 0);
      // re-append
      cards.forEach(c => grid.appendChild(c));
    });
  }

  /* -------------------- Swatch descriptions -------------------- */
  function initSwatches(){
    document.querySelectorAll('.swatch').forEach(s => {
      s.addEventListener('click', ()=>{
        const desc = s.dataset.desc || '';
        document.getElementById('swatch-desc').textContent = desc;
      });
    });
  }

  /* -------------------- Contact form (demo) -------------------- */
  function initContact(){
    const form = document.getElementById('contact-form');
    if(!form) return;
    form.addEventListener('submit', (e)=>{
      e.preventDefault();
      // simple validation/demo
      const fd = new FormData(form);
      const name = fd.get('name')?.trim();
      const email = fd.get('email')?.trim();
      const message = fd.get('message')?.trim();
      if(!name || !email || !message) return alert('Please complete all fields.');
      alert('Thanks — message received (demo).');
      form.reset();
    });
  }

  /* -------------------- Initial load & bindings -------------------- */
  document.addEventListener('DOMContentLoaded', () => {
    setNavHeightVar();
    attachAnchorHandlers();
    initIntro();
    initReveal();
    initHeroParallax();
    initCardTilt();
    initQuickView();
    initCart();
    initSorting();
    initSwatches();
    initContact();

    // If page loaded with hash, handle after brief delay (ensures layout)
    if(location.hash){
      setTimeout(()=> {
        const target = document.querySelector(location.hash);
        if(target) smoothScrollToElement(target);
      }, 140);
    }

    // recompute nav height if resized
    window.addEventListener('resize', () => setNavHeightVar());
    window.addEventListener('orientationchange', () => setNavHeightVar());

    // small "watch intro" preview button: simulate a short cinematic (demo)
    const vp = document.getElementById('video-preview');
    if(vp) vp.addEventListener('click', () => {
      alert('Intro video demo — replace with your studio hero video for cinematic effect.');
    });
  });

  /* -------------------- Expose addToCart to modal (used by quick view) -------------------- */
  window.addToCart = function(name, price){
    // use same storage as cart init
    const key = STORAGE_KEY;
    let cart = JSON.parse(localStorage.getItem(key) || '[]');
    const existing = cart.find(i => i.name === name);
    if(existing) existing.quantity += 1;
    else cart.push({ name, price: Number(price), quantity: 1 });
    localStorage.setItem(key, JSON.stringify(cart));
    // update UI quickly if panel exists
    const badge = document.getElementById('cart-badge');
    if(badge){
      const count = cart.reduce((s,i)=> s + i.quantity, 0);
      badge.textContent = count;
    }
    // small visual cue: open cart briefly
    const panel = document.getElementById('cart-panel');
    if(panel){
      panel.classList.add('open');
      setTimeout(()=> panel.classList.remove('open'), 900);
    }
  };

})();
