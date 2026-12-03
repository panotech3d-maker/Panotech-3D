/* PANOTECH 3D — rotating 3D models for every industry.
   Each element with data-model="..." gets a small 3D scene that turns like a 360° view
   and can be dragged. One shared WebGL canvas draws every visible model, and Three.js
   is only downloaded when a model is about to scroll into view. */
(function () {
  'use strict';

  var stages = Array.prototype.slice.call(document.querySelectorAll('[data-model]'));
  if (!stages.length) return;

  var THREE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var hasWebGL = (function () {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (err) { return false; }
  })();
  if (!hasWebGL) return;

  var started = false;
  var start = function () {
    if (started) return;
    started = true;
    if (window.THREE) { init(); return; }
    var s = document.createElement('script');
    s.src = THREE_URL;
    s.async = true;
    s.onload = init;
    document.head.appendChild(s);
  };

  if ('IntersectionObserver' in window) {
    var watcher = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) { watcher.disconnect(); start(); }
    }, { rootMargin: '400px 0px' });
    stages.forEach(function (el) { watcher.observe(el); });
  } else {
    start();
  }

  function init() {
    var T = window.THREE;
    if (!T) return;

    var canvas = document.createElement('canvas');
    canvas.className = 'model-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    var renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    } catch (err) {
      canvas.remove();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);

    var scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0xc5d3e4, 0.95));
    var sun = new T.DirectionalLight(0xffffff, 0.75);
    sun.position.set(3, 6, 4);
    scene.add(sun);

    var camera = new T.PerspectiveCamera(30, 1.6, 0.1, 60);
    var target = new T.Vector3(0, 1.0, 0);
    var viewDir = new T.Vector3(0, 2.0, 7.0);

    var P = 0.15; /* platform top */
    var GEO = {
      box: new T.BoxGeometry(1, 1, 1),
      cyl: new T.CylinderGeometry(1, 1, 1, 24),
      cone: new T.CylinderGeometry(0, 1, 1, 24),
      pyramid: new T.CylinderGeometry(0, 1, 1, 4),
      prism: new T.CylinderGeometry(1, 1, 1, 3),
      sphere: new T.SphereGeometry(1, 18, 12)
    };
    var lam = function (color, extra) {
      var p = { color: color };
      if (extra) { for (var k in extra) p[k] = extra[k]; }
      return new T.MeshLambertMaterial(p);
    };
    var M = {
      base: lam(0xeef3f9), rim: lam(0x1f6fd6), white: lam(0xf8fafc), paper: lam(0xe4ebf4), light: lam(0xd2dde9),
      mid: lam(0xa5b4c6), steel: lam(0x7d8da2), navy: lam(0x1b3d6e), blue: lam(0x1f6fd6), sky: lam(0x5aaef2),
      pale: lam(0xa9d6f5), glass: lam(0x8ccbf7, { transparent: true, opacity: 0.55 }), wood: lam(0xcf9a62),
      woodDark: lam(0x8c5a34), leaf: lam(0x52b37b), leafDark: lam(0x3a9a64), yellow: lam(0xf4b83a),
      orange: lam(0xf0883c), red: lam(0xd9534f), pink: lam(0xf2a7c3), gold: lam(0xe2b65a),
      water: lam(0x5aaef2, { transparent: true, opacity: 0.85 }), tyre: lam(0x2a3647),
      lamp: new T.MeshBasicMaterial({ color: 0xffe4a8 })
    };

    /* Turntable: round platform with a blue 360° rim and a soft contact shadow */
    var turntable = new T.Group();
    scene.add(turntable);
    var disc = new T.Mesh(new T.CylinderGeometry(2.3, 2.3, 0.15, 64), M.base);
    disc.position.y = 0.075;
    turntable.add(disc);
    var rim = new T.Mesh(new T.TorusGeometry(2.3, 0.03, 8, 96), M.rim);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.15;
    turntable.add(rim);
    var shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    var sctx = shadowCanvas.getContext('2d');
    var grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(11,26,46,0.30)');
    grad.addColorStop(1, 'rgba(11,26,46,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    var shadow = new T.Mesh(new T.PlaneGeometry(3.6, 3.6), new T.MeshBasicMaterial({ map: new T.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = P + 0.002;
    turntable.add(shadow);

    /* Building helpers. y is measured from the platform top. */
    var mk = function (g, geo, m, sx, sy, sz, x, y, z) {
      var o = new T.Mesh(geo, m);
      o.scale.set(sx, sy, sz);
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
    var box = function (g, w, h, d, m, x, y, z) { return mk(g, GEO.box, m, w, h, d, x, P + y + h / 2, z); };
    var cyl = function (g, r, h, m, x, y, z) { return mk(g, GEO.cyl, m, r, h, r, x, P + y + h / 2, z); };
    var cone = function (g, r, h, m, x, y, z) { return mk(g, GEO.cone, m, r, h, r, x, P + y + h / 2, z); };
    var ball = function (g, r, m, x, y, z, squash) { return mk(g, GEO.sphere, m, r, r * (squash || 1), r, x, P + y, z); };
    var wheel = function (g, x, y, z, r) { var w = mk(g, GEO.cyl, M.tyre, r, 0.08, r, x, P + y, z); w.rotation.x = Math.PI / 2; return w; };
    var tree = function (g, x, z, s) {
      s = s || 1;
      cyl(g, 0.05 * s, 0.32 * s, M.woodDark, x, 0, z);
      ball(g, 0.26 * s, M.leaf, x, 0.5 * s, z);
      ball(g, 0.17 * s, M.leafDark, x + 0.1 * s, 0.68 * s, z - 0.05 * s);
    };

    var BUILD = {
      restaurant: function (g) {
        box(g, 2.1, 0.5, 0.42, M.wood, 0, 0, -1.25);
        box(g, 2.2, 0.06, 0.5, M.white, 0, 0.5, -1.25);
        box(g, 2.0, 0.06, 0.2, M.woodDark, 0, 1.0, -1.42);
        for (var b = 0; b < 6; b++) cyl(g, 0.04, 0.18, b % 2 ? M.sky : M.leafDark, -0.75 + b * 0.3, 1.06, -1.42);
        for (var s = 0; s < 3; s++) { cyl(g, 0.03, 0.36, M.steel, -0.6 + s * 0.6, 0, -0.85); cyl(g, 0.13, 0.05, M.navy, -0.6 + s * 0.6, 0.36, -0.85); }
        [[-0.75, 0.25], [0.8, 0.35]].forEach(function (t) {
          cyl(g, 0.05, 0.42, M.steel, t[0], 0, t[1]);
          cyl(g, 0.42, 0.05, M.white, t[0], 0.42, t[1]);
          for (var k = 0; k < 3; k++) {
            var a = k * 2.094 + 0.5;
            var cx = t[0] + Math.cos(a) * 0.62, cz = t[1] + Math.sin(a) * 0.62;
            cyl(g, 0.03, 0.26, M.steel, cx, 0, cz);
            box(g, 0.28, 0.06, 0.28, M.leaf, cx, 0.26, cz).rotation.y = -a;
            box(g, 0.28, 0.32, 0.05, M.leaf, cx + Math.cos(a) * 0.13, 0.32, cz + Math.sin(a) * 0.13).rotation.y = -a + Math.PI / 2;
          }
          cyl(g, 0.01, 0.75, M.steel, t[0], 1.15, t[1]);
          cone(g, 0.18, 0.16, M.navy, t[0], 1.0, t[1]);
          ball(g, 0.06, M.lamp, t[0], 1.0, t[1]);
        });
        cyl(g, 0.14, 0.26, M.white, 1.55, 0, -0.55);
        ball(g, 0.26, M.leaf, 1.55, 0.5, -0.55);
      },

      hotel: function (g) {
        box(g, 3.0, 0.04, 2.5, M.wood, 0, 0, -0.05);
        box(g, 3.0, 0.9, 0.08, M.white, 0, 0, -1.3);
        box(g, 0.08, 0.9, 2.5, M.paper, -1.5, 0, -0.05);
        box(g, 1.0, 0.42, 0.03, M.glass, 0.75, 0.38, -1.25);
        box(g, 1.06, 0.05, 0.05, M.navy, 0.75, 0.35, -1.24);
        box(g, 1.06, 0.05, 0.05, M.navy, 0.75, 0.8, -1.24);
        box(g, 0.05, 0.46, 0.05, M.navy, 0.75, 0.35, -1.24);
        box(g, 1.5, 0.62, 0.08, M.navy, -0.55, 0.04, -1.2);
        box(g, 1.4, 0.28, 1.9, M.woodDark, -0.55, 0.04, -0.25);
        box(g, 1.36, 0.16, 1.85, M.white, -0.55, 0.32, -0.25);
        box(g, 1.38, 0.05, 1.05, M.blue, -0.55, 0.48, 0.15);
        box(g, 0.5, 0.12, 0.28, M.paper, -0.85, 0.48, -0.95);
        box(g, 0.5, 0.12, 0.28, M.paper, -0.25, 0.48, -0.95);
        box(g, 0.34, 0.38, 0.34, M.wood, 0.45, 0.04, -1.0);
        cyl(g, 0.04, 0.22, M.steel, 0.45, 0.42, -1.0);
        cone(g, 0.13, 0.16, M.paper, 0.45, 0.62, -1.0);
        ball(g, 0.05, M.lamp, 0.45, 0.64, -1.0);
        box(g, 0.55, 0.28, 0.5, M.sky, 1.0, 0.04, 0.35);
        box(g, 0.55, 0.42, 0.1, M.sky, 1.0, 0.04, 0.1);
        box(g, 1.2, 0.012, 0.8, M.pale, 0.45, 0.04, 0.75);
        cyl(g, 0.12, 0.22, M.white, 1.25, 0.04, -1.0);
        ball(g, 0.22, M.leaf, 1.25, 0.5, -1.0);
      },

      banquet: function (g) {
        box(g, 2.6, 0.18, 0.7, M.navy, 0, 0, -1.2);
        mk(g, new T.TorusGeometry(0.85, 0.07, 8, 32, Math.PI), M.pale, 1, 1, 1, 0, P + 0.18, -1.35);
        for (var i = 0; i <= 8; i++) {
          var a = i * Math.PI / 8;
          ball(g, 0.09, i % 2 ? M.pink : M.white, Math.cos(a) * 0.85, 0.18 + Math.sin(a) * 0.85, -1.3);
        }
        [[-0.95, 0.0], [0.95, 0.0], [-0.45, 0.95], [0.6, 0.95]].forEach(function (t) {
          cyl(g, 0.36, 0.4, M.white, t[0], 0, t[1]);
          ball(g, 0.08, M.pink, t[0], 0.47, t[1]);
          for (var k = 0; k < 5; k++) {
            var ang = k * 1.2566;
            box(g, 0.15, 0.3, 0.15, M.gold, t[0] + Math.cos(ang) * 0.52, 0, t[1] + Math.sin(ang) * 0.52);
          }
        });
        [-0.5, 0.5].forEach(function (x) {
          cyl(g, 0.01, 0.5, M.steel, x, 1.55, 0.3);
          ball(g, 0.16, M.lamp, x, 1.5, 0.3);
        });
      },

      'real-estate': function (g) {
        box(g, 1.0, 2.3, 1.0, M.white, -0.6, 0, -0.45);
        box(g, 1.06, 0.08, 1.06, M.navy, -0.6, 2.3, -0.45);
        for (var f = 0; f < 7; f++) {
          var y = 0.22 + f * 0.3;
          box(g, 1.04, 0.035, 0.14, M.light, -0.6, y - 0.05, 0.1);
          for (var c = 0; c < 3; c++) {
            box(g, 0.2, 0.17, 0.02, M.glass, -0.9 + c * 0.3, y, 0.06);
            box(g, 0.02, 0.17, 0.2, M.glass, -0.09, y, -0.75 + c * 0.3);
          }
        }
        box(g, 0.95, 0.55, 0.8, M.paper, 0.85, 0, 0.45);
        mk(g, GEO.pyramid, M.blue, 0.78, 0.42, 0.66, 0.85, P + 0.55 + 0.21, 0.45).rotation.y = Math.PI / 4;
        box(g, 0.18, 0.32, 0.02, M.woodDark, 0.85, 0, 0.86);
        box(g, 0.2, 0.16, 0.02, M.glass, 0.55, 0.25, 0.86);
        box(g, 0.2, 0.16, 0.02, M.glass, 1.15, 0.25, 0.86);
        box(g, 0.28, 0.012, 0.75, M.light, 0.85, 0, 1.25);
        tree(g, 1.55, -0.55); tree(g, -1.45, 0.75); tree(g, 0.0, 1.15, 0.8); tree(g, 1.5, 1.05, 0.7);
      },

      corporate: function (g) {
        box(g, 1.05, 2.3, 1.05, M.sky, -0.35, 0, -0.45);
        for (var f = 1; f <= 7; f++) box(g, 1.09, 0.04, 1.09, M.white, -0.35, f * 0.3 - 0.02, -0.45);
        [-0.6, -0.35, -0.1].forEach(function (x) { box(g, 0.03, 2.3, 0.03, M.white, x, 0, 0.09); });
        box(g, 0.55, 0.2, 0.55, M.white, -0.35, 2.3, -0.45);
        cyl(g, 0.02, 0.3, M.steel, -0.35, 2.5, -0.45);
        box(g, 1.4, 0.6, 0.85, M.white, 0.85, 0, 0.45);
        box(g, 1.3, 0.34, 0.02, M.glass, 0.85, 0.1, 0.88);
        box(g, 1.46, 0.05, 0.9, M.navy, 0.85, 0.6, 0.45);
        box(g, 0.6, 0.04, 0.35, M.navy, -0.35, 0.42, 0.3);
        tree(g, -1.45, 0.75); tree(g, -1.6, -0.35, 0.8); tree(g, 1.65, -0.6, 0.8);
      },

      retail: function (g) {
        box(g, 2.7, 0.05, 1.8, M.paper, 0, 0, 0);
        box(g, 2.7, 1.15, 0.08, M.white, 0, 0.05, -0.9);
        box(g, 1.3, 0.3, 0.06, M.blue, 0, 1.25, -0.88);
        box(g, 2.7, 1.1, 0.03, M.glass, 0, 0.05, 0.9);
        box(g, 0.03, 1.1, 1.8, M.glass, -1.35, 0.05, 0);
        [-1.35, 0, 1.35].forEach(function (x) { box(g, 0.05, 1.15, 0.05, M.navy, x, 0.05, 0.9); });
        box(g, 2.75, 0.05, 0.05, M.navy, 0, 1.15, 0.9);
        cyl(g, 0.7, 0.04, M.light, 0.15, 0.05, 0.1);
        box(g, 1.05, 0.22, 0.48, M.blue, 0.15, 0.18, 0.1);
        box(g, 0.58, 0.2, 0.42, M.pale, 0.08, 0.4, 0.1);
        [[-0.2, -0.25], [-0.2, 0.25], [0.5, -0.25], [0.5, 0.25]].forEach(function (w) { wheel(g, w[0], 0.2, 0.1 + w[1], 0.11); });
        box(g, 0.7, 0.16, 0.35, M.red, -0.85, 0.12, -0.45);
        box(g, 0.38, 0.14, 0.3, M.pale, -0.9, 0.28, -0.45);
        [[-1.08, -0.18], [-1.08, 0.18], [-0.62, -0.18], [-0.62, 0.18]].forEach(function (w) { wheel(g, w[0], 0.14, -0.45 + w[1], 0.08); });
        cyl(g, 0.12, 0.22, M.white, 1.15, 0.05, -0.6);
        ball(g, 0.2, M.leaf, 1.15, 0.47, -0.6);
      },

      manufacturing: function (g) {
        box(g, 1.9, 0.8, 1.2, M.white, -0.25, 0, -0.15);
        for (var i = 0; i < 3; i++) {
          box(g, 0.66, 0.05, 1.22, M.sky, -0.88 + i * 0.63, 0.88, -0.15).rotation.z = 0.32;
          box(g, 0.03, 0.2, 1.2, M.glass, -0.58 + i * 0.63, 0.8, -0.15);
        }
        box(g, 0.42, 0.48, 0.02, M.navy, -0.7, 0, 0.46);
        box(g, 0.42, 0.48, 0.02, M.navy, -0.15, 0, 0.46);
        for (i = 0; i < 4; i++) box(g, 0.24, 0.1, 0.02, M.glass, -0.95 + i * 0.47, 0.58, 0.46);
        cyl(g, 0.12, 1.65, M.light, 0.95, 0, -0.65); cyl(g, 0.125, 0.12, M.blue, 0.95, 1.38, -0.65);
        cyl(g, 0.1, 1.3, M.light, 1.3, 0, -0.3); cyl(g, 0.105, 0.1, M.blue, 1.3, 1.08, -0.3);
        cyl(g, 0.3, 0.65, M.paper, 1.05, 0, 0.75); ball(g, 0.3, M.paper, 1.05, 0.65, 0.75, 0.4);
        cyl(g, 0.24, 0.55, M.paper, 1.6, 0, 0.3); ball(g, 0.24, M.paper, 1.6, 0.55, 0.3, 0.4);
        mk(g, GEO.cyl, M.steel, 0.04, 0.6, 0.04, 0.55, P + 0.5, 0.75).rotation.z = Math.PI / 2;
        box(g, 0.3, 0.2, 0.3, M.wood, -1.35, 0, 0.75); box(g, 0.3, 0.2, 0.3, M.wood, -1.35, 0.2, 0.75);
        box(g, 0.32, 0.25, 0.22, M.yellow, -0.85, 0, 0.95); box(g, 0.04, 0.45, 0.04, M.steel, -0.67, 0, 0.95);
      },

      shipyard: function (g) {
        cyl(g, 2.22, 0.03, M.water, 0, 0, 0);
        box(g, 3.0, 0.22, 0.55, M.light, 0, 0, -1.35);
        box(g, 2.1, 0.32, 0.56, M.red, -0.1, 0.02, 0.25);
        box(g, 2.1, 0.24, 0.56, M.navy, -0.1, 0.34, 0.25);
        box(g, 0.4, 0.32, 0.4, M.red, 0.95, 0.02, 0.25).rotation.y = Math.PI / 4;
        box(g, 0.4, 0.24, 0.4, M.navy, 0.95, 0.34, 0.25).rotation.y = Math.PI / 4;
        var colours = [M.orange, M.blue, M.white, M.yellow, M.sky];
        for (var i = 0; i < 5; i++) {
          box(g, 0.26, 0.16, 0.22, colours[i], -0.55 + i * 0.28, 0.58, 0.13);
          box(g, 0.26, 0.16, 0.22, colours[(i + 2) % 5], -0.55 + i * 0.28, 0.58, 0.37);
        }
        box(g, 0.38, 0.42, 0.46, M.white, -0.95, 0.58, 0.25);
        box(g, 0.4, 0.06, 0.48, M.navy, -0.95, 0.9, 0.25);
        cyl(g, 0.07, 0.24, M.blue, -1.05, 1.0, 0.25);
        [-0.25, 0.95].forEach(function (z) { box(g, 0.08, 1.55, 0.08, M.yellow, 0.45, 0, z); });
        box(g, 0.1, 0.1, 1.38, M.yellow, 0.45, 1.55, 0.35);
        cyl(g, 0.01, 0.55, M.steel, 0.45, 1.0, 0.35);
        box(g, 0.24, 0.14, 0.2, M.orange, 0.45, 0.86, 0.35);
        box(g, 0.12, 1.35, 0.12, M.yellow, -1.15, 0.22, -1.35);
        box(g, 1.1, 0.07, 0.07, M.yellow, -0.7, 1.5, -1.35);
        box(g, 0.2, 0.15, 0.14, M.steel, -1.35, 1.42, -1.35);
      },

      warehouse: function (g) {
        box(g, 2.0, 0.85, 1.25, M.white, -0.15, 0, -0.45);
        mk(g, GEO.cyl, M.sky, 0.3, 2.04, 0.63, -0.15, P + 0.85, -0.45).rotation.z = Math.PI / 2;
        for (var i = 0; i < 3; i++) box(g, 0.4, 0.5, 0.02, M.navy, -0.75 + i * 0.6, 0.18, 0.18);
        box(g, 2.0, 0.18, 0.32, M.light, -0.15, 0, 0.35);
        box(g, 1.05, 0.46, 0.42, M.paper, 0.35, 0.12, 1.15);
        box(g, 0.34, 0.38, 0.42, M.blue, 1.07, 0.12, 1.15);
        box(g, 0.02, 0.14, 0.36, M.glass, 1.245, 0.32, 1.15);
        [[-0.05, 0.95], [-0.05, 1.35], [0.55, 0.95], [0.55, 1.35], [1.1, 0.95], [1.1, 1.35]].forEach(function (w) { wheel(g, w[0], 0.11, w[1], 0.1); });
        box(g, 0.32, 0.22, 0.32, M.wood, -1.45, 0, 0.55);
        box(g, 0.32, 0.22, 0.32, M.wood, -1.45, 0.22, 0.55);
        box(g, 0.32, 0.22, 0.32, M.wood, -1.05, 0, 0.75);
        tree(g, 1.55, -0.75, 0.8);
      },

      construction: function (g) {
        var xs = [-0.95, -0.3, 0.35], zs = [-0.75, -0.05];
        for (var f = 0; f < 3; f++) {
          var y = f * 0.55;
          box(g, 1.55, 0.06, 1.0, M.light, -0.3, y, -0.4);
          xs.forEach(function (x) {
            zs.forEach(function (z) {
              if (f === 2 && x > 0) return;
              box(g, 0.07, 0.49, 0.07, M.mid, x, y + 0.06, z);
            });
          });
        }
        box(g, 0.8, 0.06, 1.0, M.light, -0.68, 1.65, -0.4);
        box(g, 1.55, 0.49, 0.04, M.white, -0.3, 0.06, 0.1);
        [-0.8, -0.3, 0.2].forEach(function (x) { box(g, 0.28, 0.2, 0.02, M.glass, x, 0.2, 0.12); });
        for (var k = 0; k < 4; k++) box(g, 0.03, 1.6, 0.03, M.orange, -1.0 + k * 0.48, 0, 0.3);
        box(g, 1.5, 0.03, 0.03, M.orange, -0.28, 0.8, 0.3);
        box(g, 1.5, 0.03, 0.03, M.orange, -0.28, 1.35, 0.3);
        box(g, 0.12, 2.25, 0.12, M.yellow, 1.15, 0, -0.75);
        box(g, 2.1, 0.08, 0.08, M.yellow, 0.45, 2.25, -0.75);
        box(g, 0.25, 0.2, 0.16, M.steel, 1.62, 2.12, -0.75);
        box(g, 0.16, 0.16, 0.16, M.white, 1.15, 2.08, -0.62);
        cyl(g, 0.008, 0.75, M.steel, -0.25, 1.5, -0.75);
        box(g, 0.28, 0.12, 0.16, M.orange, -0.25, 1.38, -0.75);
        for (k = 0; k < 3; k++) box(g, 0.42, 0.14, 0.05, k % 2 ? M.white : M.red, -0.9 + k * 0.45, 0, 0.95);
        ball(g, 0.38, M.wood, 1.2, 0, 0.85, 0.45);
      },

      hospital: function (g) {
        box(g, 1.6, 1.2, 0.9, M.white, -0.2, 0, -0.45);
        box(g, 0.75, 0.8, 1.25, M.white, 1.0, 0, -0.25);
        [0.55, 0.85].forEach(function (y) { box(g, 1.45, 0.14, 0.02, M.glass, -0.2, y, 0.01); });
        [0.3, 0.55].forEach(function (y) { box(g, 0.02, 0.13, 1.1, M.glass, 1.385, y, -0.25); });
        box(g, 0.36, 0.11, 0.06, M.blue, -0.2, 1.34, -0.02);
        box(g, 0.11, 0.36, 0.06, M.blue, -0.2, 1.22, -0.02);
        box(g, 0.7, 0.05, 0.4, M.navy, -0.2, 0.42, 0.18);
        box(g, 0.36, 0.38, 0.02, M.glass, -0.2, 0, 0.01);
        cyl(g, 0.26, 0.01, M.light, 1.0, 0.8, -0.25);
        box(g, 0.55, 0.26, 0.26, M.white, 0.85, 0.08, 0.95);
        box(g, 0.56, 0.05, 0.27, M.blue, 0.85, 0.2, 0.95);
        box(g, 0.02, 0.1, 0.22, M.glass, 1.12, 0.22, 0.95);
        [[0.66, 0.83], [0.66, 1.07], [1.04, 0.83], [1.04, 1.07]].forEach(function (w) { wheel(g, w[0], 0.08, w[1], 0.07); });
        tree(g, -1.5, 0.6); tree(g, -1.45, -0.6, 0.8);
      },

      education: function (g) {
        box(g, 1.9, 0.75, 0.8, M.paper, 0, 0, -0.55);
        box(g, 1.95, 0.06, 0.85, M.navy, 0, 0.75, -0.55);
        box(g, 1.0, 0.06, 0.35, M.light, 0, 0, -0.02);
        for (var i = 0; i < 4; i++) cyl(g, 0.045, 0.72, M.white, -0.36 + i * 0.24, 0.06, -0.02);
        box(g, 1.0, 0.06, 0.32, M.white, 0, 0.78, -0.05);
        mk(g, GEO.prism, M.blue, 0.45, 0.25, 0.45, 0, P + 0.84 + 0.225, -0.1).rotation.x = -Math.PI / 2;
        [-0.78, -0.58, 0.58, 0.78].forEach(function (x) { box(g, 0.14, 0.24, 0.02, M.glass, x, 0.3, -0.14); });
        cyl(g, 0.015, 1.3, M.steel, 1.25, 0, 0.55);
        box(g, 0.32, 0.2, 0.01, M.blue, 1.42, 1.02, 0.55);
        box(g, 0.4, 0.012, 1.0, M.light, 0, 0, 0.62);
        tree(g, -1.4, 0.55); tree(g, 1.55, -0.5, 0.8); tree(g, -1.5, -0.6, 0.75);
      }
    };

    var groups = {};
    var groupFor = function (name) {
      if (groups[name]) return groups[name];
      if (!BUILD[name]) return null;
      var g = new T.Group();
      BUILD[name](g);
      g.visible = false;
      turntable.add(g);
      groups[name] = g;
      return g;
    };

    var states = stages.map(function (el, i) {
      var st = { el: el, name: el.getAttribute('data-model'), angle: 0.6 + i * 0.9, dragging: false, moved: 0, lastX: 0 };
      el.addEventListener('pointerdown', function (e) {
        st.dragging = true;
        st.moved = 0;
        st.lastX = e.clientX;
        if (e.pointerType === 'mouse') e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* not supported */ }
      });
      el.addEventListener('pointermove', function (e) {
        if (!st.dragging) return;
        var dx = e.clientX - st.lastX;
        st.lastX = e.clientX;
        st.moved += Math.abs(dx);
        st.angle += dx * 0.012;
      });
      var stop = function () { st.dragging = false; };
      el.addEventListener('pointerup', stop);
      el.addEventListener('pointercancel', stop);
      el.addEventListener('click', function (e) {
        if (st.moved > 6) { e.preventDefault(); e.stopPropagation(); }
      });
      if (groupFor(st.name)) el.classList.add('is-3d');
      return st;
    });

    var isRevealed = function (el) {
      if (!document.documentElement.classList.contains('js')) return true;
      var r = el.closest('[data-reveal]');
      return !r || r.classList.contains('is-visible');
    };

    var last = 0;
    var frame = function (now) {
      requestAnimationFrame(frame);
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      var w = window.innerWidth, h = window.innerHeight;
      var size = renderer.getSize(new T.Vector2());
      if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);

      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);

      states.forEach(function (st) {
        var g = groups[st.name];
        if (!g) return;
        var r = st.el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > h || r.right < 0 || r.left > w) return;
        if (!isRevealed(st.el)) return;
        if (!st.dragging && !reduceMotion) st.angle += dt * 0.35;
        for (var k in groups) groups[k].visible = (groups[k] === g);
        turntable.rotation.y = st.angle;
        var aspect = r.width / r.height;
        camera.aspect = aspect;
        camera.position.copy(viewDir).multiplyScalar(Math.max(1, 1.45 / aspect)).add(target);
        camera.lookAt(target);
        camera.updateProjectionMatrix();
        var bottom = h - r.bottom;
        renderer.setViewport(r.left, bottom, r.width, r.height);
        renderer.setScissor(r.left, bottom, r.width, r.height);
        renderer.render(scene, camera);
      });
    };
    requestAnimationFrame(frame);
  }
})();
