const transitionEngineUtils = window.TransitionUtils;

// ── Stripe helper ──────────────────────────────────────────────────────────
function makeStripes(container, n, color = "#030409", direction = "row") {
  const wrap = document.createElement("div");
  Object.assign(wrap.style, {
    position:"absolute", inset:"0", display:"flex", flexDirection: direction,
    zIndex:"10", pointerEvents:"none", overflow:"hidden"
  });
  const stripes = Array.from({ length: n }, () => {
    const s = document.createElement("div");
    Object.assign(s.style, {
      flex:"1", background: color,
      transform:"translateZ(0)", backfaceVisibility:"hidden"
    });
    wrap.appendChild(s);
    return s;
  });
  container.appendChild(wrap);
  return { wrap, stripes };
}

// ── Grid helper (mosaic / pixel / checkerboard effects) ────────────────────
function makeGrid(container, rows, cols, color = "#030409") {
  const wrap = document.createElement("div");
  Object.assign(wrap.style, {
    position:"absolute", inset:"0", display:"grid",
    gridTemplateRows:`repeat(${rows}, 1fr)`,
    gridTemplateColumns:`repeat(${cols}, 1fr)`,
    zIndex:"10", pointerEvents:"none", overflow:"hidden"
  });
  const cells = [];
  for (let i = 0; i < rows * cols; i++) {
    const c = document.createElement("div");
    Object.assign(c.style, {
      background: color,
      transform:"translateZ(0)", backfaceVisibility:"hidden"
    });
    wrap.appendChild(c);
    cells.push(c);
  }
  container.appendChild(wrap);
  return { wrap, cells };
}

// ── Wave-front polygon helper ──────────────────────────────────────────────
// Builds a polygon whose leading edge is a sine wave. `front` is the wave's
// horizontal position as a fraction of the viewport (may exceed 0..1 to sit
// fully off-screen). The point count is fixed, so fromTo() morphs stay
// reverse-safe.
// NOTE: values are rounded to integers — GSAP's complex-string interpolation
// fails to tick-render long decimal polygons (it freezes then snaps), while
// integer polygons interpolate perfectly. Visually identical at this scale.
function wavePoly(front, amp = 9, teeth = 8) {
  const pts = ["0% 0%"];
  for (let i = 0; i <= teeth; i++) {
    const y = Math.round((i / teeth) * 100);
    const x = Math.round(front * 100 + Math.sin((i / teeth) * Math.PI * 2) * amp);
    pts.push(`${x}% ${y}%`);
  }
  pts.push("0% 100%");
  return `polygon(${pts.join(", ")})`;
}

// ── Cover helper ───────────────────────────────────────────────────────────
// A full-viewport, pointer-transparent layer that sits above the page content
// (z-index 10, like the stripes) and hidden from assistive tech. `extra` overrides/extends the inline styles.
function makeCover(container, color = "#030409", extra = {}) {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");          // decorative — keep injected text (T116, T117) away from screen readers
  Object.assign(el.style, {
    position:"absolute", inset:"0", background: color,
    zIndex:"10", pointerEvents:"none",
    transform:"translateZ(0)", backfaceVisibility:"hidden",
    ...extra
  });
  container.appendChild(el);
  return el;
}

// ── Seeded random ──────────────────────────────────────────────────────────
// Tiny deterministic PRNG (mulberry32). "Random" layouts then look identical
// on every run, which keeps screenshots, tests and bug reports reproducible.
function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Grid path helpers ──────────────────────────────────────────────────────
// Both return cell indices (row-major, as produced by makeGrid) in visiting
// order. rankOf() inverts that into "when does cell i go?" for stagger maths.
function spiralOrder(rows, cols) {              // clockwise, outside → in
  const order = [];
  let top = 0, bottom = rows - 1, left = 0, right = cols - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) order.push(top * cols + c);
    for (let r = top + 1; r <= bottom; r++) order.push(r * cols + right);
    if (top < bottom) for (let c = right - 1; c >= left; c--) order.push(bottom * cols + c);
    if (left < right) for (let r = bottom - 1; r > top; r--) order.push(r * cols + left);
    top++; bottom--; left++; right--;
  }
  return order;
}

function serpentineOrder(rows, cols) {          // left→right, then right→left…
  const order = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) order.push(r * cols + (r % 2 === 0 ? k : cols - 1 - k));
  }
  return order;
}

function rankOf(order) {
  const rank = [];
  order.forEach((cell, pos) => { rank[cell] = pos; });
  return rank;
}

// ── Honeycomb helper ───────────────────────────────────────────────────────
// Pointy-top hexagon tiles that tile the whole container. Tiles are sized in %
// of the container (computed once, at creation). `dist[i]` is each tile's
// distance from the centre, normalised to 0…1, for centre-out / edge-in stagger.
function makeHoneycomb(container, minTile = 110, color = "#030409") {
  const W = container.clientWidth  || window.innerWidth;
  const H = container.clientHeight || window.innerHeight;
  const cw = Math.max(minTile, W / 12);          // tile width
  const ch = cw * 2 / Math.sqrt(3);              // tile height (regular hexagon)
  const pitch = ch * 0.75;                       // vertical distance between rows
  const nc = Math.ceil(W / 2 / cw) + 1, nr = Math.ceil(H / 2 / pitch) + 1;
  const wrap = makeCover(container, "transparent", { overflow:"hidden" });
  const tiles = [], raw = [];
  for (let r = -nr; r <= nr; r++) {
    for (let c = -nc; c <= nc; c++) {
      const cx = W / 2 + (c + (Math.abs(r) % 2 ? 0.5 : 0)) * cw;
      const cy = H / 2 + r * pitch;
      if (cx + cw / 2 <= 0 || cx - cw / 2 >= W || cy + ch / 2 <= 0 || cy - ch / 2 >= H) continue;
      const t = document.createElement("div");
      Object.assign(t.style, {
        position:"absolute", background: color,
        left:`${((cx - cw / 2) / W * 100).toFixed(3)}%`, top:`${((cy - ch / 2) / H * 100).toFixed(3)}%`,
        width:`${(cw / W * 100).toFixed(3)}%`, height:`${(ch / H * 100).toFixed(3)}%`,
        clipPath:"polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
        transform:"translateZ(0)", backfaceVisibility:"hidden",
      });
      wrap.appendChild(t);
      tiles.push(t);
      raw.push(Math.hypot(cx - W / 2, cy - H / 2));
    }
  }
  const max = Math.max(...raw) || 1;
  return { wrap, tiles, dist: raw.map((d) => d / max) };
}

// ── Gooey (metaball) filter helper ─────────────────────────────────────────
// Injects an inline SVG filter (blur + alpha contrast) so that touching shapes
// melt into one another. Apply it with `el.style.filter = goo.css`. If a
// browser ignores SVG filters the shapes simply don't merge — still a valid cover.
function makeGooFilter(container, blur = 12) {
  makeGooFilter.n = (makeGooFilter.n || 0) + 1;
  const id = `swap-goo-${makeGooFilter.n}`;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("aria-hidden", "true");
  Object.assign(svg.style, { position:"absolute", pointerEvents:"none" });
  svg.innerHTML =
    `<defs><filter id="${id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="b"/>` +
    `<feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11"/>` +
    `</filter></defs>`;
  container.appendChild(svg);
  return { css:`url(#${id})`, remove: () => { if (svg.parentNode) svg.parentNode.removeChild(svg); } };
}

// ── Soft-edge (feathered) mask helper ──────────────────────────────────────
// Applies a gradient as a CSS mask. The unprefixed and -webkit- properties are
// both set so it works across the whole browser matrix.
function setSoftMask(el, gradient) {
  el.style.setProperty("-webkit-mask-image", gradient);
  el.style.setProperty("mask-image", gradient);
}

// ── Clock-wipe geometry ────────────────────────────────────────────────────
// Perimeter vertices of the viewport rectangle (aspect ratio `ar`), clockwise
// from 12 o'clock: every `stepDeg` degrees plus the four corners, so each
// consecutive pair lies on a single edge. Each entry is [fraction, x%, y%].
function clockVertices(ar, stepDeg = 15) {
  const angles = new Set();
  for (let d = 0; d < 360; d += stepDeg) angles.add(d);
  const corner = Math.atan2(ar, 1) * 180 / Math.PI;   // top-right corner, from vertical
  [corner, 180 - corner, 180 + corner, 360 - corner].forEach((d) => angles.add(+d.toFixed(4)));
  const list = [...angles].sort((a, b) => a - b);
  list.push(360);
  return list.map((deg) => {
    const rad = deg * Math.PI / 180;
    const dx = Math.sin(rad), dy = -Math.cos(rad);    // unit direction, y grows downwards
    const t = Math.min(
      Math.abs(dx) > 1e-9 ? (ar / 2) / Math.abs(dx) : Infinity,
      Math.abs(dy) > 1e-9 ? 0.5 / Math.abs(dy) : Infinity
    );
    return [deg / 360, +(50 + (t * dx / ar) * 100).toFixed(3), +(50 + t * dy * 100).toFixed(3)];
  });
}

// Polygon for a clock hand that has swept `a` (0…1) of a full turn. The point
// count never changes: vertices the hand has not reached yet sit on the hand.
function clockPoly(verts, a) {
  let k = 0;
  while (k < verts.length - 1 && verts[k + 1][0] <= a) k++;
  const [f0, x0, y0] = verts[k];
  const [f1, x1, y1] = verts[Math.min(k + 1, verts.length - 1)];
  const u = f1 > f0 ? Math.min(1, Math.max(0, (a - f0) / (f1 - f0))) : 0;
  const hand = `${(x0 + (x1 - x0) * u).toFixed(2)}% ${(y0 + (y1 - y0) * u).toFixed(2)}%`;
  const pts = ["50% 50%"];
  for (let i = 0; i < verts.length; i++) pts.push(i <= k ? `${verts[i][1]}% ${verts[i][2]}%` : hand);
  return `polygon(${pts.join(", ")})`;
}


// ── Triangle-tiling helper ─────────────────────────────────────────────────
// Triangles that tile the container, alternating up / down, sized in % of the
// container (computed once, at creation). Each tile gets a tone from `tones`
// (picked with the supplied seeded `rng`); `ups[i]` says whether tile i points up.
function makeTriangles(container, rng, minTile = 120, tones = ["#030409"]) {
  const W = container.clientWidth  || window.innerWidth;
  const H = container.clientHeight || window.innerHeight;
  const w = Math.max(minTile, W / 11);               // triangle base
  const h = w * Math.sqrt(3) / 2;                    // triangle height
  const cols = Math.ceil(W / (w / 2)) + 2, rows = Math.ceil(H / h) + 1;
  const wrap = makeCover(container, "transparent", { overflow:"hidden" });
  const tris = [], ups = [];
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < cols; i++) {
      const up = (i + r) % 2 === 0;
      const t = document.createElement("div");
      Object.assign(t.style, {
        position:"absolute", background: tones[Math.floor(rng() * tones.length)],
        left:`${((i * w / 2 - w / 2) / W * 100).toFixed(3)}%`, top:`${(r * h / H * 100).toFixed(3)}%`,
        width:`${(w / W * 100).toFixed(3)}%`, height:`${(h / H * 100 + 0.3).toFixed(3)}%`,
        clipPath: up ? "polygon(50% 0%, 100% 100%, 0% 100%)" : "polygon(0% 0%, 100% 0%, 50% 100%)",
        transform:"translateZ(0)", backfaceVisibility:"hidden"
      });
      wrap.appendChild(t);
      tris.push(t);
      ups.push(up);
    }
  }
  return { wrap, tris, ups };
}

