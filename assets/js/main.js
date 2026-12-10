/* Shared interactions. Each document is an independently accessible page. */
(function(){
  'use strict';

  // IANA time zones indicate the device's configured region without a network request.
  function defaultEntryLanguage(){
    var zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (err) {}
    var mexico = /^(?:America\/(?:Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana|Ensenada|Santa_Isabel)|Mexico\/(?:General|BajaSur|BajaNorte))$/;
    var unitedStates = /^(?:America\/(?:New_York|Detroit|Louisville|Indianapolis|Kentucky\/.+|Indiana\/.+|Chicago|Menominee|North_Dakota\/.+|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Atka|Shiprock)|Pacific\/Honolulu|US\/.+)$/;
    var canada = /^(?:America\/(?:St_Johns|Halifax|Glace_Bay|Moncton|Goose_Bay|Blanc-Sablon|Toronto|Montreal|Nipigon|Thunder_Bay|Iqaluit|Pangnirtung|Atikokan|Coral_Harbour|Winnipeg|Rainy_River|Resolute|Rankin_Inlet|Regina|Swift_Current|Edmonton|Cambridge_Bay|Inuvik|Yellowknife|Vancouver|Creston|Dawson_Creek|Fort_Nelson|Whitehorse|Dawson)|Canada\/.+)$/;
    if (mexico.test(zone)) return 'es';
    if (unitedStates.test(zone) || canada.test(zone)) return 'en';

    var locale = navigator.language || 'es';
    var region;
    try { region = new Intl.Locale(locale).region; } catch (err) {}
    if (region === 'MX') return 'es';
    if (region === 'US' || region === 'CA') return 'en';
    return /^es(?:-|$)/i.test(locale) ? 'es' : 'en';
  }

  // Preserve language preference on the root entry; explicit page URLs never auto-switch.
  if (document.body.dataset.languageEntry === 'true' && !location.hash) {
    var preferred = null;
    try { preferred = localStorage.getItem('ai_lang'); } catch (err) {}
    if (preferred !== 'es' && preferred !== 'en') preferred = defaultEntryLanguage();
    if (preferred === 'en') {
      var entryTarget = new URL('en/' + (location.protocol === 'file:' ? 'index.html' : ''), location.href);
      entryTarget.search = location.search;
      location.replace(entryTarget.href);
      return;
    }
  }

  var usdRate = 0.05308, usdRateDate = '2026-11-01', usdRequest = null, usdCheckedAt = 0;
  function validUsdRate(d){
    return d && d.base === 'MXN' && d.quote === 'USD' && Number.isFinite(d.rate) && d.rate > 0 && d.rate < 1 && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && Number.isFinite(Date.parse(d.date)) && Date.parse(d.date) <= Date.now() + 86400000 && Date.now() - Date.parse(d.date) < 7 * 86400000;
  }
  function usdAmount(amount){ return Math.round(amount * usdRate).toLocaleString('en-US'); }
  function convertUsdDescription(text){
    return text.replace(/\$([\d,]+) MXN/g, function(_, amount){ return usdRate ? '$' + usdAmount(Number(amount.replace(/,/g,''))) + ' USD' : 'USD pricing available on request'; });
  }
  function updateUsdPrices(cached){
    document.querySelectorAll('#lang-en [data-mxn]').forEach(function(el){ el.textContent = usdAmount(Number(el.dataset.mxn)); });
    var note = 'USD equivalents, rounded to whole dollars. Rate dated ' + usdRateDate + '.' + (cached ? ' Using the last saved rate.' : '');
    document.querySelectorAll('#lang-en .usd-status').forEach(function(el){ el.textContent = note; });

  }
  function loadUsdPrices(){
    if (usdRequest || (usdRate && Date.now() - usdCheckedAt < 21600000)) return;
    if (!usdCheckedAt) {
      try {
        var saved = JSON.parse(localStorage.getItem('ai_mxn_usd_v1'));
        if (validUsdRate(saved)) { usdRate = saved.rate; usdRateDate = saved.date; updateUsdPrices(true); }
      } catch (err) {}
    }
    updateUsdPrices(true);
    if (typeof fetch !== 'function' || typeof AbortController !== 'function') return;
    var controller = new AbortController();
    var timeout = setTimeout(function(){ controller.abort(); }, 8000);
    usdRequest = fetch('https://api.frankfurter.dev/v2/rate/MXN/USD', {signal:controller.signal})
      .then(function(r){ if (!r.ok) throw new Error('Unavailable rate'); return r.json(); })
      .then(function(d){
        if (!validUsdRate(d)) throw new Error('Invalid or outdated rate');
        usdRate = d.rate; usdRateDate = d.date; usdCheckedAt = Date.now();
        try { localStorage.setItem('ai_mxn_usd_v1', JSON.stringify(d)); } catch (err) {}
        updateUsdPrices(false);
      })
      .catch(function(){
        if (usdRate) { updateUsdPrices(true); return; }
        document.querySelectorAll('#lang-en [data-mxn]').forEach(function(el){ el.textContent = 'â€”'; });
        document.querySelectorAll('#lang-en .usd-status').forEach(function(el){ el.textContent = 'USD conversion is temporarily unavailable. Contact me for a quote.'; });
      })
      .finally(function(){ clearTimeout(timeout); usdRequest = null; });
  }
  window.addEventListener('focus', function(){ if (document.documentElement.lang === 'en') loadUsdPrices(); });
  window.addEventListener('online', function(){ if (document.documentElement.lang === 'en') loadUsdPrices(); });

  function initHeaderScroll(root){
    if (!root) return;
    var header = root.querySelector('header');
    if (!header || header.dataset.wired) return;
    header.dataset.wired = '1';
    var onScroll = function(){ header.classList.toggle('scrolled', window.scrollY > 12); };
    onScroll();
    window.addEventListener('scroll', onScroll, {passive:true});
  }

  function initMobileMenu(root){
    var toggle = root.querySelector('.menu-toggle');
    var nav = root.querySelector('.links');
    var scrim = root.querySelector('.nav-scrim');
    if (!toggle || !nav || !scrim || toggle.dataset.wired) return;
    toggle.dataset.wired = '1';
    toggle.setAttribute('aria-controls', nav.id);
    var mobile = window.matchMedia('(max-width:1010px)');
    function setOpen(open){
      nav.classList.toggle('open', open);
      toggle.classList.toggle('open', open);
      scrim.classList.toggle('show', open);
      document.documentElement.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', document.documentElement.lang === 'es'
        ? (open ? 'Cerrar menú' : 'Abrir menú') : (open ? 'Close menu' : 'Open menu'));
    }
    function closeMenu(){ setOpen(false); }
    toggle.addEventListener('click', function(){
      setOpen(!nav.classList.contains('open'));
      if (nav.classList.contains('open')) nav.querySelector('a').focus({preventScroll:true});
    });
    scrim.addEventListener('click', function(){ closeMenu(); toggle.focus({preventScroll:true}); });
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && nav.classList.contains('open')){
        closeMenu(); toggle.focus({preventScroll:true});
      }
    });
    mobile.addEventListener('change', closeMenu);
    window.addEventListener('pageshow', closeMenu);
    nav.querySelectorAll('a').forEach(function(a){ a.addEventListener('click', closeMenu); });
  }

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Play short entrances once on phones without hiding content before it arrives.
  if ('IntersectionObserver' in window) {
    var phoneMotion = window.matchMedia('(max-width:700px)');
    var entrances = document.querySelectorAll(
      'main .section-head h2, .studio-art > svg, .studio-service .campaign-platforms,' +
      ' .agency-mobile-graphic > svg, .campaign-visual .campaign-platforms, .cta h2'
    );
    var entranceObserver = new IntersectionObserver(function(entries, observer){
      if (!phoneMotion.matches || motionQuery.matches) return;
      entries.forEach(function(entry){
        if (entry.intersectionRatio < 0.15) return;
        entry.target.classList.add('phone-arrived');
        observer.unobserve(entry.target);
      });
    }, {threshold:0.15});
    function updatePhoneEntrances(){
      entranceObserver.disconnect();
      if (!phoneMotion.matches || motionQuery.matches) return;
      entrances.forEach(function(element){
        if (!element.classList.contains('phone-arrived')) entranceObserver.observe(element);
      });
    }
    phoneMotion.addEventListener('change', updatePhoneEntrances);
    motionQuery.addEventListener('change', updatePhoneEntrances);
    updatePhoneEntrances();
  }

  document.querySelectorAll('.service-faq details').forEach(function(detail){
    var summary = detail.querySelector('summary');
    var answer = detail.querySelector('.faq-answer');
    if (!summary || !answer || typeof answer.animate !== 'function') return;

    var animation;
    var opening;
    summary.addEventListener('click', function(event){
      if (motionQuery.matches && !animation) return;
      event.preventDefault();
      var start = detail.open ? answer.getBoundingClientRect().height : 0;
      opening = animation ? !opening : !detail.open;
      if (animation) animation.cancel();
      if (motionQuery.matches) {
        animation = null;
        detail.open = opening;
        return;
      }

      detail.open = true;
      var end = opening ? answer.getBoundingClientRect().height : 0;
      var effect = answer.animate(
        [{height:start + 'px',overflow:'hidden'},{height:end + 'px',overflow:'hidden'}],
        {duration:280,easing:'cubic-bezier(.22,.7,.24,1)',fill:'both'}
      );
      animation = effect;
      effect.onfinish = function(){
        if (animation !== effect) return;
        detail.open = opening;
        animation = null;
        effect.cancel();
      };
    });
  });

  document.querySelectorAll('.campaign-preview, .creative-display').forEach(function(preview){
    var groups = Array.from(preview.querySelectorAll('.campaign-slides, .creative-ad-stack'))
      .map(function(stack){ return Array.from(stack.children); });
    if (!groups.length) return;
    var length = groups[0].length;
    if (length < 2 || groups.some(function(slides){ return slides.length !== length; })) return;

    var interval = preview.classList.contains('creative-display') ? 3200 : 2000;
    var current = 0;
    var timer;
    var visible = true;
    function nextIndex(){ return (current + 1) % length; }
    function preloadNext(){
      groups.forEach(function(slides){ slides[nextIndex()].querySelector('img').loading = 'eager'; });
    }
    function advance(){
      var next = nextIndex();
      if (groups.some(function(slides){ return !slides[next].querySelector('img').complete; })) return;
      groups.forEach(function(slides){
        slides[current].classList.remove('is-current');
        slides[current].setAttribute('aria-hidden', 'true');
        slides[next].classList.add('is-current');
        slides[next].removeAttribute('aria-hidden');
      });
      current = next;
      preloadNext();
    }
    function update(){
      clearInterval(timer);
      if (visible && !document.hidden) {
        preloadNext();
        timer = setInterval(advance, interval);
      }
    }
    if ('IntersectionObserver' in window) {
      visible = false;
      new IntersectionObserver(function(entries){
        visible = entries[0].isIntersecting;
        update();
      }, {threshold:0.25}).observe(preview);
    }
    document.addEventListener('visibilitychange', update);
    update();
  });

  var pointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  document.querySelectorAll('.home-page .hero').forEach(function(hero){
    var home = hero.closest('.home-page');
    var frame = null, x = 0, y = 0;
    function resetMotion(){
      if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
      home.style.setProperty('--pointer-x', '0px');
      home.style.setProperty('--pointer-y', '0px');
    }
    hero.addEventListener('pointermove', function(event){
      if (motionQuery.matches || !pointerQuery.matches) return;
      var bounds = hero.getBoundingClientRect();
      x = (event.clientX - bounds.left - bounds.width / 2) / bounds.width * 28;
      y = (event.clientY - bounds.top - bounds.height / 2) / bounds.height * 28;
      if (frame !== null) return;
      frame = requestAnimationFrame(function(){
        home.style.setProperty('--pointer-x', x + 'px');
        home.style.setProperty('--pointer-y', y + 'px');
        frame = null;
      });
    }, {passive:true});
    hero.addEventListener('pointerleave', resetMotion);
    motionQuery.addEventListener('change', resetMotion);
    pointerQuery.addEventListener('change', resetMotion);
  });


  var activeRoot = document.querySelector('.lang-root');
  if (activeRoot) { initMobileMenu(activeRoot); initHeaderScroll(activeRoot); }
  document.querySelectorAll('.footer-year').forEach(function(el){ el.textContent = new Date().getFullYear(); });
  document.querySelectorAll('.lang-toggle').forEach(function(link){
    link.addEventListener('click', function(){ try { localStorage.setItem('ai_lang', link.dataset.langSet); } catch (err) {} });
  });
  // Directory links are clean on a web server; file previews need index.html explicitly.
  if (location.protocol === 'file:') {
    document.querySelectorAll('a[href]').forEach(function(link){
      var href = link.getAttribute('href');
      if (href && !/^(?:[a-z]+:|#|\/\/)/i.test(href) && href.endsWith('/')) link.setAttribute('href', href + 'index.html');
    });
  }
  if (document.documentElement.lang === 'en' && document.querySelector('[data-mxn]')) loadUsdPrices();

  // Fill wide viewports before duplicating the logo sequence for a gapless loop.
  document.querySelectorAll('.client-logo-track').forEach(function(track){
    var groups = track.querySelectorAll('.client-logo-group');
    if (groups.length !== 2) return;
    var sequence = groups[0].querySelector('.client-logo-repeat');
    if (!sequence) return;
    var previousWidth = 0;
    function fillLogoTrack(){
      var width = document.documentElement.clientWidth;
      if (width === previousWidth) return;
      previousWidth = width;
      var guard = 0;
      while (groups[0].getBoundingClientRect().width < window.innerWidth + 220 && guard++ < 12) {
        groups[0].appendChild(sequence.cloneNode(true));
      }
      groups[1].innerHTML = groups[0].innerHTML;
      groups[1].setAttribute('aria-hidden', 'true');
      groups[1].querySelectorAll('img').forEach(function(img){ img.alt = ''; });
    }
    fillLogoTrack();
    window.addEventListener('resize', fillLogoTrack, {passive:true});
  });

  // Native horizontal swiping works without JS; controls add position and keyboard access.
  document.querySelectorAll('.plans-grid').forEach(function(grid){
    var cards=Array.from(grid.querySelectorAll('.plan-card'));
    if(cards.length<2)return;
    var english=document.documentElement.lang==='en';
    var controls=document.createElement('div');controls.className='plan-carousel-controls';
    var hint=document.createElement('span');hint.className='plan-carousel-hint';
    var dots=document.createElement('div');dots.className='plan-carousel-dots';
    dots.setAttribute('role','group');dots.setAttribute('aria-label',english?'Choose a plan':'Elegir un plan');
    var buttons=[],frame=null;
    var phone=window.matchMedia('(max-width: 600px)');
    function jump(index){
      var x=cards[index].getBoundingClientRect().left-grid.getBoundingClientRect().left+grid.scrollLeft-3;
      grid.scrollTo({left:x,behavior:motionQuery.matches?'auto':'smooth'});
    }
    cards.forEach(function(card,index){
      var button=document.createElement('button');button.type='button';button.className='plan-carousel-dot';
      button.setAttribute('aria-label',(english?'Show plan: ':'Ver plan: ')+card.querySelector('h3').textContent);
      button.addEventListener('click',function(){jump(index);});dots.appendChild(button);buttons.push(button);
    });
    controls.appendChild(hint);controls.appendChild(dots);grid.insertAdjacentElement('afterend',controls);
    function update(){
      frame=null;var left=grid.getBoundingClientRect().left+3,index=0,best=Infinity;
      cards.forEach(function(card,i){var distance=Math.abs(card.getBoundingClientRect().left-left);if(distance<best){index=i;best=distance;}});
      cards.forEach(function(card,i){card.classList.toggle('is-active',i===index);buttons[i].setAttribute('aria-current',i===index?'true':'false');});
      hint.textContent=(index+1)+' / '+cards.length+' Â· '+(english?'Swipe to compare':'Desliza para comparar');
      if(phone.matches){grid.setAttribute('tabindex','0');grid.setAttribute('role','region');grid.setAttribute('aria-label',english?'Service plans. Swipe to compare.':'Planes del servicio. Desliza para comparar.');}
      else{grid.removeAttribute('tabindex');grid.removeAttribute('role');grid.removeAttribute('aria-label');}
    }
    grid.addEventListener('scroll',function(){if(frame===null)frame=requestAnimationFrame(update);},{passive:true});
    grid.addEventListener('keydown',function(e){
      if(!phone.matches||e.target!==grid||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();var index=buttons.findIndex(function(b){return b.getAttribute('aria-current')==='true';});
      jump(e.key==='Home'?0:e.key==='End'?cards.length-1:Math.max(0,Math.min(cards.length-1,index+(e.key==='ArrowRight'?1:-1))));
    });
    phone.addEventListener('change',update);window.addEventListener('resize',update,{passive:true});update();
  });
})();
