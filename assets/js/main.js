/* PANOTECH 3D — site scripts (no libraries needed) */
(function () {
  'use strict';

  var WHATSAPP_NUMBER = '916355143423';
  var EMAIL_TO = 'info@panotech3d.com';
  var EMAIL_CC = 'panotech3d@gmail.com';

  document.documentElement.classList.add('js');

  /* Header gets a shadow once the page scrolls */
  var header = document.querySelector('.site-header');
  function onScroll() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Mobile menu */
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    var setMenu = function (open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('menu-open', open);
    };
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        toggle.focus();
      }
    });
    var desktop = window.matchMedia('(min-width: 961px)');
    var onDesktop = function (mq) { if (mq.matches) setMenu(false); };
    if (desktop.addEventListener) desktop.addEventListener('change', onDesktop);
    else if (desktop.addListener) desktop.addListener(onDesktop);
  }

  /* Fade sections in as they scroll into view */
  var revealEls = document.querySelectorAll('[data-reveal]');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* Only one 360° tour plays at a time: when a visitor clicks into a new tour,
     any Kuula tour they opened before is reset (so two tours never play sound together). */
  var tours = document.querySelectorAll('iframe[data-tour]');
  if (tours.length > 1) {
    var activeTour = null;
    setInterval(function () {
      var el = document.activeElement;
      if (!el || el.tagName !== 'IFRAME' || !el.hasAttribute('data-tour') || el === activeTour) return;
      if (activeTour && activeTour.getAttribute('data-tour') === 'kuula') {
        activeTour.setAttribute('src', activeTour.getAttribute('src'));
      }
      activeTour = el;
    }, 400);
  }

  /* 360° showcase: one stage, industry tabs. Scenes come from the JSON block on the page,
     so a new industry only needs one more entry there (type "kuula", "google" or "pan"). */
  var showcase = document.querySelector('[data-showcase]');
  var sceneData = document.getElementById('showcase-data');
  if (showcase && sceneData) {
    var scenes = [];
    try { scenes = JSON.parse(sceneData.textContent); } catch (err) { scenes = []; }
    var stage = showcase.querySelector('[data-sc-stage]');
    var panel = showcase.querySelector('[role="tabpanel"]');
    var titleEl = showcase.querySelector('[data-sc-title]');
    var badgeEl = showcase.querySelector('[data-sc-badge]');
    var openEl = showcase.querySelector('[data-sc-open]');
    var noteEl = showcase.querySelector('[data-sc-note]');
    var tabs = Array.prototype.slice.call(showcase.querySelectorAll('[role="tab"]'));
    var sampleLabel = showcase.querySelector('[data-sample-label]');
    var badgeBox = badgeEl ? badgeEl.closest('.live-badge') : null;
    var currentScene = tabs.length ? tabs[0].getAttribute('data-scene') : null;
    var started = false;
    var viewer = null;
    var renderToken = 0;
    var pannellumLoading = null;
    var PANNELLUM = 'https://cdn.jsdelivr.net/npm/pannellum@2.5.6/build/';

    var findScene = function (id) {
      for (var i = 0; i < scenes.length; i++) { if (scenes[i].id === id) return scenes[i]; }
      return null;
    };

    /* The 360° photo viewer (Pannellum) is only downloaded when a 360° photo is first shown. */
    var loadPannellum = function () {
      if (window.pannellum) return Promise.resolve();
      if (!pannellumLoading) {
        pannellumLoading = new Promise(function (resolve, reject) {
          var css = document.createElement('link');
          css.rel = 'stylesheet';
          css.href = PANNELLUM + 'pannellum.css';
          document.head.appendChild(css);
          var js = document.createElement('script');
          js.src = PANNELLUM + 'pannellum.js';
          js.onload = function () { resolve(); };
          js.onerror = function () { pannellumLoading = null; reject(new Error('viewer')); };
          document.head.appendChild(js);
        });
      }
      return pannellumLoading;
    };

    /* Sample tabs stay hidden until their photo exists in assets/img/360/,
       so new AI or 360° photos appear on their own once they are uploaded. */
    tabs.forEach(function (tab) {
      var scene = findScene(tab.getAttribute('data-scene'));
      if (!tab.hidden || !scene || scene.type !== 'equirect' || !window.fetch) return;
      fetch(scene.src, { method: 'HEAD' }).then(function (res) {
        var type = res.headers.get('content-type') || '';
        if (res.ok && type.indexOf('image') === 0) {
          tab.hidden = false;
          if (sampleLabel) sampleLabel.hidden = false;
        }
      }).catch(function () {});
    });

    var renderScene = function (id) {
      var scene = findScene(id);
      if (!scene || !stage) return;
      currentScene = id;
      renderToken++;
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-scene') === id;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && panel) panel.setAttribute('aria-labelledby', t.id);
      });
      titleEl.textContent = scene.title || '';
      badgeEl.textContent = scene.badge || '';
      noteEl.textContent = scene.note || '';
      if (badgeBox) badgeBox.classList.toggle('is-sample', !!scene.sample);
      if (scene.open) { openEl.href = scene.open; openEl.hidden = false; } else { openEl.hidden = true; }
      if (viewer) { try { viewer.destroy(); } catch (err) { /* already gone */ } viewer = null; }
      stage.textContent = '';
      if (scene.type === 'equirect') {
        var holder = document.createElement('div');
        holder.className = 'pano-view';
        stage.appendChild(holder);
        var token = renderToken;
        loadPannellum().then(function () {
          if (token !== renderToken) return;
          viewer = window.pannellum.viewer(holder, {
            type: 'equirectangular',
            panorama: scene.src,
            autoLoad: true,
            autoRotate: reduceMotion ? false : -3,
            autoRotateInactivityDelay: 3000,
            showControls: false,
            mouseZoom: false,
            keyboardZoom: false,
            compass: false,
            hfov: 105,
            friction: 0.2
          });
        }).catch(function () {
          holder.className = 'sc-loading';
          holder.textContent = 'The 360° viewer could not load. Please refresh the page.';
        });
      } else if (scene.type === 'kuula' || scene.type === 'google') {
        var frame = document.createElement('iframe');
        frame.src = scene.src;
        frame.title = scene.title || '360° tour';
        frame.setAttribute('allowfullscreen', '');
        frame.setAttribute('data-tour', scene.type);
        if (scene.type === 'kuula') frame.setAttribute('allow', 'xr-spatial-tracking; gyroscope; accelerometer');
        else frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        stage.appendChild(frame);
      } else if (scene.type === 'pan') {
        var wrap = document.createElement('div');
        wrap.className = 'pan-view';
        var img = document.createElement('img');
        img.src = scene.src;
        img.alt = scene.alt || scene.title || '';
        wrap.appendChild(img);
        stage.appendChild(wrap);
      }
    };

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () { started = true; renderScene(tab.getAttribute('data-scene')); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var visible = tabs.filter(function (t) { return !t.hidden; });
        var at = visible.indexOf(tab);
        var next = visible[(at + (e.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
        if (next) { e.preventDefault(); next.focus(); started = true; renderScene(next.getAttribute('data-scene')); }
      });
    });

    var start = function () { if (!started) { started = true; renderScene(currentScene); } };
    if ('IntersectionObserver' in window) {
      var scObserver = new IntersectionObserver(function (entries) {
        if (entries.some(function (en) { return en.isIntersecting; })) { start(); scObserver.disconnect(); }
      }, { rootMargin: '300px 0px' });
      scObserver.observe(showcase);
    } else {
      start();
    }
  }

  /* Gallery lightbox */
  var lightbox = document.querySelector('.lightbox');
  if (lightbox && typeof lightbox.showModal === 'function') {
    var lbImg = lightbox.querySelector('img');
    var lbCaption = lightbox.querySelector('figcaption');
    document.addEventListener('click', function (e) {
      var trigger = e.target.closest('[data-lightbox]');
      if (!trigger) return;
      e.preventDefault();
      var thumb = trigger.querySelector('img');
      lbImg.src = trigger.getAttribute('href');
      lbImg.alt = thumb ? thumb.alt : '';
      lbCaption.textContent = trigger.getAttribute('data-caption') || '';
      lightbox.showModal();
    });
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox || e.target.closest('.lightbox-close')) lightbox.close();
    });
  }

  /* Quote form: opens WhatsApp or the visitor's email app with the details filled in.
     Nothing is stored on this website. */
  var form = document.getElementById('quote-form');
  if (form) {
    var sendVia = 'whatsapp';
    form.querySelectorAll('[data-send]').forEach(function (btn) {
      btn.addEventListener('click', function () { sendVia = btn.getAttribute('data-send'); });
    });

    var buildMessage = function () {
      var data = new FormData(form);
      var fields = [
        ['name', 'Name'],
        ['phone', 'Phone / WhatsApp'],
        ['business', 'Business type'],
        ['location', 'Location'],
        ['tour', 'Tour needed'],
        ['message', 'Details']
      ];
      var lines = ['Hello PANOTECH 3D, I would like a quote for a 360° virtual tour.', ''];
      fields.forEach(function (f) {
        var value = String(data.get(f[0]) || '').trim();
        if (value) lines.push(f[1] + ': ' + value);
      });
      return lines.join('\n');
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;
      var message = buildMessage();
      if (sendVia === 'email') {
        var name = String(new FormData(form).get('name') || '').trim();
        window.location.href = 'mailto:' + EMAIL_TO +
          '?cc=' + encodeURIComponent(EMAIL_CC) +
          '&subject=' + encodeURIComponent('Virtual tour enquiry' + (name ? ' - ' + name : '')) +
          '&body=' + encodeURIComponent(message);
      } else {
        window.open('https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message), '_blank', 'noopener');
      }
      sendVia = 'whatsapp';
    });
  }

  /* Footer year */
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