// ── Timeline factory ───────────────────────────────────────────────────────
function buildTimeline(id, nodes, container) {
  const { bg, accent, overlay, mask, contentItems, tags } = nodes;
  const cleanups = [];

  const tl = gsap.timeline({ paused: true, defaults: { duration: 0.9, ease: "power3.out", force3D: true } });

  const stdContent = (t = 0.22) => {
    tl.add(() => {
      const isForward = tl.timeScale() > 0;
      const title = document.querySelector('.title');
      const copy = document.querySelector('.copy');
      const eyebrow = document.querySelector('.eyebrow');
      if (title && copy && eyebrow) {
        if (isForward) {
          eyebrow.textContent = "Awwwards-Grade Architecture";
          title.innerHTML = "Seamless Page Load,<br>Dynamic Content Swap";
          copy.textContent = "The transition layer successfully obscured the viewport, allowing the application to inject new DOM states invisibly. Reverse to go back.";
        } else {
          eyebrow.textContent = "Page Transition Plugin Demo";
          title.innerHTML = "Full Screen, Page transition,<br>GSAP Timelines";
          copy.innerHTML = "Every card triggers a unique transition with a consistent API: <code>play</code>, <code>reverse</code>, <code>kill</code>.";
        }
      }
    }, Math.max(0, t - 0.05));

    tl.fromTo(contentItems, { yPercent: 12, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.06, duration: 0.7, ease: "expo.out" }, t);
    tl.fromTo(tags, { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, stagger: 0.04, duration: 0.5, ease: "back.out(1.8)" }, t + 0.12);
  };

  // Accent helper — safe opacity-only to avoid mix-blend-mode distortion
  const accentFade = (t = 0) => tl.fromTo(accent, { opacity: 0 }, { opacity: 0.78, duration: 1.0 }, t);

  switch (id) {

    // ── 1 · Drift In ───────────────────────────────────────────────────────
    case 1:
      tl.fromTo(mask, { clipPath:"inset(0 100% 0 0)" }, { clipPath:"inset(0 0% 0 0)", duration:0.92, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.18, xPercent:4 }, { scale:1, xPercent:0, duration:1.2, ease:"expo.out" }, 0);
      accentFade(0.1); stdContent(0.28);
      break;

    // ── 2 · Rise Up ───────────────────────────────────────────────────────
    case 2:
      tl.fromTo(mask, { clipPath:"inset(0 0 100% 0)" }, { clipPath:"inset(0 0 0% 0)", duration:0.95, ease:"expo.inOut" }, 0)
        .fromTo(bg, { yPercent:22, scale:1.1 }, { yPercent:0, scale:1, duration:1.15, ease:"power4.out" }, 0.04);
      accentFade(0.1); stdContent(0.3);
      break;

    // ── 3 · Slide Left ────────────────────────────────────────────────────
    case 3:
      tl.fromTo(mask, { clipPath:"inset(0 0 0 100%)" }, { clipPath:"inset(0 0 0 0%)", duration:0.9, ease:"power4.inOut" }, 0)
        .fromTo(bg, { rotation:-2, xPercent:6, scale:1.06 }, { rotation:0, xPercent:0, scale:1, duration:1.1, ease:"expo.out" }, 0.02);
      accentFade(0.08);
      tl.fromTo(contentItems, { xPercent:-18, opacity:0 }, { xPercent:0, opacity:1, stagger:0.07, duration:0.7 }, 0.26);
      tl.fromTo(tags, { xPercent:14, opacity:0 }, { xPercent:0, opacity:1, stagger:0.05, duration:0.44 }, 0.38);
      break;

    // ── 4 · Drop Down ─────────────────────────────────────────────────────
    case 4:
      tl.fromTo(mask, { clipPath:"inset(100% 0 0 0)" }, { clipPath:"inset(0% 0 0 0)", duration:0.88, ease:"expo.inOut" }, 0)
        .fromTo(bg, { yPercent:-18, scale:1.07 }, { yPercent:0, scale:1, duration:1.08, ease:"power4.out" }, 0.04);
      accentFade(0.08); stdContent(0.28);
      break;

    // ── 5 · Unshutter ─────────────────────────────────────────────────────
    case 5: {
      const { wrap, stripes } = makeStripes(container, 8);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { scaleX:0, transformOrigin:"left center" });
      tl.to(stripes, { scaleX:1, duration:0.45, stagger:0.05, ease:"power3.inOut" }, 0)
        .set(stripes, { transformOrigin:"right center" })
        .to(stripes, { scaleX:0, duration:0.45, stagger:0.05, ease:"power3.inOut" })
        .fromTo(bg, { scale:0.94 }, { scale:1, duration:1, ease:"expo.out" }, 0.5);
      accentFade(0.6); stdContent(0.65);
      break;
    }

    // ── 6 · Iris Expand ───────────────────────────────────────────────────
    case 6:
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(150% at 50% 50%)", duration:0.95, ease:"expo.out" }, 0)
        .fromTo(bg, { scale:1.18, rotation:1.2 }, { scale:1, rotation:0, duration:1.12, ease:"power4.out" }, 0.04);
      accentFade(0.08); stdContent(0.26);
      break;

    // ── 7 · Split Center ──────────────────────────────────────────────────
    case 7:
      tl.fromTo(mask, { clipPath:"inset(0 50% 0 50%)" }, { clipPath:"inset(0 0% 0 0%)", duration:0.9, ease:"power4.inOut" }, 0)
        .fromTo(bg, { xPercent:-8 }, { xPercent:0, duration:1, ease:"expo.out" }, 0.02);
      accentFade(0.06); stdContent(0.28);
      break;

    // ── 8 · Blind Expand ──────────────────────────────────────────────────
    case 8:
      tl.fromTo(mask, { clipPath:"polygon(0% 50%, 100% 50%, 100% 50%, 0% 50%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:0.9, ease:"power4.inOut" }, 0)
        .fromTo(bg, { yPercent:10, rotation:-0.8 }, { yPercent:0, rotation:0, duration:1.04, ease:"expo.out" }, 0.03);
      accentFade(0.06); stdContent(0.28);
      break;

    // ── 9 · Flicker Wipe ──────────────────────────────────────────────────
    case 9:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.65, ease:"power2.inOut" }, 0)
        .to(mask, { opacity:0.15, duration:0.12 }, 0.68)
        .to(mask, { opacity:1,    duration:0.12 }, 0.82)
        .to(mask, { opacity:0.2,  duration:0.1  }, 0.96)
        .to(mask, { opacity:1,    duration:0.14 }, 1.08)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.32);
      break;

    // ── 10 · Pull Through ─────────────────────────────────────────────────
    case 10:
      tl.fromTo(mask, { clipPath:"inset(0 0 0 100%)" }, { clipPath:"inset(0 0 0 0%)", duration:0.9, ease:"power4.inOut" }, 0)
        .fromTo(bg, { xPercent:-14, scale:1.08 }, { xPercent:0, scale:1, duration:1.08, ease:"expo.out" }, 0.04);
      accentFade(0.1);
      tl.fromTo(contentItems, { yPercent:18, opacity:0, rotate:0.5 }, { yPercent:0, opacity:1, rotate:0, stagger:0.06, duration:0.68 }, 0.25);
      tl.fromTo(tags, { yPercent:12, opacity:0 }, { yPercent:0, opacity:1, stagger:0.04, duration:0.44 }, 0.36);
      break;

    // ── 11 · Corner Iris ──────────────────────────────────────────────────
    case 11:
      tl.fromTo(mask, { clipPath:"circle(0% at 15% 85%)" }, { clipPath:"circle(160% at 15% 85%)", duration:0.95, ease:"expo.out" }, 0)
        .fromTo(bg, { xPercent:6, yPercent:-6 }, { xPercent:0, yPercent:0, duration:1.06, ease:"power4.out" }, 0.05);
      accentFade(0.1); stdContent(0.28);
      break;

    // ── 12 · Scale Bloom ──────────────────────────────────────────────────
    case 12:
      tl.fromTo(mask, { clipPath:"inset(0% 0% 100% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.9, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.16 }, { scale:1, duration:1.14, ease:"power4.out" }, 0.06);
      accentFade(0.08);
      tl.fromTo(contentItems, { yPercent:26, opacity:0 }, { yPercent:0, opacity:1, stagger:0.06, duration:0.72, ease:"power4.out" }, 0.3);
      tl.fromTo(tags, { scale:1.14, opacity:0 }, { scale:1, opacity:1, stagger:0.04, duration:0.46 }, 0.42);
      break;

    // ── 13 · Poly Reveal ──────────────────────────────────────────────────
    case 13:
      tl.fromTo(mask, { clipPath:"polygon(50% 0%, 50% 0%, 50% 100%, 50% 100%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:0.9, ease:"power4.inOut" }, 0)
        .fromTo(bg, { rotation:1.5, scale:1.06 }, { rotation:0, scale:1, duration:1.06, ease:"expo.out" }, 0.04);
      accentFade(0.08); stdContent(0.28);
      break;

    // ── 14 · Bottom Lift ──────────────────────────────────────────────────
    case 14:
      tl.fromTo(mask, { clipPath:"inset(100% 0% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.9, ease:"expo.inOut" }, 0)
        .fromTo(bg, { yPercent:-20, rotation:-1.1 }, { yPercent:0, rotation:0, duration:1.1, ease:"power4.out" }, 0.02);
      accentFade(0.06);
      tl.fromTo(contentItems, { xPercent:20, opacity:0 }, { xPercent:0, opacity:1, stagger:0.06, duration:0.68 }, 0.28);
      tl.fromTo(tags, { xPercent:-14, opacity:0 }, { xPercent:0, opacity:1, stagger:0.04, duration:0.44 }, 0.4);
      break;

    // ── 15 · Curtain Down ─────────────────────────────────────────────────
    case 15: {
      const { wrap, stripes } = makeStripes(container, 6);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { scaleY:0, transformOrigin:"top center" });
      tl.to(stripes, { scaleY:1, duration:0.5, stagger:0.06, ease:"power3.inOut" }, 0)
        .set(stripes, { transformOrigin:"bottom center" })
        .to(stripes, { scaleY:0, duration:0.5, stagger:0.06, ease:"power3.inOut" })
        .fromTo(bg, { yPercent:14, scale:1.06 }, { yPercent:0, scale:1, duration:1.05, ease:"expo.out" }, 0.6);
      accentFade(0.7); stdContent(0.75);
      break;
    }

    // ── 16 · Top-Right Iris ───────────────────────────────────────────────
    case 16:
      tl.fromTo(mask, { clipPath:"circle(0% at 85% 15%)" }, { clipPath:"circle(160% at 85% 15%)", duration:0.95, ease:"expo.out" }, 0)
        .fromTo(bg, { scale:1.12, xPercent:-5 }, { scale:1, xPercent:0, duration:1.05, ease:"power4.out" }, 0.06);
      accentFade(0.08); stdContent(0.28);
      break;

    // ── 17 · Overlay Wipe ─────────────────────────────────────────────────
    case 17:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.84, ease:"expo.inOut" }, 0)
        .fromTo(overlay, { opacity:0 }, { opacity:1, duration:0.72 }, 0.1)
        .fromTo(bg, { xPercent:10, scale:1.03 }, { xPercent:0, scale:1, duration:0.98, ease:"power4.out" }, 0.05);
      accentFade(0.08); stdContent(0.28);
      break;

    // ── 18 · Top Slice ────────────────────────────────────────────────────
    case 18:
      tl.fromTo(mask, { clipPath:"polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:0.9, ease:"expo.inOut" }, 0)
        .fromTo(bg, { yPercent:18, scale:1.07 }, { yPercent:0, scale:1, duration:1.1, ease:"power4.out" }, 0.02);
      accentFade(0.08);
      tl.fromTo(contentItems, { yPercent:-20, opacity:0 }, { yPercent:0, opacity:1, stagger:0.06, duration:0.64 }, 0.28);
      tl.fromTo(tags, { yPercent:16, opacity:0 }, { yPercent:0, opacity:1, stagger:0.04, duration:0.44 }, 0.4);
      break;

    // ── 19 · Scale Mask ───────────────────────────────────────────────────
    case 19:
      gsap.set(mask, { clipPath:"inset(0% 0% 0% 0%)", scale:1 });
      tl.to(mask, { scale:0, duration:0.9, ease:"power4.inOut", transformOrigin:"50% 50%" }, 0)
        .fromTo(bg, { scale:0.88 }, { scale:1, duration:1.05, ease:"expo.out" }, 0.08);
      accentFade(0.1); stdContent(0.3);
      break;

    // ── 20 · Flash Sweep ──────────────────────────────────────────────────
    case 20:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.62, ease:"power2.inOut" }, 0)
        .to(mask, { clipPath:"inset(0% 0% 0% 100%)", duration:0.55, ease:"power2.inOut" }, 0.64)
        .fromTo(bg, { scale:1.14, rotation:0.8 }, { scale:1, rotation:0, duration:1.08, ease:"expo.out" }, 0.06);
      accentFade(0.12);
      tl.fromTo(contentItems, { yPercent:28, opacity:0 }, { yPercent:0, opacity:1, stagger:0.05, duration:0.68 }, 0.32);
      tl.fromTo(tags, { scale:0.82, opacity:0 }, { scale:1, opacity:1, stagger:0.035, duration:0.46 }, 0.46);
      break;

    // ── 21 · Diagonal Slash ───────────────────────────────────────────────
    case 21:
      tl.fromTo(mask, { clipPath:"polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:0.92, ease:"power4.inOut" }, 0)
        .fromTo(bg, { xPercent:8, rotation:1.5 }, { xPercent:0, rotation:0, duration:1.12, ease:"expo.out" }, 0.04);
      accentFade(0.1); stdContent(0.28);
      break;

    // ── 22 · Twin Curtain ─────────────────────────────────────────────────
    case 22: {
      const { wrap, stripes } = makeStripes(container, 2);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes[0], { scaleX:0, transformOrigin:"left center" });
      gsap.set(stripes[1], { scaleX:0, transformOrigin:"right center" });
      tl.to(stripes, { scaleX:1, duration:0.5, stagger:0.1, ease:"power3.inOut" }, 0)
        .set(stripes[0], { transformOrigin:"right center" })
        .set(stripes[1], { transformOrigin:"left center" })
        .to(stripes, { scaleX:0, duration:0.5, stagger:0.1, ease:"power3.inOut" })
        .fromTo(bg, { scale:0.96 }, { scale:1, duration:1, ease:"expo.out" }, 0.6);
      accentFade(0.7); stdContent(0.75);
      break;
    }

    // ── 23 · Ripple Burst ─────────────────────────────────────────────────
    case 23:
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(150% at 50% 50%)", duration:1.1, ease:"elastic.out(0.9,0.6)" }, 0)
        .fromTo(bg, { scale:1.22 }, { scale:1, duration:1.3, ease:"elastic.out(0.8,0.5)" }, 0);
      accentFade(0.12); stdContent(0.32);
      break;

    // ── 24 · Page Curl ────────────────────────────────────────────────────
    case 24:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.0, ease:"power4.inOut" }, 0)
        .fromTo(bg, { skewX:4, xPercent:6, scale:1.04 }, { skewX:0, xPercent:0, scale:1, duration:1.1, ease:"expo.out" }, 0.04);
      accentFade(0.1);
      tl.fromTo(contentItems, { xPercent:-12, skewX:-3, opacity:0 }, { xPercent:0, skewX:0, opacity:1, stagger:0.06, duration:0.7 }, 0.26);
      tl.fromTo(tags, { scale:0.9, opacity:0 }, { scale:1, opacity:1, stagger:0.04, duration:0.44, ease:"back.out(1.6)" }, 0.4);
      break;

    // ── 25 · Depth Push ───────────────────────────────────────────────────
    case 25:
      tl.fromTo(mask, { clipPath:"inset(0% 0% 0% 0%)", scale:1.5, opacity:0 }, { scale:1, opacity:1, duration:0.95, ease:"expo.out" }, 0)
        .fromTo(bg, { scale:0.8, opacity:0.4 }, { scale:1, opacity:1, duration:1.1, ease:"power4.out" }, 0.04);
      accentFade(0.1); stdContent(0.28);
      break;

    // ── 26 · Cascade Drop ─────────────────────────────────────────────────
    case 26: {
      const { wrap, stripes } = makeStripes(container, 10);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { yPercent:-100 }, { yPercent:0, duration:0.7, stagger:0.05, ease:"power4.out" }, 0)
        .to(stripes, { yPercent:100, duration:0.6, stagger:0.05, ease:"power4.in" }, 0.75)
        .fromTo(bg, { scale:1.08 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.08);
      accentFade(0.5); stdContent(0.7);
      break;
    }

    // ── 27 · Glitch Slam ──────────────────────────────────────────────────
    case 27:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.55, ease:"power4.inOut" }, 0)
        .fromTo(bg, { xPercent:18 }, { xPercent:0, duration:0.18, ease:"power4.out" }, 0)
        .to(bg, { xPercent:-8, duration:0.1 }, 0.18)
        .to(bg, { xPercent:4, duration:0.08 }, 0.28)
        .to(bg, { xPercent:0, duration:0.12, ease:"power3.out" }, 0.36);
      accentFade(0.4); stdContent(0.42);
      break;

    // ── 28 · Prism Slide ──────────────────────────────────────────────────
    case 28: {
      const { wrap, stripes } = makeStripes(container, 5, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { xPercent: (i) => (i % 2 === 0 ? -110 : 110) }, { xPercent:0, duration:0.8, stagger:0.07, ease:"expo.inOut" }, 0)
        .to(stripes, { xPercent:(i) => (i % 2 === 0 ? 110 : -110), duration:0.7, stagger:0.07, ease:"expo.in" }, 0.85)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.05);
      accentFade(0.2); stdContent(0.6);
      break;
    }

    // ── 29 · Elastic Gate ─────────────────────────────────────────────────
    case 29:
      tl.fromTo(mask, { clipPath:"inset(0% 50% 0% 50%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.2, ease:"elastic.out(1,0.55)" }, 0)
        .fromTo(bg, { scale:1.08 }, { scale:1, duration:1.3, ease:"elastic.out(0.9,0.6)" }, 0);
      accentFade(0.14); stdContent(0.3);
      break;

    // ── 30 · Grand Finale ─────────────────────────────────────────────────
    case 30: {
      const { wrap, stripes } = makeStripes(container, 12);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { yPercent: (i) => (i % 2 === 0 ? -110 : 110) }, { yPercent:0, duration:0.55, stagger:0.04, ease:"power4.out" }, 0)
        .to(stripes, { yPercent:(i) => (i % 2 === 0 ? 110 : -110), duration:0.55, stagger:0.04, ease:"power4.in" }, 0.75)
        .fromTo(bg, { scale:1.22, rotation:2 }, { scale:1, rotation:0, duration:1.4, ease:"expo.out" }, 0.1);
      accentFade(0.6);
      tl.fromTo(contentItems, { scale:0.8, opacity:0 }, { scale:1, opacity:1, stagger:0.07, duration:0.8, ease:"back.out(1.8)" }, 0.82);
      tl.fromTo(tags, { yPercent:24, opacity:0 }, { yPercent:0, opacity:1, stagger:0.05, duration:0.5, ease:"power3.out" }, 1.0);
      break;
    }

    // ── 31 · Cinematic Bars ───────────────────────────────────────────────
    case 31: {
      const { wrap, stripes } = makeStripes(container, 2, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes[0], { yPercent:-100 }, { yPercent:0, duration:0.6, ease:"expo.out" }, 0)
        .fromTo(stripes[1], { yPercent:100 }, { yPercent:0, duration:0.6, ease:"expo.out" }, 0)
        .to(stripes, { scaleY:0, duration:0.6, ease:"expo.inOut" }, 0.8)
        .fromTo(bg, { scale:1.1, filter:"blur(8px)" }, { scale:1, filter:"blur(0px)", duration:1.4, ease:"expo.out" }, 0.4);
      accentFade(0.8); stdContent(1.0);
      break;
    }

    // ── 32 · Hexagon Expand ───────────────────────────────────────────────
    case 32:
      tl.fromTo(mask, { clipPath:"polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%)" },
                       { clipPath:"polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)", duration:0.7, ease:"power4.inOut" }, 0)
        .to(mask, { clipPath:"polygon(50% -50%, 150% 25%, 150% 75%, 50% 150%, -50% 75%, -50% 25%)", duration:0.7, ease:"power4.inOut" }, 0.7)
        .fromTo(bg, { scale:1.2, rotation:5 }, { scale:1, rotation:0, duration:1.4, ease:"expo.out" }, 0.1);
      accentFade(0.7); stdContent(0.8);
      break;

    // ── 33 · Venetian Blinds ──────────────────────────────────────────────
    case 33: {
      const { wrap, stripes } = makeStripes(container, 14, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 800 });
      tl.fromTo(stripes, { rotationX:-90, transformOrigin:"50% 50%", scaleY:1.02, opacity:0 }, { rotationX:0, scaleY:1.02, opacity:1, duration:0.6, stagger:0.04, ease:"back.out(1.2)" }, 0)
        .to(stripes, { rotationX:90, opacity:0, duration:0.5, stagger:0.04, ease:"power3.in" }, 0.8)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 34 · Diagonal Stagger ─────────────────────────────────────────────
    case 34: {
      const { wrap, stripes } = makeStripes(container, 6, "#030409");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { rotation:45, scale:3 });
      tl.fromTo(stripes, { xPercent:-600 }, { xPercent:0, duration:0.7, stagger:0.06, ease:"expo.out" }, 0)
        .to(stripes, { xPercent:600, duration:0.7, stagger:0.06, ease:"expo.in" }, 0.8)
        .fromTo(bg, { scale:1.15, rotation:-5 }, { scale:1, rotation:0, duration:1.3, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 35 · Cross Split ──────────────────────────────────────────────────
    case 35:
      tl.fromTo(mask, { clipPath:"polygon(50% 0%, 50% 0%, 50% 50%, 100% 50%, 100% 50%, 50% 50%, 50% 100%, 50% 100%, 50% 50%, 0% 50%, 0% 50%, 50% 50%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 0%, 100% 0%, 100% 100%, 100% 100%, 100% 100%, 0% 100%, 0% 100%, 0% 100%, 0% 0%, 0% 0%)", duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"power4.out" }, 0.1);
      accentFade(0.1); stdContent(0.3);
      break;

    // ── 36 · Shutter Twist ────────────────────────────────────────────────
    case 36: {
      const { wrap, stripes } = makeStripes(container, 8);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1000 });
      tl.fromTo(stripes, { scaleX:0, rotationY:-90 }, { scaleX:1, rotationY:0, duration:0.6, stagger:0.05, ease:"power4.out" }, 0)
        .to(stripes, { scaleX:0, rotationY:90, duration:0.6, stagger:0.05, ease:"power4.in" }, 0.8)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 37 · Diamond Sweep ────────────────────────────────────────────────
    case 37:
      tl.fromTo(mask, { clipPath:"polygon(0% 100%, 0% 100%, 0% 100%, 0% 100%)" },
                       { clipPath:"polygon(-50% 50%, 50% -50%, 150% 50%, 50% 150%)", duration:0.8, ease:"power4.inOut" }, 0)
        .to(mask, { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:0.6, ease:"power4.out" }, 0.8)
        .fromTo(bg, { xPercent:-10, scale:1.1 }, { xPercent:0, scale:1, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 38 · Accordion Fold ───────────────────────────────────────────────
    case 38: {
      const { wrap, stripes } = makeStripes(container, 6, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { scaleY:0, transformOrigin:(i) => (i % 2 === 0 ? "top center" : "bottom center") }, { scaleY:1, duration:0.5, stagger:0.06, ease:"power3.inOut" }, 0)
        .set(stripes, { transformOrigin:(i) => (i % 2 === 0 ? "bottom center" : "top center") })
        .to(stripes, { scaleY:0, duration:0.5, stagger:0.06, ease:"power3.inOut" }, 0.8)
        .fromTo(bg, { scale:1.06 }, { scale:1, duration:1.1, ease:"power4.out" }, 0.9);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 39 · Center Pinch ─────────────────────────────────────────────────
    case 39:
      tl.fromTo(mask, { clipPath:"inset(50% 50% 50% 50%)" }, { clipPath:"inset(0% 50% 0% 50%)", duration:0.6, ease:"expo.inOut" }, 0)
        .to(mask, { clipPath:"inset(0% 0% 0% 0%)", duration:0.7, ease:"elastic.out(1,0.6)" }, 0.6)
        .fromTo(bg, { scale:1.2 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.6);
      accentFade(0.6); stdContent(0.7);
      break;

    // ── 40 · Orbital Sweep ────────────────────────────────────────────────
    case 40:
      tl.fromTo(mask, { clipPath:"circle(0% at 0% 0%)" }, { clipPath:"circle(150% at 100% 100%)", duration:1.2, ease:"power4.inOut" }, 0)
        .fromTo(bg, { scale:1.15, xPercent:-5, yPercent:-5 }, { scale:1, xPercent:0, yPercent:0, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 41 · Glitch Slice ─────────────────────────────────────────────────
    case 41: {
      const { wrap, stripes } = makeStripes(container, 5, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { xPercent:(i) => (i % 2 === 0 ? -110 : 110) }, { xPercent:0, duration:0.4, stagger:0.05, ease:"steps(4)" }, 0)
        .to(stripes, { xPercent:(i) => (i % 2 === 0 ? 110 : -110), duration:0.4, stagger:0.05, ease:"steps(4)" }, 0.7)
        .fromTo(bg, { scale:1.05 }, { scale:1, duration:1.0, ease:"expo.out" }, 0.8);
      accentFade(0.8); stdContent(0.9);
      break;
    }

    // ── 42 · Triangle Unfold ──────────────────────────────────────────────
    case 42:
      tl.fromTo(mask, { clipPath:"polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%, 50% 50%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 0%, 50% 100%, 0% 0%)", duration:0.7, ease:"power4.inOut" }, 0)
        .to(mask, { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 100%)", duration:0.6, ease:"power3.out" }, 0.7)
        .fromTo(bg, { yPercent:-10, scale:1.1 }, { yPercent:0, scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 43 · Elastic Drop ─────────────────────────────────────────────────
    case 43:
      tl.fromTo(mask, { clipPath:"inset(0% 0% 100% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.4, ease:"bounce.out" }, 0)
        .fromTo(bg, { yPercent:-15 }, { yPercent:0, duration:1.4, ease:"bounce.out" }, 0);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 44 · The Void ─────────────────────────────────────────────────────
    case 44:
      gsap.set(mask, { transformOrigin: "50% 50%" });
      tl.fromTo(mask, { clipPath:"inset(50% 50% 50% 50%)", rotation: 90, scale:0 }, 
                       { clipPath:"inset(-10% -10% -10% -10%)", rotation: 0, scale:1, duration:1.2, ease:"expo.inOut" }, 0)
        .fromTo(bg, { opacity:0 }, { opacity:0, duration:1.2 }, 0);
      accentFade(0.8); stdContent(0.9);
      break;

    // ── 45 · Double Door Sweep ────────────────────────────────────────────
    case 45: {
      const { wrap, stripes } = makeStripes(container, 2, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      // Exit distances are relative to each band's own height (1/2 of the screen):
      // the bottom band must travel well past its own height to fully clear the viewport.
      tl.fromTo(stripes[0], { xPercent:-100 }, { xPercent:0, duration:0.6, ease:"power4.out" }, 0)
        .fromTo(stripes[1], { xPercent:100 }, { xPercent:0, duration:0.6, ease:"power4.out" }, 0)
        .to(stripes[0], { yPercent:-220, duration:0.6, ease:"power4.in" }, 0.8)
        .to(stripes[1], { yPercent:220, duration:0.6, ease:"power4.in" }, 0.8)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 46 · Ripple Offset ────────────────────────────────────────────────
    case 46: {
      const { wrap, stripes } = makeStripes(container, 10, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { scaleY:0, transformOrigin:"50% 50%" }, { scaleY:1.05, duration:0.6, stagger:{ amount:0.4, from:"center" }, ease:"expo.out" }, 0)
        .to(stripes, { scaleY:0, duration:0.5, stagger:{ amount:0.4, from:"edges" }, ease:"power3.in" }, 0.8)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 47 · Skewed Blocks ────────────────────────────────────────────────
    case 47: {
      const { wrap, stripes } = makeStripes(container, 6);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { yPercent:-120, skewY:-15 }, { yPercent:0, skewY:0, duration:0.6, stagger:0.05, ease:"back.out(1.2)" }, 0)
        .to(stripes, { yPercent:120, skewY:15, duration:0.6, stagger:0.05, ease:"power4.in" }, 0.8)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 48 · Iris Blink ───────────────────────────────────────────────────
    case 48:
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(80% at 50% 50%)", duration:0.4, ease:"expo.in" }, 0)
        .to(mask, { clipPath:"circle(0% at 50% 50%)", duration:0.3, ease:"power4.out" }, 0.4)
        .to(mask, { clipPath:"circle(150% at 50% 50%)", duration:1.0, ease:"expo.out" }, 0.7)
        .fromTo(bg, { opacity:0 }, { opacity:0, duration:1.7 }, 0);
      accentFade(0.7); stdContent(0.9);
      break;

    // ── 49 · Sawtooth Wipe ────────────────────────────────────────────────
    case 49:
      tl.fromTo(mask, { clipPath:"polygon(0% 0%, 0% 0%, 0% 25%, 0% 50%, 0% 75%, 0% 100%, 0% 100%, 0% 100%, 0% 0%)" },
                       { clipPath:"polygon(120% 0%, 120% 0%, 150% 25%, 120% 50%, 150% 75%, 120% 100%, 120% 100%, 0% 100%, 0% 0%)", duration:1.2, ease:"power3.inOut" }, 0)
        .fromTo(bg, { xPercent:5 }, { xPercent:0, duration:1.2, ease:"expo.out" }, 0);
      accentFade(0.4); stdContent(0.6);
      break;

    // ── 50 · The Masterpiece ──────────────────────────────────────────────
    case 50: {
      const { wrap, stripes } = makeStripes(container, 10, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1200 });
      tl.fromTo(stripes, { scaleX:0, rotationY:90, z:-500 }, { scaleX:1, rotationY:0, z:0, duration:0.7, stagger:0.04, ease:"back.out(1.4)" }, 0)
        .to(stripes, { scaleX:0, rotationY:-90, z:500, duration:0.6, stagger:0.04, ease:"power4.in" }, 1.0)
        .fromTo(bg, { scale:1.4, rotation:-4, filter:"blur(12px)" }, { scale:1, rotation:0, filter:"blur(0px)", duration:1.8, ease:"expo.out" }, 1.1);
      accentFade(1.1);
      tl.fromTo(contentItems, { yPercent:30, scale:0.9, opacity:0 }, { yPercent:0, scale:1, opacity:1, stagger:0.08, duration:1.0, ease:"expo.out" }, 1.3);
      tl.fromTo(tags, { yPercent:-20, opacity:0 }, { yPercent:0, opacity:1, stagger:0.05, duration:0.6, ease:"back.out(1.5)" }, 1.6);
      break;
    }

    // ── 51 · Tidal Wave ───────────────────────────────────────────────────
    case 51:
      tl.fromTo(mask, { clipPath: wavePoly(-0.18) }, { clipPath: wavePoly(1.18), duration:1.15, ease:"power3.inOut" }, 0)
        .fromTo(bg, { xPercent:-6, scale:1.1 }, { xPercent:0, scale:1, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 52 · Pixel Storm ──────────────────────────────────────────────────
    case 52: {
      const { wrap, cells } = makeGrid(container, 6, 8);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(cells, { scale:0, opacity:0 }, { scale:1, opacity:1, duration:0.5, stagger:{ amount:0.6, from:"random" }, ease:"power3.out" }, 0)
        .to(cells, { scale:0, opacity:0, duration:0.5, stagger:{ amount:0.5, from:"edges" }, ease:"power3.in" }, 0.9)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.2);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 53 · Paper Fold ───────────────────────────────────────────────────
    case 53:
      tl.fromTo(mask, { clipPath:"inset(100% 0% 0% 0%)", skewX:8 }, { clipPath:"inset(0% 0% 0% 0%)", skewX:0, duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(bg, { yPercent:12, scale:1.08 }, { yPercent:0, scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 54 · Cyclone Iris ─────────────────────────────────────────────────
    case 54:
      gsap.set(mask, { transformOrigin:"50% 50%" });
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)", rotation:-120 }, { clipPath:"circle(142% at 50% 50%)", rotation:0, duration:1.3, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.25 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 55 · Quadrant Bloom ──────────────────────────────────────────────
    case 55: {
      const { wrap, cells } = makeGrid(container, 2, 2);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(cells, { transformOrigin:(i) => ["0% 0%", "100% 0%", "0% 100%", "100% 100%"][i] });
      tl.fromTo(cells, { scale:0 }, { scale:1, duration:0.7, stagger:0.08, ease:"back.out(1.4)" }, 0)
        .to(cells, { scale:0, duration:0.6, stagger:{ amount:0.3, from:"center" }, ease:"power4.in" }, 0.9)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.2);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 56 · Jelly Wipe ───────────────────────────────────────────────────
    case 56: {
      const { wrap, stripes } = makeStripes(container, 1, "#9CEC5B", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      // Jelly panel sweeps in with elastic wobble, then whips off-screen.
      // Exit overshoots to xPercent:135 so the skewed corners fully clear the viewport (no green sliver left behind).
      tl.fromTo(stripes, { xPercent:-115, skewX:-16 }, { xPercent:0, skewX:0, duration:1.1, ease:"elastic.out(1,0.5)" }, 0.05)
        .to(stripes, { xPercent:135, skewX:16, duration:0.75, ease:"power4.in" }, 1.0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.25);
      accentFade(0.25); stdContent(0.45);
      break;
    }

    // ── 57 · Venetian Spin ────────────────────────────────────────────────
    case 57: {
      const { wrap, stripes } = makeStripes(container, 10, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 900 });
      tl.fromTo(stripes, { rotationY:90, opacity:0 }, { rotationY:0, opacity:1, duration:0.6, stagger:0.05, ease:"back.out(1.3)" }, 0)
        .to(stripes, { rotationY:-90, opacity:0, duration:0.5, stagger:0.05, ease:"power3.in" }, 0.85)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 58 · Domino Fall ──────────────────────────────────────────────────
    case 58: {
      const { wrap, stripes } = makeStripes(container, 12);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 800 });
      gsap.set(stripes, { transformOrigin:"50% 100%" });
      tl.fromTo(stripes, { rotationX:-90, opacity:0 }, { rotationX:0, opacity:1, duration:0.55, stagger:0.045, ease:"power3.out" }, 0)
        .to(stripes, { rotationX:90, opacity:0, duration:0.5, stagger:0.045, ease:"power3.in" }, 0.85)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 59 · Ink Drop ─────────────────────────────────────────────────────
    case 59:
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)", filter:"blur(14px)" }, { clipPath:"circle(142% at 50% 50%)", filter:"blur(0px)", duration:1.2, ease:"power3.inOut" }, 0)
        .fromTo(bg, { scale:1.18 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 60 · Shatter ─────────────────────────────────────────────────────
    case 60: {
      const { wrap, cells } = makeGrid(container, 4, 6);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(cells, { scale:0, rotation:(i) => (i % 2 ? 25 : -25) }, { scale:1, rotation:0, duration:0.6, stagger:{ amount:0.5, from:"center" }, ease:"back.out(1.5)" }, 0)
        .to(cells, { scale:0, yPercent:(i) => (i % 2 ? 60 : -60), opacity:0, duration:0.6, stagger:{ amount:0.4, from:"edges" }, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.2 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 61 · Liquid Pour ──────────────────────────────────────────────────
    case 61: {
      const { wrap, stripes } = makeStripes(container, 1, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { transformOrigin:"50% 0%" });
      tl.fromTo(stripes, { scaleY:0 }, { scaleY:1, duration:0.9, ease:"elastic.out(1,0.55)" }, 0)
        .to(stripes, { scaleY:0, transformOrigin:"50% 100%", duration:0.7, ease:"power4.inOut" }, 1.0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.4); stdContent(0.6);
      break;
    }

    // ── 62 · Zoom Tunnel ──────────────────────────────────────────────────
    case 62:
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(142% at 50% 50%)", duration:1.5, ease:"power2.inOut" }, 0)
        .fromTo(bg, { scale:1 }, { scale:1.4, duration:0.75, ease:"power3.in" }, 0)
        .to(bg, { scale:1, duration:0.75, ease:"power3.out" }, 0.75);
      accentFade(0.4); stdContent(0.6);
      break;

    // ── 63 · Flip Book ────────────────────────────────────────────────────
    case 63: {
      const { wrap, stripes } = makeStripes(container, 2);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1200 });
      gsap.set(stripes[0], { transformOrigin:"100% 50%" });
      gsap.set(stripes[1], { transformOrigin:"0% 50%" });
      tl.fromTo(stripes[0], { rotationY:-100, opacity:0 }, { rotationY:0, opacity:1, duration:0.8, ease:"power4.out" }, 0)
        .fromTo(stripes[1], { rotationY:100, opacity:0 }, { rotationY:0, opacity:1, duration:0.8, ease:"power4.out" }, 0)
        .to(stripes, { rotationY:(i) => (i === 0 ? 100 : -100), opacity:0, duration:0.7, ease:"power4.in" }, 1.0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.4);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 64 · Neon Slash ───────────────────────────────────────────────────
    case 64:
      tl.fromTo(mask, { clipPath:"polygon(0% 45%, 100% 45%, 100% 55%, 0% 55%)", filter:"drop-shadow(0 0 0px rgba(156,236,91,0))" },
                       { clipPath:"polygon(0% -10%, 100% -10%, 100% 110%, 0% 110%)", filter:"drop-shadow(0 0 26px rgba(156,236,91,0.9))", duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 65 · Gravity Drop ─────────────────────────────────────────────────
    case 65: {
      const { wrap, stripes } = makeStripes(container, 8, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      // yPercent is relative to each stripe's own height (1/8 of the screen),
      // so travel a full screen height: ±850. scaleY overlap hides sub-pixel seams.
      gsap.set(stripes, { scaleY:1.04 });
      tl.fromTo(stripes, { yPercent:-850 }, { yPercent:0, duration:0.8, stagger:0.06, ease:"bounce.out" }, 0)
        .to(stripes, { yPercent:850, duration:0.6, stagger:0.06, ease:"power4.in" }, 1.0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 66 · Split Horizon ────────────────────────────────────────────────
    case 66:
      tl.fromTo(mask, { clipPath:"polygon(0% 50%, 100% 50%, 100% 50%, 0% 50%)" },
                       { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 67 · Spiral In ────────────────────────────────────────────────────
    case 67:
      gsap.set(mask, { transformOrigin:"50% 50%" });
      tl.fromTo(mask, { clipPath:"inset(50% 50% 50% 50%)", rotation:180, scale:0.2 },
                       { clipPath:"inset(0% 0% 0% 0%)", rotation:0, scale:1, duration:1.3, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.2 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 68 · Mosaic Flip ──────────────────────────────────────────────────
    case 68: {
      const { wrap, cells } = makeGrid(container, 4, 6);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1000 });
      tl.fromTo(cells, { rotationY:90, opacity:0 }, { rotationY:0, opacity:1, duration:0.6, stagger:{ amount:0.5, from:"center" }, ease:"back.out(1.4)" }, 0)
        .to(cells, { rotationY:-90, opacity:0, duration:0.5, stagger:{ amount:0.4, from:"edges" }, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 69 · Smoke Veil ───────────────────────────────────────────────────
    case 69:
      tl.fromTo(mask, { clipPath:"inset(0% 0% 100% 0%)", filter:"blur(18px)" },
                       { clipPath:"inset(0% 0% 0% 0%)", filter:"blur(0px)", duration:1.4, ease:"power2.inOut" }, 0)
        .fromTo(bg, { yPercent:-8, scale:1.06 }, { yPercent:0, scale:1, duration:1.5, ease:"expo.out" }, 0);
      accentFade(0.5); stdContent(0.7);
      break;

    // ── 70 · Rubber Band ──────────────────────────────────────────────────
    case 70: {
      const { wrap, stripes } = makeStripes(container, 1, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { transformOrigin:"0% 50%" });
      tl.fromTo(stripes, { scaleX:0 }, { scaleX:1, duration:0.9, ease:"elastic.out(1,0.45)" }, 0)
        .to(stripes, { scaleX:0, transformOrigin:"100% 50%", duration:0.7, ease:"power4.inOut" }, 1.0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.5); stdContent(0.7);
      break;
    }

    // ── 71 · Crossfade Zoom ───────────────────────────────────────────────
    case 71:
      tl.fromTo(mask, { clipPath:"inset(0% 0% 0% 0%)", opacity:0 }, { opacity:1, duration:0.9, ease:"power2.inOut" }, 0)
        .fromTo(bg, { scale:1.3 }, { scale:1, duration:1.6, ease:"expo.out" }, 0);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 72 · Twist Cascade ────────────────────────────────────────────────
    case 72: {
      const { wrap, stripes } = makeStripes(container, 7, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { xPercent:(i) => (i % 2 ? -120 : 120), skewX:(i) => (i % 2 ? 20 : -20) }, { xPercent:0, skewX:0, duration:0.7, stagger:0.06, ease:"expo.out" }, 0)
        .to(stripes, { xPercent:(i) => (i % 2 ? 120 : -120), skewX:(i) => (i % 2 ? -20 : 20), duration:0.6, stagger:0.06, ease:"power4.in" }, 0.9)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 73 · Pendulum ─────────────────────────────────────────────────────
    case 73: {
      // A narrow blade pivoted at the top-center — a real pendulum sweep.
      // The old full-screen rect left a giant diagonal cover frozen on screen.
      const wrap = document.createElement("div");
      Object.assign(wrap.style, { position:"absolute", inset:"0", zIndex:"10", pointerEvents:"none", overflow:"hidden" });
      const blade = document.createElement("div");
      Object.assign(blade.style, { position:"absolute", top:"-5%", left:"38%", width:"24%", height:"110%",
        background:"#030409", transform:"translateZ(0)", backfaceVisibility:"hidden" });
      wrap.appendChild(blade);
      container.appendChild(wrap);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(blade, { transformOrigin:"50% 0%" });
      tl.fromTo(blade, { rotation:-100 }, { rotation:0, duration:1.0, ease:"power4.out" }, 0)
        .to(blade, { rotation:100, duration:0.7, ease:"power4.in" }, 1.05)
        .to(blade, { opacity:0, duration:0.25, ease:"power2.out" }, 1.55)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(0.5); stdContent(0.7);
      break;
    }

    // ── 74 · Checkerboard ─────────────────────────────────────────────────
    case 74: {
      const { wrap, cells } = makeGrid(container, 8, 8);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(cells, { scale:0, opacity:0 }, { scale:1, opacity:1, duration:0.45, stagger:{ amount:0.7, grid:[8,8], from:"center" }, ease:"power2.out" }, 0)
        .to(cells, { scale:0, opacity:0, duration:0.45, stagger:{ amount:0.6, grid:[8,8], from:"edges" }, ease:"power2.in" }, 1.0)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.5, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 75 · Black Hole ───────────────────────────────────────────────────
    case 75: {
      const { wrap, stripes } = makeStripes(container, 1, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { transformOrigin:"50% 50%" });
      // The event horizon swallows the viewport, then the singularity
      // evaporates (collapses back to a point), revealing the new page.
      // The old version never removed the cover — the screen stayed black.
      tl.fromTo(stripes, { scale:0, rotation:-200 }, { scale:1.6, rotation:0, duration:1.1, ease:"expo.inOut" }, 0)
        .to(stripes, { scale:0, rotation:120, duration:0.8, ease:"expo.in" }, 1.25)
        .fromTo(bg, { scale:1.35, rotation:6 }, { scale:1, rotation:0, duration:1.6, ease:"expo.out" }, 0.15);
      accentFade(0.3); stdContent(1.5);
      break;
    }

    // ── 76 · Slide Stack ──────────────────────────────────────────────────
    case 76: {
      const panels = ["#030409", "#9CEC5B", "#1a1d26"].map((color, k) => {
        const p = document.createElement("div");
        Object.assign(p.style, {
          position:"absolute", left:"0", right:"0", top:`${k * 14}px`, bottom:`${-k * 14}px`,
          background: color, zIndex:String(10 + k), pointerEvents:"none",
          transform:"translateZ(0)", backfaceVisibility:"hidden"
        });
        container.appendChild(p);
        return p;
      });
      cleanups.push(() => panels.forEach((p) => { if(p.parentNode) container.removeChild(p); }));
      tl.fromTo(panels, { xPercent:-110 }, { xPercent:0, duration:0.7, stagger:0.12, ease:"expo.out" }, 0)
        .to(panels, { xPercent:110, duration:0.7, stagger:0.12, ease:"expo.in" }, 1.05)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.05); stdContent(1.15);
      break;
    }

    // ── 77 · Echo Trail ───────────────────────────────────────────────────
    case 77: {
      const { wrap, stripes } = makeStripes(container, 3, "#030409");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { opacity:0.3 });
      // xPercent is relative to each column's own width (1/3 of the screen):
      // column i must travel (3-i)*115% so every column fully clears the viewport.
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(stripes, { xPercent:-115 }, { xPercent:0, duration:1.0, stagger:0.1, ease:"expo.inOut" }, 0.1)
        .to(stripes, { xPercent:(i) => (3 - i) * 115, duration:0.7, stagger:0.08, ease:"expo.in" }, 1.0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(0.4); stdContent(0.6);
      break;
    }

    // ── 78 · Diagonal Fold ────────────────────────────────────────────────
    case 78:
      tl.fromTo(mask, { clipPath:"polygon(0% 0%, 0% 0%, 0% 0%, 0% 0%)" },
                       { clipPath:"polygon(0% 0%, 120% 0%, 120% 120%, 0% 120%)", duration:0.9, ease:"expo.inOut" }, 0)
        .to(mask, { clipPath:"polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration:0.5, ease:"power3.out" }, 0.9)
        .fromTo(bg, { scale:1.15, rotation:-3 }, { scale:1, rotation:0, duration:1.4, ease:"expo.out" }, 0.1);
      accentFade(0.4); stdContent(0.6);
      break;

    // ── 79 · Meteor Strike ────────────────────────────────────────────────
    case 79: {
      const { wrap, stripes } = makeStripes(container, 1, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { skewX:-18 });
      tl.fromTo(stripes, { xPercent:130, yPercent:-130 }, { xPercent:9, yPercent:9, duration:0.7, ease:"expo.in" }, 0)
        .to(stripes, { xPercent:0, yPercent:0, skewX:0, duration:0.3, ease:"power4.out" }, 0.7)
        .to(stripes, { xPercent:-130, yPercent:-130, skewX:-18, duration:0.7, ease:"expo.in" }, 1.2)
        .fromTo(bg, { scale:1.18, xPercent:3 }, { scale:1, xPercent:0, duration:1.5, ease:"expo.out" }, 0.2);
      accentFade(0.5); stdContent(0.7);
      break;
    }

    // ── 80 · Grand Overture ───────────────────────────────────────────────
    case 80: {
      const { wrap, stripes } = makeStripes(container, 12);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1400 });
      tl.fromTo(stripes, { scaleY:0, rotationX:-80, transformOrigin:"50% 50%" }, { scaleY:1, rotationX:0, duration:0.8, stagger:{ amount:0.55, from:"center" }, ease:"back.out(1.4)" }, 0)
        .to(stripes, { scaleY:0, rotationX:80, duration:0.7, stagger:{ amount:0.45, from:"edges" }, ease:"power4.in" }, 1.2)
        .fromTo(bg, { scale:1.5, filter:"blur(14px)" }, { scale:1, filter:"blur(0px)", duration:2.0, ease:"expo.out" }, 0.3);
      accentFade(1.2);
      tl.fromTo(contentItems, { yPercent:40, opacity:0 }, { yPercent:0, opacity:1, stagger:0.08, duration:0.9, ease:"expo.out" }, 1.4);
      tl.fromTo(tags, { scale:0.8, opacity:0 }, { scale:1, opacity:1, stagger:0.05, duration:0.5, ease:"back.out(1.6)" }, 1.6);
      break;
    }

    // ── 81 · Aurora Veil ──────────────────────────────────────────────────
    case 81: {
      const { wrap, stripes } = makeStripes(container, 4, "#9CEC5B", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(stripes, { xPercent:-120, skewX:-12, opacity:0 }, { xPercent:0, skewX:0, opacity:0.55, duration:0.9, stagger:0.1, ease:"expo.out" }, 0.05)
        .to(stripes, { xPercent:120, skewX:12, opacity:0, duration:0.8, stagger:0.1, ease:"expo.in" }, 1.0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.5, ease:"expo.out" }, 0.2);
      accentFade(0.3); stdContent(0.5);
      break;
    }

    // ── 82 · Origami Fold ─────────────────────────────────────────────────
    case 82: {
      const { wrap, stripes } = makeStripes(container, 8);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1000 });
      gsap.set(stripes, { transformOrigin:(i) => (i % 2 ? "50% 0%" : "50% 100%") });
      tl.fromTo(stripes, { rotationX:(i) => (i % 2 ? -90 : 90), opacity:0 }, { rotationX:0, opacity:1, duration:0.6, stagger:0.05, ease:"power3.out" }, 0)
        .to(stripes, { rotationX:(i) => (i % 2 ? 90 : -90), opacity:0, duration:0.55, stagger:0.05, ease:"power3.in" }, 0.9)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 83 · Waterfall ────────────────────────────────────────────────────
    case 83: {
      const { wrap, stripes } = makeStripes(container, 10);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { transformOrigin:"50% 0%" });
      tl.fromTo(stripes, { scaleY:0 }, { scaleY:1, duration:0.7, stagger:0.06, ease:"power3.out" }, 0)
        .to(stripes, { yPercent:110, duration:0.7, stagger:0.06, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 84 · Kaleidoscope ─────────────────────────────────────────────────
    case 84: {
      const { wrap, cells } = makeGrid(container, 3, 3);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(cells, { scale:0, rotation:90 }, { scale:1, rotation:0, duration:0.6, stagger:{ amount:0.5, from:"center" }, ease:"back.out(1.6)" }, 0)
        .to(cells, { scale:0, rotation:-90, duration:0.55, stagger:{ amount:0.45, from:"edges" }, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 85 · Paper Shredder ────────────────────────────────────────────────
    case 85: {
      const { wrap, stripes } = makeStripes(container, 16);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(stripes, { yPercent:-110, x:(i) => ((i % 3) - 1) * 14 }, { yPercent:0, x:0, duration:0.6, stagger:{ amount:0.5, from:"random" }, ease:"power3.out" }, 0)
        .to(stripes, { yPercent:110, x:(i) => (i % 2 ? 20 : -20), duration:0.6, stagger:{ amount:0.4, from:"random" }, ease:"power3.in" }, 0.9)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(1.0);
      break;
    }

    // ── 86 · Light Leak ───────────────────────────────────────────────────
    case 86:
      tl.fromTo(accent, { xPercent:-60, scale:1.6, filter:"blur(30px)", opacity:0 }, { xPercent:60, opacity:0.85, duration:1.1, ease:"power2.inOut" }, 0)
        .fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.0, ease:"expo.inOut" }, 0.1)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.2);
      stdContent(0.5);
      break;

    // ── 87 · Venetian Horizon ──────────────────────────────────────────────
    case 87: {
      const { wrap, stripes } = makeStripes(container, 8, "#030409", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 900 });
      tl.fromTo(stripes, { rotationX:90, opacity:0 }, { rotationX:0, opacity:1, duration:0.6, stagger:0.05, ease:"back.out(1.3)" }, 0)
        .to(stripes, { rotationX:-90, opacity:0, duration:0.5, stagger:0.05, ease:"power3.in" }, 0.85)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 88 · Bubble Rise ──────────────────────────────────────────────────
    case 88: {
      const { wrap, cells } = makeGrid(container, 5, 5);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(cells, { borderRadius:"50%" });
      tl.fromTo(cells, { scale:0 }, { scale:1, duration:0.5, stagger:{ amount:0.6, from:"random" }, ease:"back.out(2)" }, 0)
        .to(cells, { yPercent:-40, scale:0.2, opacity:0, duration:0.7, stagger:{ amount:0.5, from:"random" }, ease:"power2.in" }, 0.9)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 89 · Diamond Storm ────────────────────────────────────────────────
    case 89:
      gsap.set(mask, { transformOrigin:"50% 50%" });
      tl.fromTo(mask, { clipPath:"polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)", rotation:45 },
                       { clipPath:"polygon(50% -60%, 160% 50%, 50% 160%, -60% 50%)", rotation:0, duration:1.2, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1.2, rotation:-6 }, { scale:1, rotation:0, duration:1.4, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 90 · Echo Zoom ────────────────────────────────────────────────────
    case 90:
      tl.fromTo(mask, { clipPath:"inset(40% 40% 40% 40%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.2, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scale:1 }, { scale:1.18, duration:0.35, ease:"power2.in" }, 0)
        .to(bg, { scale:1.05, duration:0.25, ease:"power2.out" }, 0.35)
        .to(bg, { scale:1.18, duration:0.25, ease:"power2.in" }, 0.6)
        .to(bg, { scale:1, duration:0.5, ease:"expo.out" }, 0.85);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 91 · Laser Grid ───────────────────────────────────────────────────
    case 91: {
      const lines = [20, 50, 80].map((top) => {
        const l = document.createElement("div");
        Object.assign(l.style, {
          position:"absolute", left:"0", right:"0", top:top + "%", height:"3px",
          background:"#9CEC5B", boxShadow:"0 0 18px 4px rgba(156,236,91,0.8)",
          zIndex:"10", pointerEvents:"none",
        });
        container.appendChild(l);
        return l;
      });
      cleanups.push(() => lines.forEach((l) => { if(l.parentNode) container.removeChild(l); }));
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(lines, { xPercent:-110 }, { xPercent:0, duration:0.8, stagger:0.12, ease:"expo.out" }, 0.1)
        .to(lines, { xPercent:110, duration:0.6, stagger:0.1, ease:"expo.in" }, 1.0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.4); stdContent(0.6);
      break;
    }

    // ── 92 · Fold Out ─────────────────────────────────────────────────────
    case 92: {
      const wrap = document.createElement("div");
      Object.assign(wrap.style, { position:"absolute", inset:"0", zIndex:"10", pointerEvents:"none", perspective:"1000px", overflow:"hidden" });
      container.appendChild(wrap);
      const halves = [0, 1].map((k) => {
        const h = document.createElement("div");
        Object.assign(h.style, {
          position:"absolute", left:"0", right:"0",
          top: k === 0 ? "0" : "50%", height:"50%",
          background:"#030409",
          transform:"translateZ(0)", backfaceVisibility:"hidden",
        });
        wrap.appendChild(h);
        return h;
      });
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(halves[0], { transformOrigin:"50% 0%" });
      gsap.set(halves[1], { transformOrigin:"50% 100%" });
      tl.fromTo(halves, { scaleY:0 }, { scaleY:1, duration:0.7, ease:"expo.out" }, 0)
        .to(halves[0], { rotationX:75, opacity:0, duration:0.7, ease:"power3.in" }, 0.95)
        .to(halves[1], { rotationX:-75, opacity:0, duration:0.7, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 93 · Ink Splash ───────────────────────────────────────────────────
    case 93: {
      const { wrap, cells } = makeGrid(container, 6, 6);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(cells, { scale:0, rotation:() => gsap.utils.random(-90, 90) }, { scale:1, rotation:0, duration:0.55, stagger:{ amount:0.6, from:"random" }, ease:"back.out(1.5)" }, 0)
        .to(cells, { scale:0, rotation:() => gsap.utils.random(-120, 120), opacity:0, duration:0.5, stagger:{ amount:0.5, from:"random" }, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 94 · Time Warp ────────────────────────────────────────────────────
    case 94:
      tl.fromTo(mask, { clipPath:"inset(0% 45% 0% 45%)", skewX:25 }, { clipPath:"inset(0% 0% 0% 0%)", skewX:0, duration:1.1, ease:"expo.inOut" }, 0)
        .fromTo(bg, { scaleX:1.4, scaleY:0.9, filter:"blur(6px)" }, { scaleX:1, scaleY:1, filter:"blur(0px)", duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;

    // ── 95 · Static Burst ─────────────────────────────────────────────────
    case 95:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.9, ease:"steps(7)" }, 0)
        .fromTo(bg, { x:0 }, { x:24, duration:0.09, repeat:9, yoyo:true, ease:"steps(1)" }, 0)
        .fromTo(bg, { scale:1.05 }, { scale:1, duration:1.0, ease:"expo.out" }, 0.9);
      accentFade(0.4); stdContent(0.6);
      break;

    // ── 96 · Glacier ──────────────────────────────────────────────────────
    case 96: {
      const { wrap, stripes } = makeStripes(container, 3, "#1a1d26", "column");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      // yPercent is relative to each band's own height (1/3 of the screen):
      // per-band distances guarantee every band starts fully above the
      // viewport and exits fully below it. (The old ±110 left bands stuck
      // mid-screen.) scaleY overlap hides sub-pixel seams between bands.
      gsap.set(stripes, { scaleY:1.03 });
      tl.fromTo(stripes, { yPercent:(i) => -(i + 1) * 120 }, { yPercent:0, duration:1.4, stagger:0.25, ease:"power4.inOut" }, 0)
        .to(stripes, { yPercent:(i) => (3 - i) * 120, duration:1.2, stagger:0.2, ease:"power4.inOut" }, 1.8)
        .fromTo(bg, { scale:1.08 }, { scale:1, duration:2.4, ease:"expo.out" }, 0.4);
      accentFade(1.6); stdContent(1.8);
      break;
    }

    // ── 97 · Prism Burst ──────────────────────────────────────────────────
    case 97: {
      const { wrap, stripes } = makeStripes(container, 10);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(stripes, { transformOrigin:"50% 50%" });
      tl.fromTo(stripes, { scaleY:0 }, { scaleY:1, duration:0.7, stagger:{ amount:0.5, from:"center" }, ease:"expo.out" }, 0)
        .to(stripes, { scaleY:0, duration:0.6, stagger:{ amount:0.4, from:"edges" }, ease:"power3.in" }, 1.0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.1);
      break;
    }

    // ── 98 · Night Drive ──────────────────────────────────────────────────
    case 98:
      tl.fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.9, ease:"expo.inOut" }, 0)
        .fromTo(bg, { xPercent:-14, scale:1.1, skewX:-8 }, { xPercent:0, scale:1, skewX:0, duration:1.4, ease:"expo.out" }, 0.05);
      accentFade(0.2); stdContent(0.4);
      break;

    // ── 99 · Bloom Rings ──────────────────────────────────────────────────
    case 99: {
      const rings = [30, 90, 150].map((size) => {
        const r = document.createElement("div");
        Object.assign(r.style, {
          position:"absolute", left:"50%", top:"50%",
          width:size + "vmin", height:size + "vmin",
          marginLeft:(-size / 2) + "vmin", marginTop:(-size / 2) + "vmin",
          border:"3px solid #9CEC5B", borderRadius:"50%",
          zIndex:"10", pointerEvents:"none",
        });
        container.appendChild(r);
        return r;
      });
      cleanups.push(() => rings.forEach((r) => { if(r.parentNode) container.removeChild(r); }));
      tl.fromTo(rings, { scale:0, opacity:1 }, { scale:4, opacity:0, duration:1.2, stagger:0.18, ease:"expo.out" }, 0)
        .fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(142% at 50% 50%)", duration:1.1, ease:"expo.inOut" }, 0.15)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.4, ease:"expo.out" }, 0.2);
      accentFade(0.3); stdContent(0.5);
      break;
    }

    // ── 100 · Apotheosis ──────────────────────────────────────────────────
    case 100: {
      const { wrap, stripes } = makeStripes(container, 16);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(wrap, { perspective: 1400 });
      gsap.set(mask, { transformOrigin:"50% 50%" });
      tl.fromTo(stripes, { scaleY:0, rotationX:-70 }, { scaleY:1, rotationX:0, duration:0.8, stagger:{ amount:0.6, from:"center" }, ease:"back.out(1.3)" }, 0)
        .fromTo(mask, { clipPath:"inset(50% 50% 50% 50%)", rotation:120 }, { clipPath:"inset(0% 0% 0% 0%)", rotation:0, duration:1.4, ease:"expo.inOut" }, 0.5)
        .to(stripes, { scaleY:0, rotationX:70, duration:0.7, stagger:{ amount:0.5, from:"edges" }, ease:"power4.in" }, 1.3)
        .fromTo(bg, { scale:1.4, filter:"blur(12px)" }, { scale:1, filter:"blur(0px)", duration:2.0, ease:"expo.out" }, 0.4);
      accentFade(1.3);
      tl.fromTo(contentItems, { yPercent:40, opacity:0 }, { yPercent:0, opacity:1, stagger:0.08, duration:0.9, ease:"expo.out" }, 1.5);
      tl.fromTo(tags, { scale:0.8, opacity:0 }, { scale:1, opacity:1, stagger:0.05, duration:0.5, ease:"back.out(1.6)" }, 1.7);
      break;
    }

    // ── 101 · Clock Wipe ──────────────────────────────────────────────────
    case 101: {
      // A clock hand sweeps clockwise from 12 o'clock. The hand's angle is
      // tweened on a proxy and turned into a polygon with a constant point
      // count every frame, so the sweep is perfectly reversible.
      const verts = clockVertices((container.clientWidth || 16) / (container.clientHeight || 9));
      const hand = { a:0 };
      tl.fromTo(hand, { a:0 }, { a:1, duration:1.15, ease:"power2.inOut", onUpdate: () => { mask.style.clipPath = clockPoly(verts, hand.a); } }, 0)
        .fromTo(bg, { scale:1.12, rotation:-3 }, { scale:1, rotation:0, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.35); stdContent(0.5);
      break;
    }

    // ── 102 · Stairway ────────────────────────────────────────────────────
    case 102: {
      // A panel with a stair-stepped top edge climbs the screen. Every step
      // travels the same distance (-198%), so the stair profile stays rigid.
      const steps = 6, rise = 14, xs = [0, 17, 33, 50, 67, 83, 100];
      const stair = (shift) => {
        const pts = [];
        for (let k = 0; k < steps; k++) {
          const y = 100 + rise * (k + 1) + shift;
          pts.push(`${xs[k]}% ${y}%`, `${xs[k + 1]}% ${y}%`);
        }
        return `polygon(${pts.join(", ")}, 100% 400%, 0% 400%)`;
      };
      tl.fromTo(mask, { clipPath: stair(0) }, { clipPath: stair(-(100 + rise * (steps + 1))), duration:1.15, ease:"expo.inOut" }, 0)
        .fromTo(bg, { yPercent:14, scale:1.08 }, { yPercent:0, scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.5);
      break;
    }

    // ── 103 · Feather Wipe ────────────────────────────────────────────────
    case 103: {
      // Soft-edged wipe: a gradient mask slides across a black cover while an
      // accent-green feather runs just ahead of it. The mask position is a CSS
      // custom property tweened like any other value, so reverse() just works.
      const edge = 26;                                    // feather width, % of the stage
      const lead  = makeCover(container, "#9CEC5B", { zIndex:"4", opacity:"0.6" });
      const cover = makeCover(container, "#000", { zIndex:"5" });   // z 4–5: stays under the page content (z 6), like the mask layer
      cleanups.push(() => [lead, cover].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      setSoftMask(lead,  `linear-gradient(90deg, #000 0%, #000 calc(var(--q) - ${edge}%), transparent var(--q))`);
      setSoftMask(cover, `linear-gradient(90deg, #000 0%, #000 calc(var(--p) - ${edge}%), transparent var(--p))`);
      tl.fromTo(lead,  { "--q":"0%" }, { "--q":`${100 + edge}%`, duration:1.1, ease:"power2.inOut" }, 0)
        .fromTo(cover, { "--p":"0%" }, { "--p":`${100 + edge}%`, duration:1.1, ease:"power2.inOut" }, 0.12)
        .fromTo(bg, { xPercent:-6, scale:1.1 }, { xPercent:0, scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;
    }

    // ── 104 · Soft Iris ───────────────────────────────────────────────────
    case 104: {
      // The same soft-edge idea, radial: a feathered black bloom grows out of
      // the centre, preceded by a faint accent halo.
      const edge = 34;
      const halo  = makeCover(container, "#9CEC5B", { zIndex:"4", opacity:"0.5" });
      const cover = makeCover(container, "#000", { zIndex:"5" });   // under the page content, like the mask layer
      cleanups.push(() => [halo, cover].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      setSoftMask(halo,  `radial-gradient(circle farthest-corner at 50% 50%, #000 0%, #000 calc(var(--q) - ${edge}%), transparent var(--q))`);
      setSoftMask(cover, `radial-gradient(circle farthest-corner at 50% 50%, #000 0%, #000 calc(var(--r) - ${edge}%), transparent var(--r))`);
      tl.fromTo(halo,  { "--q":"0%" }, { "--q":`${100 + edge}%`, duration:1.1, ease:"power2.inOut" }, 0)
        .fromTo(cover, { "--r":"0%" }, { "--r":`${100 + edge}%`, duration:1.1, ease:"power2.inOut" }, 0.1)
        .fromTo(bg, { scale:1.2 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.5);
      break;
    }

    // ── 105 · Raindrops ───────────────────────────────────────────────────
    case 105: {
      // Nine drops land at scattered points; each sends out a ring while its
      // black disc swells. The overlapping discs merge into a full cover.
      const rng = makeRng(105);
      const wrap = makeCover(container, "transparent", { overflow:"hidden", zIndex:"5" });   // persists, so it sits under the page content
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const spots = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) spots.push([(c + 0.2 + rng() * 0.6) / 3 * 100, (r + 0.2 + rng() * 0.6) / 3 * 100]);
      const slots = spots.map((_, i) => i);                         // Fisher–Yates: who lands when
      for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
      const delay = [];
      slots.forEach((drop, k) => { delay[drop] = k * 0.07; });
      const disc = ([x, y], style) => {
        const d = document.createElement("div");
        Object.assign(d.style, {
          position:"absolute", left:`${x.toFixed(2)}%`, top:`${y.toFixed(2)}%`, width:"90vmax", height:"90vmax",
          marginLeft:"-45vmax", marginTop:"-45vmax", borderRadius:"50%", boxSizing:"border-box", ...style
        });
        wrap.appendChild(d);
        return d;
      };
      const discs = spots.map((p) => disc(p, { background:"#000" }));
      const rings = spots.map((p) => disc(p, { border:"4px solid #9CEC5B" }));
      tl.fromTo(discs, { scale:0 }, { scale:1, duration:0.85, stagger:(i) => delay[i], ease:"power2.out" }, 0)
        .fromTo(rings, { scale:0 },       { scale:0.8, duration:0.95, stagger:(i) => delay[i], ease:"power2.out" }, 0)
        .fromTo(rings, { opacity:0.95 },  { opacity:0,  duration:0.95, stagger:(i) => delay[i], ease:"power1.in" }, 0)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.2);
      accentFade(0.4); stdContent(0.7);
      break;
    }

    // ── 106 · Pinwheel ────────────────────────────────────────────────────
    case 106: {
      // Eight triangular blades fan out of the centre. Each sweeps open
      // clockwise (its leading edge chases the next blade) and then closes the
      // same way, so the wheel appears to keep spinning.
      const rim = [[50,0], [100,0], [100,50], [100,100], [50,100], [0,100], [0,50], [0,0]];
      const pt  = (k) => `${rim[k % 8][0]}% ${rim[k % 8][1]}%`;
      const tri = (a, b) => `polygon(50% 50%, ${pt(a)}, ${pt(b)})`;
      const blades = rim.map((_, i) => makeCover(container, i % 2 ? "#141828" : "#030409"));
      cleanups.push(() => blades.forEach((b) => { if(b.parentNode) container.removeChild(b); }));
      blades.forEach((b, i) => {
        tl.fromTo(b, { clipPath: tri(i, i) },     { clipPath: tri(i, i + 1),         duration:0.6, ease:"power3.inOut" }, i * 0.03)
          .to(b,                                  { clipPath: tri(i + 1, i + 1),     duration:0.6, ease:"power3.inOut" }, 0.85 + i * 0.03);
      });
      tl.fromTo(bg, { scale:1.12, rotation:-8 }, { scale:1, rotation:0, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(0.85); stdContent(0.95);
      break;
    }

    // ── 107 · Aperture ────────────────────────────────────────────────────
    case 107: {
      // A camera diaphragm: six blades slide in along their own normals so the
      // hexagonal opening irises shut (twisting as it goes), then reopens. A
      // green hexagon outlines the opening and shrinks in lock-step with it.
      const iris = document.createElement("div");
      Object.assign(iris.style, { position:"absolute", left:"50%", top:"50%", width:"0", height:"0", zIndex:"10", pointerEvents:"none" });
      const blades = [];
      for (let i = 0; i < 6; i++) {
        const arm = document.createElement("div");        // holds the blade's fixed angle…
        Object.assign(arm.style, { position:"absolute", left:"0", top:"0", width:"0", height:"0" });
        const blade = document.createElement("div");      // …so the blade can slide along its own normal
        Object.assign(blade.style, {
          position:"absolute", left:"-160vmax", top:"0", width:"320vmax", height:"160vmax",
          background:"#030409", transform:"translateZ(0)", backfaceVisibility:"hidden"
        });
        arm.appendChild(blade);
        iris.appendChild(arm);
        blades.push(blade);
        gsap.set(arm, { rotation: i * 60 });
      }
      // Regular hexagon with inradius `d` (vmax) whose sides face the six blade normals; 1 SVG unit = 1vmax.
      const hexPts = (d) => Array.from({ length: 6 }, (_, k) => {
        const a = k * Math.PI / 3, b = (k + 1) * Math.PI / 3;
        return `${(((-Math.sin(a) - Math.sin(b)) * 2 / 3) * d).toFixed(2)},${(((Math.cos(a) + Math.cos(b)) * 2 / 3) * d).toFixed(2)}`;
      }).join(" ");
      // Opening radius in vmax: just beyond the viewport's half-diagonal, so the iris is already
      // visible the moment it starts to close — whatever the aspect ratio.
      const vw = container.clientWidth || 1280, vh = container.clientHeight || 720;
      const OPEN = Math.hypot(vw, vh) / 2 / (Math.max(vw, vh) / 100) + 3;
      const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      ring.setAttribute("viewBox", "-100 -100 200 200");
      ring.setAttribute("aria-hidden", "true");
      Object.assign(ring.style, { position:"absolute", left:"-100vmax", top:"-100vmax", width:"200vmax", height:"200vmax", overflow:"visible" });
      ring.innerHTML = `<polygon points="${hexPts(OPEN)}" fill="none" stroke="#9CEC5B" stroke-width="2" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/>`;
      const outline = ring.firstChild;
      iris.appendChild(ring);
      container.appendChild(iris);
      cleanups.push(() => { if(iris.parentNode) container.removeChild(iris); });
      // The outline is redrawn from a proxy tween that mirrors the blades' ease and timing exactly.
      // Blades are 160vmax tall, so yPercent = OPEN / 1.6.
      const hole = { d:OPEN };
      const drawHole = () => outline.setAttribute("points", hexPts(hole.d));
      tl.fromTo(blades, { yPercent:OPEN / 1.6 }, { yPercent:0, duration:0.7, ease:"power2.inOut" }, 0)
        .fromTo(hole, { d:OPEN }, { d:0, duration:0.7, ease:"power2.inOut", onUpdate:drawHole }, 0)
        .to(blades, { yPercent:OPEN / 1.6, duration:0.7, ease:"power2.inOut" }, 0.95)
        .to(hole, { d:OPEN, duration:0.7, ease:"power2.inOut", onUpdate:drawHole }, 0.95)
        .fromTo(iris, { rotation:-50 }, { rotation:50, duration:1.65, ease:"sine.inOut" }, 0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.4);
      accentFade(0.95); stdContent(0.9);
      break;
    }

    // ── 108 · Jaws ────────────────────────────────────────────────────────
    case 108: {
      // Two toothed jaws snap shut, their teeth interlocking exactly along one
      // zig-zag seam, then slide apart sideways. A green lining peeks out from
      // under the upper jaw.
      const teeth = 9, amp = 7, seam = [];
      for (let j = teeth; j >= 0; j--) seam.push(`${+(j * 100 / teeth).toFixed(2)}% ${50 + (j % 2 ? amp : -amp)}%`);
      const upper  = makeCover(container, "#030409", { zIndex:"12", clipPath:`polygon(0% 0%, 100% 0%, ${seam.join(", ")})` });
      const lining = makeCover(container, "#9CEC5B", { zIndex:"11", clipPath:`polygon(0% 0%, 100% 0%, ${seam.join(", ")})` });
      const lower  = makeCover(container, "#030409", { zIndex:"10", clipPath:`polygon(0% 100%, 100% 100%, ${seam.join(", ")})` });
      cleanups.push(() => [upper, lining, lower].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      gsap.set(lining, { y:10 });
      const top = [upper, lining];
      tl.fromTo(top,   { yPercent:-100 }, { yPercent:0, duration:0.55, ease:"back.out(1.6)" }, 0)
        .fromTo(lower, { yPercent: 100 }, { yPercent:0, duration:0.55, ease:"back.out(1.6)" }, 0)
        .to(top,   { xPercent:-100, duration:0.6, ease:"expo.in" }, 0.8)
        .to(lower, { xPercent: 100, duration:0.6, ease:"expo.in" }, 0.8)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.8); stdContent(0.9);
      break;
    }

    // ── 109 · CRT Off ─────────────────────────────────────────────────────
    case 109: {
      // Old-TV power cycle: the picture is squeezed into a glowing line, the
      // line collapses to a dot and dies, then the set powers back on with the
      // new page.
      const { wrap, stripes } = makeStripes(container, 2, "#030409", "column");
      const beam = document.createElement("div");
      Object.assign(beam.style, {
        position:"absolute", left:"0", right:"0", top:"50%", height:"4px", marginTop:"-2px",
        background:"#fff", boxShadow:"0 0 22px 6px rgba(156,236,91,0.9), 0 0 70px 16px rgba(156,236,91,0.45)",
        zIndex:"11", pointerEvents:"none"
      });
      container.appendChild(beam);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); if(beam.parentNode) container.removeChild(beam); });
      gsap.set(beam, { opacity:0, scaleX:1, scaleY:1 });
      tl.fromTo(stripes[0], { yPercent:-100 }, { yPercent:0, duration:0.45, ease:"power3.in" }, 0)
        .fromTo(stripes[1], { yPercent: 100 }, { yPercent:0, duration:0.45, ease:"power3.in" }, 0)
        .fromTo(beam, { opacity:0 }, { opacity:1, duration:0.08, ease:"none" }, 0.4)
        .to(beam, { scaleX:0.012, scaleY:3, duration:0.4, ease:"expo.in" }, 0.5)
        .to(beam, { opacity:0, duration:0.08, ease:"none" }, 0.88)
        .to(beam, { opacity:1, scaleX:1, scaleY:1, duration:0.25, ease:"expo.out" }, 1.1)
        .to(stripes[0], { yPercent:-100, duration:0.55, ease:"expo.inOut" }, 1.25)
        .to(stripes[1], { yPercent: 100, duration:0.55, ease:"expo.inOut" }, 1.25)
        .to(beam, { opacity:0, duration:0.3, ease:"power2.out" }, 1.35)
        .fromTo(bg, { scale:1.08 }, { scale:1, duration:1.1, ease:"expo.out" }, 1.2);
      accentFade(1.25); stdContent(1.3);
      break;
    }

    // ── 110 · Equalizer ───────────────────────────────────────────────────
    case 110: {
      // Twenty bars bounce like a level meter, climb to full height, flip to
      // black and drop away.
      const rng = makeRng(110), n = 20;
      const { wrap, stripes } = makeStripes(container, n, "#9CEC5B");
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const level = () => Array.from({ length: n }, () => 0.15 + rng() * 0.8);
      const a = level(), b = level();
      gsap.set(stripes, { transformOrigin:"50% 100%" });
      tl.fromTo(stripes, { scaleY:0 }, { scaleY:(i) => a[i], duration:0.18, stagger:0.008, ease:"power2.out" }, 0)
        .to(stripes, { scaleY:(i) => b[i], duration:0.18, stagger:0.008, ease:"power2.inOut" }, 0.22)
        .to(stripes, { scaleY:1.02, duration:0.3, stagger:{ amount:0.15, from:"center" }, ease:"expo.out" }, 0.55)
        .to(stripes, { backgroundColor:"#030409", duration:0.22, ease:"power2.inOut" }, 0.88)
        .to(stripes, { scaleY:0, duration:0.4, stagger:{ amount:0.25, from:"edges" }, ease:"power3.in" }, 1.15)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 1.0);
      accentFade(1.15); stdContent(1.1);
      break;
    }

    // ── 111 · Gooey Blobs ─────────────────────────────────────────────────
    case 111: {
      // Forty-five circles swell at random and melt into one another thanks to
      // an SVG gooey filter, flood the screen, then drain away the same way.
      const rng = makeRng(111);
      const { wrap, cells } = makeGrid(container, 5, 9);
      const goo = makeGooFilter(container, 13);
      wrap.style.filter = goo.css;
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); goo.remove(); });
      gsap.set(cells, { borderRadius:"50%" });
      const inDelay = cells.map(() => rng() * 0.4), outDelay = cells.map(() => rng() * 0.35);
      // scale 1.7 > √2 so every ellipse also covers the corners of its own cell
      tl.fromTo(cells, { scale:0 }, { scale:1.7, duration:0.6, stagger:(i) => inDelay[i], ease:"power2.out" }, 0)
        .to(cells, { scale:0, duration:0.5, stagger:(i) => outDelay[i], ease:"power2.in" }, 1.05)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(1.05); stdContent(1.0);
      break;
    }

    // ── 112 · Liquid Drip ─────────────────────────────────────────────────
    case 112: {
      // Thirteen columns of liquid fall at different speeds; the gooey filter
      // rounds and merges their leading edges into one dripping curtain, which
      // then drains off the bottom of the screen.
      const rng = makeRng(112), n = 13;
      const wrap = makeCover(container, "transparent", { overflow:"hidden" });
      const goo = makeGooFilter(container, 15);
      wrap.style.filter = goo.css;
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); goo.remove(); });
      // Each drip is 118% tall and starts at top:-12%, so yPercent 0 covers the screen
      // and yPercent -100 / +100 park it fully above / below the viewport.
      for (let i = 0; i < n; i++) {
        const d = document.createElement("div");
        Object.assign(d.style, {
          position:"absolute", left:`${(i * 100 / n - 0.25).toFixed(2)}%`, width:`${(100 / n + 0.5).toFixed(2)}%`,
          top:"-12%", height:"118%", background:"#030409", borderRadius:"0 0 50% 50% / 0 0 56px 56px",
          transform:"translateZ(0)", backfaceVisibility:"hidden"
        });
        wrap.appendChild(d);
        tl.fromTo(d, { yPercent:-100 }, { yPercent:0, duration:0.5 + rng() * 0.25, ease:"power1.in" }, rng() * 0.3)
          .to(d, { yPercent:100, duration:0.5, ease:"power1.in" }, 1.1 + rng() * 0.3);
      }
      tl.fromTo(bg, { scale:1.1 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(1.1); stdContent(1.1);
      break;
    }

    // ── 113 · Spiral Grid ─────────────────────────────────────────────────
    case 113: {
      // A 6 × 10 grid fills in a clockwise spiral from the outer edge inwards,
      // then empties from the centre back out.
      const rows = 6, cols = 10, total = rows * cols;
      const { wrap, cells } = makeGrid(container, rows, cols);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const rank = rankOf(spiralOrder(rows, cols)), perIn = 0.6 / total, perOut = 0.5 / total;
      tl.fromTo(cells, { scale:0, rotation:-90 }, { scale:1.04, rotation:0, duration:0.35, stagger:(i) => rank[i] * perIn, ease:"back.out(1.6)" }, 0)
        .to(cells, { scale:0, rotation:90, duration:0.3, stagger:(i) => (total - 1 - rank[i]) * perOut, ease:"power3.in" }, 1.0)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.0);
      break;
    }

    // ── 114 · Serpentine ──────────────────────────────────────────────────
    case 114: {
      // A snake of black tiles winds across the screen row by row (left→right,
      // then right→left…). Each tile grows in the direction of travel and the
      // tail retraces the same path on the way out.
      const rows = 8, cols = 12, total = rows * cols;
      const { wrap, cells } = makeGrid(container, rows, cols);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const rank = rankOf(serpentineOrder(rows, cols)), perIn = 0.7 / total, perOut = 0.6 / total;
      gsap.set(cells, { transformOrigin:(i) => (Math.floor(i / cols) % 2 === 0 ? "0% 50%" : "100% 50%") });
      tl.fromTo(cells, { scaleX:0 }, { scaleX:1.03, duration:0.12, stagger:(i) => rank[i] * perIn, ease:"none" }, 0)
        .to(cells, { scaleX:0, duration:0.12, stagger:(i) => rank[i] * perOut, ease:"none" }, 0.9)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(0.95);
      break;
    }

    // ── 115 · Honeycomb ───────────────────────────────────────────────────
    case 115: {
      // Hexagonal tiles bloom out of the centre like a honeycomb filling with
      // wax, then collapse from the edges inwards.
      const { wrap, tiles, dist } = makeHoneycomb(container);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(tiles, { scale:0, rotation:-60 }, { scale:1.14, rotation:0, duration:0.45, stagger:(i) => dist[i] * 0.55, ease:"back.out(1.5)" }, 0)
        .to(tiles, { scale:0, rotation:60, duration:0.4, stagger:(i) => (1 - dist[i]) * 0.4, ease:"power3.in" }, 1.05)
        .fromTo(bg, { scale:1.12 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.3);
      accentFade(1.05); stdContent(1.05);
      break;
    }

    // ── 116 · Preloader ───────────────────────────────────────────────────
    case 116: {
      // The classic site preloader: a panel rises, a big counter runs 0 → 100
      // while a progress line fills, then the panel lifts away.
      const panel = makeCover(container, "#030409", { overflow:"hidden" });
      const num = document.createElement("div");
      Object.assign(num.style, {
        position:"absolute", left:"clamp(1rem, 3vw, 3rem)", bottom:"clamp(1.2rem, 3vw, 3rem)",
        fontFamily:"inherit", fontWeight:"700", fontSize:"clamp(5rem, 24vw, 20rem)", lineHeight:"0.8",
        letterSpacing:"-0.05em", color:"#f8f9ff", fontVariantNumeric:"tabular-nums", whiteSpace:"nowrap"
      });
      num.textContent = "0";
      const bar = document.createElement("div");
      Object.assign(bar.style, { position:"absolute", left:"0", right:"0", bottom:"0", height:"6px", background:"#9CEC5B", transformOrigin:"0% 50%" });
      panel.append(num, bar);
      cleanups.push(() => { if(panel.parentNode) container.removeChild(panel); });
      const count = { n:0 };
      tl.fromTo(panel, { yPercent:100 }, { yPercent:0, duration:0.55, ease:"expo.out" }, 0)
        .fromTo(bar, { scaleX:0 }, { scaleX:1, duration:0.85, ease:"power2.inOut" }, 0.3)
        .fromTo(count, { n:0 }, { n:100, duration:0.85, ease:"power2.inOut", onUpdate: () => { num.textContent = Math.round(count.n); } }, 0.3)
        .to(panel, { yPercent:-100, duration:0.65, ease:"expo.inOut" }, 1.35)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 1.2);
      accentFade(1.35); stdContent(1.5);
      break;
    }

    // ── 117 · Marquee ─────────────────────────────────────────────────────
    case 117: {
      // A panel sweeps in carrying two rows of giant type that scroll in
      // opposite directions, then sweeps off the other side.
      const word = "swap";                                  // ← put your own brand word here
      const panel = makeCover(container, "#030409", { overflow:"hidden", display:"flex", flexDirection:"column", justifyContent:"center" });
      const rows = [0, 1].map((r) => {
        const row = document.createElement("div");
        Object.assign(row.style, {
          display:"flex", gap:"0.3em", width:"max-content", whiteSpace:"nowrap",
          fontWeight:"800", fontSize:"clamp(5rem, 32vh, 22rem)", lineHeight:"0.95", letterSpacing:"-0.05em"
        });
        for (let k = 0; k < 8; k++) {
          const s = document.createElement("span");
          s.textContent = word;
          if ((k + r) % 2) { s.style.color = "transparent"; s.style.webkitTextStroke = "2px #9CEC5B"; }
          else s.style.color = "#9CEC5B";
          row.appendChild(s);
        }
        panel.appendChild(row);
        return row;
      });
      cleanups.push(() => { if(panel.parentNode) container.removeChild(panel); });
      tl.fromTo(panel, { xPercent:100 }, { xPercent:0, duration:0.7, ease:"expo.out" }, 0)
        .fromTo(rows[0], { xPercent:0 },   { xPercent:-30, duration:1.6, ease:"none" }, 0)
        .fromTo(rows[1], { xPercent:-30 }, { xPercent:0,   duration:1.6, ease:"none" }, 0)
        .to(panel, { xPercent:-100, duration:0.6, ease:"expo.in" }, 0.95)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(0.95); stdContent(1.05);
      break;
    }

    // ── 118 · Theatre Curtains ────────────────────────────────────────────
    case 118: {
      // Pleated velvet curtains are drawn shut from both sides, then gather
      // back into the wings. Scaling the cloth compresses its pleats like real
      // fabric, and a green trim runs down each leading edge.
      const wrap = makeCover(container, "transparent", { overflow:"hidden" });
      const cloth = "linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0) 24%), " +
                    "repeating-linear-gradient(90deg, #030409 0%, #181c38 7%, #030409 14%)";
      const hang = (side) => {
        const c = document.createElement("div");
        Object.assign(c.style, {
          position:"absolute", top:"0", bottom:"0", [side]:"0", width:"50.5%", background: cloth, boxSizing:"border-box",
          [side === "left" ? "borderRight" : "borderLeft"]:"4px solid #9CEC5B",
          transformOrigin: side === "left" ? "0% 50%" : "100% 50%",
          transform:"translateZ(0)", backfaceVisibility:"hidden"
        });
        wrap.appendChild(c);
        return c;
      };
      const drapes = [hang("left"), hang("right")];
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(drapes, { scaleX:0 }, { scaleX:1, duration:0.7, ease:"power2.inOut" }, 0)
        .to(drapes, { scaleX:0, duration:0.7, ease:"power2.inOut" }, 1.0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(1.0); stdContent(1.05);
      break;
    }

    // ── 119 · Chevron Rush ────────────────────────────────────────────────
    case 119: {
      // An arrow-headed wipe: the black cover's leading edge is a chevron, and
      // a green chevron rides just ahead of it.
      const chevron = (x) => `polygon(0% 0%, ${x}% 0%, ${x + 30}% 50%, ${x}% 100%, 0% 100%)`;
      const lead = makeCover(container, "#9CEC5B", { zIndex:"4" });
      cleanups.push(() => { if(lead.parentNode) container.removeChild(lead); });
      tl.fromTo(lead, { clipPath: chevron(-36) }, { clipPath: chevron(124), duration:1.0, ease:"expo.inOut" }, 0)
        .fromTo(mask, { clipPath: chevron(-45) }, { clipPath: chevron(115), duration:1.0, ease:"expo.inOut" }, 0.05)
        .fromTo(bg, { xPercent:-8, scale:1.08 }, { xPercent:0, scale:1, duration:1.2, ease:"expo.out" }, 0.1);
      accentFade(0.2); stdContent(0.5);
      break;
    }

    // ── 120 · Supernova ───────────────────────────────────────────────────
    case 120: {
      // Finale: a white-hot core ignites, a spinning corona of rays blasts
      // outward, the black iris swallows it, and a flash hides the page swap.
      const rays = makeCover(container, "transparent", {
        inset:"-50%", zIndex:"4",                            // oversized so rotation never exposes a corner
        background:"repeating-conic-gradient(from 0deg at 50% 50%, #9CEC5B 0deg 5deg, transparent 5deg 10deg)"
      });
      const flash = makeCover(container, "#fff", { zIndex:"11" });
      const core = document.createElement("div");           // soft radial bloom rather than a hard disc, so it fades like light
      Object.assign(core.style, {
        position:"absolute", left:"50%", top:"50%", width:"34vmin", height:"34vmin", marginLeft:"-17vmin", marginTop:"-17vmin",
        borderRadius:"50%", zIndex:"12", pointerEvents:"none",
        background:"radial-gradient(circle closest-side, #fff 0%, #fff 30%, rgba(156,236,91,0.6) 62%, rgba(156,236,91,0) 100%)"
      });
      container.appendChild(core);
      cleanups.push(() => [rays, flash, core].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      tl.fromTo(core, { scale:0, opacity:1 }, { scale:1, duration:0.25, ease:"power3.out" }, 0)
        .to(core, { scale:7, opacity:0, duration:0.7, ease:"power2.in" }, 0.25)
        .fromTo(rays, { clipPath:"circle(0% at 50% 50%)", rotation:-50 }, { clipPath:"circle(46% at 50% 50%)", rotation:50, duration:1.05, ease:"power2.out" }, 0.1)
        .fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(142% at 50% 50%)", duration:0.85, ease:"power3.inOut" }, 0.3)
        .fromTo(flash, { opacity:0 }, { opacity:0.9, duration:0.1, ease:"power2.in" }, 0.88)
        .to(flash, { opacity:0, duration:0.4, ease:"power2.out" }, 0.98)
        .fromTo(bg, { scale:1.3 }, { scale:1, duration:1.6, ease:"expo.out" }, 0.2);
      accentFade(0.85); stdContent(1.05);
      break;
    }


    // ── 121 · Bayer Dither ────────────────────────────────────────────────
    case 121: {
      // A 16 × 9 grid dissolves in following the classic 4 × 4 Bayer ordered-dither
      // matrix, so the cover densifies as a regular dot lattice, then dissolves out
      // in the same order.
      const rows = 9, cols = 16;
      const { wrap, cells } = makeGrid(container, rows, cols);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const bayer = [0, 8, 2, 10,  12, 4, 14, 6,  3, 11, 1, 9,  15, 7, 13, 5];
      const level = cells.map((_, i) => bayer[(Math.floor(i / cols) % 4) * 4 + ((i % cols) % 4)]);
      tl.fromTo(cells, { opacity:0, scale:0.4 }, { opacity:1, scale:1.04, duration:0.08, stagger:(i) => level[i] * 0.04, ease:"none" }, 0)
        .to(cells, { opacity:0, scale:0.4, duration:0.08, stagger:(i) => level[i] * 0.035, ease:"none" }, 0.85)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.85); stdContent(0.8);
      break;
    }

    // ── 122 · Halftone ────────────────────────────────────────────────────
    case 122: {
      // A 20 × 12 grid of dots swells in a diagonal wave from the top-left. Dots
      // near the wave front are still small, so the cover resolves like a print
      // halftone before the dots merge into solid colour; the wave keeps travelling
      // in the same direction as the dots drain away.
      const rows = 12, cols = 20;
      const { wrap, cells } = makeGrid(container, rows, cols);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(cells, { borderRadius:"50%" });
      const wave = (amount) => ({ amount, grid:[rows, cols], from:"start" });
      // scale 1.6 > √2 so neighbouring dots overlap and also reach the cell corners
      tl.fromTo(cells, { scale:0 }, { scale:1.6, duration:0.45, ease:"power2.out", stagger:wave(0.55) }, 0)
        .to(cells, { scale:0, duration:0.35, ease:"power2.in", stagger:wave(0.45) }, 0.95)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.95); stdContent(0.95);
      break;
    }

    // ── 123 · Low Poly ────────────────────────────────────────────────────
    case 123: {
      // A triangle lattice pops in tile by tile at random (seeded, so it is the
      // same every time), in shades of navy with the odd green facet, then
      // collapses the same way.
      const rng = makeRng(123);
      const tones = ["#030409","#030409","#030409","#030409","#030409","#030409",
                     "#060811","#060811","#060811","#060811","#060811",
                     "#0a0d19","#0a0d19","#0a0d19","#0a0d19",
                     "#10142a","#10142a","#10142a","#10142a","#9CEC5B"];
      const { wrap, tris, ups } = makeTriangles(container, rng, 120, tones);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      gsap.set(tris, { transformOrigin:(i) => (ups[i] ? "50% 66.7%" : "50% 33.3%") });
      const inD = tris.map(() => rng() * 0.5), outD = tris.map(() => rng() * 0.4);
      tl.fromTo(tris, { scale:0 }, { scale:1.12, duration:0.35, stagger:(i) => inD[i], ease:"back.out(1.8)" }, 0)
        .to(tris, { scale:0, duration:0.3, stagger:(i) => outD[i], ease:"power2.in" }, 0.95)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.95); stdContent(0.95);
      break;
    }

    // ── 124 · Hand Fan ────────────────────────────────────────────────────
    case 124: {
      // A hand fan opens around a pivot at the bottom-centre: nine blades swing up
      // from the left to cover the screen, then keep turning clockwise out of view.
      // Each blade is an oversized box centred on the pivot, so rotating it about its
      // own centre swings the wedge around the pivot at true angles.
      const W = container.clientWidth || 1280, H = container.clientHeight || 720;
      const hw = 10.6, R = Math.hypot(W, H) * 1.3;               // blade half-angle (°) and length (px)
      const far = (deg) => {
        const a = deg * Math.PI / 180;
        return `${(50 + R * Math.sin(a) / (4 * W) * 100).toFixed(3)}% ${(50 - R * Math.cos(a) / (4 * H) * 100).toFixed(3)}%`;
      };
      const wedge = `polygon(50% 50%, ${far(-hw)}, ${far(hw)})`;
      const blades = Array.from({ length: 9 }, (_, k) => makeCover(container, k % 2 ? "#141828" : "#030409", {
        inset:"auto", width:"400%", height:"400%", left:"-150%", top:"-100%", clipPath: wedge
      }));
      const cap = document.createElement("div");
      Object.assign(cap.style, { position:"absolute", left:"50%", top:"100%", width:"2.6vmin", height:"2.6vmin", margin:"-1.3vmin 0 0 -1.3vmin",
        borderRadius:"50%", background:"#9CEC5B", zIndex:"11", pointerEvents:"none" });
      container.appendChild(cap);
      cleanups.push(() => { blades.concat(cap).forEach((el) => { if(el.parentNode) container.removeChild(el); }); });
      gsap.set(blades, { transformOrigin:"50% 50%" });
      // -102° / +102° park a blade wholly below the bottom edge (out of sight)
      tl.fromTo(blades, { rotation:-102 }, { rotation:(i) => -80 + 20 * i, duration:0.5, stagger:0.04, ease:"power3.inOut" }, 0)
        .to(blades, { rotation:102, duration:0.5, stagger:0.04, ease:"power3.inOut" }, 0.95)
        .fromTo(cap, { scale:0 }, { scale:1, duration:0.25, ease:"back.out(2)" }, 0)
        .to(cap, { scale:0, duration:0.25, ease:"power2.in" }, 1.3)
        .fromTo(bg, { scale:1.1, rotation:-5 }, { scale:1, rotation:0, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.95); stdContent(0.95);
      break;
    }

    // ── 125 · Zipper ──────────────────────────────────────────────────────
    case 125: {
      // A zip is pulled down the screen: two panels with interlocking zig-zag teeth
      // close behind a slider, then the slider rides back up and unzips them. The
      // closing front is computed per row from one progress value, so it reverses.
      const N = 12, S = 3, tooth = 3.2;                      // rows, closing window (rows), tooth depth (% of width)
      const lp = makeCover(container, "#030409");
      const rp = makeCover(container, "#0d1120");
      const slider = document.createElement("div");
      Object.assign(slider.style, { position:"absolute", left:"50%", top:"0", width:"5.5vmin", height:"8vmin", margin:"-4vmin 0 0 -2.75vmin",
        background:"#9CEC5B", borderRadius:"1.2vmin", zIndex:"11", pointerEvents:"none", boxShadow:"0 0 24px rgba(156,236,91,0.55)" });
      container.appendChild(slider);
      cleanups.push(() => [lp, rp, slider].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      const zip = { a:0 };
      const draw = () => {
        const L = [], Rr = [];
        for (let k = 0; k <= N; k++) {
          const c = Math.min(1, Math.max(0, (zip.a * (N + S) - k) / S));   // 0 open … 1 closed at this row boundary
          const gap = (1 - c) * 58, x = 50 + (k % 2 ? tooth : -tooth), y = (k * 100 / N).toFixed(2);
          L.push(`${(x - gap + 0.25).toFixed(2)}% ${y}%`);
          Rr.push(`${(x + gap - 0.25).toFixed(2)}% ${y}%`);
        }
        lp.style.clipPath = `polygon(0% 0%, ${L.join(", ")}, 0% 100%)`;
        rp.style.clipPath = `polygon(100% 0%, ${Rr.join(", ")}, 100% 100%)`;
        slider.style.top  = `${((zip.a * (N + S) - S / 2) * 100 / N).toFixed(2)}%`;
      };
      draw();
      tl.fromTo(zip, { a:0 }, { a:1, duration:0.65, ease:"power2.inOut", onUpdate:draw }, 0)
        .to(zip, { a:0, duration:0.65, ease:"power2.inOut", onUpdate:draw }, 0.85)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.85); stdContent(0.8);
      break;
    }

    // ── 126 · Card Deal ───────────────────────────────────────────────────
    case 126: {
      // Six rounded cards are dealt onto the screen, each landing from a different
      // tilt, then flicked off to alternating sides from the top of the stack down.
      const rng = makeRng(126);
      const tones = ["#2b3354", "#232a47", "#1b2139", "#131829", "#0a0d1a", "#030409"];
      const cards = tones.map((c) => makeCover(container, c, {
        inset:"-2%", borderRadius:"2.4rem", border:"1px solid rgba(255,255,255,0.07)", boxShadow:"0 -18px 50px rgba(0,0,0,0.55)"
      }));
      cleanups.push(() => cards.forEach((c) => { if(c.parentNode) container.removeChild(c); }));
      const tilt = tones.map(() => (rng() < 0.5 ? -1 : 1) * (8 + rng() * 14)), side = tones.map((_, i) => (i % 2 ? 1 : -1));
      // start well below the screen: a tilted card's raised corner and its 68px shadow must stay out of view
      tl.fromTo(cards, { yPercent:165, rotation:(i) => tilt[i], scale:0.92 }, { yPercent:0, rotation:0, scale:1, duration:0.55, stagger:0.07, ease:"back.out(1.15)" }, 0)
        .to(cards, { xPercent:(i) => side[i] * 150, rotation:(i) => side[i] * 24, duration:0.5, stagger:{ each:0.06, from:"end" }, ease:"power3.in" }, 0.9)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(0.9);
      break;
    }

    // ── 127 · Terminal Boot ───────────────────────────────────────────────
    case 127: {
      // A shell window opens on a scan-lined panel, types a few lines, then lifts away.
      const lines = ["> swap --next", "resolving route ........ ok", "swapping page ......... ok", "ready"];
      const full = lines.join("\n");
      const panel = makeCover(container, "#030409", {
        overflow:"hidden", color:"#8e94a8",
        fontFamily:'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
        background:"repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 3px), #030409"
      });
      const pre = document.createElement("pre");
      Object.assign(pre.style, { position:"absolute", left:"6vw", top:"14vh", margin:"0", font:"inherit", fontSize:"clamp(0.95rem, 2.3vw, 1.7rem)", lineHeight:"1.75", whiteSpace:"pre" });
      panel.appendChild(pre);
      cleanups.push(() => { if(panel.parentNode) container.removeChild(panel); });
      const type = { n:0 };
      const show = () => {
        const s = full.slice(0, Math.round(type.n)).replace(/&/g, "&amp;").replace(/</g, "&lt;");
        pre.innerHTML = s.replace(/^>/gm, '<b style="color:#9CEC5B">&gt;</b>').replace(/\bok\b/g, '<b style="color:#9CEC5B">ok</b>') +
          '<span style="display:inline-block;width:0.6em;height:1.1em;margin-left:0.15em;vertical-align:-0.2em;background:#9CEC5B"></span>';
      };
      show();
      tl.fromTo(panel, { clipPath:"inset(50% 0% 50% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.3, ease:"expo.out" }, 0)
        .fromTo(type, { n:0 }, { n:full.length, duration:0.65, ease:"none", onUpdate:show }, 0.25)
        .to(panel, { yPercent:-100, duration:0.5, ease:"expo.inOut" }, 1.05)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 1.0);
      accentFade(1.05); stdContent(1.05);
      break;
    }

    // ── 128 · Countdown ───────────────────────────────────────────────────
    case 128: {
      // Film-leader countdown: an iris opens on a crosshair, a radar sweep makes
      // three turns while 3 → 2 → 1 ticks over (each tick flashes), then the iris closes.
      const panel = makeCover(container, "#030409", { overflow:"hidden" });
      const make = (css) => { const d = document.createElement("div"); Object.assign(d.style, css); panel.appendChild(d); return d; };
      const disc = { position:"absolute", left:"50%", top:"50%", width:"64vmin", height:"64vmin", margin:"-32vmin 0 0 -32vmin", borderRadius:"50%", boxSizing:"border-box" };
      make({ position:"absolute", left:"0", right:"0", top:"50%", height:"1px", background:"rgba(255,255,255,0.2)" });
      make({ position:"absolute", top:"0", bottom:"0", left:"50%", width:"1px", background:"rgba(255,255,255,0.2)" });
      make({ ...disc, border:"2px solid rgba(255,255,255,0.28)" });
      const sweep = make({ ...disc, background:"conic-gradient(from 0deg, rgba(156,236,91,0) 0deg, rgba(156,236,91,0) 250deg, rgba(156,236,91,0.5) 356deg, rgba(156,236,91,0.95) 360deg)" });
      const num = make({ position:"absolute", inset:"0", display:"flex", alignItems:"center", justifyContent:"center",
        fontSize:"46vmin", fontWeight:"700", lineHeight:"1", color:"#f4f6ff", fontVariantNumeric:"tabular-nums" });
      const flash = make({ position:"absolute", inset:"0", background:"#fff", opacity:"0" });
      num.textContent = "3";
      cleanups.push(() => { if(panel.parentNode) container.removeChild(panel); });
      const cd = { n:3 };
      const tick = () => {
        num.textContent = Math.max(1, Math.ceil(cd.n));
        flash.style.opacity = (0.22 * Math.pow(cd.n % 1, 5)).toFixed(3);   // a short pulse right after each number change
      };
      tl.fromTo(panel, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(142% at 50% 50%)", duration:0.3, ease:"expo.out" }, 0)
        .fromTo(cd, { n:3 }, { n:0, duration:0.9, ease:"none", onUpdate:tick }, 0.25)
        .fromTo(sweep, { rotation:0 }, { rotation:1080, duration:0.9, ease:"none" }, 0.25)
        .to(panel, { clipPath:"circle(0% at 50% 50%)", duration:0.35, ease:"expo.inOut" }, 1.2)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 1.1);
      accentFade(1.2); stdContent(1.25);
      break;
    }

    // ── 129 · Water Rise ──────────────────────────────────────────────────
    case 129: {
      // Two layers of water (green behind, navy in front) rise with rolling wave
      // surfaces — the wave phase keeps running while the level fills, then drains.
      const back  = makeCover(container, "#9CEC5B");
      const front = makeCover(container, "#030409");
      cleanups.push(() => [back, front].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      const sea = { lvl:112, ph:0 };
      const surface = (lvl, amp, len, ph) => {
        const pts = [];
        for (let x = 0; x <= 100; x += 4) pts.push(`${x}% ${(lvl + amp * Math.sin(x / len * Math.PI * 2 + ph)).toFixed(2)}%`);
        return `polygon(${pts.join(", ")}, 100% 140%, 0% 140%)`;
      };
      const draw = () => {
        back.style.clipPath  = surface(sea.lvl - 4, 3.2, 46, sea.ph);
        front.style.clipPath = surface(sea.lvl, 2.6, 38, -sea.ph * 1.35 + 1.2);
      };
      draw();
      tl.fromTo(sea, { lvl:112 }, { lvl:-14, duration:0.85, ease:"power2.inOut", onUpdate:draw }, 0)
        .to(sea, { lvl:114, duration:0.8, ease:"power2.inOut", onUpdate:draw }, 1.0)
        .fromTo(sea, { ph:0 }, { ph:14, duration:1.85, ease:"none", onUpdate:draw }, 0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(1.0); stdContent(1.0);
      break;
    }

    // ── 130 · Brick Wall ──────────────────────────────────────────────────
    case 130: {
      // A wall is laid in running bond: eight courses of bricks slide in alternately
      // from the left and the right, each course starting a beat after the last.
      const rng = makeRng(130), rows = 8, per = 6, bw = 100 / per, bh = 100 / rows;
      const wrap = makeCover(container, "transparent", { overflow:"hidden" });
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const tones = ["#02030a", "#0a0d19", "#12162c"], bricks = [], rowOf = [], seq = [];
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i <= per; i++) {
          const b = document.createElement("div");
          Object.assign(b.style, {
            position:"absolute", left:`${(i * bw - (r % 2 ? bw / 2 : 0)).toFixed(3)}%`, top:`${(r * bh).toFixed(3)}%`,
            width:`${(bw + 0.3).toFixed(3)}%`, height:`${(bh + 0.4).toFixed(3)}%`,
            background: tones[Math.floor(rng() * tones.length)], boxShadow:"inset 0 0 0 1px rgba(255,255,255,0.09)",
            transformOrigin: r % 2 ? "100% 50%" : "0% 50%", transform:"translateZ(0)", backfaceVisibility:"hidden"
          });
          wrap.appendChild(b);
          bricks.push(b); rowOf.push(r); seq.push(r % 2 ? per - i : i);
        }
      }
      const d = (i) => rowOf[i] * 0.045 + seq[i] * 0.03;
      tl.fromTo(bricks, { scaleX:0 }, { scaleX:1.02, duration:0.28, stagger:(i) => d(i), ease:"power3.out" }, 0)
        .to(bricks, { scaleX:0, duration:0.25, stagger:(i) => d(i) * 0.8, ease:"power3.in" }, 0.95)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.95); stdContent(0.9);
      break;
    }

    // ── 131 · Mondrian ────────────────────────────────────────────────────
    case 131: {
      // Eight colour blocks tile the screen like a Mondrian canvas. Each wipes in
      // from a chosen edge, and leaves (in a shuffled order) through the opposite one.
      const blocks = [                       //  x   y   w   h   colour      enters from
        [ 0,  0, 38, 62, "#0c0f1d", "top"    ],
        [38,  0, 24, 38, "#9CEC5B", "top"    ],
        [62,  0, 38, 38, "#030409", "right"  ],
        [38, 38, 42, 24, "#141828", "left"   ],
        [80, 38, 20, 24, "#4f46e5", "bottom" ],
        [ 0, 62, 38, 38, "#030409", "bottom" ],
        [38, 62, 42, 38, "#0c0f1d", "right"  ],
        [80, 62, 20, 38, "#141828", "bottom" ],
      ];
      const edge = { top:["inset(0% 0% 100% 0%)", "inset(100% 0% 0% 0%)"], bottom:["inset(100% 0% 0% 0%)", "inset(0% 0% 100% 0%)"],
                     left:["inset(0% 100% 0% 0%)", "inset(0% 0% 0% 100%)"], right:["inset(0% 0% 0% 100%)", "inset(0% 100% 0% 0%)"] };
      const els = blocks.map(([x, y, w, h, c]) => makeCover(container, c, { inset:"auto", left:`${x}%`, top:`${y}%`, width:`${w + 0.3}%`, height:`${h + 0.3}%` }));
      cleanups.push(() => els.forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      blocks.forEach((blk, i) => {
        const [a, b] = edge[blk[5]];
        tl.fromTo(els[i], { clipPath:a }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.35, ease:"power3.out" }, i * 0.06)
          .to(els[i], { clipPath:b, duration:0.35, ease:"power3.in" }, 0.9 + ((i * 5) % 8) * 0.05);
      });
      tl.fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.9); stdContent(0.9);
      break;
    }

    // ── 132 · Letter Columns ──────────────────────────────────────────────
    case 132: {
      // One column per letter of a word rises from the bottom carrying a giant
      // letter that counter-slides for parallax; they leave upward in the same order.
      const word = "swap", n = word.length;                    // ← one column per letter
      const wrap = makeCover(container, "transparent", { overflow:"hidden" });
      const cols = [], spans = [];
      [...word].forEach((ch, i) => {
        const c = document.createElement("div");
        Object.assign(c.style, {
          position:"absolute", top:"0", bottom:"0", left:`${(i * 100 / n).toFixed(3)}%`, width:`${(100 / n + 0.3).toFixed(3)}%`,
          background: i % 2 ? "#0b0e1a" : "#030409", display:"flex", alignItems:"center", justifyContent:"center", overflow:"hidden"
        });
        const s = document.createElement("span");
        s.textContent = ch;
        Object.assign(s.style, { fontWeight:"800", fontSize:`min(${(100 / n * 1.6).toFixed(1)}vw, 74vh)`, lineHeight:"0.8", letterSpacing:"-0.04em" });
        if (i % 2) { s.style.color = "transparent"; s.style.webkitTextStroke = "2px #9CEC5B"; } else s.style.color = "#9CEC5B";
        c.appendChild(s); wrap.appendChild(c);
        cols.push(c); spans.push(s);
      });
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      tl.fromTo(cols,  { yPercent:100 }, { yPercent:0,   duration:0.55, stagger:0.07, ease:"expo.out" }, 0)
        .fromTo(spans, { yPercent:-60 }, { yPercent:0,   duration:0.55, stagger:0.07, ease:"expo.out" }, 0)
        .to(cols,  { yPercent:-100, duration:0.55, stagger:0.06, ease:"expo.in" }, 0.85)
        .to(spans, { yPercent:50,   duration:0.55, stagger:0.06, ease:"expo.in" }, 0.85)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.8);
      accentFade(0.85); stdContent(0.85);
      break;
    }

    // ── 133 · Barcode Scan ────────────────────────────────────────────────
    case 133: {
      // A scanner line sweeps left → right and every bar of a barcode (random
      // widths, seeded) shoots up behind it; the line then scans back and erases them.
      const rng = makeRng(133), n = 44, T = 0.55;
      const wrap = makeCover(container, "transparent", { overflow:"hidden", display:"flex" });
      const widths = Array.from({ length: n }, () => 1 + Math.floor(rng() * 4));
      const total = widths.reduce((a, b) => a + b, 0);
      const bars = [], startX = [];
      let acc = 0;
      widths.forEach((f, i) => {
        const b = document.createElement("div");
        Object.assign(b.style, { flex:`${f} 1 0`, background: i % 2 ? "#0b0e1a" : "#030409", transformOrigin:"50% 50%" });
        wrap.appendChild(b); bars.push(b); startX.push(acc / total); acc += f;
      });
      const track = document.createElement("div");           // full-width carrier; the line rides its right edge
      Object.assign(track.style, { position:"absolute", inset:"0", pointerEvents:"none", zIndex:"11" });
      const line = document.createElement("div");
      Object.assign(line.style, { position:"absolute", top:"0", bottom:"0", right:"0", width:"3px", background:"#9CEC5B", boxShadow:"0 0 18px 4px rgba(156,236,91,0.8)" });
      track.appendChild(line);
      container.appendChild(track);
      cleanups.push(() => [wrap, track].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      tl.fromTo(track, { xPercent:-100 }, { xPercent:0, duration:T, ease:"none" }, 0)
        .fromTo(line, { opacity:0 }, { opacity:1, duration:0.05, ease:"none" }, 0)        // its glow would otherwise leak in at the left edge
        .to(line, { opacity:0, duration:0.05, ease:"none" }, 0.8 + T - 0.05)
        .fromTo(bars, { scaleY:0 }, { scaleY:1.02, duration:0.2, ease:"power2.out", stagger:(i) => startX[i] * T }, 0)
        .to(track, { xPercent:-100, duration:T, ease:"none" }, 0.8)
        .to(bars, { scaleY:0, duration:0.2, ease:"power2.in", stagger:(i) => (1 - startX[i]) * T }, 0.8)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.4);
      accentFade(0.8); stdContent(0.85);
      break;
    }

    // ── 134 · Bounce Ball ─────────────────────────────────────────────────
    case 134: {
      // A ball bounces in from the top-left, squashing on every landing. The last
      // landing sends out a ring and the black iris spreads from the impact point.
      const W = container.clientWidth || 1280, H = container.clientHeight || 720;
      const d = Math.max(36, Math.min(W, H) * 0.075), gy = H * 0.84 - d;          // ball diameter, resting top
      const ix = W * 0.5 - d / 2, impactY = ((gy + d / 2) / H * 100).toFixed(2);
      const orb = (css) => { const el = document.createElement("div"); Object.assign(el.style, { position:"absolute", left:"0", top:"0", width:`${d}px`, height:`${d}px`, borderRadius:"50%", pointerEvents:"none", ...css }); container.appendChild(el); return el; };
      const ball = orb({ background:"#9CEC5B", zIndex:"11", boxShadow:"0 0 30px rgba(156,236,91,0.55)" });
      const ring = orb({ border:"2px solid #9CEC5B", boxSizing:"border-box", zIndex:"10" });   // thin: it is scaled ~40x, which thickens the border
      cleanups.push(() => [ball, ring].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      gsap.set(ball, { x:-d * 1.5, y:-d * 1.5, transformOrigin:"50% 100%" });
      gsap.set(ring, { x:ix, y:gy, opacity:0 });
      const sq = (t) => tl.to(ball, { scaleX:1.45, scaleY:0.6, duration:0.04, ease:"power1.out" }, t).to(ball, { scaleX:1, scaleY:1, duration:0.1, ease:"power1.out" }, t + 0.04);
      tl.fromTo(ball, { x:-d * 1.5 }, { x:W * 0.16 - d / 2, duration:0.22, ease:"none" }, 0).fromTo(ball, { y:-d * 1.5 }, { y:gy, duration:0.22, ease:"power2.in" }, 0);
      sq(0.22);
      tl.to(ball, { x:W * 0.28 - d / 2, duration:0.14, ease:"none" }, 0.26).to(ball, { y:H * 0.42, duration:0.14, ease:"power2.out" }, 0.26)
        .to(ball, { x:W * 0.38 - d / 2, duration:0.14, ease:"none" }, 0.40).to(ball, { y:gy, duration:0.14, ease:"power2.in" }, 0.40);
      sq(0.54);
      tl.to(ball, { x:W * 0.44 - d / 2, duration:0.09, ease:"none" }, 0.58).to(ball, { y:H * 0.66, duration:0.09, ease:"power2.out" }, 0.58)
        .to(ball, { x:ix, duration:0.09, ease:"none" }, 0.67).to(ball, { y:gy, duration:0.09, ease:"power2.in" }, 0.67);
      sq(0.76);
      tl.to(ring, { opacity:1, duration:0.01 }, 0.76)
        .fromTo(ring, { scale:0.6 }, { scale:2.4 * Math.hypot(W, H) / d, duration:0.75, ease:"power2.out" }, 0.76)
        .to(ring, { opacity:0, duration:0.55, ease:"power1.in" }, 0.85)
        .to(ball, { opacity:0, duration:0.15 }, 0.8)
        .fromTo(mask, { clipPath:`circle(0% at 50% ${impactY}%)` }, { clipPath:`circle(142% at 50% ${impactY}%)`, duration:0.75, ease:"power2.in" }, 0.76)
        .fromTo(bg, { scale:1.15 }, { scale:1, duration:1.3, ease:"expo.out" }, 0.7);
      accentFade(0.9); stdContent(1.1);
      break;
    }

    // ── 135 · Frame Draw ──────────────────────────────────────────────────
    case 135: {
      // Six nested frames are stroke-drawn from the outside in; a navy cover then
      // blooms outward from the centre underneath them, and everything un-draws again.
      // The SVG uses a pixel viewBox (1 unit = 1px) so pathLength-normalised dashes work
      // and the 2px stroke stays 2px — vector-effect: non-scaling-stroke would break the dash maths.
      const W = container.clientWidth || 1280, H = container.clientHeight || 720;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("aria-hidden", "true");
      Object.assign(svg.style, { position:"absolute", inset:"0", width:"100%", height:"100%", zIndex:"11", pointerEvents:"none", overflow:"visible" });
      svg.innerHTML = [0.03, 0.09, 0.15, 0.21, 0.27, 0.33].map((f) =>
        `<rect x="${(W * f).toFixed(1)}" y="${(H * f).toFixed(1)}" width="${(W * (1 - 2 * f)).toFixed(1)}" height="${(H * (1 - 2 * f)).toFixed(1)}" pathLength="1" fill="none" stroke="#9CEC5B" stroke-width="2" stroke-dasharray="1" stroke-dashoffset="1"/>`
      ).join("");
      container.appendChild(svg);
      const frames = [...svg.querySelectorAll("rect")];
      const cover = makeCover(container, "#030409");
      cleanups.push(() => [svg, cover].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      tl.fromTo(frames, { strokeDashoffset:1 }, { strokeDashoffset:0, duration:0.5, stagger:0.07, ease:"power2.inOut" }, 0)
        .fromTo(cover, { clipPath:"inset(50% 50% 50% 50%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.5, ease:"expo.out" }, 0.45)
        .to(frames, { strokeDashoffset:-1, duration:0.4, stagger:0.05, ease:"power2.inOut" }, 1.0)
        .to(cover, { clipPath:"inset(50% 50% 50% 50%)", duration:0.5, ease:"expo.inOut" }, 1.0)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(1.0); stdContent(1.0);
      break;
    }

    // ── 136 · Star Wipe ───────────────────────────────────────────────────
    case 136: {
      // A five-pointed star spins open from the centre until its inner circle
      // outgrows the screen; a green star rides just ahead of the black one. The
      // star's vertices are built in aspect-corrected space, so it stays a true star.
      const ar = (container.clientWidth || 16) / (container.clientHeight || 9);
      const sMax = Math.hypot(ar / 2, 0.5) / 0.382 * 1.1;
      const star = (s, rot) => {
        const pts = [];
        for (let j = 0; j < 10; j++) {
          const a = (-90 + rot + j * 36) * Math.PI / 180, r = (j % 2 ? 0.382 : 1) * s;
          pts.push(`${(50 + r * Math.cos(a) / ar * 100).toFixed(2)}% ${(50 + r * Math.sin(a) * 100).toFixed(2)}%`);
        }
        return `polygon(${pts.join(", ")})`;
      };
      const lead = makeCover(container, "#9CEC5B", { zIndex:"4" });
      cleanups.push(() => { if(lead.parentNode) container.removeChild(lead); });
      const g = { p:0 };
      const draw = () => {
        lead.style.clipPath = star(g.p * sMax * 1.07, g.p * 90);
        mask.style.clipPath = star(g.p * sMax, g.p * 90);
      };
      draw();
      tl.fromTo(g, { p:0 }, { p:1, duration:1.1, ease:"power2.inOut", onUpdate:draw }, 0)
        .fromTo(bg, { scale:1.2, rotation:-6 }, { scale:1, rotation:0, duration:1.3, ease:"expo.out" }, 0.1);
      accentFade(0.3); stdContent(0.55);
      break;
    }

    // ── 137 · Elevator ────────────────────────────────────────────────────
    case 137: {
      // Brushed-metal lift doors slide shut, the floor indicator drops in and
      // counts 1 → 3, it dings, and the doors open on the new page.
      const wrap = makeCover(container, "transparent", { overflow:"hidden" });
      const metal = "repeating-linear-gradient(90deg, transparent 0%, transparent 24%, rgba(255,255,255,0.035) 24%, rgba(255,255,255,0.035) 24.4%), " +
                    "linear-gradient(90deg, #090b11 0%, #171b28 16%, #0b0d14 34%, #131724 66%, #090b11 100%)";
      const door = (side) => {
        const el = document.createElement("div");
        Object.assign(el.style, { position:"absolute", top:"0", bottom:"0", [side]:"0", width:"50.6%", background:metal, boxSizing:"border-box",
          [side === "left" ? "borderRight" : "borderLeft"]:"3px solid #05060a", transform:"translateZ(0)", backfaceVisibility:"hidden" });
        wrap.appendChild(el);
        return el;
      };
      const doors = [door("left"), door("right")];
      const ind = document.createElement("div");
      Object.assign(ind.style, { position:"absolute", left:"50%", top:"4.5%", width:"20vmin", height:"8.5vmin", marginLeft:"-10vmin", borderRadius:"1.4vmin",
        background:"#05060a", border:"1px solid rgba(255,255,255,0.12)", display:"flex", alignItems:"center", justifyContent:"center", gap:"1.6vmin",
        fontFamily:'ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace', fontSize:"5vmin", fontWeight:"700", color:"#9CEC5B" });
      const arrow = document.createElement("span");
      Object.assign(arrow.style, { width:"0", height:"0", borderLeft:"1.3vmin solid transparent", borderRight:"1.3vmin solid transparent", borderBottom:"2.2vmin solid #9CEC5B" });
      const floor = document.createElement("span");
      floor.textContent = "1";
      ind.append(arrow, floor);
      wrap.appendChild(ind);
      cleanups.push(() => { if(wrap.parentNode) container.removeChild(wrap); });
      const lift = { n:1 };
      tl.fromTo(doors, { xPercent:(i) => (i ? 100 : -100) }, { xPercent:0, duration:0.5, ease:"power3.inOut" }, 0)
        .fromTo(ind, { yPercent:-170 }, { yPercent:0, duration:0.4, ease:"back.out(1.6)" }, 0.35)
        .fromTo(lift, { n:1 }, { n:3, duration:0.45, ease:"none", onUpdate: () => { floor.textContent = Math.round(lift.n); } }, 0.55)
        .fromTo(ind, { boxShadow:"0 0 0px rgba(156,236,91,0)" }, { boxShadow:"0 0 40px rgba(156,236,91,0.9)", duration:0.12, ease:"none" }, 1.0)
        .to(ind, { boxShadow:"0 0 0px rgba(156,236,91,0)", duration:0.35, ease:"power2.out" }, 1.12)
        .to(ind, { yPercent:-170, duration:0.3, ease:"power2.in" }, 1.1)
        .to(doors, { xPercent:(i) => (i ? 100 : -100), duration:0.5, ease:"power3.inOut" }, 1.1)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 1.0);
      accentFade(1.1); stdContent(1.1);
      break;
    }

    // ── 138 · Ribbons ─────────────────────────────────────────────────────
    case 138: {
      // Three sine-wave ribbons (green, indigo, navy) draw themselves across the
      // screen, swell until they overlap into a full cover, then thin out and un-draw.
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("aria-hidden", "true");
      Object.assign(svg.style, { position:"absolute", inset:"0", width:"100%", height:"100%", zIndex:"10", pointerEvents:"none", overflow:"visible" });
      const wave = (cy, ph) => {
        let dPath = "";
        for (let x = -10; x <= 110; x += 5) dPath += `${dPath ? "L" : "M"}${x} ${(cy + 13 * Math.sin(x / 100 * Math.PI * 2 * 1.1 + ph)).toFixed(2)} `;
        return dPath;
      };
      svg.innerHTML = [[24, 0, "#9CEC5B"], [76, 2.1, "#4f46e5"], [50, 4.2, "#030409"]].map(([cy, ph, c]) =>
        `<path d="${wave(cy, ph)}" pathLength="1" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="1"/>`
      ).join("");
      container.appendChild(svg);
      const ribbons = [...svg.querySelectorAll("path")];
      cleanups.push(() => { if(svg.parentNode) container.removeChild(svg); });
      tl.fromTo(ribbons, { strokeDashoffset:1 }, { strokeDashoffset:0, duration:0.45, stagger:0.09, ease:"power2.inOut" }, 0)
        .fromTo(ribbons, { strokeWidth:3 }, { strokeWidth:78, duration:0.5, stagger:0.07, ease:"power2.in" }, 0.4)
        .to(ribbons, { strokeWidth:3, duration:0.4, stagger:{ each:0.05, from:"end" }, ease:"power2.out" }, 1.05)
        .to(ribbons, { strokeDashoffset:-1, duration:0.3, stagger:0.05, ease:"power2.inOut" }, 1.35)
        .fromTo(bg, { scale:1.1 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.9);
      accentFade(1.05); stdContent(1.0);
      break;
    }

    // ── 139 · Lightning ───────────────────────────────────────────────────
    case 139: {
      // Three jagged bolts strike from the top; a double flash hides the instant
      // the screen snaps to black, then the afterglow fades. (Pixel viewBox, so the
      // pathLength-normalised draw-on works and the 3px stroke stays 3px.)
      const rng = makeRng(139);
      const W = container.clientWidth || 1280, H = container.clientHeight || 720;
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
      svg.setAttribute("aria-hidden", "true");
      Object.assign(svg.style, { position:"absolute", inset:"0", width:"100%", height:"100%", zIndex:"11", pointerEvents:"none", overflow:"visible",
        filter:"drop-shadow(0 0 5px #9CEC5B) drop-shadow(0 0 16px #9CEC5B)" });
      const bolt = (x0, x1) => {                                   // x0, x1 in % of the width
        let dPath = `M${(x0 / 100 * W).toFixed(1)} ${(-0.02 * H).toFixed(1)}`;
        for (let i = 1; i <= 9; i++) {
          const x = x0 + (x1 - x0) * i / 9 + (i < 9 ? (rng() - 0.5) * 12 : 0);
          dPath += ` L${(x / 100 * W).toFixed(1)} ${(i / 9 * 1.02 * H).toFixed(1)}`;
        }
        return dPath;
      };
      svg.innerHTML = [[22, 30], [52, 46], [80, 70]].map(([a, b]) =>
        `<path d="${bolt(a, b)}" pathLength="1" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round" stroke-dasharray="1" stroke-dashoffset="1"/>`
      ).join("");
      container.appendChild(svg);
      const bolts = [...svg.querySelectorAll("path")];
      const flash = makeCover(container, "#fff", { zIndex:"12" });
      cleanups.push(() => [svg, flash].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      tl.fromTo(bolts, { strokeDashoffset:1 }, { strokeDashoffset:0, duration:0.14, stagger:0.06, ease:"none" }, 0)
        .fromTo(flash, { opacity:0 }, { opacity:0.9, duration:0.06, ease:"none" }, 0.3)
        .to(flash, { opacity:0.15, duration:0.08, ease:"none" }, 0.36)
        .to(flash, { opacity:0.95, duration:0.05, ease:"none" }, 0.46)
        .to(flash, { opacity:0, duration:0.45, ease:"power2.out" }, 0.51)
        .fromTo(mask, { clipPath:"inset(0% 100% 0% 0%)" }, { clipPath:"inset(0% 0% 0% 0%)", duration:0.01, ease:"none" }, 0.32)
        .to(svg, { opacity:0, duration:0.3, ease:"power1.out" }, 0.55)
        .fromTo(bg, { scale:1.2 }, { scale:1, duration:1.2, ease:"expo.out" }, 0.3);
      accentFade(0.5); stdContent(0.6);
      break;
    }

    // ── 140 · Fireworks ───────────────────────────────────────────────────
    case 140: {
      // Finale: five rockets climb and burst into streaking sparks and falling glitter
      // (seeded, so the show is identical every time), the black iris swallows the sky
      // and a white flash covers the page swap.
      const rng = makeRng(140);
      const W = container.clientWidth || 1280, H = container.clientHeight || 720, U = Math.min(W, H) / 100;
      const wrap = makeCover(container, "transparent", { overflow:"hidden" });
      const flash = makeCover(container, "#fff", { zIndex:"11" });
      cleanups.push(() => [wrap, flash].forEach((el) => { if(el.parentNode) container.removeChild(el); }));
      const palette = ["#9CEC5B", "#ffffff", "#c9ff9e", "#7f78ff", "#ffffff"];
      const shows = [[22, 38, 0.0], [76, 32, 0.1], [50, 24, 0.2], [32, 60, 0.3], [68, 58, 0.4]];   // burst x%, y%, launch time
      shows.forEach(([bx, by, t0]) => {
        const at = (css) => {
          const el = document.createElement("div");
          Object.assign(el.style, { position:"absolute", left:`${bx}%`, top:`${by}%`, opacity:"0", ...css });
          wrap.appendChild(el);
          return el;
        };
        const rocket = at({ top:"0", width:"3px", height:`${6 * U}px`, marginLeft:"-1.5px", background:"linear-gradient(to top, #9CEC5B, rgba(156,236,91,0))" });
        const core = at({ width:`${14 * U}px`, height:`${14 * U}px`, margin:`${-7 * U}px 0 0 ${-7 * U}px`, borderRadius:"50%",
          background:"radial-gradient(circle closest-side, #fff 0%, rgba(255,255,255,0.8) 25%, rgba(156,236,91,0.35) 60%, rgba(156,236,91,0) 100%)" });
        const ang = Array.from({ length: 24 }, (_, i) => i / 24 * Math.PI * 2 + rng() * 0.2);
        const streaks = ang.map((a) => {
          const len = (2.2 + rng() * 1.4) * U, th = 0.55 * U;
          return at({ width:`${len}px`, height:`${th}px`, margin:`${-th / 2}px 0 0 ${-len / 2}px`, borderRadius:`${th}px`, background: palette[Math.floor(rng() * palette.length)] });
        });
        gsap.set(streaks, { rotation:(i) => ang[i] * 180 / Math.PI });
        const glitter = Array.from({ length: 10 }, () => {
          const sz = (0.8 + rng() * 0.6) * U;
          return at({ width:`${sz}px`, height:`${sz}px`, margin:`${-sz / 2}px 0 0 ${-sz / 2}px`, borderRadius:"50%", background: palette[Math.floor(rng() * palette.length)] });
        });
        const dist = ang.map(() => (20 + rng() * 18) * U);
        const sx = ang.map((a, i) => Math.cos(a) * dist[i]), sy = ang.map((a, i) => Math.sin(a) * dist[i] + 6 * U);   // + gravity droop
        const ga = glitter.map(() => rng() * Math.PI * 2), gd = glitter.map(() => (6 + rng() * 14) * U);
        const gx = ga.map((a, i) => Math.cos(a) * gd[i]), gy = ga.map((a, i) => Math.sin(a) * gd[i] + 14 * U);
        const tb = t0 + 0.28;
        tl.fromTo(rocket, { y:H }, { y:by / 100 * H - 6 * U, duration:0.28, ease:"power2.out" }, t0)
          .to(rocket, { opacity:1, duration:0.02 }, t0)
          .to(rocket, { opacity:0, duration:0.06 }, t0 + 0.26)
          .to(core, { opacity:1, duration:0.02 }, tb)
          .fromTo(core, { scale:0.2 }, { scale:1.6, duration:0.5, ease:"power2.out" }, tb)
          .to(core, { opacity:0, duration:0.4, ease:"power1.in" }, tb + 0.08)
          .to(streaks, { opacity:1, duration:0.02 }, tb)
          .fromTo(streaks, { x:0, y:0, scaleX:0.4 }, { x:(i) => sx[i], y:(i) => sy[i], scaleX:1, duration:0.7, ease:"power3.out" }, tb)
          .to(streaks, { opacity:0, duration:0.4, ease:"power1.in" }, tb + 0.35)
          .to(glitter, { opacity:1, duration:0.02 }, tb)
          .fromTo(glitter, { x:0, y:0 }, { x:(i) => gx[i], y:(i) => gy[i], duration:1.0, ease:"power2.out" }, tb)
          .to(glitter, { opacity:0, duration:0.4, ease:"power1.in" }, tb + 0.55);
      });
      tl.fromTo(mask, { clipPath:"circle(0% at 50% 50%)" }, { clipPath:"circle(142% at 50% 50%)", duration:0.7, ease:"power3.inOut" }, 0.75)
        .fromTo(flash, { opacity:0 }, { opacity:0.9, duration:0.1, ease:"power2.in" }, 1.0)
        .to(flash, { opacity:0, duration:0.4, ease:"power2.out" }, 1.1)
        .fromTo(bg, { scale:1.3 }, { scale:1, duration:1.6, ease:"expo.out" }, 0.2);
      accentFade(0.8); stdContent(1.1);
      break;
    }

  }

  return { tl, cleanups };
}

// ── Public factory ─────────────────────────────────────────────────────────
function createTransition(container, options = {}) {
  const id    = options.id ?? 1;
  const nodes = transitionEngineUtils.collectNodes(container);
  transitionEngineUtils.setBaseState(nodes);

  if (transitionEngineUtils.prefersReducedMotion()) {
    return transitionEngineUtils.createNoMotionController(
      () => gsap.set(nodes.mask, { clipPath:"inset(0 0 0 0)", opacity:1 }),
      () => gsap.set(nodes.mask, { clipPath:"inset(0 100% 0 0)" })
    );
  }

  let { tl, cleanups } = buildTimeline(id, nodes, container);

  return {
    play()    { tl?.timeScale(1).play(); },
    reverse() { tl?.timeScale(1).reverse(); },
    kill()    { 
      tl?.kill(); 
      tl = null; 
      cleanups.forEach(fn => fn());
    },
    get isPlaying() { return tl ? tl.isActive() : false; },
  };
}

window.PageTransitions = { createTransition };
