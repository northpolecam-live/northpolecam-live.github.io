/* North Pole Cam: two cameras, the town square and the reindeer stables.
   Each place is a pre-rendered picture (night and day). Everything that moves is drawn live on top of it:
   sky and aurora, lights, elves, reindeer, skaters, the toy train, the carousel, smoke, snow, the clock and the sleigh that fills up day by day. */
(() => {
'use strict';
const $ = id => document.getElementById(id), NP = window.NP;
const CAM_SWITCH_S = 180;                  // seconds on one camera before it switches to the other by itself
const IDLE_MS = 15 * 60 * 1000;            // back to the tap-to-connect screen after this long with no touch
const DAY_START = 9.5, DAY_END = 14.25;    // local hours: the dusky daylight fades in from 9:30 to 10:30 and out from 2:15 to 3:15 pm; the rest is night
const BW = 1920, BH = 1080, TAU = Math.PI * 2, R = Math.random;
const rnd = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) };
const app = $('app'), cv = $('c'), g = cv.getContext('2d'); let Q = 1, HD = true;
/* tablets, phones and TVs get a lighter set of pictures and a smaller canvas, so they stay smooth */
const UA = navigator.userAgent || '', LITE = /[?&]lite\b/.test(location.search) || /iPad|iPhone|iPod|Android|Silk|Tizen|Web0S|webOS|SmartTV|SMART-TV|AppleTV|CrKey|AFT|Roku|BRAVIA|TV Safari/i.test(UA) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1) || (navigator.deviceMemory && navigator.deviceMemory < 4), SFX = LITE ? '_s' : '';
const RES = [[2560, 1440], [1920, 1080], [1280, 720]]; let resI = LITE || /[?&]sd\b/.test(location.search) ? 1 : 0, tier = 0;
const ASSET_V = '?v=24';          // goes on every picture address: raise it when pictures change, so the saved copies are replaced
try { const q = JSON.parse(localStorage.getItem('np-q') || 'null'); if (q && Date.now() - q.t < 864e5 && LITE) { resI = clamp(q.r | 0, resI, 2); tier = clamp(q.k | 0, 0, 2) } } catch (e) {}
function easeOff() {          // the picture is not keeping up: first a smaller picture, then fewer effects
  if (resI < 2) setRes(resI + 1); else if (tier < 2) tier++; else return false;
  try { localStorage.setItem('np-q', JSON.stringify({ t: Date.now(), r: resI, k: tier })) } catch (e) {} return true;
}
/* the picture is drawn at 2560x1440; a computer that cannot keep up is switched down to 1920x1080 by itself (see frame) */
function setRes(i) { resI = Math.min(2, i); HD = resI < 2; cv.width = RES[resI][0]; cv.height = RES[resI][1]; Q = cv.width / 1920; g.setTransform(Q, 0, 0, Q, 0, 0); g.imageSmoothingQuality = LITE ? 'medium' : 'high' }
setRes(resI);
/* ---------- the story file: what is different from one visit to the next (story.js, changed a few times a day) ---------- */
const STORY = { updated: '', ticker: [], snow: 1, pace: 1, sky: 'green', aurora: 1, stable: { herd: 7, calves: 2, gather: [], flightEvery: 65, flightTeam: 1, elves: 8, props: [] }, town: { visitors: 2, visitEvery: 60, elves: 11, skaters: 5, play: 1, props: [] } };
const num = (v, a, b, d) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;
function applyStory(s) {
  if (!s || typeof s !== 'object') return false; const st = s.stable || {}, tw = s.town || {}, lst = v => Array.isArray(v) ? v.slice(0, 12) : [];
  STORY.updated = String(s.updated || ''); STORY.ticker = lst(s.ticker).filter(t => typeof t === 'string' && t.trim()).map(t => t.trim().slice(0, 90)); STORY.snow = num(s.snow, .3, 2.2, 1); STORY.pace = num(s.pace, .5, 2, 1); STORY.sky = ['green', 'pink', 'gold', 'blue', 'purple'].includes(s.sky) ? s.sky : 'green'; STORY.aurora = num(s.aurora, .6, 1.6, 1);
  Object.assign(STORY.stable, { herd: Math.round(num(st.herd, 3, 12, 7)), calves: Math.round(num(st.calves, 0, 4, 2)), gather: lst(st.gather), flightEvery: num(st.flightEvery, 20, 600, 65), flightTeam: Math.round(num(st.flightTeam, 1, 3, 1)), elves: Math.round(num(st.elves, 3, 12, 8)), props: lst(st.props) });
  Object.assign(STORY.town, { visitors: Math.round(num(tw.visitors, 0, 4, 2)), visitEvery: num(tw.visitEvery, 20, 900, 60), elves: Math.round(num(tw.elves, 6, 24, 11)), skaters: Math.round(num(tw.skaters, 0, 9, 5)), play: num(tw.play, 0, 3, 1), props: lst(tw.props).slice(0, 2) });
  return true;
}
try { applyStory(window.NP_STORY) } catch (e) {}
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c };
let T = 0, wind = 0.3, forceNight = null, forceDate = null;
const DAYQ = /[?&]day=(\d{1,2})\b/.exec(location.search), DOFF = DAYQ ? new Date(2026, 11, +DAYQ[1]).getTime() - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime() : 0;          /* ?day=15 shows the page as it will be on Dec 15, at the same time of day: for looking ahead, never used by the plain address */
const now = () => forceDate ? new Date(forceDate) : new Date(Date.now() + DOFF);

/* ---------- per-camera core: projection, and the grid of where figures can walk ---------- */
function Core(NP) {
  const Mi = NP.cam, F = NP.f, CAMX = NP.campos[0], CAMY = NP.campos[1];
  function proj(x, y, z, o) {
    const xc = Mi[0][0] * x + Mi[0][1] * y + Mi[0][2] * z + Mi[0][3], yc = Mi[1][0] * x + Mi[1][1] * y + Mi[1][2] * z + Mi[1][3], d = -(Mi[2][0] * x + Mi[2][1] * y + Mi[2][2] * z + Mi[2][3]);
    o.x = BW / 2 + F * xc / d; o.y = BH / 2 - F * yc / d; o.d = d; o.s = F / d; return o;
  }
  const WG = NP.walk, NX = WG.nx, NY = WG.ny, CELL = WG.cell, walk = new Uint8Array(NX * NY), crowd = new Uint8Array(NX * NY);
  { const b = atob(WG.bits); for (let i = 0; i < NX * NY; i++) walk[i] = (b.charCodeAt(i >> 3) >> (7 - (i & 7))) & 1;
  }
  const walk0 = walk.slice(), walkB = walk.slice();
  function recrowd() { for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= NX || Y >= NY || !walk[Y * NX + X]) n++ } crowd[y * NX + x] = n } }
  recrowd();
  let EXTRA = [], LAST = [];          // EXTRA: things that stand for a while and are not props (Christmas Eve: the team in its places in the square)
  function setExtra(l) { EXTRA = l; block(LAST) }
  function block(list) {          // things put down by the story file: nobody walks through them
    walk.set(walk0); LAST = list;
    for (const [x, y, r] of list.concat(EXTRA)) { if (!(r > 0)) continue; const i0 = cellX(x), j0 = cellY(y), q = Math.ceil(r / CELL) + 1; for (let j = j0 - q; j <= j0 + q; j++) for (let i = i0 - q; i <= i0 + q; i++) { if (i < 0 || j < 0 || i >= NX || j >= NY) continue; const c = j * NX + i; if (Math.hypot(wx(c) - x, wy(c) - y) <= r) walk[c] = 0 } }
    recrowd();
  }
  function openIf(fn) { for (let c = 0; c < NX * NY; c++) walk0[c] = walkB[c] || fn(wx(c), wy(c)) ? 1 : 0; walk.set(walk0); recrowd() }          // ground that the picture's dated changes free (the cleared square): asked again each time, from the ground as first loaded
  const cellX = x => Math.floor((x - WG.x0) / CELL), cellY = y => Math.floor((y - WG.y0) / CELL), wx = c => WG.x0 + ((c % NX) + .5) * CELL, wy = c => WG.y0 + (((c / NX) | 0) + .5) * CELL;
  const isWalk = (x, y) => { const i = cellX(x), j = cellY(y); return i >= 0 && j >= 0 && i < NX && j < NY && walk[j * NX + i] === 1 };
  function nearest(x, y) {
    const i0 = cellX(x), j0 = cellY(y); let best = -1, bd = 1e9;
    for (let r = 0; r < 40 && best < 0; r++) for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
      if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r || i < 0 || j < 0 || i >= NX || j >= NY || !walk[j * NX + i]) continue;
      const c = j * NX + i, d = (wx(c) - x) ** 2 + (wy(c) - y) ** 2; if (d < bd) { bd = d; best = c }
    }
    return best;
  }
  const gS = new Float32Array(NX * NY), came = new Int32Array(NX * NY), stamp = new Uint32Array(NX * NY), shut = new Uint32Array(NX * NY), hI = [], hF = []; let sid = 0;
  function hpush(i, f) { let n = hI.length; hI.push(i); hF.push(f); while (n > 0) { const p = (n - 1) >> 1; if (hF[p] <= f) break; hI[n] = hI[p]; hF[n] = hF[p]; n = p } hI[n] = i; hF[n] = f }
  function hpop() { const top = hI[0], li = hI.pop(), lf = hF.pop(), n = hI.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hF[c + 1] < hF[c]) c++; if (hF[c] >= lf) break; hI[i] = hI[c]; hF[i] = hF[c]; i = c } hI[i] = li; hF[i] = lf } return top }
  const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  function astar(a, b) {
    if (a < 0 || b < 0) return null; if (a === b) return [a];
    sid++; hI.length = 0; hF.length = 0; const bx = b % NX, by = (b / NX) | 0; gS[a] = 0; stamp[a] = sid; came[a] = -1; hpush(a, 0); let n = 0;
    while (hI.length && n++ < 80000) {
      const c = hpop(); if (c === b) break; if (shut[c] === sid) continue; shut[c] = sid; const x = c % NX, y = (c / NX) | 0;
      for (let q = 0; q < 8; q++) {
        const dx = DIRS[q][0], dy = DIRS[q][1], X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= NX || Y >= NY) continue; const k = Y * NX + X; if (!walk[k] || shut[k] === sid) continue;
        if (dx && dy && (!walk[y * NX + X] || !walk[Y * NX + x])) continue;
        const ng = gS[c] + DIRS[q][2] * (1 + .4 * crowd[k]); if (stamp[k] !== sid || ng < gS[k]) { gS[k] = ng; stamp[k] = sid; came[k] = c; hpush(k, ng + Math.hypot(X - bx, Y - by)) }
      }
    }
    if (stamp[b] !== sid) return null; const out = []; for (let c = b; c !== -1; c = came[c]) out.push(c); return out.reverse();
  }
  function los(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / .2); for (let i = 1; i < n; i++) { const t = i / n; if (!isWalk(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false } return true }
  function route(x0, y0, x1, y1) {
    const p = astar(nearest(x0, y0), nearest(x1, y1)); if (!p) return null;
    const pts = p.map(c => [wx(c), wy(c)]), out = []; let i = 0;
    while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 40); while (j > i + 1 && !los(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--; out.push(pts[j]); i = j }
    if (!out.length) out.push(pts[pts.length - 1]);
    if (isWalk(x1, y1)) out[out.length - 1] = [x1, y1];
    return out;
  }
  function standNear(list, px, py, dist, max) {
    let n = 0; for (let k = 0; k < 18 && n < max; k++) { const a = -Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .35, x = px + dist * Math.cos(a), y = py + dist * Math.sin(a), c = isWalk(x, y) ? cellY(y) * NX + cellX(x) : -1;
      if (c >= 0 && crowd[c] <= 2) { list.push([x, y, Math.atan2(py - y, px - x)]); n++ } }
  }
  const gateOf = (x, y) => { const c = nearest(x, y); return [wx(c), wy(c)] };
  return { openIf, Mi, F, CAMX, CAMY, proj, WG, NX, NY, CELL, walk, walk0, crowd, cellX, cellY, wx, wy, isWalk, nearest, astar, route, standNear, gateOf, block, setExtra };
}

/* ---------- Cam 1, the town square ---------- */
const K1 = Core(NP), { Mi, F, CAMX, CAMY, proj, NX, NY, walk, crowd, cellX, cellY, wx, wy, isWalk, nearest, route } = K1, CX = NP.C[0], CY = NP.C[1], CELLS = [];
const isWalk0 = (x, y) => { const i = cellX(x), j = cellY(y); return i >= 0 && j >= 0 && i < NX && j < NY && K1.walk0[j * NX + i] === 1 };          /* the ground itself, not counting things standing on it: an elf eased round one of the team steps onto ground the team's own blocks cover */
const riverY = x => -12 + 1.6 * Math.sin(x / 13);
function groundZ(x, y) { if (Math.abs(x) < 2.1 && y > -16.6 && y < -7.4) { const u = (y + 12) / 4.6; return 1.35 * (1 - u * u) + .12 } return 0 }
for (let c = 0; c < NX * NY; c++) if (walk[c] && crowd[c] === 0 && wy(c) > -9) { const w = Math.hypot(wx(c) - CX, wy(c) - CY) < 18 ? 3 : 1; for (let k = 0; k < w; k++) CELLS.push(c) }

/* ---------- places elves like to stop ---------- */
const SLF = (() => { try { const q = new URLSearchParams(location.search).get('day'), d = new Date(), day = q ? +q : d.getMonth() === 11 ? d.getDate() : 0; return day >= 21 && day <= 24 } catch (e) { return false } })();          /* Dec 21 to 24: the sleigh is parked at the front of the big tree (a rendered piece, sf21..sf24, shows it there and empties its old place) */
if (SLF) { const a = -.3; NP.sleighM = [[1.5 * Math.cos(a), -1.5 * Math.sin(a), 0, -7], [1.5 * Math.sin(a), 1.5 * Math.cos(a), 0, 1.7], [0, 0, 1.5, 0], [0, 0, 0, 1]]; NP.slbox = [742, 711.5, 925, 879.5] }
const SPOTS = [], SL = (() => { const M = NP.sleighM; return { x: M[0][3], y: M[1][3], c: M[0][0], s: M[1][0] } })();
const standNear = (px, py, dist, max) => K1.standNear(SPOTS, px, py, dist, max);
for (let az = 200; az <= 340; az += 10) { const a = az * Math.PI / 180, x = CX + 11.7 * Math.cos(a), y = CY + 11.7 * Math.sin(a); if (isWalk(x, y)) SPOTS.push([x, y, a + Math.PI]) }          // watching the tree and the skaters
const NOFR = (() => { try { const q = new URLSearchParams(location.search).get('day'), d = new Date(), day = q ? +q : d.getMonth() === 11 ? d.getDate() : 0; return day >= 24 } catch (e) { return false } })();          /* from Christmas Eve the toy soldiers, snowman, mailbox and signpost in front are gone: nobody stops to look at them */
if (!NOFR) { standNear(-6, -6.6, 1.9, 2); standNear(-8.6, -6.4, 1.2, 1) } standNear(-14.2, 3.8, 1.9, 2); standNear(SL.x, SL.y, 3.1, 2); if (!NOFR) standNear(6, -4.4, 1.5, 1); standNear(-9.77, -2.85, 4.4, 3);
if (!NOFR) { standNear(4.7, -6.3, 1.5, 1); standNear(-4.7, -6.3, 1.5, 1) }
for (const x of [-22, -16, -11, 10, 15, 21, 26]) { const y = riverY(x) + 3.85; if (isWalk(x, y)) SPOTS.push([x, y, -Math.PI / 2]) }                                                       // leaning on the river railing
SPOTS.push([.75, -12, 0], [-.75, -12.6, Math.PI]);                                                                                                                                        // on the bridge
const SLEIGH_SPOTS = [[-.4, -1.7], [1.0, -1.9], [.3, -2.3], [-1.3, -1.9]].map(([lx, ly]) => { const x = SL.x + SL.c * lx - SL.s * ly, y = SL.y + SL.s * lx + SL.c * ly, c = nearest(x, y); return isWalk(x, y) ? [x, y] : [wx(c), wy(c)] });
const gateOf = K1.gateOf;
const EXITS = [
  { gate: gateOf(-24.5, riverY(-24.5) + 4.6), out: [[-30, riverY(-30) + 4.6], [-39, riverY(-39) + 4.6]] },
  { gate: gateOf(28, riverY(28) + 4.6), out: [[34, riverY(34) + 4.6], [42, riverY(42) + 4.6]] },
  { gate: gateOf(0, -18.6), out: [[0, -25.5]] },
];
/* what the shared figure code needs to know about whichever camera is showing */
const C1 = { DEP: null, DY0: NP.depthY0, LN: null, LD: null, CAMX, CAMY, elves: null, EW: 0, EH: 0, halo: null, SPOTS, EXITS, CELLS, DROPS: SLEIGH_SPOTS.map(p => [p[0], p[1], SL.x, SL.y]), route, wx, wy, carryP: .6, elfSize: 1, proj, gz: groundZ };
let X = C1;

/* ---------- pictures ---------- */
const BV = '?b=10&', STAR_ON = true;          // STAR_ON: the special white reindeer's pictures are in place          // raise it when the town's base pictures change (Dec 8: the street lamp by the toy workbench went, then the clock tower became the countdown tower), so saved copies are replaced
const A = {}, FILES = { night: 'night' + SFX + '.jpg' + BV, day: 'day' + SFX + '.jpg' + BV, mask: 'mask' + SFX + '.png' + BV, halo: 'halo.jpg' + BV, treeoff: 'treeoff' + SFX + '.jpg' + BV, depth: 'depth.png' + BV, carN: 'car_n' + SFX + '.webp', carD: 'car_d' + SFX + '.webp', slN: 'sleigh_n' + SFX + '.png', slD: 'sleigh_d' + SFX + '.png', elves: 'elves' + SFX + '.webp', elvesw: 'elvesw' + SFX + '.webp', train: 'train.webp', deer: 'reindeer' + SFX + '.webp', deerw: 'reindeerw' + SFX + '.webp', props: 'props.webp?v=21', bits: 'bits.webp', bits2: 'bits2.webp', owl: 'owl.webp', sled: 'sled.webp', ladder: 'ladder.webp', elves2: 'elves2' + SFX + '.webp', deer2: 'reindeer2' + SFX + '.webp' };
let ready = false, loading = null, loadFrac = 0, DEP = null, LN = null, LD = null, EW = 0, EH = 0, TW = 0, THh = 0, DW = 0, DH = 0, PW = 0, PH = 0;
const DY0 = NP.depthY0;
async function loadImg(src0, raw) {
  const src = src0 + ASSET_V;
  for (let k = 0; k < 2; k++) { try { const r = await fetch(src); if (!r.ok) throw new Error(src); const b = await r.blob(); return await createImageBitmap(b, raw ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : undefined) } catch (e) { await new Promise(res => setTimeout(res, 700 + 900 * k)) } }
  try { const r = await fetch(src); if (!r.ok) throw new Error(src); const b = await r.blob(); return await createImageBitmap(b, raw ? { colorSpaceConversion: 'none', premultiplyAlpha: 'none' } : undefined) }
  catch (e) { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('could not load ' + src)); i.src = src }) }
}
function cutout(img, bx) { const c = mk(img.width, img.height), x = c.getContext('2d'), q = A.mask.width / BW; x.drawImage(img, 0, 0); x.globalCompositeOperation = 'destination-in'; if (bx) x.drawImage(A.mask, -bx[0] * q, -bx[1] * q); else x.drawImage(A.mask, 0, 0, img.width, img.height); return c }
const LMC = {};          // the town's two light maps keep their small canvases, so a dated patch can be laid into them too
function lightMap(src, key) { const c = mk(480, 270), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, 480, 270); x.drawImage(src, 0, 0, 480, 270); if (key) LMC[key] = c; return x.getImageData(0, 0, 480, 270).data }
function loadAll() {
  if (loading) return loading;
  const keys = Object.keys(FILES); let done = 0;
  loading = Promise.all(keys.map(async k => { A[k] = await loadImg(FILES[k], k === 'depth'); done++; loadFrac = done / keys.length })).then(async () => {
    A.plateN = cutout(A.night); A.plateD = cutout(A.day); A.treeOff = cutout(A.treeoff, NP.treebox); try { await dpFetch(XD) } catch (e) {} if (XD >= 22) { try { A.elvesp = await loadImg('elvesp' + SFX + '.webp?r=1&') } catch (e) {} } if (XD >= 25) { try { A.elvesr = await loadImg('elvesr' + SFX + '.webp?r=1&') } catch (e) {} }
    EW = A.elves.width / 48; EH = A.elves.height / 58; TW = A.train.width / 36; THh = A.train.height / 5; DW = A.deer.width / 16; DH = A.deer.height / 48; PW = A.props.width / Math.round(A.props.width / A.props.height * 3.3 / 3.4);          /* the props sheet grew a cell (the tree on a sled, Dec 22) */ PH = A.props.height;
    try {
      const c = mk(BW, BH - DY0), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(A.depth, 0, 0);
      const d = x.getImageData(0, 0, BW, BH - DY0).data, n = BW * (BH - DY0); DEP = new Uint16Array(n); for (let i = 0; i < n; i++) DEP[i] = d[i * 4] << 8 | d[i * 4 + 1];
      LN = lightMap(A.night, 'n'); LD = lightMap(A.day, 'd');
    } catch (e) { DEP = null; LN = LD = null }
    C1.DEP = DEP; try { dpApply() } catch (e) {} try { if (DEP) buildWater() } catch (e) {} if (LITE) { bakeDusk(A.plateD, A.plateN); duskBaked = true }          // the dated patches go in first: the water must not ripple over the bridge's lamps, and the dusk picture is mixed from the finished day and night
    C1.DEP = DEP; C1.LN = LN; C1.LD = LD; C1.elves = A.elves; C1.EW = EW; C1.EH = EH; C1.halo = A.halo;
    for (const k of ['night', 'day', 'treeoff', 'mask', 'depth']) { try { A[k].close && A[k].close() } catch (e) {} A[k] = null }
    buildStatic(); ready = true; setProps(); setTimeout(() => { dpFetch(XD + 1).catch(() => {}) }, 25000);          // tomorrow's piece is fetched ahead, so a screen left on overnight can lay it in behind its next camera change
  });
  loading.catch(() => { loading = null });
  return loading;
}

/* ---------- small reusable sprites ---------- */
const GC = [[255, 244, 214], [255, 70, 60], [255, 196, 70], [80, 255, 120], [90, 150, 255], [210, 110, 255], [255, 250, 225]];   // bulb colors: white red gold green blue purple star
const glint = GC.map(([r, gg, b]) => { const c = mk(32, 32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, `rgba(${r},${gg},${b},.85)`); gr.addColorStop(.5, `rgba(${r},${gg},${b},.22)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return c });
function blob(r, gg, b, hard) { const c = mk(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, `rgba(${r},${gg},${b},1)`); gr.addColorStop(hard, `rgba(${r},${gg},${b},.6)`); gr.addColorStop(1, `rgba(${r},${gg},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c }
const puffN = blob(150, 166, 196, .35), puffD = blob(250, 252, 255, .35), flake = blob(255, 255, 255, .5), warm = blob(255, 190, 110, .2);
const starGlow = (() => { const c = mk(256, 256), x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(.12, 'rgba(255,240,190,.7)'); gr.addColorStop(.4, 'rgba(255,220,150,.16)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = 'lighter'; for (let k = 0; k < 4; k++) { x.save(); x.translate(128, 128); x.rotate(k * Math.PI / 4); const lg = x.createLinearGradient(-128, 0, 128, 0); lg.addColorStop(0, 'rgba(255,245,210,0)'); lg.addColorStop(.5, `rgba(255,245,210,${k % 2 ? .35 : .7})`); lg.addColorStop(1, 'rgba(255,245,210,0)'); x.fillStyle = lg; x.fillRect(-128, -1.6, 256, 3.2); x.restore() } return c })();
function deerSprite(fr, col) {
  const c = mk(104, 80), x = c.getContext('2d'); x.scale(2, 2); x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.ellipse(22, 20, 11.5, 5.2, -.08, 0, TAU); x.fill();
  x.lineWidth = 4.2; x.beginPath(); x.moveTo(30, 18); x.quadraticCurveTo(34, 14, 37, 9); x.stroke();
  x.beginPath(); x.ellipse(39.5, 8, 4.3, 2.5, .3, 0, TAU); x.fill();
  x.lineWidth = 1.2; x.beginPath(); x.moveTo(37, 6); x.lineTo(34, 1); x.moveTo(35.4, 3.4); x.lineTo(32, 2.6); x.moveTo(38, 6); x.lineTo(39, .5); x.moveTo(38.6, 3); x.lineTo(41.6, 1.4); x.stroke();
  x.lineWidth = 1.5; x.beginPath(); x.moveTo(11, 18); x.lineTo(8, 16); x.stroke();
  x.lineWidth = 2; x.beginPath();
  if (fr) { x.moveTo(29, 23); x.lineTo(34, 27); x.lineTo(41, 26); x.moveTo(26, 24); x.lineTo(31, 29); x.lineTo(37, 30); x.moveTo(14, 23); x.lineTo(8, 27); x.lineTo(2, 26); x.moveTo(16, 24); x.lineTo(11, 29); x.lineTo(5, 30) }
  else { x.moveTo(29, 23); x.lineTo(28, 29); x.lineTo(24, 32); x.moveTo(26, 24); x.lineTo(27, 30); x.lineTo(30, 33); x.moveTo(14, 23); x.lineTo(16, 29); x.lineTo(20, 32); x.moveTo(16, 24); x.lineTo(14, 30); x.lineTo(11, 33) }
  x.stroke(); return c;
}
const deerN = [deerSprite(0, '#0c1630'), deerSprite(1, '#0c1630')], deerD = [deerSprite(0, '#5b4638'), deerSprite(1, '#5b4638')];

/* ---------- sky ---------- */
const skyN = mk(BW, 600), skyD = mk(BW, 600), clouds = mk(1024, 256), vig = mk(480, 270), twk = [];
const AW = 384, AH = 108, aC = mk(AW, AH), aG = aC.getContext('2d'), aI = aG.createImageData(AW, AH), acc = new Float32Array(AW * AH * 3);
const BANDS = [[.235, .26, .0042, .3, .035, 1], [.165, .2, .0061, 2.1, .03, .75], [.29, .17, .0033, 4, .025, .55]];
let builtStatic = false;
function buildStatic() {
  if (builtStatic) return; builtStatic = true;
  let x = skyN.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, '#02040f'); gr.addColorStop(.45, '#061434'); gr.addColorStop(.76, '#123f5c'); gr.addColorStop(1, '#16506a'); x.fillStyle = gr; x.fillRect(0, 0, BW, 600);
  for (let i = 0; i < 1500; i++) { const sx = R() * BW, sy = Math.pow(R(), 1.3) * 480, b = Math.pow(R(), 5), a = .14 + .86 * b; x.fillStyle = `rgba(${225 + R() * 30 | 0},${235 + R() * 20 | 0},255,${a})`; const s = b > .55 ? 1.9 : 1.2; x.fillRect(sx, sy, s, s);
    if (b > .5) { x.globalAlpha = .5 * b; x.drawImage(glint[0], sx - 6, sy - 6, 13, 13); x.globalAlpha = 1; if (twk.length < 70) twk.push([sx, sy, R() * TAU, rnd(.6, 2.2)]) } }
  x = skyD.getContext('2d'); gr = x.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, '#2466cc'); gr.addColorStop(.5, '#7fb6ea'); gr.addColorStop(.8, '#c6e4f8'); gr.addColorStop(1, '#d4ecfb'); x.fillStyle = gr; x.fillRect(0, 0, BW, 600);
  x = clouds.getContext('2d'); for (let k = 0; k < 26; k++) { const cx = R() * 1024, cy = 40 + R() * 150, n = 5 + R() * 7 | 0; for (let j = 0; j < n; j++) { const r = 20 + R() * 46, px = cx + rnd(-90, 90), py = cy + rnd(-12, 12); x.globalAlpha = .1 + R() * .12; for (const o of [-1024, 0, 1024]) x.drawImage(puffD, px + o - r * 1.6, py - r * .55, r * 3.2, r * 1.1) } }
  x = vig.getContext('2d'); const im = x.createImageData(480, 270); for (let j = 0; j < 270; j++) for (let i = 0; i < 480; i++) { const u = i / 480 - .5, v = (j / 270 - .5) * .5625, r2 = u * u + v * v * 1.4; im.data[(j * 480 + i) * 4 + 3] = 255 * .75 * clamp(r2 - .1, 0, 1) } x.putImageData(im, 0, 0);
  for (let i = 3; i < aI.data.length; i += 4) aI.data[i] = 255;
}
let auroraT = -1; const AUR0 = R() * 900, auroraBoost = { rainbow: 0 };
/* five colourings, each from the foot of the curtain to its top: green into violet, ice blue, pink into violet, purple, gold-green into red; green comes round most often */
const APAL = [[.15, .5, 1, .25, .5, .95], [.05, .2, .75, .35, 1, 1], [1, .55, .35, .2, .7, 1], [.6, .35, .3, .2, 1, .9], [.7, 1, 1, .15, .15, .2]], ASEQ = [0, 1, 0, 2, 3, 0, 4],
  ASKY = { green: ASEQ, pink: [2, 3, 2, 1, 2, 3, 2], gold: [4, 0, 4, 2, 4, 0, 4], blue: [1, 3, 1, 0, 1, 3, 1], purple: [3, 2, 3, 1, 3, 2, 3] };          // the story file picks the colour the night's lights keep coming back to
const AGOLD_P = [1, .95, .85, .5, .3, .12];
function aurora(t0) {          // the lights keep changing: how bright, how tall, where they hang, how fast they ripple, and what colour each curtain is
  if (t0 - auroraT < (tier ? .14 : .066)) return; auroraT = t0; acc.fill(0); const t = t0 + AUR0, rb = auroraBoost.rainbow, SQ = ASKY[STORY.sky] || ASEQ;
  const sw = .5 + .5 * Math.sin(t * .047 + 1.8 * Math.sin(t * .019)), swell = (.52 + .78 * sw * sw + .12 * Math.sin(t * .113 + 1) + .35 * rb) * STORY.aurora, live = .6 + .9 * sw;
  for (let b = 0; b < 3; b++) { const B = BANDS[b], ph = B[3] + t * .028 * live, hgt = B[1] * (.7 + .55 * (.5 + .5 * Math.sin(t * .037 + b * 2.1))), act = B[5] * (.5 + .5 * (.5 + .5 * Math.sin(t * .031 + b * 2.4 + Math.sin(t * .013)))) * swell * 1.15, drift = .034 * Math.sin(t * .023 + b * 2);
    let m = rb > .01 ? t * .5 + b * 1.7 : 3.5 + 4 * Math.sin(t * .04 + b * 2.1 + 2.2 * Math.sin(t * .017 + b)); m = ((m % 7) + 7) % 7; const mi = Math.floor(m), mf = smooth((m - mi) * 1.6 - .3), PA = APAL[rb > .01 ? mi % 5 : SQ[mi]], PB = APAL[rb > .01 ? (mi + 1) % 5 : SQ[(mi + 1) % 7]];
    const c = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 6; k++) c[k] = PA[k] + (PB[k] - PA[k]) * mf; if (AGOLD > 0) for (let k = 0; k < 6; k++) c[k] += (AGOLD_P[k] - c[k]) * AGOLD;
    for (let x = 0; x < AW; x++) { const xs = x * 5;
      const base = B[0] + drift + B[4] * Math.sin(xs * B[2] + ph) + B[4] * .4 * Math.sin(xs * B[2] * 2.7 + ph * 2 + t * .06);
      let ray = .35 + .4 * (.5 + .5 * Math.sin(xs * .011 + B[3] * 3 + t * .19)) + .25 * (.5 + .27 * Math.sin(xs * .083 + B[3] * 5 - t * .8 * live) + .23 * Math.sin(xs * .19 - B[3] * 3 + t * 1.3 * live));
      const s = Math.sin(xs * .0016 + B[3] + t * .017); ray *= (.55 + .45 * s * s) * act;
      const y0 = Math.max(0, Math.floor((base - 2.2 * hgt) * 2 * AH)), y1 = Math.min(AH - 1, Math.ceil((base + .2 * hgt) * 2 * AH));
      for (let y = y0; y <= y1; y++) { const dy = (base - y / AH * .5) / hgt, val = (dy >= 0 ? Math.exp(-dy * 2.6) : Math.exp(dy * 30)) * ray, tn = dy < 0 ? 0 : dy > 1 ? 1 : dy, i = (y * AW + x) * 3;
        acc[i] += val * (c[0] + (c[1] - c[0]) * tn); acc[i + 1] += val * (c[2] + (c[3] - c[2]) * tn); acc[i + 2] += val * (c[4] + (c[5] - c[4]) * tn) } } }
  const d = aI.data; for (let i = 0, j = 0; i < acc.length; i += 3, j += 4) { d[j] = acc[i] * 255; d[j + 1] = acc[i + 1] * 255; d[j + 2] = acc[i + 2] * 255 }
  aG.putImageData(aI, 0, 0);
}
/* ---------- little happenings shared by both cameras: things that follow on a moment later, a flare of the northern lights, a gust of snow ---------- */
const later = [], after = (sec, fn) => later.push([T + sec, fn]);
let flareT = 0, flareA = 0, gustT = 0, gustE = 0;
function auroraFlare() { if (flareT > 0) return false; flareT = 12; snd.chime(PENT[4], 0, 3, .028); snd.chime(PENT[7], .5, 3, .022); return true }
function snowGust() { if (gustT > 0) return false; gustT = 8; return true }
function starShower() { const k = 3 + Math.floor(R() * 3); for (let i = 0; i < k; i++) after(i * rnd(.35, .75), shoot); return true }
function treeShow() { if (tree.mode) return false; tree.next = T; return true }
function stepFx(dt) {
  for (let i = later.length - 1; i >= 0; i--) if (T >= later[i][0]) { const f = later[i][1]; later.splice(i, 1); try { f() } catch (e) {} }
  if (flareT > 0) flareT = Math.max(0, flareT - dt); flareA = flareT > 0 ? Math.sin(Math.PI * (1 - flareT / 12)) : 0;
  if (gustT > 0) gustT = Math.max(0, gustT - dt); gustE = gustT > 0 ? Math.pow(Math.sin(Math.PI * (1 - gustT / 8)), .7) : 0; snd.wb = gustE * .2;
}
const skyEv = []; let nextShoot = 25, nextDeer = 150;
function drawSky(n, t, dt) {
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(skyN, 0, 0);
  if (n > .02) {
    g.globalCompositeOperation = 'lighter';
    for (const s of twk) { const a = .5 + .5 * Math.sin(t * s[3] + s[2]); g.globalAlpha = a * a * .8; g.drawImage(glint[0], s[0] - 7, s[1] - 7, 15, 15) }
    aurora(t); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.drawImage(aC, 0, 0, BW, 540);
    g.globalCompositeOperation = 'source-over';
  }
  if (n < .98) {
    g.globalAlpha = 1 - n; g.drawImage(skyD, 0, 0);
    g.globalAlpha = (1 - n) * .9; const off = (t * 3) % 2048; g.drawImage(clouds, -off, 0, 2048, 430); g.drawImage(clouds, 2048 - off, 0, 2048, 430);
    const k = 4 * n * (1 - n); if (k > .02) { const gr = g.createLinearGradient(0, 120, 0, 600); gr.addColorStop(0, 'rgba(255,150,90,0)'); gr.addColorStop(.58, `rgba(255,150,100,${.5 * k})`); gr.addColorStop(.83, `rgba(255,186,128,${.66 * k})`); gr.addColorStop(1, `rgba(255,196,140,${.66 * k})`); g.globalAlpha = 1; g.fillStyle = gr; g.fillRect(0, 120, BW, 480) }
  }
  if (flareA > .01 && tier < 2) { g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true; g.globalAlpha = flareA * .95; g.drawImage(aC, 0, 0, BW, 540); g.globalAlpha = flareA * .55; g.drawImage(aC, -70, -24, BW + 140, 600); g.globalCompositeOperation = 'source-over' }          // a flare of the northern lights, bright enough to show in the dusky daytime too
  g.globalAlpha = 1;
  for (let i = skyEv.length - 1; i >= 0; i--) { const e = skyEv[i]; e.t += dt; if (e.t > e.life) { skyEv.splice(i, 1); continue }
    if (e.k === 'star') { const u = e.t / e.life, x = e.x + e.vx * e.t, y = e.y + e.vy * e.t, a = Math.sin(Math.PI * u) * Math.min(1, n * 1.7); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(x, y, x - e.vx * .16, y - e.vy * .16); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(180,220,255,0)'); g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - e.vx * .16, y - e.vy * .16); g.stroke(); g.globalAlpha = a; g.drawImage(glint[0], x - 9, y - 9, 18, 18); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
    else if (e.k !== 'deer') skyX(e, n, dt);
    else { const u = e.t / e.life, im = n > .5 ? deerN : deerD;
      for (let k = 0; k < 3; k++) { const uu = u - k * .028 * e.dir * e.dir, x = e.dir > 0 ? lerp(-90, BW + 90, uu) : lerp(BW + 90, -90, uu), y = e.y - 95 * Math.sin(Math.PI * clamp(uu, 0, 1)) + 5 * Math.sin(e.t * 5 + k), fr = (Math.floor(e.t * 5 + k * .5) & 1);
        g.save(); g.translate(x, y); g.scale(e.dir * .62, .62); g.rotate(-.18 * Math.cos(Math.PI * clamp(uu, 0, 1))); g.drawImage(im[fr], -26, -20, 52, 40); g.restore();
        if (k === 2 && R() < .9) e.sp.push([x - e.dir * 12, y + 4, rnd(-12, 12) - e.dir * 20, rnd(4, 26), 0, rnd(.7, 1.5), R() < .5 ? 2 : 0]) }
      g.globalCompositeOperation = 'lighter'; for (let j = e.sp.length - 1; j >= 0; j--) { const p = e.sp[j]; p[4] += dt; if (p[4] > p[5]) { e.sp.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; const a = 1 - p[4] / p[5]; g.globalAlpha = a * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 5, p[1] - 5, 10, 10) } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' } }
  if (n > .02 && X.halo && tier < 2) { g.globalCompositeOperation = 'screen'; g.globalAlpha = Math.min(1, n * 1.25); g.drawImage(X.halo, 0, 0, 960, 300, 0, 0, BW, 600); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
}
function shoot() { const d = R() < .5 ? 1 : -1; skyEv.push({ k: 'star', t: 0, life: rnd(.7, 1.2), x: rnd(200, BW - 200), y: rnd(20, 170), vx: d * rnd(420, 760), vy: rnd(120, 260) }) }
function deerFly() { if (skyEv.some(e => e.k === 'deer')) return; skyEv.push({ k: 'deer', t: 0, life: 17, dir: R() < .5 ? 1 : -1, y: rnd(205, 250), sp: [] }); snd.jingle(5, .035) }

/* ---------- the big tree ---------- */
const TB = NP.tbulbs, BU = NP.bulbs, bph = new Float32Array(BU.length + 900), bsp = new Float32Array(BU.length + 900), tph = new Float32Array(TB.length);
for (let i = 0; i < bph.length; i++) { bph[i] = R() * TAU; bsp[i] = rnd(.7, 2.6) } for (let i = 0; i < TB.length; i++) tph[i] = R() * TAU;
const tree = { L: 1, mode: 0, t: 0, next: 22, flare: 0 };
function treeStep(dt) {
  tree.flare = Math.max(0, tree.flare - dt * .5);
  if (!tree.mode) { tree.L += (1 - tree.L) * Math.min(1, dt * 1.6); if (T > tree.next) { tree.mode = 1 + Math.floor(R() * 4); tree.t = 0; snd.arp() } return }
  tree.t += dt; const end = tree.mode === 1 ? 7.5 : tree.mode === 2 ? 10 : tree.mode === 4 ? 9.5 : 7;
  tree.L += (.1 - tree.L) * Math.min(1, dt * 2.2);
  if (tree.mode === 1 && tree.t > 4.3 && tree.t - dt <= 4.3) { tree.flare = 1; snd.chime(1567.98, 0, 2.4, .06); snd.chime(2093, .12, 2.2, .04) }
  if (tree.t > end) { tree.mode = 0; tree.next = T + rnd(70, 130) }
}
function showBulb(i, hn) {          // returns [color index, brightness] for one tree bulb while a light show is running
  const t = tree.t;
  if (tree.mode === 1) { const front = (t - .8) / 3.4; if (hn > front) return null; const settle = clamp((front - hn) * 6, 0, 1); return [1 + ((Math.floor(hn * 7 + t * 1.2) % 5) + 5) % 5, settle * (.75 + .25 * Math.sin(t * 9 + tph[i]))] }
  if (tree.mode === 2) { const ph = t / 1.6 - hn * .9, k = Math.floor(ph), f = ph - k; if (ph < 0) return null; return [[1, 3, 2, 4, 5, 0][((k % 6) + 6) % 6], Math.min(1, f * 5) * .95] }
  if (tree.mode === 4) { const ph = hn * 9 - t * 2.3, k = Math.floor(ph), f = ph - k; return [1 + (((k % 5) + 5) % 5), Math.min(1, t * 1.5) * (.5 + .5 * Math.sin(Math.PI * f))] }          // bands of colour climbing the tree
  const v = Math.sin(t * 7 + tph[i] * 3); return v > .2 ? [((i * 7) % 3) ? 0 : 2, (v - .2) * 1.25] : null;
}
function drawLights(n, t) {
  const k = Math.min(1, .3 + .95 * n); g.globalCompositeOperation = 'lighter';
  const th_ = .93 - .5 * shimE; for (let i = 0; i < BU.length; i++) { const v = Math.sin(t * bsp[i] * (1 + shimE) + bph[i]); if (v < th_) continue; const b = BU[i], a = (v - th_) / (1 - th_), r = 2.4 + b[3] * 1.3; g.globalAlpha = a * a * .5 * k; g.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
  const show = tree.mode && n > .3, dim = 1 - tree.L;
  for (let i = 0; i < TB.length; i++) { const b = TB[i]; let ci = b[2], a = 0; const v = Math.sin(t * (1.1 + (i % 7) * .23) + tph[i]); if (v > .8) a = (v - .8) * 5 * .8;
    if (show) { const s = showBulb(i, b[4]); if (s) { ci = s[0]; a = Math.max(a * .3, s[1] * dim * 1.15) } else a *= .25 }
    if (a < .03) continue; const r = (show ? 4.1 : 3.4) + b[3] * 1.6; g.globalAlpha = Math.min(.9, a) * k; g.drawImage(glint[ci], b[0] - r, b[1] - r, 2 * r, 2 * r) }
  const sx = NP.star[0], sy = NP.star[1], fl = tree.flare, rs = 30 + 5 * Math.sin(t * 1.7) + 150 * fl * fl;
  g.globalAlpha = (.34 + .1 * Math.sin(t * 2.3) + .6 * fl) * k; g.save(); g.translate(sx, sy); g.rotate(t * .05); g.drawImage(starGlow, -rs, -rs, 2 * rs, 2 * rs); g.restore();
  for (let i = 0; i < NP.lamps.length; i++) { const l = NP.lamps[i], r = l[2] * 1.5; g.globalAlpha = (.1 + .035 * Math.sin(t * 5.3 + i * 2.1) + .02 * Math.sin(t * 13.7 + i)) * n; g.drawImage(warm, l[0] - r, l[1] - r, 2 * r, 2 * r) }
  for (let i = 0; i < NP.water.length; i++) { const w = NP.water[i], v = Math.sin(t * (1 + (i % 5) * .3) + i * 1.7); if (v < .3) continue; g.globalAlpha = (v - .3) * .55 * (.5 + .5 * n); const x = w[0] + 4 * Math.sin(t * .6 + i); g.drawImage(glint[i % 3 ? 0 : 4], x - 7, w[1] - 2, 14, 4) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

/* ---------- elves, skaters and the toy train ---------- */
const SCS = [240, 440].map(w => { const c = mk(w, w), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return [c, x] });
const MC = mk(440, 440), MX = MC.getContext('2d'), MI = MX.createImageData(440, 440);
/* tablets and TVs: figures are drawn straight from the sheet. At night a darker copy of the sheet is used instead of lighting each figure by itself. */
const dusk = new Map();
function nightSheet(img, n) {
  if (n < .78) { if (dusk.size && n < .7) { for (const c of dusk.values()) c.width = 0; dusk.clear() } return img }
  let c = dusk.get(img); if (!c) { c = mk(img.width, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .27; x.fillStyle = 'rgb(26,32,56)'; x.fillRect(0, 0, c.width, c.height); dusk.set(img, c) }
  return c;
}
const elves = [], skaters = [], cars = [], acts = [], visitors = []; let tprops = [], nextVisit = 1e9;
/* named places in the town square where the story file may put something down */
const SLOT1 = { 'west-yard': [-18, 1], 'west-lane': [-16.5, -4.5], 'far-west': [-31, -1.5], 'east-yard': [21.5, -2], 'east-lane': [25.5, -4.5], 'far-east': [30, -1], 'by-the-sleigh': [18.5, -1] };
function setProps() {
  if (!ready) return;
  if (!DSP1) DSP1 = decorPlan(C1, K1, SLEIGH_SPOTS[0], EXITS.map(e => [e.gate[0], e.gate[1], 4.5]).concat(SPOTS.map(s_ => [s_[0], s_[1], 1.8]), SLEIGH_SPOTS.map(s_ => [s_[0], s_[1], 3.2]), [[SL.x, SL.y, 6.5], [CX, CY, 13]]), [[19.5, 32, -6, 3.5], [-25, -15.5, -6.8, 1.5]], 1225, 5.5);
  const sqb = sqGround(); sqSp = null; tprops = buildProps(K1, STORY.town.props.slice(0, 1), SLOT1);          /* at most one story prop in the square */ addDecor(tprops, DSP1, 0); hillT = hillDecor(C1, NPXD.townSpots, 2, 0); K1.block(tprops.map(q => [q.x, q.y, q.br]).concat(SQC() ? sqb : STALLB)); if (stable) stable.setProps();
}
function light(a, n) {
  const P = a.P, i = (clamp((P.y + 3) >> 2, 0, 269) * 480 + clamp(P.x >> 2, 0, 479)) * 4; let r, gg, b;
  const LN = X.LN, LD = X.LD;
  if (LN) { r = lerp(LD[i], LN[i], n); gg = lerp(LD[i + 1], LN[i + 1], n); b = lerp(LD[i + 2], LN[i + 2], n) } else { r = lerp(235, 80, n); gg = lerp(238, 90, n); b = lerp(245, 130, n) }
  let m = clamp(.36 + 1.0 * (.3 * r + .59 * gg + .11 * b) / 255, .4, .96); if (a.red && a.busy) m = Math.max(m, .84);          // the two in red, standing under the bridge's arch of lamps and its star
  if (a.air > 0) { const k = clamp(a.air / 5, 0, 1); m = lerp(m, Math.max(m, .78), k); r = lerp(r, 200, k); gg = lerp(gg, 210, k); b = lerp(b, 240, k) }
  if (a.tm < 0) { a.tm = m; a.tr = r; a.tg = gg; a.tb = b } else { a.tm += (m - a.tm) * .1; a.tr += (r - a.tr) * .1; a.tg += (gg - a.tg) * .1; a.tb += (b - a.tb) * .1 }
}
/* By day a figure's shadow falls away from the sun, the same way as the shadows of the houses and trees in the picture (the scene's sun: down and toward the back right).
   It is laid on the ground only: if a wall or anything else stands where it would fall, it is left out and the soft patch under the feet does the job alone. */
const SUNV = [.833, 1.033], shTip = {};
function castShadow(a, hgt, wid, n) {
  const k = 1 - n; if (k < .05 || a.x === undefined || !X.proj || !(hgt > .1)) return; const P = a.P; X.proj(a.x + SUNV[0] * hgt, a.y + SUNV[1] * hgt, 0, shTip);
  const dx = shTip.x - P.x, dy = shTip.y - P.y, L = Math.hypot(dx, dy); if (!(L > 2) || L > 260) return;
  const D = X.DEP, Y0 = X.DY0; if (D) for (const f of [1, .55]) { const px = Math.round(P.x + dx * f), py = Math.round(P.y + dy * f); if (px < 0 || px >= BW || py < Y0 || py >= BH || D[(py - Y0) * BW + px] < (lerp(P.d, shTip.d, f) - .7) / 1500 * 65535) return }
  g.fillStyle = 'rgba(14,34,78,' + (.17 * k).toFixed(3) + ')'; g.beginPath(); g.ellipse(P.x + dx * .5, P.y + dy * .5, L * .5 + wid * .45, Math.max(1.2, wid * .5), Math.atan2(dy, dx), 0, TAU); g.fill();
}
function blit(img, sx, sy, sw, sh, a, ppm, anchor, mul, n, shw) {
  const DEP = X.DEP, DY0 = X.DY0, P = a.P, k = P.s / ppm * mul, dw = sw * k, dh = sh * k, dx = P.x - dw / 2, dy = P.y - dh * anchor;
  a.vz = 1; if (P.d < 8 || dx > BW || dy > BH || dx + dw < 0 || dy + dh < 0 || dw > (a.big || 320) || dh > (a.big || 320)) return;
  const ox = Math.floor(dx), oy = Math.floor(dy), iw = Math.ceil(dw) + 2, ih = Math.ceil(dh) + 2, dv = (P.d - .45) / 1500 * 65535;
  let hid = 0, tot = 0;
  if (DEP && !a.nodep) { const x0 = Math.max(0, ox), y0 = Math.max(DY0, oy), x1 = Math.min(BW, ox + iw), y1 = Math.min(BH, oy + ih); for (let y = y0; y < y1; y += 2) { const row = (y - DY0) * BW; for (let x = x0; x < x1; x += 2) { tot++; if (DEP[row + x] < dv) hid++ } } if (tot && hid === tot) return }
  a.vz = tot ? hid / tot : 0;
  if (a.G) { g.fillStyle = 'rgba(0,6,24,' + (.2 + .12 * (1 - n)) * clamp(1 - a.air / 7, 0, 1) + ')'; g.beginPath(); g.ellipse(a.G.x, a.G.y, a.G.s * shw * mul, a.G.s * .12 * mul, 0, 0, TAU); g.fill() }
  else if (shw > 0 && (!hid || hid < tot * .6)) { castShadow(a, dh * anchor / P.s * .78, P.s * shw * mul, n); g.fillStyle = 'rgba(0,6,24,' + (.2 + .12 * (1 - n)) + ')'; g.beginPath(); g.ellipse(P.x, P.y, P.s * shw * mul, P.s * .12 * mul, 0, 0, TAU); g.fill() }
  const rk = a.rk || 0, bz = a.bz || 0, bf = a.bf || 0;          /* a walker's sway about its feet, its bounce, and how far it is toward its next walk picture */
  if (LITE) { img = nightSheet(img, n); if (!hid) { if (a.fade < 1) g.globalAlpha = a.fade; if (rk || bz) { g.save(); g.translate(P.x, P.y - bz); g.rotate(rk); g.translate(-P.x, -P.y); g.drawImage(bf > .5 && a.bimg ? nightSheet(a.bimg, n) : img, bf > .5 ? a.bx : sx, bf > .5 ? a.by : sy, sw, sh, dx, dy, dw, dh); g.restore() } else g.drawImage(bf > .5 && a.bimg ? nightSheet(a.bimg, n) : img, bf > .5 && a.bimg ? a.bx : sx, bf > .5 && a.bimg ? a.by : sy, sw, sh, dx, dy, dw, dh); g.globalAlpha = 1; return } }
  const W2 = Math.ceil(iw * Q), H2 = Math.ceil(ih * Q), sc = SCS[W2 > 238 || H2 > 238 ? 1 : 0], SC = sc[0], S = sc[1];
  S.setTransform(1, 0, 0, 1, 0, 0); S.globalCompositeOperation = 'source-over'; S.globalAlpha = 1; S.clearRect(0, 0, W2 + 2, H2 + 2); S.setTransform(Q, 0, 0, Q, 0, 0); if (rk || bz) { S.translate(P.x - ox, P.y - oy - bz); S.rotate(rk); S.translate(ox - P.x, oy - P.y) }
  if (bf > .03) { S.globalAlpha = 1 - bf; S.drawImage(img, sx, sy, sw, sh, dx - ox, dy - oy, dw, dh); S.globalCompositeOperation = 'lighter'; S.globalAlpha = bf; S.drawImage(a.bimg || img, a.bx, a.by, sw, sh, dx - ox, dy - oy, dw, dh); S.globalCompositeOperation = 'source-over'; S.globalAlpha = 1 }          /* two neighbouring walk pictures mixed, so the legs and arms move smoothly, not in twelve jumps */
  else S.drawImage(img, sx, sy, sw, sh, dx - ox, dy - oy, dw, dh); S.setTransform(Q, 0, 0, Q, 0, 0);
  if (!LITE) { light(a, n); S.globalCompositeOperation = 'source-atop'; S.globalAlpha = 1 - a.tm; S.fillStyle = 'rgb(' + (a.tr * .3 | 0) + ',' + (a.tg * .32 | 0) + ',' + (a.tb * .38 | 0) + ')'; S.fillRect(0, 0, iw, ih) }
  if (hid) {          // hide the part that is behind a wall, a tree or a post
    const ms = LITE ? 1 : Q, mw = Math.min(440, Math.ceil(iw * ms)), mh = Math.min(440, Math.ceil(ih * ms)), p = MI.data;
    for (let y2 = 0; y2 < mh; y2++) { const ly = oy + Math.floor(y2 / ms), ok = ly >= DY0 && ly < BH, row = (ly - DY0) * BW; let j = y2 * 1760 + 3; for (let x2 = 0; x2 < mw; x2++, j += 4) { const lx = ox + Math.floor(x2 / ms); p[j] = ok && lx >= 0 && lx < BW && DEP[row + lx] < dv ? 0 : 255 } }
    MX.putImageData(MI, 0, 0, 0, 0, mw, mh); S.setTransform(1, 0, 0, 1, 0, 0); S.globalCompositeOperation = 'destination-in'; S.globalAlpha = 1; S.imageSmoothingEnabled = LITE; S.drawImage(MC, 0, 0, mw, mh, 0, 0, mw * Q / ms, mh * Q / ms); S.imageSmoothingEnabled = true }
  if (a.fade < 1) g.globalAlpha = a.fade; g.drawImage(SC, 0, 0, W2, H2, ox, oy, W2 / Q, H2 / Q); g.globalAlpha = 1;
}
const facing = a => a.h - (Math.atan2(a.y - X.CAMY, a.x - X.CAMX) - Math.PI / 2);
const dir16 = a => ((Math.round((facing(a) + Math.PI / 2) / (Math.PI / 8)) % 16) + 16) % 16;
const ELF_STRIDE = .798, DEER_STRIDE = .84;
/* A walker's body is not carried along like a statue: it sways over the standing foot, dips as each foot lands and rises between steps. `c` is how many walk cycles it has gone, `f` its facing, `k` how lively (0 standing still). */
function gaitBody(a, c, f, k, sway, lift) { const fr = Math.abs(Math.sin(f)), sd = Math.abs(Math.cos(f)); a.rk = k * (sway * fr * Math.sin(TAU * c) + sway * .45 * sd * Math.sin(2 * TAU * c + .6)); a.bz = k * lift * a.P.s * (.5 - .5 * Math.cos(2 * TAU * c + .4)) }
/* Small rendered pieces (bits.webp: 17 cells of 192 px at 120 px to the metre, the ground or water line 60% of the way down; ladder.webp: one tall cell).
   They are built and lit in 3D like everything else; here each one takes the light of the spot where it is, then is turned and scaled into place. */
const BITK = { sealR: 0, sealC: 1, sealUp: 2, sealSwim: 3, sealDive: 4, sealTail: 5, fish: 6, parcel: 8, carrot: 11, mug: 14, swag: 15 }, BS = 192, BPM = 120;
const bitC = mk(BS, BS), bitX = bitC.getContext('2d'), bitL = { P: {}, tm: -1, tr: 0, tg: 0, tb: 0 }, ladC = mk(64, 352), ladX = ladC.getContext('2d'); let bitsF = null;
function bitTint(x_, cw, ch, px, py, n, L_) { const a = L_ || bitL; a.P.x = px; a.P.y = py; a.tm = -1; light(a, n); x_.globalCompositeOperation = 'source-atop'; x_.globalAlpha = 1 - a.tm; x_.fillStyle = 'rgb(' + (a.tr * .3 | 0) + ',' + (a.tg * .32 | 0) + ',' + (a.tb * .38 | 0) + ')'; x_.fillRect(0, 0, cw, ch); x_.globalCompositeOperation = 'source-over'; x_.globalAlpha = 1 }
/* the second sheet of rendered pieces: a snowy owl in four wing beats, the gift balloon, a snow hare in three poses, the giant snowball turning, a sky lantern */
const BITK2 = { owl: 0, bal: 4, hare: 5, sball: 8, lant: 16 }, BS2 = 288, BPM2 = 180, bit2C = mk(BS2, BS2), bit2X = bit2C.getContext('2d');
function bitAny(img, bs, bpm, k, x, y, ppm, rot, n, alpha, flip, ay, sky) {          // sky >= 0: a thing in the air, dimmed by that much at night; otherwise it takes the light of the ground it stands on
  if (!img) return false; bit2X.globalCompositeOperation = 'source-over'; bit2X.globalAlpha = 1; bit2X.clearRect(0, 0, BS2, BS2); bit2X.drawImage(img, k * bs, 0, bs, bs, 0, 0, bs, bs);
  if (sky >= 0) { if (sky > 0) { bit2X.globalCompositeOperation = 'source-atop'; bit2X.globalAlpha = sky; bit2X.fillStyle = 'rgb(8,14,40)'; bit2X.fillRect(0, 0, bs, bs); bit2X.globalCompositeOperation = 'source-over'; bit2X.globalAlpha = 1 } } else bitTint(bit2X, bs, bs, x, y, n);
  const sc = ppm / bpm; g.save(); g.translate(x, y); g.rotate(rot); g.scale(flip ? -sc : sc, sc); g.globalAlpha = alpha; g.drawImage(bit2C, 0, 0, bs, bs, -bs / 2, -bs * ay, bs, bs); g.restore(); g.globalAlpha = 1; return true;
}
const bit2Draw = (k, x, y, ppm, rot, n, alpha, flip, ay, sky) => bitAny(A.bits2, BS2, BPM2, k, x, y, ppm, rot, n, alpha, flip, ay, sky === undefined ? -1 : sky);
function bitDraw(k, x, y, ppm, rot, n, alpha, flip, ay) {          // (x, y) is where the point of the cell `ay` of the way down its middle goes
  if (!A.bits) return; bitX.clearRect(0, 0, BS, BS); bitX.drawImage(A.bits, k * BS, 0, BS, BS, 0, 0, BS, BS); bitTint(bitX, BS, BS, x, y, n);
  const sc = ppm / BPM; g.save(); g.translate(x, y); g.rotate(rot); g.scale(flip ? -sc : sc, sc); g.globalAlpha = alpha; g.drawImage(bitC, -BS / 2, -BS * ay); g.restore(); g.globalAlpha = 1;
}
function bitsFlipped() { if (!bitsF && A.bits) { bitsF = mk(A.bits.width, A.bits.height); const x_ = bitsF.getContext('2d'); for (let k = 0; k * BS < A.bits.width; k++) { x_.save(); x_.translate((k + 1) * BS, 0); x_.scale(-1, 1); x_.drawImage(A.bits, k * BS, 0, BS, BS, 0, 0, BS, BS); x_.restore() } } return bitsF }
/* the moves of a snowball fight and the parcel lift (elves2.webp: for each of 5 outfits, 7 poses in 16 directions) */
const POSE_E = { scoop: 0, pack: 1, wind: 2, throw: 3, duck: 4, flinch: 5, lift: 6 };
/* Christmas morning's two elves in red (elvesr.webp, one outfit, every picture rendered like the others): walk 0, walk with the parcel 192, stand 384, wave 400, talk 528, skate 656,
   holding the parcel 848, setting it down 864 (12), waving with both arms 1056 (8), blowing a kiss 1184 (8). A wave from them is always the two-armed one. */
function drawRedElf(e, n, d) {
  if (e.busy && xm && e.P && e.P.s > 0) { const r = e.P.s * 1.7; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .14 + .3 * n; g.drawImage(warm, e.P.x - r, e.P.y - r * .4, 2 * r, r * .8); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }          /* a pool of warm light on the snow under the two in red while they say hello or goodbye */
  const W = A.elvesr, EW_ = W.width / 48, EH_ = EW_ * 88 / 64, cell = i => { e.bx = (i % 48) * EW_; e.by = Math.floor(i / 48) * EH_ }; let i0, i1 = -1;
  const loop = (base, f, nf) => { const k = Math.floor(f) % nf; i0 = base + k; i1 = base + (k + 1) % nf; e.bf = f - Math.floor(f) };
  if (e.mv && e.mv.k === 'bend') { const ff = clamp(e.mv.f, 0, 11), k = Math.min(Math.floor(ff), 10); i0 = 864 + d * 12 + k; i1 = i0 + 1; e.bf = smooth((ff - k - .2) / .6) }
  else if (e.state === 'walk') { const c = e.dist / (ELF_STRIDE * X.elfSize), f12 = (c % 1) * 12; loop((e.carry ? 192 : 0) + d * 12, f12, 12); gaitBody(e, c, facing(e), clamp(e.sp / Math.max(.2, e.v * .6), 0, 1), e.carry ? .03 : .045, .028) }
  else if (e.kiss !== undefined && e.kiss !== null) { const ff = clamp(e.kiss, 0, 1) * 7, k = Math.min(Math.floor(ff), 6); i0 = 1184 + d * 8 + k; i1 = i0 + 1; e.bf = ff - k }
  else if (e.carry) i0 = 848 + d;
  else if (e.wave) loop(1056 + d * 8, T * 6.5 + (e.seed || 0), 8);
  else if (e.talk) loop(528 + d * 8, T * 6.8 + (e.seed || 0), 8);
  else { i0 = 384 + d; e.rk = .012 * Math.sin(T * .9 + (e.seed || 0) * 7) }
  if (i1 >= 0) { e.bimg = W; cell(i1) }
  blit(W, (i0 % 48) * EW_, Math.floor(i0 / 48) * EH_, EW_, EH_, e, EW_ * .75, .86, X.elfSize, n, .26);
}
function drawPartyElf(e, n, d) {          /* the party in the cleared square: hands joined in the ring (all sway together, in time with the carol), a sip of cocoa, a dance on the spot, a cheer with both arms */
  const W = A.elvesp, EW_ = W.width / 48, EH_ = EW_ * 88 / 64, o = (e.o % 5) * 416, ph = T + (e.seed || 0) * 3; let base = 320, nf = 6, f = ph * 6;
  if (e.party === 'hold') { base = 0; f = T * 1.733 } else if (e.party === 'sip') { base = 96; f = ph * .95 } else if (e.party === 'jig') { base = 192; nf = 8; f = ph * 8.5 }
  const k = Math.floor(f) % nf, i0 = o + base + d * nf + k, i1 = o + base + d * nf + (k + 1) % nf; e.bf = f - Math.floor(f); e.bimg = W; e.bx = (i1 % 48) * EW_; e.by = Math.floor(i1 / 48) * EH_;
  if (e.party === 'jig') e.bz = .05 * Math.abs(Math.sin(f * Math.PI / 4));
  blit(W, (i0 % 48) * EW_, Math.floor(i0 / 48) * EH_, EW_, EH_, e, EW_ * .75, .86, X.elfSize, n, .26);
}
function drawElf(e, n) {
  const d = dir16(e), o = e.o; let idx, sheet = X.elves; e.bf = 0; e.bz = 0; e.rk = 0; e.bimg = null;
  if (e.red && A.elvesr) { drawRedElf(e, n, d); return }
  if (e.party && A.elvesp && e.state === 'idle' && !e.mv && !e.carry) { drawPartyElf(e, n, d); return }
  if (e.mv && A[MVS[e.mv.k][5] || 'elvesm'] && e.state !== 'walk' && e.kind !== 'skate') { const M = MVS[e.mv.k], W = A[M[5] || 'elvesm'], nf = M[1], base = M[0] + (o % M[3]) * 16 * nf + d * nf; let i0, i1;
    if (M[2]) { const ff = ((e.mv.f % nf) + nf) % nf; i0 = Math.floor(ff) % nf; i1 = (i0 + 1) % nf; e.bf = ff - Math.floor(ff) } else { const ff = clamp(e.mv.f, 0, nf - 1); i0 = Math.min(Math.floor(ff), nf - 2); i1 = i0 + 1; e.bf = ff - i0 }
    if (M[4]) { if (e.bf >= .5) i0 = i1; e.bf = 0 } else e.bf = smooth((e.bf - .2) / .6);          /* two different poses half-mixed look see-through, so a quick move shows whole pictures and a slow one changes over only in the middle */
    i0 += base; i1 += base; e.bimg = W; e.bx = (i1 % 48) * X.EW; e.by = Math.floor(i1 / 48) * X.EH; blit(W, (i0 % 48) * X.EW, Math.floor(i0 / 48) * X.EH, X.EW, X.EH, e, X.EW * .75, .86, X.elfSize, n, e.nosh ? 0 : .26); return }
  if (e.pose2 && e.state !== 'walk' && e.kind !== 'skate' && A.elves2) { const i2 = (o % 5) * 112 + POSE_E[e.pose2] * 16 + d, w = A.elves2.width / 48, h = A.elves2.height / 12; blit(A.elves2, (i2 % 48) * w, Math.floor(i2 / 48) * h, w, h, e, w * .75, .86, X.elfSize, n, .26); return }
  const mix = (base, f, nfr, wb) => { const W = A.elvesw;
    if (W) { const f2 = f * 2, j0 = Math.floor(f2) % (nfr * 2), odd = j0 & 1, m = j0 >> 1, i1 = odd ? base + (m + 1) % nfr : wb + m; e.bf = f2 - Math.floor(f2); e.bimg = odd ? X.elves : W; e.bx = (i1 % 48) * X.EW; e.by = Math.floor(i1 / 48) * X.EH; if (odd) sheet = W; return odd ? wb + m : base + m }          /* the in-between pictures sit on their own sheet: main, between, main, between */
    const i0 = Math.floor(f) % nfr, i1 = base + (i0 + 1) % nfr; e.bf = f - Math.floor(f); e.bx = (i1 % 48) * X.EW; e.by = Math.floor(i1 / 48) * X.EH; return base + i0 };          /* any looping move is mixed with its next picture, so skating, waving and talking flow too */
  if (e.kind === 'skate') idx = mix(2256 + o * 96 + d * 6, ((e.ph / 1.25 * 6) % 6 + 6) % 6, 6, 640 + o * 96 + d * 6);
  else if (e.state === 'walk') { const c = e.dist / (ELF_STRIDE * X.elfSize), f12 = (c % 1) * 12, i0 = Math.floor(f12) % 12, sn = e.snow && !!A.elvesn, base = sn ? (o % 2) * 192 + d * 12 : (e.carry ? 960 : 0) + o * 192 + d * 12, i1 = base + (i0 + 1) % 12; idx = base + i0; if (sn) sheet = A.elvesn;          /* a fort builder with a block of snow in its arms */
   
    e.bf = f12 - Math.floor(f12); e.bx = (i1 % 48) * X.EW; e.by = Math.floor(i1 / 48) * X.EH; gaitBody(e, c, facing(e), clamp(e.sp / Math.max(.2, e.v * .6), 0, 1), e.carry || e.snow ? .03 : .045, .028) }
  else if (e.snow && A.elvesn) { sheet = A.elvesn; idx = 384 + (o % 2) * 16 + d }
  else if (e.wave) idx = mix(1616 + o * 64 + d * 4, (T * 5 + (e.seed || 0)) % 4, 4, o * 64 + d * 4);
  else if (e.carry) idx = 2736 + o * 16 + d;
  else if (e.talk) idx = mix(1936 + o * 64 + d * 4, (T * 3.4 + (e.seed || 0)) % 4, 4, 320 + o * 64 + d * 4);
  else idx = 1536 + o * 16 + d;
  if (e.state === 'idle' && !e.wave && e.kind !== 'skate') e.rk = .012 * Math.sin(T * .9 + (e.seed || 0) * 7);          /* standing: the slightest shift of weight */
  blit(sheet, (idx % 48) * X.EW, Math.floor(idx / 48) * X.EH, X.EW, X.EH, e, X.EW * .75, .86, X.elfSize, n, e.nosh ? 0 : .26);
}
/* ---------- small signs of life: breath in the cold air, and footprints that slowly fill with snow ---------- */
const breaths = [], prints = [], LP = {};
function life(list, dt) {
  const maxP = LITE ? 180 : 520, DEP = X.DEP, DY0 = X.DY0;
  for (const a of list) {
    const k = a.kind; if (k !== 'elf' && k !== 'deer' && k !== 'santa' && k !== 'skate') continue; const deer = k === 'deer', sc = deer ? a.sc : k === 'santa' ? SANTA_SIZE : 1, gz = X.gz ? X.gz(a.x, a.y) : 0, ch = Math.cos(a.h), sh = Math.sin(a.h);
    a.bt = (a.bt === undefined ? rnd(0, 3.5) : a.bt) - dt;
    if (a.bt <= 0) { a.bt = rnd(2.6, 4.6) * (a.state === 'walk' ? .7 : 1); if (!(a.vz > .35) && !(a.air > 1) && breaths.length < (tier ? 20 : 60)) {          // a little cloud at the mouth
        const fw = deer ? .95 * sc : k === 'santa' ? .3 : .13, hz = deer ? (a.pose === 'sleep' ? .24 : a.pose === 'lie' ? 1.0 : a.pose ? 1.3 : a.graze && a.state !== 'walk' ? .32 : 1.52) * sc : k === 'santa' ? 2.0 : .98;
        breaths.push({ x: a.x + ch * fw, y: a.y + sh * fw, z: gz + hz, vx: ch * .22 + wind * .25, vy: sh * .22, t: 0, k: deer ? 1.5 * sc : k === 'santa' ? 1.5 : 1 }) } }
    if (k === 'skate' || tier > 1 || a.air > 0 || a.state !== 'walk') { a.fd = a.dist; continue }
    if (a.fd === undefined || a.dist < a.fd) a.fd = a.dist; const step = deer ? .42 * sc : k === 'santa' ? .6 : .38;
    if (a.dist - a.fd >= step) { a.fd = a.dist; a.fs = !a.fs; const w = (deer ? .16 * sc : k === 'santa' ? .12 : .07) * (a.fs ? 1 : -1), r = deer ? .055 * sc : k === 'santa' ? .085 : .05;
      for (const off of deer ? [.45 * sc, -.45 * sc] : [0]) { const x = a.x + ch * off - sh * w, y = a.y + sh * off + ch * w; X.proj(x, y, X.gz ? X.gz(x, y) : 0, LP); const px = Math.round(LP.x), py = Math.round(LP.y);
        if (px < 0 || px >= BW || py < DY0 || py >= BH || (DEP && DEP[(py - DY0) * BW + px] < (LP.d - .5) / 1500 * 65535)) continue;          // only where the ground itself is in view
        prints.push({ x: LP.x, y: LP.y, r: Math.max(1.1, LP.s * r * 1.2), t: T }); if (prints.length > maxP) prints.shift() } }
  }
}
function drawPrints(n) {
  while (prints.length && T - prints[0].t > 50) prints.shift(); if (!prints.length) return; const c = n > .6 ? '10,18,46' : '40,58,96';
  for (let b = 0; b < 4; b++) { g.fillStyle = 'rgba(' + c + ',' + (.08 + .075 * b) + ')'; g.beginPath(); let any = false;
    for (const p of prints) { const age = (T - p.t) / 50; if (Math.min(3, Math.floor((1 - age) * 4)) !== b) continue; any = true; g.moveTo(p.x + p.r, p.y); g.ellipse(p.x, p.y, p.r, p.r * .55, 0, 0, TAU) } if (any) g.fill() }
}
function drawBreaths(dt, n) {
  for (let i = breaths.length - 1; i >= 0; i--) { const b = breaths[i]; b.t += dt; if (b.t > 1.5) { breaths.splice(i, 1); continue } const u = b.t / 1.5; b.x += b.vx * dt; b.y += b.vy * dt; b.z += .28 * dt;
    X.proj(b.x, b.y, b.z, LP); const r = LP.s * (.07 + .26 * u) * b.k; g.globalAlpha = (.3 + .12 * n) * (1 - u) * Math.min(1, u * 8); g.drawImage(flake, LP.x - r, LP.y - r, 2 * r, 2 * r) }
  g.globalAlpha = 1;
}
function giveWay(list, ok, dt) {          // a walking reindeer is nudged sideways off any other that is too close, as long as the ground there is walkable
  for (const a of list) { if (a.state !== 'walk' || a.air > 0) continue;
    for (const b of list) { if (b === a || b.state === 'gone' || b.state === 'wait' || b.air > 0) continue; const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy), lim = (a.parent === b || b.parent === a || a.lead === b || b.lead === a) ? .9 : 1.5;
      if (d < lim && d > .01) { const f = (lim - d) * 1.6 * dt, x = a.x + dx / d * f, y = a.y + dy / d * f; if (ok(x, y)) { a.x = x; a.y = y } } } }
}
function stepAside(elvesL, deerL, ok, dt, own, shoo) {          /* nobody walks through a reindeer. An elf on a stroll is eased round one; a reindeer of the herd on the move is eased round an elf that is standing or at work; and one standing in the way of an elf at work steps off before the elf gets there (shoo). own(d): is it one of the herd, free to be moved */
  for (const d of deerL) { if (d.kind !== 'deer' || d.state === 'gone' || d.air > 0 || d.z > .3 || d.fade < 1) continue; const sc = d.sc || 1, hx = Math.cos(d.h), hy = Math.sin(d.h), hl = .7 * sc, R0 = .3 * sc + .26, mine = !own || own(d), dw = d.state === 'walk' && mine && !d.lead && !d.team;
    for (const e of elvesL) { if (e.kind !== 'elf' || e.state === 'gone' || e.riv || e.z > .3 || e.ins) continue; const ex = e.x - d.x, ey = e.y - d.y; if (ex > 3 || ex < -3 || ey > 3 || ey < -3) continue;
      const ew = e.state === 'walk', free = ew && !!e.path && ((!e.busy && !e.temp && !e.snow) || d.team);          /* Dec 24: an elf at work is eased round one of the team too, which never steps aside */
      if (ew && !free && shoo && mine && d.state === 'idle') { const q = Math.hypot(ex, ey); if (q < 1.9 && -(ex * Math.cos(e.h) + ey * Math.sin(e.h)) > q * .6) shoo(d) }
      const t = clamp(ex * hx + ey * hy, -hl, hl); let nx = ex - t * hx, ny = ey - t * hy; const dd = Math.hypot(nx, ny); if (dd >= R0) continue;
      if (dd < .03) { nx = -hy; ny = hx } else { nx /= dd; ny /= dd }
      const lat = -ex * hy + ey * hx; if (Math.abs(lat) < .22) { const sd = lat < 0 ? -1 : 1; nx += -hy * sd * .9; ny += hx * sd * .9; const q = Math.hypot(nx, ny) || 1; nx /= q; ny /= q }          // nose to nose: each goes to one side, not back the way it came
      const f = Math.min(R0 - dd, 3.4 * dt);
      if (free) { const L = e.path[e.path.length - 1], lx = L[0] - d.x, ly = L[1] - d.y, lt = clamp(lx * hx + ly * hy, -hl, hl); if (Math.hypot(lx - lt * hx, ly - lt * hy) < R0 + .12 && !(d.team && !(ttr && ttr.e === e))) continue;          // it is on its way to this very reindeer (one of the Christmas Eve team only for its carrot)
        const k = dw ? .5 : 1, x = e.x + nx * f * k, y = e.y + ny * f * k; if (ok(x, y)) { e.x = x; e.y = y } if (dw) { const x2 = d.x - nx * f * .5, y2 = d.y - ny * f * .5; if (ok(x2, y2)) { d.x = x2; d.y = y2 } } }
      else if (dw) { const x = d.x - nx * f, y = d.y - ny * f; if (ok(x, y)) { d.x = x; d.y = y } } } }
}
/* the resting and eating poses (reindeer2.webp: for each coat, 16 directions of lying, asleep, half way down on the front knees, reaching forward, chewing) */
const POSE2 = { lie: 0, sleep: 16, kneel: 32, reach: 48, chew: 64 };
function drawDeer(d, n) { d.bf = 0; d.bz = 0; d.rk = 0; d.bimg = null; const st = !!(d.star && A.star && A.starw && A.star2), cf = !st && !!((d.parent || d.calf) && A.calf && A.calfw && A.calf2), own = cf || st, S1 = cf ? A.calf : st ? A.star : A.deer, S2 = cf ? A.calf2 : st ? A.star2 : A.deer2, SW = cf ? A.calfw : st ? A.starw : A.deerw, v = own ? 0 : d.v, dw = own ? S1.width / 16 : DW, dh = own ? S1.height / 12 : DH;
  /* the special reindeer: snow white, with golden antlers and hooves, her own full set of pictures. The page adds only light: a soft glow round her after dark and a few gold sparkles where she steps */
  if (st && d.P && d.P.s > 0 && (d.air || seenAt(X, d.x, d.y, .6))) { const q = d.P.s; g.globalCompositeOperation = 'lighter'; g.globalAlpha = (.1 + .03 * Math.sin(T * 2.3)) * (.35 + .65 * n) * (d.fade === undefined ? 1 : d.fade); g.drawImage(starGlow, d.P.x - q * 2.3, d.P.y - q * 2.9, q * 4.6, q * 3.6); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if ((d.state === 'walk' || d.air) && tier < 2 && R() < .22) fsp.push([d.P.x + rnd(-.5, .5) * q, d.P.y - rnd(.05, .5) * q, rnd(-7, 7), rnd(-16, -3), 0, rnd(.7, 1.5), R() < .65 ? 2 : 0]) }          /* a calf has its own pictures (a baby's build, no antlers yet), one coat, laid out like one adult coat */
  if (cf && d.ju >= 0 && A.calfj) { const J = A.calfj, jh = J.height / 8, k = dir16(d), ff = clamp(d.ju, 0, .999) * 8, i0 = Math.floor(ff), i1 = Math.min(7, i0 + 1); d.bf = smooth((ff - i0 - .2) / .6); d.bimg = J; d.bx = ((k * 8 + i1) % 16) * dw; d.by = Math.floor((k * 8 + i1) / 16) * jh;          /* the jump: eight pictures from the take-off to the landing */
    blit(J, ((k * 8 + i0) % 16) * dw, Math.floor((k * 8 + i0) / 16) * jh, dw, jh, d, dw / 3.4, .8, d.sc, n, .62); return }
  if (d.pose && d.state === 'idle' && !d.air && S2) { const idx = v * 80 + POSE2[d.pose] + dir16(d), w = S2.width / 16, h = S2.height / (own ? 5 : 20), down = d.pose === 'lie' || d.pose === 'sleep';
    blit(S2, (idx % 16) * w, Math.floor(idx / 16) * h, w, h, d, w / 3.4, .8, d.sc * (d.pose === 'sleep' ? 1 + .026 * Math.sin(T * 1.1 + d.x) : 1), n, down ? .8 : .62); return }          // asleep: the flank rises and falls a little with each slow breath
  const k = dir16(d), wk = d.state === 'walk' || d.air, c = d.dist / (DEER_STRIDE * d.sc), f16 = (((c % 1) + 1) % 1) * 16, j0 = Math.floor(f16) % 16, m = j0 >> 1, W = SW, base = v * 192;
  /* sixteen walk pictures a stride: the eight on the main sheet and the eight in-betweens on their own sheet, and each is still mixed a little with the next, plus a little of the body's rise and fall */
  if (wk && W) { const ia = base + k * 8 + m, ib = v * 128 + k * 8 + m, ic = base + k * 8 + (m + 1) % 8, odd = j0 & 1, i0 = odd ? ib : ia, i1 = odd ? ic : ib; const HW = W.height / (own ? 8 : 32); d.bf = f16 - Math.floor(f16); d.bimg = odd ? S1 : W; d.bx = (i1 % 16) * dw; d.by = Math.floor(i1 / 16) * (odd ? dh : HW); if (!d.air) gaitBody(d, c, facing(d), 1, .012, .012)
    blit(odd ? W : S1, (i0 % 16) * dw, Math.floor(i0 / 16) * (odd ? HW : dh), dw, dh, d, dw / 3.4, .8, d.sc, n, .62); return }
  const f8 = f16 / 2, i0 = Math.floor(f8) % 8, local = wk ? k * 8 + i0 : (d.graze ? 144 : d.look === 1 ? 160 : d.look === 2 ? 176 : 128) + k, idx = base + local;
  if (wk) { const i1 = base + k * 8 + (i0 + 1) % 8; d.bf = f8 - Math.floor(f8); d.bx = (i1 % 16) * dw; d.by = Math.floor(i1 / 16) * dh; if (!d.air) gaitBody(d, c, facing(d), 1, .012, .012) }
  blit(S1, (idx % 16) * dw, Math.floor(idx / 16) * dh, dw, dh, d, dw / 3.4, .8, d.sc, n, .62) }
/* props the story file can put down: [cell on the sheet, shadow half-width in metres, how much ground it closes off] */
const PROPK = { snowman: [0, .45, .6], haybales: [1, .95, 1.0], carrots: [2, .7, .8], sled: [3, .75, .9], gifts: [4, .7, .8], minitree: [5, .55, .7], lantern: [6, .15, .3], snowfort: [7, 1.3, 1.4], igloo: [8, 1.1, 1.3], buckets: [9, .45, .6], bellarch: [10, 0, 0], cocoa: [11, .7, .8] };
function drawProp(p, n) {          // grow < 1: only the lower part shows yet (a snowman being built)
  if (p.grow >= 1) { blit(A.props, p.k * PW, 0, PW, PH, p, PW / 3.4, .8, p.sc, n, p.shw); return } if (p.grow <= 0) return;
  const cut = Math.round(PH * (.17 + (1 - p.grow) * .63)), sh = PH - cut; blit(A.props, p.k * PW, cut, PW, sh, p, PW / 3.4, (.8 * PH - cut) / sh, p.sc, n, p.shw);
}
function buildProps(K, list, slots) {          // only at named places that were checked by eye, at most four to a camera
  const out = [], bl = []; K.block([]);
  for (const q of list) { if (out.length >= 4 || !q || !PROPK[q.k] || !slots[q.at]) continue; const s = slots[q.at], k = PROPK[q.k], sc = num(q.s, .7, 1.3, 1); let x = s[0], y = s[1];
    if (!K.isWalk(x, y)) { const c = K.nearest(x, y); if (c < 0 || Math.hypot(K.wx(c) - x, K.wy(c) - y) > 2) continue; x = K.wx(c); y = K.wy(c) }
    if (out.some(o => Math.hypot(o.x - x, o.y - y) < 2.2)) continue;
    out.push({ kind: 'prop', P: {}, draw: drawProp, k: k[0], sc, shw: k[1], br: k[2] * sc, grow: 1, x, y, tm: -1, tr: 0, tg: 0, tb: 0 }) }
  K.block(out.map(p => [p.x, p.y, p.br])); return out;
}
function drawCar(c, n) { const col = ((Math.round(facing(c) / (Math.PI / 18)) % 36) + 36) % 36; blit(A.train, col * TW, c.row * THh, TW, THh, c, 36, .8, 1, n, .55) }

/* ---------- Advent: every day until Christmas there are more lights and more decorations. All of it is worked out ahead of time and switched on by the date. ---------- */
Object.assign(PROPK, { canes: [12, .9, .9], gifttower: [13, .55, .6], starpole: [14, .25, .35], wreathstand: [15, .5, .55], toys: [16, .7, .8], lightarch: [17, 0, 0], snowfamily: [18, 1.0, 1.1], lanternrow: [19, .9, .5] });
const EDK = ['minitree', 'lanternrow', 'gifttower', 'canes', 'wreathstand', 'toys', 'starpole', 'snowfamily', 'minitree', 'gifttower', 'lanternrow', 'canes', 'starpole', 'wreathstand', 'toys', 'minitree', 'snowfamily', 'lanternrow'];
const HLK = ['starpole', 'minitree', 'lightarch', 'canes', 'snowfamily', 'minitree', 'starpole', 'gifttower', 'lightarch', 'minitree', 'canes', 'starpole', 'wreathstand', 'minitree', 'lightarch', 'snowfamily', 'starpole', 'minitree'];
const DGLOW = { minitree: 1, starpole: 1, lanternrow: 1, lightarch: 1, lantern: 1, canes: .45, wreathstand: .6 };
const xday = d => { const m = d.getMonth(), q = d.getDate(); return m === 11 ? q : m === 0 && q <= 6 ? 31 : 0 };          // the December date; the first days of January still show everything
let XD = xday(now()); const NPXD = window.NPX || {}, xseen = {};
if (NPXD.townSpots && NPXD.townSpots[34]) NPXD.townSpots[34] = [-76, 84, 8.71];
if (NPXD.townSpots && NPXD.townSpots.length > 32) { NPXD.townSpots[24] = [-8.83, 111.82, 8.13]; NPXD.townSpots[30] = [8.02, 104.99, 6.37]; NPXD.townSpots[32] = [-12.81, 108.91, 8.13] }          // three hill decorations (Dec 19, 22, 23) step out from behind the countdown tower, to open snow beside the trail          // the Dec 24 hill decoration moves over: the merry-go-round now stands where it was to go
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
/* the added lights of one camera: [x, y, colour, size, day, group], in day order. The lit ones are kept on a picture of their own, so drawing them costs one picture and a few twinkles. */
function XLights(rows) {
  const c = mk(BW, BH), x = c.getContext('2d'), lit = new Uint8Array(rows.length); let nf = 0, nt = 0, order = null, done = 0, rev = 0, sg = 0; const keep = i => !rows[i][5] || rows[i][5] === sg;          /* Dec 18 tidy: of the big light pictures on the hills (star, snowflakes, ...) only the newest one stays lit, so the new one is easy to find */
  function paint(i) { const b = rows[i], r = 2.4 + b[3] * 1.4; lit[i] = 1; x.globalAlpha = .95; x.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
  const me = { pending: false, dur: 7,
    dark(d) { me.setDay(d, false); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, BW, BH); lit.fill(0); nf = 0; me.pending = nt > 0; me.dur = 11 },          /* Dec 18 at the stables: every light in the woods goes dark, then they all come on in one sweep when she arrives */
    setDay(d, fresh) { x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, BW, BH); x.globalCompositeOperation = 'lighter'; lit.fill(0); order = null; sg = 0; for (const r of rows) if (r[4] <= d && r[5]) sg = Math.max(sg, r[5]); let i = 0; for (; i < rows.length && rows[i][4] < d; i++) if (keep(i)) paint(i); nf = i; for (; i < rows.length && rows[i][4] <= d; i++) if (!fresh && keep(i)) paint(i); nt = i; me.pending = !!fresh && nt > nf },
    start() { if (!me.pending) return false; me.pending = false; order = []; for (let i = nf; i < nt; i++) if (keep(i)) order.push(i); order.sort((a, b) => rows[a][0] - rows[b][0]); done = 0; rev = 0; return true },          // today's new lights come on in a sweep from left to right
    step(dt, sp) { if (!order) return; rev += dt; const want = Math.min(order.length, Math.ceil(order.length * rev / me.dur)); while (done < want) { const i = order[done++]; paint(i); if (sp && R() < .45) sp.push([rows[i][0], rows[i][1], rnd(-22, 22), rnd(-34, 6), 0, rnd(.5, 1.1), rows[i][2] % 7]) }
      if (done >= order.length) { order = null; me.dur = 7; snd.chime(PENT[8], 0, 2.6, .05); snd.chime(PENT[5], .15, 2.6, .04) } },
    draw(n, t) { if (!nt) return; const k = Math.min(1, .5 + .75 * n), st = tier > 1 ? 3 : 1; g.globalCompositeOperation = 'lighter'; g.globalAlpha = k * (1 - .45 * shimE * (.5 + .5 * Math.sin(t * 5))); g.drawImage(c, 0, 0, BW, BH); const th_ = .9 - .4 * shimE;
      for (let i = 0; i < nt; i += st) { if (!lit[i]) continue; const v = Math.sin(t * (1.1 + (i % 7) * .23) * (1 + 1.2 * shimE) + i * 1.3); if (v < th_) continue; const b = rows[i], r = 3.0 + b[3] * 1.6; g.globalAlpha = (v - th_) / (1 - th_) * .5 * k; g.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }, get busy() { return !!order }, get span() { return [rows, nt] }, get count() { let q = 0; for (let i = 0; i < nt; i++) q += lit[i]; return q } };
  return me;
}
/* eighteen places at the edges of the walking ground for a decoration each: in view, out of everyone's way, well apart, and never closing off a way through */
function decorPlan(c, K, home, avoid, zones, seed, gap) {
  const rr = mulberry(seed), cand = [], out = [], NXg = K.NX, NYg = K.NY, w0 = K.walk0;
  for (let q = 0; q < NXg * NYg; q++) { if (!w0[q]) continue; const ci = q % NXg, cj = (q / NXg) | 0; let e = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X_ = ci + dx, Y_ = cj + dy; if (X_ < 0 || Y_ < 0 || X_ >= NXg || Y_ >= NYg || !w0[Y_ * NXg + X_]) e++ }
    if (e < 2 || e > 5) continue; const x = K.wx(q), y = K.wy(q);
    if (avoid.some(a => Math.hypot(a[0] - x, a[1] - y) < a[2]) || zones.some(z => x >= z[0] - 2 && x <= z[1] + 2 && y >= z[2] - 2 && y <= z[3] + 2)) continue;
    if (!seenAt(c, x, y, .1) || !seenAt(c, x, y, 1.7) || !seenAt(c, x - .9, y, .8) || !seenAt(c, x + .9, y, .8)) continue; cand.push([x, y, rr()]) }
  cand.sort((a, b) => a[2] - b[2]);
  for (const q of cand) { if (out.length >= 18) break; if (out.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < gap)) continue;
    K.block(out.concat([q]).map(o => [o[0], o[1], 1.15])); if (c.EXITS.every(ex => K.route(home[0], home[1], ex.gate[0], ex.gate[1])) && c.DROPS.every(d => K.route(home[0], home[1], d[0], d[1])) && c.SPOTS.every((s_, i) => i % 3 || K.route(home[0], home[1], s_[0], s_[1]))) out.push([q[0], q[1]]) }
  K.block([]); return out;
}
const mkDecor = (kind, x, y, z, sc, fresh) => { const k = PROPK[kind]; return { kind: 'prop', decor: true, name: kind, P: {}, draw: drawProp, k: k[0], sc, shw: k[1], br: k[2] * sc, grow: fresh ? 0 : 1, fresh, glow: DGLOW[kind] || 0, x, y, z, tm: -1, tr: 0, tg: 0, tb: 0 } };
function addDecor(list, spots, cam) {          // one more at the edge of the ground for every day so far
  for (let d = Math.max(7, XD - 2); d <= Math.min(XD, 24); d++) { const s_ = spots[d - 7];          /* Dec 18 tidy: only the last three days' decorations stand at the edge of the ground; older ones are put away */ if (!s_ || list.some(p => Math.hypot(p.x - s_[0], p.y - s_[1]) < 2.4)) continue; list.push(mkDecor(EDK[d - 7], s_[0], s_[1], undefined, 1, false)) }
}
function hillDecor(c, spots, per, cam) {          // and bigger ones out on the hills, among the cottages and the trees
  const out = [], o = {}; if (!spots) return out;
  for (let d = Math.max(7, XD - 2); d <= Math.min(XD, 24); d++) for (let j = 0; j < per; j++) {          /* the same on the hills */ const i = (d - 7) * per + j, s_ = spots[i]; if (!s_) continue; c.proj(s_[0], s_[1], s_[2], o); out.push(mkDecor(HLK[(i * 5 + 3) % HLK.length], s_[0], s_[1], s_[2], clamp(21 / o.s, 1.2, 2.7), false)) }
  return out;
}
function stepDecor(lists, dt, sp) { for (const L of lists) for (const p of L) if (p.growing) { p.grow = Math.min(1, p.grow + dt / 4); if (p.grow >= 1) { p.growing = false; p.fresh = false; if (sp && p.P.s) for (let k = 0; k < 12; k++) sp.push([p.P.x + rnd(-1, 1) * p.P.s * p.sc * .8, p.P.y - R() * p.P.s * p.sc * 2, rnd(-24, 24), rnd(-30, 8), 0, rnd(.6, 1.3), R() < .5 ? 2 : 0]) } } }
function growDecor(lists) { let any = false; for (const L of lists) for (const p of L) if (p.fresh && p.grow < 1) { p.growing = true; any = true } return any }
function decorGlow(lists, n, t) {          // the lit ones glow and twinkle once it is dark enough
  if (n < .3) return; g.globalCompositeOperation = 'lighter'; const k = Math.min(1, (n - .3) * 2.2);
  for (const L of lists) for (let i = 0; i < L.length; i++) { const p = L[i]; if (!p.glow || p.grow < 1 || !p.P.s || p.hid) continue; const u = p.P.s * p.sc, r = u * 1.5; g.globalAlpha = .2 * p.glow * k; g.drawImage(warm, p.P.x - r, p.P.y - u * 1.2 - r, 2 * r, 2 * r);
    for (let j = 0; j < 5; j++) { const v = Math.sin(t * (1.6 + j * .37) + i * 2.1 + j * 1.7); if (v < .1) continue; const h1 = ((i * 53 + j * 97) % 100) / 100, h2 = ((i * 31 + j * 71) % 100) / 100, q = Math.max(3, u * .22); g.globalAlpha = v * .8 * p.glow * k; g.drawImage(glint[(i + j * 2) % 6], p.P.x + (h1 - .5) * u * 1.3 - q, p.P.y - u * (.25 + 1.75 * h2) - q, 2 * q, 2 * q) } }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
let DSP1 = null, hillT = [], xrevAt = 1e9; const xlT = XLights(NPXD.town || []);
const turn = (e, target, dt) => { const d = Math.atan2(Math.sin(target - e.h), Math.cos(target - e.h)), m = 6 * dt; e.h += clamp(d, -m, m) };
function go(e, path) { e.path = path; e.pi = 0; e.state = 'walk' }
function choose(e) {
  e.leaving = false; e.wave = false; e.talk = false; e.face = null; e.party = null; e.partyNext = null; if (e.pspot) { e.pspot.busy = false; e.pspot = null } if (e.brush) { if (e.brush.e === e) e.brush.e = null; e.brush = null; e.mv = null } if (e.spot) { e.spot.busy = false; e.spot = null } if (partyChoose(e) || brushChoose(e)) return; let tx, ty, dur = rnd(3, 9); const r = e.red || xm ? .16 + R() * .84 : R();          // the two in red never go away down a lane
  if (e.carry) { const s = pick(X.DROPS); tx = s[0] + rnd(-.25, .25); ty = s[1] + rnd(-.2, .2); e.face = Math.atan2(s[3] - ty, s[2] - tx); dur = rnd(2, 3.5); e.drop = true }
  else if (r < .15) { const ex = pick(X.EXITS), p = X.route(e.x, e.y, ex.gate[0], ex.gate[1]); if (p) { for (const q of ex.out) p.push(q); e.leaving = true; go(e, p); return } }
  else if (r < .62) { const s = pick(X.SPOTS); if (!s.busy) { s.busy = true; e.spot = s; tx = s[0] + rnd(-.25, .25); ty = s[1] + rnd(-.25, .25); e.face = s[2]; dur = rnd(5, 15) } }
  if (tx === undefined) { const c = pick(X.CELLS); tx = X.wx(c) + rnd(-.2, .2); ty = X.wy(c) + rnd(-.2, .2); dur = rnd(1.5, 6); if (R() < .22) { e.waveNext = true; dur = rnd(3.2, 5) } }
  const p = X.route(e.x, e.y, tx, ty); if (!p) { e.state = 'idle'; e.t = rnd(1, 3); return } e.dur = dur; go(e, p);
}
function spawn(e) {
  const ex = pick(X.EXITS), o = ex.out; e.o = Math.floor(R() * 5); e.carry = e.o < 3 && R() < (X === C1 && SGONE() ? 0 : X.carryP);
  e.x = o[o.length - 1][0]; e.y = o[o.length - 1][1]; e.v = e.carry ? rnd(.72, .9) : rnd(.8, 1.2); e.sp = e.v * .6; e.talk = false; e.tm = -1; e.drop = false; e.wave = false; e.waveNext = false; e.leaving = false; e.dur = .05; e.face = null; if (e.spot) { e.spot.busy = false; e.spot = null }
  const p = []; for (let i = o.length - 2; i >= 0; i--) p.push(o[i]); p.push(ex.gate); e.h = Math.atan2(p[0][1] - e.y, p[0][0] - e.x); go(e, p);
}
function stepElf(e, dt) {
  if (e.riv) return;          /* on the landing stage or in a boat: the boats look after it */
  if (e.state === 'gone') { if (e.red) return; e.t -= dt; if (e.t <= 0) { if (e.q && e.launch) e.launch(e); else spawn(e) } return }          /* the two in red, once they have sailed, stay away */
  if (e.state === 'idle') { e.t -= dt; if (e.face !== null) turn(e, e.face, dt); if (e.t <= 0) { if (e.drop) { e.carry = false; e.drop = false } choose(e) } return }
  const wp = e.path[e.pi], dx = wp[0] - e.x, dy = wp[1] - e.y, d = Math.hypot(dx, dy), last = e.pi === e.path.length - 1, want = Math.atan2(dy, dx);
  const err = Math.abs(Math.atan2(Math.sin(want - e.h), Math.cos(want - e.h)));
  const target = e.v * Math.max(.3, Math.cos(Math.min(err, 1.4))) * (last && !e.leaving ? clamp(d / .7 + .25, .25, 1) : 1); e.sp += clamp(target - e.sp, -3.2 * dt, 1.9 * dt);      // ease in and out, slow for corners
  const st = e.sp * dt; e.dist += st;
  if (d <= Math.max(st, last ? .06 : .22)) { if (last) { e.x = wp[0]; e.y = wp[1] } if (++e.pi >= e.path.length) { e.sp = 0; if (e.leaving) { e.state = 'gone'; e.t = rnd(2, 12) } else { e.state = 'idle'; e.t = e.dur; e.talk = !e.carry && !e.waveNext && e.spot && R() < .5; if (e.partyNext) { e.party = e.partyNext; e.partyNext = null; e.talk = false } if (e.waveNext) { e.waveNext = false; e.wave = true; e.face = Math.atan2(X.CAMY - e.y, X.CAMX - e.x) } } } }
  else { turn(e, want, dt * .7); const al = err < .5; e.x += (al ? dx / d : Math.cos(e.h) * .6 + dx / d * .4) * st; e.y += (al ? dy / d : Math.sin(e.h) * .6 + dy / d * .4) * st }
}
function newElf(i, c) { const k = pick(c.CELLS); return { kind: 'elf', P: {}, draw: drawElf, o: i % 5, x: c.wx(k), y: c.wy(k), h: R() * TAU, v: rnd(.8, 1.2), sp: 0, seed: R() * 9, talk: R() < .3, state: 'idle', t: rnd(0, 5), dist: R() * 3, carry: false, drop: false, wave: false, waveNext: false, leaving: false, face: null, dur: 3, tm: -1, tr: 0, tg: 0, tb: 0, path: null, pi: 0 } }
/* reindeer out for a walk: one to a few come in from the edge of town, wander the square, sniff about, and leave again. No harness, no sleigh. */
const tsparks = []; let flyNext = false, LAND = null, teamPhase = 0, teamAt = 1e9;          /* Christmas Eve: 0 the team waits at the stables, 1 it has taken off, 2 it stands in the square */
function landCells() {          // clear ground to either side of the tree that the camera can actually see, so a landing is never hidden behind something
  const o = {}, seen = (x, y, z) => { proj(x, y, z, o); const px = Math.round(o.x), py = Math.round(o.y); return px >= 40 && px < BW - 40 && py >= DY0 && py < BH - 60 && (!DEP || DEP[(py - DY0) * BW + px] >= (o.d - .6) / 1500 * 65535) };
  LAND = CELLS.filter(c => { const x = wx(c), y = wy(c); return y < 3.5 && y > -6.5 && Math.abs(x) > 8 && Math.abs(x) < 30 && crowd[c] === 0 && seen(x, y, .1) && seen(x, y, 1.4) && seen(x - 1, y, .8) && seen(x + 1, y, .8) }); if (!LAND.length) LAND = CELLS;
}
function startVisit(fly, many) {
  const n = many || 1 + Math.floor(R() * STORY.town.visitors), ex = pick(EXITS), o = ex.out, far = o[o.length - 1]; if (!LAND) landCells(); let lc = pick(LAND); for (let k = 0; k < 12 && tplay.near(wx(lc), wy(lc), 9); k++) lc = pick(LAND); const lx = wx(lc), ly = wy(lc), ox = (lx > 0 ? 1 : -1) * rnd(3, 14); visitors.length = 0;
  for (let i = 0; i < n; i++) { const calf = i > 0 && R() < .45, d = { kind: 'deer', P: {}, G: null, draw: drawDeer, star: i === 0 && R() < .5, v: calf ? 1 : Math.floor(R() * 4), sc: calf ? .56 : 1, x: far[0], y: far[1], h: 0, sp: calf ? rnd(1.15, 1.5) : rnd(.9, 1.25), state: 'wait', t: i * rnd(2.2, 3.4), dist: R() * 3, air: 0, fade: 1, fly: null, tk: null, graze: false, look: 0, stops: 3 + Math.floor(R() * 5), leaving: false, lead: i ? visitors[0] : null, dur: .1, path: null, pi: 0, tm: -1, tr: 0, tg: 0, tb: 0 };
    if (fly) {          // in over the camera's shoulder and across the river, down to a clear spot in the square (from the north they would have to come through the houses)
      let x1 = lx, y1 = ly; for (let k = 0; i && k < 12; k++) { const x = lx + rnd(-5.5, 5.5), y = ly + rnd(-3.5, 3.5); if (isWalk(x, y) && !visitors.some(q => Math.hypot(q.fly.x1 - x, q.fly.y1 - y) < 2.6) && !tprops.some(q => Math.hypot(q.x - x, q.y - y) < 2.3)) { x1 = x; y1 = y; break } }
      d.fly = { x0: x1 * .45 + ox * .4, y0: Math.max(-45, y1 - 42), x1, y1, u: 0 }; d.x = d.fly.x0; d.y = d.fly.y0; d.h = Math.atan2(y1 - d.y, x1 - d.x); d.air = 34 }
    else { const p = []; for (let j = o.length - 2; j >= 0; j--) p.push(o[j]); p.push(ex.gate); d.path = p; d.h = Math.atan2(p[0][1] - d.y, p[0][0] - d.x) }
    visitors.push(d) }
  snd.jingle(fly ? 6 : 3, .03);
}
function freeTown(x, y, me) {
  if (tplay.near(x, y, 9)) return false;
  for (const o of visitors) { if (o === me || o.state === 'gone' || o.leaving || o.state === 'wait') continue; const q = o.state === 'walk' && o.path && o.path.length ? o.path[o.path.length - 1] : o.fly && o.state === 'land' ? [o.fly.x1, o.fly.y1] : [o.x, o.y]; if (Math.hypot(q[0] - x, q[1] - y) < 2.5) return false }
  for (const p of tprops) if (Math.hypot(p.x - x, p.y - y) < 2.3) return false; return true;
}
function chooseVisitor(d) {
  d.graze = false; let tx, ty;
  if (d.lead ? d.lead.leaving || d.lead.state === 'gone' : --d.stops < 0) {
    d.leaving = true; if (R() < .55) { d.state = 'takeoff'; d.tk = { t: 0, h: -Math.PI / 2 + rnd(-.75, .75) }; snd.jingle(4, .03); return }          // off into the sky, over the river
    const ex = pick(EXITS), p = route(d.x, d.y, ex.gate[0], ex.gate[1]); if (p) { for (const q of ex.out) p.push(q); d.path = p; d.pi = 0; d.state = 'walk'; return } d.leaving = false }
  if (d.lead && d.lead.state !== 'land') for (let k = 0; k < 10 && tx === undefined; k++) { const x = d.lead.x + rnd(-4.5, 4.5), y = d.lead.y + rnd(-3.5, 3.5); if (isWalk(x, y) && freeTown(x, y, d)) { tx = x; ty = y } }
  for (let k = 0; k < 10 && tx === undefined; k++) { const c = pick(CELLS), x = wx(c) + rnd(-.2, .2), y = wy(c) + rnd(-.2, .2); if (freeTown(x, y, d)) { tx = x; ty = y } }
  if (tx === undefined) { const c = pick(CELLS); tx = wx(c) + rnd(-.2, .2); ty = wy(c) + rnd(-.2, .2) }
  const p = route(d.x, d.y, tx, ty); if (!p) { d.state = 'idle'; d.t = rnd(2, 4); return } d.path = p; d.pi = 0; d.state = 'walk'; d.dur = d.lead ? rnd(2, 5) : rnd(4, 9); d.grazeNext = R() < .4;
}
function glitter(d) { if (d.air > 1.5 && d.P.s && R() < .9) tsparks.push([d.P.x + rnd(-6, 6), d.P.y - d.P.s * .7 + rnd(-4, 4), rnd(-14, 14), rnd(6, 26), 0, rnd(.7, 1.5), R() < .5 ? 2 : 0]) }
function stepVisitor(d, dt) {
  if (d.state === 'gone') return;
  if (d.state === 'wait') { d.t -= dt; if (d.t <= 0) d.state = d.fly ? 'land' : 'walk'; return }
  if (d.state === 'idle' && d.team) { const q = Math.atan2(Math.sin(-.3 - d.h), Math.cos(-.3 - d.h)); d.h += clamp(q, -1.5 * dt, 1.5 * dt); if (prance(d, dt)) return; d.pt -= dt; if (d.pt <= 0) { d.pt = rnd(2, 5); d.look = R() < .4 ? 0 : 1 + Math.floor(R() * 2) } return }          /* the team stays in its places, heads turning */
  if (d.state === 'idle') { d.t -= dt; d.pt = (d.pt || 0) - dt; if (d.pt <= 0 && d.t > 1.2) { d.pt = rnd(2.2, 4.5); d.graze = R() < .4; d.look = d.graze ? 0 : Math.floor(R() * 3.4) } if (d.t <= 0) chooseVisitor(d); return }
  if (d.state === 'land') { const f = d.fly, px = d.x, py = d.y; f.u = Math.min(1, f.u + dt / 7); const e = 1 - (1 - f.u) * (1 - f.u); d.x = lerp(f.x0, f.x1, e); d.y = lerp(f.y0, f.y1, e); d.air = 34 * Math.pow(1 - f.u, 2.3); d.dist += Math.hypot(d.x - px, d.y - py) * .5 + dt * .6; glitter(d);
    if (f.u >= 1) { d.air = 0; d.state = 'idle'; d.t = d.team ? 1e6 : rnd(1, 2.5); d.look = 1 + Math.floor(R() * 2); snd.jingle(2, .02); if (d.team === 1) shimT = 13 } return }
  if (d.state === 'takeoff') { const k = d.tk; k.t += dt; const sp = 2.4 + 2.3 * k.t, q = Math.atan2(Math.sin(k.h - d.h), Math.cos(k.h - d.h)), m = 2.8 * dt; d.h += clamp(q, -m, m); d.x += Math.cos(d.h) * sp * dt; d.y += Math.sin(d.h) * sp * dt; d.dist += sp * dt * .55;
    d.air = 2.8 * Math.pow(Math.max(0, k.t - .9), 1.5); d.fade = clamp((5.4 - k.t) / 1.3, 0, 1); glitter(d); if (k.t > 5.4) d.state = 'gone'; return }
  const wp = d.path[d.pi], dx = wp[0] - d.x, dy = wp[1] - d.y, dd = Math.hypot(dx, dy), a = Math.atan2(dy, dx), q = Math.atan2(Math.sin(a - d.h), Math.cos(a - d.h)), st = d.sp * dt * Math.max(.3, Math.cos(Math.min(Math.abs(q), 1.4))); d.dist += st;
  if (dd <= st) { d.x = wp[0]; d.y = wp[1]; if (++d.pi >= d.path.length) { if (d.leaving) d.state = 'gone'; else { d.state = 'idle'; d.t = d.dur; d.graze = d.grazeNext; d.look = d.graze ? 0 : Math.floor(R() * 3.4) } } }
  else { d.x += dx / dd * st; d.y += dy / dd * st; const m = 3.2 * dt; d.h += clamp(q, -m, m) }
}
function stepVisitors(dt) {
  if (!visitors.length) { if (T > nextVisit && STORY.town.visitors > 0) { startVisit(flyNext || R() < .6); flyNext = false } return }
  let left = 0; for (const d of visitors) { stepVisitor(d, dt); if (d.state !== 'gone') left++ } giveWay(visitors, isWalk, dt); stepAside(acts, acts, isWalk0, dt, d => visitors.includes(d));
  if (!left) { visitors.length = 0; nextVisit = T + STORY.town.visitEvery * rnd(.7, 1.3) }
}
/* ---------- Santa looks in on the sleigh: December 21 to 24, once, a little after someone taps to connect. He comes in along the river lane,
   stands at the near side of the sleigh with his back to the camera, reads his list, and walks off the way he came. Never face-on. ---------- */
const SANTA_SIZE = 1.25, SANTA_STRIDE = 1.211 * SANTA_SIZE, SLROT = Math.atan2(SL.s, SL.c);
let santa = null, santaSheet = null, santaAt = 1e9, santaLast = -1e9;          // santaLast: when the special visitor was last in the square (the chair in the house window stays empty for a while after)
const santaDays = d => /[?&]santa\b/.test(location.search) || (d.getMonth() === 11 && d.getDate() >= 21 && d.getDate() <= 24);
const slPoint = (lx, ly) => { const x = SL.x + SL.c * lx - SL.s * ly, y = SL.y + SL.s * lx + SL.c * ly; if (isWalk(x, y)) return [x, y]; const c = nearest(x, y); return [wx(c), wy(c)] };
function drawSanta(a, n) { const NC = Math.round(santaSheet.width / santaSheet.height * 16 * 1.6178), WF = NC - 4, d = dir16(a), c = a.dist / SANTA_STRIDE, k = a.state === 'walk' ? Math.floor((c % 1) * WF) % WF : a.pose === 'check' ? WF + 1 + (Math.floor(T * .7) & 1) : a.pose === 'hips' ? WF + 3 : WF, w = santaSheet.width / NC, h = santaSheet.height / 16;          /* Dec 23: the sheet has 24 steps to the stride (was 12); the count is read from the sheet's shape */
  if (a.state === 'walk') { a.bf = (c % 1) * WF - Math.floor((c % 1) * WF); a.bx = ((k + 1) % WF) * w; a.by = d * h; gaitBody(a, c, facing(a), clamp(a.sp / Math.max(.2, a.v * .6), 0, 1), .05, .03) } else { a.bf = 0; a.bz = 0; a.rk = .008 * Math.sin(T * .7) }          /* a big man's rolling walk */
  blit(santaSheet, k * w, d * h, w, h, a, w / 1.7, .88, SANTA_SIZE, n, .4) }
function santaNext(a) {
  const st = a.plan[a.step++]; if (!st) { santa = null; return }
  if (st[0] === 'pose') { a.state = 'idle'; a.pose = st[1]; a.t = st[2]; a.face = SLROT + Math.PI / 2; return }
  let p; if (st[0] === 'in') { const o = EXITS[1].out; p = []; for (let i = o.length - 2; i >= 0; i--) p.push(o[i]); p.push(EXITS[1].gate) }
  else if (st[0] === 'out') { p = route(a.x, a.y, EXITS[1].gate[0], EXITS[1].gate[1]); if (p) for (const q of EXITS[1].out) p.push(q) }
  else p = route(a.x, a.y, st[1][0], st[1][1]);
  if (!p) { santaNext(a); return } a.path = p; a.pi = 0; a.state = 'walk'; a.pose = 'stand';
}
function startSanta() {
  if (!santaSheet || santa) return; const o = EXITS[1].out, far = o[o.length - 1];
  santa = { kind: 'santa', P: {}, draw: drawSanta, x: far[0], y: far[1], h: Math.PI, v: 1.0, sp: 0, dist: 0, state: 'walk', pose: 'stand', face: 0, path: null, pi: 0, t: 0, step: 0, tm: -1, tr: 0, tg: 0, tb: 0,
    plan: [['in'], ['go', slPoint(.75, -1.95)], ['pose', 'stand', 1.6], ['pose', 'check', 6.5], ['pose', 'hips', 3], ['go', slPoint(-.85, -2.0)], ['pose', 'check', 5], ['pose', 'stand', 2]].concat(SQC() ? [[CX + 8.6, CY - 2.2], [CX + 9.4, CY + 3.5]].filter(q => isWalk(q[0], q[1])).map(q => ['go', q]) : []).concat([['out']]) };          /* Dec 21 on he also takes a walk round the tree before he goes off out of sight */
  santaNext(santa); snd.jingle(7, .04);
}
function stepSanta(dt) {
  const a = santa; if (!a) { if (T > santaAt && santaSheet) { santaAt = 1e9; startSanta() } return } santaLast = T;
  nextSwitch = Math.max(nextSwitch, T + 10);          // the camera stays on the square while he is there
  if (a.state === 'idle') { a.t -= dt; turn(a, a.face, dt * .5); if (a.t <= 0) santaNext(a); return }
  const wp = a.path[a.pi], dx = wp[0] - a.x, dy = wp[1] - a.y, dd = Math.hypot(dx, dy), last = a.pi === a.path.length - 1, want = Math.atan2(dy, dx), q = Math.atan2(Math.sin(want - a.h), Math.cos(want - a.h));
  const target = a.v * Math.max(.3, Math.cos(Math.min(Math.abs(q), 1.4))) * (last ? clamp(dd / .8 + .3, .3, 1) : 1); a.sp += clamp(target - a.sp, -2.4 * dt, 1.4 * dt); const st = a.sp * dt; a.dist += st;
  if (dd <= Math.max(st, last ? .06 : .25)) { if (last) { a.x = wp[0]; a.y = wp[1] } if (++a.pi >= a.path.length) { a.sp = 0; santaNext(a) } }
  else { a.x += dx / dd * st; a.y += dy / dd * st; const m = 2.6 * dt; a.h += clamp(q, -m, m) }
}
/* ---------- happenings: snow play, a parade of parcels, carol singers, the clock striking, and whatever starts them ---------- */
const FIGHT = [[-3.1, .9], [3.1, -.9], [-3.4, -.8], [3.4, .8], [-2.8, 0], [2.8, 0]];
function seenAt(c, x, y, z) {          // can the camera actually see this point, or is something in front of it?
  const o = seenAt.o || (seenAt.o = {}); c.proj(x, y, z, o); const px = Math.round(o.x), py = Math.round(o.y);
  return px >= 40 && px < BW - 40 && py >= c.DY0 && py < BH - 70 && (!c.DEP || c.DEP[(py - c.DY0) * BW + px] >= (o.d - .6) / 1500 * 65535);
}
function sendElfK(c, e, x, y, face, fast) { const p = c.route(e.x, e.y, x, y); if (!p) return false; if (e.spot) { e.spot.busy = false; e.spot = null } e.busy = true; e.wave = e.talk = e.waveNext = false; e.face = face; e.dur = 1e4; if (fast) { if (!e.v0) e.v0 = e.v; e.v = fast } go(e, p); return true }
function freeElf(e) { e.busy = false; e.party = null; e.partyNext = null; if (e.brush) { if (e.brush.e === e) e.brush.e = null; e.brush = null; e.mv = null } e.wave = false; e.talk = false; e.pose2 = null; e.mv = null; e.face = null; e.dur = 3; if (e.v0) { e.v = e.v0; e.v0 = 0 } if (e.state === 'idle') e.t = rnd(.4, 2.5) }
const spare = L => L.filter(e => (e.state === 'idle' || e.state === 'walk') && !e.carry && !e.leaving && !e.busy && !e.drop && !e.temp && !e.red && e.path !== undefined);
/* Snow play, on either camera. It happens on open snow away from the middle of things (env.zones), the elves hurry over to it,
   and reindeer are kept off that patch while it lasts, so it is easy to see. env: { ctx, K, list(), props(), block(), zones, free(x, y, r), shoo(x, y, r), rate(), hold() } */
function Play(env) {
  const balls = [], puffs = [], K = env.K, ctx = env.ctx; let play = null, next = 1e9, built = null, AR = [];
  function arenas() { AR = []; for (let c = 0; c < K.NX * K.NY; c++) { if (!K.walk[c] || K.crowd[c] > 0) continue; const x = K.wx(c), y = K.wy(c); if (!env.zones.some(z => x >= z[0] && x <= z[1] && y >= z[2] && y <= z[3])) continue;
    if (FIGHT.every(f => K.isWalk(x + f[0], y + f[1])) && seenAt(ctx, x, y, .1) && seenAt(ctx, x, y, 1.4) && seenAt(ctx, x - 3.2, y, .8) && seenAt(ctx, x + 3.2, y, .8)) AR.push([x, y]) } }
  function start() {
    if (play || (env.hold && env.hold())) return false; const P = spare(env.list()); if (P.length < 2) return false; arenas(); if (built && !env.props().includes(built)) built = null; const man = !built && R() < .4;
    let c = null; for (let k = 0; k < 30 && !c && AR.length; k++) { const q = pick(AR); if (env.free(q[0], q[1], man ? 2.4 : 4.2)) c = q } if (!c) return false;
    P.sort((a, b) => Math.hypot(a.x - c[0], a.y - c[1]) - Math.hypot(b.x - c[0], b.y - c[1])); const who = [];
    if (man) {          // a snowman: two or three roll it up and pat it into shape
      const pos = [[-1.05, -.45, .4], [1.05, -.45, Math.PI - .4], [0, 1.0, -Math.PI / 2]];
      for (let i = 0; i < Math.min(3, P.length); i++) { const x = c[0] + pos[i][0], y = c[1] + pos[i][1]; if (K.isWalk(x, y) && sendElfK(ctx, P[i], x, y, pos[i][2], 2.1)) who.push(P[i]) }
      if (who.length < 2) { who.forEach(freeElf); return false } play = { kind: 'man', c, who, t: 0, phase: 0, man: null } }
    else {          // a snowball fight, up to three a side
      const want = Math.min(6, P.length - P.length % 2);
      for (let i = 0; i < want; i++) { const x = c[0] + FIGHT[i][0], y = c[1] + FIGHT[i][1], e = P[i]; if (sendElfK(ctx, e, x, y, i % 2 ? Math.PI : 0, 2.1)) { e.side = i % 2; who.push(e) } }
      if (!who.some(e => e.side === 0) || !who.some(e => e.side === 1)) { who.forEach(freeElf); return false }
      play = { kind: 'fight', c, who, t: 0, phase: 0, next: 0, len: rnd(24, 36) } }
    env.shoo(c[0], c[1], 6.5); return true;
  }
  function end() { if (play) { play.who.forEach(e => { e.pose2 = null; e.fs = null; e.duckAt = 0; freeElf(e) }); play = null } next = T + rnd(420, 700) / Math.max(.2, env.rate()) }
  function step(dt) {
    for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; b.t += dt; if (b.t >= b.dur) { balls.splice(i, 1); const hit = !b.over && b.to && b.to.busy && b.to.fs !== 'duck' && Math.hypot(b.to.x - b.x1, b.to.y - b.y1) < .5; if (hit) { b.to.fs = 'flinch'; b.to.ft = .75; b.to.pose2 = 'flinch' } puffs.push({ x: b.x1, y: b.y1, z: hit ? .8 : .05, t: 0 }) } }
    for (let i = puffs.length - 1; i >= 0; i--) { puffs[i].t += dt; if (puffs[i].t > .6) puffs.splice(i, 1) }
    if (built && !play && T - built.born > 200) { built.grow -= dt / 8; if (built.grow <= 0) { const L = env.props(), i = L.indexOf(built); if (i >= 0) L.splice(i, 1); built = null; env.block() } }          // after a few minutes it sinks back into the snow, so another can be built
    if (!play) { if (T > next && env.rate() > 0) { if (!start()) next = T + 20 } return }
    const p = play; p.t += dt; const there = p.who.filter(e => e.state === 'idle');
    if ((env.hold && env.hold()) || (p.phase === 0 && p.t > 50)) { end(); return }
    if (p.kind === 'man') {
      if (p.phase === 0) { if (there.length === p.who.length) { p.phase = 1; p.t = 0; p.man = { kind: 'prop', live: true, P: {}, draw: drawProp, k: 0, sc: 1.15, shw: .45, br: .6, grow: 0, x: p.c[0], y: p.c[1], tm: -1, tr: 0, tg: 0, tb: 0 }; p.man.born = T; env.props().push(p.man); built = p.man; env.block() } return }
      const gr = p.t < 7 ? .34 * p.t / 7 : p.t < 9 ? .34 : p.t < 15 ? .34 + .3 * (p.t - 9) / 6 : p.t < 17 ? .64 : p.t < 22 ? .64 + .36 * (p.t - 17) / 5 : 1; p.man.grow = gr;
      const busyNow = gr < 1; p.who.forEach((e, i) => { e.talk = busyNow && (Math.floor(p.t / 1.6) + i) % 2 === 0; e.wave = !busyNow && p.t < 27 });          // patting it into shape, then a cheer
      if (p.t > 27) end(); return }
    if (p.phase === 0) { if (there.length === p.who.length) { p.phase = 1; p.t = 0; for (const e of p.who) { e.fs = 'ready'; e.ft = rnd(0, 1.6); e.duckAt = 0 } } return }
    /* each elf on its own: bend and scoop, pack the snowball, wind up, throw, breathe, and round again. The one aimed at sees it coming and ducks about half the time; otherwise it is hit and rocks back. */
    for (const e of p.who) { e.ft -= dt;
      if (e.duckAt && T >= e.duckAt) { e.duckAt = 0; if (e.fs !== 'wind' && e.fs !== 'throw' && e.fs !== 'flinch') { e.fs = 'duck'; e.ft = .75 } }
      if (e.ft <= 0) {
        if (e.fs === 'duck' || e.fs === 'flinch') { e.fs = 'ready'; e.ft = rnd(.25, .7) }
        else if (p.t >= p.len) e.fs = 'ready';
        else if (e.fs === 'ready') { e.fs = 'scoop'; e.ft = rnd(.6, .85) }
        else if (e.fs === 'scoop') { e.fs = 'pack'; e.ft = rnd(.45, .65); e.aim = pick(p.who.filter(q => q.side !== e.side)); e.face = Math.atan2(e.aim.y - e.y, e.aim.x - e.x) }
        else if (e.fs === 'pack') { e.fs = 'wind'; e.ft = .34; e.face = e.h = Math.atan2(e.aim.y - e.y, e.aim.x - e.x) }
        else if (e.fs === 'wind') { e.fs = 'throw'; e.ft = .42; const to = e.aim, miss = R() < .35, dodge = !miss && R() < .5 && (to.fs === 'ready' || to.fs === 'scoop' || to.fs === 'pack'), dx = to.x - e.x, dy = to.y - e.y, dl = Math.hypot(dx, dy) || 1;
          const x1 = dodge ? to.x + dx / dl * 1.6 : to.x + (miss ? rnd(-1.1, 1.1) : rnd(-.2, .2)), y1 = dodge ? to.y + dy / dl * 1.6 : to.y + (miss ? rnd(-.9, .9) : rnd(-.2, .2)), d = Math.hypot(x1 - e.x, y1 - e.y), dur = d / 8.5;
          balls.push({ x0: e.x + dx / dl * .3, y0: e.y + dy / dl * .3, x1, y1, t: 0, dur, to, over: dodge }); if (dodge) to.duckAt = T + Math.max(0, dur * dl / d - .32) }
        else { e.fs = 'ready'; e.ft = rnd(.6, 2.0) } }
      e.pose2 = e.fs === 'ready' ? null : e.fs }
    if (p.t > p.len + 1.2) { p.who.forEach(e => { e.wave = true; e.pose2 = null; e.fs = 'ready'; e.ft = 9 }); if (p.t > p.len + 3.4) end() }
  }
  function draw(n) {
    if (!balls.length && !puffs.length) return; const o = {}, sh = lerp(255, 205, n) | 0;
    for (const b of balls) { if (b.t < 0) continue; const u = b.t / b.dur, x = lerp(b.x0, b.x1, u), y = lerp(b.y0, b.y1, u), z = lerp(1.15, b.over ? .5 : .75, u) + (b.over ? 1.7 : 1.3) * 4 * u * (1 - u) * Math.min(1, b.dur);
      ctx.proj(x, y, 0, o); g.fillStyle = 'rgba(0,6,24,.18)'; g.beginPath(); g.ellipse(o.x, o.y, o.s * .12, o.s * .05, 0, 0, TAU); g.fill();
      ctx.proj(x, y, z, o); if (A.bits && A.bits.width > 17 * BS) bitDraw(17, o.x, o.y, Math.max(o.s * 1.15, 22), u * 5, n, 1, false, .35); else { g.fillStyle = 'rgb(' + sh + ',' + Math.min(255, sh + 4) + ',255)'; g.beginPath(); g.arc(o.x, o.y, Math.max(2, o.s * .115), 0, TAU); g.fill() } }
    for (const q of puffs) { const u = q.t / .6; ctx.proj(q.x, q.y, q.z + .3 * u, o); const r = o.s * (.2 + .75 * u); g.globalAlpha = .85 * (1 - u); g.drawImage(flake, o.x - r, o.y - r, 2 * r, 2 * r) }
    g.globalAlpha = 1;
  }
  return { start, step, draw, end, reset(first) { play = null; balls.length = 0; puffs.length = 0; built = null; next = T + first }, clear() { if (play) { play.who.forEach(freeElf); play = null } balls.length = 0; puffs.length = 0 },
    near: (x, y, r) => !!play && Math.hypot(play.c[0] - x, play.c[1] - y) < r, get now() { return play }, get arenas() { arenas(); return AR }, balls, soon() { next = T }, due: () => T > next, stop: end };
}
/* A line of elves carrying parcels in from the edge and setting them down, then a wave and off again. env: { ctx, list(), plan(), drop(e) } */
function Parade(env) {
  let on = null;
  function launch(e) {
    const q = e.q, o = q.ex.out; e.q = null; e.x = o[o.length - 1][0]; e.y = o[o.length - 1][1]; const p = []; for (let i = o.length - 2; i >= 0; i--) p.push(o[i]); p.push(q.ex.gate);
    const r = env.ctx.route(q.ex.gate[0], q.ex.gate[1], q.to[0], q.to[1]); if (!r) { e.kill = true; e.state = 'gone'; e.t = 1e9; return } for (const w of r) p.push(w);
    e.h = Math.atan2(p[0][1] - e.y, p[0][0] - e.x); e.face = Math.atan2(q.to[3] - q.to[1], q.to[2] - q.to[0]); e.dur = 1e4; e.sp = e.v * .6; go(e, p);
  }
  function start() {
    if (on) return false; const s = env.plan(); if (!s || !s.to.length) return false; const who = [], L = env.list();
    s.to.forEach((to, i) => { const e = newElf(i, env.ctx); e.o = i % 3; e.carry = true; e.temp = true; e.busy = true; e.state = 'gone'; e.t = .2 + i * 1.45; e.v = 1.2; e.q = { ex: s.from, to }; e.to = to; e.launch = launch; who.push(e); L.push(e) });
    on = { who, t: 0, phase: 0, back: s.back || s.from }; snd.jingle(4, .03); return true;
  }
  function step(dt) {
    if (!on) return; const p = on, L = env.list(); p.t += dt; if (env.tick) env.tick(p, dt);
    if (p.phase === 0) { if (p.who.every(e => e.kill || (!e.q && e.state === 'idle')) || p.t > 80) { p.phase = 1; p.t = 0 } return }
    if (p.phase === 1) { p.who.forEach((e, i) => { if (e.carry && !e.q && p.t > .8 + i * .7) { e.carry = false; if (env.pose === 'scoop' && mvOK()) { e.mv = { k: 'bend', f: 0, t0: T }; e.liftT = T + 2; e.dropT = T + .86; e.dropI = i } else { e.pose2 = env.pose || 'lift'; e.liftT = T + 1.25; env.drop && env.drop(e, i) } }
        else { if (e.mv && e.mv.k === 'bend') e.mv.f = (T - e.mv.t0) / 1.9 * 11; if (e.dropT && T > e.dropT) { e.dropT = 0; env.drop && env.drop(e, e.dropI) } if (e.liftT && T > e.liftT) { e.liftT = 0; e.pose2 = null; e.mv = null; e.wave = true } } });          /* the recorded move: holding it, bending, hands to the snow (the parcel is set down there), standing up empty-handed */          // arms up and forward as the parcel goes, held there until it has landed, then a wave
      if (p.t > .8 + p.who.length * .7 + 3.2) { p.phase = 2; p.t = 0; for (const e of p.who) { e.wave = false; e.carry = false; e.mv = null; if (e.dropT) { e.dropT = 0; env.drop && env.drop(e, e.dropI) } const ex = p.back, r = !e.kill && !e.q && e.state === 'idle' ? env.ctx.route(e.x, e.y, ex.gate[0], ex.gate[1]) : null; if (r) { for (const w of ex.out) r.push(w); e.leaving = true; go(e, r) } else e.kill = true } } return }
    for (let i = p.who.length - 1; i >= 0; i--) { const e = p.who[i]; if (e.kill || e.state === 'gone' || p.t > 90) { const k = L.indexOf(e); if (k >= 0) L.splice(k, 1); p.who.splice(i, 1) } }
    if (!p.who.length) on = null;
  }
  return { start, step, clear() { on = null }, get now() { return on } };
}
/* A few elves gather somewhere and stay a while (carol singers, a chat round the fire). env: { ctx, list(), spots(), len, begin(), finish() } */
function Gather(env) {
  let on = null;
  function start() {
    if (on) return false; const sp = env.spots(); if (!sp) return false; const P = spare(env.list()); if (P.length < 3) return false;
    const m = sp[sp.length >> 1]; P.sort((a, b) => Math.hypot(a.x - m[0], a.y - m[1]) - Math.hypot(b.x - m[0], b.y - m[1])); const who = [];
    for (let i = 0; i < sp.length && i < P.length; i++) if (sendElfK(env.ctx, P[i], sp[i][0], sp[i][1], sp[i][2], 1.7)) who.push(P[i]);
    if (who.length < 3) { who.forEach(freeElf); return false } on = { who, t: 0, phase: 0 }; return true;
  }
  function stop() { if (!on) return; const p = on; on = null; p.who.forEach(freeElf); if (p.phase > 0 && env.finish) env.finish() }
  function step(dt) {
    if (!on) return; const p = on; p.t += dt;
    if (p.phase === 0) { if (p.who.every(e => e.state === 'idle')) { p.phase = 1; p.t = 0; p.who.forEach(e => { e.talk = true }); env.begin && env.begin() } else if (p.t > 45) stop(); return }
    if (p.t > env.len) { if (p.phase === 1) { p.phase = 2; p.who.forEach(e => { e.talk = false; e.wave = true }) } if (p.t > env.len + 2.6) stop() }
  }
  return { start, step, stop, clear() { if (on && on.phase > 0 && env.finish) env.finish(); on = null }, get now() { return on }, there: () => on && on.phase === 1 ? on.who : null };
}
/* One of the happenings starts every so often, and never the same one twice running. evs: [name, weight, start()] */
/* Quiet happenings (light, weather, a bell) never come twice running, and something big to watch (reindeer, elves at work, the train) comes at least every 45 seconds or so.
   The moment the picture comes on, or the camera changes, one of the big ones starts straight away: nobody should tap and then wait. */
const QUIET = new Set(['chime', 'stars', 'aurora', 'gust', 'lanterns', 'wave', 'rainbow', 'shimmer', 'bells', 'fountain', 'comet', 'fireworks']); let WELC = Math.floor(R() * 4);
/* What this screen has already shown. A happening counts as seen only if it started within 15 minutes of the last touch or "Tap to connect" on this screen,
   so a display left running all day does not use them up with nobody watching. Anything not yet seen here plays first when the picture comes on: a day that was missed, or a piece added since the last visit. */
const SEEN = (() => { try { return JSON.parse(localStorage.getItem('np_seen') || '{}') || {} } catch (e) { return {} } })(); let seenSave = 0;
const watching = () => Date.now() - lastInput < 15 * 60 * 1000;
function markSeen(k) { if (SEEN[k] || !watching()) return; SEEN[k] = 1; clearTimeout(seenSave); seenSave = setTimeout(() => { try { localStorage.setItem('np_seen', JSON.stringify(SEEN)) } catch (e) {} }, 600) }
function Director(evs, gap, id) {
  let next = 1e9, lastBig = 0, quiet = false, lastStart = -1e9; const MINGAP = 12, recent = [], log = [], last = {}, unseen = e => !SEEN[id + ':' + e[0]], open_ = e => e[3] === undefined || XD >= e[3];
  const note = k => { const e_ = evs.find(q => q[0] === k); camCue(id, k, !!(e_ && e_[3] !== undefined)); last[k] = T; log.push([k, Math.round(T)]); if (log.length > 60) log.shift(); if (QUIET.has(k)) quiet = true; else { quiet = false; lastBig = T; lastStart = T } markSeen(id + ':' + k) };
  /* staggered: two big happenings never start within MINGAP seconds of each other, whoever asks for them (the rotation, the welcome, today's new happening); only lights in the sky may overlap */
  function soon(k) { if (T - lastStart < MINGAP) { after(lastStart + MINGAP - T + .2, () => soon(k)); return } const e = evs.find(q => q[0] === k); if (e && !open_(e)) return; let ok = false; try { ok = !!(e && e[2]()) } catch (er) {} if (ok) { note(k); next = Math.max(next, T + MINGAP + rnd(0, 4)) } }
  return { soon, reset(first) { next = T + first; lastBig = T; lastStart = -1e9; quiet = false; recent.length = 0; for (const k in last) delete last[k] }, log,
    step() { if (T < next) return; const tight = T - lastStart < MINGAP; let c = evs.filter(e => !recent.includes(e[0]) && (e[3] === undefined || XD >= e[3]) && T - (last[e[0]] || -1e9) > 180);          // an entry with a day joins in from that day on, and comes up most on the day itself
      if (quiet || T - lastBig > 40) { const cb = c.filter(e => !QUIET.has(e[0])); if (cb.length) c = cb }
      if (tight) { c = c.filter(e => QUIET.has(e[0])); if (!c.length) { next = lastStart + MINGAP; return } }
      const un = c.filter(unseen), rest = c.filter(e => !unseen(e));          /* not yet seen on this screen comes first, a missed day's happening before the rest; if none of those can start just now, the others still get their turn */
      for (const [pool, first] of [[un, true], [rest, false]]) for (let k = 0; k < 7 && pool.length; k++) { const wt = e => e[1] * (e[3] === XD ? 1.7 : 1) * (first && e[3] !== undefined ? 2 : 1); let tot = 0; for (const e of pool) tot += wt(e); let r = R() * tot, i = 0; while (i < pool.length - 1 && (r -= wt(pool[i])) > 0) i++; const e = pool.splice(i, 1)[0]; let ok = false; try { ok = e[2]() } catch (er) {}
        if (ok) { recent.push(e[0]); note(e[0]); if (recent.length > Math.min(4, evs.length - 2)) recent.shift(); next = T + (QUIET.has(e[0]) ? rnd(7, 11) : rnd(gap[0], gap[1])) / (STORY.pace * (XD === 24 ? 1.35 : 1)); return } }
      next = T + 4 },
    now(k) { const e = evs.find(q => q[0] === k); if (!e) return false; const ok = !!e[2](); if (ok) note(k); return ok }, ran: (k, s_) => T - (last[k] === undefined ? -1e9 : last[k]) < s_, all: () => evs.map(e => e[0]), unseen: () => evs.filter(e => unseen(e) && open_(e)).map(e => e[0]),
    /* the opening: the listed happenings run one after another, MINGAP apart, so there is something going on from the first second. A happening that cannot start just now is skipped.
       After the first two, anything this screen has not seen yet takes over. */
    script(keys, every) { const go = i => { if (i >= keys.length || (i >= 2 && evs.some(e => unseen(e) && open_(e)))) { next = Math.min(next, T + 1); return } if (T - lastStart < MINGAP) { after(lastStart + MINGAP - T + .2, () => go(i)); return }
        const k = keys[i], e = evs.find(q => q[0] === k); let ok = false; try { ok = !!(e && open_(e) && e[2]()) } catch (er) {}
        if (ok) { recent.push(k); if (recent.length > Math.min(4, evs.length - 2)) recent.shift(); note(k); next = Math.max(next, T + every + rnd(3, 6)); after(every, () => go(i + 1)) } else go(i + 1) }; next = Math.max(next, T + every); go(0) },
    welcome(keys, hold) { const n = WELC++; for (let j = 0; j < keys.length; j++) { const k = keys[(n + j) % keys.length], e = evs.find(q => q[0] === k); let ok = false; try { ok = !!(e && e[2]()) } catch (er) {} if (ok) { recent.push(k); note(k); next = hold ? T + hold : evs.some(e => unseen(e) && open_(e)) ? T + rnd(12, 16) : Math.max(next, T + rnd(12, 16)); return k } } if (hold) next = Math.max(next, T + hold); return null } };          /* `hold`: today's new happening is about to be shown, so the rotation waits for it */
}
/* ---- the town's own happenings ---- */
const clearAt = (x, y, r) => !tprops.some(p => Math.hypot(p.x - x, p.y - y) < r + p.br) && !visitors.some(d => d.state !== 'gone' && Math.hypot(d.x - x, d.y - y) < r + 2.5) && !(santa && Math.hypot(santa.x - x, santa.y - y) < r + 3);
const santaDue = () => !!santa || (santaAt < 1e8 && santaAt - T < 16);          // in the square, or about to walk in
const tplay = Play({ ctx: C1, K: K1, list: () => elves, props: () => tprops, block: () => K1.block(tprops.map(q => [q.x, q.y, q.br])), zones: [[19.5, 32, -6, 3.5], [-25, -15.5, -6.8, 1.5]], free: clearAt, rate: () => STORY.town.play, hold: santaDue,
  shoo(x, y, r) { for (const d of visitors) if ((d.state === 'idle' || d.state === 'walk') && !d.leaving && Math.hypot(d.x - x, d.y - y) < r) chooseVisitor(d) } });
const tparade = Parade({ ctx: C1, list: () => elves,
  plan() { const to = SLEIGH_SPOTS.map(p => [p[0], p[1], SL.x, SL.y]); for (const [lx, ly] of [[-2.3, -2.3], [2.1, -2.5], [-3.3, -1.7], [3.1, -2.0]]) { const q = slPoint(lx, ly); if (!to.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < .7)) to.push([q[0], q[1], SL.x, SL.y]) } return { from: EXITS[R() < .5 ? 0 : 1], to } },
  drop(e, i) { loadParcel(e, i) } });
/* the market stalls: steam drifts from the open ones all the time; now and then a few elves queue at one, are handed a hot drink each, and stand sipping it */
const STALLS = [166, 140, 40, 14].map(az => { const a = az * Math.PI / 180, q = []; for (const r of [12.3, 11.3, 10.3]) { const x = CX + r * Math.cos(a + (r < 12 ? .06 : 0)), y = CY + r * Math.sin(a + (r < 12 ? .06 : 0)); if (isWalk(x, y)) q.push([x, y, a]) } return { a, q, hot: [CX + 12.95 * Math.cos(a), CY + 12.95 * Math.sin(a), 1.3] } }).filter(s_ => s_.q.length >= 2);
/* beside each chalet stand a small fir in a tub and a stack of crates: nobody walks through those */
const STALLB = []; [14, 40, 66, 114, 140, 166].forEach((az, i) => { const a = az * Math.PI / 180, cx = CX + 14.4 * Math.cos(a), cy = CY + 14.4 * Math.sin(a), rz = a - Math.PI / 2, c = Math.cos(rz), s_ = Math.sin(rz), side = i % 2 ? -1 : 1;
  for (const [lx, ly] of [[side * 2.0, -.9], [-side * 1.95, -.6]]) STALLB.push([cx + lx * c - ly * s_, cy + lx * s_ + ly * c, .6]) });
let mkt = null, mktK = Math.floor(R() * 4);
function market() {
  if (mkt || !STALLS.length || SQC()) return false; const P = spare(elves); if (P.length < 2) return false;
  for (let k = 0; k < STALLS.length; k++) { const st = STALLS[(mktK + k) % STALLS.length]; if (st.q.some(q => !clearAt(q[0], q[1], 1.2) || tplay.near(q[0], q[1], 5))) continue;
    P.sort((a, b) => Math.hypot(a.x - st.q[0][0], a.y - st.q[0][1]) - Math.hypot(b.x - st.q[0][0], b.y - st.q[0][1])); const who = [];
    for (let i = 0; i < st.q.length && i < P.length; i++) if (sendElfK(C1, P[i], st.q[who.length][0], st.q[who.length][1], st.q[who.length][2], 1.5)) who.push(P[i]);
    if (who.length < 2) { who.forEach(freeElf); continue } mktK = (mktK + k + 1) % STALLS.length; mkt = { st, who, t: 0, phase: 0, served: 0 }; return true }
  return false;
}
function endMarket() { if (!mkt) return; for (const e of mkt.who) { e.cup = 0; freeElf(e) } mkt = null }
function stepMarket(dt) {
  if (!mkt) return; const m = mkt; m.t += dt; if (m.who.some(e => e.kill || !elves.includes(e))) return endMarket();
  if (m.phase === 0) { if (m.who.every(e => e.state === 'idle')) { m.phase = 1; m.t = 0 } else if (m.t > 45) endMarket(); return }
  if (m.served < m.who.length && m.t > 1.2 + m.served * 2.4) { const e = m.who[m.served++]; e.cup = 1; e.talk = true; snd.chime(PENT[3 + m.served], 0, .5, .035); m.puff = 1 }
  if (m.t > 1.2 + m.who.length * 2.4 + 11) endMarket();
}
function drawMarket(n, dt) {
  const o = {}, im = n > .5 ? puffN : puffD;
  if (tier < 2 && !SQC()) for (const st of STALLS) { const busy = mkt && mkt.st === st && mkt.phase === 1; if (R() < (busy ? .55 : .16) || (busy && mkt.puff)) { C1.proj(st.hot[0], st.hot[1], st.hot[2], o); const k = busy && mkt.puff ? 7 : 1; if (busy) mkt.puff = 0;
      for (let j = 0; j < k; j++) steam.push([o.x + rnd(-5, 5), o.y + rnd(-2, 2), rnd(-5, 5) + wind * 12, rnd(-26, -14), 0, rnd(1.4, 2.4), o.s * rnd(.2, .34), 1]) } }
  if (mkt && mkt.phase === 1) for (const e of mkt.who) { if (!e.cup || !e.P.s || e.vz > .6) continue; const s = e.P.s, x = e.P.x + s * .16, y = e.P.y - s * .5, w = Math.max(2.4, s * .12);          // a mug in the hand and a wisp of steam off it
    bitDraw(BITK.mug, x, y, s * 1.7, 0, n, 1, false, .344);
    if (R() < .25) steam.push([x, y - w, rnd(-3, 3) + wind * 8, rnd(-16, -9), 0, rnd(.7, 1.2), s * rnd(.07, .11), 1]) }
  g.globalAlpha = 1;
}
/* ---------- elves decorate the houses round the square: a ladder goes up, one elf climbs it and hangs a garland swag by swag, then its lights come on.
   A different house each time. What is hung stays up, on this device, for the rest of December. ---------- */
const HSE = [[[-19.792, 17.976, 3.3], [-14.474, 24.826, 3.3], [-16.153, 20.64]], [[-12.247, 26.61, 3.3], [-4.239, 29.588, 3.3], [-7.811, 26.936]], [[9.846, 27.521, 3.3], [16.586, 22.279, 3.3], [12.455, 23.921]],
  [[18.406, 20.264, 3.3], [21.603, 12.025, 3.3], [18.848, 15.696]], [[-21.956, 6.29, 3.3], [-20.483, 15.508, 3.3], [-19.995, 10.703]], [[22.011, 9.476, 3.3], [20.735, .534, 3.3], [20.146, 5.18]]];          // the fronts that face the camera best come first
let HSD = null, hdo = null, hdLast = -1, hdNext = 0, hdNear = -1;          // hdNear: until this moment the two elves start a few steps from the house (the stream has only just opened, so nobody saw where they stood)
function hdInit() {
  if (HSD) return; let saved = {}; try { const d = now(); if (d.getMonth() === 11) saved = JSON.parse(localStorage.getItem('np_deco') || '{}') || {}; else localStorage.removeItem('np_deco') } catch (e) { saved = {} }
  HSD = HSE.map(([tl, tr, door], i) => {
    const mx = (tl[0] + tr[0]) / 2, my = (tl[1] + tr[1]) / 2, len = Math.hypot(tr[0] - tl[0], tr[1] - tl[1]), tx = (tr[0] - tl[0]) / len, ty = (tr[1] - tl[1]) / len; let nx = door[0] - mx, ny = door[1] - my; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
    const ns = Math.max(4, Math.round(len / 1.15)), W = (u, o) => [tl[0] + tx * len * u + nx * o, tl[1] + ty * len * u + ny * o], rows = [];
    for (const [z, sag, off] of [[tl[2] + 2.9, .46, 0], [tl[2] + 2.9, .92, .5]]) { const sw = [], a = {}, b = {}, m = {};          // both strands hang from the band under the top floor, above the shop awnings: a short swag first, a deeper one with coloured lights the second time
      for (let k = 0; k + off + 1 <= ns; k++) { const p0 = W((k + off) / ns, .16), p1 = W((k + off + 1) / ns, .16), pm = W((k + off + .5) / ns, .2); if (!seenAt(C1, p0[0], p0[1], z) || !seenAt(C1, p1[0], p1[1], z) || !seenAt(C1, pm[0], pm[1], z - sag)) continue;
        proj(p0[0], p0[1], z, a); proj(p1[0], p1[1], z, b); proj(pm[0], pm[1], z - sag, m); const cx = 2 * m.x - (a.x + b.x) / 2, cy = 2 * m.y - (a.y + b.y) / 2, L = [];
        for (const t of [.14, .38, .62, .86]) L.push([(1 - t) * (1 - t) * a.x + 2 * t * (1 - t) * cx + t * t * b.x, (1 - t) * (1 - t) * a.y + 2 * t * (1 - t) * cy + t * t * b.y + 1.5]);
        const dd = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x), sc = dd / (1.15 * BPM), ca = Math.cos(ang), sa = Math.sin(ang), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; L.length = 0;          // the bulbs sit along the rendered swag: same curve, same turn, same scale
        for (const t of [.14, .38, .62, .86]) { const lx = (t - .5) * dd, lz = sag * 4 * t * (1 - t) * BPM * sc + 1.6; L.push([mx + lx * ca - lz * sa, my + lx * sa + lz * ca]) }
        sw.push({ u: (k + off + .5) / ns, x0: a.x, y0: a.y, cx, cy, x1: b.x, y1: b.y, L, s: m.s, mx, my, ang, sc }) }
      rows.push({ z, sw, c: null, key: '', lt: { P: {}, tm: -1, tr: 0, tg: 0, tb: 0 } }) }
    const max = rows[0].sw.length < 3 ? 0 : rows[1].sw.length < 3 ? 1 : 2;
    return { i, len, tx, ty, nx, ny, W, rows, max, lv: clamp(+saved[i] || 0, 0, max), flash: -1e9 } });
}
const hdSave = () => { try { const o = {}; for (const h of HSD) if (h.lv) o[h.i] = h.lv; localStorage.setItem('np_deco', JSON.stringify(o)) } catch (e) {} };
function houseDeco() {
  if (hdo || T < hdNext) return false; hdInit(); const P = spare(elves); if (P.length < 2) return false;
  const order = HSD.filter(h => h.max > 0 && h.i !== hdLast).sort((a, b) => Math.min(a.lv, a.max) / a.max - Math.min(b.lv, b.max) / b.max || a.lv - b.lv || a.i - b.i);
  for (const h of order) { const row = Math.min(h.lv, h.max - 1), R_ = h.rows[row]; let u0 = R_.sw[R_.sw.length >> 1].u;
    for (const u of [u0, .5, .32, .68, .2, .8]) { const f = h.W(u, 1.4); if (seenAt(C1, f[0], f[1], .7) && clearAt(f[0], f[1], 1)) { u0 = u; break } }
    const f = h.W(u0, 1.35), f2 = h.W(u0 + (u0 < .5 ? 1 : -1) * 1.0 / h.len, 1.5), face = Math.atan2(-h.ny, -h.nx);
    P.sort((a, b) => Math.hypot(a.x - f[0], a.y - f[1]) - Math.hypot(b.x - f[0], b.y - f[1])); const A = P[0], B = P[1];
    if (T < hdNear) [[A, f, 0], [B, f2, 1]].forEach(([e, to, du]) => { if (Math.hypot(e.x - to[0], e.y - to[1]) < 5) return;          // a short clear walk to the wall: from a spot the camera sees if there is one, else from just behind a roof
      for (const [o, d, any] of (du ? [[5.8, .9], [5.8, -.9], [5.2, 1.9], [5.2, -1.9], [4.4, 2.6], [4.4, -2.6], [6.4, 0], [3.8, 1.5], [3.8, -1.5]] : [[4.8, 0], [4.2, 1.4], [4.2, -1.4], [3.4, 0], [3.2, 2.2], [3.2, -2.2], [2.6, 0]]).flatMap(c => [[c[0], c[1], 0]]).concat(du ? [[5.8, .9, 1], [5.8, -.9, 1], [4.4, 2.6, 1], [4.4, -2.6, 1], [3.8, 1.5, 1], [3.8, -1.5, 1]] : [[4.8, 0, 1], [4.2, 1.4, 1], [4.2, -1.4, 1]])) {
        const s_ = h.W(u0 + d / h.len, o); if ((du && Math.hypot(s_[0] - A.x, s_[1] - A.y) < .9) || (!any && !seenAt(C1, s_[0], s_[1], .7)) || !clearAt(s_[0], s_[1], .6)) continue; const p = C1.route(s_[0], s_[1], to[0], to[1]); if (!p) continue;
        let L = 0, px = s_[0], py = s_[1]; for (const w of p) { L += Math.hypot(w[0] - px, w[1] - py); px = w[0]; py = w[1] } if (L > 7.5) continue;
        if (e.spot) { e.spot.busy = false; e.spot = null } e.x = s_[0]; e.y = s_[1]; e.state = 'idle'; e.path = null; e.pi = 0; e.h = face; break } });
    if (!sendElfK(C1, A, f[0], f[1], face, 1.6)) continue; if (!sendElfK(C1, B, f2[0], f2[1], face, 1.6)) { freeElf(A); continue }
    hdo = { h, row, u0, A, B, t: 0, phase: 0, D: 0, n: 0, lit: 0, touch: h.lv >= h.max, lad: 0 }; hdLast = h.i; return true }
  return false;
}
function endDeco(done) { if (!hdo) return; const q = hdo; hdo = null; q.A.pose2 = null; q.A.mv = null; q.A.nodep = false; hdNext = T + rnd(400, 560) / clamp(STORY.pace || 1, .5, 2); q.A.lift = 0; if (q.foot) { q.A.x = q.foot[0]; q.A.y = q.foot[1] } freeElf(q.A); freeElf(q.B); if (done && !q.touch) { q.h.lv = Math.max(q.h.lv, q.row + 1); hdSave() } }
function stepDeco(dt) {
  if (!hdo) return; const q = hdo, h = q.h, A = q.A, B = q.B, z = h.rows[q.row].z; q.t += dt;
  if (A.kill || B.kill || !elves.includes(A) || !elves.includes(B)) return endDeco(false);
  const climb = c => { const top = h.W(q.u0, .18), cm = (z - 1.3) / (z + .3) * c; A.x = lerp(q.foot[0], top[0], cm); A.y = lerp(q.foot[1], top[1], cm); A.lift = cm * (z + .3); A.mv = { k: 'climb', f: A.lift / CLIMB_RISE * 12 }; A.nodep = A.lift > .2 };          /* on the ladder the elf is in front of whatever the ladder is in front of: a balcony or an awning must not cut into it */          /* each step up the ladder is tied to the height gained, so the feet stay on their rungs; coming down plays it backwards */
  if (q.phase === 0) { if (A.state === 'idle' && B.state === 'idle') { q.phase = 1; q.t = 0; q.foot = [A.x, A.y]; snd.chime(392, 0, .2, .03) } else if (q.t > 50) endDeco(false); return }
  if (q.phase === 1) { q.lad = smooth(q.t / .8); if (q.t > .8) { q.phase = 2; q.t = 0; B.talk = true } return }
  const fastC = !mvOK();          /* until the recorded climb has arrived the elf goes up as before */
  if (q.phase === 2) { const dur = fastC ? 1.2 + z * .22 : Math.max(.3, z - 1.3) / .55; climb(fastC ? smooth(q.t / dur) : clamp(q.t / dur, 0, 1)); if (q.t > dur) { q.phase = 3; q.t = 0; A.pose2 = 'lift'; A.mv = { k: 'hang', f: 0 } } return }
  if (q.phase === 3) { A.mv = { k: 'hang', f: q.t / 1.9 * 12 };
    if (q.touch) { if (q.t < .1) h.flash = T; if (q.t > 3.2) { q.phase = 4; q.t = 0 } return }
    q.D += dt * 1.35; const sw = h.rows[q.row].sw, nn = sw.filter(s_ => Math.abs(s_.u - q.u0) * h.len < q.D).length; if (nn > q.n) { q.n = nn; snd.chime(PENT[nn % 7], 0, .25, .022) }
    if (nn >= sw.length && q.t > 2) { q.phase = 4; q.t = 0 } return }
  if (q.phase === 4) { const dur = fastC ? 1.1 + z * .18 : Math.max(.3, z - 1.3) / .65; A.pose2 = null; climb(1 - (fastC ? smooth(q.t / dur) : clamp(q.t / dur, 0, 1))); if (q.t > dur) { A.lift = 0; A.mv = null; A.nodep = false; A.x = q.foot[0]; A.y = q.foot[1]; q.phase = 5; q.t = 0 } return }
  if (q.phase === 5) { q.lad = 1 - smooth(q.t / .6); if (q.t > .7) { q.phase = 6; q.t = 0; A.wave = B.wave = true; B.talk = false; if (!q.touch) snd.jingle(4, .03); else h.flash = T } return }
  q.lit = clamp(q.t / 1.7, 0, 1); if (!q.touch && q.t < 1.8 && R() < dt * 16) { const sw = h.rows[q.row].sw, s_ = sw[Math.min(sw.length - 1, Math.floor(q.lit * sw.length))]; tsparks.push([s_.cx + rnd(-6, 6), s_.cy + rnd(-4, 4), rnd(-18, 18), rnd(-26, -4), 0, rnd(.6, 1.2), R() < .5 ? 2 : 0]) }
  if (q.t > 4.6) endDeco(true);
}
const HDC = [[255, 236, 176], [255, 92, 80], [255, 206, 84], [96, 220, 120], [110, 170, 255]];
function hdLayer(h, r, mask, n) {          // one strand of garland on one house front: its rendered swags put in place once, lit by the light on that wall, and kept until something changes
  const R_ = h.rows[r], sw = R_.sw, key = mask + '|' + Math.round(n * 14); if (R_.key === key) return R_;
  if (!R_.c) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const s_ of sw) { x0 = Math.min(x0, s_.x0, s_.x1); x1 = Math.max(x1, s_.x0, s_.x1); y0 = Math.min(y0, s_.y0, s_.y1); y1 = Math.max(y1, s_.y0, s_.y1) } R_.bx = Math.floor(x0) - 14; R_.by = Math.floor(y0) - 14; R_.c = mk(Math.ceil(x1 - x0) + 28, Math.ceil(y1 - y0) + 60); R_.x = R_.c.getContext('2d') }
  const x_ = R_.x; x_.setTransform(1, 0, 0, 1, 0, 0); x_.clearRect(0, 0, R_.c.width, R_.c.height);
  sw.forEach((s_, k) => { if (!(mask & (1 << k))) return; x_.setTransform(1, 0, 0, 1, 0, 0); x_.translate(s_.mx - R_.bx, s_.my - R_.by); x_.rotate(s_.ang); x_.scale(s_.sc, s_.sc); x_.drawImage(A.bits, (BITK.swag + r) * BS, 0, BS, BS, -BS / 2, -BS * .225, BS, BS) });
  x_.setTransform(1, 0, 0, 1, 0, 0); bitTint(x_, R_.c.width, R_.c.height, sw[sw.length >> 1].mx, sw[sw.length >> 1].my, n, R_.lt); R_.key = key; return R_;
}
function drawHouseDeco(n, t) {
  if (!HSD) { if (ready && C1.DEP) hdInit(); else return } if (!A.bits) return; const q = hdo;
  for (const h of HSD) for (let r = 0; r < h.max; r++) {
    const cur = q && q.h === h && q.row === r && !q.touch, done = h.lv > r; if (!done && !(cur && q.phase >= 3)) continue; const sw = h.rows[r].sw, show = s_ => done || q.phase > 3 || Math.abs(s_.u - q.u0) * h.len < q.D, w = Math.max(2, sw[0].s * .16);
    let mask = 0; sw.forEach((s_, k) => { if (show(s_)) mask |= 1 << k }); const R_ = hdLayer(h, r, mask, n); g.globalAlpha = 1; g.drawImage(R_.c, R_.bx, R_.by);
    const fl = clamp(1 - (T - h.flash) / 3, 0, 1); let k = 0;          // the lights: on once the garland is finished, sweeping on the first time, chasing when the elves come back to check them
    for (const s_ of sw) { const lit = done ? 1 : cur && q.phase === 6 ? clamp(q.lit * sw.length - sw.indexOf(s_), 0, 1) : 0; if (lit <= 0) { k += 4; continue }
      for (const L of s_.L) { const c = HDC[r ? 1 + (k % 4) : 0], tw = .72 + .28 * Math.sin(t * 2.3 + k * 1.7) + fl * .6 * Math.sin(t * 9 - k * .8); k++; g.globalAlpha = clamp(lit * tw * (.55 + .45 * n), 0, 1); g.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; g.beginPath(); g.arc(L[0], L[1], Math.max(1.2, w * .42), 0, TAU); g.fill();
        if (n > .3 && tier < 1) { const rr = w * 2.6; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .34 * lit * tw * n; g.drawImage(warm, L[0] - rr, L[1] - rr, 2 * rr, 2 * rr); g.globalCompositeOperation = 'source-over' } } }
  }
  g.globalAlpha = 1;
  if (q && q.lad > 0 && q.foot && A.ladder) { const h = q.h, z = h.rows[q.row].z, a = {}, b = {}, top = h.W(q.u0, .18); proj(q.foot[0] - h.nx * .25, q.foot[1] - h.ny * .25, groundZ(q.foot[0], q.foot[1]), a); proj(top[0], top[1], z + .3, b); if (a.s > 0) {          // the ladder: a rendered one, stood on the snow and leant up to the band, drawn only as far as it has been raised
      const LW = A.ladder.width, LH = A.ladder.height, base = LH * .97, full = (z + .3) * 48, len = full * q.lad, sc = Math.hypot(b.x - a.x, b.y - a.y) / full;
      ladX.clearRect(0, 0, 64, 352); ladX.drawImage(A.ladder, 0, 0); bitTint(ladX, 64, 352, a.x, a.y, n);
      g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(b.x - a.x, -(b.y - a.y))); g.scale(sc * 1.25, sc); g.drawImage(ladC, 0, base - len, LW, len + LH - base, -LW / 2, -len, LW, len + LH - base); g.restore() } }
}
function carolSpots() {          // a row of five facing the camera, on clear ground in front of the square where nothing stands in the way
  const ok = (x, y) => isWalk(x, y) && seenAt(C1, x, y, .1) && seenAt(C1, x, y, 1.3);
  for (let k = 0; k < 60; k++) { const c = pick(CELLS), x = wx(c), y = wy(c); if (y > -3.6 || y < -8.2 || Math.abs(x) < 4.5 || Math.abs(x) > 24 || !clearAt(x, y, 3.2) || tplay.near(x, y, 8)) continue;
    const sp = []; for (let i = 0; i < 5; i++) { const px = x + (i - 2) * 1.05, py = y + (i % 2 ? 0 : .32); if (!ok(px, py)) break; sp.push([px, py, Math.atan2(CAMY - py, CAMX - px)]) } if (sp.length === 5) return sp }
  return null;
}
const louder = v => { try { snd.c && snd.mg.gain.setTargetAtTime(v, snd.c.currentTime, .8) } catch (e) {} };
const carol = Gather({ ctx: C1, list: () => elves, spots: carolSpots, len: 19, begin() { louder(1.7) }, finish() { louder(1) } });
let chimeT = -1, trainV = .3, expressT = 0; const csparks = [], steam = [];
function clockChime() { if (chimeT >= 0 || !NP.clocks.length) return false; chimeT = 0; for (let i = 0; i < 4; i++) { snd.chime(392, i * 1.5, 3.2, .06); snd.chime(587.33, i * 1.5 + .75, 2.4, .03) } return true }
function trainExpress() { if (expressT > 0 || !cars.length) return false; expressT = 10; for (const w of [0, 1.0]) { snd.chime(880, w, .8, .04); snd.chime(1108.73, w, .8, .032) } return true }
function drawTownFx(n, dt) {
  const o = {};
  /* steam from the little engine, more of it on a fast lap */
  const en = cars[0]; if (en && en.P.s && tier < 2 && R() < (expressT > 0 ? .95 : .4)) { C1.proj(en.x, en.y, 1.25, o); const px = Math.round(o.x), py = Math.round(o.y); if (px > 0 && px < BW && py >= DY0 && py < BH && (!DEP || DEP[(py - DY0) * BW + px] >= (o.d - .8) / 1500 * 65535)) steam.push([o.x, o.y, rnd(-6, 6) + wind * 14, rnd(-30, -16), 0, rnd(.9, 1.6), o.s * rnd(.16, .26)]) }
  drawMarket(n, dt); const im = n > .5 ? puffN : puffD;
  for (let j = steam.length - 1; j >= 0; j--) { const p = steam[j]; p[4] += dt; if (p[4] > p[5]) { steam.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; const u = p[4] / p[5], r = p[6] * (1 + 2.6 * u); g.globalAlpha = (p[7] ? .62 : .5) * (1 - u) * Math.min(1, u * 9); g.drawImage(p[7] ? puffD : im, p[0] - r, p[1] - r, 2 * r, 2 * r) }
  stepParcels(dt, n);
  g.globalAlpha = 1; g.globalCompositeOperation = 'lighter';
  /* candle light on the carol singers */
  if (tparade.now && n > .3) for (const e of tparade.now.who) { if (e.state === 'gone' || !e.P.s) continue; const r = e.P.s * .55; g.globalAlpha = .3 * Math.min(1, n * 1.3); g.drawImage(warm, e.P.x - r, e.P.y - e.P.s * .7 - r, 2 * r, 2 * r) }          // each one in the parade carries a lantern
  const cs = carol.there() || sqchoir.there(); if (cs && n > .3) for (const e of cs) { if (!e.P.s) continue; const r = e.P.s * .62; g.globalAlpha = (.3 + .08 * Math.sin(T * 7 + e.seed * 5)) * Math.min(1, n * 1.3); g.drawImage(warm, e.P.x - r, e.P.y - e.P.s * .7 - r, 2 * r, 2 * r) }
  /* the clock tower strikes: the face warms a little with each bell, and nothing else (no rings of light, no sparks) */
  if (chimeT >= 0) { const c = NP.clocks[0], ox = c[0][0], oy = c[0][1], ul = Math.hypot(c[2][0] - ox, c[2][1] - oy), ph = (chimeT % 1.5) / 1.5,
    gl = chimeT < 6 ? .35 + .65 * Math.pow(1 - ph, 2) : Math.max(0, 1 - (chimeT - 6) / 2.2) * .35, r = ul * 6.4; g.globalAlpha = .34 * gl * Math.min(1, .35 + n); g.drawImage(warm, ox - r, oy - r, 2 * r, 2 * r) }
  for (let j = csparks.length - 1; j >= 0; j--) { const p = csparks[j]; p[4] += dt; if (p[4] > p[5]) { csparks.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; p[3] += 26 * dt; const a = 1 - p[4] / p[5]; g.globalAlpha = a * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 5, p[1] - 5, 10, 10) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
const teamFly = () => { if (skyEv.some(e => e.k === 'deer')) return false; deerFly(); return true };
/* ---------- Advent, the other half: a new kind of happening for every day from the 7th to the 24th. Each joins the rotation on its day (and comes up most that day). ---------- */
/* one thing each morning that looks different in the picture and stays (the list grows as each is built; a day with no entry here has only its happening) */
const BIGDAY = { 13: 'the snow fort at the reindeer stables is finished', 14: 'the snow fort is lit up with coloured lamps, ice lanterns and a gold star', 15: 'the sleigh in the square is dressed with garlands, red bows and coloured lamps', 16: 'a tree boat is out on the stream, carrying a tall lit Christmas tree', 17: 'two snow statues stand in front of the snow fort: a reindeer and a bear',
  18: 'an arch of lights with a gold star stands over the sleigh, and it has its brass bells', 22: 'the square is cleared for Christmas, and the sleigh has lamps and lanterns: nearly ready', 24: 'the sleigh, full to the top, stands ready on the runway at the reindeer stables, and the square sings round the tree',
  19: 'lights are strung over the bridge: an arch with a gold star, lanterns, and lamps from end to end', 20: 'the reindeer have a Christmas tree of their own in the paddock, hung with carrots and apples', 21: 'the square is cleared for Christmas and the big sleigh is parked by the tree',
  23: 'the sleigh is piled high, and a lane of lanterns shows where the reindeer will stand', 25: 'Merry Christmas! The sleigh is home and empty, and two elves in red have a wave for you' };
const DAILY = { 7: ['lanterns', 'glowing lanterns float up into the sky'], 8: ['sled', 'a reindeer pulls the delivery sled through'], 9: ['owl', 'a snowy owl flies in and lands on a roof'], 10: ['run', 'a skaters\' train on the ice, and the herd goes for a gallop'],
  11: ['balloon', 'the gift balloon is out for a float'], 12: ['deerline', 'reindeer walk through in a line'], 13: ['fountain', 'sparkle fountains over the hills'], 14: ['ring', 'the elves dance in a ring'], 15: ['hares', 'snow hares hop across the snow'],
  16: ['bells', 'the bell ringers are practising'], 17: ['wave', 'the lights ripple in waves'], 18: ['rainbow', 'the northern lights turn every colour'], 19: ['comet', 'a comet with a long sparkling tail'], 20: ['lantwalk', 'a long lantern walk winds through'],
  21: ['parade', 'the elves start loading the sleigh'], 22: ['treehome', 'the elves pull a fresh tree home on a sled'], 23: ['shimmer', 'every light shimmers together'], 24: ['eve', 'the whole team gets ready for tonight'] };
let rbT = 0, waveT = -1, shimT = 0, shimE = 0; const fly = [], fsp = [];          // things drifting in front of the picture, and their sparkles
const ang = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
function stepDaily(dt) {
  if (rbT > 0) { rbT = Math.max(0, rbT - dt); auroraBoost.rainbow = Math.sin(Math.PI * (1 - rbT / 20)) } else auroraBoost.rainbow = 0;
  if (waveT >= 0) { waveT += dt; if (waveT > 9) waveT = -1 }
  if (shimT > 0) shimT = Math.max(0, shimT - dt); shimE = shimT > 0 ? Math.min(.5, Math.sin(Math.PI * (1 - shimT / 13)) * .8) : 0;          /* Dec 24: the lights' flashing toned down by about half (Krosbie: 'it's a lot') */
}
const rainbowNow = () => { if (rbT > 0) return false; rbT = 20; snd.arp(); return true };
const waveNow = () => { if (waveT >= 0) return false; waveT = 0; for (let i = 0; i < 3; i++) snd.chime(PENT[3 + i * 2], i * 2.6, 2.2, .04); return true };
const shimmerNow = () => { if (shimT > 0) return false; shimT = 13; snd.arp(); after(6, () => snd.arp()); return true };
/* ---- in the sky, behind the hills: sparkle fountains, a comet, the sleigh on a test flight ---- */
function fountainNow() { if (skyEv.some(e => e.k === 'fount')) return false; const n = 5 + Math.floor(R() * 3); for (let i = 0; i < n; i++) after(i * rnd(.9, 1.5), () => { skyEv.push({ k: 'fount', t: 0, life: 4.6, x: rnd(180, BW - 180), y0: 330, y1: rnd(60, 190), col: 1 + Math.floor(R() * 5), parts: null }); snd.chime(PENT[2 + Math.floor(R() * 6)], 1.15, 1.4, .028) }); return true }
function cometNow() { if (skyEv.some(e => e.k === 'comet')) return false; const d = R() < .5 ? 1 : -1; skyEv.push({ k: 'comet', t: 0, life: 12, d, x0: d > 0 ? 120 : BW - 120, x1: d > 0 ? BW - 200 : 200, y0: rnd(50, 90), y1: rnd(170, 230), sp: [] }); snd.chime(PENT[9], 0, 4, .03); return true }
/* The sleigh's test flight (from Dec 21): the town's own sleigh, dressed as it stands that day, behind three pairs of reindeer, an elf at the reins. Every picture is rendered from the 3D models
   (flyteam.webp: 8 pictures of the gallop, seen from below as the village sees it); the page dims it to the night sky and adds only light: the glow of its lamps, its star, a trail of sparkle. */
let flyCv = null, flyLd = null, flyTry = 0;
function flyLoad() { if (A.flyteam || flyLd) return; flyLd = loadImg('flyteam' + SFX + '.webp?f=2&').then(im => { A.flyteam = im }).catch(() => { flyLd = null }) }
function flyDraw(e, u, n) {
  const W = A.flyteam, fw = W.width / 8, fh = W.height, cl = clamp(u, 0, 1), len = fw / fh > 3.2 ? 621 : 480, k = len / fw, x = e.dir > 0 ? lerp(-len * .6, BW + len * .6, u) : lerp(BW + len * .6, -len * .6, u), y = e.y + 45 - 85 * Math.sin(Math.PI * cl) + 3 * Math.sin(e.t * 1.4), rot = -.15 * Math.cos(Math.PI * cl), cr = Math.cos(rot), sr = Math.sin(rot), i0 = Math.floor(e.t * 9) % 8;
  if (!flyCv) flyCv = mk(Math.ceil(fw), fh); const c = flyCv.getContext('2d'); c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.drawImage(W, i0 * fw, 0, fw, fh, 0, 0, Math.ceil(fw), fh);
  if (n > .02) { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = .6 * n; c.fillStyle = 'rgb(8,14,40)'; c.fillRect(0, 0, Math.ceil(fw), fh) } c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  g.save(); g.translate(x, y); g.scale(e.dir * k, k); g.rotate(rot); g.globalAlpha = 1; g.drawImage(flyCv, -fw / 2, -fh * .8); g.restore();
  const at = (px, py) => [x + e.dir * k * (px * cr - py * sr), y + k * (px * sr + py * cr)];          // a point of the picture (pixels from its anchor) on the screen
  if (n > .1) { g.globalCompositeOperation = 'lighter'; const m = at(-170, -85); g.globalAlpha = .26 * n; g.drawImage(warm, m[0] - 75, m[1] - 55, 150, 110);
    for (let j = 0; j < 9; j++) { const q = at(-238 + j * 18, -82), tw = .55 + .45 * Math.sin(e.t * (3 + j * .4) + j * 1.9); g.globalAlpha = n * tw * .85; g.drawImage(glint[1 + (j % 5)], q[0] - 5, q[1] - 5, 10, 10) }
    const st = at(-250, -176), rs = 11 + 1.5 * Math.sin(e.t * 2.6); g.globalAlpha = .7 * n; g.drawImage(glint[6], st[0] - rs, st[1] - rs, 2 * rs, 2 * rs); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 }
  if (R() < .95) { const q = at(-272, -6); e.sp.push([q[0], q[1], rnd(-12, 12) - e.dir * 26, rnd(4, 30), 0, rnd(.8, 1.7), R() < .5 ? 2 : 0]) }
}
function sleighNow() { if (SLF) return false; if (!A.flyteam && flyTry < 3) { flyTry++; flyLoad(); return false } if (skyEv.some(e => e.k === 'sleigh' || e.k === 'deer')) return false; skyEv.push({ k: 'sleigh', t: 0, life: 19, dir: R() < .5 ? 1 : -1, y: rnd(215, 250), sp: [] }); snd.jingle(9, .04); return true }
/* ---- fireworks beyond the hills: shells climb from behind the skyline, open into big flowers of sparks high over the village, and for a moment each one lights the snow in its own colour.
   Three kinds: a round flower, a ring round a small flower, and a gold willow whose sparks hang and fall. All of it is light, so it lives in the sky behind the picture and the hills hide its foot. ---- */
const FWC = [[1, 2, 6], [2, 6, 0], [3, 0, 6], [4, 0, 6], [5, 4, 6], [1, 6, 2], [3, 4, 0], [4, 5, 6], [2, 1, 0]], FWL = GC.map(([r, gg, b]) => blob(r, gg, b, .25)), FWS = GC.map(([r, gg, b]) => `rgb(${r},${gg},${b})`), fwFlash = [], fwE = []; let fwShow = 0, fwOnce = false, SESS = 0;          // colours of one shell: most sparks, the rest, the heart
function fwShell(x, y1, kind, big, delay, far) { after(delay, () => { (far ? skyEv : fwE).push({ k: 'fw', t: 0, up: far ? rnd(1.05, 1.4) : rnd(1.25, 1.6), life: 8.5, x, x0: x + rnd(-50, 50) * (far ? 1 : 3), y0: far ? 350 : BH + 30, y1, kind, big, far, cs: kind === 2 ? [2, 6, 2] : pick(FWC), parts: null, L: kind === 2 ? rnd(4.4, 5.2) : rnd(2.7, 3.4), crk: kind === 0 && R() < .35 }); snd.chime(rnd(170, 230), 0, .45, .01) }) }
/* a show: big shells that climb from below the view and open right over the village, small far ones beyond the hills between them, and a finale across the whole picture */
function fireworksNow() {          /* one show each time the page is opened, soon after it connects: not again while it stays on, so it stays special */
  if (fwOnce || T < fwShow || nightAt(now()) < .8 || (XD >= 21 && XD < 24)) return false;          /* Dec 21 to 23: the fireworks wait for Christmas Eve */ fwOnce = true; const st = cur === 1, ya = st ? 38 : 58, yb = st ? 100 : 150, bg = st ? .82 : 1, n = 11 + Math.floor(R() * 4), kind = () => R() < .22 ? 2 : R() < .3 ? 1 : 0, near = (x, d, b) => fwShell(x, rnd(150, 400), kind(), b || rnd(1.35, 1.85), d, false); let t = .2, lastX = -1e9;
  for (let i = 0; i < n; i++) { if (i % 3 === 2) { fwShell(rnd(170, BW - 170), rnd(ya, yb), kind(), bg * rnd(.8, 1.1), t, true); if (R() < .5) fwShell(rnd(170, BW - 170), rnd(ya, yb), 0, bg * rnd(.7, .95), t + rnd(.2, .6), true) } else { let x = rnd(260, BW - 260); if (Math.abs(x - lastX) < 420) x = x < BW / 2 ? x + 620 : x - 620; lastX = x; near(x, t) } t += rnd(1.5, 2.6) }
  t += 1.4; for (let i = 0; i < 5; i++) near(260 + (BW - 520) * (i + .5) / 5 + rnd(-60, 60), t + i * .38, rnd(1.6, 1.95)); for (let i = 0; i < 4; i++) fwShell(240 + (BW - 480) * (i + .5) / 4, rnd(ya, yb), i % 2 ? 2 : 0, bg * 1.1, t + .2 + i * .42, true);
  fwShow = T + t + 16; return true }
function fwDraw(e, dt) {
  g.globalCompositeOperation = 'lighter'; const C = e.cs, lo = tier > 1;
  if (e.t < e.up) { const q = e.t / e.up; for (let k = 0; k < 10; k++) { const qq = Math.max(0, q - k * .013), xx = lerp(e.x0, e.x, qq) + Math.sin(e.t * 24 + k) * 1.3, yy = lerp(e.y0, e.y1, 1 - (1 - qq) * (1 - qq)), r = 4.5 - k * .3; g.globalAlpha = (1 - k / 10) * .8; g.drawImage(glint[2], xx - r, yy - r, 2 * r, 2 * r) } }
  else { const tt = e.t - e.up, B = e.big;
    if (!e.parts) { e.parts = []; const add = (cnt, sp, col, ring) => { const tilt = rnd(.3, .75), rot = R() * TAU; for (let k = 0; k < cnt; k++) { let vx, vy; if (ring) { const a = k / cnt * TAU, cx = Math.cos(a), cy = Math.sin(a) * tilt; vx = cx * Math.cos(rot) - cy * Math.sin(rot); vy = cx * Math.sin(rot) + cy * Math.cos(rot) } else { const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z); vx = r * Math.cos(a); vy = r * Math.sin(a) } const v = sp * (ring ? 1 : rnd(.9, 1.06)); e.parts.push([vx * v, vy * v, R() * TAU, col(k), rnd(.82, 1)]) } }, m = lo ? .5 : 1;
      if (e.kind === 2) add(Math.round(96 * m), 300 * B, () => 2, false); else if (e.kind === 1) { add(Math.round(64 * m), 420 * B, () => C[0], true); add(Math.round(54 * m), 200 * B, () => C[1], false) } else { add(Math.round(120 * m), 410 * B, k => k % 4 ? C[0] : C[1], false); add(Math.round(30 * m), 150 * B, () => C[2], false) }
      fwFlash.push([e.x, e.y1, C[0], 0, e.far ? B * .6 : B]); snd.chime(rnd(64, 92), 0, .8, .05); snd.chime(PENT[3 + Math.floor(R() * 7)], .12, 1.3, .014) }
    if (tt < .35) { const a = 1 - tt / .35, r = 230 * B * (.5 + tt * 2); g.globalAlpha = a; g.drawImage(starGlow, e.x - r, e.y1 - r, 2 * r, 2 * r) }
    const wil = e.kind === 2, kd = wil ? 1.25 : 1.9, gv = wil ? 30 : 13, L = e.L, back = wil ? .34 : .16, hz = Math.max(0, 1 - tt / (L * .8));
    if (hz > 0 && !lo) { const r = (wil ? 250 : 300) * B * Math.min(1, .35 + tt * 1.6); g.globalAlpha = .3 * hz; g.drawImage(FWL[C[0]], e.x - r, e.y1 - r + gv * tt * tt * .5, 2 * r, 2 * r) }          // the coloured haze the sparks light up around themselves
    g.lineCap = 'round';
    for (const p of e.parts) { const life = L * p[4]; if (tt > life) continue; const fade = 1 - tt / life, crk = e.crk && fade < .45, tw = crk ? (Math.sin(tt * 46 + p[2] * 9) > .1 ? 1.4 : .1) : .78 + .22 * Math.sin(tt * 15 + p[2]);
      const dk = (1 - Math.exp(-tt * kd)) / kd, x = e.x + p[0] * dk, y = e.y1 + p[1] * dk + gv * tt * tt, tb = Math.max(0, tt - back * (.4 + .6 * fade)), db = (1 - Math.exp(-tb * kd)) / kd, xb = e.x + p[0] * db, yb = e.y1 + p[1] * db + gv * tb * tb, a = Math.min(1, Math.pow(fade, wil ? .5 : .7) * tw), col = crk ? 6 : p[3];
      if (!lo) { g.globalAlpha = a * .75; g.strokeStyle = FWS[col]; g.lineWidth = (wil ? 2 : 2.6) * (.6 + .4 * fade); g.beginPath(); g.moveTo(xb, yb); g.lineTo(x, y); g.stroke() }
      const r = (wil ? 7 : 9.5) * (.55 + .45 * fade) * (.8 + .25 * B); g.globalAlpha = a; g.drawImage(glint[col], x - r, y - r, 2 * r, 2 * r) } }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
/* each shell's light falls on the whole scene for a moment: a flash, then a soft glow while the sparks hang */
function drawFwLight(dt) {
  for (let i = fwE.length - 1; i >= 0; i--) { const e = fwE[i]; e.t += dt; if (e.t > e.life) { fwE.splice(i, 1); continue } fwDraw(e, dt) }
  if (!fwFlash.length) return; g.globalCompositeOperation = 'lighter';
  for (let i = fwFlash.length - 1; i >= 0; i--) { const f = fwFlash[i]; f[3] += dt; if (f[3] > 2.8) { fwFlash.splice(i, 1); continue } const a = f[4] * (.2 * Math.exp(-f[3] * 3.2) + .06 * (1 - f[3] / 2.8)); g.globalAlpha = Math.min(.34, a); g.drawImage(FWL[f[2]], f[0] - 1500, f[1] - 900, 3000, 2600) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
function skyX(e, n, dt) {
  const u = e.t / e.life;
  if (e.k === 'fw') { fwDraw(e, dt); return }
  if (e.k === 'fount') {
    g.globalCompositeOperation = 'lighter';
    if (e.t < 1.15) { const q = e.t / 1.15, y = lerp(e.y0, e.y1, 1 - (1 - q) * (1 - q)); for (let k = 0; k < 7; k++) { g.globalAlpha = (1 - k / 7) * .8; g.drawImage(glint[2], e.x - 4 + Math.sin(e.t * 20 + k) * 1.5, y + k * 7 - 4, 8, 8) } }
    else { if (!e.parts) { e.parts = []; for (let k = 0; k < 70; k++) { const a = R() * TAU, v = rnd(30, 150) * (R() < .3 ? .5 : 1); e.parts.push([Math.cos(a) * v, Math.sin(a) * v - 20, R() * TAU, R() < .25 ? 0 : e.col]) } }
      const tt = e.t - 1.15, fade = clamp(1 - tt / 3.3, 0, 1); for (const p of e.parts) { const dk = 1 - Math.exp(-tt * 1.6), x = e.x + p[0] * dk / 1.6, y = e.y1 + p[1] * dk / 1.6 + 16 * tt * tt; g.globalAlpha = fade * (.55 + .45 * Math.sin(tt * 14 + p[2])); const r = 3.5 + 3 * fade; g.drawImage(glint[p[3]], x - r, y - r, 2 * r, 2 * r) }
      if (tt < .25) { g.globalAlpha = (1 - tt / .25) * .7; g.drawImage(starGlow, e.x - 90, e.y1 - 90, 180, 180) } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return }
  if (e.k === 'comet') {
    const q = smooth(u), x = lerp(e.x0, e.x1, q), y = lerp(e.y0, e.y1, q) - 46 * Math.sin(Math.PI * q), a = Math.sin(Math.PI * clamp(u * 1.15, 0, 1)); g.globalCompositeOperation = 'lighter';
    for (let k = 1; k < 46; k++) { const qq = smooth(clamp(u - k * .0045, 0, 1)), tx = lerp(e.x0, e.x1, qq), ty = lerp(e.y0, e.y1, qq) - 46 * Math.sin(Math.PI * qq) + k * .25, r = 12 * (1 - k / 46) + 2; g.globalAlpha = a * .5 * (1 - k / 46); g.drawImage(glint[k % 9 ? 0 : 4], tx - r, ty - r, 2 * r, 2 * r) }
    g.globalAlpha = a; g.drawImage(starGlow, x - 46, y - 46, 92, 92); g.drawImage(glint[0], x - 12, y - 12, 24, 24);
    if (R() < .8) e.sp.push([x - e.d * rnd(6, 40), y + rnd(-6, 6), -e.d * rnd(4, 26), rnd(4, 26), 0, rnd(.8, 1.8), R() < .5 ? 0 : 4]);
    for (let j = e.sp.length - 1; j >= 0; j--) { const p = e.sp[j]; p[4] += dt; if (p[4] > p[5]) { e.sp.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; g.globalAlpha = a * (1 - p[4] / p[5]) * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 4, p[1] - 4, 8, 8) }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return }
  /* the sleigh: four pairs of reindeer and the empty sleigh behind them, with a soft glow so the shapes read against the dark */
  if (A.flyteam) flyDraw(e, u, n); else {
  const im = n > .5 ? deerN : deerD, pos = k => { const uu = u - k * .024, x = e.dir > 0 ? lerp(-260, BW + 260, uu) : lerp(BW + 260, -260, uu), cl = clamp(uu, 0, 1); return [x, e.y - 120 * Math.sin(Math.PI * cl) + 4 * Math.sin(e.t * 5 + k), -.2 * Math.cos(Math.PI * cl)] };
  const mid = pos(5); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .16 + .2 * n; g.drawImage(warm, mid[0] - 290, mid[1] - 100, 580, 200); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  for (let k = 0; k < 8; k++) { const p = pos(k >> 1 << 1), fr = (Math.floor(e.t * 5 + k * .5) & 1), oy = k & 1 ? 7 : -5, ox = k & 1 ? 6 : 0; g.save(); g.translate(p[0] + ox * e.dir, p[1] + oy); g.scale(e.dir * (k & 1 ? .95 : .86), k & 1 ? .95 : .86); g.rotate(p[2]); g.globalAlpha = k & 1 ? 1 : .8; g.drawImage(im[fr], -26, -20, 52, 40); g.restore() }
  const sp = pos(9.6); g.save(); g.translate(sp[0], sp[1] + 6); g.scale(e.dir * 1.35, 1.35); g.rotate(sp[2]); g.globalAlpha = 1; g.fillStyle = g.strokeStyle = n > .5 ? '#0c1630' : '#5b2a24'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-30, -4); g.quadraticCurveTo(-34, -24, -22, -26); g.lineTo(-14, -12); g.lineTo(16, -12); g.quadraticCurveTo(30, -14, 34, -26); g.quadraticCurveTo(36, -6, 24, 6); g.lineTo(-24, 6); g.closePath(); g.fill();
  g.beginPath(); g.arc(-12, -17, 9, 0, TAU); g.fill();          // the sack
  g.lineWidth = 2.4; g.beginPath(); g.moveTo(-30, 13); g.lineTo(26, 13); g.quadraticCurveTo(40, 12, 40, 2); g.stroke(); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-16, 6); g.lineTo(-18, 13); g.moveTo(14, 6); g.lineTo(16, 13); g.stroke();
  g.restore(); const hp = pos(6); g.strokeStyle = n > .5 ? 'rgba(12,22,48,.8)' : 'rgba(91,42,36,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(sp[0] + e.dir * 44, sp[1] - 4); g.lineTo(hp[0] - e.dir * 14, hp[1] + 2); g.stroke();
  if (R() < .95) e.sp.push([sp[0] - e.dir * 28, sp[1] + 14, rnd(-12, 12) - e.dir * 26, rnd(4, 30), 0, rnd(.8, 1.7), R() < .5 ? 2 : 0]); }
  g.globalCompositeOperation = 'lighter'; for (let j = e.sp.length - 1; j >= 0; j--) { const p = e.sp[j]; p[4] += dt; if (p[4] > p[5]) { e.sp.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; g.globalAlpha = (1 - p[4] / p[5]) * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 5, p[1] - 5, 10, 10) } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
/* ---- in front of the picture: sky lanterns, a snowy owl, the gift balloon ---- */
function lanternsNow(c, spots) {          // a handful of paper lanterns let go far off among the trees on the hills; they drift up slowly and grow faint
  if (fly.some(f => f.k === 'lan') || !spots || !spots.length) return false; const o = {}, from = [pick(spots), pick(spots)], n = 9 + Math.floor(R() * 5);
  for (let i = 0; i < n; i++) after(i * rnd(1.1, 2.1), () => { const q = from[i % 2]; c.proj(q[0] + rnd(-5, 5), q[1] + rnd(-5, 5), q[2] + 2.5, o); if (o.x < 30 || o.x > BW - 30 || o.y < 120) return; fly.push({ k: 'lan', t: 0, life: rnd(36, 50), x: o.x, y: o.y, vx: rnd(-3, 3), vy: -rnd(8, 14), s: clamp(o.s * .55, 4.5, 8.5), ph: R() * TAU }) });
  return true }
/* The snowy owl keeps its distance: it comes in small over the hills, brakes, lands on a roof, sits a while turning its head, then lifts off and flies away.
   PERCH: a point on each roof it may use (the top edge above it is found from the depth picture). It is drawn about twice life size so it can be seen, like the seal. */
const PERCH = [[[1437, 590], [1164, 512], [712, 535], [1560, 600], [640, 430], [830, 520], [1700, 640], [400, 640]], [[720, 480], [345, 485], [1530, 575], [1150, 470]]], OWLK = 2.6, BSO = 288, BPMO = 180, perchC = [null, null];
function perches() {
  if (perchC[cur]) return perchC[cur]; const out = [], D = X.DEP, o = {}; if (!D) return out; X.proj(0, 0, 0, o); const F = o.s * o.d, at = (x, y) => D[(y - X.DY0) * BW + x] / 65535 * 1500;
  for (const [sx, sy] of PERCH[cur] || []) { const d0 = at(sx, sy); if (!(d0 > 5 && d0 < 400)) continue; let y = sy; while (y > X.DY0 + 2) { const d = at(sx, y - 1); if (d < d0 * .85 || d > d0 * 1.3) break; y-- } if (sy - y > 120) continue; out.push({ x: sx, y: y + 1, s: clamp(F / at(sx, y) * OWLK, 30, 44) }) }
  return perchC[cur] = out;
}
function owlNow() {
  if (fly.some(f => f.k === 'owl')) return false; const P = perches(); if (!P.length) return false; const p = pick(P), d = R() < .5 ? 1 : -1, x0 = d > 0 ? -70 : BW + 70, y0 = Math.min(rnd(150, 330), p.y - 110), d2 = R() < .7 ? d : -d;
  fly.push({ k: 'owl', t: 0, life: 1e9, d, d2, p, x0, y0, x1: d2 > 0 ? BW + 80 : -80, y1: Math.min(rnd(110, 280), p.y - 90), tin: Math.hypot(p.x - x0, p.y - y0) / rnd(150, 190), sit: rnd(14, 24), out: 0, wing: 0, head: 0, hn: 2.5, x: x0, y: y0 }); return true }
function balloonNow() { if (fly.some(f => f.k === 'bal')) return false; const d = R() < .5 ? 1 : -1; fly.push({ k: 'bal', t: 0, life: 38, d, y0: rnd(170, 250), sc: rnd(.9, 1.1) }); return true }
function drawFly(n, dt) {
  for (let i = fly.length - 1; i >= 0; i--) { const f = fly[i]; f.t += dt; if (f.t > f.life) { fly.splice(i, 1); continue } const u = f.t / f.life;
    if (f.k === 'lan') { f.x += (f.vx + wind * 7 + 2.5 * Math.sin(f.t * .6 + f.ph)) * dt; f.y += f.vy * dt * (1 - .35 * u); const s = f.s * (1 - .45 * u), a = Math.min(1, f.t * .7) * clamp((1 - u) * 3, 0, 1) * (.75 + .25 * n);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (.34 + .06 * Math.sin(f.t * 3.1 + f.ph)) * (.45 + .55 * n); g.drawImage(warm, f.x - s * 2.2, f.y - s * 2.2, s * 4.4, s * 4.4);
      g.globalCompositeOperation = 'source-over'; bit2Draw(BITK2.lant, f.x, f.y, 2.56 * s, .1 * Math.sin(f.t * .7 + f.ph), n, a, false, .33, 0); continue }
    if (f.k === 'owl') {
      const p = f.p, k = p.s / 40, FL = 1.0, UP = .8, ax = p.x - f.d * 78 * k, ay = p.y - 50 * k, bez = (a, b, c, v) => (1 - v) * (1 - v) * a + 2 * v * (1 - v) * b + v * v * c; let cell = 0, x, y, sc, flip, rot = 0, perched = false;
      if (f.t < f.tin) { const v = 1 - Math.pow(1 - f.t / f.tin, 1.35), glide = v > .34 && v < .62; x = bez(f.x0, lerp(f.x0, ax, .55), ax, v); y = bez(f.y0, Math.min(f.y0, ay) - 70, ay, v); sc = p.s * lerp(.42, 1, v);          // the way in: steady wing beats with one long glide in the middle
        f.wing += dt * (glide ? 0 : 2.3) * 12; if (glide) f.wing += ((Math.round(f.wing / 12) * 12) - f.wing) * Math.min(1, dt * 3); cell = ((Math.floor(f.wing) % 12) + 12) % 12; y -= 2.2 * k * Math.sin(f.wing / 12 * TAU); flip = f.d < 0; rot = .05 * Math.sin(f.t * 1.1) * f.d }
      else if (f.t < f.tin + FL) { const v = smooth((f.t - f.tin) / FL); x = lerp(ax, p.x, v); y = lerp(ay, p.y, v * v) - 12 * k * Math.sin(Math.PI * v) * (1 - v); sc = p.s; cell = v < .55 ? 12 : 13; flip = f.d < 0 }          // braking: body tipped up, legs out, down onto the roof
      else if (f.t < f.tin + FL + f.sit) { perched = true; x = p.x; y = p.y; sc = p.s; f.hn -= dt; if (f.hn <= 0) { f.hn = rnd(1.8, 4.2); f.head = (f.head + 1 + Math.floor(R() * 2)) % 3 } cell = 14 + f.head; flip = false }          // sitting: the head turns one way, then the other
      else { if (!f.out) { f.out = f.t; f.wing = 0 } const w = f.t - f.out, tout = Math.hypot(f.x1 - p.x, f.y1 - p.y) / 175 + UP;
        if (w < UP) { const v = w / UP; x = p.x + f.d2 * 30 * k * v * v; y = p.y - 44 * k * smooth(v); sc = p.s; cell = v < .3 ? 13 : 12; flip = f.d2 < 0 }          // a push off the roof, wings up
        else { const v = Math.pow((w - UP) / (tout - UP), 1.25), sx = p.x + f.d2 * 30 * k, sy = p.y - 44 * k; x = bez(sx, lerp(sx, f.x1, .4), f.x1, v); y = bez(sy, Math.min(sy, f.y1) - 60, f.y1, v); sc = p.s * lerp(1, .4, v); f.wing += dt * 2.7 * 12; cell = Math.floor(f.wing) % 12; y -= 2.2 * k * Math.sin(f.wing / 12 * TAU); flip = f.d2 < 0; if (w >= tout) f.t = f.life + 1 } }
      f.x = x; f.y = y; f.per = perched; f.sc = sc; if (perched) { g.globalAlpha = .28 * (1 - .4 * n); g.fillStyle = '#0a1830'; g.beginPath(); g.ellipse(x + sc * .05, y, sc * .2, sc * .06, 0, 0, TAU); g.fill(); g.globalAlpha = 1 }
      bitAny(A.owl, BSO, BPMO, cell, x, y, sc, rot, n, 1, flip, perched ? .6 : .39, perched ? -1 : .22 * n); continue }
    /* the balloon: striped, with a parcel swinging underneath, and it sheds a few sparkles */
    const x = f.d > 0 ? lerp(-110, BW + 110, u) : lerp(BW + 110, -110, u), y = f.y0 - 34 * Math.sin(Math.PI * u) + 7 * Math.sin(f.t * .8), s = f.sc, sw = .07 * Math.sin(f.t * 1.4), dim = lerp(1, .62, n);
    bit2Draw(BITK2.bal, x, y, BPM2 * s * .73, sw * .4, n, 1, false, .3, .36 * n);
    { const a1 = sw * .4, px = x - Math.sin(a1) * 107 * s, py = y + Math.cos(a1) * 107 * s, a2 = sw * 2.4, qx = px - Math.sin(a2) * 17 * s, qy = py + Math.cos(a2) * 17 * s;          // the parcel swings on its cord under the basket
      g.strokeStyle = 'rgba(60,40,30,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); bitAny(A.bits, BS, BPM, BITK.parcel, qx, qy + 5 * s, BPM * s * .27, a2, n, 1, false, .35, .36 * n) }
    g.save();
    g.restore(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .35 * n; g.drawImage(warm, x - 26 * s, y + 30 * s, 52 * s, 44 * s); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (R() < .25) fsp.push([x + rnd(-6, 6), y + 92 * s, rnd(-8, 8), rnd(14, 40), 0, rnd(.9, 1.9), R() < .5 ? 2 : 0]) }
  if (fsp.length) { g.globalCompositeOperation = 'lighter'; for (let j = fsp.length - 1; j >= 0; j--) { const p = fsp[j]; p[4] += dt; if (p[4] > p[5]) { fsp.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; g.globalAlpha = (1 - p[4] / p[5]) * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 4, p[1] - 4, 8, 8) } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
}
/* the ripple of light: every bulb brightens as a ring spreading from (ox, oy) passes over it */
function drawWave(lists, ox, oy) {
  if (waveT < 0) return; g.globalCompositeOperation = 'lighter'; const st = tier > 1 ? 2 : 1;
  for (const [L, cnt] of lists) for (let i = 0; i < cnt; i += st) { const b = L[i], d = Math.hypot(b[0] - ox, b[1] - oy), ph = d / 300 - waveT * .62, v = Math.sin(TAU * ph); if (v < .55) continue; const a = (v - .55) * 2.2, r = 3 + b[3] * 1.8 + 3 * a; g.globalAlpha = a * Math.min(1, (9 - waveT) * .8); g.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
/* ---- on the ground: a line of walkers that follow one path (a reindeer with the delivery sled, reindeer in a line behind an elf, a lantern walk), and snow hares ---- */
function Convoy(c) {
  const units = []; let s = 0, v = 1, L = null, PT = null, tot = 0, on = false;
  function at(q, o) { let k = 1; while (k < L.length - 1 && L[k] < q) k++; const a = PT[k - 1], b = PT[k], u = clamp((q - L[k - 1]) / Math.max(1e-6, L[k] - L[k - 1]), 0, 1); o.x = a[0] + (b[0] - a[0]) * u; o.y = a[1] + (b[1] - a[1]) * u; o.h = Math.atan2(b[1] - a[1], b[0] - a[0]) }
  function start(path, list, speed) {          // list: [type, how far behind the front, ...]
    if (on || !path || path.length < 2) return false; PT = path; L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); tot = L[L.length - 1]; s = 0; v = speed; units.length = 0; let back = 0;
    for (const [ty, off, extra] of list) { const u = ty === 'deer' ? { kind: 'deer', draw: drawDeer, v: extra === undefined ? Math.floor(R() * 4) : extra, sc: 1, state: 'walk', graze: false, look: 0, air: 0, fade: 1 } : ty === 'calf' ? { kind: 'deer', draw: drawDeer, v: 1, sc: .56, state: 'walk', graze: false, look: 0, air: 0, fade: 1 }
        : ty === 'sled' ? { kind: 'prop', draw: drawProp, k: 3, sc: .95, shw: .75, grow: 1 } : ty === 'treesled' ? { kind: 'prop', draw: drawProp, k: 20, sc: .95, shw: .75, grow: 1 } : { kind: 'elf', draw: drawElf, o: Math.floor(R() * 5), state: 'walk', carry: false, wave: false, talk: false, seed: R() * 9, lantern: extra === 'lantern' };
      Object.assign(u, { P: {}, off, on: false, x: 0, y: 0, h: 0, dist: R() * 3, tm: -1, tr: 0, tg: 0, tb: 0 }); units.push(u); back = Math.max(back, off) }
    tot = L[L.length - 1] + back; on = true; return true }
  function step(dt) { if (!on) return; s += v * dt; const o = {}; for (const u of units) { const q = s - u.off; if (q <= 0 || q >= L[L.length - 1]) { u.on = false; continue } at(q, o); u.x = o.x; u.y = o.y; u.h = u.on ? ang(u.h, o.h, Math.min(1, dt * 5)) : o.h; u.on = true; u.dist += v * dt } if (s > tot + .5) { on = false; units.length = 0 } }
  return { start, step, units, clear() { on = false; units.length = 0 }, get on() { return on }, glow(n) { if (n < .3) return; g.globalCompositeOperation = 'lighter'; for (const u of units) if (u.on && u.lantern && u.P.s) { const r = u.P.s * .6; g.globalAlpha = .34 * Math.min(1, n * 1.3); g.drawImage(warm, u.P.x - r, u.P.y - u.P.s * .7 - r, 2 * r, 2 * r) } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' } };
}
function drawHare(a, n) {
  const P = a.P, u = P.s * 1.5, hop = a.hop, li = lerp(250, 196, n) | 0, d = a.sd; if (a.hid) return;
  g.fillStyle = 'rgba(0,6,24,' + (.2 * (1 - hop * .5)).toFixed(2) + ')'; g.beginPath(); g.ellipse(P.x, P.y, u * .22, u * .06, 0, 0, TAU); g.fill();
  if (bit2Draw(BITK2.hare + (a.rest > 0 || hop < .02 ? 0 : (a.vz2 || 0) > 0 ? 1 : 2), P.x, P.y - u * .34 * hop, P.s * 1.15, a.rest > 0 ? 0 : -.3 * (a.vz2 || 0) * d, n, 1, d < 0, .6)) return;
  g.save(); g.translate(P.x, P.y - u * (.13 + .34 * hop)); g.scale(d, 1); g.rotate(-.35 * (a.vz2 || 0)); g.fillStyle = 'rgb(' + li + ',' + Math.min(255, li + 4) + ',' + Math.min(255, li + 12) + ')'; g.strokeStyle = 'rgba(96,112,146,.75)'; g.lineWidth = Math.max(.8, u * .02);
  g.beginPath(); g.ellipse(0, 0, u * .2, u * .115, -.15, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(u * .2, -u * .09, u * .075, 0, TAU); g.fill(); g.stroke();
  for (const e of [-.05, .03]) { g.beginPath(); g.ellipse(u * (.17 + e), -u * .2, u * .028, u * .09, -.3 + e * 4, 0, TAU); g.fill(); g.stroke() }
  g.beginPath(); g.arc(-u * .2, -u * .03, u * .045, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#20222c'; g.beginPath(); g.arc(u * .23, -u * .1, Math.max(.8, u * .014), 0, TAU); g.fill();
  if (hop > .15) { g.strokeStyle = 'rgba(190,200,220,.9)'; g.lineWidth = Math.max(1, u * .035); g.beginPath(); g.moveTo(-u * .12, u * .08); g.lineTo(-u * .26, u * .16); g.moveTo(u * .1, u * .08); g.lineTo(u * .2, u * .17); g.stroke() }
  g.restore();
}
function Hares(c, lines) {
  const hs = [];
  function start() { if (hs.length) return false; const ln = pick(lines), rev = R() < .5, pts = rev ? ln.slice().reverse() : ln, n = 2 + Math.floor(R() * 2); for (let i = 0; i < n; i++) hs.push({ kind: 'hare', P: {}, draw: drawHare, pts, k: 1, x: pts[0][0], y: pts[0][1] + rnd(-.6, .6), oy: rnd(-.8, .8), wait: i * rnd(.9, 1.6), ph: R(), hop: 0, rest: 0, sd: 1, hid: false }); return true }
  function step(dt) { const o = {}; for (let i = hs.length - 1; i >= 0; i--) { const h = hs[i]; if (h.wait > 0) { h.wait -= dt; h.hid = true; continue } const b = h.pts[h.k], dx = b[0] - h.x, dy = b[1] + h.oy - h.y, d = Math.hypot(dx, dy);
      if (h.rest > 0) { h.rest -= dt; h.hop = 0 } else { h.ph += dt / .42; if (h.ph >= 1) { h.ph -= 1; if (R() < .14) h.rest = rnd(.5, 1.6) } h.hop = Math.sin(Math.PI * h.ph); h.vz2 = Math.cos(Math.PI * h.ph); const st = 3.4 * dt; if (d <= st) { if (++h.k >= h.pts.length) { hs.splice(i, 1); continue } } else { h.x += dx / d * st; h.y += dy / d * st } }
      c.proj(h.x, h.y, 0, o); const o2 = {}; c.proj(h.x + dx / Math.max(d, .01), h.y + dy / Math.max(d, .01), 0, o2); h.sd = o2.x >= o.x ? 1 : -1; h.hid = !seenAt(c, h.x, h.y, .2) } }
  return { start, step, hs, clear() { hs.length = 0 } };
}
/* elves in a ring, all walking the same way round (round the big tree and its rink, or round the stable yard's tree) */
function Ring(env) {          // env: { ctx, K, list(), cx, cy, radii, n, hold() }
  let on = null; const K = env.K;
  function circle() {          // all the way round if the ground allows it; otherwise the longest open stretch of the circle, to be walked to and fro
    let best = null; for (const r of env.radii) { const pts = []; let ok = 0; for (let i = 0; i < 48; i++) { const a = i * TAU / 48, x = env.cx + r * Math.cos(a), y = env.cy + r * Math.sin(a), w = K.isWalk(x, y); pts.push([x, y, w]); if (w) ok++ }
      if (ok >= 46) return { pts, full: true };
      let i0 = 0, len = 0, bi = 0, bl = 0; for (let i = 0; i < 96; i++) { if (pts[i % 48][2]) { if (!len) i0 = i; len++; if (len > bl && len <= 48) { bl = len; bi = i0 } } else len = 0 }
      if (!best || bl > best.len) best = { pts, full: false, i0: bi, len: bl } }
    return best && best.len >= 14 ? best : null }
  function start() { if (on || (env.hold && env.hold())) return false; const cq = circle(); if (!cq) return false; const pts = cq.pts, P = spare(env.list()); if (P.length < 5) return false; const n = Math.min(env.n, P.length, cq.full ? 99 : Math.floor((cq.len - 8) / 1.5)), a0 = cq.full ? Math.floor(R() * 48) : cq.i0 + 4, span = cq.full ? 48 : cq.len - 8, who = []; if (n < 4) return false;
    P.sort((a, b) => Math.hypot(a.x - env.cx, a.y - env.cy) - Math.hypot(b.x - env.cx, b.y - env.cy));
    for (let k = 0; k < n; k++) { const i = (a0 + Math.round(k * span / n)) % 48, e = P[k]; if (pts[i][2] && sendElfK(env.ctx, e, pts[i][0], pts[i][1], Math.atan2(env.cy - pts[i][1], env.cx - pts[i][0]), 2)) { e.ri = i; who.push(e) } }
    if (who.length < 4) { who.forEach(freeElf); return false } on = { who, pts, t: 0, phase: 0, dir: R() < .5 ? 1 : -1, full: cq.full }; return true }
  function stop() { if (on) { on.who.forEach(freeElf); on = null } }
  function step(dt) { if (!on) return; const p = on; p.t += dt; if (env.hold && env.hold()) { stop(); return }
    if (p.phase === 0) { if (p.who.every(e => e.state === 'idle')) { p.phase = 1; p.t = 0; snd.jingle(5, .03); for (const e of p.who) { const path = [], seq = []; if (p.full) for (let j = 1; j <= 30; j++) seq.push(p.dir * j); else { for (let j = 1; j <= 4; j++) seq.push(j); for (let j = 3; j >= -4; j--) seq.push(j); for (let j = -3; j <= 0; j++) seq.push(j) } for (const j of seq) { const q = p.pts[(((e.ri + j) % 48) + 48) % 48]; if (q[2]) path.push([q[0], q[1]]) } e.v = 1.35; e.dur = 1e4; e.face = null; if (path.length) go(e, path) } } else if (p.t > 45) stop(); return }
    if (p.phase === 1) { if (p.who.every(e => e.state === 'idle') || p.t > 60) { p.phase = 2; p.t = 0; p.who.forEach(e => { e.wave = true; e.face = Math.atan2(env.ctx.CAMY - e.y, env.ctx.CAMX - e.x) }) } return }
    if (p.t > 3.2) stop() }
  return { start, step, stop, clear() { on = null }, get now() { return on } };
}
/* two elves roll a snowball across open snow until it is taller than they are */
function drawBall(a, n) { const P = a.P, r = P.s * a.r, sh = lerp(255, 198, n) | 0; if (a.hid || r < 1) return; g.fillStyle = 'rgba(0,6,24,.2)'; g.beginPath(); g.ellipse(P.x, P.y, r * 1.05, r * .3, 0, 0, TAU); g.fill();
  a.ang = (a.ang || 0) + (a.lx === undefined ? 0 : a.x - a.lx) / Math.max(.1, a.r); a.lx = a.x;          /* it turns as far as it has rolled */
  if (bit2Draw(BITK2.sball + ((Math.floor(a.ang / TAU * 8) % 8) + 8) % 8, P.x, P.y, P.s * a.r / .45, 0, n, 1, false, .6)) return;
  const gr = g.createRadialGradient(P.x - r * .35, P.y - r * 1.35, r * .1, P.x, P.y - r, r); gr.addColorStop(0, 'rgb(' + sh + ',' + Math.min(255, sh + 4) + ',255)'); gr.addColorStop(1, 'rgb(' + (sh * .74 | 0) + ',' + (sh * .8 | 0) + ',' + (sh * .93 | 0) + ')'); g.fillStyle = gr; g.beginPath(); g.arc(P.x, P.y - r, r, 0, TAU); g.fill() }
function Roll(env) {          // env: { ctx, K, list(), play, hold() }
  let on = null; const balls = [];
  function start() { if (on || env.play.now || (env.hold && env.hold())) return false; const P = spare(env.list()); if (P.length < 2) return false; const AR = env.play.arenas; if (!AR.length) return false; let c = null; for (let k = 0; k < 20 && !c; k++) { const q = pick(AR); if (env.free(q[0], q[1], 4.5)) c = q } if (!c) return false;
    P.sort((a, b) => Math.hypot(a.x - c[0], a.y - c[1]) - Math.hypot(b.x - c[0], b.y - c[1])); const dir = R() < .5 ? 1 : -1, x0 = c[0] - dir * 3.3, a = P[0], b = P[1];
    if (!sendElfK(env.ctx, a, x0, c[1] - .32, dir > 0 ? 0 : Math.PI, 2) || !sendElfK(env.ctx, b, x0, c[1] + .32, dir > 0 ? 0 : Math.PI, 2)) { freeElf(a); freeElf(b); return false }
    on = { c, dir, x0, who: [a, b], t: 0, phase: 0, ball: null }; return true }
  function stop() { if (on) { on.who.forEach(freeElf); on = null } }
  function step(dt) { for (let i = balls.length - 1; i >= 0; i--) { const q = balls[i]; q.hid = !seenAt(env.ctx, q.x, q.y, .3); if (!q.push && T - q.born > 70) { q.r -= dt * .12; if (q.r <= .05) balls.splice(i, 1) } }
    if (!on) return; const p = on; p.t += dt; if (env.hold && env.hold()) { stop(); return }
    if (p.phase === 0) { if (p.who.every(e => e.state === 'idle')) { p.phase = 1; p.t = 0; p.ball = { kind: 'ball', P: {}, draw: drawBall, x: p.x0 + p.dir * .6, y: p.c[1], r: .28, push: true, born: T, hid: false }; balls.push(p.ball); for (const e of p.who) { e.v = .62; e.dur = 1e4; go(e, [[p.c[0] + p.dir * 2.6, e.y]]) } } else if (p.t > 45) stop(); return }
    if (p.phase === 1) { const lead = p.who[0]; p.ball.r = .28 + .15 * Math.abs(lead.x - p.x0); p.ball.x = lead.x + p.dir * (.42 + p.ball.r); if (p.who.every(e => e.state === 'idle') || p.t > 30) { p.phase = 2; p.t = 0; p.ball.push = false; p.who.forEach(e => { e.wave = true; e.face = Math.atan2(env.ctx.CAMY - e.y, env.ctx.CAMX - e.x) }) } return }
    if (p.t > 3.5) stop() }
  return { start, step, stop, balls, clear() { on = null; balls.length = 0 }, get now() { return on } };
}
/* a row of bell ringers: the bells ring up and down the row, each with a sparkle */
function ringBells(who, sparks) { const seq = [0, 2, 4, 5, 7, 5, 4, 2, 0, 4, 7, 9, 7, 4, 2, 0]; seq.forEach((q, i) => after(.6 + i * .45, () => { const e = who[i % who.length]; if (!e || !e.busy) return; snd.chime(PENT[q], 0, 1.3, .05); e.wave = true; after(.4, () => { e.wave = false }); if (e.P.s) for (let k = 0; k < 6; k++) sparks.push([e.P.x + rnd(-5, 5), e.P.y - e.P.s * 1.0, rnd(-18, 18), rnd(-40, -10), 0, rnd(.5, 1), R() < .5 ? 2 : 0]) })) }

/* ---- the town's share of them ---- */
function lanePath(rev) { const A = EXITS[rev ? 1 : 0], B = EXITS[rev ? 0 : 1], r = route(A.gate[0], A.gate[1], B.gate[0], B.gate[1]); if (!r) return null; const p = []; for (let i = A.out.length - 1; i >= 0; i--) p.push(A.out[i]); p.push(A.gate); for (const w of r) p.push(w); for (const w of B.out) p.push(w); return p }
const tconvoy = Convoy(C1), thares = Hares(C1, [[[33, -1.5], [27, -3.6], [21.5, -2], [26, .6], [33.5, -2.5]], [[-33, -3], [-26, -4.6], [-18.5, -3], [-24, -1], [-33, -2]]]);
const tring = Ring({ ctx: C1, K: K1, list: () => elves, cx: CX, cy: CY, radii: [12.4, 12.9, 11.9, 13.4], n: 9, hold: santaDue });
const troll = Roll({ ctx: C1, K: K1, list: () => elves, play: tplay, free: clearAt, hold: santaDue });
const tbell = Gather({ ctx: C1, list: () => elves, spots: carolSpots, len: 8.6, begin() { ringBells(tbell.there() || [], tsparks) } });
/* ---------- Dec 23 on: the square is cleared and the village gathers. A big ring dances round the tree where the rink was; a choir sings on the red carpet under one of the two arches,
   candles in hand. One follows the other all day, the first a few seconds after the picture comes on. (Christmas Day: the presents lie where the inner ring danced, so the ring goes round outside them.) ---------- */
const SQ_CH = [152, 28].map(dg => { const a = dg * Math.PI / 180, cx = CX + 14.2 * Math.cos(a), cy = CY + 14.2 * Math.sin(a), rz = a - Math.PI / 2, c = Math.cos(rz), s_ = Math.sin(rz); return { cx, cy, at: (lx, ly) => [cx + lx * c - ly * s_, cy + lx * s_ + ly * c], loc: (x, y) => [(x - cx) * c + (y - cy) * s_, -(x - cx) * s_ + (y - cy) * c] } });
/* the party (Dec 23 on): two cocoa tables with a steaming pot where elves stand and sip, two little dance floors in front of the tree where they dance facing one another, and cheers.
   Christmas Eve, the moment the picture comes on: a long line of elves stands hand in hand round the front of the tree and sways while "O Christmas Tree" plays twice through; then they cheer and the party starts. */
const BENCH0 = [CX + 14.6 * Math.cos(228 * Math.PI / 180), CY + 14.6 * Math.sin(228 * Math.PI / 180)], TBC = () => SQC() && !!(NDP.find(p => p.id === 'sq') || {}).tb;
const SQ_TB = [228, 312].map(dg => { const a = dg * Math.PI / 180, x = CX + 14.3 * Math.cos(a), y = CY + 14.3 * Math.sin(a); return { x, y, a, px: x - 1.05 * Math.sin(a), py: y + 1.05 * Math.cos(a) } });
const PSPOTS = []; SQ_TB.forEach(tb => { for (const dg of [200, 250, 300, 350, 150]) { const b = tb.a + Math.PI / 2 + dg * Math.PI / 180, x = tb.x + 1.12 * Math.cos(b), y = tb.y + 1.12 * Math.sin(b); PSPOTS.push({ x, y, face: Math.atan2(tb.y - y, tb.x - x), k: 'sip', busy: false }) } });
[[CX - 4.6, CY - 12.6], [CX + 4.6, CY - 12.6], [CX, CY - 14.4]].forEach(([fx, fy]) => { for (let i = 0; i < 6; i++) { const b = i * TAU / 6 + .5, x = fx + 1.15 * Math.cos(b), y = fy + 1.15 * Math.sin(b); PSPOTS.push({ x, y, face: Math.atan2(fy - y, fx - x), k: 'jig', busy: false }) } });
const PARTY = () => X === C1 && SQC() && XD >= 24 && !!A.elvesp;
const WORK = () => X === C1 && SQC() && XD < 24;          /* Dec 21 to 23: everyone in the square is getting ready: parcels carried to the sleigh, garlands up the ladders, two elves brushing the sleigh */
const BRS = [[-1.3, -2.15], [1.1, -2.15]].map(([lx, ly]) => ({ x: SL.x + SL.c / 1.5 * lx * 1.5 - SL.s / 1.5 * ly * 1.5, y: SL.y + SL.s / 1.5 * lx * 1.5 + SL.c / 1.5 * ly * 1.5, e: null }));
BRS.forEach(b => { b.face = Math.atan2(SL.y - b.y, SL.x - b.x) });
function brushChoose(e) {          /* two places beside the sleigh where an elf brushes the snow off it and polishes it */
  if (!WORK() || !SLF || e.carry || e.red || e.leaving || !A.elvesc) return false; const b = BRS.find(q => !q.e || q.e.brush !== q); if (!b || R() > .5 || !isWalk(b.x, b.y)) return false; const p = C1.route(e.x, e.y, b.x, b.y); if (!p) return false;
  b.e = e; e.brush = b; e.face = b.face; e.dur = rnd(14, 26); go(e, p); return true;
}
function brushStep() { for (const b of BRS) { const e = b.e; if (!e || e.brush !== b) continue; if (e.state === 'idle' && Math.hypot(e.x - b.x, e.y - b.y) < .4) { e.face = b.face; e.h = b.face; e.mv = { k: 'brush', f: (T + (e.seed || 0)) * 10.4 } } } }
function partyChoose(e) {          /* an elf with nothing to do joins the party about two times in three */
  if (!PARTY() || e.carry || e.red || e.leaving || R() > .66) return false; const q = R();
  if (q < .2) { e.partyNext = 'cheer'; e.face = Math.atan2(C1.CAMY - e.y, C1.CAMX - e.x); e.state = 'idle'; e.t = rnd(2.4, 4); e.party = 'cheer'; e.partyNext = null; return true }
  for (let k = 0; k < 6; k++) { const s = pick(PSPOTS); if (s.busy || (s.k === 'sip' && !TBC()) || !isWalk(s.x, s.y)) continue; const p = C1.route(e.x, e.y, s.x, s.y); if (!p) continue; s.busy = true; e.pspot = s; e.face = s.face; e.partyNext = s.k; e.dur = s.k === 'sip' ? rnd(12, 24) : rnd(9, 18); go(e, p); return true }
  return false;
}
let eve = null, eveSess = -1;
function evePopulate() {          /* Christmas Eve: they are standing hand in hand when the picture comes on */
  eve = null; for (const s of PSPOTS) s.busy = false; if (XD !== 24 || !SQC() || !A.elvesp || eveSess === SESS) return; eveSess = SESS;          /* once each time the page is connected, not at every change of camera */
  const who = [], N = 22, cand = elves.filter(e => e.state !== 'gone' && !e.red);          /* two arcs of eleven, one each side of the tree, where the camera sees them: the back of the ring is behind the tree and its front behind the lights over the bridge */
  for (let k = 0; k < N && who.length < cand.length; k++) { const a = ((k < 11 ? 158 : 304 - 11 * 7.8) + k * 7.8) * Math.PI / 180, x = CX + 7.7 * Math.cos(a), y = CY + 7.7 * Math.sin(a); if (!isWalk(x, y)) continue; const e = cand[who.length]; e.x = x; e.y = y; e.path = null; e.state = 'idle'; e.t = 1e4; e.dur = 1e4; e.sp = 0; e.busy = true; e.carry = false; e.drop = false; e.wave = e.talk = e.waveNext = false; e.face = Math.atan2(CY - y, CX - x); e.h = e.face; e.party = 'hold'; who.push(e) }
  if (who.length < 8) { who.forEach(freeElf); return } eve = { who, t: 0, ph: 0 }; music.lead('O Christmas Tree', 2); louder(1.7);
}
function eveStep(dt) {
  if (!eve) return; eve.t += dt; const snd_ = snd.c && snd.on && snd.c.state === 'running';
  if (eve.ph === 0) { if ((music.leadDone && eve.t > 20) || eve.t > (snd_ ? 90 : 64)) { eve.ph = 1; eve.t = 0; snd.jingle(4, .03); louder(1); eve.who.forEach(e => { e.party = 'cheer'; e.face = Math.atan2(C1.CAMY - e.y, C1.CAMX - e.x) }) } }
  else if (eve.t > 4.5) { eve.who.forEach(e => { freeElf(e); e.t = rnd(.2, 2.5) }); eve = null; sqNext = T + 35; if (teamPhase < 2) teamAt = Math.min(teamAt, T + 6) }
}
let sqSp = null;
function sqSparkle(n) {          /* fresh snow glitters: points of light on the cleared square that wink on and off (only light is drawn) */
  if (!SQC() || !glint[0]) return; const o = {};
  if (!sqSp) { sqSp = []; for (let k = 0; k < 260 && sqSp.length < (LITE ? 45 : 110); k++) { const a = (165 + R() * 210) * Math.PI / 180, r = rnd(6.6, 16.4), x = CX + r * Math.cos(a), y = CY + r * Math.sin(a); if (!seenAt(C1, x, y, .05)) continue; proj(x, y, .03, o); sqSp.push([o.x, o.y, o.s, rnd(.5, 1.5), R() * TAU]) } }
  g.globalCompositeOperation = 'lighter';
  for (const q of sqSp) { const w = Math.sin(T * q[3] + q[4]); if (w < .55) continue; const a = Math.pow((w - .55) / .45, 2), r = q[2] * .1 * (.7 + a); g.globalAlpha = a * (.4 + .5 * n); g.drawImage(glint[0], q[0] - r, q[1] - r, 2 * r, 2 * r) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
const LANE0 = [CX + 4.5, CY - 5.5], laneAt = (a, w) => { const c = Math.cos(-.3), s = Math.sin(-.3); return [LANE0[0] + c * a - s * w, LANE0[1] + s * a + c * w] };          /* the lantern lane (Dec 23, 24) and the team's places on Christmas Eve: right of the tree, where the bridge arch does not hide them */
function teamSlotT(k) { if (k === 8) return laneAt(4 * 2.3 + .4, 0); return laneAt(Math.floor(k / 2) * 2.3 + .2, k % 2 ? .85 : -.85) }
function teamLand(now_) {          /* the same nine, in the same order, come down out of the sky one after another and land in their places in the lantern lane, the white reindeer first */
  visitors.length = 0; nextVisit = 1e9; if (XD === 24 && !A.star && !teamLand.ld) { teamLand.ld = true; for (const k of ['star', 'starw', 'star2']) loadImg(k + SFX + '.webp?t=1&').then(im => { A[k] = im }).catch(() => {}) }
  for (let k = 8; k >= 0; k--) { const [x1, y1] = teamSlotT(k), i = 8 - k, ox = rnd(4, 12), d = { kind: 'deer', P: {}, G: null, draw: drawDeer, star: k === 8, v: 3, sc: 1, x: x1, y: y1, h: -.3, sp: 1, state: now_ ? 'idle' : 'wait', t: now_ ? 1e6 : i * 1.6, dist: R() * 3, air: 0, fade: 1, fly: null, tk: null, graze: false, look: 0, team: k + 1, pt: rnd(2, 5), path: null, pi: 0, tm: -1, tr: 0, tg: 0, tb: 0 };
    if (!now_) { d.fly = { x0: x1 * .45 + ox * .4, y0: Math.max(-45, y1 - 42), x1, y1, u: 0 }; d.x = d.fly.x0; d.y = d.fly.y0; d.h = Math.atan2(y1 - d.y, x1 - d.x); d.air = 34 }
    visitors.push(d) }
  teamPhase = 2; if (!now_) snd.jingle(8, .045);
  const TB_ = []; for (let k = 0; k <= 8; k++) { const [x1, y1] = teamSlotT(k), hx = Math.cos(-.3), hy = Math.sin(-.3); for (const f of [-.6, 0, .6]) TB_.push([x1 + hx * f, y1 + hy * f, .72]) } K1.setExtra(TB_);
  for (const e of elves) if (e.state === 'walk' && e.path && e.path.length) { const L = e.path[e.path.length - 1], p = route(e.x, e.y, L[0], L[1]); if (p && p.length) { e.path = p; e.pi = 0 } }          /* elves already on their way take the new way round */          /* nobody routes through the team where it stands; elves already on their way are steered round below */
}
function teamStep(dt) {          /* when the moment comes the team leaves the stables if that camera is on, or flies straight in if the square is on */
  if (XD !== 24 || teamPhase === 2 || T < teamAt) return;
  if (teamPhase === 0) { if (cur === 1 && stable && stable.hasTeam()) { stable.teamTakeoff(); teamPhase = 1; teamAt = T + 9 } else teamLand(false); return }
  if (teamPhase === 1 && cur === 0) teamLand(false);
}
function prance(d, dt) {          /* Christmas Eve in the square: now and then one of the team can't keep still and prances on the spot, a few quick steps in the air, bells ringing and sparkling */
  if (d.pose || X !== C1) { d.air = 0; return false } if (d.hop === undefined) d.hop = -rnd(5, 20);
  d.hop += dt; if (d.hop < 0) return false; const u = d.hop / 1.1;
  if (u >= 1) { d.air = 0; d.hop = -rnd(9, 26); return false }
  d.air = .32 * Math.abs(Math.sin(u * Math.PI * 2)); d.dist += dt * 2.4;
  if (d.P && d.P.s > 0 && R() < (LITE ? .25 : .5)) tsparks.push([d.P.x + rnd(-.35, .35) * d.P.s, d.P.y + rnd(-.25, .05) * d.P.s, rnd(-8, 8), rnd(-18, -6), 0, rnd(.6, 1.1), 2]);
  if (d.hop < dt * 1.5) snd.jingle(1, .012); return true;
}
let ttr = null, ttNext = 0;          /* Christmas Eve: an elf walks up in front of one of the team with a carrot; the reindeer stretches its neck out to it and crunches it in three bites */
function ttEnd() { if (!ttr) return; const q = ttr; ttr = null; freeElf(q.e); q.d.pose = null; q.d.pt = 0 }
function teamTreat(dt) {
  if (XD !== 24 || teamPhase !== 2 || X !== C1) { if (ttr) ttEnd(); return }
  if (!ttr) { if (T < ttNext) return; ttNext = T + rnd(8, 16);
    const tm = visitors.filter(d => d.team && d.state === 'idle' && !d.air && !d.pose); if (!tm.length) return; const P = spare(elves); if (!P.length) return;
    for (let k = 0; k < 5; k++) { const d = pick(tm), a = d.h, r = 1.35 * (d.sc || 1) + .5, x = d.x + r * Math.cos(a), y = d.y + r * Math.sin(a);
      if (!isWalk(x, y) || !seenAt(C1, x, y, .6) || visitors.some(q => q !== d && Math.hypot(q.x - x, q.y - y) < 1.1)) continue;
      P.sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y)); if (!sendElfK(C1, P[0], x, y, a + Math.PI, 1.5)) continue;
      d.hop = -rnd(12, 20); ttr = { d, e: P[0], a, t: 0, phase: 0, bites: 0, crumbs: [] }; return }
    return }
  const q = ttr, d = q.d, e = q.e; q.t += dt;
  if (d.state !== 'idle' || !visitors.includes(d) || e.kill || !elves.includes(e)) return ttEnd();
  if (q.phase === 0) { if (e.state === 'idle') { q.phase = 1; q.t = 0; e.wave = true } else if (q.t > 40) ttEnd(); return }
  d.pose = q.bt !== undefined && q.t - q.bt < 1.1 && (Math.floor((q.t - q.bt) * 6) & 1) ? 'chew' : 'reach';
  if (q.phase === 1) { const nb = q.t > 5.6 ? 3 : q.t > 4.1 ? 2 : q.t > 2.6 ? 1 : 0; if (nb > q.bites) { q.bt = q.t; q.bites = nb; snd.chime(196 + 22 * nb, 0, .12, .05); for (let k = 0; k < 4; k++) q.crumbs.push([0, 0, rnd(-14, 14), rnd(-20, -4), 0, rnd(.4, .8)]) }
    if (q.t > 6.9) { q.phase = 2; q.t = 0; q.bt = undefined; d.pose = null; e.wave = false; e.talk = true; snd.jingle(2, .02) } return }
  d.pose = null; if (q.t > 3.2) ttEnd();
}
function drawTeamTreat(n) {
  if (!ttr || ttr.phase !== 1) return; const q = ttr, d = q.d, e = q.e, o = {}, o2 = {}, ca = Math.cos(q.a), sa = Math.sin(q.a), sc = d.sc || 1;
  proj(e.x - ca * .2, e.y - sa * .2, 1.12, o); proj(d.x + ca * 1.34 * sc, d.y + sa * 1.34 * sc, 1.27, o2); if (!(o.s > 0)) return;
  const dx = o2.x - o.x, dy = o2.y - o.y, m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, ppm = o.s * .95, cl = [.44, .24, .11][Math.min(2, q.bites)] * ppm;
  if (q.bites < 3) bitDraw(BITK.carrot + q.bites, o.x + ux * .22 * ppm, o.y + uy * .22 * ppm, ppm, Math.atan2(uy, ux), n, 1, false, .35);
  for (let j = q.crumbs.length - 1; j >= 0; j--) { const c = q.crumbs[j]; if (!c[4]) { c[0] = o.x + ux * cl; c[1] = o.y + uy * cl } c[4] += 1 / 60; if (c[4] > c[5]) { q.crumbs.splice(j, 1); continue } c[0] += c[2] / 60; c[1] += c[3] / 60; c[3] += 1.6; g.globalAlpha = 1 - c[4] / c[5]; g.fillStyle = 'rgb(246,150,60)'; g.fillRect(c[0] - 1, c[1] - 1, 2.2, 2.2) }
  g.globalAlpha = 1;
}
let AGOLD = 0, sstar = null;          /* Christmas Eve, once the team is in its places: the northern lights turn gold, and the star on the front of the sleigh glows brighter */
function eveGlow(dt) { AGOLD = XD === 24 && teamPhase === 2 ? Math.min(1, AGOLD + dt / 25) : 0 }
function drawSleighStar(n) {
  if (XD !== 24 || teamPhase !== 2 || !glint[0] || n < .2) return;
  if (!sstar) { const p = (window.NPDP || []).find(q => q.id === 'sf24'), L = p ? p.add.filter(a => a[2] === 6) : []; if (!L.length) { sstar = [0]; return } let x = 0, y = 0; for (const a of L) { x += a[0]; y += a[1] } sstar = [L.length, x / L.length, y / L.length] }
  if (!sstar[0]) return; const r = 26 + 4 * Math.sin(T * 2.1), a = AGOLD * n * (.55 + .2 * Math.sin(T * 1.3));
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * .5; g.drawImage(glint[0], sstar[1] - r, sstar[2] - r, 2 * r, 2 * r); g.globalAlpha = a; g.drawImage(glint[0], sstar[1] - 8, sstar[2] - 8, 16, 16); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
let sdustT = 0;
function starDust(dt) {          /* Dec 22 and 23 after dark: a slow stream of gold sparkle drifts down from the star on the big tree and settles over the sleigh, as if the star is getting it ready */
  if (!(XD === 22 || XD === 23) || !SLF || nightAt(now()) < .3 || X !== C1) return; sdustT -= dt; if (sdustT > 0) return; sdustT = LITE ? .32 : .16;
  const sx = NP.star[0] + rnd(-6, 6), sy = NP.star[1] + rnd(-4, 8), b = NP.slbox, tx = b[0] + (b[2] - b[0]) * rnd(.15, .85), ty = b[1] + (b[3] - b[1]) * rnd(.15, .5), life = rnd(5.5, 7.5);
  tsparks.push([sx, sy, (tx - sx) / life, (ty - sy) / life, 0, life, 2]);
}
function tableSteam(dt) {          /* the pots on the cocoa tables steam */
  if (!TBC() || LITE && R() < .5) return; const o = {}; for (const tb of SQ_TB) { if (R() > dt * 5) continue; proj(tb.x, tb.y, 1.3, o); steam.push([o.x + rnd(-1.5, 1.5), o.y, rnd(-2, 2) + wind * 6, rnd(-13, -8), 0, rnd(1, 1.7), o.s * rnd(.1, .16), 1]) }
}
function sqGround() {          // the ground the cleared square frees, and the small things that now stand on it (the ring of lanterns, each arch's poles and lantern posts)
  if (!SQC()) { K1.openIf(() => false); return [] }
  const xm = XMC();
  K1.openIf((x, y) => { const r = Math.hypot(x - CX, y - CY); if (r < 16.6 && Math.hypot(x - BENCH0[0], y - BENCH0[1]) < 3.1) return true; if (r > 6.3 && r < 11.3) { if (!xm) return true; const az = (Math.atan2(y - CY, x - CX) * 180 / Math.PI + 360) % 360; return !(r < 10.4 && az > 186 && az < 354) }
    for (const ch of SQ_CH) { const [lx, ly] = ch.loc(x, y); if (Math.abs(lx) < 3.4 && ly > -2.6 && ly < 1.2) return true } return false });
  const B = []; for (let i = 0; i < 26; i++) { const a = (i + .5) * TAU / 26; B.push([CX + 10.55 * Math.cos(a), CY + 10.55 * Math.sin(a), .3]) }
  for (const ch of SQ_CH) for (const [lx, ly] of [[-2.9, 1.55], [2.9, 1.55], [-3, -1.25], [3, -1.25], [0, -1.75]]) { const p = ch.at(lx, ly); B.push([p[0], p[1], .35]) }
  if (TBC()) for (const tb of SQ_TB) B.push([tb.x, tb.y, .8], [tb.px, tb.py, .3]);
  if (SLF) { const c = Math.cos(-.3), s = Math.sin(-.3), at = (a, w) => [SL.x + c * a - s * w, SL.y + s * a + c * w];          /* the parcel mountain (Dec 22) and the lantern lane (Dec 23, 24) are solid: the elves walk round them */
    if (XD === 22) { const q = at(-4.6 * 1.5 / 1.5, -1.6); B.push([q[0], q[1], 2.3]) }
    if (XD >= 23) for (let k = 0; k < 6; k++) for (const w of [-2, 2]) { const q = laneAt(-1 + k * 2.3, w); B.push([q[0], q[1], .3]) } }
  return B;
}
let sqSide = 0, sqNext = 1e9, sqTurn = 0;
const sqring = Ring({ ctx: C1, K: K1, list: () => elves, cx: CX, cy: CY, radii: [8.7, 9.2, 8.2, 9.7], n: 14, hold: santaDue });
function choirSpots() { const ch = SQ_CH[sqSide++ % 2], sp = []; for (const [lx, ly] of [[-1.65, -.55], [-.55, -.55], [.55, -.55], [1.65, -.55], [-1.1, .5], [0, .5], [1.1, .5]]) { const p = ch.at(lx, ly); if (isWalk(p[0], p[1])) sp.push([p[0], p[1], Math.atan2(CAMY - p[1], CAMX - p[0])]) } return sp.length >= 4 ? sp : null }
const sqchoir = Gather({ ctx: C1, list: () => elves, spots: choirSpots, len: 26, begin() { louder(1.8) }, finish() { louder(1) } });
const gatherNow = () => SQC() && !santaDue() && !sqchoir.now && (XMC() ? tring.start() : sqring.start()), choirNow = () => SQC() && !santaDue() && !sqring.now && sqchoir.start();
function sqStep(dt) {
  sqring.step(dt); sqchoir.step(dt); eveStep(dt); brushStep(); starDust(dt); teamTreat(dt); eveGlow(dt); if (!SQC()) return; tableSteam(dt); if (eve) { sqNext = T + 30; return }
  if (sqring.now || sqchoir.now || xm || (XMC() && tring.now)) { sqNext = T + rnd(14, 24); return }
  if (T > sqNext) { sqNext = T + 16; if (!santaDue() && XD >= 24) dirT.soon(sqTurn++ % 2 ? 'choir' : 'gather') }
}
/* ---------- Christmas Day to Jan 6: two elves in red are in the village. Christmas morning, as the picture comes on, the square stands still and only those two move:
   they walk to the front, one with a parcel; the first waves with both arms; then the whole village gathers behind them and waves; the parcel is set down for whoever is watching;
   both wave and blow a kiss. After that they live in the village like the others, and every few minutes they come back to the front and wave again (the Zoom button glows).
   On other days they come forward for a short wave when the picture comes on. On the evening of Jan 6 the wave is their goodbye: they walk down to the landing and leave on the ferry. ---------- */
const reds = []; let xm = null, xmNext = 1e9, xmGift = null, xmHold = false, xmGone = false, xmWant = 0;
const xmLast = () => { const d = now(); return d.getMonth() === 0 && d.getDate() === 6 && d.getHours() >= 16 };
function drawTownGift(a, n) { const ppm = a.P.s * .6, w = ppm * .34; g.globalAlpha = .3 * (1 - .35 * n); g.fillStyle = '#0a1830'; g.beginPath(); g.ellipse(a.P.x + w * .15, a.P.y, w * 1.05, w * .34, 0, 0, TAU); g.fill(); g.globalAlpha = 1; bitDraw(BITK.parcel + a.k, a.P.x, a.P.y, ppm, a.rot, n, 1, false, .545) }
const xmOK = (x, y) => isWalk(x, y) && seenAt(C1, x, y, .1) && seenAt(C1, x, y, 1.2);
function xmPlace() {
  /* Their place is on the bridge, a little on the camera's side of its crown: the front and centre of the picture, clear of everything red in the square, and framed by the arch of lights with its star.
     The village lines the quay on both sides of the bridge to wave. (If the bridge cannot be used, a clear spot at the front of the square, with the village behind.) */
  const a = [-.72, -14.2], b = [.72, -14.2];
  if (isWalk(a[0], a[1]) && isWalk(b[0], b[1])) { const back = [], from = [];
    for (const sg of [-1, 1]) { let n = 0; for (let ax = 3.4; ax <= 17 && n < 7; ax += .45) for (const y of [-4.9, -4.1]) { const x = sg * ax; if (n < 7 && xmOK(x, y) && clearAt(x, y, .5) && back.every(q => Math.hypot(q[0] - x, q[1] - y) >= 1.1)) { back.push([x, y, Math.atan2(CAMY - y, CAMX - x)]); n++ } } }
    for (const [x, y] of [[-.6, -6.2], [.6, -6.9], [-.7, -5.4], [.7, -5.2], [0, -7.6]]) if (from.length < 2 && isWalk(x, y) && (!from.length || Math.hypot(x - from[0][0], y - from[0][1]) > .9)) from.push([x, y]);
    return { a, b, back, from } }
  let best = null;
  for (const [cx, cy] of [[-13.2, -4.5], [13, -4.4], [-10.4, -4.7], [10, -4.6], [-16, -4.4], [16, -4.3]]) { const p = [cx - .7, cy], q_ = [cx + .7, cy]; if (!xmOK(p[0], p[1]) || !xmOK(q_[0], q_[1]) || !clearAt(cx, cy, 1.6)) continue;
    const cand = []; for (let y = cy + 1.7; y <= cy + 6.2; y += .55) for (let x = cx - 9; x <= cx + 9; x += .55) if (xmOK(x, y)) cand.push([x, y, Math.hypot((x - cx) * .55, y - cy - 3)]);
    cand.sort((u, v) => u[2] - v[2]); const back = []; for (const c of cand) { if (back.length >= 14) break; if (back.every(v => Math.hypot(v[0] - c[0], v[1] - c[1]) >= 1.05)) back.push([c[0], c[1], Math.atan2(CAMY - c[1], CAMX - c[0])]) }
    if (!best || back.length > best.back.length) best = { a: p, b: q_, back, from: [[cx - .9, cy + 6.4], [cx + .7, cy + 7.2]].filter(v => xmOK(v[0], v[1])) }; if (back.length >= 12) break }
  return best;
}
function xmPopulate() {          // called when the town's picture comes on
  reds.length = 0; xm = null; xmGift = null; xmHold = false; xmGone = false; xmWant = 0; xmNext = 1e9; if (!XMC() || !A.elvesr) return;
  const sp = xmPlace(), from = sp ? sp.from : [];          // they are in the picture from the start, a few steps back from where they will stand (by the North Pole gate, at the far end of the bridge)
  for (let i = 0; i < 2; i++) { const e = newElf(i, C1); e.o = 0; e.red = true; e.seed = i * 3.1; e.v = 1.05; e.talk = false; if (from[i]) { e.x = from[i][0]; e.y = from[i][1] } e.h = Math.atan2(CAMY - e.y, CAMX - e.x); e.t = rnd(2, 4); reds.push(e); elves.push(e) }
  if (!sp) { xmNext = T + 20; return }
  const full = XD === 25 && !xmLast(); xm = { ph: 0, t: 0, sp, full, last: xmLast(), who: [] }; xmHold = full; if (full) { reds[1].carry = true; nextVisit = T + 80; dirT.reset(90) }
  [sp.a, sp.b].forEach((p, i) => sendElfK(C1, reds[i], p[0], p[1], Math.atan2(CAMY - p[1], CAMX - p[0]), 1.15)); camCue('0', 'redwave', true);
}
function xmAgain() {          // back to the front for another wave
  if (xm || xmGone || reds.length < 2 || santaDue() || reds.some(e => e.busy || e.riv || e.state === 'gone')) return false; const sp = xmPlace(); if (!sp) return false;
  xm = { ph: 0, t: 0, sp, full: false, last: xmLast(), who: [] }; reds.forEach(e => { e.carry = false; e.drop = false });
  [sp.a, sp.b].forEach((p, i) => sendElfK(C1, reds[i], p[0], p[1], Math.atan2(CAMY - p[1], CAMX - p[0]), 1.8)); camCue('0', 'redwave', true); return true;
}
function xmEnd() { const q = xm; xm = null; xmHold = false; for (const e of q.who) freeElf(e); for (const e of reds) { e.kiss = null; e.mv = null; e.carry = false; freeElf(e) } xmNext = T + rnd(140, 200);
  if (q.full) { dirT.reset(3); dirT.script(WORK() ? ['parade', 'decor', 'fireworks', 'parade2', 'decor2', 'tree'] : openList(OPEN_T), 13.5); sqNext = T + 9 }          /* the working days open with the parcels and the garlands */
  if (q.last) xmSail() }
function xmSail() { xmGone = true; xmNext = 1e9; xmWant = T; for (const e of reds) { e.busy = true; e.dur = 1e4; e.t = 1e4; e.wave = true } }          // Jan 6, evening: they stay on the bridge, waving, until the ferry can come for them
function xmFerry() {          // the ferry comes alongside and the two go down to the landing; if no boat can come for two minutes, they walk off down the lane instead. Either way they are not seen again that evening.
  try { if (boatsOK() && !BQ.visit && !BQ.list.length && mvOK()) { const b = boatNew(1, -35.5, 1, 0), V = BQ.visit = { b, kind: 'ferry', t: 0, A: [], F: [], go: false, cued: false }, top = LDOWN()[0];
    reds.forEach((e, k) => { e.wave = false; const g_ = gateOf(top[0] + (k ? 1.1 : -.1), top[1] + .5 + k * .5); if (sendElfK(C1, e, g_[0], g_[1], -Math.PI / 2, 0)) { e.rv = { role: 'B', k, st: 'come', sx: k ? -.5 : .4 }; V.F.push(e) } }); xmWant = 0; return } } catch (er) {}
  if (T - xmWant > 120) { xmWant = 0; for (const e of reds) { const ex = pick(EXITS), p = route(e.x, e.y, ex.gate[0], ex.gate[1]); e.wave = false; if (p) { for (const q of ex.out) p.push(q); e.leaving = true; go(e, p) } } }
}
function xmStep(dt) {
  if (!xm) { if (xmWant) xmFerry(); else if (T > xmNext) { xmNext = T + 25; xmAgain() } return }
  const q = xm, [a, b] = reds; q.t += dt; const there = a.state === 'idle' && b.state === 'idle';
  if (q.ph === 0) { if (there) { q.ph = 1; q.t = 0; a.wave = true; if (!b.carry) b.wave = true; snd.jingle(6, .035); snd.chime(PENT[4], 0, 1.6, .05) } else if (q.t > 40) xmEnd(); return }
  if (!q.full) {          // the short visit: wave, a kiss, wave
    if (q.ph === 1 && q.t > 6.5) { q.ph = 2; q.t = 0; a.wave = b.wave = false; a.kiss = 0; b.kiss = -.35 }
    else if (q.ph === 2) { for (const e of reds) e.kiss = Math.min(1, e.kiss + dt / 1.5); if (q.t > 3) { q.ph = 3; q.t = 0; a.kiss = b.kiss = null; a.wave = b.wave = true; kissSparks() } }
    else if (q.ph === 3 && q.t > (q.last ? 5 : 3.2)) xmEnd();
    return }
  if (q.ph === 1 && q.t > 6.5) { q.ph = 2; q.t = 0; const P = spare(elves).sort((e1, e2) => Math.hypot(e1.x - q.sp.a[0], e1.y - q.sp.a[1]) - Math.hypot(e2.x - q.sp.a[0], e2.y - q.sp.a[1])); xmHold = false;
    q.sp.back.forEach((s, i) => { if (P[i] && sendElfK(C1, P[i], s[0], s[1], s[2], 1.7)) q.who.push(P[i]) }) }
  else if (q.ph === 2 && (q.t > 16 || (q.t > 2 && q.who.every(e => e.state === 'idle')))) { q.ph = 3; q.t = 0; q.who.forEach(e => { e.wave = true }); snd.arp(); louder(1.6) }
  else if (q.ph === 3 && q.t > 7.5) { q.ph = 4; q.t = 0; b.mv = { k: 'bend', f: 0 } }          // the parcel is set down
  else if (q.ph === 4) { b.mv.f = Math.min(11, b.mv.f + dt * 6.2); if (b.mv.f >= 6 && !xmGift) { const h = Math.atan2(CAMY - b.y, CAMX - b.x); xmGift = { kind: 'gift', P: {}, draw: drawTownGift, x: b.x + .5 + .2 * Math.cos(h), y: b.y + .62 * Math.sin(h), k: 0, rot: .06, tm: -1, tr: 0, tg: 0, tb: 0 } }
    if (q.t > 2.3) { q.ph = 5; q.t = 0; b.mv = null; b.carry = false; a.wave = b.wave = true } }
  else if (q.ph === 5 && q.t > 3.5) { q.ph = 6; q.t = 0; a.wave = b.wave = false; a.kiss = 0; b.kiss = -.35 }
  else if (q.ph === 6) { for (const e of reds) e.kiss = Math.min(1, e.kiss + dt / 1.5); if (q.t > 3) { q.ph = 7; q.t = 0; a.kiss = b.kiss = null; a.wave = b.wave = true; kissSparks() } }
  else if (q.ph === 7 && q.t > 5) { louder(1); xmEnd() }
}
function kissSparks() { for (const e of reds) { if (!e.P.s) continue; for (let i = 0; i < 14; i++) tsparks.push([e.P.x + rnd(-6, 6), e.P.y - e.P.s * 1.05 + rnd(-5, 5), rnd(-16, 16), rnd(-34, -8), 0, rnd(1.1, 2.2), R() < .5 ? 1 : 0]) } }          // a few sparkles go up from the kiss
let strainT = 0;
const dayEv = (c, cv, path, ring, roll, bell, hares, sp) => [
  ['lanterns', 1.3, () => lanternsNow(c, sp), 7], ['sled', 3, () => cv.start(path(R() < .5), [['deer', 0, 2], ['sled', 2.5]], 1.45) && (snd.jingle(7, .035), true), 8], ['owl', 2.5, owlNow, 9], ['fireworks', 3, fireworksNow, 10], ['balloon', 2.5, balloonNow, 11],
  ['deerline', 3, () => cv.start(path(R() < .5), [['elf', 0], ['deer', 2.2], ['deer', 4.9], ['calf', 7.2], ['deer', 9.4], ['deer', 12.1], ['calf', 14.3]], 1.2) && (snd.jingle(7, .03), true), 12], ['fountain', 2.5, fountainNow, 13], ['ring', 3, () => ring.start(), 14],
  ['hares', 2.5, () => hares.start(), 15], ['bells', 3, () => bell.start(), 16], ['wave', 2.5, waveNow, 17], ['rainbow', 2.5, rainbowNow, 18], ['comet', 2.5, cometNow, 19],
  ['treehome', 3, () => XD >= 22 && XD <= 23 && A.props && A.props.width / A.props.height > 20.5 && cv.start(path(R() < .5), [['elf', 0], ['elf', 1.3], ['treesled', 2.9], ['elf', 4.7]], .95), 22], ['lantwalk', 3, () => XD < 21 && cv.start(path(R() < .5), Array.from({ length: 10 }, (_, i) => ['elf', i * 1.5, 'lantern']), 1.05), 20], ['sleighfly', 3, sleighNow, 21], ['snowroll', 3, () => roll.start(), 22], ['shimmer', 2.5, shimmerNow, 23]];
/* what the square opens with: an elf job first (most often the ladder and the garland), then four more happenings; a different order each time the stream is opened */
const OPEN_T = [['decor', 'fireworks', 'train', 'market', 'team', 'carol'], ['parade', 'fireworks', 'decor', 'tree', 'train', 'market'], ['decor', 'fireworks', 'team', 'parade', 'tree', 'carol'], ['market', 'fireworks', 'decor', 'train', 'carol', 'team']],
  OPEN_S = [['sleigh', 'fireworks', 'carrot', 'parade', 'zoom', 'fire'], ['sleigh', 'fireworks', 'zoom', 'carrot', 'parade', 'fire'], ['sleigh', 'fireworks', 'carrot', 'team', 'fire', 'parade'], ['sleigh', 'fireworks', 'feed', 'zoom', 'fire', 'carrot']];          // the practice sleigh's team is called out first: it takes them a while to come down from the barn;          // after dark the fireworks are always the second thing: by day they do not start and the list moves on
let openN = (() => { try { return (+localStorage.getItem('np_open') || 0) % 4 } catch (e) { return 0 } })();
const openList = L => { const o = L[openN % 4]; openN++; try { localStorage.setItem('np_open', String(openN % 4)) } catch (e) {} return o };
const dirT = Director([['boat', 2.6, () => boatVisit(false)], ['tree', 3, treeShow], ['parade', 3, () => !santaDue() && (SLF || !SGONE()) && tparade.start()], ['parade2', 3, () => WORK() && !santaDue() && tparade.start()], ['boat2', 2.6, () => WORK() && boatVisit(false)], ['decor2', 2.6, () => WORK() && !santaDue() && houseDeco()], ['chime', 2, clockChime], ['carol', 2.5, () => !santaDue() && carol.start()], ['market', 2.6, () => !santaDue() && market()], ['decor', 2.6, () => !santaDue() && houseDeco()], ['play', 1.2, () => tplay.due() && tplay.start()], ['train', 2, trainExpress],
  ['team', 2.5, teamFly], ['stars', 1.5, () => nightAt(now()) > .4 && starShower()], ['aurora', 1.5, auroraFlare], ['gust', 1.5, snowGust],
  ['gather', 3.4, gatherNow, 24], ['choir', 3.4, choirNow, 24],          /* Dec 21: until Christmas Eve the cleared square is a place of work; the dancing and singing wait for the 24th */          /* Dec 18: the cleared square moved up to Dec 22 */
  ['run', 3, () => { if (strainT > 0 || skaters.length < 3) return false; strainT = 24; snd.jingle(4, .03); return true }, 10], ['eve', 3, () => { if (visitors.length) return false; startVisit(true, 6); return true }, 24]]
  .concat(dayEv(C1, tconvoy, rev => santaDue() ? null : lanePath(rev), tring, troll, tbell, thares, NPXD.townSpots)), [15, 24], '0');
function populate() {
  tconvoy.clear(); thares.clear(); tring.clear(); troll.clear(); tbell.clear(); sqring.clear(); sqchoir.clear(); sqNext = T + 6; sqTurn = 0; strainT = 0; if (XD >= 21) flyLoad(); fly.length = 0; hikers.length = 0; hikeNext = T + rnd(25, 55); benchers.length = 0; bstack.length = 0; bcour = null;
  xlT.setDay(XD, !xseen['0:' + XD]); if (tprops.some(p => p.decor && p.grow < 1) || !tprops.some(p => p.decor) !== !(XD >= 7)) setProps(); xrevAt = xlT.pending || tprops.concat(hillT).some(p => p.fresh) ? T + 9 : 1e9;
  tplay.reset(rnd(150, 300) / Math.max(.2, STORY.town.play)); tparade.clear(); carol.clear(); mkt = null; hdo = null; hdNext = 0; steam.length = 0; csparks.length = 0; chimeT = -1; expressT = 0; trainV = .3; dirT.reset(rnd(7, 11)); hdNear = T + 2; after(.05, () => { if (!(xm && xm.full)) dirT.script(openList(OPEN_T), 13.5) }); if (tprops.some(p => p.grow !== 1 || p.live)) setProps();
  boatsReset(); santa = null; elves.length = 0; skaters.length = 0; cars.length = 0; visitors.length = 0; tsparks.length = 0; parcels.length = 0; nextVisit = T + rnd(8, 13); flyNext = false; for (const s of SPOTS) s.busy = false;
  const ne = Math.min(SQC() && !LITE ? 30 : 24, STORY.town.elves + (SQC() ? (LITE ? 5 : XD >= 24 ? 11 : 7) : 0));          /* the cleared square is full of elves */ for (let i = 0; i < ne + 4; i++) { const e = newElf(i, C1); if (i >= ne) { e.state = 'gone'; e.t = rnd(.2, 9) } elves.push(e) }
  for (let i = 0; i < (SQC() ? 0 : STORY.town.skaters); i++) skaters.push({ kind: 'skate', P: {}, draw: drawElf, o: i % 5, th: R() * TAU, r0: rnd(6.9, 9.1), ra: rnd(.3, .8), rk: rnd(.15, .4), v: rnd(2.2, 3.6), dir: i % 4 === 3 ? -1 : 1, ph: R() * 9, seed: 0, x: 0, y: 0, h: 0, tm: -1, tr: 0, tg: 0, tb: 0 });
  for (let i = 0; i < 5; i++) cars.push({ kind: 'car', P: {}, draw: drawCar, row: i, x: 0, y: 0, h: 0, tm: -1, tr: 0, tg: 0, tb: 0 });
  xmPopulate(); evePopulate();
  if (XD === 24 && teamPhase === 2) teamLand(true); else if (XD === 24 && !eve && teamAt > 1e8) teamAt = T + 20;          /* Christmas Eve: if the team is already here it stands in its places; if the ring was not sung this time, they come a little after the picture comes on */
}
/* ---- far off on the hill behind the village: a few elves walk the trail toward the big wheel, a lantern in one hand. Roofs and trees hide them now and then,
   and both ends of the trail are out of sight, so they are never seen arriving out of nowhere. Points are 2 m apart: x, y and the height of the ground. ---- */
const TRAIL = [[-60.5,103.9,9.690000000000001],[-61.03,103.68,9.64],[-59.05,103.36,9.33],[-57.07,103.11,9.02],[-55.07,102.99,8.73],[-53.08,103.08,8.48],[-51.1,103.41,8.26],[-49.15,103.85,8.05],[-47.21,104.33,7.86],[-45.26,104.77,7.68],[-43.29,105.09,7.5],[-41.3,105.28,7.32],[-39.3,105.41,7.14],[-37.31,105.54,6.98],[-35.32,105.76,6.83],[-33.36,106.16,6.75],[-31.44,106.73,6.73],[-29.59,107.49,6.75],[-27.84,108.45,6.82],[-26.23,109.63,6.94],[-24.89,111.11,7.12],[-23.63,112.67,7.34],[-22.25,114.11,7.53],[-20.59,115.2,7.64],[-18.71,115.89,7.68],[-16.77,116.35,7.71],[-14.79,116.66,7.73],[-12.81,116.91,7.77],[-10.82,117.14,7.82],[-8.83,117.32,7.88],[-6.83,117.38,7.91],[-4.84,117.19,7.89],[-2.94,116.6,7.79],[-1.23,115.57,7.6],[0.34,114.33,7.35],[1.9,113.08,7.1],[3.41,111.77,6.85],[4.83,110.36,6.6],[6.31,109.02,6.38],[8.02,107.99,6.23],[9.98,107.64,6.22],[11.98,107.7,6.3],[13.97,107.91,6.41]], TRL = (TRAIL.length - 1) * 2;
const hikers = []; let hikeNext = 1e9, hikeDir = 1;
function hikeStart() { if (hikers.length) return false; const k = 2 + (R() < .6 ? 1 : 0) + (R() < .25 ? 1 : 0), v = rnd(.85, 1); let s = 0;
  for (let i = 0; i < k; i++) { hikers.push({ kind: 'hiker', P: {}, draw: drawHiker, o: Math.floor(R() * 5), s, dir: hikeDir, v, v0: 0, sp: v, x: 0, y: 0, z: 0, h: 0, lift: 0, dist: R(), seed: R() * 9, state: 'walk', carry: false, wave: false, talk: false, on: false, tm: -1, tr: 0, tg: 0, tb: 0 }); s -= rnd(2.2, 3.6) }
  hikeDir = -hikeDir; return true }
function stepHike(dt) {
  if (!hikers.length) { if (T > hikeNext) { hikeStart(); hikeNext = T + rnd(170, 280) / clamp(STORY.pace || 1, .5, 2) } return }
  for (let i = hikers.length - 1; i >= 0; i--) { const e = hikers[i]; e.s += e.v * dt; e.dist += e.v * dt; if (e.s > TRL) { hikers.splice(i, 1); if (!hikers.length) hikeNext = Math.max(hikeNext, T + rnd(70, 150)); continue } e.on = e.s >= 0; if (!e.on) continue;
    const u = (e.dir > 0 ? e.s : TRL - e.s) / 2, j = Math.min(TRAIL.length - 2, Math.floor(u)), f = u - j, a = TRAIL[j], b = TRAIL[j + 1]; e.x = lerp(a[0], b[0], f); e.y = lerp(a[1], b[1], f); e.z = lerp(a[2], b[2], f);
    const th = Math.atan2((b[1] - a[1]) * e.dir, (b[0] - a[0]) * e.dir); let dh = th - e.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); e.h += dh * Math.min(1, dt * 3) }
}
function drawHiker(e, n) {
  drawElf(e, n); const vis = 1 - (e.vz || 0), s = e.P.s; if (vis <= .05 || !(s > 0)) return;          /* the elf is a rendered one, as everywhere; only its lantern's light is drawn here, and it goes out of sight with the elf */
  const fl = .82 + .18 * Math.sin(T * 7.3 + e.seed * 5) * Math.sin(T * 2.9 + e.seed), sd = Math.cos(facing(e)) >= 0 ? 1 : -1, lx = e.P.x + sd * s * .2, ly = e.P.y - s * .48, k = (.12 + .88 * n) * vis * fl;
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, k * .75); let r = s * 1.5; g.drawImage(warm, lx - r, ly - r, 2 * r, 2 * r); g.globalAlpha = Math.min(1, k); r = s * .6; g.drawImage(warm, lx - r, ly - r, 2 * r, 2 * r); g.drawImage(warm, lx - r, ly - r, 2 * r, 2 * r);
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
/* ---- the toy workbench, where the merry-go-round used to stand: two elves hammer, one saws, and one carries each finished, wrapped toy round to the sled at the front and
   sets it down. Now and then an elf from the square comes over, picks one up and takes it to the sleigh. The bench, rack and sled are the rendered piece (alt 3); the elves are
   the same rendered elves as everywhere. Places come from the 3D scene: local x runs along the bench, and the workers face the camera. ---- */
const BN = { hammer: [-10.859, -2.717], hammer2: [-9.116, -2.41], saw: [-8.11, -2.354], take: [-11.809, -3.088], turn: [-11.771, -4.168], give: [-11.015, -4.136], sled: [-10.899, -4.796] }, BNF = -1.3963, BNX = .1745;
const benchers = [], bstack = []; let bcour = null, bcourNext = 0;
function bparcel(i, from) { const dx = [-.42, 0, .42, -.21, .21, 0][i % 6], lay = i < 3 ? 0 : i < 5 ? 1 : 2, x = BN.sled[0] + dx * Math.cos(BNX), y = BN.sled[1] + dx * Math.sin(BNX), p = { kind: 'gift', P: {}, draw: drawBParcel, x, y, z: .215 + lay * .2, k: Math.floor(R() * 3), rot: rnd(-.1, .1) };
  if (from) { p.x0 = from[0]; p.y0 = from[1]; p.z0 = .12; p.t0 = T } return p }
function drawBParcel(a, n) { bitDraw(BITK.parcel + a.k, a.P.x, a.P.y, a.P.s * .6, a.rot, n, 1, false, .545) }
function benchMake() {
  const mk_ = (o, p, h, job, per) => ({ kind: 'elf', P: {}, draw: drawElf, o, x: p[0], y: p[1], h, v: .8, sp: 0, seed: R() * 9, talk: false, wave: false, carry: false, state: 'idle', t: 0, dist: R(), busy: true, temp: true, bench: job, per, ph: R(), n: Math.floor(rnd(4, 9)), rest: 0, waveT: 0, tm: -1, tr: 0, tg: 0, tb: 0, face: null, mv: null });
  benchers.push(mk_(0, BN.hammer, BNF, 'hammer', 1.1), mk_(1, BN.hammer2, BNF, 'hammer', 1.32), mk_(2, BN.saw, BNF, 'saw', .74));
  const c = mk_(2, BN.take, BNX, 'carry', 0); c.o = Math.floor(R() * 2); c.step = 0; c.t = rnd(3, 7); benchers.push(c); for (let i = 0; i < 2; i++) bstack.push(bparcel(i)); bcourNext = T + rnd(30, 50) }
function bwalk(e, dt) { const w = e.wp[e.wi], dx = w[0] - e.x, dy = w[1] - e.y, d = Math.hypot(dx, dy), st = e.v * dt; e.state = 'walk'; e.sp = e.v; turn(e, Math.atan2(dy, dx), dt);
  if (d <= st) { e.x = w[0]; e.y = w[1]; if (++e.wi >= e.wp.length) { e.state = 'idle'; e.sp = 0; return true } } else { e.x += dx / d * st; e.y += dy / d * st; e.dist += st } return false }
function stepBench(dt) {
  if (ALT !== 3) { benchers.length = 0; bstack.length = 0; if (bcour) { bcour.e.mv = null; freeElf(bcour.e); bcour = null } return } if (!benchers.length) benchMake();
  for (const e of benchers) {
    if (e.waveT > T && e.state === 'idle' && !(e.mv && e.mv.k === 'bend')) { e.mv = null; e.wave = true; continue } e.wave = false;
    if (e.bench !== 'carry') {          // so many blows or strokes, then a breather: straighten up, sometimes a word with the others
      if (e.rest > 0) { e.rest -= dt; e.mv = null; e.talk = !!e.restTalk && e.rest > .5; if (e.rest <= 0) { e.n = Math.floor(e.bench === 'saw' ? rnd(8, 16) : rnd(4, 9)); e.ph = 0; e.talk = false } continue }
      e.ph += dt / e.per; if (e.ph >= 1) { e.ph -= 1; if (--e.n <= 0) { e.rest = rnd(1.6, 3.4); e.restTalk = R() < .5; e.mv = null; continue } } e.mv = { k: e.bench, f: e.ph * 12 }; continue }
    if (e.step === 0) { e.mv = null; e.carry = false; turn(e, BNX, dt); e.t -= dt; if (e.t <= 0 && bstack.length < 6 && mvOK()) { e.carry = true; e.step = 1; e.t = 1 } }          // takes a wrapped toy from the end of the bench
    else if (e.step === 1) { e.t -= dt; if (e.t <= 0) { e.step = 2; e.wp = [BN.turn, BN.give]; e.wi = 0; if (!CAMV.cue && !CAMV.shot) camCue('0', 'bench') } }          /* the Zoom button may glow for the delivery */
    else if (e.step === 2) { if (bwalk(e, dt)) { e.step = 3; e.t = .7 } }
    else if (e.step === 3) { turn(e, BNF, dt); e.t -= dt; if (e.t <= 0) { e.step = 4; e.carry = false; e.mv = { k: 'bend', f: 0, t0: T }; e.gave = false } }
    else if (e.step === 4) { const u = T - e.mv.t0; e.mv.f = u / 1.9 * 11; if (!e.gave && u > .86) { e.gave = true; bstack.push(bparcel(bstack.length, [e.x + .3 * Math.cos(BNF), e.y + .3 * Math.sin(BNF)])); snd.chime(PENT[2 + bstack.length % 5], 0, .5, .03) } if (u > 2.05) { e.mv = null; e.step = 5; e.wp = [BN.turn, BN.take]; e.wi = 0 } }
    else if (e.step === 5) { if (bwalk(e, dt)) { e.step = 0; e.t = rnd(9, 17) } }
  }
  /* an elf from the square fetches a parcel for the sleigh: walks up to the front of the sled, bends, lifts the top one and carries it off */
  const spot = [BN.sled[0] + .78 * Math.cos(BNF), BN.sled[1] + .78 * Math.sin(BNF)];
  if (!bcour && bstack.length >= 3 && T > bcourNext && mvOK() && !santaDue()) { bcourNext = T + rnd(24, 44); const P = spare(elves).filter(e => e.o < 3 && !e.spot).sort((a, b) => Math.hypot(a.x - spot[0], a.y - spot[1]) - Math.hypot(b.x - spot[0], b.y - spot[1]))[0];
    if (P && sendElfK(C1, P, spot[0], spot[1], BNF + Math.PI, 0)) bcour = { e: P, ph: 0, t: 0 } }
  if (bcour) { const q = bcour, e = q.e; q.t += dt;
    if (e.kill || !elves.includes(e) || (q.ph === 0 && q.t > 70)) { e.mv = null; if (elves.includes(e)) freeElf(e); bcour = null }
    else if (q.ph === 0) { if (e.state === 'idle') { q.back = [e.x, e.y]; q.ph = 1; go(e, [spot]) } }          /* the last step or two to the sled are off the paths the others keep to */
    else if (q.ph === 1) { if (e.state === 'idle') { q.ph = 2; q.t0 = T + .6 } }
    else if (q.ph === 2) { turn(e, BNF + Math.PI, dt); const u = (T - q.t0) / 1.9; if (u >= 0) { e.mv = { k: 'bend', f: 11 * (1 - clamp(u, 0, 1)) }; const top = bstack[bstack.length - 1];
        if (!q.took && u > .32 && top) { q.took = top; top.x0 = top.x; top.y0 = top.y; top.z0 = top.z; top.x = e.x - .3 * Math.cos(BNF); top.y = e.y - .3 * Math.sin(BNF); top.z = .12; top.t0 = T }          /* the top parcel is drawn toward the hands, then it is in them */
        if (q.took && u > .56 && bstack.includes(q.took)) bstack.splice(bstack.indexOf(q.took), 1);
        if (u >= 1) { e.mv = null; e.carry = !!q.took; q.ph = 3; go(e, [q.back]) } } }
    else if (q.ph === 3) { if (e.state === 'idle') { freeElf(e); e.t = .3; bcour = null } }
  }
}
let trainPhi = 4;
function stepActors(dt) {
  for (const e of elves) { if (!e.red && !e.busy && ((xmHold && e.state === 'idle') || (xm && e.state === 'gone'))) continue; stepElf(e, dt) }          /* Christmas morning: the square stands still while the two in red come forward */ stepVisitors(dt); stepSanta(dt); tplay.step(dt); tparade.step(dt); carol.step(dt); sqStep(dt); xmStep(dt); stepMarket(dt); stepDeco(dt); stepHike(dt); stepBench(dt); stepBoats(dt); dirT.step(); xlT.step(dt, tsparks); stepDecor([tprops, hillT], dt, tsparks);
  if (T > xrevAt && !santaDue()) { xrevAt = 1e9; xseen['0:' + XD] = true; const a = xlT.start(), b = growDecor([tprops, hillT]); if (a || b) snd.arp(); if (DAILY[XD]) after(10, () => { try { if (!dirT.ran(DAILY[XD][0], 90)) dirT.soon(DAILY[XD][0]) } catch (e) {} }) }          // today's new lights and decorations are switched on
  if (chimeT >= 0) { chimeT += dt; if (chimeT > 8.2) chimeT = -1 }
  tconvoy.step(dt); thares.step(dt); tring.step(dt); troll.step(dt); tbell.step(dt);
  strainT = Math.max(0, strainT - dt); const tb_ = strainT > 0 ? smooth(Math.min(1, (24 - strainT) / 3)) * smooth(Math.min(1, strainT / 3)) : 0, ld = skaters[0];          // now and then the skaters line up into a train behind the first of them
  for (let i = 0; i < skaters.length; i++) { const s = skaters[i], rf = s.r0 + s.ra * Math.sin(T * s.rk + s.ph), r = lerp(rf, 8.1, tb_), sd = tb_ > .02 ? ld.dir : s.dir; s.th += sd * lerp(s.v, 3.2, tb_) / r * dt; if (tb_ > .02 && i) s.th = ang(s.th, ld.th - ld.dir * i * .4, Math.min(1, tb_ * dt * 2.2)); s.x = CX + r * Math.cos(s.th); s.y = CY + r * Math.sin(s.th); s.h = s.th + sd * Math.PI / 2; s.ph += dt * 1.7 }
  expressT = Math.max(0, expressT - dt); trainV += ((expressT > 0 ? .95 : .3) - trainV) * Math.min(1, dt * 1.3); trainPhi += dt * trainV; for (const c of cars) { const a = trainPhi - c.row * .345; c.x = CX + 5.05 * Math.cos(a); c.y = CY + 5.05 * Math.sin(a); c.h = a + Math.PI / 2 }
}
function drawActors(n) {
  acts.length = 0;
  for (const e of elves) if (e.state !== 'gone' && !e.riv) { proj(e.x, e.y, groundZ(e.x, e.y) + (e.lift || 0), e.P); acts.push(e) }
  for (const s of skaters) { proj(s.x, s.y, .04, s.P); acts.push(s) } if (xmGift) { proj(xmGift.x, xmGift.y, groundZ(xmGift.x, xmGift.y), xmGift.P); acts.push(xmGift) }
  for (const c of cars) { proj(c.x, c.y, .33, c.P); acts.push(c) }
  for (const d of visitors) if (d.state !== 'gone' && d.state !== 'wait') { const gz = groundZ(d.x, d.y); if (d.air > 0) { proj(d.x, d.y, gz + d.air, d.P); proj(d.x, d.y, gz, d.G || (d.G = {})) } else { d.G = null; proj(d.x, d.y, gz, d.P) } acts.push(d) }
  for (const p of tprops) { proj(p.x, p.y, groundZ(p.x, p.y), p.P); acts.push(p) }
  for (const p of hillT) { proj(p.x, p.y, p.z, p.P); acts.push(p) }
  for (const e of hikers) if (e.on) { proj(e.x, e.y, e.z, e.P); acts.push(e) }
  if (hcS) { proj(hcAct.x, hcAct.y, hcAct.z, hcAct.P); acts.push(hcAct) }
  for (const e of benchers) { proj(e.x, e.y, 0, e.P); acts.push(e) }
  for (const p of bstack) { const sl = p.t0 === undefined ? 1 : smooth(clamp((T - p.t0) / .45, 0, 1)); if (sl >= 1) proj(p.x, p.y, p.z, p.P); else proj(lerp(p.x0, p.x, sl), lerp(p.y0, p.y, sl), lerp(p.z0, p.z, sl), p.P); acts.push(p) }
  for (const u of tconvoy.units) if (u.on) { proj(u.x, u.y, groundZ(u.x, u.y), u.P); acts.push(u) }
  for (const h of thares.hs) if (!h.hid) { proj(h.x, h.y, 0, h.P); acts.push(h) }
  for (const q of troll.balls) { proj(q.x, q.y, 0, q.P); acts.push(q) }
  if (santa) { proj(santa.x, santa.y, groundZ(santa.x, santa.y), santa.P); acts.push(santa) }
  acts.sort((a, b) => b.P.d - a.P.d); for (const a of acts) a.draw(a, n);
}
function drawGlitter(dt) {          // the sparkle trail of a flying reindeer
  if (!tsparks.length) return; g.globalCompositeOperation = 'lighter';
  for (let j = tsparks.length - 1; j >= 0; j--) { const p = tsparks[j]; p[4] += dt; if (p[4] > p[5]) { tsparks.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; const a = 1 - p[4] / p[5]; g.globalAlpha = a * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 4, p[1] - 4, 8, 8) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

/* ---------- carousel, sleigh, smoke, snow, clock ---------- */
function sheetCell(img, i, bx, alpha) { const w = bx[2] - bx[0], h = bx[3] - bx[1], sw = img.width / 8, sh = img.height / 6; g.globalAlpha = alpha; g.drawImage(img, (i % 8) * sw, Math.floor(i / 8) * sh, sw, sh, bx[0], bx[1], w, h) }
/* The square's centre-piece takes turns by the date: merry-go-round, Ferris wheel (1), snow globe (2). It is chosen while "connecting", so a swap is only ever seen when the picture comes on.
   The part of the wheel or globe above `top` is drawn after the elves, so anyone walking behind it shows between the spokes and through the glass; below it the depth picture hides them as usual. */
const ALTS = { 2: { box: [699, 742.5, 828, 913.5], dbox: [670, 738, 848, 922], nf: 40, rows: 5, fps: 8.6, top: 855, c: [764.1, 826.8], r: 50.4, floor: 858.6 },
  3: { box: [699.75, 796.5, 828.75, 913.5], dbox: [692, 788, 836, 920], nf: 1, rows: 1, fps: 0, top: 796.5 } };          // 3: the elves' toy workbench, a still piece; its elves are sprites like all the others
let ALT = 0, forceAlt = null, depKeep = null; const altSheets = {}, DEPALL = [656, 676, 864, 922], SHB = [630, 660, 900, 945];          // SHB: where each piece's shadow and its light on the snow are laid
const altFor = d => { if (forceAlt != null) return forceAlt; const q = /[?&]alt=(\d)/.exec(location.search); if (q) return +q[1]; return SQC() ? 9 : 3 };          /* 9: nothing stands there (the square is cleared, Dec 23 on) */          // the toy workbench has that spot every day now (Dec 8); the snow globe is retired (?alt=2 still shows it for a look) and the merry-go-round only comes back if the workbench's pictures fail to load
function depRegion(bx, src) {
  const D = C1.DEP, w = bx[2] - bx[0], h = bx[3] - bx[1], o = src || new Uint16Array(w * h);
  for (let j = 0; j < h; j++) { const r = (bx[1] + j - DY0) * BW + bx[0]; if (src) for (let i = 0; i < w; i++) D[r + i] = src[j * w + i]; else for (let i = 0; i < w; i++) o[j * w + i] = D[r + i] }
  return o;
}
function depRead(img) { const c = mk(img.width, img.height), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, img.width, img.height).data, o = new Uint16Array(img.width * img.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] << 8 | d[i * 4 + 1]; return o }
async function altLoad() {
  const want = altFor(now()); if (want === ALT) return;
  if (depKeep && C1.DEP) depRegion(DEPALL, depKeep); ALT = 0; if (want === 9) { ALT = 9; return } if (!ALTS[want]) return;
  try {
    if (!altSheets[want]) { const AV = '?a=3&', [n, d, dep] = await Promise.all([loadImg('alt' + want + '_n' + SFX + '.webp' + AV), loadImg('alt' + want + '_d' + SFX + '.webp' + AV), loadImg('alt' + want + '_dep.png' + AV, true)]); const opt = f => loadImg(f + AV).catch(() => null), [shn, shd, gln] = await Promise.all([opt('alt' + want + '_sh_n.jpg'), opt('alt' + want + '_sh_d.jpg'), opt('alt' + want + '_gl_n.jpg')]);          /* AV: raise it when these pictures change */ altSheets[want] = { n, d, dep: depRead(dep), shn, shd, gln } }
    if (C1.DEP) { if (!depKeep) depKeep = depRegion(DEPALL); depRegion(ALTS[want].dbox, altSheets[want].dep) }
    ALT = want;
  } catch (e) { ALT = 0 }          // if its pictures do not arrive, the merry-go-round stays
}
/* ---------- the picture itself changes on set dates (dp.js and its pictures, made by tools/dppack.py) ----------
   Dec 19: lights over the bridge. Dec 23: the square cleared for the gathering (no rink, no booths; lights strung out from the tree; a ring of lanterns; a place for the choir each side).
   Dec 25: presents for the elves round the tree. Each is a rendered piece of the town laid into the base pictures (night, day, tree lights off) with its own depth, in date order,
   while the page is "connecting"; the page itself adds only the lamps' twinkle and glow. A screen left on overnight gets the new piece behind its next camera change. */
const NDP = (window.NPDP || []).filter(p => !p.sc), dpOn = {}; let duskBaked = false;
const SQC = () => !!dpOn.sq, XMC = () => !!dpOn.xm;
async function dpFetch(day) {
  for (const p of NDP) { if (day < p.day) break; if (p.im || dpOn[p.id] || (p.until && day > p.until)) continue;          /* until: a piece that only one day needs is not fetched after it */
    const V = '?p=7&', f = k => 'dp_' + p.id + '_' + k + SFX + '.webp' + V, [n, d, t, dep] = await Promise.all([loadImg(f('n')), loadImg(f('d')), p.tn ? null : loadImg(f('t')), loadImg('dp_' + p.id + '_dep.png' + V, true)]);
    p.im = { n, d, t: t || n, dep: depRead(dep) } }          // if one does not arrive this stops (and is tried again next time): a later piece is never laid without the one before it
}
function dpApply() {
  if (!A.plateN) return false; let did = false; const tb = NP.treebox;
  for (const p of NDP) { if (dpOn[p.id] || (p.until && XD > p.until)) continue; if (XD < p.day || !p.im) break;          /* a piece for an earlier day only is passed over, not waited for */
    const q = A.plateN.width / BW, qt = A.treeOff.width / (tb[2] - tb[0]), bx = p.box, w = bx[2] - bx[0], h = bx[3] - bx[1];
    const lay = (cv, im, x, y, w_, h_) => { const c = cv.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.drawImage(im, x, y, w_, h_) };          // (the cut-out step left these canvases set to keep only what is drawn over)
    lay(A.plateN, p.im.n, bx[0] * q, bx[1] * q, w * q, h * q); lay(A.plateD, p.im.d, bx[0] * q, bx[1] * q, w * q, h * q); if (duskBaked) { const c = A.plateD.getContext('2d'); c.globalAlpha = DUSK; c.drawImage(p.im.n, bx[0] * q, bx[1] * q, w * q, h * q); c.globalAlpha = 1 }          /* the lighter mode's day picture already has dusk mixed in: the piece gets the same */
    lay(A.treeOff, p.im.t, (bx[0] - tb[0]) * qt, (bx[1] - tb[1]) * qt, w * qt, h * qt);
    for (const k of ['n', 'd']) if (LMC[k]) lay(LMC[k], p.im[k], bx[0] / 4, bx[1] / 4, w / 4, h / 4);
    if (DEP) { const alt = depKeep && ALT && altSheets[ALT]; if (depKeep) depRegion(DEPALL, depKeep); depRegion(p.dbox, p.im.dep); if (depKeep) depKeep = depRegion(DEPALL); if (alt) depRegion(ALTS[ALT].dbox, altSheets[ALT].dep) }
    for (const i of p.drop || []) if (BU[i]) BU[i][0] = -999;
    for (const b of p.add || []) if (BU.length < bph.length) BU.push(b);
    dpOn[p.id] = true; did = true; p.im = null }
  if (did && LMC.n && LN) { LN = LMC.n.getContext('2d').getImageData(0, 0, 480, 270).data; LD = LMC.d.getContext('2d').getImageData(0, 0, 480, 270).data; C1.LN = LN; C1.LD = LD }
  if (did && ready && DEP) { try { buildWater() } catch (e) {} }
  return did;
}
/* the light the page adds to those pieces after dark: lanterns glow warm and flicker, stars shine, and now and then a run of brightness travels along the bridge's strings */
function dpGlow(p, n, t, own) {          // drawn with 'lighter' already set; own: the piece's lamps twinkle here (the town's are in its big lamp list instead)
  if (own && p.add) for (let i = 0; i < p.add.length; i += (LITE ? 2 : 1)) { const b = p.add[i], v = Math.sin(t * (1 + (i % 7) * .27) + i * 1.9); if (v < .05) continue; const r = 2.8 + b[3] * 1.6; g.globalAlpha = (v - .05) * .9 * n; g.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
  if (p.lant) for (let i = 0; i < p.lant.length; i += (LITE ? 2 : 1)) { const q = p.lant[i], r = q[2] * (1 + .07 * Math.sin(t * 6.3 + i * 2.1) + .04 * Math.sin(t * 14.1 + i)); g.globalAlpha = (.34 + .07 * Math.sin(t * 5.1 + i * 1.7)) * n * (p.tb ? .45 : 1); g.drawImage(warm, q[0] - r, q[1] - r, 2 * r, 2 * r) }          /* on fresh white snow a full glow would burn out to a white ball */
  if (p.stars) for (let i = 0; i < p.stars.length; i++) { const q = p.stars[i], r = q[2] * (1 + .08 * Math.sin(t * 2.1 + i)); g.globalAlpha = (.42 + .12 * Math.sin(t * 2.7 + i * 1.3)) * n; g.drawImage(glint[6], q[0] - r, q[1] - r, 2 * r, 2 * r) }
  if (p.chase && !LITE) { const L = p.chase, ph = (t * .55) % 3.2; if (ph < 1.25) for (let i = 0; i < L.length; i++) { const u = i / L.length, a = 1 - Math.abs(u - ph + .12) / .12; if (a <= 0) continue; const q = L[i], r = 4.2 + q[3] * 1.4; g.globalAlpha = a * .45 * n; g.drawImage(glint[q[2]], q[0] - r, q[1] - r, 2 * r, 2 * r) } }
}
function drawDp(n, t) { g.globalCompositeOperation = 'lighter';
  for (const p of NDP) { if (!dpOn[p.id]) continue; if (n >= .05) dpGlow(p, n, t, false);
    if (p.spark && tier < 2) for (let i = 0; i < p.spark.length; i++) { const v = Math.sin(t * (1.9 + (i % 5) * .6) + i * 2.4); if (v < .9) continue; const q = p.spark[i], r = 4 + 3 * (v - .9) * 10; g.globalAlpha = (v - .9) * 10 * (.55 + .35 * n); g.drawImage(glint[0], q[0] - r, q[1] - r, 2 * r, 2 * r) } }          // a glint now and then on the presents' ribbons, by day too
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
/* two neighbouring frames are mixed into one small picture first, so the turning is smooth and never shows a doubled image */
const altMix = [null, null];
function altBlend(q, img, i0, i1, fr, a, M) {
  M = M || altMix; const sw = img.width / 8, sh = img.height / a.rows, w = Math.ceil(sw), h = Math.ceil(sh); if (!M[q] || M[q].width !== w || M[q].height !== h) M[q] = mk(w, h);
  const x = M[q].getContext('2d'); x.globalCompositeOperation = 'copy'; x.globalAlpha = 1 - fr; x.drawImage(img, (i0 % 8) * sw, Math.floor(i0 / 8) * sh, sw, sh, 0, 0, w, h);
  x.globalCompositeOperation = 'lighter'; x.globalAlpha = fr; x.drawImage(img, (i1 % 8) * sw, Math.floor(i1 / 8) * sh, sw, sh, 0, 0, w, h);
}
function altPart(c, a, alpha, y0, y1) { const bx = a.box, k = c.height / (bx[3] - bx[1]); g.globalAlpha = alpha; g.drawImage(c, 0, (y0 - bx[1]) * k, c.width, (y1 - y0) * k, bx[0], y0, bx[2] - bx[0], y1 - y0) }
let altU = 0, altUT = 0, altF = 0;
function altPhase(a) { const dt = clamp(T - altUT, 0, .1); altUT = T; altU += dt * a.fps; return altU % a.nf }
/* The Ferris wheel stands on the hill behind the square every day. Its pictures hold only what shows above the rooftops, so they are laid over the hill before anyone is drawn.
   It slows and stops every so often, waits while riders change, and starts again. */
const FW = { box: [980.25, 240.75, 1227.75, 500.25], nf: 48, rows: 6, fps: 4.8, shb: [930, 210, 1380, 525] }; let fwS = null, fwU = 0, fwUT = 0; const fwMix = [null, null], altStop = { next: 30, at: -1, hold: 0, go: -99 };
/* Moves taken from recordings of real people (elvesm.webp): climbing a ladder, reaching up to hang something, bending to set a parcel down.
   Credit: the movement data used in this project was obtained from mocap.cs.cmu.edu; that database was created with funding from NSF EIA-0196217 (the same source as the elves' and reindeer handlers' walk). For each: first picture, pictures per move, whether it repeats, how many outfits, whether each picture is shown whole (a quick move) or eased into the next (a slow one). */
const MVS = { climb: [0, 12, 1, 5, 1], hang: [960, 12, 1, 5, 0], bend: [1920, 12, 0, 3, 0], hammer: [0, 12, 1, 3, 0, 'elvesb'], saw: [576, 12, 1, 3, 1, 'elvesb'], brush: [0, 12, 1, 3, 0, 'elvesc'], brushlow: [576, 12, 1, 3, 0, 'elvesc'], nbend: [416, 6, 0, 2, 0, 'elvesn'], nput: [608, 12, 0, 2, 0, 'elvesn'] }, CLIMB_RISE = .34;          // hammer and saw: work at the toy bench, on their own sheet          // one climbing cycle (both feet up a step) lifts the elf this many metres
const mvOK = () => !!A.elvesm;
function mvLoad() { sdLoad(); for (const k of SLF ? ['elvesm', 'elvesb', 'elvesc'] : ['elvesm', 'elvesb']) if (!A[k]) loadImg(k + SFX + '.webp?m=2&').then(im => { A[k] = im }).catch(() => {}); if (window.NPB && !A.boats) loadImg('boats' + SFX + '.webp?b=3&').then(im => { A.boats = im }).catch(() => {}) }          /* m: raise it when these two sheets change, so saved copies are replaced */
async function fwLoad() {
  if (fwS || XD >= 18) return;          /* Dec 18: the fair is over and the Ferris wheel is taken down; the MERRY CHRISTMAS lights come on in its place */
  try { const FV = '?f=1&', opt = f => loadImg(f + FV).catch(() => null), [n, d, shn, shd, gln] = await Promise.all([loadImg('fw_n' + SFX + '.webp' + FV), loadImg('fw_d' + SFX + '.webp' + FV), opt('fw_sh_n.jpg'), opt('fw_sh_d.jpg'), opt('fw_gl_n.jpg')]); fwS = { n, d, shn, shd, gln } }
  catch (e) { fwS = null }          /* if its pictures do not arrive, the hill simply has no wheel */
}
function fwPhase() {
  const dt = clamp(T - fwUT, 0, .1), S = altStop; fwUT = T; let sp = 1;
  if (S.hold > 0) { S.hold -= dt; if (S.hold <= 0) { S.next = T + rnd(38, 62); S.go = T } return fwU % FW.nf }
  if (S.at < 0 && T > S.next) S.at = (Math.floor(fwU / 24) + 2) * 24;          // a gondola is at the bottom every 24 pictures
  if (S.at >= 0) { const left = S.at - fwU; sp = clamp(left / 9, .07, 1); if (left < .04) { fwU = S.at; S.at = -1; S.hold = rnd(5, 7.5); return fwU % FW.nf } }
  sp *= clamp((T - S.go) / 2.5, .06, 1); fwU += dt * FW.fps * sp; return fwU % FW.nf;
}
function drawWheel(n) {
  if (!fwS) return; const f = fwPhase(), i0 = Math.floor(f) % FW.nf, i1 = (i0 + 1) % FW.nf, fr = f - Math.floor(f), sb = FW.shb, bx = FW.box, S = fwS;
  g.globalCompositeOperation = 'multiply';          // its shadow on the hill, then at night the light it throws on the snow and the roofs
  if (S.shd && n < .98) { g.globalAlpha = 1 - n; g.drawImage(S.shd, sb[0], sb[1], sb[2] - sb[0], sb[3] - sb[1]) }
  if (S.shn && n > .02) { g.globalAlpha = n; g.drawImage(S.shn, sb[0], sb[1], sb[2] - sb[0], sb[3] - sb[1]) }
  g.globalCompositeOperation = 'lighter';
  if (S.gln && n > .02) { g.globalAlpha = n; g.drawImage(S.gln, sb[0], sb[1], sb[2] - sb[0], sb[3] - sb[1]) }
  g.globalCompositeOperation = 'source-over';
  if (n < .98) { altBlend(0, S.d, i0, i1, fr, FW, fwMix); g.globalAlpha = 1; g.drawImage(fwMix[0], bx[0], bx[1], bx[2] - bx[0], bx[3] - bx[1]) }
  if (n > .02) { altBlend(1, S.n, i0, i1, fr, FW, fwMix); g.globalAlpha = n; g.drawImage(fwMix[1], bx[0], bx[1], bx[2] - bx[0], bx[3] - bx[1]) }
  g.globalAlpha = 1;
}
/* The merry-go-round turns out on the hill now, to the left of the clock tower, where the lantern trail passes in front of it: a background piece like the big wheel.
   It takes its turn among the elves and decorations by distance, so the walkers on the trail and anything nearer are drawn over it. */
const HCB = { box: [501, 381.75, 627, 473.25], nf: 24, rows: 3, fps: 3.2 }, hcMix = [null, null], hcAct = { kind: 'hcar', P: {}, draw: drawHillCar, x: -57, y: 112, z: 10.4 }; let hcS = null;
async function hcLoad() { if (hcS || XD >= 21) return;          /* Dec 21: the merry-go-round on the hill is taken down with the rest of the fair (a rendered piece, hc, shows the hill without it) */ try { const HV = '?h=1&', [n, d] = await Promise.all([loadImg('hc_n' + SFX + '.webp' + HV), loadImg('hc_d' + SFX + '.webp' + HV)]); hcS = { n, d } } catch (e) { hcS = null } }          /* if its pictures do not arrive, the hill simply has no merry-go-round */
function drawHillCar(a, n) {
  if (!hcS) return; const f = (T * HCB.fps) % HCB.nf, i0 = Math.floor(f) % HCB.nf, i1 = (i0 + 1) % HCB.nf, fr = f - Math.floor(f), bx = HCB.box, w = bx[2] - bx[0], h = bx[3] - bx[1];
  if (n > .02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .2 * n; g.drawImage(warm, bx[0] + w * .1, bx[3] - h * .5, w * .8, h * .55); g.globalCompositeOperation = 'source-over' }          /* its lights on the snow bank at night */
  if (n < .98) { altBlend(0, hcS.d, i0, i1, fr, HCB, hcMix); g.globalAlpha = 1; g.drawImage(hcMix[0], bx[0], bx[1], w, h) }
  if (n > .02) { altBlend(1, hcS.n, i0, i1, fr, HCB, hcMix); g.globalAlpha = n; g.drawImage(hcMix[1], bx[0], bx[1], w, h) }
  g.globalAlpha = 1;
}
function drawAlt(n, t, top) {
  const a = ALTS[ALT], S = altSheets[ALT], bx = a.box, y0 = top ? bx[1] : a.top, y1 = top ? a.top + 1 : bx[3], cb = NP.carbox;
  if (!top) {
    const f = altF = altPhase(a), i0 = Math.floor(f) % a.nf, i1 = (i0 + 1) % a.nf, fr = f - Math.floor(f);
    if (n < .98) altBlend(0, S.d, i0, i1, fr, a); if (n > .02) altBlend(1, S.n, i0, i1, fr, a);
    g.globalCompositeOperation = 'multiply';          // its shadow on the snow, then at night the light it throws
    if (S.shd && n < .98) { g.globalAlpha = 1 - n; g.drawImage(S.shd, SHB[0], SHB[1], SHB[2] - SHB[0], SHB[3] - SHB[1]) }
    if (S.shn && n > .02) { g.globalAlpha = n; g.drawImage(S.shn, SHB[0], SHB[1], SHB[2] - SHB[0], SHB[3] - SHB[1]) }
    g.globalCompositeOperation = 'lighter';
    if (S.gln && n > .02) { g.globalAlpha = n; g.drawImage(S.gln, SHB[0], SHB[1], SHB[2] - SHB[0], SHB[3] - SHB[1]) }
    if (n > .02) { g.globalAlpha = .16 * n; g.drawImage(warm, cb[0] - 30, cb[3] - 78, cb[2] - cb[0] + 60, 90) }
    g.globalCompositeOperation = 'source-over';
  }
  if (n < .98 && altMix[0]) altPart(altMix[0], a, 1, y0, y1);
  if (n > .02 && altMix[1]) altPart(altMix[1], a, n, y0, y1);
  g.globalAlpha = 1; if (top && ALT === 2) globeSnow(n);
}
/* snow inside the globe: it drifts down, and every so often it is stirred up and swirls round before settling again */
const GS = []; let gsStir = 0, gsNext = 14, gsT = 0;
function globeSnow(n) {
  const a = ALTS[2], cx = a.c[0], cy = a.c[1], R = a.r - 2.5, fl = (a.floor - cy) / R + .08, dt = clamp(T - gsT, 0, .1); gsT = T;
  if (!GS.length) for (let i = 0; i < (LITE ? 30 : 50); i++) GS.push({ x: rnd(-.85, .85), y: rnd(-.8, fl), s: rnd(.55, 1.25), p: rnd(0, 6.28) });
  if (T > gsNext) { gsStir = 1; gsNext = T + rnd(32, 50) } gsStir = Math.max(0, gsStir - dt / 6);
  g.fillStyle = '#fff';
  for (const q of GS) {
    const sw = gsStir * gsStir;
    q.x += (.05 * Math.sin(T * 1.1 + q.p) - q.y * 1.5 * sw + rnd(-.3, .3) * sw) * dt; q.y += (.085 * q.s * (1 - sw) + q.x * 1.5 * sw - .25 * sw) * dt;
    const rr = Math.hypot(q.x, q.y); if (rr > .9) { q.x *= .9 / rr; q.y *= .9 / rr }
    if (q.y > fl) { if (sw > .05) q.y = fl; else { q.x = rnd(-.8, .8); q.y = -Math.sqrt(Math.max(0, .81 - q.x * q.x)) * rnd(.7, 1) } }
    const z = q.s * 1.5; g.globalAlpha = (.5 + .35 * q.s / 1.25) * lerp(.85, 1, n); g.fillRect(cx + q.x * R - z / 2, cy + q.y * R - z / 2, z, z);
  }
  g.globalAlpha = 1;
}
function drawCarousel(n, t) {
  if (ALT === 9) return; if (ALT) return drawAlt(n, t, false);
  const bx = NP.carbox, f = ((t * 11) % 120) / 120 * 48, i0 = Math.floor(f) % 48, i1 = (i0 + 1) % 48, fr = f - Math.floor(f);
  if (n > .02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .16 * n; g.drawImage(warm, bx[0] - 30, bx[3] - 78, bx[2] - bx[0] + 60, 90); g.globalCompositeOperation = 'source-over' }
  if (n < .98) { sheetCell(A.carD, i0, bx, 1); sheetCell(A.carD, i1, bx, fr) }
  if (n > .02) { sheetCell(A.carN, i0, bx, n); sheetCell(A.carN, i1, bx, fr * n) }
  g.globalAlpha = 1;
}
function sleighLevel(d) { const m = d.getMonth(), day = d.getDate(); if (m !== 11 || day < 5 || day > 24) return 0; return clamp(Math.floor((day - 5) * 9 / 19 + 1e-6), 0, 9) }
let sleighLv = 0, sleighX = 0, slFrom = 0, slT0 = -1e9, slLanded = 0; const parcels = [];
/* The sleigh fills by the date, and one step more while you watch: when the parcel parade arrives, the elves lift their parcels in and the load grows.
   The step is remembered on this device, and the date catches up with it, so the load never shrinks. */
const slSeason = () => { const d = now(); return d.getMonth() === 11 && d.getDate() <= 24 };
const sleighShown = () => clamp(sleighLv + sleighX, 0, 9);
function sleighSync() { sleighX = 0; try { if (!slSeason()) localStorage.removeItem('np_sl'); else sleighX = clamp((+localStorage.getItem('np_sl') || 0) - sleighLv, 0, 1) } catch (e) {} }
function sleighMore() { if (!slSeason() || sleighX >= 1 || sleighLv >= 9) return false; slFrom = sleighShown(); sleighX = 1; slT0 = T; try { localStorage.setItem('np_sl', String(sleighShown())) } catch (e) {} return true }
/* The sleigh is dressed for Christmas step by step: garlands, bows and lamps from Dec 15, an arch with a star, bells and gold stars from Dec 18, lamps on the runners and the poles, a wreath and
   lanterns from Dec 22, and the great star on Christmas Eve. Each date's step and load is a rendered picture laid over the sleigh's part of the square (sleighd_*.webp, in a taller box than the plain loads);
   the page adds only light: every lamp glows and twinkles after dark, the lanterns glow warm, the star shines. */
const NSD = window.NPSD || null, dressOf = () => !NSD ? 0 : XD >= 24 ? 4 : XD >= 22 ? 3 : XD >= 18 ? 2 : XD >= 15 ? 1 : 0, SDO = {};
function sdLoad() { if (dressOf() < 1 || A.sdD || sdLoad.on) return; sdLoad.on = true; Promise.all([loadImg('sleighd_d' + SFX + '.webp?s=2&'), loadImg('sleighd_n' + SFX + '.webp?s=2&')]).then(([d, nn]) => { A.sdD = d; A.sdN = nn }).catch(() => { sdLoad.on = false }) }
function sdCol(dr, lv) { let best = -1, bd = 99; NSD.combos.forEach((c, i) => { if (c[0] !== dr) return; const d = Math.abs(c[1] - lv); if (d < bd) { bd = d; best = i } }); return best }
function drawSleighDressed(n, dr) {
  const lv = sleighShown(), f = clamp((T - slT0) / 1.8, 0, 1), bx = NSD.box, w = bx[2] - bx[0], h = bx[3] - bx[1], nc = NSD.combos.length, sw = A.sdD.width / nc, sh = A.sdD.height;
  const put = (l, a) => { const i = sdCol(dr, l); if (i < 0 || a <= 0) return; if (n < .98) { g.globalAlpha = a; g.drawImage(A.sdD, i * sw, 0, sw, sh, bx[0], bx[1], w, h) } if (n > .02) { g.globalAlpha = a * n; g.drawImage(A.sdN, i * sw, 0, sw, sh, bx[0], bx[1], w, h) } };
  if (f < 1) put(slFrom, 1); put(lv, f); g.globalAlpha = 1; if (n < .1) return;
  const o = SDO; g.globalCompositeOperation = 'lighter'; let k = 0;
  for (let st = 1; st <= dr; st++) { const L = NSD.bulbs[st] || []; for (let i = 0; i < L.length; i += (LITE ? 2 : 1), k++) { const q = L[i]; proj(q[0], q[1], q[2], o); const r = o.s * .2, tw = .6 + .4 * Math.sin(T * (2 + (k % 7) * .31) + k * 1.9); g.globalAlpha = n * tw * .8; g.drawImage(glint[q[3] + 1], o.x - r, o.y - r, 2 * r, 2 * r) } }
  if (dr >= 3 && NSD.stars[3]) for (const q of NSD.stars[3]) { proj(q[0], q[1], q[2], o); const r = o.s * (.75 + .05 * Math.sin(T * 5.7 + q[1])); g.globalAlpha = .5 * n; g.drawImage(warm, o.x - r, o.y - r, 2 * r, 2 * r) }
  { const q = NSD.stars[dr >= 4 ? 4 : 2]; if (dr >= 2 && q) { proj(q[0], q[1], q[2], o); const r = o.s * q[3] * (dr >= 4 ? 1.7 : 1.9) * (1 + .07 * Math.sin(T * 2.4)); g.globalAlpha = (dr >= 4 ? .6 : .5) * n; g.drawImage(glint[6], o.x - r, o.y - r, 2 * r, 2 * r);
      if (dr >= 4 && !LITE) for (let j = 0; j < 6; j++) { const a = T * .45 + j * 1.047, rr = o.s * q[3] * (1.9 + .4 * Math.sin(T * 1.3 + j)), v = .5 + .5 * Math.sin(T * 3.1 + j * 2.1), r2 = o.s * .09 * (.5 + v); g.globalAlpha = n * v * .8; g.drawImage(glint[0], o.x + Math.cos(a) * rr - r2, o.y + Math.sin(a) * rr * .85 - r2, 2 * r2, 2 * r2) } } }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
const SGONE = () => SLF || (XD === 24 && !!dpOn.sg);          /* the old picture of the sleigh is not drawn while it stands in front of the tree */          /* Christmas Eve: the sleigh stands on the runway at the stables */
function drawSleigh(n) {
  if (SGONE()) return;
  { const dr = dressOf(); if (dr > 0) { if (A.sdD && A.sdN) return drawSleighDressed(n, dr); sdLoad() } }
  const lv = sleighShown(), f = clamp((T - slT0) / 1.8, 0, 1), bx = NP.slbox, w = bx[2] - bx[0], h = bx[3] - bx[1], sw = A.slD.width / 10, sh = A.slD.height;
  const put = (l, a) => { if (!l || a <= 0) return; if (n < .98) { g.globalAlpha = a; g.drawImage(A.slD, l * sw, 0, sw, sh, bx[0], bx[1], w, h) } if (n > .02) { g.globalAlpha = a * n; g.drawImage(A.slN, l * sw, 0, sw, sh, bx[0], bx[1], w, h) } };
  if (f < 1) put(slFrom, 1); put(lv, f); g.globalAlpha = 1;
}
function drawParcel(x, y, s, k, a, n, rot) { bitDraw(BITK.parcel + k % 3, x, y, s / .5, rot, n, a, false, .35) }          // a wrapped parcel (0.5 m across in its picture), tumbling a little as it is lifted in
function loadParcel(e, i) {          // an elf lifts its parcel up and over the side of the sleigh
  if (!e.P.s) return; const bx = NP.slbox, lv = sleighShown();
  parcels.push({ x0: e.P.x, y0: e.P.y - e.P.s * 1.18, x1: bx[0] + (bx[2] - bx[0]) * (121 + rnd(-17, 17)) / 244, y1: bx[1] + (bx[3] - bx[1]) * (120 - lv * 7 + rnd(-7, 7)) / 224, t: -.28, d: rnd(.9, 1.15), s: Math.max(9, e.P.s * .27), h: e.P.s * rnd(.22, .34), k: [1, 0, 2][e.o % 3], rot: rnd(-.5, .5), i });
}
function stepParcels(dt, n) {
  for (let j = parcels.length - 1; j >= 0; j--) {
    const p = parcels[j]; p.t += dt; const u = clamp(p.t / p.d, 0, 1),          /* held up in both hands for a moment first */ e = u * u * (3 - 2 * u), x = p.x0 + (p.x1 - p.x0) * e, y = p.y0 + (p.y1 - p.y0) * e - Math.sin(Math.PI * u) * p.h;
    drawParcel(x, y, p.s * (1 - .3 * clamp((u - .78) / .22, 0, 1)), p.k, u > .86 ? 1 - (u - .86) / .14 : 1, n, p.rot * (1 - e));
    if (u >= 1) { parcels.splice(j, 1); slLanded++; snd.chime(PENT[2 + (p.i % 6)], 0, .7, .04); for (let k = 0; k < 7; k++) tsparks.push([p.x1 + rnd(-9, 9), p.y1 + rnd(-7, 7), rnd(-24, 24), rnd(-36, -2), 0, rnd(.6, 1.2), R() < .5 ? 2 : 0]);
      if (!parcels.length) { if (slLanded >= 2 && sleighMore()) { const bx = NP.slbox; for (let k = 0; k < 26; k++) tsparks.push([bx[0] + (bx[2] - bx[0]) * rnd(.3, .72), bx[1] + (bx[3] - bx[1]) * rnd(.3, .65), rnd(-30, 30), rnd(-46, -6), 0, rnd(.8, 1.7), R() < .5 ? 2 : 0]); snd.jingle(3, .03); buildTicker() } slLanded = 0 } }
  }
}
function drawSmoke(n, t, CH) {
  const img = n > .5 ? puffN : puffD;
  for (let i = 0; i < CH.length; i++) { const c = CH[i], pm = c[2]; if (i % 6 === 5 || (tier > 1 && i % 2)) continue;
    for (let k = 0; k < 4; k++) { const a = (t * .09 + i * .37 + k / 4) % 1, r = pm * (.28 + 1.5 * a), x = c[0] + pm * (wind * 2.6 * a * a + .3 * Math.sin(t * .7 + i + k * 2) * a), y = c[1] - pm * (.15 + 3.8 * a); g.globalAlpha = .3 * (1 - a) * Math.min(1, a * 8); g.drawImage(img, x - r, y - r, 2 * r, 2 * r) } }
  g.globalAlpha = 1;
}
const flakes = []; for (const [cnt, size, sp, al] of [[230, 2.6, 30, .62], [120, 4.2, 52, .74], [28, 9, 96, .5]]) for (let i = 0; i < cnt; i++) flakes.push({ x: R() * BW, y: R() * BH, s: size * rnd(.7, 1.3), v: sp * rnd(.75, 1.3), a: al * rnd(.6, 1), ph: R() * TAU, k: rnd(.6, 1.8) });
function drawSnow(n, t, dt) {
  const sn = STORY.snow, amt = (.62 + .38 * Math.sin(t / 70)) * Math.min(1.45, Math.max(1, sn)), day = 1 - n, big = 1 + Math.max(0, sn - 1) * .3, more = sn > 1.05 ? Math.min(tier ? 1 : 3, Math.round((sn - 1) * 2.6)) : 0; let fi = 0;          // more: when the story says it snows harder, every flake is joined by one to three more
  if (gustE > .02 && tier < 2) for (let k = 0; k < 14; k++) { const x = ((t * (430 + k * 23) + k * 311) % (BW + 900)) - 700, y = 40 + ((k * 197) % 960) + 26 * Math.sin(t * 1.7 + k); g.globalAlpha = gustE * (.26 + .06 * (k % 3)) * (1 - .2 * day); g.drawImage(flake, x, y, 760, 90 + (k % 4) * 36) }          // veils of blown snow sweeping across
  for (const f0 of flakes) { fi++; if ((sn < 1 && (fi * .618) % 1 > sn + gustE) || (tier > 1 && fi % 3)) continue; const f = f0; f.y += f.v * dt * (1 + gustE * .5); f.x += (wind * 46 + 16 * Math.sin(t * f.k + f.ph) + gustE * 330) * dt * f.v / 44; if (f.y > BH + 8) { f.y = -8; f.x = R() * BW } if (f.x > BW + 8) f.x = -8; else if (f.x < -8) f.x = BW + 8;
    g.globalAlpha = Math.min(1, f.a * amt * (1 - .3 * day) * (1 + gustE * 1.1)); const fw = f.s * big * (1 + gustE * 3.2); g.drawImage(flake, f.x - fw / 2, f.y - f.s * big / 2, fw, f.s * big); for (let e = 1; e <= more; e++) g.drawImage(flake, (f.x + 8 + e * 611) % (BW + 16) - 8 - fw / 2, (f.y + 8 + e * 367) % (BH + 16) - 8 - f.s * big / 2, fw, f.s * big); if (gustE > .15) g.drawImage(flake, (f.x + 960) % BW - fw / 2, (f.y + 380) % BH - f.s * big / 2, fw, f.s * big) }
  g.globalAlpha = 1;
}
/* The clock tower is the countdown to Christmas. Its big dial shows the whole countdown in gold: the days left as a big number with the word DAYS, and under it the hours, minutes and seconds ticking
   (a gold star on Christmas Day). Every number is a small picture made with the tower itself, laid on the empty blue dial: one per day number, and one per digit for each of the six places of the time. Round the rim sit 24 hour gems: all of them glow at midnight and they go out one by one, clockwise from the top,
   as the day's hours pass. At midnight the day number changes with a ring of the bells and a shower of sparks. A soft light breathes over the number, the star on the spire
   twinkles and lets a little stardust fall. Everything the page adds here is light; the tower, the dial, the numbers and the star are part of the picture. */
const CDB = { box: [654.0, 363.75, 781.5, 489.75], c: [718.27, 426.97], rx: [729.83, 426.69], uy: [717.86, 415.49], star: [698.76, 117.15], gems: [[722.78, 380.47], [734.78, 383.49], [745.55, 389.45], [754.4, 397.91], [760.75, 408.28], [764.21, 419.85], [764.56, 431.85], [761.79, 443.49], [756.1, 454.0], [747.86, 462.71], [737.6, 469.03], [725.99, 472.54], [713.79, 472.98], [701.81, 470.29], [690.88, 464.62], [681.74, 456.33], [675.04, 445.97], [671.29, 434.24], [670.77, 421.95], [673.52, 409.98], [679.37, 399.17], [687.9, 390.29], [698.5, 383.96], [710.41, 380.62]], slots: [[687.0, 442.5, 697.5, 457.5], [696.0, 442.5, 706.5, 457.5], [709.5, 441.75, 720.0, 456.75], [718.5, 441.75, 729.0, 456.75], [731.25, 441.0, 741.75, 456.0], [739.5, 441.0, 750.0, 456.0]] }, cdDust = []; let cdS = null, cdShown = -2, cdPrev = -1, cdFlip = -1, cdDustT = 0, cdDig = '';
async function cdLoad() { if (cdS) return; try { const CV = '?c=3&', [n, d, tn, td] = await Promise.all(['cd_n' + SFX, 'cd_d' + SFX, 'cdt_n', 'cdt_d'].map(f => loadImg(f + '.webp' + CV))); cdS = { n, d, tn, td } } catch (e) { cdS = null } }          /* if the numbers do not arrive, the dial stays empty and the gems still count the hours */
/* what the dial shows: s = -1 nothing (more than 24 days to go, or after Christmas Day), 0..24 the full days left, 25 the star (Christmas Day); dg = the six digits of hours, minutes and seconds left today */
function cdNow() { const d = daysToXmas(); if (d <= 0) return { s: 25, hrs: 24, dg: '' }; if (d >= 25) return { s: -1, hrs: 24, dg: '' };
  const sec = Math.floor(d * 86400 + 1e-6), r = sec % 86400, p = v => String(v).padStart(2, '0'); return { s: Math.floor(sec / 86400), hrs: r / 3600 || 24, dg: p(Math.floor(r / 3600)) + p(Math.floor(r % 3600 / 60)) + p(r % 60) } }
function cdCell(v, a, n) { if (!cdS || v < 0 || v > 25 || a <= .01) return; const b = CDB.box, cw = cdS.n.width / 6, ch = cdS.n.height / 5, sx = (v % 6) * cw, sy = Math.floor(v / 6) * ch;
  g.globalAlpha = a; g.drawImage(cdS.n, sx, sy, cw, ch, b[0], b[1], b[2] - b[0], b[3] - b[1]); if (n < .98) { g.globalAlpha = a * (1 - n); g.drawImage(cdS.d, sx, sy, cw, ch, b[0], b[1], b[2] - b[0], b[3] - b[1]) } g.globalAlpha = 1 }
/* the ticking row: six little pictures, one per place, each showing its digit */
function cdTime(dg, a, n) { if (!cdS || dg.length !== 6 || a <= .01) return; const cw = cdS.tn.width / 6, ch = cdS.tn.height / 10;
  for (let k = 0; k < 6; k++) { const b = CDB.slots[k], sy = (dg.charCodeAt(k) - 48) * ch; g.globalAlpha = a; g.drawImage(cdS.tn, k * cw + 1, sy + 1, cw - 2, ch - 2, b[0], b[1], b[2] - b[0], b[3] - b[1]);
    if (n < .98) { g.globalAlpha = a * (1 - n); g.drawImage(cdS.td, k * cw + 1, sy + 1, cw - 2, ch - 2, b[0], b[1], b[2] - b[0], b[3] - b[1]) } } g.globalAlpha = 1 }
const cdDays = v => v >= 0 && v <= 24;
function drawCountdown(n, t, dt) {
  if (!CDB.gems.length) return; const q = cdNow(), cx = CDB.c[0], cy = CDB.c[1], ul = Math.hypot(CDB.uy[0] - cx, CDB.uy[1] - cy), nl = .45 + .55 * n;
  if (cdShown === -2) cdShown = q.s; else if (q.s !== cdShown && cdFlip < 0) { cdPrev = cdShown; cdShown = q.s; cdFlip = 0; if (state === 'live') { clockChime(); for (let i = 0; i < 46; i++) { const a = R() * TAU, v = rnd(26, 90); csparks.push([cx + Math.cos(a) * ul * 3.6, cy + Math.sin(a) * ul * 3.6, Math.cos(a) * v, Math.sin(a) * v - 20, 0, rnd(1, 2.4), R() < .5 ? 2 : 0]) } } }
  let u = 1; if (cdFlip >= 0) { cdFlip += dt; u = smooth(Math.min(1, cdFlip / 2.6)); if (cdFlip >= 2.6) cdFlip = -1 }
  const BIGC = XD >= 21 ? 1.2 : 1; if (BIGC > 1) { g.save(); g.translate(cx, cy); g.scale(BIGC, BIGC); g.translate(-cx, -cy) }          /* Dec 21 on: the sleeps left are shown larger and brighter */
  if (u < 1) cdCell(cdPrev, 1 - u, n); cdCell(cdShown, u, n); cdDig = q.dg;
  if (cdDays(cdShown) && q.dg) cdTime(q.dg, u < 1 && !cdDays(cdPrev) ? u : 1, n);
  if (BIGC > 1) g.restore();
  g.globalCompositeOperation = 'lighter';
  /* the number's own light on the dial, breathing slowly; brighter for a moment when the number changes */
  const br = (.1 + .035 * Math.sin(t * .8)) * nl * (BIGC > 1 ? 2.2 : 1) + (cdFlip >= 0 ? .3 * Math.sin(Math.PI * Math.min(1, cdFlip / 2.6)) : 0), rr = ul * 4.3; g.globalAlpha = br; g.drawImage(warm, cx - rr, cy - rr, 2 * rr, 2 * rr);
  /* the hour gems */
  const passed = 24 - q.hrs, gr = ul * .62;
  for (let i = 0; i < 24; i++) { const L = cdFlip >= 0 ? 1 : clamp(i + 1 - passed, 0, 1); if (L <= .01) continue; const p = CDB.gems[i], tw = L < 1 ? .55 + .45 * Math.sin(t * 2.2) : .86 + .14 * Math.sin(t * 1.7 + i * 1.3);
    g.globalAlpha = .8 * L * tw * nl; g.drawImage(warm, p[0] - gr * 2.2, p[1] - gr * 2.2, gr * 4.4, gr * 4.4); g.globalAlpha = .7 * L * tw * nl; g.drawImage(glint[2], p[0] - gr, p[1] - gr, gr * 2, gr * 2) }
  /* the star on the spire and its stardust */
  const sx = CDB.star[0], sy = CDB.star[1], stw = .6 + .25 * Math.sin(t * 1.9) + .15 * Math.sin(t * 5.3 + 1), sr = ul * 3.1; g.globalAlpha = .5 * stw * nl; g.drawImage(warm, sx - sr, sy - sr, 2 * sr, 2 * sr);
  g.globalAlpha = .55 * stw * nl; g.drawImage(glint[2], sx - sr * .5, sy - sr * .5, sr, sr);
  cdDustT -= dt; if (cdDustT <= 0 && cdDust.length < 26) { cdDustT = rnd(.25, .7); cdDust.push([sx + rnd(-ul, ul), sy + rnd(-ul * .6, ul * .8), rnd(-5, 5), rnd(3, 9), 0, rnd(3.2, 6), R() * TAU]) }
  for (let j = cdDust.length - 1; j >= 0; j--) { const p = cdDust[j]; p[4] += dt; if (p[4] > p[5]) { cdDust.splice(j, 1); continue } p[0] += (p[2] + wind * 5) * dt; p[1] += p[3] * dt; const a = Math.sin(Math.PI * p[4] / p[5]) * (.45 + .55 * Math.abs(Math.sin(p[4] * 4 + p[6])));
    g.globalAlpha = a * .8 * nl; g.drawImage(glint[2], p[0] - 3, p[1] - 3, 6, 6) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

/* ---------- the river: brighter water with ripples that drift downstream ---------- */
let WAT = null;
const noiseTex = (gx, gy) => {          // soft, tileable noise, 256 x 64
  const grid = new Float32Array(gx * gy), t = new Uint8Array(256 * 64); for (let i = 0; i < grid.length; i++) grid[i] = R();
  for (let y = 0; y < 64; y++) for (let x = 0; x < 256; x++) { const fx = x / 256 * gx, fy = y / 64 * gy, x0 = Math.floor(fx), y0 = Math.floor(fy), ax = smooth(fx - x0), ay = smooth(fy - y0), x1 = (x0 + 1) % gx, y1 = (y0 + 1) % gy;
    t[y * 256 + x] = 255 * lerp(lerp(grid[y0 * gx + x0], grid[y0 * gx + x1], ax), lerp(grid[y1 * gx + x0], grid[y1 * gx + x1], ax), ay) }
  return t;
};
function buildWater() {
  const tx = Mi[0][3], ty = Mi[1][3], tz = Mi[2][3], isW = new Uint8Array(BW * (BH - DY0)), Uf = new Float32Array(BW * (BH - DY0)), Vf = new Float32Array(BW * (BH - DY0)); let x0 = BW, y0 = BH, x1 = 0, y1 = 0;
  for (let y = DY0 + 300; y < BH; y++) for (let x = 0; x < BW; x++) { const i = (y - DY0) * BW + x, dz = DEP[i] / 65535 * 1500; if (dz > 120) continue;
    const a = (x + .5 - BW / 2) / F * dz - tx, b = -(y + .5 - BH / 2) / F * dz - ty, c = -dz - tz, X = Mi[0][0] * a + Mi[1][0] * b + Mi[2][0] * c, Y = Mi[0][1] * a + Mi[1][1] * b + Mi[2][1] * c, Z = Mi[0][2] * a + Mi[1][2] * b + Mi[2][2] * c, v = Y - riverY(X);
    if (Z > -.83 && Z < -.705 && Math.abs(v) < 2.75) { isW[i] = 1; Uf[i] = X; Vf[i] = v; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } }
  if (x1 <= x0) return; const w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h, M = new Uint8Array(n), U = new Float32Array(n), V = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y + y0 - DY0) * BW + x + x0; if (!isW[i]) continue; let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += isW[i + dy * BW + dx] || 0; const k = y * w + x; M[k] = Math.round(255 * c / 9); U[k] = Uf[i]; V[k] = Vf[i] }
  const c = mk(w, h), x = c.getContext('2d'); WAT = { x0, y0, w, h, M, U, V, c, x, im: x.createImageData(w, h), a: noiseTex(64, 21), b: noiseTex(16, 6) };
}
function samp(tx, fx, fy) { const ix = Math.floor(fx), iy = Math.floor(fy), rx = fx - ix, ry = fy - iy, x0 = ix & 255, x1 = (ix + 1) & 255, y0 = (iy & 63) * 256, y1 = ((iy + 1) & 63) * 256; return (tx[y0 + x0] * (1 - rx) + tx[y0 + x1] * rx) * (1 - ry) + (tx[y1 + x0] * (1 - rx) + tx[y1 + x1] * rx) * ry }
function drawWater(n, t) {
  if (!WAT) return; const { w, h, M, U, V, im, a: ta, b: tb } = WAT, d = im.data;
  if ((LITE || tier) && WAT.t !== undefined && t - WAT.t < (tier > 1 ? .3 : .13) && t >= WAT.t) { g.globalAlpha = 1; g.drawImage(WAT.c, WAT.x0, WAT.y0); return } WAT.t = t;
  const br = lerp(92, 26, n), bg = lerp(178, 96, n), bb = lerp(222, 150, n), hr = lerp(226, 176, n), hg = lerp(244, 232, n), hb = lerp(255, 250, n), baseA = lerp(.56, .5, n);
  for (let k = 0, j = 0; k < w * h; k++, j += 4) { const m = M[k]; if (!m) { d[j + 3] = 0; continue }
    const u = U[k], v = V[k], sp = 1 - .5 * v * v / 7.3, na = samp(ta, u * 3.4 - t * 4.1 * sp, v * 12 + 33 + Math.sin(u * .55) * 4), nb = samp(tb, u * 1.5 - t * 2 * sp + 91, v * 4 + 40);
    let r = (na * .7 + nb * .5) / 255 - .68; r = r < 0 ? 0 : r > .22 ? .85 : r / .22 * .85; const sw = nb / 255 * .3;
    d[j] = br + (hr - br) * r + 20 * sw; d[j + 1] = bg + (hg - bg) * r + 26 * sw; d[j + 2] = bb + (hb - bb) * r + 24 * sw; d[j + 3] = m * (baseA + (.92 - baseA) * r) }
  WAT.x.putImageData(im, 0, 0); g.globalAlpha = 1; g.drawImage(WAT.c, WAT.x0, WAT.y0);
}

/* ---------- life in the river: a seal comes up for a look round, swims a little way and dives again; now and then a fish jumps ---------- */
const RIV = { seal: null, next: 0, fish: null, fnext: 0, rings: [], last: 0, pts: null };
const BOATS = [[690, 938, 905, 985]];          // the landing stage by the bridge (the moored gift boats are gone: boats move now)
function waterOK(x, y, r) {
  if (y > BH - 66 || (x < 450 && y > 1004) || BOATS.some(b => x > b[0] - r && x < b[2] + r && y > b[1] - r && y < b[3] + r)) return false;
  const D = C1.DEP; if (!D) return true; const at = (px, py) => D[(Math.round(py) - C1.DY0) * BW + Math.round(px)], d0 = at(x, y), tol = 65535 * 2.5 / 1500; if (!(d0 > 0)) return false;
  for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [-r, -r * .8], [r, -r * .8], [0, r * .5]]) if (Math.abs(at(x + dx, y + dy) - d0) > tol) return false; return true;
}
function riverPts() { if (!RIV.pts) RIV.pts = (NP.water || []).filter(p => waterOK(p[0], p[1], 11)); return RIV.pts }
const ring = (x, y, r, a) => RIV.rings.push([x, y, r, a, 0]);
const waterAt = (x, y) => { if (!WAT) return true; const i = Math.round(x) - WAT.x0, j = Math.round(y) - WAT.y0; return i >= 0 && j >= 0 && i < WAT.w && j < WAT.h && WAT.M[j * WAT.w + i] > 0 };
function sealPts() { if (!RIV.sp) { const P = riverPts(); for (const up of [20, 14, 9, 0]) { RIV.sp = P.filter(p => waterAt(p[0], p[1] - up) && waterAt(p[0] - 10, p[1] - up * .5) && waterAt(p[0] + 10, p[1] - up * .5)); if (RIV.sp.length >= 6) break } } return RIV.sp }          // places with open water behind them, so the seal is seen against the river and not against the far wall
function sealUp() {
  const P = riverPts(), S_ = sealPts(); if (RIV.seal || P.length < 2 || BQ.list.length) return false;          /* not while a boat is on the water */
  for (let k = 0; k < 40; k++) { const a = k < 28 && S_.length ? pick(S_) : pick(P), b = k < 14 && S_.length ? pick(S_) : pick(P), dx = b[0] - a[0];          /* open water at both ends if it can be had, then at the start, then anywhere in the river */ if (Math.abs(dx) < 45 || Math.abs(dx) > 230 || (a[0] < 900) !== (b[0] < 900)) continue; let ok = true; for (let u = .1; u < 1 && ok; u += .1) ok = waterOK(a[0] + dx * u, a[1] + (b[1] - a[1]) * u, 6);
    if (!ok) continue; RIV.seal = { x: a[0], y: a[1], ax: a[0], ay: a[1], bx: b[0], by: b[1], t: 0, ph: 0, dir: Math.sign(dx), look: rnd(2.4, 3.8), swim: Math.hypot(dx, b[1] - a[1]) / 26, s: 10 + (a[1] - 950) * .04 }; ring(a[0], a[1], 4, .7); snd.chime(659.25, 0, .18, .018); return true }
  return false;
}
/* ---------- boats on the stream. They are poled along the middle of the water, under the bridge, in from behind the houses at one end and out behind them at the other.
   Now and then one puts in at the landing stage by the bridge: a gift boat, whose parcels two elves come down the steps to fetch and carry up to the sleigh;
   or a ferry, which sets two elves ashore and takes two others away. The hulls, the presents and the elf with the pole are rendered pieces (boats.py),
   photographed the way this camera sees a boat at thirteen places along the stream; the page picks the pictures for where the boat is. Ripples are drawn here. ---------- */
const NBT = window.NPB || null, BQ = { list: [], next: 0, visit: null, n: 0, o: {}, crew: [] };
const bsy = x => -12 + 1.6 * Math.sin(x / 13), bth = x => Math.atan(1.6 / 13 * Math.cos(x / 13)), LAND_X = -6.45, LOFF = 1.3, LPL = 2.22, lpt = (x, off, z) => [x, bsy(x) + off, z];
const LDOWN = () => [lpt(-3.0, 3.5, 0), lpt(-3.0, 2.86, .3), lpt(-3.2, LPL, .3), lpt(-3.4, LPL, .3), lpt(-4.6, LPL, -.45)];          // from the promenade, over the kerb, down the five steps to the deck of the landing stage
const bpt = (b, bx, by) => { const th = bth(b.x) + (b.hd < 0 ? Math.PI : 0), c = Math.cos(th), s = Math.sin(th); return [b.x + bx * c - by * s, bsy(b.x) + b.off + bx * s + by * c] };
function rgo(e, pts, v) { e.wp3 = pts; e.wi = 0; e.v = v || 1; e.state = 'walk'; e.mv = null }
function rwalk(e, dt) { const w = e.wp3[e.wi]; if (!w) { e.state = 'idle'; e.sp = 0; return true } const dx = w[0] - e.x, dy = w[1] - e.y, dz = w[2] - e.pz, d = Math.hypot(dx, dy, dz), st = e.v * dt; e.state = 'walk'; e.sp = e.v; if (Math.hypot(dx, dy) > .04) turn(e, Math.atan2(dy, dx), dt);
  if (d <= st) { e.x = w[0]; e.y = w[1]; e.pz = w[2]; if (++e.wi >= e.wp3.length) { e.state = 'idle'; e.sp = 0; return true } } else { e.x += dx / d * st; e.y += dy / d * st; e.pz += dz / d * st; e.dist += st } return false }
function rtake(e) { e.riv = true; e.busy = true; e.pz = e.pz || 0; e.wave = e.talk = e.waveNext = false; e.face = null; e.mv = null; e.sp = 0; if (e.spot) { e.spot.busy = false; e.spot = null } if (!BQ.crew.includes(e)) BQ.crew.push(e) }
function rfree(e, carry) { const i = BQ.crew.indexOf(e); if (i >= 0) BQ.crew.splice(i, 1); e.riv = false; e.rv = null; e.pz = 0; e.mv = null; e.carry = !!carry; e.drop = false; e.state = 'idle'; e.sp = 0; freeElf(e); e.t = .3 }
function rgone(e) { const i = BQ.crew.indexOf(e); if (i >= 0) BQ.crew.splice(i, 1); e.riv = false; e.rv = null; e.pz = 0; e.mv = null; e.busy = false; e.carry = false; e.state = 'gone'; e.t = rnd(4, 12) }
function boatNew(hd, x, col, cargo) { const b = { x, hd, col, cargo, off: NBT.lane, v: rnd(1.15, 1.35), pp: R(), st: 'go', t: 0, wk: 0, P: {}, tm: -1, tr: 0, tg: 0, tb: 0, bob: R() * 9, pass: [] }; BQ.list.push(b); return b }
function boatsReset() { for (const e of BQ.crew.slice()) { e.riv = false; e.rv = null; e.pz = 0 } BQ.crew.length = 0; BQ.list.length = 0; BQ.visit = null; BQ.next = T + rnd(50, 80); BQ.want = T + 5 }
const boatsOK = () => !!(NBT && A.boats && tier <= 1), treeBoatOK = () => !!(NBT && NBT.tree) && XD >= 16;
/* a boat puts in at the landing stage. first: it is already on the water when the camera opens */
function boatVisit(first) {
  if (!boatsOK() || BQ.visit || BQ.list.length || santaDue() || !mvOK()) return false; const kind = BQ.n++ % 2 ? 'ferry' : 'gifts', b = boatNew(1, first ? -20.5 : -35.5, kind === 'ferry' ? 1 + (BQ.n >> 1) % 2 : 0, kind === 'gifts' ? 2 : 0), V = BQ.visit = { b, kind, t: 0, A: [], F: [], go: false, cued: false };
  if (kind === 'ferry') { const P = elves.filter(e => e.state === 'gone' && !e.q && !e.temp && !e.riv && e.path !== undefined).slice(0, 2);          // two who were away come back by boat
    P.forEach((e, k) => { rtake(e); e.state = 'idle'; e.carry = false; e.drop = false; e.leaving = false; e.o = e.o % 5; e.rv = { role: 'A', k, st: 'ride', sx: k ? -.5 : .4 }; e.h = bth(b.x); V.A.push(e) }) }
  const top = LDOWN()[0], S = spare(elves).filter(e => !e.spot || true).sort((p, q) => Math.hypot(p.x - top[0], p.y - top[1]) - Math.hypot(q.x - top[0], q.y - top[1]));
  for (const e of S) { if (V.F.length >= 2) break; const k = V.F.length, g_ = gateOf(top[0] + (k ? 1.1 : -.1), top[1] + .5 + k * .5); if (kind === 'gifts' && e.o > 2) continue; if (sendElfK(C1, e, g_[0], g_[1], -Math.PI / 2, 0)) { e.rv = { role: kind === 'gifts' ? 'F' : 'B', k, st: 'come', sx: k ? -.5 : .4 }; V.F.push(e) } }
  return true }
function stepBoats(dt) {
  if (!NBT) return; if (!boatsOK()) { if (BQ.list.length || BQ.crew.length) boatsReset(); return }
  if (BQ.want && T < BQ.want) { if (treeBoatOK() && boatsOK() && !BQ.visit && !BQ.list.length && !santaDue()) { const b = boatNew(1, -21.5, 0, 0); b.tree = true; BQ.want = 0; BQ.next = T + rnd(120, 160) } else if (boatVisit(true)) BQ.want = 0 }          /* a boat is on the water from the moment the camera opens */
  if (!BQ.visit && !BQ.list.length && T > BQ.next && !santaDue()) { const hd = R() < .5 ? 1 : -1, tb = treeBoatOK() && (BQ.tn = (BQ.tn || 0) + 1) % 3 === 0, b = boatNew(hd, hd > 0 ? -35.5 : 36.5, tb ? 0 : Math.floor(R() * 3), tb ? 0 : R() < .6 ? 2 : 0); b.tree = tb; BQ.next = T + rnd(55, 95) / clamp(STORY.pace || 1, .5, 2) }
  const V = BQ.visit;
  for (let i = BQ.list.length - 1; i >= 0; i--) { const b = BQ.list[i]; b.t += dt; b.bob += dt; let v = 0;
    if (b.st === 'go' || b.st === 'in' || b.st === 'out') { const pp0 = b.pp; b.pp = (b.pp + dt / 2.7) % 1; if (b.pp < pp0 && Math.abs(b.x) > 3.6) { const w = bpt(b, -1.6, (b.hd > 0 ? -1 : 1) * .5), o = BQ.o; C1.proj(w[0], w[1], NBT.wz, o); if (o.x > 0 && o.x < BW && waterAt(o.x, o.y)) ring(o.x, o.y, 2, .6) } const push = b.pp < .58 ? Math.sin(Math.PI * b.pp / .58) : 0; v = b.v * (.72 + .56 * push) }          /* it surges a little with each push of the pole */
    if (b.st === 'go') { b.x += b.hd * v * dt; if (V && V.b === b && !V.go && b.x >= LAND_X - 6.5) { b.st = 'in'; b.t = 0 } if (b.x > 37 || b.x < -36) { for (const e of b.pass.slice()) rgone(e); b.pass.length = 0; BQ.list.splice(i, 1); if (V && V.b === b) { BQ.visit = null; BQ.next = T + rnd(35, 60) } continue } }
    else if (b.st === 'in') { const rem = LAND_X - b.x; b.off = lerp(NBT.lane, LOFF, smooth(1 - rem / 6.5)); b.x += Math.min(rem, clamp(rem * .55, .1, v) * dt); if (rem < 1.1) b.pp = lerp(b.pp, b.pp < .5 ? 0 : 1, Math.min(1, dt * 3)); if (rem < .03) { b.x = LAND_X; b.st = 'moored'; b.t = 0; b.pp = 0; snd.jingle(2, .02); snd.chime(1318.51, .25, 1.7, .05); snd.chime(1318.51, .8, 1.9, .042); for (const bx of [1.25, -1.35, 0]) { const w = bpt(b, bx, .6), o = BQ.o; C1.proj(w[0], w[1], NBT.wz, o); if (waterAt(o.x, o.y)) ring(o.x, o.y, 2.5, .5) } }          /* the landing bell rings twice, and the water slaps between the hull and the posts */ }
    else if (b.st === 'out') { const u = smooth(b.t / 4.5); b.off = lerp(LOFF, NBT.lane, u); b.x += v * smooth(b.t / 3) * dt; if (b.t > 4.5) b.st = 'go' }
    if (v > .3) { b.wk += dt; if (b.wk > .34) { b.wk = 0; const s_ = bpt(b, -1.7, 0), o = BQ.o; C1.proj(s_[0], s_[1], NBT.wz, o); if (Math.abs(b.x) > 3.6 && o.x > 0 && o.x < BW) ring(o.x, o.y, 3.5, .32) } }
    b.bt = (b.bt === undefined ? rnd(.5, 3) : b.bt) - dt; if (b.bt <= 0 && tier < 1 && breaths.length < 60) { b.bt = rnd(2.4, 4); const th = bth(b.x) + (b.hd < 0 ? Math.PI : 0), w = bpt(b, NBT.stern + .14, .05); breaths.push({ x: w[0], y: w[1], z: NBT.hullz + NBT.deck + 1.0, vx: Math.cos(th) * .2 + wind * .25, vy: Math.sin(th) * .2, t: 0, k: 1 }) }          /* the pilot's breath in the cold */
    for (let j = b.pass.length - 1; j >= 0; j--) if (!b.pass[j].rv) b.pass.splice(j, 1);
    for (const e of b.pass) { const p = bpt(b, e.rv.sx, 0); e.x = p[0]; e.y = p[1]; e.pz = NBT.hullz + NBT.deck + .012 * Math.sin(b.bob * 1.7); e.state = 'idle'; e.sp = 0; turn(e, bth(b.x) + (b.hd < 0 ? Math.PI : 0), dt) } }
  if (!BQ.visit) return; const b = V.b; V.t += dt; if (!V.cued && b.st === 'in') { V.cued = true; camCue('0', 'boat') }
  const moored = b.st === 'moored', spot = e => lpt(LAND_X + e.rv.sx, LPL - .02, -.45), deck = e => { const p = bpt(b, e.rv.sx, 0); return [p[0], p[1], NBT.hullz + NBT.deck] }, up = e => { const p = LDOWN().reverse(), g_ = gateOf(p[p.length - 1][0] + rnd(-.6, .9), p[p.length - 1][1] + 1.2); p.push([g_[0], g_[1], 0]); return p };
  for (const e of V.A.concat(V.F)) { const r = e.rv; if (!r) continue; r.t = (r.t || 0) + dt;
    if (e.riv) { e.bt = (e.bt === undefined ? rnd(0, 3.5) : e.bt) - dt; if (e.bt <= 0 && tier < 1 && breaths.length < 60) { e.bt = rnd(2.6, 4.6); breaths.push({ x: e.x + Math.cos(e.h) * .13, y: e.y + Math.sin(e.h) * .13, z: (e.pz || 0) + .98, vx: Math.cos(e.h) * .22 + wind * .25, vy: Math.sin(e.h) * .22, t: 0, k: 1 }) } }
    if (r.st === 'ride') { if (!b.pass.includes(e)) b.pass.push(e); if (moored && b.t > 1 + r.k * 1.7) { b.pass.splice(b.pass.indexOf(e), 1); r.st = 'off'; rgo(e, [spot(e)].concat(up(e)), .95) } }          /* a step across to the landing stage, then up the steps into the square */
    else if (r.st === 'off' || r.st === 'up') { if (rwalk(e, dt)) rfree(e, r.st === 'up' && e.carry) }
    else if (r.st === 'come') { if (!elves.includes(e) || e.kill) { e.rv = null; continue } const clear = V.A.every(a => !a.rv || (a.rv.st !== 'ride' && a.wi >= 3));          /* those coming down wait at the top until the ones coming up are past */
      const f0 = V.F[0].rv; if (e.state === 'idle' && clear && (V.kind === 'ferry' ? moored && b.t > 2 : b.x > -19) && (r.k === 0 || !f0 || (f0.st !== 'come' && (f0.st !== 'down' || f0.t > 2.4)))) { rtake(e); r.st = 'down'; r.t = 0; rgo(e, LDOWN().concat([spot(e)]), .95) }
      else if (V.t > 80) { freeElf(e); e.rv = null } }
    else if (r.st === 'down') { if (rwalk(e, dt)) { r.st = 'wait'; r.t = 0 } }
    else if (r.st === 'wait') { turn(e, -Math.PI / 2, dt); if (!moored || r.t < .4) continue;
      if (r.role === 'F') { if (b.cargo > 0 && !V.F.some(q => q !== e && q.rv && q.rv.st === 'pick')) { r.st = 'pick'; r.t = 0; r.took = false } else if (b.cargo <= 0) { r.st = 'up'; rgo(e, up(e), .95) } }
      else { r.st = 'board'; rgo(e, [deck(e)], .8) } }
    else if (r.st === 'pick') { const u = r.t / 1.9; turn(e, -Math.PI / 2, dt); e.mv = { k: 'bend', f: 11 * (1 - clamp(u, 0, 1)) }; if (!r.took && u > .45) { r.took = true; b.cargo--; if (e.P && e.P.s > 0) for (let k = 0; k < 6; k++) tsparks.push([e.P.x + rnd(-5, 5), e.P.y - e.P.s * .45 + rnd(-4, 4), rnd(-16, 16), rnd(-22, -4), 0, rnd(.5, 1.0), R() < .5 ? 2 : 0]) } if (u >= 1) { e.mv = null; e.carry = true; r.st = 'up'; rgo(e, up(e), .82) } }          /* bends, lifts a parcel out of the boat, and carries it up to the sleigh */
    else if (r.st === 'board') { if (rwalk(e, dt)) { r.st = 'aboard'; b.pass.push(e) } }
  }
  if (moored && !V.go) { const F = V.F.filter(e => e.rv), offA = V.A.every(e => !e.rv || e.rv.st !== 'ride');
    const done = V.kind === 'gifts' ? (b.cargo <= 0 || !F.length || F.every(e => !e.rv)) && F.every(e => !e.rv || (e.rv.st === 'up' && e.wi >= 1) || e.rv.st === 'come') && (b.cargo <= 0 || b.t > 45) : offA && F.every(e => !e.rv || e.rv.st === 'aboard') && b.t > 4;
    if (done || b.t > 75) { V.go = true; b.st = 'out'; b.t = 0; for (const e of F) if (e.rv && e.rv.st === 'come') { freeElf(e); e.rv = null } } } }
const BOA = { P: {}, tm: -1, tr: 0, tg: 0, tb: 0 }, BHC = ['214,46,40', '44,160,78', '58,104,214'];
function boatWater(b, P, n) {          /* what the water does round a boat: the hull's colour and its lamps lie broken on the water beside it, foam curls back from the bow, the lantern lays a pool of light */
  const Bn = NBT, o = BQ.o, s = P.s, near = b.hd > 0 ? -1 : 1, q = LITE ? 2 : 1;
  const dash = (bx, by, len, col, a) => { const w = bpt(b, bx, by); proj(w[0], w[1], Bn.wz, o); if (!waterAt(o.x - len * .4, o.y) || !waterAt(o.x + len * .4, o.y)) return; g.globalAlpha = a; g.fillStyle = col; g.fillRect(o.x - len / 2, o.y - .65, len, 1.3) };
  for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i += q) dash(-1.45 + i * .56 + .1 * Math.sin(T * 2.3 + i * 1.7 + j * 2.1), near * (.68 + .17 * j), s * (.46 - .09 * j), 'rgb(' + BHC[b.col] + ')', (.22 - .05 * j) * (1 - .4 * n));
  if (n > .12) { g.globalCompositeOperation = 'lighter';
    const lw = bpt(b, Bn.lamp[0] - .1, near * .55); proj(lw[0], lw[1], Bn.wz, o); if (waterAt(o.x, o.y)) { const r = s * 1.5; g.globalAlpha = .34 * n; g.drawImage(warm, o.x - r, o.y - r * .34, 2 * r, r * .68) }
    for (let i = 0; i < 5; i++) dash(Bn.lamp[0] + .06 * Math.sin(T * 3.1 + i * 2), near * (.22 + .2 * i), s * (.24 - .035 * i), 'rgb(255,196,120)', n * (.5 - .08 * i) * (.6 + .4 * Math.sin(T * 5 + i * 1.9)));
    const L = Bn.bulbs || []; for (let i = 0; i < L.length; i += 2 * q) { const u = L[i]; if (u[1] * near < 0) continue; const c = GC[u[3] + 1]; dash(u[0], near * (Math.abs(u[1]) + .2 + .05 * Math.sin(T * 2.7 + i)), s * .1, 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')', n * .42 * (.55 + .45 * Math.sin(T * 4 + i * 1.3))) }
    if (b.tree) for (let i = 0; i < 7; i++) { const c = GC[1 + (i % 5)]; dash(.05 + (i - 3) * .17, near * (.72 + .11 * (i % 3) + .04 * Math.sin(T * 2.2 + i)), s * .1, 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')', n * .45 * (.55 + .45 * Math.sin(T * 3.6 + i * 1.7))) }
    g.globalCompositeOperation = 'source-over' }
  if (b.st !== 'moored') { g.strokeStyle = n > .5 ? 'rgb(200,230,255)' : 'rgb(255,255,255)'; g.lineWidth = 1.4;          /* the bow wave */
    for (const k of [-1, 1]) { let px = 0, py = 0; for (let i = 0; i <= 5; i++) { const u = i / 5, w = bpt(b, 2.04 - 1.5 * u, k * (.1 + .66 * Math.sqrt(u) + .04 * Math.sin(T * 6 + i))); proj(w[0], w[1], Bn.wz, o); if (i && waterAt(o.x, o.y) && waterAt(px, py)) { g.globalAlpha = (n > .5 ? .5 : .7) * (1 - u * .7); g.beginPath(); g.moveTo(px, py); g.lineTo(o.x, o.y); g.stroke() } px = o.x; py = o.y } } }
  g.globalAlpha = 1 }
function boatBulbs(b, n, side) {          /* the string of lamps along each side glows and twinkles after dark; side: -1 the far side, 1 the near side */
  const L = NBT.bulbs; if (!L || n < .12) return; const o = BQ.o, near = b.hd > 0 ? -1 : 1; g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < L.length; i += (LITE ? 2 : 1)) { const u = L[i]; if ((u[1] * near > 0 ? 1 : -1) !== side) continue; const w = bpt(b, u[0], u[1]); proj(w[0], w[1], NBT.hullz + u[2], o); const r = o.s * .15, tw = .55 + .45 * Math.sin(T * (2.1 + (i % 7) * .37) + i * 1.9); g.globalAlpha = n * tw * .8; g.drawImage(glint[u[3] + 1], o.x - r, o.y - r, 2 * r, 2 * r) }
  if (side > 0 && b.tree && NBT.treeb) { const L2 = NBT.treeb; for (let i = 0; i < L2.length; i += (LITE ? 2 : 1)) { const u = L2[i], w = bpt(b, u[0], u[1]); proj(w[0], w[1], NBT.hullz + u[2], o); const r = o.s * .15, tw = .55 + .45 * Math.sin(T * (2.3 + (i % 5) * .41) + i * 2.1); g.globalAlpha = n * tw * .85; g.drawImage(glint[u[3] + 1], o.x - r, o.y - r, 2 * r, 2 * r) }
    const u = NBT.trees, w = bpt(b, u[0], u[1]); proj(w[0], w[1], NBT.hullz + u[2], o); const r = o.s * (.34 + .05 * Math.sin(T * 3.1)); g.globalAlpha = n * .9; g.drawImage(glint[6], o.x - r, o.y - r, 2 * r, 2 * r) }
  if (side > 0 && NBT.star) { const u = NBT.star, w = bpt(b, u[0], u[1]); proj(w[0], w[1], NBT.hullz + u[2], o); const r = o.s * (.2 + .05 * Math.sin(T * 3.3)); g.globalAlpha = n * .9; g.drawImage(glint[6], o.x - r, o.y - r, 2 * r, 2 * r) }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
function drawBoats(n) {
  if (!boatsOK() || (!BQ.list.length && !BQ.crew.length)) return; const Bn = NBT, im = A.boats, fs = im.width / Bn.aw, o = BQ.o, N = Bn.xs.length, DX = Bn.xs[1] - Bn.xs[0];
  const ashore = BQ.crew.filter(e => !BQ.list.some(b => b.pass.includes(e))).sort((p, q) => q.y - p.y); for (const e of ashore) { proj(e.x, e.y, e.pz, e.P); e.nosh = e.pz < -.2 || (e.pz > .05 && e.pz < .29); drawElf(e, n) }          /* those on the steps and the landing stage stand behind the boat */
  for (const b of BQ.list) { const y = bsy(b.x) + b.off, P = b.P; proj(b.x, y, Bn.hullz, P); if (P.x < -220 || P.x > BW + 220) continue; proj(b.x, y - .8, Bn.wz, o); P.d = o.d;
    const under = Math.abs(b.x) < 2.14 + 2.4; if (under) { proj(-2.14, y, Bn.wz, o); const xl = o.x; proj(2.14, y, Bn.wz, o); g.save(); g.beginPath(); g.rect(0, 0, BW, BH); g.rect(xl, P.y - 260, o.x - xl, 330); g.clip('evenodd') }          /* under the bridge nothing of it shows */
    const cf = clamp((b.x - Bn.xs[0]) / DX, 0, N - 1), c0 = Math.min(N - 2, Math.floor(cf)), fr = smooth(clamp((cf - c0 - .36) / .28, 0, 1)),          /* between two places the picture of the nearer one is shown, and they cross over quickly half way: a long cross-fade made the boat look soft */
      hr = b.hd > 0 ? 0 : 1, rock = .012 * Math.sin(b.bob * 1.3), bz = P.s * .012 * Math.sin(b.bob * 1.7);
    g.fillStyle = 'rgba(0,10,26,' + (.2 + .1 * (1 - n)) + ')'; g.beginPath(); g.ellipse(P.x, P.y - P.s * .02, P.s * 1.95, P.s * .34, -.03, 0, TAU); g.fill();          // its shadow on the water
    if (!under) boatWater(b, P, n);
    const put = (K, row, col, bf, row2) => { b.rk = rock; b.bz = bz; b.bimg = im; b.bf = bf; b.bx = (row2 === undefined ? col + 1 : col) * K.w * fs; b.by = (K.y0 + (row2 === undefined ? row : row2) * K.h) * fs; blit(im, col * K.w * fs, (K.y0 + row * K.h) * fs, K.w * fs, K.h * fs, b, Bn.ppm * fs, K.ay / K.h, 1, n, 0) };
    put(Bn.hull, b.col * 2 + hr, c0, fr); boatBulbs(b, n, -1);
    if (Bn.rope && b.st === 'moored' && b.hd > 0 && b.t > .5) { b.fade = clamp((b.t - .5) / .5, 0, 1); put(Bn.rope, hr, c0, fr); b.fade = 1 }          /* made fast: a line from each end to the posts of the landing stage */
    if (Bn.flag) { const nf = Bn.nflag || 4, ph = b.bob * (b.st === 'moored' ? 1.1 : 1.9) % nf, f0_ = Math.floor(ph); put(Bn.flag, f0_ * 2 + hr, Math.min(N - 1, Math.round(cf)), ph - f0_, ((f0_ + 1) % nf) * 2 + hr); b.bf = 0 }          /* the pennant on the stern ripples */
    if (b.cargo > 0) put(Bn.cargo, (b.cargo > 1 ? 0 : 1) * 2 + hr, c0, fr);
    if (b.tree && Bn.tree) put(Bn.tree, hr, c0, fr);          /* the tree boat: a tall fir in a tub, lit and hung with balls */
    for (const e of b.pass) { proj(e.x, e.y, e.pz, e.P); e.nosh = true; drawElf(e, n) }
    const pf = b.pp * 6, f0 = Math.floor(pf) % 6; put(Bn.pilot, f0 * 2 + hr, Math.min(N - 1, Math.round(cf)), pf - Math.floor(pf), ((f0 + 1) % 6) * 2 + hr); b.bf = 0; b.bimg = null; boatBulbs(b, n, 1);
    if (n > .1) { const l = bpt(b, Bn.lamp[0], 0); proj(l[0], l[1], Bn.hullz + Bn.lamp[2], o); const r = o.s * (1.35 + .07 * Math.sin(T * 5.1 + b.bob)); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .6 * n; g.drawImage(warm, o.x - r, o.y - r, 2 * r, 2 * r); g.globalAlpha = .9 * n; g.drawImage(glint[2], o.x - o.s * .2, o.y - o.s * .2, o.s * .4, o.s * .4); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }          /* its bow lantern is lit after dark, and the flame is never quite still */
    if (b.st !== 'moored' && !under) { g.strokeStyle = n > .5 ? 'rgba(190,226,255,.42)' : 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; const s_ = bpt(b, -1.6, 0), q_ = bpt(b, -4.2, 0); proj(s_[0], s_[1], Bn.wz, o); const x0 = o.x, y0 = o.y; proj(q_[0], q_[1], Bn.wz, o); for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x0, y0 + k * P.s * .12); g.lineTo(o.x, o.y + k * P.s * .42); g.stroke() } }          /* two lines of wake */
    if (under) g.restore() }
}
function drawRiver(n) {
  const dt = clamp(T - RIV.last, 0, .1); RIV.last = T; if (tier > 1) return;
  if (!RIV.next) { RIV.next = T + rnd(14, 30); RIV.fnext = T + rnd(25, 60) }
  if (T > RIV.next && !RIV.seal) { sealUp(); RIV.next = T + rnd(50, 110) / clamp(STORY.pace || 1, .5, 2) }
  if (RIV.seal && RIV.seal.ph < 4 && BQ.list.some(b => b.P.x !== undefined && Math.abs(b.P.x - RIV.seal.x) < 170)) { RIV.seal.ph = 4; RIV.seal.t = 0 }          /* a boat is coming: the seal goes under */
  if (T > RIV.fnext && !RIV.fish && !BQ.list.length) { const P = riverPts(); if (P.length) { const a = pick(P), d = R() < .5 ? 1 : -1; if (waterOK(a[0] + d * 24, a[1], 5)) { RIV.fish = { x: a[0], y: a[1], d, t: 0 }; ring(a[0], a[1], 3, .6) } } RIV.fnext = T + rnd(45, 120) }
  for (let j = RIV.rings.length - 1; j >= 0; j--) { const q = RIV.rings[j]; q[4] += dt; const u = q[4] / 1.5; if (u >= 1) { RIV.rings.splice(j, 1); continue } g.globalAlpha = q[3] * (1 - u); g.strokeStyle = n > .5 ? 'rgb(190,226,255)' : 'rgb(255,255,255)'; g.lineWidth = 1.3; g.beginPath(); g.ellipse(q[0], q[1], q[2] + 16 * u, (q[2] + 16 * u) * .36, 0, 0, TAU); g.stroke() }
  g.globalAlpha = 1;
  /* the fish: up out of the water in an arc, nose first, tail flicking, and back in with a ring where it lands */
  const f = RIV.fish; if (f) { f.t += dt; const u = f.t / .8; if (u >= 1) { ring(f.x + f.d * 24, f.y, 3, .6); RIV.fish = null } else { const x = f.x + f.d * 24 * u, y = f.y - Math.sin(Math.PI * u) * 16, vx = f.d * 24, vy = -Math.cos(Math.PI * u) * 16 * Math.PI;
      g.save(); g.beginPath(); g.rect(f.x - 60, f.y - 60, 120, 60); g.clip(); bitDraw(BITK.fish + (Math.floor(f.t * 11) & 1), x, y, 32, f.d > 0 ? Math.atan2(vy, vx) : Math.atan2(vy, vx) - Math.PI, n, 1, f.d < 0, .35); g.restore() } }
  /* the seal: comes up, looks one way, at the camera, the other way, lifts its nose; swims low with its back showing; arches over and goes down flippers last */
  const q = RIV.seal; if (q && A.bits) {
    q.t += dt; let up = 1, wake = false, cell = BITK.sealR, flip = q.dir < 0, bob = 0;
    if (q.ph === 0) { up = smooth(q.t / .7); if (q.t > .7) { q.ph = 1; q.t = 0 } }
    else if (q.ph === 1 || q.ph === 3) { const k = Math.floor(q.t / .85) % 4; cell = [BITK.sealR, BITK.sealC, BITK.sealR, BITK.sealUp][k]; flip = (q.dir < 0) !== (k === 2); bob = Math.sin(q.t * 2.2) * .6; if (R() < dt * .7) ring(q.x, q.y, q.s * .9, .35);
      if (q.ph === 1 && q.t > q.look) { q.ph = 2; q.t = 0; q.dir = Math.sign(q.bx - q.ax) } else if (q.ph === 3 && q.t > q.look * .9) { q.ph = 4; q.t = 0; ring(q.x, q.y, q.s, .7) } }
    else if (q.ph === 2) { const u = smooth(q.t / q.swim); q.x = lerp(q.ax, q.bx, u); q.y = lerp(q.ay, q.by, u); q.s = 10 + (q.y - 950) * .04; cell = BITK.sealSwim; bob = Math.sin(q.t * 5) * .5; wake = true; if (q.t > q.swim) { q.ph = 3; q.t = 0; ring(q.x, q.y, q.s, .5) } }
    else { if (q.t < .5) { cell = BITK.sealDive; q.x += q.dir * 14 * dt; up = 1 - .25 * smooth(q.t / .5) } else { cell = BITK.sealTail; up = 1 - smooth((q.t - .5) / .6) } if (q.t > 1.15) { ring(q.x, q.y, q.s * .6, .5); RIV.seal = null } }
    if (RIV.seal) { const x = q.x, y = q.y, ppm = 3.2 * q.s, a = RIV.act || (RIV.act = { P: {}, tm: -1, tr: 0, tg: 0, tb: 0, fade: 1 }), D = C1.DEP, px = Math.round(x), py = Math.round(y);
      if (wake) { g.strokeStyle = n > .5 ? 'rgba(190,226,255,.5)' : 'rgba(255,255,255,.65)'; g.lineWidth = 1.2; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x - q.dir * q.s, y - 1); g.lineTo(x - q.dir * q.s * 3.4, y - 1 + k * q.s * .1 - q.s * .28); g.stroke() } }
      a.P.x = x; a.P.y = y + (1 - up) * ppm * .62 + bob; a.P.s = ppm; a.P.d = D ? Math.max(9, D[(py - C1.DY0) * BW + px] / 65535 * 1500) : 60;
      g.save(); g.beginPath(); g.rect(x - 90, y - 110, 180, 110); g.clip(); blit(flip ? bitsFlipped() : A.bits, cell * BS, 0, BS, BS, a, BPM, .6, 1, n, 0); g.restore();          // the clip is the water line; posts and railings in front of the river still hide it
      g.strokeStyle = n > .5 ? 'rgba(190,226,255,.55)' : 'rgba(255,255,255,.7)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, q.s * 1.5, q.s * .36, 0, 0, TAU); g.stroke() }
  }
  g.globalAlpha = 1;
}

/* ---------- one frame ---------- */
/* The North Pole in December never gets full daylight. "Day" here is a long dusky sunrise: this much of the night picture, with all its lit windows and bulbs, stays in it. */
const DUSK = /[?&]dusk=([\d.]+)/.test(location.search) ? clamp(+RegExp.$1, 0, .9) : .45;
function nightAt(d) { let v = forceNight; if (v === null) { const h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; v = 1 - (smooth(h - DAY_START) - smooth(h - DAY_END)) } return DUSK + (1 - DUSK) * v }
const bakeDusk = (day, night) => { const x = day.getContext('2d'); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = DUSK; x.drawImage(night, 0, 0, day.width, day.height); x.globalAlpha = 1 };
function sparkle(L, n, t) { if (!L) return; g.globalCompositeOperation = 'lighter'; for (let i = 0; i < L.length; i++) { const v = Math.sin(t * (1.3 + (i % 9) * .31) + i * 2.7); if (v < .965) continue; const p = L[i]; g.globalAlpha = (v - .965) * 28 * (.5 + .4 * n); g.drawImage(glint[i % 5 ? 0 : 4], p[0] - 4, p[1] - 4, 8, 8) } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
function townRender(dt) {
  const d = now(), n = nightAt(d), t = T, tb = NP.treebox;
  drawSky(n, t, dt);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  /* night picture first (with the tree dimmed while a light show runs), then the day picture over it, as strong as the hour says.
     Tablets use a day picture that already holds the dusk share of the night one, so in the dusky daytime they draw one picture, not two. */
  const nb = (n - DUSK) / (1 - DUSK), dayA = LITE ? 1 - nb : 1 - n;
  if (LITE && nb < .02) g.drawImage(A.plateD, 0, 0, BW, BH);
  else { g.drawImage(A.plateN, 0, 0, BW, BH); if (tree.L < .99) { g.globalAlpha = 1 - tree.L; g.drawImage(A.treeOff, tb[0], tb[1], tb[2] - tb[0], tb[3] - tb[1]) }
    if (dayA > .02) { g.globalAlpha = dayA; g.drawImage(A.plateD, 0, 0, BW, BH) } }
  g.globalAlpha = 1;
  drawWater(n, t); drawRiver(n); drawBoats(n); drawWheel(n); drawSleigh(n); drawCarousel(n, t); drawCountdown(n, t, dt);
  drawPrints(n); drawHouseDeco(n, t); drawActors(n); drawTeamTreat(n); if (ALT && ALT !== 9) drawAlt(n, t, true); life(acts, dt); drawBreaths(dt, n); tplay.draw(n); drawTownFx(n, dt); drawGlitter(dt); drawSmoke(n, t, NP.chims); drawLights(n, t); drawDp(n, t); sqSparkle(n); drawSleighStar(n); xlT.draw(n, t); decorGlow([tprops, hillT], n, t); tconvoy.glow(n); drawWave([[BU, BU.length], xlT.span], NP.star[0], NP.star[1]); sparkle(NP.sparkle, n, t); drawFly(n, dt); drawFwLight(dt); drawSnow(n, t, dt);
  drawVig(n);
}
const town = { ctx: C1, label: 'North Pole Cam 1 · Town Square', ready: () => ready, load: loadAll, populate, arrive() { nextVisit = T + rnd(3, 6); flyNext = true }, update(dt) { stepActors(dt); treeStep(dt) }, render: townRender, clear() { elves.length = 0; skaters.length = 0; cars.length = 0; visitors.length = 0; santa = null; tplay.clear(); tparade.clear(); carol.clear(); tconvoy.clear(); thares.clear(); tring.clear(); troll.clear(); tbell.clear() }, dir: dirT };

/* ---------- Cam 2, the reindeer stables ---------- */
const stable = (() => {
  const N2 = window.NP2; if (!N2) return null;
  const K = Core(N2), B = {}, P2 = K.proj, FILES2 = { night: 'night2' + SFX + '.jpg' + BV, day: 'day2' + SFX + '.jpg' + BV, mask: 'mask2' + SFX + '.png' + BV, halo: 'halo2.jpg' + BV, depth: 'depth2.png' + BV };
  const ctx = { DEP: null, DY0: N2.depthY0, LN: null, LD: null, CAMX: K.CAMX, CAMY: K.CAMY, elves: null, EW: 0, EH: 0, halo: null, SPOTS: [], EXITS: [], CELLS: [], DROPS: [], route: K.route, wx: K.wx, wy: K.wy, carryP: .3, elfSize: 1, proj: K.proj, gz: null };
  const PADD = [], els = [], deer = [], acts2 = [], sparks = []; let props2 = [], GATH = [];
  /* Dec 20 on: the reindeer's own Christmas tree in the paddock, hung with carrots and apples: a dated piece of this camera's picture (dp.js, sc 1), laid in while "connecting".
     The herd is fond of it: there are always a few reindeer round it, necks stretched up to a carrot, chewing. */
  const NDP2 = window.__ndp2 = (window.NPDP || []).filter(p => p.sc === 1), RTP = NDP2.find(p => p.id === 'rt') || null, RTBLK = [], EVBLK = []; let rtOn = false, evCur = null; const RTC = () => rtOn, EVC = () => !!evCur;          /* evCur: the runway piece now in the picture (Dec 24 with the sleigh, Dec 25 on without it) */
  async function dp2Fetch() { for (const p of NDP2) { if (XD < p.day || p.im || p.on || (p.until && XD > p.until)) continue; const V = '?p=7&', f = k => 'dp_' + p.id + '_' + k + SFX + '.webp' + V, [n, d, dep] = await Promise.all([loadImg(f('n')), loadImg(f('d')), loadImg('dp_' + p.id + '_dep.png' + V, true)]); p.im = { n, d, dep: depRead(dep) } } }
  function dp2Plates(late) { for (const p of NDP2) { if (!p.im || p.on) continue; const q = B.plateN.width / BW, bx = p.box, w = bx[2] - bx[0], h = bx[3] - bx[1]; for (const [cv, im] of [[B.plateN, p.im.n], [B.plateD, p.im.d]]) { const c = cv.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.drawImage(im, bx[0] * q, bx[1] * q, w * q, h * q) }
    if (late) { const c = B.plateD.getContext('2d'); c.globalAlpha = DUSK; c.drawImage(p.im.n, bx[0] * q, bx[1] * q, w * q, h * q); c.globalAlpha = 1 }          /* this camera's day picture has dusk mixed in when it loads: a piece laid in later gets the same */
    p.on = true;
    for (const i of p.drop || []) if (N2.bulbs[i]) N2.bulbs[i][0] = -999;          /* lamps the piece now hides */
    if (p !== RTP && p.id === 'nc') evCur = p;          /* Dec 21: the training course is taken down (no runway: on Christmas Eve the grown-up reindeer walk to the square) */
    else if (p !== RTP) { evCur = p; EVBLK.length = 0; const c = Math.cos(.1), s = Math.sin(.1), at = (k, w) => [9.5 + c * k - s * w, -14.2 + s * k + c * w]; for (let k = 0; k < 13; k++) for (const w of [-2.8, 2.8]) { const q = at(k * 2.3, w); EVBLK.push([q[0], q[1], .35]) } for (const w of [-3.1, 3.1]) { const q = at(-1.6, w); EVBLK.push([q[0], q[1], .4]) } if (p.sl) for (const k of [3.4, 6.0, 8.6]) { const q = at(k, 0); EVBLK.push([q[0], q[1], 2.5]) } }
    if (p === RTP) { rtOn = true; const [x, y] = p.at; RTBLK.push([x, y, 1.45], [x + 1.75, y - .55, .6], [x + 2.05, y + .45, .6], [x - 1.7, y + .9, .75], [x - 1.2, y - 1.5, .5]) } } }
  function dp2Depth() { const D = ctx.DEP; for (const p of NDP2) { if (!p.on || !p.im) continue; if (D) { const bx = p.dbox, w = bx[2] - bx[0], h = bx[3] - bx[1], src = p.im.dep; for (let j = 0; j < h; j++) { const r = (bx[1] + j - ctx.DY0) * BW + bx[0]; for (let i = 0; i < w; i++) D[r + i] = src[j * w + i] } } if (p.id.slice(0, 2) === 'ck') p.fim = p.im; p.im = null } }
  function dpNow() { if (!rdy) return; let got = false; for (const p of NDP2) { if (p.on || XD < p.day || (p.until && XD > p.until)) continue; if (p.im) got = true; else dp2Fetch().catch(() => {}) } if (got) { dp2Plates(true); dp2Depth(); setProps(); if (EVC()) schoolMake() } }          // called behind a camera change
  function rtSpot(d) { if (!rtOn) return null; const [x0, y0] = RTP.at; for (let k = 0; k < 30; k++) { const a = R() * TAU, r = rnd(2.2, 3.5), x = x0 + r * Math.cos(a), y = y0 + r * Math.sin(a); if (K.isWalk(x, y) && freeSpot(x, y, d) && seenAt(ctx, x, y, .25) && seenAt(ctx, x, y, 1.0) && seenAt(ctx, x - .7, y, .7) && seenAt(ctx, x + .7, y, .7)) return [x, y] } return null }          // a place by the tree where the camera can see the reindeer (not behind the tree or the signpost)
  /* named places at the stables: where the herd can be told to gather, and where something may be put down */
  const SLOT2 = { 'paddock-west': [-11, -1.5], 'paddock-mid': [-1.5, -2.5], 'paddock-east': [12, -2], 'meadow-west': [-9, -13], 'meadow-near': [-6, -18], 'school-yard': [23, -8], 'fire': [-9, 1.5], 'barn-door': [0, 2.5], 'snowman': [5.5, -1], 'gate': [0, -6], 'meadow': [-4, -13] };
  let DSP2 = null, hillS = [], xrevAt2 = 1e9; const xlS = XLights(NPXD.stable || []);
  function setProps() {
    if (!DSP2 && rdy) DSP2 = decorPlan(ctx, K, [ctx.DROPS[0][0], ctx.DROPS[0][1]], ctx.EXITS.map(e => [e.gate[0], e.gate[1], 4.5]).concat(ctx.SPOTS.map(s_ => [s_[0], s_[1], 1.8]), ctx.DROPS.map(d => [d[0], d[1], 3]), FEEDS.map(f => [f[0], f[1], 4]), [[FIRE[0], FIRE[1], 3.5], [0, 2.5, 5]], Array.from({ length: 12 }, (_, i) => [C0[0] + CDX * (-9 + i * 1.6), C0[1] + CDY * (-9 + i * 1.6), 4])), [[-13, 8, -22, -12.5]], 2412, 4.0);
    props2 = buildProps(K, (window.NPF ? STORY.stable.props.filter(q => !q || q.k !== 'snowfort') : STORY.stable.props).slice(0, 2), SLOT2);          /* at most two story props at the stables */          /* the elves build the fort themselves now: the story's ready-made one is left out */
    if (DSP2) addDecor(props2, DSP2, 1); hillS = hillDecor(ctx, NPXD.stableSpots, 1, 1); blockAll(); GATH = STORY.stable.gather.map(k => SLOT2[k]).filter(Boolean);
  }
  const nearGather = () => { const s = pick(GATH); for (let k = 0; k < 10; k++) { const a = R() * TAU, r = 1 + R() * 6, x = s[0] + r * Math.cos(a), y = s[1] + r * Math.sin(a); if (K.isWalk(x, y)) return [x, y] } return null };
  for (let c = 0; c < K.NX * K.NY; c++) if (K.walk[c] && K.crowd[c] <= 1) { const x = K.wx(c), y = K.wy(c), inP = Math.abs(x) < 15.2 && y > -7.6 && y < 4.6; ctx.CELLS.push(c); if (inP) { ctx.CELLS.push(c); PADD.push(c) } else if (y > -20 && Math.abs(x) < 12 && K.crowd[c] === 0) PADD.push(c) }
  const sn = (px, py, d, m) => K.standNear(ctx.SPOTS, px, py, d, m);
  sn(-9.4, 3.9, 1.9, 3); sn(-11.3, 2.2, 1.4, 1); sn(-6.4, 0.6, 2.5, 2); sn(6.6, 2.2, 2.0, 2); sn(-13.2, -5.4, 2.8, 2); sn(5.9, -6.5, 1.7, 1); sn(-21.5, -14.6, 2.0, 2); sn(12.4, -19.6, 3.2, 2); sn(18.5, -16.8, 3.6, 2); sn(13.5, -15.0, 3.4, 1); sn(11.0, -9.8, 1.8, 1); sn(0, -8.6, 2.6, 2);
  ctx.EXITS.push({ gate: K.gateOf(0, 4.6), out: [[0, 7.4], [-2.9, 8.0]] }, { gate: K.gateOf(0, -21), out: [[0, -32]] }, { gate: K.gateOf(-10.5, -24), out: [[-10.5, -28.6]] }, { gate: K.gateOf(13, -11.2), out: [[31, -12.6]] });
  for (const [x, y, fx, fy] of [[-6.4, -1.9, -6.4, 0.6], [0.7, 4.6, 0, 8], [-5.2, 3.2, -6.4, 0.6], [5.6, 0.2, 6.6, 2.2]]) { const p = K.isWalk(x, y) ? [x, y] : K.gateOf(x, y); ctx.DROPS.push([p[0], p[1], fx, fy]) }
  const BARN = ctx.EXITS[0];
  /* ---- happenings at the stables: snow play in the near meadow, parcels coming up the path, a chat round the fire, the dinner bell, calves tearing about, a team of three taking off ---- */
  let feed = null, fireBoost = 0; const FIRE = [-9.4, 3.9], FEEDS = [[-1.5, -4.2], [4.5, -3.6], [-7, -3.4], [0, -10.5], [-5, -14.5], [4, -15]];
  const splay = Play({ ctx, K, list: () => els, props: () => props2, block: () => blockAll(), zones: [[-13, 8, -22, -12.5]], rate: () => STORY.town.play,
    free: (x, y, r) => sfree(x, y, r),
    shoo(x, y, r) { for (const d of deer) if (d.state !== 'gone' && !d.leaving && Math.hypot(d.x - x, d.y - y) < r) chooseDeer(d) } });
  /* Presents for the reindeer: elves bring parcels up the path, and each sets its parcel down in the snow in front of a reindeer, which turns to it and puts its nose down.
     The parcels stay where they were put (until the page is opened afresh); once eight lie in the paddock no more are brought. */
  const gifts = [], GIFT_MAX = 8, JSZ = .27, PBLK = [], FBLK = [], blockAll = () => K.block(props2.map(q => [q.x, q.y, q.br]).concat(gifts.map(q => [q.x, q.y, .5])).concat([[-6.9, -21.0, 1.75], [-5.1, -21.0, 1.75]]).concat(PBLK, FBLK, RTBLK, EVBLK));          // JSZ: how high the snow lies where the jump school is; its oval is kept clear of everyone else
  function drawGift(a, n) { const ppm = a.P.s * .6, w = ppm * .34; g.globalAlpha = .3 * (1 - .35 * n); g.fillStyle = '#0a1830'; g.beginPath(); g.ellipse(a.P.x + w * .15, a.P.y, w * 1.05, w * .34, 0, 0, TAU); g.fill(); g.globalAlpha = 1; bitDraw(BITK.parcel + a.k, a.P.x, a.P.y, ppm, a.rot, n, 1, false, .545) }
  const sparade = Parade({ ctx, list: () => els, pose: 'scoop',
    plan() {
      if (treat || feed || gifts.length >= GIFT_MAX) return null; const to = [], cs = deer.filter(d => d.state === 'idle' && !d.leaving && !d.fed && !d.pose && !(d.zoom > 0) && Math.abs(d.x) < 15 && d.y > -21 && d.y < 4 && seenAt(ctx, d.x, d.y, 1.0) && !splay.near(d.x, d.y, 6) && !(nap && (nap.A === d || nap.C === d)));
      while (cs.length && to.length < Math.min(4, GIFT_MAX - gifts.length)) { const d = cs.splice(Math.floor(R() * cs.length), 1)[0], ac = Math.atan2(K.CAMY - d.y, K.CAMX - d.x), r = 1.3 * d.sc + .75;
        for (const da of [.8, -.8, 1.25, -1.25, .4, -.4, 0]) { const a = ac + da, x = d.x + r * Math.cos(a), y = d.y + r * Math.sin(a); if (!K.isWalk(x, y) || !seenAt(ctx, x, y, .6) || deer.some(q => q !== d && Math.hypot(q.x - x, q.y - y) < 1.4) || to.some(q => Math.hypot(q[0] - x, q[1] - y) < 1.6) || gifts.some(q => Math.hypot(q.x - x, q.y - y) < 1.2) || !K.route(ctx.EXITS[1].gate[0], ctx.EXITS[1].gate[1], x, y)) continue; to.push([x, y, d.x, d.y, d, a]); break } }
      if (to.length < 2) return null; for (const q of to) { q[4].t = 90; q[4].pt = 1e9; q[4].gift = 1 } return { from: ctx.EXITS[1], back: BARN, to };
    },
    tick(p, dt) { for (const e of p.who) { const d = e.to && e.to[4]; if (!d) continue; if (d.state !== 'idle' || d.leaving || (p.phase > 1 && T - (e.gave || 0) > 9)) { if (d.gift) { d.gift = 0; d.pt = 0; if (d.state === 'idle') d.t = rnd(3, 7) } continue } d.t = 90; d.pt = 1e9;
        if (!e.gave && (e.q || e.state !== 'idle')) { d.graze = false; continue }          // the elf has arrived: the reindeer turns to it, and once the parcel is down puts its nose to it
        let dh = e.to[5] - d.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); d.h += dh * Math.min(1, dt * 2.2); d.graze = !!e.gave && T - e.gave > .7 && Math.abs(dh) < .6; d.look = 0 } },
    drop(e, i) { const d = e.to[4], a = e.to[5] + Math.PI, q = { kind: 'gift', P: {}, draw: drawGift, x: e.x + .62 * Math.cos(a), y: e.y + .62 * Math.sin(a), k: [1, 0, 2][e.o % 3], rot: rnd(-.12, .12), tm: -1, tr: 0, tg: 0, tb: 0 }; if (e.mv) { q.x0 = e.x + .3 * Math.cos(a); q.y0 = e.y + .3 * Math.sin(a); q.t0 = T }          /* set down at the elf's feet and pushed the last hand's width toward the reindeer */ gifts.push(q); blockAll(); e.gave = T;
      snd.chime(PENT[2 + (i % 6)], 0, .7, .04); if (e.P.s) for (let k = 0; k < 5; k++) sparks.push([e.P.x + rnd(-10, 10), e.P.y - e.P.s * .5 + rnd(-8, 8), rnd(-22, 22), rnd(-30, 2), 0, rnd(.6, 1.2), R() < .5 ? 2 : 0]) } });
  const camp = Gather({ ctx, list: () => els, len: 15, begin() { fireBoost = 1; snd.jingle(2, .02) }, finish() { fireBoost = 0 },
    spots() { const sp = []; for (const a of [3.6, 4.25, 5.15, 5.8]) { const x = FIRE[0] + 2.1 * Math.cos(a), y = FIRE[1] + 2.1 * Math.sin(a); if (K.isWalk(x, y)) sp.push([x, y, Math.atan2(FIRE[1] - y, FIRE[0] - x)]) } return sp.length >= 3 ? sp : null } });
  function dinner() { if (sparade.now) return false;          // an elf rings the dinner bell out in the open and the whole herd trots over
    if (feed || treat) return false; const P = spare(els); if (!P.length) return false;
    for (let k = 0; k < 8; k++) { const s = pick(FEEDS); if (!K.isWalk(s[0], s[1]) || splay.near(s[0], s[1], 12) || props2.some(p => Math.hypot(p.x - s[0], p.y - s[1]) < 2.5) || !seenAt(ctx, s[0], s[1], .8)) continue;
      P.sort((a, b) => Math.hypot(a.x - s[0], a.y - s[1]) - Math.hypot(b.x - s[0], b.y - s[1])); if (!sendElfK(ctx, P[0], s[0], s[1], Math.atan2(K.CAMY - s[1], K.CAMX - s[0]), 2)) continue;
      feed = { x: s[0], y: s[1], e: P[0], t: 0, phase: 0 }; return true }
    return false;
  }
  function endFeed() { if (!feed) return; freeElf(feed.e); for (const d of deer) if (d.fed) { d.fed = false; d.sp = d.sp0 || d.sp; if (d.state === 'idle') d.t = Math.min(d.t, rnd(.5, 6)) } feed = null }
  function stepFeed(dt) {
    if (!feed) return; const f = feed; f.t += dt;
    if (f.phase === 0) { if (f.e.state === 'idle') { f.phase = 1; f.t = 0; f.e.wave = true; for (let i = 0; i < 5; i++) snd.chime(1318.51, i * .42, .9, .045);
        for (const d of deer) if (d.state !== 'gone' && !d.leaving && !d.parent && !(d.zoom > 0) && !d.pose && !d.nz && !(nap && nap.A === d)) { d.fed = true; d.sp0 = d.sp; d.sp = d.sp0 * 1.75; chooseDeer(d) } } else if (f.t > 40) endFeed(); return }
    if (f.t > 3.5) { f.e.wave = false; f.e.talk = true } if (f.t > 26) endFeed();
  }
  /* The jump school, on the open snow in front of the yard: two candy-cane jumps on a little oval track, three calves trotting round it and hopping over them, and an elf in the middle
     who cheers each clean jump. A calf does two or three rounds, stops for a breather at the end of the track, and goes again, so somebody is jumping nearly all the time.
     The calves and the elf belong to the school (they are not part of the herd); the jumps are pictures made in 3D like the other things set down in the snow. */
  const JS = { cx: -6.0, cy: -21.0, L: 1.25, r: 1.35 }, JPER = 4 * JS.L + TAU * JS.r, JBAR = [JS.L, 3 * JS.L + Math.PI * JS.r], jumpers = [], jbars = []; let coach = null;
  function jpos(s, o) { s = ((s % JPER) + JPER) % JPER; const L2 = 2 * JS.L, arc = Math.PI * JS.r;
    if (s < L2) { o.x = JS.cx - JS.L + s; o.y = JS.cy - JS.r; o.h = 0 }                                                                              // the near side, left to right
    else if (s < L2 + arc) { const a = (s - L2) / JS.r; o.x = JS.cx + JS.L + JS.r * Math.sin(a); o.y = JS.cy - JS.r * Math.cos(a); o.h = a }      // round the right-hand end
    else if (s < 2 * L2 + arc) { o.x = JS.cx + JS.L - (s - L2 - arc); o.y = JS.cy + JS.r; o.h = Math.PI }                                         // the far side, right to left
    else { const a = (s - 2 * L2 - arc) / JS.r; o.x = JS.cx - JS.L - JS.r * Math.sin(a); o.y = JS.cy + JS.r * Math.cos(a); o.h = Math.PI + a }      // round the left-hand end
    return o }
  function schoolMake() { jumpers.length = 0; jbars.length = 0; coach = null; if (EVC() || XD >= 17) return;          /* Dec 17 on: the calves' jump school is packed away (Krosbie: the stables were too busy) */
    for (let i = 0; i < 3; i++) { const d = { kind: 'deer', calf: true, P: {}, draw: drawDeer, v: 1, sc: .6, x: 0, y: 0, h: 0, z: 0, state: 'walk', dist: R() * 3, graze: false, look: 0, pose: null, ju: -1, s: i * JPER / 3 + rnd(-.4, .4), sp: rnd(1.75, 2.05), laps: 2 + Math.floor(R() * 2), rest: 0, restAt: 4 * JS.L + Math.PI * JS.r + (.3 + .22 * i) * Math.PI * JS.r, pt: 0, jn: -1, tm: -1, tr: 0, tg: 0, tb: 0 }; jpos(d.s, d); jumpers.push(d) }
    for (const s_ of JBAR) { const b = { kind: 'jbar', P: {}, draw: drawJbar, s: s_, tm: -1, tr: 0, tg: 0, tb: 0 }; jpos(s_, b); jbars.push(b) }
    coach = { kind: 'elf', P: {}, draw: drawElf, o: 1 + Math.floor(R() * 2), x: JS.cx - .35, y: JS.cy + .15, h: -Math.PI / 2, v: .8, sp: 0, seed: R() * 9, talk: false, wave: false, carry: false, state: 'idle', t: 0, dist: R(), busy: true, temp: true, waveT: 0, tm: -1, tr: 0, tg: 0, tb: 0, face: null, mv: null } }
  function drawJbar(a, n) { const J = A.jumpprop; if (!J) return; blit(J, 0, 0, J.width, J.height, a, J.width / 3.4, .8, 1, n, .3) }
  function stepSchool(dt) {
    for (const d of jumpers) {
      if (d.rest > 0) { d.rest -= dt; d.state = 'idle'; d.pt -= dt; if (d.pt <= 0) { d.pt = rnd(2, 4); d.graze = R() < .35; d.look = d.graze ? 0 : Math.floor(R() * 3.4) } if (d.rest <= 0) { d.state = 'walk'; d.graze = false; d.look = 0; d.laps = 2 + Math.floor(R() * 2) } continue }
      let v = d.sp; for (const o of jumpers) if (o !== d) { const gap = (((o.s - d.s) % JPER) + JPER) % JPER; if (gap < 2.6) v *= clamp((gap - 1.2) / 1.4, 0, 1) }          // no bumping into the one in front
      const s0 = d.s; d.s += v * dt; d.dist += v * dt; d.state = v > .05 ? 'walk' : 'idle'; const sm = ((d.s % JPER) + JPER) % JPER; jpos(d.s, d); d.ju = -1; d.z = 0;
      for (let j = 0; j < 2; j++) { const u = (sm - (JBAR[j] - .75)) / 1.5; if (u >= 0 && u <= 1) { d.ju = u; d.z = .52 * 4 * u * (1 - u); if (d.jn !== j && u > .55) { d.jn = j; if (coach && j === 0) coach.waveT = T + 1.5 } } else if (d.jn === j && (u < 0 || u > 1)) d.jn = -1 }
      if (Math.floor(d.s / JPER) > Math.floor(s0 / JPER)) d.laps--;
      if (d.laps <= 0 && d.ju < 0) { const g = (((d.restAt - sm) % JPER) + JPER) % JPER; if (g < .12 && !jumpers.some(o => o !== d && o.rest > 0 && Math.abs(o.restAt - d.restAt) < .1)) { d.rest = rnd(9, 17); d.pt = 0 } }
    }
    if (coach) { coach.wave = T < coach.waveT; coach.talk = !coach.wave && (Math.floor(T / 7) & 1) === 0 }
  }
  /* Brushing. Most of the time an elf with a grooming brush is looking after somebody: a reindeer standing in the yard, or the mother or the calf lying down together.
     The elf walks up, brushes with long strokes for a while (bending right over for one that is lying down), gives a wave and goes. */
  const REST = () => XD >= 21 && XD <= 23;          /* Dec 21 to 23: the reindeer rest up for the big night: no practice runs, no races; brushing and feeding instead */
  let care = null, careT = 7;
  function careStart() {
    if (care || !A.elvesc) return false; const P = spare(els).filter(e => e.o < 3); if (!P.length) return false; const cs = [];
    if (nap && nap.phase === 2 && nap.t < nap.len - 20) cs.push(nap.A, nap.C, nap.C);
    for (const d of deer) if (restOK(d) && Math.abs(d.x) < 15 && d.y > -21 && d.y < 4 && !(treat && treat.d === d) && seenAt(ctx, d.x, d.y, 1.0) && !splay.near(d.x, d.y, 6)) cs.push(d);
    for (let k = 0; k < 8 && cs.length; k++) { const d = (k < 2 && nap && nap.phase === 2 && cs[0] === nap.A ? cs[k + 1] : null) || pick(cs), low = !!d.pose, ac = Math.atan2(K.CAMY - d.y, K.CAMX - d.x), r = (low ? .62 : .78) * d.sc + .42; let at = null;
      for (const da of [1.0, -1.0, 1.45, -1.45, .5, -.5]) { const a = ac + da, x = d.x + r * Math.cos(a), y = d.y + r * Math.sin(a); if (K.isWalk(x, y) && seenAt(ctx, x, y, .6) && !deer.some(q => q !== d && Math.hypot(q.x - x, q.y - y) < (low ? .55 : 1.1))) { at = [x, y, a]; break } }
      if (!at) continue; P.sort((a, b) => Math.hypot(a.x - at[0], a.y - at[1]) - Math.hypot(b.x - at[0], b.y - at[1])); if (!sendElfK(ctx, P[0], at[0], at[1], at[2] + Math.PI, 1.5)) continue;
      if (!low) { d.t = 60; d.pt = 1e9; d.graze = false; d.look = 0 } care = { d, e: P[0], t: 0, phase: 0, low, len: rnd(13, 20) }; return true }
    return false }
  function endCare() { if (!care) return; const q = care; care = null; q.e.mv = null; freeElf(q.e); if (!q.low) { q.d.pt = 0; if (q.d.state === 'idle') q.d.t = rnd(2, 6) } }
  function stepCare(dt) {
    if (!care) { careT -= dt; if (careT <= 0) careT = careStart() ? (REST() ? rnd(1, 3) : rnd(5, 10)) : 3; return }          /* Dec 21 to 23 the elves groom one reindeer after another */ const q = care, d = q.d, e = q.e; q.t += dt;
    if (d.state !== 'idle' || d.leaving || d.fed || e.kill || !els.includes(e) || (q.low && !d.pose) || (!q.low && d.pose)) return endCare();
    if (q.phase === 0) { if (!q.low) d.t = 60; if (e.state === 'idle') { q.phase = 1; q.t = 0; if (!CAMV.cue && !CAMV.shot) camCue('1', 'brush') } else if (q.t > 40) endCare(); return }
    if (!q.low) { d.t = 60; d.pt = 1e9; d.graze = false; d.look = (q.t % 9) > 6.5 ? 1 + (Math.floor(q.t / 9) & 1) : 0 }          // now and then it turns its head to see who is brushing
    if (q.phase === 1) { e.mv = { k: q.low ? 'brushlow' : 'brush', f: q.t / 1.15 * 12 }; if (q.t > q.len) { q.phase = 2; q.t = 0; e.mv = null; e.wave = true; snd.jingle(2, .02) } return }
    if (q.t > 2.2) endCare();
  }
  /* a carrot for one reindeer: an elf walks up to a standing reindeer and holds a carrot out; the reindeer turns to it and crunches it in three bites */
  let treat = null;
  function carrot() {
    if (treat || feed) return false; const P = spare(els); if (!P.length) return false;
    const cs = deer.filter(d => d.state === 'idle' && !d.leaving && !d.fed && !d.pose && !d.gift && !(d.zoom > 0) && Math.abs(d.x) < 15 && d.y > -21 && d.y < 4 && seenAt(ctx, d.x, d.y, 1.0) && !splay.near(d.x, d.y, 6));
    for (let k = 0; k < 8 && cs.length; k++) { const d = pick(cs), ac = Math.atan2(K.CAMY - d.y, K.CAMX - d.x), r = 1.35 * d.sc + .5; let at = null;
      for (const da of [.9, -.9, 1.35, -1.35, .45, -.45]) { const a = ac + da, x = d.x + r * Math.cos(a), y = d.y + r * Math.sin(a); if (K.isWalk(x, y) && seenAt(ctx, x, y, .6) && !deer.some(q => q !== d && Math.hypot(q.x - x, q.y - y) < 1.3)) { at = [x, y, a]; break } }
      if (!at) continue; P.sort((a, b) => Math.hypot(a.x - at[0], a.y - at[1]) - Math.hypot(b.x - at[0], b.y - at[1])); if (!sendElfK(ctx, P[0], at[0], at[1], at[2] + Math.PI, 1.5)) continue;
      d.t = 60; d.pt = 1e9; d.graze = false; d.look = 0; treat = { d, e: P[0], a: at[2], t: 0, phase: 0, bites: 0, crumbs: [] }; return true }
    return false;
  }
  function endTreat() { if (!treat) return; const q = treat; treat = null; freeElf(q.e); q.d.pose = null; q.d.pt = 0; if (q.d.state === 'idle') q.d.t = rnd(2, 6) }
  function stepTreat(dt) {
    if (!treat) return; const q = treat, d = q.d, e = q.e; q.t += dt;
    if (d.state !== 'idle' || d.leaving || e.kill || !els.includes(e)) return endTreat();
    if (q.phase === 0) { d.t = 60; if (e.state === 'idle') { q.phase = 1; q.t = 0; if (d.sc > .8) e.wave = true; else e.talk = true } else if (q.t > 40) endTreat(); return }
    let dh = q.a - d.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); d.h += dh * Math.min(1, dt * 2.6);          // the reindeer turns its head and body to the carrot
    if (Math.abs(dh) < .5) d.pose = q.bt !== undefined && q.t - q.bt < 1.1 && (Math.floor((q.t - q.bt) * 6) & 1) ? 'chew' : 'reach';          // the neck stretches out to the carrot; after each bite the jaw works
    if (q.phase === 1) { const nb = q.t > 5.6 ? 3 : q.t > 4.1 ? 2 : q.t > 2.6 ? 1 : 0; if (nb > q.bites) q.bt = q.t; if (nb > q.bites) { q.bites = nb; snd.chime(196 + 22 * nb, 0, .12, .05); for (let k = 0; k < 4; k++) q.crumbs.push([0, 0, rnd(-14, 14), rnd(-20, -4), 0, rnd(.4, .8)]) }
      if (q.t > 6.9) { q.phase = 2; q.t = 0; q.bt = undefined; e.wave = false; e.talk = true; snd.jingle(2, .02) } return }
    if (q.t > 3.2) endTreat();
  }
  function drawTreat(n) {
    if (!treat || treat.phase < 1) return; const q = treat, d = q.d, e = q.e, o = {}, o2 = {}, big = d.sc > .8, ca = Math.cos(q.a), sa = Math.sin(q.a), r = .95 * d.sc + .42;
    ctx.proj(e.x - ca * .2, e.y - sa * .2, big ? 1.12 : .66, o); ctx.proj(d.x + ca * 1.34 * d.sc, d.y + sa * 1.34 * d.sc, big ? 1.27 : .73, o2); if (!(o.s > 0)) return;
    const len = .34 * o.s * (1 - q.bites / 3.3), dx = o2.x - o.x, dy = o2.y - o.y, m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m, wdt = .075 * o.s, lum = 1 - .3 * n;
    const ppm = o.s * .95, cl = [.44, .24, .11][Math.min(2, q.bites)] * ppm; if (q.phase === 1 && q.bites < 3) bitDraw(BITK.carrot + q.bites, o.x + ux * .22 * ppm, o.y + uy * .22 * ppm, ppm, Math.atan2(uy, ux), n, 1, false, .35);          // held by its leafy end, the tip towards the reindeer; a shorter carrot after each bite
    for (let j = q.crumbs.length - 1; j >= 0; j--) { const c = q.crumbs[j]; if (!c[4]) { c[0] = o.x + ux * cl; c[1] = o.y + uy * cl } c[4] += 1 / 60; if (c[4] > c[5]) { q.crumbs.splice(j, 1); continue } c[0] += c[2] / 60; c[1] += c[3] / 60; c[3] += 1.6; g.globalAlpha = 1 - c[4] / c[5]; g.fillStyle = 'rgb(246,150,60)'; g.fillRect(c[0] - 1, c[1] - 1, 2.2, 2.2) }
    g.globalAlpha = 1;
  }
  /* a rest: now and then a mother and her calf settle down side by side. Front knees first, then right down; heads up for a while; the calf drops off, then the mother; later they wake, look about and get up. */
  const open_ = (x, y, r) => seenAt(ctx, x, y, .15) && seenAt(ctx, x - r, y, .15) && seenAt(ctx, x + r, y, .15) && seenAt(ctx, x, y - r, .15);
  let nap = null; const restOK = d => d.state === 'idle' && !d.leaving && !d.fed && !d.pose && !(d.zoom > 0) && !d.gift && !d.nz, availOK = d => (d.state === 'idle' || d.state === 'walk') && !d.leaving && !d.fed && !d.pose && !(d.zoom > 0) && !d.gift && !d.nz && !d.air;          // availOK: also one that is only strolling, which can be sent somewhere else
  function napStart(long) {
    if (nap || runs.some(r_ => r_.on) || (long !== true && (feed || treat))) return false;
    const cs = deer.filter(c => c.parent && availOK(c) && availOK(c.parent) && deer.includes(c.parent) && !(nuz && (nuz.C === c || nuz.A === c.parent))); if (!cs.length) return false; const C = pick(cs), A_ = C.parent;
    const cand = [];          // several places are tried and one of the nearest to the camera is taken, so the pair can be seen well
    for (let k = 0; k < 60 && cand.length < 8; k++) { const c = pick(PADD), x = K.wx(c), y = K.wy(c), dd = Math.hypot(x - A_.x, y - A_.y); if (dd < 1.5 || dd > 16 || Math.abs(x) > 15 || y < -20 || y > 3 || splay.near(x, y, 6) || !freeSpot(x, y, A_) || !open_(x, y, .8)) continue;
      const a = Math.atan2(K.CAMY - y, K.CAMX - x) + rnd(-1.1, 1.1), cx = x + .82 * Math.cos(a), cy = y + .82 * Math.sin(a); if (!K.isWalk(cx, cy) || !freeSpot(cx, cy, C) || !open_(cx, cy, .45)) continue;          // the calf lies on the camera's side of its mother, and both on open snow where nothing low hides them
      ctx.proj(cx, cy, 0, LP); if (LP.y > BH - 190 || LP.x < 240 || LP.x > BW - 240) continue;          // and well inside the picture, clear of the ticker
      cand.push([Math.hypot(x - K.CAMX, y - K.CAMY), x, y, cx, cy]) }
    cand.sort((p, q) => p[0] - q[0]);
    for (const [, x, y, cx, cy] of cand.slice(0, 3).sort(() => R() - .5).concat(cand.slice(3))) { const p1 = K.route(A_.x, A_.y, x, y), p2 = K.route(C.x, C.y, cx, cy); if (!p1 || !p2) continue;
      for (const [d, p] of [[A_, p1], [C, p2]]) { d.path = p; d.pi = 0; d.state = 'walk'; d.dur = 1e4; d.grazeNext = false; d.graze = false; d.leaving = false }
      nap = { A: A_, C, t: 0, phase: 0, len: long === true ? rnd(55, 85) : rnd(26, 42) }; return true }
    return false;
  }
  function endNap() { if (!nap) return; for (const d of [nap.A, nap.C]) { d.pose = null; d.pt = 0; if (d.state === 'idle') d.t = rnd(2, 6) } nap = null }
  function stepNap(dt) {
    if (!nap) return; const q = nap, A_ = q.A, C = q.C; q.t += dt;
    if (q.phase === 0) { if (A_.state === 'idle' && C.state === 'idle') { q.phase = 1; q.t = 0; A_.pt = C.pt = 1e9; A_.t = C.t = 1e4; A_.graze = C.graze = false; A_.look = C.look = 0 } else if (q.t > 70 || A_.state === 'gone' || C.state === 'gone' || A_.leaving || C.leaving) endNap(); return }
    if (A_.fed || A_.state !== 'idle' || C.state !== 'idle' || A_.leaving || C.leaving || !deer.includes(A_) || !deer.includes(C)) return endNap();          // only if something really moves them: the dinner bell and the stampedes leave a resting pair alone
    A_.t = C.t = 1e4; A_.pt = C.pt = 1e9;
    if (q.phase === 1) {          // both turn side-on to the camera (a reindeer lying tail-on is just a brown lump), the calf the same way as its mother; then down they go
      if (q.hA === undefined) q.hA = Math.atan2(K.CAMY - A_.y, K.CAMX - A_.x) + (R() < .5 ? 1 : -1) * rnd(1.0, 1.45);
      for (const [d, h] of [[A_, q.hA], [C, q.hA + .25]]) if (!d.pose) { let dh = h - d.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); d.h += clamp(dh, -2.4 * dt, 2.4 * dt) }
      if (q.t > 1.8) A_.pose = q.t < 2.55 ? 'kneel' : 'lie'; if (q.t > 3.1) C.pose = q.t < 3.75 ? 'kneel' : 'lie'; if (q.t > 8.5) { q.phase = 2; q.t = 0 } return }
    if (q.phase === 2) { const br = care && care.phase === 1 ? care.d : null; C.pose = br === C ? 'lie' : 'sleep'; if (q.t > 3.5) A_.pose = br === A_ ? 'lie' : 'sleep'; if (q.t > q.len && !(care && (care.d === A_ || care.d === C))) { q.phase = 3; q.t = 0 } return }          // whoever is being brushed lifts its head
    A_.pose = q.t < 2.8 ? 'lie' : q.t < 3.5 ? 'kneel' : null; C.pose = q.t < 1.4 ? 'sleep' : q.t < 3.9 ? 'lie' : q.t < 4.5 ? 'kneel' : null; if (q.t > 4.7) endNap();
  }
  /* The nursery. A mother and her calf are nearly always to be seen lying together, the calf tucked against her side: when one pair gets up, another pair lies down a little later.
     And between naps a calf walks up to its mother's nose, she puts her head down to it and it stretches up to her: a nuzzle. */
  let nurseT = 5, nuz = null, nuzT = 9;
  function endNuz() { if (!nuz) return; const { A: A_, C } = nuz; A_.nz = C.nz = false; C.pose = null; A_.graze = false; A_.pt = 0; if (A_.state === 'idle') A_.t = rnd(2, 5); if (C.state === 'idle') C.t = rnd(1, 3); nuz = null }
  function nuzStart() {
    if (nuz) return false; const cs = deer.filter(c => c.parent && availOK(c) && availOK(c.parent) && deer.includes(c.parent) && !(nap && (nap.C === c || nap.A === c.parent))); if (!cs.length) return false;
    for (const C of cs.sort(() => R() - .5)) { const A_ = C.parent, hx = A_.x + Math.cos(A_.h) * 1.12, hy = A_.y + Math.sin(A_.h) * 1.12; if (!K.isWalk(hx, hy) || deer.some(o => o !== A_ && o !== C && o.state !== 'gone' && Math.hypot(o.x - hx, o.y - hy) < 1.7) || props2.some(p_ => Math.hypot(p_.x - hx, p_.y - hy) < 1.9)) continue;
      ctx.proj(hx, hy, 0, LP); if (LP.x < 240 || LP.x > BW - 240 || LP.y > BH - 150 || !open_(hx, hy, .4)) continue; const p = K.route(C.x, C.y, hx, hy); if (!p) continue;
      if (A_.state === 'walk') { A_.state = 'idle'; A_.path = null }          // she stops where she is and waits for it
      return nuzGo(A_, C, p) }
    return false }
  function nuzGo(A_, C, p) {
    C.path = p; C.pi = 0; C.state = 'walk'; C.dur = 1e4; C.grazeNext = false; C.graze = false; C.leaving = false; A_.nz = C.nz = true; A_.t = 1e4; A_.pt = 1e9; A_.graze = false; A_.look = 0; nuz = { A: A_, C, t: 0, phase: 0, len: rnd(8, 12) }; return true }
  function stepNurse(dt) {
    if (!nap) { nurseT -= dt; if (nurseT <= 0) nurseT = napStart(true) ? rnd(4, 8) : 2.5 }
    if (!nuz) { nuzT -= dt; if (nuzT <= 0) nuzT = nuzStart() ? rnd(12, 22) : 4; return }
    const q = nuz, A_ = q.A, C = q.C; q.t += dt;
    if (A_.state !== 'idle' || A_.leaving || A_.fed || A_.gift || A_.pose || C.leaving || C.state === 'gone' || !deer.includes(A_) || !deer.includes(C) || (q.phase === 0 && q.t > 30)) return endNuz();
    A_.t = 1e4; A_.pt = 1e9;
    if (q.phase === 0) { if (C.state === 'idle') { q.phase = 1; q.t = 0; C.t = 1e4; C.pt = 1e9; C.graze = false; C.look = 0 } return }
    if (C.state !== 'idle') return endNuz(); C.t = 1e4; C.pt = 1e9;
    let dh = Math.atan2(A_.y - C.y, A_.x - C.x) - C.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); C.h += clamp(dh, -2.6 * dt, 2.6 * dt);          // the calf turns to face her
    if (q.t > .9) { A_.graze = true; C.pose = (q.t % 3.4) < 2.5 ? 'reach' : null }          // her head comes down to it; it stretches up, drops back, stretches up again
    if (q.t > .9 && !q.cue) { q.cue = true; if (!CAMV.cue && !CAMV.shot) camCue('1', 'nuzzle') }
    if (q.t > q.len) endNuz();
  }
  function zoomTo(d) { for (let k = 0; k < 10; k++) { const c = pick(PADD), x = K.wx(c), y = K.wy(c), dd = Math.hypot(x - d.x, y - d.y); if (dd < 5 || dd > 18 || splay.near(x, y, 6) || !freeSpot(x, y, d)) continue; const p = K.route(d.x, d.y, x, y); if (p) { d.path = p; d.pi = 0; d.state = 'walk'; d.dur = .1; d.grazeNext = false; d.graze = false; d.leaving = false; return true } } return false }
  function zoomOne(d) { if (!d.parent || d.zoom > 0 || d.gift || d.state === 'gone' || d.pose) return false; d.zoom = rnd(7, 10); d.zt = 0; d.sp0 = d.sp; d.sp = rnd(3.5, 4.3); zoomTo(d); return true }
  function zoomies() { const cs = deer.filter(d => d.parent && d.state !== 'gone' && !(d.zoom > 0) && !d.gift && !d.pose && !d.nz && !(nap && nap.C === d)); if (!cs.length) return false; for (const d of cs) { d.zoom = rnd(12, 16); d.zt = 0; d.sp0 = d.sp; d.sp = rnd(3.5, 4.3); zoomTo(d) } snd.jingle(3, .025); return true }
  let rdy = false, ld = null;
  /* Santa's house stands front left. Now and then two shadows walk past its big lit window: a big man in a hat, and a round woman carrying a tray.
     They are the outlines of real figures filmed from the side (12 steps each way), laid on the warm glass and cut off by the window frame; their feet are below the sill.
     shw: who is walking: [who (0 the man, 1 the woman), direction, metres along the window, pause spot or -1, time left to stand there]. */
  const SWIN = N2.silwin && N2.silwin[0], SW_M = 2.4, SH_M = 1.37, shw = []; let shS = null, shNext = 1e9;
  /* the big fieldstone chimney of Santa's house smokes properly: a thick plume that climbs, widens and leans with the wind, lit warm at its foot after dark */
  function santaSmoke(n, t) { const c = N2.schim && N2.schim[0]; if (!c) return; const pm = c[2], img = n > .5 ? puffN : puffD;
    for (let k = 0; k < 12; k++) { const a = (t * .07 + k / 12) % 1, r = pm * (.55 + 2.9 * a), x = c[0] + pm * ((wind * 4.2 + .6) * a * a + .45 * Math.sin(t * .6 + k * 2.1) * a), y = c[1] - pm * (.2 + 6.4 * a); g.globalAlpha = .82 * (1 - a) * Math.min(1, a * 9); g.drawImage(img, x - r, y - r, 2 * r, 2 * r) }
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = (.16 + .05 * Math.sin(t * 6.1)) * n; g.drawImage(warm, c[0] - pm * 1.1, c[1] - pm * 1.5, pm * 2.2, pm * 2.2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 }
  /* Santa's house, round two: the big window is a real room in the 3D scene, and in the green armchair by the window someone sits reading by the fire. Five small pictures of that window
     (reading, turning the page, looking up and out, a sip of cocoa, the chair empty) lie over the plate, one at a time, with a short dissolve from one to the next, so the reader is never frozen.
     The chair is empty while the special visitor is out in the Town Square. The page itself adds only the flicker of the firelight. */
  /* Round three: for looking at close up. The whole lower front of the house (the tree room, the door, the big window, the bench) is laid over the plate from a render with twice as many pixels each way,
     so a zoom shows real detail, not a stretched picture; the reading pictures are at that size too. And the fire is alive: six renders of the grate, each with its own set of flames, dissolve one into the next all the time. */
  const SRD = N2.sread, SFI = N2.sfire && N2.sfire[0], HRD = N2.hrect, SFR = N2.sfrect, srd = { k: 0, j: 0, f: 1, next: 1e9, back: 0, act: 0, out: false }, sfa = { a: 0, b: 1, f: 0 }; let srN = null, srD = null, hfN = null, hfD = null, sfN = null, sfD = null;
  function loadRead() { if (!SRD || srN) return; const get = (k, fn) => loadImg(k + SFX + '.webp?r=3&').then(fn).catch(() => {}); get('sread_n', im => { srN = im }); get('sread_d', im => { srD = im });
    if (HRD) { get('hfront_n', im => { hfN = im }); get('hfront_d', im => { hfD = im }) } if (SFR) { get('sfire_n', im => { sfN = im }); get('sfire_d', im => { sfD = im }) } }
  function drawFront(nb) { if (!HRD || !hfN || !hfD) return; const x = HRD[0], y = HRD[1], w = HRD[2] - x, h = HRD[3] - y; if (nb < .98) g.drawImage(hfD, x, y, w, h); if (nb > .02) { g.globalAlpha = nb; g.drawImage(hfN, x, y, w, h); g.globalAlpha = 1 }
    for (const p of NDP2) { if (!p.on || !p.fim || p.id.slice(0, 2) !== 'ck') continue; const b = p.box, bw = b[2] - b[0], bh = b[3] - b[1];          /* Dec 24: the cookies by the door sit in front of the house front, so they are laid over it again */
      if (nb < .98) g.drawImage(p.fim.d, b[0], b[1], bw, bh); if (nb > .02) { g.globalAlpha = nb; g.drawImage(p.fim.n, b[0], b[1], bw, bh); g.globalAlpha = 1 } } }
  function drawRead(n, nb, dt) {
    if (!SRD || !srN || !srD) return; const q = srd, x0 = SRD[0], y0 = SRD[1], w = SRD[2] - x0, h = SRD[3] - y0, fw = srN.width / 5, fh = srN.height;
    if (q.out) { q.k = q.j = 4; q.f = 1 } else {
      if (q.f < 1) { q.f = Math.min(1, q.f + dt / .34); if (q.f >= 1) q.k = q.j }
      else if (q.k !== 0 && T > q.back) { q.j = 0; q.f = 0 }          // and back to the book
      else if (q.k === 0 && T > q.next) { const r = R(); q.j = r < .58 ? 1 : r < .8 ? 2 : 3; q.f = 0; q.back = T + (q.j === 1 ? .75 : q.j === 2 ? rnd(2.6, 4.2) : rnd(1.6, 2.2)); q.next = q.back + rnd(6, 11); q.act = q.back + 1; if (q.j !== 1 && !CAMV.cue && !CAMV.shot) camCue('1', 'window') } }
    const put = (k, a) => { if (nb < .98) { g.globalAlpha = a; g.drawImage(srD, k * fw, 0, fw, fh, x0, y0, w, h) } if (nb > .02) { g.globalAlpha = a * nb; g.drawImage(srN, k * fw, 0, fw, fh, x0, y0, w, h) } g.globalAlpha = 1 };
    put(q.k, 1); if (q.f < 1 && q.j !== q.k) put(q.j, smooth(q.f));
    if (SFR && sfN && sfD) { const F = sfa, fx = SFR[0], fy = SFR[1], w2 = SFR[2] - fx, h2 = SFR[3] - fy, cw = sfN.width / 6, ch = sfN.height; F.f += dt / .15; if (F.f >= 1) { F.f = Math.min(F.f - 1, .5); F.a = F.b; F.b = (F.b + 1 + Math.floor(R() * 5)) % 6 }
      const pf = (k, a) => { if (nb < .98) { g.globalAlpha = a; g.drawImage(sfD, k * cw, 0, cw, ch, fx, fy, w2, h2) } if (nb > .02) { g.globalAlpha = a * nb; g.drawImage(sfN, k * cw, 0, cw, ch, fx, fy, w2, h2) } g.globalAlpha = 1 }; pf(F.a, 1); pf(F.b, smooth(F.f)) }
    if (SFI && SWIN) { const r = SFI[2] * (1.5 + .12 * Math.sin(T * 9.1)); g.save(); g.beginPath(); g.moveTo(SWIN[0][0], SWIN[0][1]); for (let k = 1; k < 4; k++) g.lineTo(SWIN[k][0], SWIN[k][1]); g.closePath(); g.clip(); g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (.1 + .07 * Math.sin(T * 7.3) * Math.sin(T * 2.9) + .03 * Math.sin(T * 17)) * (.45 + .55 * n); g.drawImage(warm, SFI[0] - r, SFI[1] - r * .8, 2 * r, 1.6 * r); g.restore(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 } }          // firelight flickering in the room
  function loadShadows() { if (SRD) { loadRead(); return } if (shS || !SWIN) return; loadImg('shadows.webp?s=1&').then(im => { const c = mk(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#2c1408'; x.fillRect(0, 0, c.width, c.height); shS = c }).catch(() => {}) }
  function shadowNow() { if (!SWIN || !shS || shw.length) return false; const d = R() < .5 ? 1 : -1, both = R() < .45, first = R() < .7 ? 0 : 1, go = (who, dir, lag, stop) => shw.push([who, dir, dir > 0 ? -1.0 - lag : SW_M + 1.0 + lag, stop ? rnd(.8, SW_M - .8) : -1, stop ? rnd(2.2, 4.5) : 0]);
    go(first, d, 0, R() < .5); if (both) go(1 - first, R() < .6 ? d : -d, rnd(1.2, 2.2), R() < .4); camCue('1', 'window'); return true }
  function drawShadows(n, dt) {
    if (SRD || !SWIN || !shS) return; if (T > shNext) { shNext = T + rnd(22, 40); shadowNow() }
    const p3 = SWIN[3], p2 = SWIN[2], p0 = SWIN[0], ax = (p2[0] - p3[0]) / SW_M, ay = (p2[1] - p3[1]) / SW_M, bx = (p0[0] - p3[0]) / SH_M, by = (p0[1] - p3[1]) / SH_M, cw = shS.width / 12, ch = shS.height / 4;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = (.05 + .03 * Math.sin(T * 7.3) * Math.sin(T * 2.9)) * n; g.drawImage(warm, (p0[0] + p2[0]) / 2 - 70, (p0[1] + p2[1]) / 2 - 50, 140, 100); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;          // firelight flickering in the room
    if (!shw.length) return;
    g.save(); g.beginPath(); g.moveTo(SWIN[0][0], SWIN[0][1]); for (let k = 1; k < 4; k++) g.lineTo(SWIN[k][0], SWIN[k][1]); g.closePath(); g.clip(); g.transform(ax, ay, bx, by, p3[0], p3[1]);
    for (let i = shw.length - 1; i >= 0; i--) { const w = shw[i];
      if (w[3] >= 0 && Math.abs(w[2] - w[3]) < .03 && w[4] > 0) w[4] -= dt; else { const v = .55 * w[1] * dt; if (w[3] >= 0 && w[4] > 0 && (w[3] - w[2]) * w[1] > 0 && (w[3] - w[2]) * w[1] < Math.abs(v) * 1.5) w[2] = w[3]; else w[2] += v }
      if (w[2] < -1.4 - 3 || w[2] > SW_M + 1.4 + 3) { shw.splice(i, 1); continue }
      const fr = ((Math.floor(Math.abs(w[2]) / 1.15 * 12) % 12) + 12) % 12, row = w[0] * 2 + (w[1] > 0 ? 0 : 1), hgt = 2.75, wid = 1.7;
      g.globalAlpha = .8 * (.3 + .7 * n); g.drawImage(shS, fr * cw, row * ch, cw, ch, w[2] - wid / 2, SH_M + .6 - hgt * .88, wid, hgt) }
    g.restore(); g.globalAlpha = 1 }
  function loadCare() { loadShadows(); for (const k of ['calf', 'calfw', 'calf2', 'calfj', 'elvesc', 'jumpprop', 'psleigh', 'psleighp'].concat(STAR_ON ? ['star', 'starw', 'star2'] : [])) if (!A[k]) loadImg(k + SFX + '.webp?k=4&').then(im => { A[k] = im }).catch(() => {}) }
  let fortLd = null; function loadFort() { if (!window.NPF) return Promise.resolve(); if (!fortLd) fortLd = Promise.race([Promise.all(['elvesn', 'fort', 'fortx'].concat(fortLit() ? ['fortl'] : [], NFS && XD >= 17 ? ['forts'] : []).map(k => A[k] ? 0 : loadImg(k + SFX + '.webp?f=2&').then(im => { A[k] = im }).catch(() => {}))), new Promise(r => setTimeout(r, 9000))]); return fortLd }          /* the fort's pictures are waited for (a while), so the fort is there when the camera opens and does not pop in later */
  function load() {
    if (ld) return ld; const keys = Object.keys(FILES2); loadCare();
    ld = Promise.all(keys.map(async k => { B[k] = await loadImg(FILES2[k], k === 'depth') }).concat([loadFort()])).then(async () => {
      try { await dp2Fetch() } catch (e) {}
      const cut = img => { const c = mk(img.width, img.height), x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(B.mask, 0, 0, img.width, img.height); return c };
      B.plateN = cut(B.night); B.plateD = cut(B.day); try { dp2Plates() } catch (e) {} bakeDusk(B.plateD, B.plateN); ctx.elves = A.elves; ctx.EW = A.elves.width / 48; ctx.EH = A.elves.height / 58; ctx.halo = B.halo;
      try { const h = BH - ctx.DY0, c = mk(BW, h), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(B.depth, 0, 0);
        const d = x.getImageData(0, 0, BW, h).data, n = BW * h, D = new Uint16Array(n); for (let i = 0; i < n; i++) D[i] = d[i * 4] << 8 | d[i * 4 + 1]; ctx.DEP = D; ctx.LN = lightMap(B.night); ctx.LD = lightMap(B.day) } catch (e) { ctx.DEP = null; ctx.LN = ctx.LD = null }
      try { dp2Depth() } catch (e) {}
      for (const k of ['night', 'day', 'mask', 'depth']) { try { B[k].close && B[k].close() } catch (e) {} B[k] = null }
      buildStatic(); rdy = true; setProps();
    });
    ld.catch(() => { ld = null }); return ld;
  }
  /* reindeer: wander, stop, graze, and now and then go in or come out of the barn */
  const aim = o => o.state === 'walk' && o.path && o.path.length ? o.path[o.path.length - 1] : [o.x, o.y];
  function freeSpot(x, y, me) {          // not on top of another reindeer (a calf may stand close to its mother), not against something that was put down
    for (const o of deer) { if (o === me || o.state === 'gone' || o.leaving) continue; const q = aim(o); if (Math.hypot(q[0] - x, q[1] - y) < (me.parent === o || o.parent === me ? 1.2 : 2.6)) return false }
    for (const p of props2) if (Math.hypot(p.x - x, p.y - y) < 2.3) return false; return !splay.near(x, y, 7);
  }
  const shuffle = d => { d.pt = rnd(2.2, 4.8); d.graze = R() < .42; d.look = d.graze ? 0 : Math.floor(R() * 3.4) };          // head up, look round, nose down: a standing reindeer keeps changing
  function chooseDeer(d) {
    if (d.team) { d.state = 'idle'; d.t = 1e6; return }          /* the team stays in its place */
    d.graze = false; d.leaving = false; let tx, ty; if (d.rt || d.xr) { d.rt = d.xr = false; d.pose = null }
    if (XD === 24 && teamPhase >= 1 && nightAt(now()) > .3 && R() < .8) { d.state = 'idle'; d.t = rnd(20, 40); d.pt = 1e3; d.pose = d.parent ? 'sleep' : R() < .5 ? 'lie' : 'sleep'; d.xr = true; return }          /* Christmas Eve night, the team gone: the mothers and calves curl up asleep */
    if (XD === 25 && !d.parent && !d.star && R() < .5) { d.state = 'idle'; d.t = rnd(16, 30); d.pt = 1e3; d.pose = R() < .5 ? 'lie' : 'sleep'; d.xr = true; return }          // Christmas Day: the night's work is done, and half the herd is lying down
    if (feed && feed.phase === 1 && d.fed) {          // dinner: find a place in the ring round the elf with the bell
      for (let k = 0; k < 16 && tx === undefined; k++) { const a = R() * TAU, r = rnd(2.2, 6.5), x = feed.x + r * Math.cos(a), y = feed.y + r * Math.sin(a); if (K.isWalk(x, y) && freeSpot(x, y, d)) { tx = x; ty = y } }
      if (tx !== undefined) { const p = K.route(d.x, d.y, tx, ty); if (p) { d.path = p; d.pi = 0; d.state = 'walk'; d.dur = Math.max(3, 27 - feed.t); d.grazeNext = true; return } } tx = undefined }
    if (rtOn && !d.parent && R() < .45 && deer.filter(q => q.rt).length < 3) { const s = rtSpot(d), p = s && K.route(d.x, d.y, s[0], s[1]); if (p) { d.path = p; d.pi = 0; d.state = 'walk'; d.dur = rnd(9, 15); d.grazeNext = false; d.rt = true; return } }          // off to the tree for a carrot
    if (!d.parent && R() < .1) { const p = K.route(d.x, d.y, BARN.gate[0], BARN.gate[1]); if (p) { for (const q of BARN.out) p.push(q); d.leaving = true; d.path = p; d.pi = 0; d.state = 'walk'; return } }
    if (d.parent) { for (let k = 0; k < 10 && tx === undefined; k++) { const x = d.parent.x + rnd(-3.5, 3.5), y = d.parent.y + rnd(-3, 3); if (K.isWalk(x, y) && freeSpot(x, y, d)) { tx = x; ty = y } } }
    for (let k = 0; k < 14 && tx === undefined; k++) { let q = null; if (GATH.length && k < 8 && R() < .6) q = nearGather(); if (!q) { const c = pick(PADD); q = [K.wx(c) + rnd(-.2, .2), K.wy(c) + rnd(-.2, .2)] } if (freeSpot(q[0], q[1], d)) { tx = q[0]; ty = q[1] } }
    if (tx === undefined) { const c = pick(PADD); tx = K.wx(c) + rnd(-.2, .2); ty = K.wy(c) + rnd(-.2, .2) }
    const p = K.route(d.x, d.y, tx, ty); if (!p) { d.state = 'idle'; d.t = rnd(2, 5); return } d.path = p; d.pi = 0; d.state = 'walk'; d.dur = d.parent ? rnd(2, 6) : rnd(5, 13); d.grazeNext = R() < .55;
  }
  function stepDeer(d, dt) {
    if (d.state === 'toff') { const k = d.toff; k.t += dt; if (k.t < 0) return; const sp = 2.2 + 2.6 * k.t; d.h = TEAMH; d.x += Math.cos(d.h) * sp * dt; d.y += Math.sin(d.h) * sp * dt; d.dist += sp * dt * .55; d.air = 3.2 * Math.pow(Math.max(0, k.t - 1), 1.5); d.fade = clamp((6 - k.t) / 1.4, 0, 1); if (tier < 2 && R() < .5 && d.P.s) fsp.push([d.P.x + rnd(-.4, .4) * d.P.s, d.P.y - rnd(0, .4) * d.P.s, rnd(-6, 6), rnd(-12, -2), 0, rnd(.7, 1.4), 2]); if (k.t > 6) { d.state = 'gone'; d.t = 1e9; d.team = 0 } return }
    if (d.zoom > 0) { d.zoom -= dt; d.zt -= dt; if (d.zoom <= 0) d.sp = d.sp0 || d.sp; else if (d.state === 'idle' && d.zt <= 0) { d.zt = .3; if (zoomTo(d)) d.zt = 0 } }          // a calf tearing about
    if (d.state === 'gone') { d.t -= dt; if (d.t <= 0) { const o = BARN.out; d.x = o[o.length - 1][0]; d.y = o[o.length - 1][1]; d.v = Math.floor(R() * 4); d.tm = -1; d.path = [o[0], BARN.gate]; d.pi = 0; d.state = 'walk'; d.leaving = false; d.dur = .1; d.grazeNext = false; d.h = 0 } return }
    if (d.state === 'idle') { d.t -= dt; d.pt -= dt;
      if (d.team) { const q = Math.atan2(Math.sin(TEAMH - d.h), Math.cos(TEAMH - d.h)); d.h += clamp(q, -1.5 * dt, 1.5 * dt); if (d.pt <= 0) { d.pt = rnd(2.5, 6); d.look = R() < .5 ? 0 : 1 + Math.floor(R() * 2) } return }          /* standing in harness, now and then turning the head */
      if (d.rt && rtOn) { const a = Math.atan2(RTP.at[1] - d.y, RTP.at[0] - d.x), q = Math.atan2(Math.sin(a - d.h), Math.cos(a - d.h)); d.h += clamp(q, -2.2 * dt, 2.2 * dt); if (Math.abs(q) < .35) d.pose = ((d.t + d.sp * 7) % 3.4) < 2.3 ? 'reach' : 'chew' }          /* at the tree: turn to it, stretch up for a carrot, chew */
      else if (d.pt <= 0 && d.t > 1.2) shuffle(d); if (d.t <= 0) chooseDeer(d); return }
    const wp = d.path[d.pi], dx = wp[0] - d.x, dy = wp[1] - d.y, dd = Math.hypot(dx, dy), er = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - d.h), Math.cos(Math.atan2(dy, dx) - d.h))), st = d.sp * dt * Math.max(.3, Math.cos(Math.min(er, 1.4))); d.dist += st;
    if (dd <= st) { d.x = wp[0]; d.y = wp[1]; if (++d.pi >= d.path.length) { if (d.leaving) { d.state = 'gone'; d.t = rnd(6, 25) } else { d.state = 'idle'; d.t = d.dur; d.pt = rnd(2.2, 4.8); d.graze = d.grazeNext; d.look = d.graze ? 0 : Math.floor(R() * 3.4) } } }
    else { d.x += dx / dd * st; d.y += dy / dd * st; const a = Math.atan2(dy, dx), q = Math.atan2(Math.sin(a - d.h), Math.cos(a - d.h)), m = 3.2 * dt; d.h += clamp(q, -m, m) }
  }
  /* flight training: one reindeer at a time trots out of the gate, clears the first jump, lifts off over the second and flies away over the forest */
  const C0 = [9.0, -13.0], CR = -.35, CDX = Math.cos(CR), CDY = Math.sin(CR), H1 = 4.79, LIFT = 7.5;
  const mkRun = () => ({ kind: 'deer', P: {}, G: {}, draw: drawDeer, v: 3, sc: 1, on: false, wait: 0, s: 0, tf: 0, x: 0, y: 0, h: CR, air: 0, fade: 1, dist: 0, state: 'walk', tm: -1, tr: 0, tg: 0, tb: 0 });
  const runs = Array.from({ length: 8 }, mkRun), run = runs[0]; let nextRun = 0;
  function stepOne(run, dt) {
    if (run.wait > 0) { run.wait -= dt; return }
    if (run.pre) {          // out of the barn door and down to the start of the runway at a trot: nobody simply turns up on the snow
      const wp = run.pre[run.pi], dx = wp[0] - run.x, dy = wp[1] - run.y, d = Math.hypot(dx, dy), st = 2.6 * dt; run.h = ang(run.h, Math.atan2(dy, dx), Math.min(1, dt * 5)); run.dist += st * .55; run.fade = 1; run.air = 0;
      if (d <= st) { run.x = wp[0]; run.y = wp[1]; if (++run.pi >= run.pre.length) { run.pre = null; run.s = -8.6 } } else { run.x += dx / d * st; run.y += dy / d * st } return }
    if (run.s < LIFT) { const sp = run.s < 0 ? 2.6 : 5.6; run.s += sp * dt; run.dist += sp * dt * .55; run.x = C0[0] + CDX * run.s; run.y = C0[1] + CDY * run.s; run.fade = 1; run.h = ang(run.h, CR, Math.min(1, dt * 4)); const u = (run.s - H1) / 2.3; run.air = Math.abs(u) < 1 ? 1.6 * (1 - u * u) : 0; if (run.s >= LIFT) snd.jingle(6, .04) }
    else { run.tf += dt; const tf = run.tf, sp = 5.6 + tf * .9; run.h = CR + smooth(clamp((tf - .15) / 2.2, 0, 1)) * 2.3; run.x += Math.cos(run.h) * sp * dt; run.y += Math.sin(run.h) * sp * dt; run.dist += sp * dt * .55;
      run.air = 2.6 * Math.pow(tf, .8) + .12 * tf * tf; run.fade = clamp((13 - tf) / 2.5, 0, 1); if (tf > 13) run.on = false }
    if (run.air > 1.7 && run.P.s && R() < .9) sparks.push([run.P.x + rnd(-6, 6), run.P.y - run.P.s * .7 + rnd(-4, 4), rnd(-14, 14), rnd(6, 26), 0, rnd(.7, 1.5), R() < .5 ? 2 : 0]);
  }
  const sfree = (x, y, r) => !psNear(x, y, r + 1.2) && !deer.some(d => d.state !== 'gone' && Math.hypot(d.x - x, d.y - y) < r - 1.5) && !props2.some(p => Math.hypot(p.x - x, p.y - y) < r + p.br) && !(feed && Math.hypot(feed.x - x, feed.y - y) < r + 7);
  function pathUp(rev) { const A = ctx.EXITS[1], r = K.route(A.gate[0], A.gate[1], BARN.gate[0], BARN.gate[1]); if (!r) return null; const p = []; for (let i = A.out.length - 1; i >= 0; i--) p.push(A.out[i]); p.push(A.gate); for (const w of r) p.push(w); for (const w of BARN.out) p.push(w); return rev ? p.reverse() : p }
  function rowSpots() { const cs = [[0, -9.5], [-5, -9], [5, -9.5], [0, -13.5], [-3, -4.5], [3, -5]].sort(() => R() - .5), ok = (x, y) => K.isWalk(x, y) && seenAt(ctx, x, y, .1) && seenAt(ctx, x, y, 1.3);
    for (const c of cs) { if (splay.near(c[0], c[1], 9) || props2.some(p => Math.hypot(p.x - c[0], p.y - c[1]) < 3)) continue; const sp = []; for (let i = 0; i < 5; i++) { const x = c[0] + (i - 2) * 1.05, y = c[1] + (i % 2 ? 0 : .3); if (!ok(x, y)) break; sp.push([x, y, Math.atan2(K.CAMY - y, K.CAMX - x)]) } if (sp.length === 5) return sp } return null }
  const sconvoy = Convoy(ctx), shares = Hares(ctx, [[[-13.8, -13.6], [-9.6, -15.4], [-7, -18.5], [1, -16], [8, -19], [16, -17], [37, -19]], [[-38, -10], [-12, -9.5], [-4, -11.5], [4, -10], [11, -12], [38, -13]]]);          // every line starts and ends out of sight: behind Santa's house or beyond the edge of the view
  const sring = Ring({ ctx, K, list: () => els, cx: -13.2, cy: -5.4, radii: [3.4, 3.8, 4.3, 4.8], n: 6 }), sroll = Roll({ ctx, K, list: () => els, play: splay, free: sfree });
  const sbell = Gather({ ctx, list: () => els, spots: rowSpots, len: 8.6, begin() { ringBells(sbell.there() || [], sparks) } });
  function stampede() { const hs = deer.filter(d => d.state !== 'gone' && !d.leaving && !d.fed && !(d.zoom > 0) && !d.pose && !d.nz && !(nap && (nap.A === d || nap.C === d))); if (hs.length < 3) return false; for (const d of hs) { d.zoom = rnd(9, 13); d.zt = 0; d.sp0 = d.sp; d.sp = d.parent ? rnd(3.6, 4.2) : rnd(3.0, 3.7); zoomTo(d) } snd.jingle(5, .03); return true }
  function launchRuns(n) { const S0 = [C0[0] - CDX * 8.6, C0[1] - CDY * 8.6], o = BARN.out, rt = K.route(BARN.gate[0], BARN.gate[1], S0[0], S0[1]) || [S0];
    for (let i = 0; i < n; i++) { const r = runs[i]; r.on = true; r.wait = i * 2.6; r.s = -8.6; r.tf = 0; r.air = 0; r.fade = 1; r.tm = -1; r.v = R() < .5 ? 3 : Math.floor(R() * 3);
      r.pre = []; for (let k = o.length - 2; k >= 0; k--) r.pre.push(o[k]); r.pre.push(BARN.gate); for (const w of rt) r.pre.push(w); r.pre[r.pre.length - 1] = S0; r.pi = 0; r.x = o[o.length - 1][0]; r.y = o[o.length - 1][1]; r.h = Math.atan2(r.pre[0][1] - r.y, r.pre[0][0] - r.x) } snd.jingle(3, .03) }
  /* ---- the practice sleigh. Nothing like the big red one in the Town Square, which is being filled with presents: this is the flight school's plain green open sleigh, with an empty bench and nothing on board, ever.
     It stands on its own strip of snow by the FLIGHT TRAINING arch, its pole resting on the snow. Now and then a team is hitched up: two reindeer in harness trot down from the barn, one to each side of the pole,
     an elf lifts the pole and buckles them in, the white reindeer comes down to lead and a second elf clips her rope on. Then the team pulls the sleigh through the arch, lifts off, and flies a round;
     they come back in from the left, set down on the strip, and are unhitched again. Every picture of the sleigh is from the 3D model (32 sides hitched; 8 pictures of the pole coming up and the rope going on),
     the reindeer and elves are the ordinary ones with their ordinary moves; the page adds only the shadow on the snow, the lantern's glow and the sparkle behind the runners. ---- */
  const PQ = 5.2, PS0 = -1, PLX = CDY, PLY = -CDX, PSC = 1.65, PSLIFT = 3.0, PTD = -2.9, PPX = 2.72, PLD = 6.4, PZL = [.40, .36, .38, .36, .36, .38, .35, .31, .30, .28, .27, .24, .23, .27, .29, .26, .30, .34, .31, .33], LQ = {};
  const pzl = s => { const u = clamp(s + 4, 0, 18.999), i = Math.floor(u); return lerp(PZL[i], PZL[i + 1], u - i) * smooth(clamp((s + 5.3) / .9, 0, 1)) };          // how high the snow lies along the strip, measured in the 3D scene: the sleigh and its team stand on it, not in it
  const pzAt = (x, y) => { const dx = x - C0[0], dy = y - C0[1]; return pzl(dx * CDX + dy * CDY) * smooth(clamp((dx * PLX + dy * PLY - 1.4) / 1.2, 0, 1)) };
  const psA = () => Object.assign(mkRun(), { hit: true, v: 3, state: 'idle', z: 0, path: null, pi: 0, sp: 2.6, wait: 0, look: 0, G: null });
  const ps = { kind: 'psleigh', P: {}, B: {}, R: {}, L: {}, draw: drawPS, big: 436, x: 0, y: 0, z: 0, sx: 0, sy: 0, h: CR, s: PS0, air: 0, fade: 1, sc: 1, tm: -1, tr: 0, tg: 0, tb: 0, f: 0, ph: 'park', t: 0, tf: 0, v: 0, u: 0, far: psA(), near: psA(), lead: null, lst: 0, e1: null, e2: null, next: 0, len: 0, gnd: true };
  const ploc = (lx, la) => { const c = Math.cos(ps.h), s = Math.sin(ps.h); return [ps.sx + c * lx - s * la, ps.sy + s * lx + c * la] };          // a point given along the sleigh (ahead of the seat) and to its left
  const psSeat = () => { ps.sx = C0[0] + CDX * ps.s + PLX * PQ; ps.sy = C0[1] + CDY * ps.s + PLY * PQ; ps.z = pzl(ps.s) };
  for (let s = PS0 + 2.2; s < PS0 + 7.3; s += 1.1) PBLK.push([C0[0] + CDX * s + PLX * PQ, C0[1] + CDY * s + PLY * PQ, .7]);          // nobody else walks over the pole and the rope
  const psBusy = () => ps.ph !== 'park' && ps.ph !== 'away', psNear = (x, y, r) => { const dx = x - C0[0], dy = y - C0[1], s = dx * CDX + dy * CDY, q = dx * PLX + dy * PLY; return Math.hypot(s - clamp(s, -2.5, 8), q - PQ) < r };
  const psTeam = () => [ps.far, ps.near, ps.lead].filter(a => a && a.on);
  function psReset() { const q = ps; q.ph = 'park'; q.t = 0; q.f = 0; q.s = PS0; q.h = CR; q.air = 0; q.fade = 1; q.v = 0; q.gnd = true; q.far.on = q.near.on = false; if (q.lead) { q.lead.hit = false; q.lead.on = false } q.lead = null; q.e1 = q.e2 = null; q.next = T + 20; psSeat() }
  function psWalk(a, dt) {          // along its way-points at its own pace (a trot down from the barn, a walk for the last steps); true once it is there
    if (!a.path || a.pi >= a.path.length) return true; const last = a.pi === a.path.length - 1, sp = last ? Math.min(a.sp, 1.25) : a.sp, wp = a.path[a.pi], dx = wp[0] - a.x, dy = wp[1] - a.y, dd = Math.hypot(dx, dy), am = Math.atan2(dy, dx), er = Math.atan2(Math.sin(am - a.h), Math.cos(am - a.h)), st = sp * dt * Math.max(.3, Math.cos(Math.min(Math.abs(er), 1.4)));
    a.state = 'walk'; a.dist += st * (sp > 1.8 ? .55 : 1); if (dd <= st) { a.x = wp[0]; a.y = wp[1]; a.pi++ } else { a.x += dx / dd * st; a.y += dy / dd * st; a.h += clamp(er, -3.2 * dt, 3.2 * dt) }
    a.z = pzAt(a.x, a.y); if (a.pi >= a.path.length) { a.state = 'idle'; return true } return false }
  function psTurn(a, h, dt) { const q = Math.atan2(Math.sin(h - a.h), Math.cos(h - a.h)); if (Math.abs(q) < .04) { a.h = h; a.state = 'idle'; return true } a.h += clamp(q, -1.7 * dt, 1.7 * dt); a.state = 'walk'; a.dist += .45 * dt; return false }          // the last small turn on the spot, stepping round
  const psIn = (a, dt) => { if (a.wait > 0) { a.wait -= dt; return false } a.on = true; return psWalk(a, dt) && psTurn(a, CR, dt) };
  function psFromBarn(a, pts, wait) { const o = BARN.out, p = []; for (let k = o.length - 2; k >= 0; k--) p.push(o[k]); p.push(BARN.gate); for (const w of K.route(BARN.gate[0], BARN.gate[1], pts[0][0], pts[0][1]) || [pts[0]]) p.push(w); for (let i = 1; i < pts.length; i++) p.push(pts[i]);
    a.x = o[o.length - 1][0]; a.y = o[o.length - 1][1]; a.h = Math.atan2(p[0][1] - a.y, p[0][0] - a.x); a.path = p; a.pi = 0; a.sp = 2.6; a.wait = wait; a.on = false; a.air = 0; a.fade = 1; a.z = 0; a.G = null; a.state = 'walk'; a.hit = true }
  function psToBarn(a, pts) { const l = pts[pts.length - 1], p = pts.concat(K.route(l[0], l[1], BARN.gate[0], BARN.gate[1]) || [BARN.gate]); for (const w of BARN.out) p.push(w); a.path = p; a.pi = 0; a.sp = 2.2; a.state = 'walk' }
  function psSend(e, ax, ay, fx, fy, face) { const p = K.route(e.x, e.y, ax, ay); if (!p) return false; if (fx !== undefined) p.push([fx, fy]); if (e.spot) { e.spot.busy = false; e.spot = null } e.busy = true; e.wave = e.talk = e.waveNext = false; e.face = face; e.dur = 1e4; if (!e.v0) e.v0 = e.v; e.v = 1.5; go(e, p); return true }
  const psStep2 = (e, x, y, face) => { e.face = face; e.dur = 1e4; go(e, [[x, y]]) }, psFree = () => { for (const e of [ps.e1, ps.e2]) if (e) { e.pz = 0; freeElf(e) } ps.e1 = ps.e2 = null };
  const psElves = () => { const c = ploc(4.5, -2.6), L = spare(els).filter(e => e.state !== 'gone').sort((a, b) => Math.hypot(a.x - c[0], a.y - c[1]) - Math.hypot(b.x - c[0], b.y - c[1])); return L.length >= 2 ? L.slice(0, 2) : null };
  const psAt = (e, lx, la) => { const p = ploc(lx, la); return e.state === 'idle' && Math.hypot(e.x - p[0], e.y - p[1]) < .35 };
  function hitchNow() { if (XD >= 21 || EVC()) return false;          /* Christmas Day: no flight school, the team rests */
    const q = ps; if (q.ph !== 'park' || T < q.next || !A.psleigh || !A.psleighp || runs.some(r => r.on)) return false;
    const st = deer.find(d => d.star); if (!st || st.leaving || st.pose || st.nz || st.fed || st.zoom > 0 || st.gift || (nap && (nap.A === st || nap.C === st)) || (care && care.d === st) || (treat && treat.d === st) || (nuz && (nuz.A === st || nuz.C === st)) || (feed && feed.phase === 1)) return false;
    const es = psElves(); if (!es) return false; const t1 = ploc(4.8, -1.9), t2 = ploc(5.55, -2.5);
    if (!psSend(es[0], t1[0], t1[1], ploc(4.8, -.15)[0], ploc(4.8, -.15)[1], CR + Math.PI)) return false; if (!psSend(es[1], t2[0], t2[1], undefined, undefined, CR + Math.PI / 2)) { freeElf(es[0]); return false }
    q.e1 = es[0]; q.e2 = es[1]; q.ph = 'call'; q.t = 0; q.u = 0; q.f = 0; q.gnd = true; q.lst = 0;
    psFromBarn(q.far, [[1.2, -15.4], [2.3, -15.4], ploc(.3, 1.9), ploc(PPX, .62)], 0); psFromBarn(q.near, [[1.2, -19.9], [2.3, -19.9], ploc(.3, -1.9), ploc(PPX, -.62)], 1.6);
    const lp = [[1.2, -15.4], [2.3, -15.4], ploc(.2, 2.9), ploc(2.9, 2.75), ploc(4.5, 2.7), ploc(5.3, 2.1), ploc(5.9, 1.4)];          /* round the outside of the lamp, then in between the lamp and the end of the first hurdle */ deer.splice(deer.indexOf(st), 1); q.lead = st; st.hit = true; st.on = true; st.graze = false; st.look = 0; st.air = 0; st.fade = 1; st.z = 0; st.G = null;
    if (st.state === 'gone') { psFromBarn(st, lp, 4.5); st.v = 0 } else { st.path = (K.route(st.x, st.y, lp[0][0], lp[0][1]) || [lp[0]]).concat(lp.slice(1)); st.pi = 0; st.wait = 0; st.state = 'walk' } st.sp = 2.2; st.on = !(st.wait > 0);
    snd.jingle(4, .03); if (!CAMV.cue && !CAMV.shot) camCue('1', 'sleigh'); return true }
  function psLead(dt) { const q = ps, L = q.lead; if (L.wait > 0) { L.wait -= dt; return } L.on = true; if (q.lst === 0) { if (psWalk(L, dt)) { L.state = 'idle'; L.look = (q.t % 7) > 4.5 ? 1 : 0 } } else if (q.lst === 1 && psWalk(L, dt) && psTurn(L, CR, dt)) q.lst = 2 }          // the white reindeer: down to the strip, a wait while the pole is lifted, then into her place in front
  function psRigid() { const q = ps, set = (a, lx, la) => { const p = ploc(lx, la); a.x = p[0]; a.y = p[1]; a.h = q.h; a.air = q.air; a.fade = q.fade; a.z = q.z }; set(q.far, PPX, .62); set(q.near, PPX, -.62); if (q.lead) set(q.lead, PLD, 0) }
  function psGo(dt, sp) { for (const a of psTeam()) { a.state = 'walk'; a.dist += sp * dt * .55 } }
  function stepPS(dt) {
    const q = ps; q.t += dt; if (q.ph === 'park') return; const L = q.lead, e1 = q.e1, e2 = q.e2; for (const e of [e1, e2]) if (e) e.pz = pzAt(e.x, e.y);
    if (q.ph === 'call') {          // the pair come down the lantern path and round to the yoke, one each side; the white reindeer comes as far as the strip and waits; an elf goes to the tip of the pole
      const a = psIn(q.far, dt), b = psIn(q.near, dt); psLead(dt);
      if ((a && b && (psAt(e1, 4.8, -.15) || q.t > 70)) || q.t > 90) { q.ph = 'pole'; q.t = 0; q.u = 0 } return }
    if (q.ph === 'pole') {          // he bends, takes hold of the pole and stands up with it: it comes up off the snow to harness height. Then he buckles the pair in at the shoulder
      if (q.u === 0) { e1.mv = { k: 'bend', f: 11 * (1 - clamp(q.t / 1.9, 0, 1)) }; q.f = 4 * smooth(clamp((q.t - .8) / 1.05, 0, 1)); if (q.t > 2.05) { q.u = 1; q.f = 4; e1.mv = null; const p = ploc(4.15, -.75); psStep2(e1, p[0], p[1], CR + Math.PI); q.t0 = 0; L.path = (L.path || []).slice(L.pi).concat([ploc(PLD, 0)]); L.pi = 0; q.lst = 1 } }
      else { if (e1.state === 'idle') { q.t0 += dt; e1.mv = q.t0 < 2.6 ? { k: 'brush', f: q.t0 / 1.15 * 12 } : null } }
      psLead(dt);
      for (const a of [q.far, q.near]) a.look = ((q.t + (a === q.far ? 2 : 0)) % 6) > 4.4 ? 2 : 0;
      if ((q.u === 1 && q.t0 > 2.6 && q.lst === 2 && (psAt(e2, 5.55, -2.5) || q.t > 40)) || q.t > 60) { q.ph = 'rope'; q.t = 0; q.u = 0; e1.mv = null; const p = ploc(5.5, -.95); psStep2(e2, p[0], p[1], CR + Math.PI / 2 + .5); if (q.lst < 2) { const c = ploc(PLD, 0); L.on = true; L.wait = 0; L.z = q.z; L.x = c[0]; L.y = c[1]; L.h = CR; L.state = 'idle'; q.lst = 2 } } return }
    if (q.ph === 'rope') {          // the second elf picks the lead rope up off the snow and clips it to the white reindeer's harness
      psRigid(); if (q.u === 0) { if (e2.state === 'idle') { q.u = 1; q.t = 0 } else if (q.t > 12) { q.u = 1; q.t = 0 } return }
      if (q.u === 1) { e2.mv = { k: 'bend', f: 11 * (1 - clamp(q.t / 1.9, 0, 1)) }; q.f = 4 + 3 * smooth(clamp((q.t - .8) / 1.05, 0, 1)); if (q.t > 2.05) { q.u = 2; q.t = 0; q.f = 7 } return }
      e2.mv = q.t < 1.7 ? { k: 'brush', f: q.t / 1.15 * 12 } : null; L.look = q.t > .6 ? 1 : 0;
      if (q.t > 1.9) { q.ph = 'ready'; q.t = 0; L.look = 0; const a = ploc(3.9, -2.7), b = ploc(5.9, -2.7); if (!sendElfK(ctx, e1, a[0], a[1], CR + Math.PI / 2, 1.5)) e1.face = CR + Math.PI / 2; if (!sendElfK(ctx, e2, b[0], b[1], CR + Math.PI / 2, 1.5)) e2.face = CR + Math.PI / 2; e1.dur = e2.dur = 1e4 } return }
    if (q.ph === 'ready') {          // the elves stand back; when the way ahead is clear the team leans into the harness
      psRigid(); const busy = els.concat(deer).some(o => o.state !== 'gone' && o !== e1 && o !== e2 && psNear(o.x, o.y, 1.5) && (o.x - q.sx) * CDX + (o.y - q.sy) * CDY > 1.5);
      if (q.t > 2.2 && (!busy || q.t > 9)) { q.ph = 'run'; q.t = 0; q.v = 0; q.gnd = false; snd.jingle(6, .04); e1.wave = e2.wave = true } return }
    if (q.ph === 'run') { q.v = Math.min(5.6, q.v + 2.6 * dt); q.s += q.v * dt; psSeat(); psRigid(); psGo(dt, q.v); if (q.s >= PSLIFT) { q.ph = 'fly'; q.tf = 0; snd.jingle(8, .05) } return }
    if (q.ph === 'fly') {          // up, and round to the left over the stables, away over the forest
      q.tf += dt; const tf = q.tf, sp = q.v + .5 * tf; q.h = CR + smooth(clamp((tf - 1) / 3.4, 0, 1)) * 2.35; q.sx += Math.cos(q.h) * sp * dt; q.sy += Math.sin(q.h) * sp * dt; q.air = .9 * Math.pow(tf, 1.6);          /* low under the arch's board, then up steeply: over the bunting and the hurdles before the turn */ q.fade = clamp((12 - tf) / 2.5, 0, 1); psRigid(); psGo(dt, sp);
      if (q.R.s && R() < .9) sparks.push([q.R.x + rnd(-8, 8), q.R.y + rnd(-4, 4), rnd(-14, 14), rnd(6, 26), 0, rnd(.7, 1.5), R() < .5 ? 2 : 0]);
      if (tf > 4 && (e1 || e2)) psFree(); if (tf > 12) { q.ph = 'away'; q.t = 0; q.len = rnd(14, 24); for (const a of psTeam()) a.on = false } return }
    if (q.ph === 'away') { if (q.t > q.len && !runs.some(r => r.on)) { q.ph = 'back'; q.t = 0; q.s = -58; q.h = CR; q.fade = 1; q.v = 7.6; for (const a of [q.far, q.near, L]) a.on = true; snd.jingle(5, .03) } return }
    if (q.ph === 'back') {          // in from the left along the strip, lower and slower, the legs still going
      q.v = 2.5 + 5.1 * clamp((PTD - q.s) / 22, 0, 1); q.s += q.v * dt; q.air = 10.5 * clamp((PTD - q.s) / 42, 0, 1); psSeat(); psRigid(); psGo(dt, q.v);
      if (q.air > 1.2 && q.R.s && R() < .8) sparks.push([q.R.x + rnd(-8, 8), q.R.y + rnd(-4, 4), rnd(-14, 14), rnd(6, 26), 0, rnd(.7, 1.5), R() < .5 ? 2 : 0]);
      if (q.s >= PTD) { q.ph = 'roll'; q.air = 0; snd.jingle(4, .04); if (!CAMV.cue && !CAMV.shot) camCue('1', 'sleigh') } return }
    if (q.ph === 'roll') { q.v = Math.max(.3, Math.min(q.v, Math.sqrt(2 * 1.7 * Math.max(0, PS0 - q.s)) + .2)); q.s = Math.min(PS0, q.s + q.v * dt); psSeat(); psRigid(); psGo(dt, q.v); if (q.s >= PS0) { q.ph = 'unhitch'; q.t = 0; q.u = 0; q.gnd = true; q.f = 7; q.v = 0; for (const a of psTeam()) a.state = 'idle' } return }
    if (q.ph === 'unhitch') {          // the same in reverse: the rope comes off and the white reindeer walks back up to the paddock, the pole is set down on the snow and the pair trot home to the barn
      if (q.u === 0) { psRigid(); L.look = (q.t % 5) > 3.4 ? 2 : 0; if (!e1) { const es = (q.t % 1) < dt * 1.5 ? psElves() : null; if (es) { const a = ploc(5.5, -2.5), b = ploc(4.6, -2.4); if (psSend(es[0], a[0], a[1], ploc(5.5, -.95)[0], ploc(5.5, -.95)[1], CR + Math.PI / 2 + .5) && psSend(es[1], b[0], b[1], ploc(4.15, -.75)[0], ploc(4.15, -.75)[1], CR + Math.PI)) { q.e2 = es[0]; q.e1 = es[1] } else { freeElf(es[0]); freeElf(es[1]) } } if (q.t > 50) { q.u = 9; q.t = 0 } return }
        if ((psAt(e2, 5.5, -.95) && psAt(e1, 4.15, -.75)) || q.t > 45) { q.u = 1; q.t = 0 } return }
      if (q.u === 1) { psRigid(); e2.mv = q.t < 1.5 ? { k: 'brush', f: q.t / 1.15 * 12 } : { k: 'bend', f: 11 * clamp((q.t - 1.5) / 1.9, 0, 1) }; q.f = 7 - 3 * smooth(clamp((q.t - 1.7) / 1.05, 0, 1)); e1.mv = q.t < 2.6 ? { k: 'brush', f: q.t / 1.15 * 12 } : null;
        if (q.t > 3.5) { q.u = 2; q.t = 0; q.f = 4; e2.mv = null; e1.mv = null; psHome(); const p = ploc(4.8, -.15); psStep2(e1, p[0], p[1], CR + Math.PI); const b = ploc(5.9, -2.7); if (!sendElfK(ctx, e2, b[0], b[1], CR + Math.PI / 2, 1.5)) e2.face = CR + Math.PI / 2; e2.dur = 1e4 } return }
      if (q.u === 2) { psRigid(); if (e1.state === 'idle' || q.t > 8) { q.u = 3; q.t = 0 } return }
      if (q.u === 3) { e1.mv = { k: 'bend', f: 11 * clamp(q.t / 1.9, 0, 1) }; q.f = 4 - 4 * smooth(clamp((q.t - .25) / 1.05, 0, 1)); if (q.t > 2.0) { q.u = 4; q.t = 0; q.f = 0; e1.mv = null; e1.wave = true; psToBarn(q.far, [ploc(1.5, 1.7), ploc(.3, 1.9), [2.3, -15.4], [1.2, -15.4]]); psToBarn(q.near, [ploc(1.5, -1.7), ploc(.3, -1.9), [2.3, -19.9], [1.2, -19.9]]); q.near.wait = .9; q.far.wait = 0 } return }
      if (q.u === 9) { q.f = 0; psHome(); psToBarn(q.far, [ploc(1.5, 1.7), ploc(.3, 1.9), [2.3, -15.4], [1.2, -15.4]]); psToBarn(q.near, [ploc(1.5, -1.7), ploc(.3, -1.9), [2.3, -19.9], [1.2, -19.9]]); q.u = 4; q.t = 0 }          // no elves came: they are let go anyway
      let done = true; for (const a of [q.far, q.near]) if (a.on) { if (a.wait > 0) { a.wait -= dt; done = false } else if (psWalk(a, dt)) a.on = false; else done = false } if (q.t > 2.5 && (e1 || e2)) psFree();
      if (done) { psFree(); q.ph = 'park'; q.t = 0; q.next = T + rnd(170, 260) } } }
  function psHome() { const L = ps.lead; if (!L) return; const pts = [ploc(7.2, .9), ploc(7.5, 2.4), ploc(7.4, 3.7)], l = pts[2]; let r = null; for (let k = 0; k < 8 && !r; k++) { const c = pick(PADD); r = K.route(l[0], l[1], K.wx(c), K.wy(c)) } L.path = pts.concat(r || [[0, -10]]); L.pi = 0; L.state = 'walk'; L.hit = false; L.on = false; L.leaving = false; L.air = 0; L.fade = 1; L.G = null; L.sp = rnd(.95, 1.25); L.dur = rnd(5, 12); L.grazeNext = true; L.pt = 3; L.t = 5; deer.push(L); ps.lead = null }
  function psActs() {          // where the sleigh and its team stand in the picture this frame
    const q = ps; if (q.ph === 'away' || !A.psleigh || !A.psleighp) return; const z = q.z, c = Math.cos(q.h), s = Math.sin(q.h); q.x = q.sx + c * PSC; q.y = q.sy + s * PSC; P2(q.x, q.y, z + q.air, q.P); P2(q.sx - c * .15, q.sy - s * .15, z, q.B); P2(q.sx + c * 1.6, q.sy + s * 1.6, z, LQ); q.B.r = Math.atan2(LQ.y - q.B.y, LQ.x - q.B.x);
    P2(q.sx - c * 1.6, q.sy - s * 1.6, z + q.air + .2, q.R); P2(q.sx - c * 1.34 - s * .62, q.sy - s * 1.34 + c * .62, z + q.air + 2.0, q.L); P2(q.sx + c * PPX, q.sy + s * PPX, z + q.air, LQ); q.P.d = LQ.d; if (!EVC() && XD < 21) acts2.push(q);          /* Dec 21 on: the practice sleigh is put away too */          /* from Christmas Eve the practice sleigh is put away */
    for (const a of [q.far, q.near, q.lead]) if (a && a.on && a.hit && !(a.wait > 0)) { P2(a.x, a.y, a.z + a.air, a.P); if (a.air > .02) { a.G = a.G2 || (a.G2 = {}); P2(a.x, a.y, a.z, a.G) } else a.G = null; acts2.push(a) } }
  function drawPS(a, n) {
    const B = a.B, k_ = clamp(1 - a.air / 9, 0, 1) * a.fade; if (B.s > 0 && k_ > 0 && seenAt(ctx, a.sx, a.sy, .2)) { g.fillStyle = 'rgba(0,6,24,' + (.2 + .12 * (1 - n)) * k_ + ')'; g.beginPath(); g.ellipse(B.x, B.y, B.s * 1.8, B.s * .27, B.r, 0, TAU); g.fill() }          // its shadow on the snow
    if (a.gnd) { const im = A.psleighp, cw = im.width / 4, ch = im.height / 2, f = clamp(a.f, 0, 7), i0 = Math.min(6, Math.floor(f)), i1 = i0 + 1; a.bf = f - i0; a.bimg = im; a.bx = (i1 % 4) * cw; a.by = (i1 >> 2) * ch; blit(im, (i0 % 4) * cw, (i0 >> 2) * ch, cw, ch, a, cw / 8.6, .58, 1, n, 0) }
    else { const im = A.psleigh, cw = im.width / 8, ch = im.height / 4, k = ((Math.round((facing(a) + Math.PI / 2) / (Math.PI / 16)) % 32) + 32) % 32; a.bf = 0; a.bimg = null; blit(im, (k % 8) * cw, (k >> 3) * ch, cw, ch, a, cw / 8.6, .58, 1, n, 0) }
    if (n > .15 && a.L.s > 0 && a.vz < .6) { const r = a.L.s * (1.25 + .08 * Math.sin(T * 5.1)); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55 * n * a.fade; g.drawImage(warm, a.L.x - r, a.L.y - r, 2 * r, 2 * r); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 } }          // its lantern, lit after dark
  /* ---- the snow fort in the flight-school yard. The elves build it while she watches: each block of snow is taken from the stack on the sledge, carried round the wall
     (or in through the gate and up the snow steps), and set in its place. The wall and the tower grow a block at a time; then the flag goes up and they cheer.
     The fort at every stage, the stack and the block-carrying elves are rendered pieces (fort.py); fort.js lists what each new block adds to the picture, so the page
     only lays the newest piece over what it already shows. Places here are in the camera's own frame at that spot: u to the right, w away, in metres.
     Blocks go on in building order wherever they touch: an elf who gets to the wall before the block next to its own is in waits with the block in its arms.
     Blocks that are nowhere near each other in the picture (one on the tower, one on the front wall) can go on in either order. ---- */
  const NF = window.NPF || null, FQ = { on: false, sess: -1, k: 0, give: 0, early: new Set(), crew: [], cB: null, cF: null, cP: null, fs: 1, kd: -1, pd: -1, flI: 0, flT: 0, doneT: -1, flagger: null, P: {}, popT: 0, cued: false };
  const FW = (u, w) => [NF.site[0] + u * NF.rh[0] + w * NF.fh[0], NF.site[1] + u * NF.rh[1] + w * NF.fh[1]], FLo = (x, y) => { const dx = x - NF.site[0], dy = y - NF.site[1]; return [dx * NF.rh[0] + dy * NF.rh[1], dx * NF.fh[0] + dy * NF.fh[1]] }, FHd = (du, dw) => Math.atan2(du * NF.rh[1] + dw * NF.fh[1], du * NF.rh[0] + dw * NF.fh[0]);
  const fz = (u, w) => {          // how high the snow is underfoot inside the fort: the three steps, then the flat top of the mound
    const g_ = NF.ring; if ((u / (g_[0] - .15)) ** 2 + (w / (g_[1] - .15)) ** 2 >= 1) return 0; const st = NF.stair;
    if (Math.abs(u) < .45 && w < st[st.length - 1][0] + .085) { let h = 0; for (const s of st) if (w > s[0] - .085) h = s[1]; return h }
    const m = NF.mound, r = Math.hypot((u - m[0]) / m[2], (w - m[1]) / m[3]), t = clamp((r - m[5]) / (1 - m[5]), 0, 1); return m[4] * (1 - t * t * (3 - 2 * t)) };
  const FRN = NF ? Array.from({ length: 12 }, (_, i) => [(NF.ring[0] + .8) * Math.cos(i * Math.PI / 6), (NF.ring[1] + .8) * Math.sin(i * Math.PI / 6)]) : [], fnode = (u, w) => ((Math.round(Math.atan2(w / (NF.ring[1] + .8), u / (NF.ring[0] + .8)) / (Math.PI / 6)) % 12) + 12) % 12;
  const FRN2 = FRN.map((p, i) => i === 11 || i < 2 ? p : [p[0] * (NF.ring[0] + 1.35) / (NF.ring[0] + .8), p[1] * (NF.ring[1] + 1.35) / (NF.ring[1] + .8)]);          // those coming back empty-handed keep to an outer lane, so the two streams pass each other (by the stack there is only room for one lane)
  const FIN = NF ? [[0, -(NF.ring[1] + .8)], [0, -NF.ring[1] - .12]].concat(NF.stair.map(s => [0, s[0]]), [[0, NF.stair[NF.stair.length - 1][0] + .2]]) : [];          // in through the gate and up the steps
  const FPK = NF ? [{ u: NF.P.u - 1.11, w: NF.P.v + .3, fu: 1, fw: 0, ins: false }, { u: NF.P.u - .3, w: NF.P.v - 1.26, fu: 0, fw: 1, ins: false }] : [];          // where they stand to take a block: at the side of the stack, and at its front
  const FGA = [[-1.6, -2.45], [1.5, -2.5], [-.75, -2.8], [.8, -2.85]], FHOME = [[-.82, -.12], [.82, -.12]];
  if (NF) { FBLK.push([NF.site[0], NF.site[1], 3.9]); for (const J of [window.NPFX, XD >= 17 ? window.NPFS : null]) if (J) for (const it of J.it) { const p = FW(it.u, it.v); FBLK.push([p[0], p[1], it.rx ? 1.25 : .9]) } const p = FW(NF.P.u, NF.P.v); FBLK.push([p[0], p[1], 2.2]); for (let i = ctx.CELLS.length - 1; i >= 0; i--) { const x = K.wx(ctx.CELLS[i]), y = K.wy(ctx.CELLS[i]); if (FBLK.some(q => Math.hypot(q[0] - x, q[1] - y) < q[2] + .4)) ctx.CELLS.splice(i, 1) } }          // the reindeer and the other elves keep clear of the fort, the path round it and the stack
  function fring(i0, i1, L) { const d = ((i1 - i0) % 12 + 12) % 12; let st = d < 6 ? 1 : d > 6 ? -1 : ((9 - i0) % 12 + 12) % 12 < 6 ? 1 : -1; const n = st > 0 ? d : 12 - d, out = [L[i0]]; for (let k = 1; k <= n; k++) out.push(L[((i0 + st * k) % 12 + 12) % 12]); return out }
  function froute(a, b, out_) {          // a, b: { u, w, ins }. Round the outside of the wall the short way; the inside is reached through the gate only
    if (a.ins && b.ins) return [[b.u, b.w]]; const pts = []; if (a.ins) for (let i = FIN.length - 1; i >= 1; i--) pts.push(FIN[i]);
    const i0 = a.ins ? 9 : fnode(a.u, a.w), i1 = b.ins ? 9 : fnode(b.u, b.w); if (a.ins || b.ins || i0 !== i1 || Math.hypot(a.u - b.u, a.w - b.w) > 1.6) for (const p of fring(i0, i1, out_ ? FRN2 : FRN)) pts.push(p);
    if (b.ins) for (let i = 1; i < FIN.length; i++) pts.push(FIN[i]); pts.push([b.u, b.w]); const hy = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), A_ = [a.u, a.w];
    if (!a.ins) while (pts.length >= 2 && hy(A_, pts[1]) < hy(pts[0], pts[1]) + .05) pts.shift();          // no doubling back to a corner it is already past
    if (!b.ins) while (pts.length >= 3 && hy(pts[pts.length - 3], pts[pts.length - 1]) < hy(pts[pts.length - 3], pts[pts.length - 2]) + .05) pts.splice(pts.length - 2, 1); return pts }
  function fspot(it) {          // where an elf stands to set this block, and which way it faces
    const k = it[0], u = it[1], w = it[2], z = it[3];
    if (k === 'W' || k === 'B') { const g_ = NF.ring; let nx = u / (g_[0] * g_[0]), ny = w / (g_[1] * g_[1]); const l = Math.hypot(nx, ny); nx /= l; ny /= l; return { u: u + nx * .58, w: w + ny * .58, fu: -nx, fw: -ny, ins: false, hi: z > .5 } }
    const tw = NF.tower; let a = Math.atan2(w - tw[1], u - tw[0]); if (a > -.26 && a <= Math.PI / 2) a = -.26; else if (a > Math.PI / 2 || a < -2.88) a = -2.88;          // the tower is built from in front of it and from its two sides, never from behind
    if (a === -.26 || a === -2.88) a += (a < -1 ? 1 : -1) * .3 * (Math.round(u * 7 + z * 9) % 3 + 3) % 3;          /* blocks for the back of the tower: not all from the very same footprints */
    const su = tw[0] + Math.cos(a) * (tw[2] + .42), sw = tw[1] + Math.sin(a) * (tw[2] + .42), l = Math.hypot(u - su, w - sw) || 1; return { u: su, w: sw, fu: (u - su) / l, fw: (w - sw) / l, ins: true, hi: z - fz(su, sw) > .5 } }
  const fortElf = i => ({ kind: 'elf', fort: true, P: {}, draw: drawElf, o: i % 2, x: 0, y: 0, h: 0, v: 1.2, sp: 0, seed: R() * 9, talk: false, wave: false, carry: false, snow: false, state: 'idle', t: 0, dist: R() * 3, busy: true, temp: true, tm: -1, tr: 0, tg: 0, tb: 0, face: null, mv: null, pz: 0, st: 'toPile', wp: [], wi: 0, tk: -1, ins: false, pk: i % 2, waveT: 0, id: i, at: null, sp_: null });
  const fput = (e, u, w) => { const p = FW(u, w); e.x = p[0]; e.y = p[1]; e.pz = fz(u, w); e.nosh = e.pz > .08; e.at = { u, w, ins: e.ins } };
  function fgo(e, pts, v) { e.wp = pts.map(p => p.length > 2 ? [p[0], p[1]] : FW(p[0], p[1])); e.wi = 0; e.v = v; e.state = 'walk'; e.mv = null }
  function fwalk(e, dt) { const w = e.wp[e.wi]; if (!w) { e.state = 'idle'; e.sp = 0; return true } const dx = w[0] - e.x, dy = w[1] - e.y, d = Math.hypot(dx, dy), st = e.v * dt; e.state = 'walk'; e.sp = e.v; turn(e, Math.atan2(dy, dx), dt);
    let end = false; if (d <= st) { e.x = w[0]; e.y = w[1]; if (++e.wi >= e.wp.length) { e.state = 'idle'; e.sp = 0; end = true } } else { e.x += dx / d * st; e.y += dy / d * st; e.dist += st }
    const l = FLo(e.x, e.y), z = fz(l[0], l[1]); e.pz += (z - e.pz) * Math.min(1, dt * 14); e.nosh = e.pz > .08; if (e.pz > .02) e.fd = e.dist; return end }          /* no footprints on the ground while it is up on the steps or the mound */
  /* one movement serves for setting a block down and, run backwards, for picking one up. ph 0: the block held at the chest; .5: the hands at the wall (or on the stack); 1: empty arms back at the sides */
  function fmv(e, hi, ph) { ph = clamp(ph, 0, 1); if (hi) e.mv = { k: 'nput', f: ph * 11 }; else if (ph < .5) e.mv = { k: 'nbend', f: ph * 10 }; else e.mv = { k: 'bend', f: 6 + (ph - .5) * 10 } }
  function fortCanvases() { if (FQ.cB || !A.fort) return; const fs = FQ.fs = A.fort.width / NF.aw, mkc = L => mk(Math.round(L.w * fs), Math.round(L.h * fs)); FQ.cB = mkc(NF.B); FQ.cF = mkc(NF.F); FQ.cP = mkc(NF.P); FQ.kd = FQ.pd = -1 }
  function fpatch(c, r) { const fs = FQ.fs, x = c.getContext('2d'); x.clearRect(r[0] * fs, r[1] * fs, r[2] * fs, r[3] * fs); x.drawImage(A.fort, r[4] * fs, r[5] * fs, r[2] * fs, r[3] * fs, r[0] * fs, r[1] * fs, r[2] * fs, r[3] * fs); c._v = (c._v || 0) + 1; const dk = dusk.get(c); if (dk) { dk.width = 0; dusk.delete(c) } }
  function fnight(S, c, n) {          // after dark, packed snow is no brighter than the snow it stands on: a darker, bluer copy of the picture is drawn
    let q = S.nc; if (!q || q.width !== c.width || q.height !== c.height) { q = S.nc = mk(c.width, c.height); S.nv = -1 } if (S.nv === c._v && Math.abs(n - S.nn) < .025) return q; S.nv = c._v; S.nn = n;
    const x = q.getContext('2d'); x.globalCompositeOperation = 'copy'; x.globalAlpha = 1; x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = (LITE ? .48 : .36) * n; x.fillStyle = 'rgb(28,44,90)'; x.fillRect(0, 0, q.width, q.height); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; const dk = dusk.get(q); if (dk) { dk.width = 0; dusk.delete(q) } return q }
  function fortSync() {          // bring the three pictures up to date with how far the building has got
    fortCanvases(); if (!FQ.cB) return; const base = (c, L) => fpatch(c, [0, 0, L.w, L.h, L.base[0], L.base[1]]);
    if (FQ.kd < 0 || FQ.kd > FQ.k) { base(FQ.cB, NF.B); base(FQ.cF, NF.F); FQ.kd = NF.k0; FQ.flI = 0 }
    while (FQ.kd < FQ.k) { const s = NF.st[FQ.kd - NF.k0]; for (let i = 1; i < s.length; i++) fpatch(s[0] ? FQ.cF : FQ.cB, s[i]); FQ.kd++ }
    const took = NF.pp.length - (NF.nb - FQ.give); if (FQ.pd < 0 || FQ.pd > took) { base(FQ.cP, NF.P); FQ.pd = 0 } while (FQ.pd < took) { for (const r of NF.pp[FQ.pd]) fpatch(FQ.cP, r); FQ.pd++ }
    if (FQ.k >= NF.ns && T > FQ.flT) { FQ.flT = T + (LITE ? .34 : .17); FQ.flI = (FQ.flI + 1) % NF.fl.f.length; const r = NF.fl.r, f = NF.fl.f[FQ.flI]; fpatch(FQ.cB, [r[0], r[1], r[2], r[3], f[0], f[1]]) } }          /* the pennant ripples */
  const fhit = (a, b) => a[0] === b[0] && a[1][0] < b[1][0] + b[1][2] && b[1][0] < a[1][0] + a[1][2] && a[1][1] < b[1][1] + b[1][3] && b[1][1] < a[1][1] + a[1][3];          // two new pieces that change the same part of the same picture
  const fcan = t => { const st = NF.st, me = st[t - NF.k0]; for (let j = FQ.k; j < t; j++) if (!FQ.early.has(j) && fhit(st[j - NF.k0], me)) return false; return true };
  function fcommit(t) { fortCanvases(); if (FQ.cB && FQ.kd >= 0) { const s = NF.st[t - NF.k0]; for (let i = 1; i < s.length; i++) fpatch(s[0] ? FQ.cF : FQ.cB, s[i]) } if (t === FQ.k) { FQ.k++; while (FQ.early.has(FQ.k)) { FQ.early.delete(FQ.k); FQ.k++ } } else FQ.early.add(t) }
  const fortReady = () => !!(NF && A.fort && A.elvesn && A.elvesm);
  function fortPop() {          // at the start of a visit the fort is part built and the crew is already at work; later in the same visit it is as far along as they have got
    FQ.crew.length = 0; FQ.flagger = null; FQ.popT = T; FQ.on = fortReady(); if (!FQ.on) return;
    if (FQ.sess !== SESS) { FQ.sess = SESS; FQ.k = /[?&]fortbuild\b/.test(location.search) ? NF.nb - 50 - Math.floor(R() * 13) : NF.nb - 3; FQ.doneT = -1;          /* 50 to 62 blocks still to set: about two and a half minutes to the flag, inside one stay of the camera */
      FQ.cued = false } FQ.give = Math.min(FQ.k, NF.nb); FQ.kd = FQ.pd = -1; FQ.early.clear();
    if (FQ.k >= NF.ns) { FQ.k = NF.ns; for (let i = 0; i < 2; i++) { const e = fortElf(i); e.ins = true; fput(e, FHOME[i][0], FHOME[i][1]); e.h = FHd(0, -1); e.st = 'home'; e.t = rnd(0, 9); FQ.crew.push(e) } if (FQ.doneT < 0) FQ.doneT = T - 99; return }
    if (FQ.k > NF.nb) FQ.k = NF.nb; const n = 5;
    for (let i = 0; i < n; i++) { const e = fortElf(i); FQ.crew.push(e);
      if (i < 2 && FQ.give < NF.nb) { e.tk = FQ.give++; e.sp_ = fspot(NF.items[e.tk]); e.snow = true; const pts = [[FPK[e.pk].u, FPK[e.pk].w]].concat(froute(FPK[e.pk], e.sp_)), j = i ? 1 : Math.max(1, pts.length - 2); fput(e, pts[j - 1][0], pts[j - 1][1]); fgo(e, pts.slice(j), 1.15); e.h = Math.atan2(e.wp[0][1] - e.y, e.wp[0][0] - e.x); e.st = 'toWall' }
      else { const nd = [0, 0, 10, 5, 8][i], s = FPK[e.pk]; fput(e, FRN[nd][0], FRN[nd][1]); fgo(e, froute({ u: FRN[nd][0], w: FRN[nd][1], ins: false }, s), 1.3); e.h = Math.atan2(e.wp[0][1] - e.y, e.wp[0][0] - e.x) } } }
  function fortSpare(e) {          // no blocks left to fetch: one goes up to raise the flag, the rest gather in front to watch
    if (!FQ.flagger) { FQ.flagger = e; const tw = NF.tower, s = { u: tw[0], w: tw[1] - tw[2] - .42, ins: true }; e.sp_ = s; fgo(e, froute(e.at, s), 1.3); e.st = 'toFlag'; return }
    const j = FQ.crew.filter(q => q.ga !== undefined).length % FGA.length, s = { u: FGA[j][0], w: FGA[j][1], ins: false }; e.ga = j; e.sp_ = s; fgo(e, froute(e.at, s), 1.3); e.st = 'toGather' }
  function stepFort(dt) {
    if (!NF) return; if (!FQ.on) { if (T - FQ.popT < 2 && fortReady()) fortPop(); return } fortSync(); const NB = NF.nb, NS = NF.ns, toCam = e => Math.atan2(ctx.CAMY - e.y, ctx.CAMX - e.x);
    if (!FQ.cued && FQ.k < NS && T - FQ.popT > 26 && !CAMV.cue && !CAMV.shot) { FQ.cued = true; camCue('1', 'fort') }
    if ((FQ.k >= NB - 12 && FQ.k < NS) || (FQ.doneT > 0 && T < FQ.doneT + 7)) nextSwitch = Math.max(nextSwitch, T + 12);          /* the camera does not change over by itself just as the last blocks and the flag go up */          /* the Zoom button may glow for the building, once, when nothing else has it */
    for (let i = FQ.crew.length - 1; i >= 0; i--) { const e = FQ.crew[i]; e.t += dt; e.wave = e.waveT > T;
      if (e.st === 'toPile') { const w_ = e.wp[e.wp.length - 1];          /* if someone is still at that side of the stack, it stops a step short and waits its turn */
        if (e.wi >= e.wp.length - 1 && Math.hypot(w_[0] - e.x, w_[1] - e.y) < .75 && FQ.crew.some(q => q !== e && q.pk === e.pk && q.st === 'pick')) { e.state = 'idle'; e.sp = 0; turn(e, Math.atan2(w_[1] - e.y, w_[0] - e.x), dt) }
        else if (fwalk(e, dt)) { e.st = 'pick'; e.t = 0; e.took = false; e.ins = false; e.at = FPK[e.pk] } }
      else if (e.st === 'pick') { const s = FPK[e.pk]; turn(e, FHd(s.fu, s.fw), dt); if (FQ.give >= NB && !e.took) { fortSpare(e); continue } if (e.t < .3) { e.hiP = NF.pile[Math.max(0, NB - FQ.give - 1)][2] > .62; continue }
        const u = (e.t - .3) / 1.25; fmv(e, e.hiP, 1 - u); if (!e.took && u >= .5) { e.took = true; e.tk = FQ.give++ }
        if (u >= 1) { e.mv = null; e.snow = true; e.sp_ = fspot(NF.items[e.tk]); fgo(e, froute(s, e.sp_), 1.15); e.st = 'toWall' } }
      else if (e.st === 'toWall') { if (fwalk(e, dt)) { e.st = 'wait'; e.t = 0; e.ins = e.sp_.ins; e.at = e.sp_ } }
      else if (e.st === 'wait') { turn(e, FHd(e.sp_.fu, e.sp_.fw), dt); if (e.t > .25 && fcan(e.tk)) { e.st = 'place'; e.t = 0; e.put = false } }
      else if (e.st === 'place') { const u = e.t / 1.35; turn(e, FHd(e.sp_.fu, e.sp_.fw), dt); fmv(e, e.sp_.hi, u); if (!e.put && u >= .5) { e.put = true; e.snow = false; fcommit(e.tk); fortPuff(e.tk) }
        if (u >= 1) { e.mv = null; if (FQ.give >= NB) fortSpare(e); else { const c = [0, 0]; for (const q of FQ.crew) if (q !== e && (q.st === 'pick' || q.st === 'toPile')) c[q.pk]++; e.pk = c[0] < c[1] ? 0 : c[1] < c[0] ? 1 : 1 - e.pk; fgo(e, froute(e.at, FPK[e.pk], true), 1.3); e.st = 'toPile' } } }          /* back for another, to whichever side of the stack is less busy */
      else if (e.st === 'toFlag') { if (fwalk(e, dt)) { e.st = 'flagWait'; e.t = 0; e.ins = true; e.at = e.sp_ } }
      else if (e.st === 'flagWait') { turn(e, FHd(0, 1), dt); if (FQ.k >= NB && e.t > .5) { e.st = 'raise'; e.t = 0; camCue('1', 'fort') } }
      else if (e.st === 'raise') { e.mv = { k: 'hang', f: e.t * 9 }; if (FQ.k < NS && e.t > .7 + .85 * (FQ.k - NB)) FQ.k++;          /* the pole comes up out of the tower in four pulls */
        if (FQ.k >= NS && e.t > .7 + .85 * (NS - NB) + .3) { e.mv = null; e.st = 'cheer'; FQ.doneT = T; snd.arp(); const o = {}, p = FW(NF.tower[0], NF.tower[1]); P2(p[0], p[1], NF.pole[NF.pole.length - 1], o); for (let q = 0; q < 26; q++) sparks.push([o.x + rnd(-6, 22), o.y + rnd(-4, 12), rnd(-40, 40), rnd(-46, 8), 0, rnd(.7, 1.6), R() < .5 ? 2 : 0]) } }
      else if (e.st === 'toGather') { if (fwalk(e, dt)) { e.st = 'gather'; e.t = 0; e.at = e.sp_ } }
      else if (e.st === 'gather') { const l = FLo(e.x, e.y); turn(e, FHd(-l[0], .4 - l[1]), dt); if (FQ.doneT > 0 && FQ.k >= NS) { e.st = 'cheer'; e.t = 0 } }
      else if (e.st === 'cheer') { if (e !== FQ.flagger) { const l = FLo(e.x, e.y); turn(e, FHd(-l[0], .4 - l[1]), dt) } else turn(e, toCam(e), dt); e.wave = true;
        if (T > FQ.doneT + 6.5) { e.wave = false;          // the one who raised the flag and one more stay inside; the others go back to their work
          if (e === FQ.flagger || !FQ.crew.some(q => q.hm === 1)) { const j = e === FQ.flagger ? 0 : 1; e.hm = j; e.sp_ = { u: FHOME[j][0], w: FHOME[j][1], ins: true }; fgo(e, froute(e.at, e.sp_), 1.1); e.st = 'toHome' }
          else { const pts = froute(e.at, { u: FRN[11][0], w: FRN[11][1], ins: false }).map(q => FW(q[0], q[1])).map(q => [q[0], q[1], 1]); pts.push([29.4, -10.8, 1], [31.2, -12.6, 1], [37, -12.6, 1]); fgo(e, pts, 1.1); e.st = 'leave' } } }
      else if (e.st === 'toHome') { if (fwalk(e, dt)) { e.st = 'home'; e.t = rnd(0, 6); e.ins = true; e.at = e.sp_ } }
      else if (e.st === 'home') { turn(e, toCam(e), dt); if (e.t > e.nx) { e.t = 0; e.nx = rnd(16, 34); e.waveT = T + 3 } else if (e.nx === undefined) e.nx = rnd(8, 20) }          /* the two who stay look out over the wall, and wave now and then */
      else if (e.st === 'leave') { if (fwalk(e, dt)) FQ.crew.splice(i, 1) }
    } }
  const fshade = blob(0, 8, 30, .62), fd_ = {}, fdep = (u, w) => { const p = FW(u, w); P2(p[0], p[1], 0, fd_); return fd_.d };
  const NFX = window.NPFX || null, NFS = window.NPFS || null, fxl = (J, src, day) => J ? J.it.map((it, i) => ({ kind: 'fortx', it, i, J, src, day, P: {}, c: null, draw: drawFortX, a: { P: {}, tm: -1, tr: 0, tg: 0, tb: 0, x: 0, y: 0 } })) : [],
    FXL = fxl(NFX, 'fortx', 0).concat(fxl(NFS, 'forts', 17)), fpuff = [];          /* forts: the two snow statues in front of the fort, from Dec 17 */
  function drawFortX(S, n) {          /* the small things standing by: the snowman on guard, the crew's shovels and bucket */
    const im = A[S.src], NFX = S.J; if (!im || !(S.a.P.s > 0)) return; const fs = im.width / NFX.aw, it = S.it; if (!S.c) { S.c = mk(Math.round(it.w * fs), Math.round(it.h * fs)); S.c.getContext('2d').drawImage(im, it.x * fs, 0, it.w * fs, it.h * fs, 0, 0, S.c.width, S.c.height); S.c._v = 1 }
    const P = S.a.P, c = n > .04 ? fnight(S, S.c, n) : S.c, rx = P.s * (it.rx || (S.i ? .7 : .85)), ry = P.s * .24; g.globalAlpha = .42 + .1 * (1 - n); g.drawImage(fshade, P.x - rx, P.y - ry * .85, 2 * rx, 2 * ry); g.globalAlpha = 1;
    blit(c, 0, 0, c.width, c.height, S.a, NFX.ppm * fs, it.ay / it.h, 1, n, 0);
    if (it.bulbs && n > .1) { const o = {}, w0 = FW(it.u, it.v); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < it.bulbs.length; i += (LITE ? 2 : 1)) { const q = it.bulbs[i], w = FW(it.u + q[0], it.v + q[1]); P2(w[0], w[1], q[2], o); const r = o.s * .16, tw = .6 + .4 * Math.sin(T * (2.2 + (i % 5) * .37) + i * 1.9 + it.u); g.globalAlpha = n * tw * .85; g.drawImage(glint[q[3] + 1], o.x - r, o.y - r, 2 * r, 2 * r) } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' } }          /* the ring of little lamps round a statue's foot */
  function fortPuff(t) {          /* loose snow knocked off as a block is set down: a few flakes burst out and fall */
    const it = NF.items[t]; if (!it || t >= NF.nb || fpuff.length > 70) return; const p = FW(it[1], it[2]);
    for (let i = 0; i < (LITE ? 4 : 8); i++) fpuff.push({ x: p[0] + rnd(-.16, .16), y: p[1] + rnd(-.1, .1), z: it[3] + .1, vx: rnd(-.55, .55), vy: rnd(-.35, .35), vz: rnd(.5, 1.4), t: 0, life: rnd(.5, .95), r: rnd(.035, .075) }) }
  function drawFortFx(n, dt) {
    if (!FQ.on || !FQ.cB) { fpuff.length = 0; return } const o = {};
    for (let i = fpuff.length - 1; i >= 0; i--) { const q = fpuff[i]; q.t += dt; if (q.t > q.life) { fpuff.splice(i, 1); continue } q.vz -= 4.2 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); P2(q.x, q.y, q.z, o); const r = o.s * q.r * (1 + q.t); g.globalAlpha = (.85 - .3 * n) * (1 - q.t / q.life); g.drawImage(flake, o.x - r, o.y - r, 2 * r, 2 * r) }
    g.globalCompositeOperation = 'lighter'; const N_ = Math.min(FQ.k, NF.nb);          /* frost on the packed snow catches the light: a glint here and there, never the same one twice running */
    for (let i = 0; i < N_; i += (LITE ? 3 : 1)) { const v = Math.sin(T * (1.1 + (i % 7) * .29) + i * 2.3); if (v < .972) continue; const it = NF.items[i]; if (it[5] !== 'f' && it[3] < .8) continue; const p = FW(it[1], it[2]); P2(p[0], p[1], it[3] + .11, o); const r = o.s * .1; g.globalAlpha = (v - .972) * 34 * (.8 - .3 * n); g.drawImage(glint[0], o.x - r, o.y - r, 2 * r, 2 * r) }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
  const NFL = window.NPFL || null, FLL = NFL ? { kind: 'fortl', it: NFL.it[0], P: {}, c: null, draw: drawFortLit, a: { P: {}, tm: -1, tr: 0, tg: 0, tb: 0, x: 0, y: 0 } } : null, fortLit = () => !!NFL && XD >= 14;
  function drawFortLit(S, n) {          /* from Dec 14 the finished fort is lit up: a garland and a string of lamps along the front wall, a block of ice with a flame in it on each front battlement, lamps round the gate, a gold star over it.
       The picture was taken with the fort in place as a mask, so it lies exactly over the fort; the page adds only the light: each lamp glows and twinkles, the ice glows warm, the star shines */
    const im = A.fortl; if (!im || !(S.a.P.s > 0) || FQ.k < NF.nb - 3) return; const fs = im.width / NFL.aw, it = S.it; if (!S.c) { S.c = mk(Math.round(it.w * fs), Math.round(it.h * fs)); S.c.getContext('2d').drawImage(im, it.x * fs, 0, it.w * fs, it.h * fs, 0, 0, S.c.width, S.c.height); S.c._v = 1 }
    const c = n > .04 ? fnight(S, S.c, n * .55) : S.c; blit(c, 0, 0, c.width, c.height, S.a, NFL.ppm * fs, it.ay / it.h, 1, n, 0);
    const o = {}, m = Math.max(n, .0); g.globalCompositeOperation = 'lighter';
    if (n > .1) { const L = NFL.bulbs, st = LITE ? 2 : 1; for (let i = 0; i < L.length; i += st) { const q = L[i], p = FW(q[0], q[1]); P2(p[0], p[1], q[2], o); const r = o.s * .17, tw = .6 + .4 * Math.sin(T * (2 + (i % 7) * .33) + i * 1.7); g.globalAlpha = n * tw * .85; g.drawImage(glint[q[3] + 1], o.x - r, o.y - r, 2 * r, 2 * r) }
      for (let i = 0; i < NFL.lant.length; i++) { const q = NFL.lant[i], p = FW(q[0], q[1]); P2(p[0], p[1], q[2], o); const r = o.s * (.4 + .04 * Math.sin(T * 6.1 + i * 2.3)); g.globalAlpha = .45 * n; g.drawImage(warm, o.x - r, o.y - r, 2 * r, 2 * r); g.globalAlpha = .9 * n; g.drawImage(glint[2], o.x - o.s * .13, o.y - o.s * .13, o.s * .26, o.s * .26) } }
    { const q = NFL.star, p = FW(q[0], q[1]); P2(p[0], p[1], q[2], o); const r = o.s * (.3 + .24 * n) * (1 + .08 * Math.sin(T * 2.6)); g.globalAlpha = .18 + .5 * n; g.drawImage(glint[6], o.x - r, o.y - r, 2 * r, 2 * r); if (n > .1 && !LITE) for (let k = 0; k < 4; k++) { const a = T * .5 + k * 1.571, rr = o.s * (.3 + .07 * Math.sin(T * 1.7 + k)), v = .5 + .5 * Math.sin(T * 3 + k * 2.1), r2 = o.s * .06 * (.5 + v); g.globalAlpha = n * v * .8; g.drawImage(glint[0], o.x + Math.cos(a) * rr - r2, o.y + Math.sin(a) * rr * .8 - r2, 2 * r2, 2 * r2) } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
  const FLY = NF ? ['B', 'F', 'P'].map(k => ({ kind: 'fort', L: k, P: {}, draw: drawFortL, a: { P: {}, tm: -1, tr: 0, tg: 0, tb: 0, x: NF.site[0], y: NF.site[1] } })) : [];
  function drawFortL(S, n) { const c0 = S.L === 'B' ? FQ.cB : S.L === 'F' ? FQ.cF : FQ.cP, L = NF[S.L], P = S.a.P; if (!c0 || !(P.s > 0)) return; const c = n > .04 ? fnight(S, c0, n) : c0;
    if (S.L !== 'F') { const k = S.L === 'B' ? 1 : .42, rx = P.s * 2.9 * k, ry = P.s * (S.L === 'B' ? 1.0 : .62), dy_ = P.s * (S.L === 'B' ? .05 : -.02);          /* it stands in its own soft shadow, a little longer toward the back right by day, like the buildings' */
      g.save(); g.translate(P.x + P.s * .1, P.y + dy_); g.rotate(.15); g.globalAlpha = .5 + .12 * (1 - n); g.drawImage(fshade, -rx, -ry, 2 * rx, 2 * ry); if (n < .9) { g.globalAlpha = .34 * (1 - n); g.drawImage(fshade, -rx * .8 + P.s * .7 * k, -ry * 1.05 - P.s * .3 * k, 2 * rx, 2 * ry) } g.restore(); g.globalAlpha = 1 }
    blit(c, 0, 0, c.width, c.height, S.a, NF.ppm * FQ.fs, L.ay / L.h, 1, n, 0) }
  function fortActs() { if (!FQ.on || !FQ.cB) return; const o = FQ.P; P2(NF.site[0], NF.site[1], 0, o); const d0 = o.d, dc = fdep(0, 1) - d0;
    for (const S of FLY) { const a = S.a.P; if (S.L === 'P') { const p = FW(NF.P.u, NF.P.v); P2(p[0], p[1], 0, S.P); a.x = S.P.x; a.y = S.P.y; a.s = S.P.s; a.d = fdep(NF.P.u, NF.P.v - 1.25); S.a.x = p[0]; S.a.y = p[1]; S.sd = d0 + dc * NF.P.v }
      else { a.x = o.x; a.y = o.y; a.s = o.s; S.P.s = o.s; S.P.x = o.x; S.P.y = o.y; S.P.d = d0; if (S.L === 'B') { S.sd = d0 + dc * (NF.ring[1] + .3); a.d = fdep(0, -1.0) } else { S.sd = d0 + dc * (-NF.ring[1] - .28); a.d = fdep(0, -NF.ring[1] - .75) } } acts2.push(S) }
    if (FLL && A.fortl && fortLit()) { const S = FLL, a = S.a.P; a.x = o.x; a.y = o.y; a.s = o.s; S.P.s = o.s; S.P.x = o.x; S.P.y = o.y; S.P.d = d0; S.sd = d0 + dc * (-NF.ring[1] - .3); a.d = fdep(0, -NF.ring[1] - .75); S.a.x = NF.site[0]; S.a.y = NF.site[1]; acts2.push(S) }
    for (const S of FXL) { if (!A[S.src] || XD < S.day) continue; const p = FW(S.it.u, S.it.v), a = S.a.P; P2(p[0], p[1], 0, S.P); a.x = S.P.x; a.y = S.P.y; a.s = S.P.s; a.d = fdep(S.it.u, S.it.v - .45); S.a.x = p[0]; S.a.y = p[1]; S.sd = d0 + dc * S.it.v; acts2.push(S) }
    for (const e of FQ.crew) { P2(e.x, e.y, e.pz, e.P); e.sd = d0 + dc * FLo(e.x, e.y)[1]; acts2.push(e) } }
  function fortGlow(n) { if (!FQ.on || !FQ.cB || n < .12) return; const o = {}; g.globalCompositeOperation = 'lighter';          // the two lanterns at the gate are lit after dark
    for (const l of NF.lant) { const p = FW(l[0], l[1]); P2(p[0], p[1], .9, o); const r = o.s * (1.15 + .06 * Math.sin(T * 5.3 + l[0] * 9)); g.globalAlpha = .5 * n; g.drawImage(warm, o.x - r, o.y - r, 2 * r, 2 * r); g.globalAlpha = .8 * n; g.drawImage(glint[2], o.x - o.s * .16, o.y - o.s * .16, o.s * .32, o.s * .32) }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' }
  /* ---- the sledding lane, up in the right-hand corner: elves ride sleds down the lantern-lit lane out of the trees, glide out on the flat and brake with their heels,
     then get up and pull the sled back up the side of the lane and in among the trees, where they turn round out of sight. Heights along both lines come from the 3D hill.
     Three riders keep it going; now and then all of them wait at the top and come down one behind the other. ---- */
  const SLD = [[54.5,70,5.74],[54.75,68.5,5.37],[55,67,5.02],[55.25,65.5,4.69],[55.5,64,4.38],[56,62.5,4.11],[56.5,61,3.87],[57,59.5,3.63],[57.5,58,3.41],[57.25,56.33,3.13],[57,54.67,2.85],[56.75,53,2.58],[56.5,51.33,2.33],[56.25,49.67,2.09],[56,48,1.85],[55.26,46.6,1.64],[54.52,45.2,1.43],[53.78,43.8,1.23],[53.04,42.4,1.04],[52.3,41,.87],[51.38,39.7,.72],[50.46,38.4,.59],[49.54,37.1,.48],[48.62,35.8,.38],[47.7,34.5,.3],[46.63,33,.21],[45.57,31.5,.14],[44.5,30,.08],[43.4,28.5,.03],[42.3,27,0]], SLU = [[44.8,26.5,.04],[45.9,28.25,.07],[47,30,.13],[48.07,31.5,.19],[49.13,33,.26],[50.2,34.5,.35],[51.16,35.9,.45],[52.12,37.3,.57],[53.08,38.7,.7],[54.04,40.1,.86],[55,41.5,1.04],[55.8,42.9,1.23],[56.6,44.3,1.43],[57.4,45.7,1.64],[58.2,47.1,1.86],[59,48.5,2.09],[59.4,50.2,2.35],[59.8,51.9,2.62],[60.2,53.6,2.9],[60.6,55.3,3.19],[61,57,3.5],[60.25,58.5,3.69],[59.5,60,3.9],[58.75,61.5,4.11],[58,63,4.34],[57.17,64.67,4.61],[56.33,66.33,4.92],[55.5,68,5.27],[55,69.5,5.62],[54.5,71,5.99]];
  const pathLen = L => { const o = [0]; for (let i = 1; i < L.length; i++) o.push(o[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return o }, SLDL = pathLen(SLD), SLUL = pathLen(SLU);
  const pathAt = (L, LL, q, o) => { let k = 1; while (k < L.length - 1 && LL[k] < q) k++; const a = L[k - 1], b = L[k], u = clamp((q - LL[k - 1]) / Math.max(1e-6, LL[k] - LL[k - 1]), 0, 1); o.x = a[0] + (b[0] - a[0]) * u; o.y = a[1] + (b[1] - a[1]) * u; o.z = a[2] + (b[2] - a[2]) * u; o.th = Math.atan2(b[1] - a[1], b[0] - a[0]); o.sl = (a[2] - b[2]) / Math.max(1e-6, LL[k] - LL[k - 1]); return o };
  const sleds = [], spray = [], slo = {}; let sledRaceAt = 0;
  function drawSled(a, n) { const up = a.upT > T || (a.v > 4.6 && a.cheer), i = (a.o * 2 + (up ? 1 : 0)) * 16 + dir16(a); a.bf = 0; a.rk = 0; a.bz = a.v > 1 ? .02 * a.P.s * Math.abs(Math.sin(a.dist * 2.3)) : 0; blit(A.sled, (i % 16) * 128, Math.floor(i / 16) * 112, 128, 112, a, 64, .8, 1, n, .55) }
  function drawPull(a, n) { drawElf(a, n); const q = a.S, i = 96 + dir16(q); q.bf = 0; q.rk = 0; q.bz = 0; blit(A.sled, (i % 16) * 128, Math.floor(i / 16) * 112, 128, 112, q, 64, .8, 1, n, .5); if (a.P.s > 0 && q.P.s > 0) { g.strokeStyle = 'rgba(70,50,36,.7)'; g.lineWidth = Math.max(.6, a.P.s * .012); g.beginPath(); g.moveTo(a.P.x, a.P.y - a.P.s * .42); g.lineTo(q.P.x, q.P.y - q.P.s * .2); g.stroke() } }
  function sledInit() {
    sleds.length = 0; spray.length = 0; sledRaceAt = 0; if (!A.sled) return;
    for (let i = 0; i < 3; i++) { const e = newElf(i, ctx); Object.assign(e, { o: i % 3, ph: 'wait', t: 2 + i * rnd(7, 11), s: 0, v: 0, sdist: 0, upT: 0, cheer: R() < .5, state: 'idle', busy: true, temp: true, path: undefined, S: { kind: 'sledS', P: {}, x: 0, y: 0, h: 0, tm: -1, tr: 0, tg: 0, tb: 0 } }); e.kind = 'sled'; e.draw = drawSled; sleds.push(e) }
    const w = sleds[2]; w.ph = 'up'; w.s = SLUL[SLUL.length - 1] * rnd(.25, .5); w.kind = 'sledw'; w.draw = drawPull; w.state = 'walk';          // one is already on the way back up, so the lane is never empty when the picture comes on
  }
  function sledRace() { if (!sleds.length || sledRaceAt > T || sleds.filter(e => e.ph === 'wait' || (e.ph === 'up' && e.s > SLUL[SLUL.length - 1] * .55)).length < 2) return false; sledRaceAt = T + 45; snd.jingle(4, .03); return true }
  function stepSleds(dt) {
    const LD = SLDL[SLDL.length - 1], LU = SLUL[SLUL.length - 1], racing = sledRaceAt > T;
    for (const e of sleds) {
      if (e.ph === 'wait') { e.t -= dt; const ready = sleds.filter(q => q.ph === 'wait').length, busy = sleds.some(q => q.ph === 'down' && q.s < 9);
        if (racing ? (ready === sleds.length || sledRaceAt - T < 22) && !busy : e.t <= 0 && !busy) { e.ph = 'down'; e.s = 0; e.v = 1.3; e.kind = 'sled'; e.draw = drawSled; e.cheer = R() < .6; if (!CAMV.cue && !CAMV.shot) camCue('1', 'sled') } continue }
      if (e.ph === 'down') { pathAt(SLD, SLDL, e.s, slo); const left = LD - e.s; let a = 9.8 * slo.sl * .62 - .22 - .011 * e.v * e.v; if (left < 9) a = Math.min(a, -e.v * e.v / (2 * Math.max(.4, left - .3)));          // gravity down the slope, drag, and heels in the snow at the end
        e.v = Math.max(0, e.v + a * dt); if (left < .5 || (left < 9 && e.v < .12)) { e.v = 0; e.ph = 'stop'; e.t = rnd(1.2, 2.2) } e.s = Math.min(LD, e.s + e.v * dt); e.dist += e.v * dt; pathAt(SLD, SLDL, e.s, slo); e.x = slo.x; e.y = slo.y; e.z = slo.z; e.h = ang(e.h, slo.th, Math.min(1, dt * 6));
        e.sdist += e.v * dt; if (e.P.s > 0 && e.sdist > .28 && e.v > .4) { e.sdist = 0; const px = -Math.sin(e.h), py = Math.cos(e.h), o1 = {}, o2 = {}; P2(e.x + px * .25, e.y + py * .25, e.z, o1); P2(e.x - px * .25, e.y - py * .25, e.z, o2); for (const o of [o1, o2]) prints.push({ x: o.x, y: o.y, r: Math.max(.8, o.s * .035), t: T }); while (prints.length > 520) prints.shift()          // two runner lines in the snow
          if (e.v > 2.2 || left < 8) for (let k = 0; k < (left < 8 ? 3 : 1); k++) spray.push([e.P.x + rnd(-3, 3), e.P.y - 1, rnd(-9, 9) - Math.cos(facing(e) + Math.PI / 2) * 8, rnd(-16, -5), 0, rnd(.35, .7), Math.max(1.2, e.P.s * .09)]) }
        continue }
      if (e.ph === 'stop') { e.t -= dt; if (e.t <= 0) { e.ph = 'up'; e.s = 0; e.kind = 'sledw'; e.draw = drawPull; e.state = 'walk'; e.wave = false; e.talk = false; e.carry = false; e.pose2 = null; e.h += Math.PI } continue }
      const sp = 1.3; e.s += sp * dt; e.dist += sp * dt; pathAt(SLU, SLUL, e.s, slo); e.x = slo.x; e.y = slo.y; e.z = slo.z; e.h = ang(e.h, slo.th, Math.min(1, dt * 4)); e.state = 'walk'; e.sp = sp;
      e.sdist += sp * dt; if (e.P.s > 0 && e.sdist > .4) { e.sdist = 0; e.foot = !e.foot; prints.push({ x: e.P.x + (e.foot ? 1 : -1) * e.P.s * .07, y: e.P.y, r: Math.max(.9, e.P.s * .05), t: T }) }          // footprints up the side of the lane
      const q = e.S; pathAt(SLU, SLUL, Math.max(0, e.s - 1.25), slo); q.x = slo.x; q.y = slo.y; q.z = slo.z; q.h = slo.th;
      if (e.s >= LU) { e.ph = 'wait'; e.t = racing ? 0 : rnd(3, 16) }
    }
    for (let j = spray.length - 1; j >= 0; j--) { const p = spray[j]; p[4] += dt; if (p[4] > p[5]) { spray.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; p[3] += 34 * dt }
  }
  function drawSpray(n) { if (!spray.length) return; for (const p of spray) { const u = p[4] / p[5]; g.globalAlpha = (1 - u) * (.75 - .25 * n); const z = p[6] * (1 + 1.4 * u); g.drawImage(flake, p[0] - z, p[1] - z, 2 * z, 2 * z) } g.globalAlpha = 1 }
  const dir = Director([['flight', 3.5, () => { if (REST()) return false; if (XD === 25 || EVC() || runs.some(r => r.on) || psBusy()) return false; launchRuns(3); return true }], ['sleigh', 3.2, () => !REST() && hitchNow()], ['zoom', 3, () => !REST() && zoomies()], ['feed', 3, dinner], ['feed2', 3, () => REST() && dinner()], ['carrot2', 2.6, () => REST() && carrot()], ['carrot', 2.6, carrot], ['nap', 2.8, napStart], ['play', 1.2, () => splay.due() && splay.start()], ['fire', 2, () => camp.start()], ['parade', 2.5, () => sparade.start()], ['sledrace', 2.2, sledRace],
    ['team', 2, () => !REST() && teamFly()], ['stars', 1.2, () => nightAt(now()) > .4 && starShower()], ['aurora', 1.2, auroraFlare], ['gust', 1.2, snowGust],
    ['run', 3, stampede, 10], ['eve', 3, () => { if (EVC()) return zoomies(); if (runs.some(r => r.on) || psBusy()) return false; launchRuns(8); return true }, 24]].concat(dayEv(ctx, sconvoy, pathUp, sring, sroll, sbell, shares, NPXD.stableSpots).map(e => e[0] === 'sleighfly' ? ['sleighfly', 3, hitchNow, 21] : e)), [14, 22], '1');
  function stepRun(dt) {          // one to three in a row, a few seconds apart
    if (!runs.some(r => r.on)) { if (T > nextRun && !psBusy()) launchRuns(STORY.stable.flightTeam); return }          // nobody takes off from the runway while a team is being hitched or unhitched: they share the way down from the barn
    for (const r of runs) if (r.on) stepOne(r, dt);
    if (!runs.some(r => r.on)) nextRun = T + STORY.stable.flightEvery * rnd(.75, 1.3);
  }
  function populate() {
    els.length = 0; deer.length = 0; sparks.length = 0; for (const s of ctx.SPOTS) s.busy = false;
    sconvoy.clear(); shares.clear(); sring.clear(); sroll.clear(); sbell.clear(); fly.length = 0;
    if (XD === 18 && !xseen['1:' + XD]) xlS.dark(XD); else xlS.setDay(XD, !xseen['1:' + XD]); if (props2.some(p => p.decor && p.grow < 1) || !props2.some(p => p.decor) !== !(XD >= 7)) setProps(); xrevAt2 = xlS.pending || props2.concat(hillS).some(p => p.fresh) ? T + 6 : 1e9;
    splay.reset(rnd(150, 300) / Math.max(.2, STORY.town.play)); shw.length = 0; shNext = T + rnd(5, 8); srd.out = !!santa || T - santaLast < 240 || (santaAt < 1e8 && santaAt - T < 45); srd.k = srd.j = srd.out ? 4 : 0; srd.f = 1; srd.next = T + rnd(4, 7); srd.back = 0; srd.act = 0; sparade.clear(); camp.clear(); feed = null; treat = null; nap = null; nuz = null; nurseT = 5; nuzT = 9; care = null; careT = 7; schoolMake(); fireBoost = 0; for (const d of deer) d.gift = 0; sledInit(); dir.reset(rnd(6, 10)); after(.05, () => dir.script((REST() ? ['feed', 'fireworks', 'carrot', 'parade', 'fire', 'feed2'] : openList(OPEN_S)), 13.5)); if (props2.some(p => p.live)) setProps();
    const ne = STORY.stable.elves, nh = STORY.stable.herd, nc = Math.min(Math.max(3, STORY.stable.calves), nh);          // at least three calves: the babies are what this camera is for
    for (let i = 0; i < ne + 3; i++) { const e = newElf(i, ctx); if (i >= ne) { e.state = 'gone'; e.t = rnd(.5, 10) } els.push(e) }
    for (let i = 0; i < nh + nc; i++) { const c = pick(PADD), d = { kind: 'deer', P: {}, draw: drawDeer, star: i === nh - 1, v: i % 4, sc: 1, x: K.wx(c), y: K.wy(c), h: R() * TAU, sp: rnd(.85, 1.35), state: 'idle', t: rnd(0, 8), dist: R() * 3, graze: R() < .5, grazeNext: false, leaving: false, parent: null, dur: 5, pt: rnd(1, 4), look: 0, path: null, pi: 0, tm: -1, tr: 0, tg: 0, tb: 0 };
      if (i >= nh) { d.parent = deer[(i - nh) % Math.max(1, nh - 1)]; d.sc = .6; d.v = 1; d.sp = rnd(1.2, 1.7); d.x = d.parent.x + 1; d.y = d.parent.y - .6 }
      else if (rtOn && i < 3 && i !== nh - 1 && (d.rtq = rtSpot(d))) { d.x = d.rtq[0]; d.y = d.rtq[1]; d.rt = true; d.h = Math.atan2(RTP.at[1] - d.y, RTP.at[0] - d.x); d.t = rnd(7, 14); d.graze = false }          // the picture comes on with a few of them already at their tree
      else for (let k = 0; k < 20; k++) { let q = GATH.length && k < 10 && R() < .6 ? nearGather() : null; if (!q) { const c2 = pick(PADD); q = [K.wx(c2), K.wy(c2)] } if (freeSpot(q[0], q[1], d)) { d.x = q[0]; d.y = q[1]; break } }
      deer.push(d) }
    for (const r of runs) r.on = false; nextRun = T + rnd(12, 25); psReset(); ps.next = 0; fortPop();
    if (XD === 23 || (XD === 24 && teamPhase === 0)) lineUp();
    if (XD === 24 && teamPhase >= 1) { const moms = new Set(deer.filter(d => d.parent).map(d => d.parent)); for (let i = deer.length - 1; i >= 0; i--) { const d = deer[i]; if (!d.parent && !moms.has(d)) deer.splice(i, 1) } }          /* Christmas Eve after the team has gone: only the mothers and calves are home */
  }
  function teamTakeoff() {          /* Christmas Eve at the stables: the team sets off together, the white reindeer first, runs along the cleared ground and lifts into the sky towards the square */
    const tm = deer.filter(d => d.team).sort((a, b) => b.team - a.team); tm.forEach((d, i) => { d.toff = { t: -i * .35 }; d.state = 'toff' }); snd.jingle(8, .045) }

  /* Dec 23: the team that will pull the sleigh stands lined up in harness on the cleared ground where the training course was, in pairs, the white reindeer in front.
     On Christmas Eve the same nine, in the same order, go to the square. Their places: four pairs behind the leader, all facing the same way. */
  const TEAMH = -.12, TEAM0 = [10.6, -14.6];
  function teamSlot(k) { const c = Math.cos(TEAMH), s = Math.sin(TEAMH); if (k === 8) { const a = 4 * 2.8 + .6; return [TEAM0[0] + c * a, TEAM0[1] + s * a] } const a = Math.floor(k / 2) * 2.8, w = (k % 2 ? 1 : -1) * .9; return [TEAM0[0] + c * a - s * w, TEAM0[1] + s * a + c * w] }
  function lineUp() {
    const moms = new Set(deer.filter(d => d.parent).map(d => d.parent)); let ad = deer.filter(d => !d.parent); const lead = ad.find(d => d.star); ad = ad.filter(d => d !== lead && !moms.has(d));          /* the mothers stay with their calves */
    while (ad.length < 8) { const c = pick(PADD), d = { kind: 'deer', P: {}, draw: drawDeer, star: false, v: 3, sc: 1, x: K.wx(c), y: K.wy(c), h: 0, sp: rnd(.9, 1.2), state: 'idle', t: 5, dist: R() * 3, graze: false, grazeNext: false, leaving: false, parent: null, dur: 5, pt: 3, look: 0, path: null, pi: 0, tm: -1, tr: 0, tg: 0, tb: 0 }; deer.push(d); ad.push(d) }
    const team = ad.slice(0, 8).concat(lead ? [lead] : []);
    team.forEach((d, k) => { const q = teamSlot(k); d.v = d.star ? d.v : 3; d.team = k + 1; d.x = q[0]; d.y = q[1]; d.h = TEAMH; d.state = 'idle'; d.t = 1e6; d.pt = rnd(2, 6); d.graze = false; d.pose = null; d.rt = false; d.path = null; d.look = 0 });
    ad.slice(8).forEach(d => { d.v = d.v === 3 ? 0 : d.v });          /* any extra grown-ups stay with the mothers, out of harness */
  }
  function update(dt) { for (const e of els) stepElf(e, dt); for (const d of deer) stepDeer(d, dt); giveWay(ps.lead && ps.ph === 'call' && ps.lead.on ? deer.concat([ps.lead]) : deer, K.isWalk, dt); stepAside(acts2, acts2, K.isWalk, dt, d => deer.includes(d), d => { if (restOK(d) && !d.parent && !(nap && (nap.A === d || nap.B === d)) && !(treat && treat.d === d) && T - (d.shT || -9) > 4) { d.shT = T; chooseDeer(d) } }); stepRun(dt); stepPS(dt); stepFort(dt); splay.step(dt); sparade.step(dt); camp.step(dt); stepSleds(dt); stepFeed(dt); stepTreat(dt); stepNap(dt); stepNurse(dt); stepCare(dt); stepSchool(dt); dir.step(); xlS.step(dt, sparks); stepDecor([props2, hillS], dt, sparks); sconvoy.step(dt); shares.step(dt); sring.step(dt); sroll.step(dt); sbell.step(dt);
    if (T > xrevAt2) { xrevAt2 = 1e9; xseen['1:' + XD] = true; const a = xlS.start(), b = growDecor([props2, hillS]); if (a || b) snd.arp(); if (DAILY[XD]) after(8, () => { try { if (!dir.ran(DAILY[XD][0], 90)) dir.soon(DAILY[XD][0]) } catch (e) {} }) } }
  const BU = N2.bulbs, TB = N2.tbulbs, bph = new Float32Array(BU.length), bsp = new Float32Array(BU.length); for (let i = 0; i < BU.length; i++) { bph[i] = R() * TAU; bsp[i] = rnd(.7, 2.6) }
  const SPK = N2.sparkle || [];
  function lights(n, t, dt) {
    const k = Math.min(1, .3 + .95 * n); g.globalCompositeOperation = 'lighter';
    const th_ = .92 - .5 * shimE; for (let i = 0; i < BU.length; i++) { const v = Math.sin(t * bsp[i] * (1 + shimE) + bph[i]); if (v < th_) continue; const b = BU[i], a = (v - th_) / (1 - th_), r = 2.4 + b[3] * 1.4; g.globalAlpha = a * a * .5 * k; g.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
    for (let i = 0; i < TB.length; i++) { const b = TB[i], v = Math.sin(t * (1.1 + (i % 7) * .23) + i * 1.3); if (v < .8) continue; const r = 2.8 + b[3] * 1.4; g.globalAlpha = (v - .8) * 2.8 * k; g.drawImage(glint[b[2]], b[0] - r, b[1] - r, 2 * r, 2 * r) }
    const rs = 15 + 3 * Math.sin(t * 1.7); g.globalAlpha = (.4 + .12 * Math.sin(t * 2.3)) * k; g.save(); g.translate(N2.star[0], N2.star[1]); g.rotate(t * .05); g.drawImage(starGlow, -rs, -rs, 2 * rs, 2 * rs); g.restore();
    for (let i = 0; i < N2.lamps.length; i++) { const l = N2.lamps[i], r = l[2] * 1.5; g.globalAlpha = (.1 + .035 * Math.sin(t * 5.3 + i * 2.1) + .02 * Math.sin(t * 13.7 + i)) * n; g.drawImage(warm, l[0] - r, l[1] - r, 2 * r, 2 * r) }
    for (let i = 0; i < N2.lanterns.length; i++) { const l = N2.lanterns[i], r = l[2] * .5; g.globalAlpha = (.07 + .05 * Math.sin(t * 6.1 + i * 1.7) * Math.sin(t * 2.3 + i)) * n; g.drawImage(warm, l[0] - r, l[1] - r, 2 * r, 2 * r) }
    for (let i = 0; i < N2.runway.length; i++) { const l = N2.runway[i], w = Math.sin(t * 3.2 - (i >> 1) * .85), a = w > 0 ? w * w * w : 0; if (a < .04) continue; const r = 3 + l[2] * .6; g.globalAlpha = a * (.35 + .65 * n); g.drawImage(glint[2], l[0] - r, l[1] - r, 2 * r, 2 * r) }
    for (const f of N2.fire) { const pm = f[2]; for (let j = 0; j < 4; j++) { const fl = .5 + .5 * Math.sin(t * (9 + j * 3.7) + j * 2), r = pm * (.5 + .35 * fl + j * .12) * (1 + .5 * fireBoost); g.globalAlpha = (.3 + .25 * fl) * (.45 + .55 * n); g.drawImage(j % 2 ? warm : glint[2], f[0] - r + pm * .1 * Math.sin(t * 7 + j), f[1] - r * (1 + j * .25), 2 * r, 2 * r) }
      for (let q = 0; q < 1 + 2 * fireBoost; q++) if (R() < .35 + .5 * fireBoost) sparks.push([f[0] + rnd(-4, 4), f[1] - 4, rnd(-8, 8) * (1 + fireBoost) + wind * 12, rnd(-38, -16) * (1 + .6 * fireBoost), 0, rnd(.6, 1.4) * (1 + .5 * fireBoost), 2]) }
    for (let i = 0; i < SPK.length; i++) { const v = Math.sin(t * (1.3 + (i % 9) * .31) + i * 2.7); if (v < .965) continue; const p = SPK[i]; g.globalAlpha = (v - .965) * 28 * (.5 + .4 * n); g.drawImage(glint[i % 5 ? 0 : 4], p[0] - 4, p[1] - 4, 8, 8) }
    for (let j = sparks.length - 1; j >= 0; j--) { const p = sparks[j]; p[4] += dt; if (p[4] > p[5]) { sparks.splice(j, 1); continue } p[0] += p[2] * dt; p[1] += p[3] * dt; const a = 1 - p[4] / p[5]; g.globalAlpha = a * (.5 + .5 * Math.sin(p[4] * 30 + j)); g.drawImage(glint[p[6]], p[0] - 4, p[1] - 4, 8, 8) }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  function render(dt) {
    const n = nightAt(now()), t = T; drawSky(n, t, dt);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; const nb = (n - DUSK) / (1 - DUSK); if (nb < .98) g.drawImage(B.plateD, 0, 0, BW, BH); if (nb > .02) { g.globalAlpha = nb; g.drawImage(B.plateN, 0, 0, BW, BH); g.globalAlpha = 1 }
    drawFront(nb); drawRead(n, nb, dt); drawShadows(n, dt); drawPrints(n); acts2.length = 0;
    for (const e of els) if (e.state !== 'gone') { P2(e.x, e.y, e.pz || 0, e.P); acts2.push(e) }
    for (const d of deer) if (d.state !== 'gone') { P2(d.x, d.y, 0, d.P); acts2.push(d) } psActs();
    for (const r of runs) if (r.on && r.wait <= 0) { P2(r.x, r.y, r.air, r.P); P2(r.x, r.y, 0, r.G); acts2.push(r) }
    for (const p of props2) { P2(p.x, p.y, 0, p.P); acts2.push(p) }
    for (const d of jumpers) { P2(d.x, d.y, JSZ + d.z, d.P); acts2.push(d) } for (const b of jbars) { P2(b.x, b.y, JSZ, b.P); acts2.push(b) } if (coach) { P2(coach.x, coach.y, JSZ, coach.P); acts2.push(coach) }
    for (const p of gifts) { const sl = p.t0 === undefined ? 1 : smooth(clamp((T - p.t0) / .45, 0, 1)); if (sl >= 1) P2(p.x, p.y, 0, p.P); else P2(lerp(p.x0, p.x, sl), lerp(p.y0, p.y, sl), 0, p.P); acts2.push(p) }
    for (const e of sleds) if (e.ph !== 'wait') { P2(e.x, e.y, e.z, e.P); if (e.ph === 'up') P2(e.S.x, e.S.y, e.S.z, e.S.P); acts2.push(e) }
    for (const p of hillS) { P2(p.x, p.y, p.z, p.P); acts2.push(p) }
    for (const u of sconvoy.units) if (u.on) { P2(u.x, u.y, 0, u.P); acts2.push(u) }
    for (const h of shares.hs) if (!h.hid) { P2(h.x, h.y, 0, h.P); acts2.push(h) }
    for (const q of sroll.balls) { P2(q.x, q.y, 0, q.P); acts2.push(q) } fortActs();
    acts2.sort((a, b) => (b.sd === undefined ? b.P.d : b.sd) - (a.sd === undefined ? a.P.d : a.sd));          /* sd: the fort and its builders are put in order along the line of sight at that spot, which is not square to the picture there */
    for (const a of acts2) a.draw(a, n); life(acts2, dt); drawBreaths(dt, n); splay.draw(n); drawTreat(n); drawSpray(n);
    drawSmoke(n, t, N2.chims); santaSmoke(n, t); xlS.draw(n, t); decorGlow([props2, hillS], n, t); lights(n, t, dt); if ((rtOn || evCur) && n > .05) { g.globalCompositeOperation = 'lighter'; if (rtOn) dpGlow(RTP, n, t, true); if (evCur) dpGlow(evCur, n, t, true); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over' } fortGlow(n); drawFortFx(n, dt); sconvoy.glow(n); drawWave([[BU, BU.length], xlS.span], N2.star[0], N2.star[1]); drawFly(n, dt); drawFwLight(dt); drawSnow(n, t, dt);
    drawVig(n);
  }
  return { teamTakeoff, hasTeam: () => deer.some(d => d.team && d.state !== 'gone'), dpNow, evc: () => evCur ? evCur.id : null, chairEmpty: () => srd.out, ctx, label: 'North Pole Cam 2 · Reindeer Stables', get nuz() { return nuz }, get care() { return care }, ps, hitchNow, psNear, fort: FQ, srd, sfa, shw, shadowNow, SWIN, jumpers, get coach() { return coach }, ready: () => rdy, load, populate, update, render, clear() { els.length = 0; deer.length = 0; sparks.length = 0; for (const r of runs) r.on = false; splay.clear(); sparade.clear(); camp.clear(); sconvoy.clear(); shares.clear(); sring.clear(); sroll.clear(); sbell.clear(); feed = null; fireBoost = 0 }, deer, els, run, runs, K, setProps, SLOT2, dir, xl: xlS, get props() { return props2 }, get hill() { return hillS }, get dsp() { return DSP2 }, splay, sparade, camp, gifts, zoomOne, acts2, sleds, sledRace, get feed() { return feed }, get treat() { return treat }, get nap() { return nap }, napSpots: () => [PADD.length, PADD.filter(c => seenAt(ctx, K.wx(c), K.wy(c), .5)).length, PADD.filter(c => seenAt(ctx, K.wx(c), K.wy(c), .15)).length, PADD.filter(c => open_(K.wx(c), K.wy(c), .8)).length, PADD.filter(c => open_(K.wx(c), K.wy(c), .8) && Math.abs(K.wx(c)) <= 15 && K.wy(c) >= -20 && K.wy(c) <= 3).length], fly() { for (const r of runs) r.on = false; nextRun = 0 } };
})();
const SCENES = stable ? [town, stable] : [town]; let cur = 0, nextSwitch = 1e9, switching = false;
/* ---------- a tap (or a click) on the picture: a puff of sparkle where it landed, and whoever is nearest notices.
   An elf stops, turns to the camera and waves; a reindeer lifts its head and looks; a calf at the stables tears off round the paddock. Anyone in the middle of a job carries on. ---------- */
const turning = []; let tapN = 0;
function tapAt(cx, cy) {
  if (state !== 'live' || switching) return null; const r = cv.getBoundingClientRect(), s = Math.max(r.width / BW, r.height / BH); let x = (cx - r.left - (r.width - BW * s) / 2) / s, y = (cy - r.top - (r.height - BH * s) / 2) / s;
  if (!(x >= 0 && x <= BW && y >= 0 && y <= BH)) return null; x = (x - CAMV.tx) / CAMV.z; y = (y - CAMV.ty) / CAMV.z; for (let k = 0; k < 10; k++) fsp.push([x + rnd(-7, 7), y + rnd(-7, 7), rnd(-36, 36), rnd(-50, 12), 0, rnd(.5, 1.1), R() < .5 ? 2 : 0]);
  const sc = SCENES[cur], L = cur === 0 ? elves.concat(visitors, benchers) : sc.els.concat(sc.deer, sc.sleds.filter(e => e.ph !== 'wait'), sc.fort ? sc.fort.crew : []); let best = null, bd = 1e9;
  for (const a of L) { if (a.state === 'gone' || !a.P || !(a.P.s > 0)) continue; const hgt = a.P.s * (a.kind === 'deer' ? 1.15 * (a.sc || 1) : .95), d = Math.hypot(a.P.x - x, a.P.y - hgt * .5 - y); if (d < Math.max(40, hgt * .85) && d < bd) { bd = d; best = a } }
  snd.chime(PENT[(tapN++) % 7] * 2, 0, .3, .025); if (!best) return 'sparkle';
  const toCam = Math.atan2(X.CAMY - best.y, X.CAMX - best.x);
  if (best.ph) { if (best.ph === 'down') { best.upT = T + 3; return 'sled' } return 'busy' }
  if (best.kind === 'deer') {
    if (best.hit || best.pose || best.gift || best.fed || best.zoom > 0 || best.leaving || best.air) return 'busy';
    if (cur === 1 && best.parent && sc.zoomOne(best)) { snd.jingle(3, .025); return 'calf' }
    if (best.state !== 'idle') return 'busy'; best.graze = false; best.look = 0; best.pt = 3.8; best.t = Math.max(best.t, 3.8); turning.push([best, toCam, T + 2.4]); snd.jingle(2, .03); return 'deer' }
  if (best.fort) { if (best.st !== 'home') return 'busy'; best.waveT = T + 2.8; return 'elf' }          /* the two who stay in the finished fort wave back */
  if (best.bench) { if (best.state !== 'idle' || (best.mv && best.mv.k === 'bend')) return 'busy'; best.waveT = T + 2.8; if (best.bench !== 'carry') best.rest = Math.max(best.rest, .2); return 'elf' }          /* a worker at the toy bench looks up from the job and waves */
  if (best.busy || best.carry || best.leaving || best.temp || best.drop || best.kind !== 'elf' || best.path === undefined) return 'busy';
  if (best.state === 'walk') { best.sp = 0; best.state = 'idle' } best.t = Math.max(best.state === 'idle' ? 3.2 : 0, 3.2); best.wave = true; best.talk = false; best.face = toCam; return 'elf';
}
function stepTurn(dt) { for (let i = turning.length - 1; i >= 0; i--) { const [a, h, until] = turning[i]; if (T > until || a.state !== 'idle') { turning.splice(i, 1); continue } const d = Math.atan2(Math.sin(h - a.h), Math.cos(h - a.h)); a.h += clamp(d, -2.4 * dt, 2.4 * dt) } }
/* ---------- the camera operator: when something is going on, the camera pushes in on it, follows it, holds, and pulls back to the whole view.
   One close-up at a time, none across a camera change, and the whole view comes back for a while between two of them. ?nozoom switches it off. ---------- */
const NOZOOM = /[?&]nozoom\b/.test(location.search), CAMV = { z: 1, x: BW / 2, y: BH / 2, tx: 0, ty: 0, shot: null, cue: null, seenSanta: null, n: 0, else_: 0, mark: { x: 0, y: 0, a: 0, live: false } };
const cenP = L => { let x = 0, y = 0, n = 0; for (const a of L) if (a && a.P && a.P.s > 0 && a.state !== 'gone') { x += a.P.x; y += a.P.y - a.P.s * .5; n++ } return n ? [x / n, y / n] : null };
const FOCUS = { '0': {
    decor: { z: 1.9, hold: 24, when: () => hdo && hdo.phase >= 1, at: () => { if (!hdo) return null; const sw = hdo.h.rows[hdo.row].sw, s_ = sw[sw.length >> 1]; return [s_.cx, s_.cy + 34] } },
    bench: { z: 2.2, hold: 14, when: () => ALT === 3 && benchers.length > 3 && (benchers[3].step >= 1 || !!bcour), at: () => [764, 866] },
    market: { z: 1.8, hold: 16, when: () => mkt && mkt.phase > 0, at: () => mkt ? cenP(mkt.who) : null },
    parade: { z: 1.7, hold: 18, when: () => tparade.now && tparade.now.who.some(e => !e.q && e.state === 'idle'), at: () => { const q = tparade.now, b = NP.slbox; return q && q.phase < 2 ? [(b[0] + b[2]) / 2 - 30, (b[1] + b[3]) / 2 + 10] : null } },
    carol: { z: 1.7, hold: 13, when: () => !!carol.there(), at: () => { const w = carol.there(); return w ? cenP(w) : null } },
    redwave: { z: 2.3, hold: 30, when: () => !!xm && xm.ph >= 1, at: () => cenP(reds) },
    choir: { z: 1.9, hold: 22, when: () => !!sqchoir.there(), at: () => { const w = sqchoir.there(); return w ? cenP(w) : null } },
    gather: { z: 1.45, hold: 26, when: () => !!(sqring.now && sqring.now.phase === 1), at: () => sqring.now ? cenP(sqring.now.who) : null },
    play: { z: 1.6, hold: 16, when: () => tplay.now && tplay.now.phase === 1, at: () => tplay.now && tplay.now.phase === 1 ? cenP(tplay.now.who) : null },
    boat: { z: 2.5, hold: 60, when: () => !!BQ.visit && BQ.visit.b.st !== 'go', at: () => { const o = {}; proj(LAND_X, bsy(LAND_X) + 1.6, 0, o); return [o.x, o.y] } },
    owl: { z: 2.1, hold: 30, when: () => fly.some(f => f.k === 'owl' && f.per), at: () => { const f = fly.find(q => q.k === 'owl'); return f ? [f.x, f.y - (f.sc || 30) * .3] : null } } },
  '1': stable ? {
    carrot: { z: 1.9, hold: 13, when: () => stable.treat && stable.treat.phase >= 1, at: () => { const q = stable.treat; return q ? cenP([q.e, q.d]) : null } },
    parade: { z: 1.7, hold: 17, when: () => { const q = stable.sparade.now; return q && q.who.some(e => !e.q && e.state === 'idle') }, at: () => { const q = stable.sparade.now; return q && (q.phase < 2 || q.t < 4) ? cenP(q.who.map(e => e.to && e.to[4]).filter(Boolean)) : null } },
    sled: { z: 2.3, hold: 40, when: () => stable.sleds.some(e => e.ph === 'down' && e.s > 7), at: () => { const L = stable.sleds.filter(e => e.ph === 'down' || e.ph === 'stop'); return L.length ? cenP(L) : null } },
    sledrace: { z: 2.2, hold: 40, when: () => stable.sleds.some(e => e.ph === 'down' && e.s > 7), at: () => { const L = stable.sleds.filter(e => e.ph === 'down' || e.ph === 'stop'); return L.length ? cenP(L) : null } },
    feed: { z: 1.5, hold: 14, when: () => stable.feed && stable.feed.phase === 1, at: () => stable.feed ? cenP([stable.feed.e]) : null },
    nap: { z: 1.9, hold: 16, when: () => stable.nap && stable.nap.phase >= 1, at: () => stable.nap ? cenP([stable.nap.A, stable.nap.C]) : null },
    school: { z: 2.0, hold: 20, when: () => true, at: () => [(stable.jumpers[0].P.x + stable.jumpers[1].P.x + stable.jumpers[2].P.x) / 3, (stable.jumpers[0].P.y + stable.jumpers[1].P.y + stable.jumpers[2].P.y) / 3 - 20] },
    window: { z: 2.6, hold: 14, when: () => stable.shw.length > 0 || T < stable.srd.act, at: () => { const q = stable.SWIN; return q ? [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2 - 10] : null } },
    fort: { z: 2.3, hold: 150, when: () => stable.fort.on && (stable.fort.k < NPF.ns || T < stable.fort.doneT + 9), at: () => { const P = stable.fort.P; return P.s > 0 ? [P.x + P.s * .6, P.y - P.s * 1.0] : null } },
    sleigh: { z: 1.7, hold: 70, when: () => { const q = stable.ps; return q.ph === 'pole' || q.ph === 'rope' || q.ph === 'unhitch' || (q.ph === 'call' && q.far.on && q.far.pi > q.far.path.length - 3) }, at: () => { const q = stable.ps; return q.P.s > 0 ? [q.P.x + q.P.s * 1.2, q.P.y - q.P.s * .9] : null } },
    brush: { z: 2.4, hold: 16, when: () => stable.care && stable.care.phase === 1, at: () => stable.care ? cenP([stable.care.e, stable.care.d]) : null },
    nuzzle: { z: 2.3, hold: 10, when: () => stable.nuz && stable.nuz.phase === 1, at: () => stable.nuz ? cenP([stable.nuz.A, stable.nuz.C]) : null },
    fire: { z: 1.7, hold: 12, when: () => !!stable.camp.there(), at: () => { const w = stable.camp.there(); return w ? cenP(w) : null } },
    play: { z: 1.6, hold: 16, when: () => stable.splay.now && stable.splay.now.phase === 1, at: () => stable.splay.now && stable.splay.now.phase === 1 ? cenP(stable.splay.now.who) : null },
    owl: { z: 2.1, hold: 30, when: () => fly.some(f => f.k === 'owl' && f.per), at: () => { const f = fly.find(q => q.k === 'owl'); return f ? [f.x, f.y - (f.sc || 30) * .3] : null } } } : {} },
  FOCUS_V = { z: 1.6, hold: 24, when: () => santa && santa.P && santa.P.s > 0 && santa.P.x > 140 && santa.P.x < 1780, at: () => santa && santa.P && santa.P.s > 0 ? [santa.P.x, santa.P.y - santa.P.s * .8] : null };          // the visitor on Dec 21 to 24 is followed across the square
/* The camera never moves by itself, and nothing is drawn over the picture to point things out. While something is going on, the Zoom button
   beside Music and Full screen glows: a tap on it takes the camera in on that spot. It stays in while the happening lasts and comes back a few seconds after it ends,
   or at once when Zoom out is pressed. With nothing marked, the button goes in on the middle of the square or the paddock. */
function camCue(id, k, daily) { if (NOZOOM || id !== String(cur)) return; const f = FOCUS[id] && FOCUS[id][k], s = CAMV.shot; if (f) CAMV.cue = { f, t0: T, live: false };
  else if (((s && s.out < 0) || CAMV.man) && (daily || !QUIET.has(k))) CAMV.else_ = T + 9 }          /* something is starting elsewhere while the camera is close: the Zoom out button glows for a while */
function camReset() { const c = CAMV; c.shot = null; c.cue = null; c.man = false; c.goal = null; c.z = 1; c.tx = c.ty = 0; c.else_ = 0; c.mark.live = false; c.mark.a = 0; zoomBtn() }
const FOCUS_D = [{ z: 1.6, hold: 75, when: () => true, at: () => [960, 800] }, { z: 1.6, hold: 75, when: () => true, at: () => [960, 760] }], zb = $('zoom'), zw = $('zwrap'); let zbKey = '';
function zoomBtn() { if (!zb) return; const c = CAMV, inn = !!(c.shot && c.shot.out < 0) || (!c.shot && !!c.man && !(c.goal && c.goal.z <= 1)), hot = false /* Dec 14: the button no longer glows or pulses to call attention; it only zooms when it is tapped */, key = (inn ? 'o' : 'i') + (hot ? 'h' : ''); if (key === zbKey) return; zbKey = key;
  zb.textContent = inn ? 'Zoom out' : 'Zoom in'; zb.setAttribute('aria-pressed', String(inn)); zb.classList.toggle('hot', hot); zw.classList.toggle('hot', hot); zw.classList.toggle('in', inn); zb.hidden = NOZOOM }          /* the button stays in view while the camera is close, so there is always a way back out */
function zoomIn() { const c = CAMV; if (NOZOOM || c.shot || c.man || c.goal || switching || state !== 'live') return false; const live = c.mark.live && c.cue, f = live ? c.cue.f : FOCUS_D[cur] || FOCUS_D[0]; let p = null; try { p = f.at() } catch (e) {} if (!p) return false;
  c.x = p[0]; c.y = p[1]; c.shot = { f, t: 0, out: -1, lost: -1 }; if (live) c.cue = null; c.mark.live = false; c.else_ = 0; c.n++; snd.chime(PENT[4] * 2, 0, .35, .03); zoomBtn(); return true }
function zoomOut() { const s = CAMV.shot; if (s && s.out < 0) { s.out = s.t; zoomBtn() } }
/* Zoom anywhere, by hand: pinch on a touch screen, the scroll wheel or a trackpad pinch on a computer, a double tap (or double click) to go in on that spot
   and again to come back, a drag to move around while close, and + - 0 and the arrow keys on a keyboard. It stays where it is put until it is brought back out
   (the camera still never moves by itself), and a camera change starts from the whole view again. A plain tap still makes the sparkle and the wave. */
const ZMAX = 3, zoomOK = () => !NOZOOM && state === 'live' && !switching;
function toBase(cx, cy) { const r = cv.getBoundingClientRect(), s = Math.max(r.width / BW, r.height / BH) || 1; return [(cx - r.left - (r.width - BW * s) / 2) / s, (cy - r.top - (r.height - BH * s) / 2) / s, s] }
const worldAt = (bx, by) => [(bx - CAMV.tx) / CAMV.z, (by - CAMV.ty) / CAMV.z];
function manStart() { const c = CAMV; c.goal = null; if (c.shot) { c.shot = null; if (c.z > 1.001) { c.x = (BW / 2 - c.tx) / c.z; c.y = (BH / 2 - c.ty) / c.z } } if (!(c.z > 1.001)) { c.z = 1; c.tx = c.ty = 0; c.x = BW / 2; c.y = BH / 2 } c.else_ = 0 }
function manSet(z, bx, by, wx, wy) { const c = CAMV; z = clamp(z, 1, ZMAX); const tx = clamp(bx - wx * z, BW - BW * z, 0), ty = clamp(by - wy * z, BH - BH * z, 0);          /* world point (wx, wy) goes under screen point (bx, by) */
  c.shot = null; c.z = z; c.tx = tx; c.ty = ty; c.x = (BW / 2 - tx) / z; c.y = (BH / 2 - ty) / z; c.man = z > 1.001; if (!c.man) { c.z = 1; c.tx = c.ty = 0; c.goal = null } zoomBtn() }
function manOut() { const c = CAMV; if (!c.man) return; c.goal = { z: 1, bx: BW / 2, by: BH / 2, wx: c.x, wy: c.y }; zoomBtn() }
function stepGoal(dt) { const c = CAMV, q = c.goal; if (!q) return; let z = c.z + (q.z - c.z) * Math.min(1, dt * 4.5); if (Math.abs(z - q.z) < .012) z = q.z; manSet(z, q.bx, q.by, q.wx, q.wy); if (z === q.z) c.goal = null }
function dblZoom(cx, cy) { const c = CAMV, b = toBase(cx, cy); manStart(); const w = worldAt(b[0], b[1]); c.goal = c.z > 1.45 ? { z: 1, bx: b[0], by: b[1], wx: w[0], wy: w[1] } : { z: 2.2, bx: b[0], by: b[1], wx: w[0], wy: w[1] }; snd.chime(PENT[4] * 2, 0, .3, .025) }
const ptr = new Map(); let pz = null, tap0 = null, lastTap = null;
function pinchInit() { pz = null; if (ptr.size < 2 || !zoomOK()) return; const [a, b] = [...ptr.values()], m = toBase((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); manStart(); pz = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: CAMV.z, w: worldAt(m[0], m[1]) } }
cv.addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse' && ev.button !== 0) return; ptr.set(ev.pointerId, [ev.clientX, ev.clientY]); try { cv.setPointerCapture(ev.pointerId) } catch (e) {}
  if (ptr.size === 1) tap0 = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: performance.now(), moved: false }; else { if (tap0) tap0.moved = true; pinchInit() } });
cv.addEventListener('pointermove', ev => { const p = ptr.get(ev.pointerId); if (!p) return; const dx = ev.clientX - p[0], dy = ev.clientY - p[1]; p[0] = ev.clientX; p[1] = ev.clientY;
  if (ptr.size >= 2) { if (!pz) return; const [a, b] = [...ptr.values()], m = toBase((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); manSet(pz.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pz.d, m[0], m[1], pz.w[0], pz.w[1]); return }
  if (!tap0 || tap0.id !== ev.pointerId) return; if (!tap0.moved && Math.hypot(ev.clientX - tap0.x, ev.clientY - tap0.y) > 9) tap0.moved = true;
  if (tap0.moved && CAMV.z > 1.001 && zoomOK()) { const c = CAMV, s = toBase(0, 0)[2]; manStart(); manSet(c.z, BW / 2 + dx / s, BH / 2 + dy / s, c.x, c.y) } });
function ptrUp(ev, cancel) { const had = ptr.delete(ev.pointerId); if (ptr.size < 2) pz = null; const t = tap0;
  if (ptr.size === 1) { const [id, p] = [...ptr.entries()][0]; tap0 = { id, x: p[0], y: p[1], t: 0, moved: true }; return }          /* the finger left on the glass goes on as a drag, never a tap */
  tap0 = null; if (!had || cancel || !t || t.id !== ev.pointerId || t.moved || performance.now() - t.t > 600) return; const tn = performance.now();
  if (lastTap && tn - lastTap.t < 330 && Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < 44 && zoomOK()) { lastTap = null; dblZoom(ev.clientX, ev.clientY); return }
  lastTap = { t: tn, x: ev.clientX, y: ev.clientY }; if (ev.isPrimary !== false) tapAt(ev.clientX, ev.clientY) }
cv.addEventListener('pointerup', ev => ptrUp(ev, false)); cv.addEventListener('pointercancel', ev => ptrUp(ev, true));
cv.addEventListener('wheel', ev => { if (!zoomOK()) return; ev.preventDefault(); const c = CAMV, b = toBase(ev.clientX, ev.clientY); manStart(); const w = worldAt(b[0], b[1]);
  manSet(c.z * Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? .05 : ev.ctrlKey ? .012 : .0016)), b[0], b[1], w[0], w[1]) }, { passive: false });
['gesturestart', 'gesturechange'].forEach(k => document.addEventListener(k, ev => ev.preventDefault(), { passive: false }));          /* iPad: the page itself must not be pinched */
window.addEventListener('keydown', ev => { if (!zoomOK() || ev.ctrlKey || ev.metaKey || ev.altKey) return; const c = CAMV, k = ev.key, st = 90 / c.z;
  if (k === '+' || k === '=') { manStart(); manSet(c.z * 1.25, BW / 2, BH / 2, c.x, c.y) } else if (k === '-' || k === '_') { if (c.z <= 1.001) return; manStart(); manSet(c.z / 1.25, BW / 2, BH / 2, c.x, c.y) }
  else if (k === '0') manOut(); else if (k.indexOf('Arrow') === 0 && c.z > 1.001) { manStart(); manSet(c.z, BW / 2, BH / 2, c.x + (k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0), c.y + (k === 'ArrowUp' ? -st : k === 'ArrowDown' ? st : 0)) } else return; ev.preventDefault() });
function stepCam(dt) {
  const c = CAMV, m = c.mark, s = c.shot;
  if (!NOZOOM && cur === 0 && santa && c.seenSanta !== santa && !c.cue && !s) { c.seenSanta = santa; c.cue = { f: FOCUS_V, t0: T, live: false } }
  const q = c.cue; let mp = null; if (q && !s && !switching) { try { if (q.f.when()) mp = q.f.at() } catch (e) {} if (mp) q.live = true; else if (q.live || T - q.t0 > 60) c.cue = null }          // a mark shows only while its happening can be seen
  m.live = !!mp; if (mp) { if (m.a < .05) { m.x = mp[0]; m.y = mp[1] } else { const k = Math.min(1, dt * 3); m.x += (mp[0] - m.x) * k; m.y += (mp[1] - m.y) * k } }
  if (!s) { if (c.goal) stepGoal(dt); else if (!c.man) c.z = 1; zoomBtn(); return }
  s.t += dt; let p = null; try { p = s.f.at() } catch (e) {} const IN = 2.4, OUT = 2.6;
  if (p) { s.lost = -1; if (s.out < 0) { const k = Math.min(1, dt * 1.4); c.x += (p[0] - c.x) * k; c.y += (p[1] - c.y) * k } } else if (s.lost < 0) s.lost = s.t;
  if (s.out < 0 && ((s.lost >= 0 && s.t - s.lost > 5) || s.t > IN + Math.max(s.f.hold, 75))) s.out = s.t;
  c.z = 1 + (s.f.z - 1) * smooth(Math.min(1, s.t / IN)) * (s.out < 0 ? 1 : 1 - smooth(Math.min(1, (s.t - s.out) / OUT)));
  if (s.out >= 0 && s.t - s.out >= OUT) { c.shot = null; c.z = 1 } zoomBtn();
}
function drawVig(n) { g.save(); g.setTransform(Q, 0, 0, Q, 0, 0); g.globalAlpha = lerp(.47, 1, n); g.drawImage(vig, 0, 0, BW, BH); g.restore(); g.globalAlpha = 1 }
function render(dt) {
  X = SCENES[cur].ctx; const z = CAMV.z; if (!(z > 1.001)) { CAMV.tx = CAMV.ty = 0; SCENES[cur].render(dt); return }
  const tx = clamp(BW / 2 - CAMV.x * z, BW - BW * z, 0), ty = clamp(BH / 2 - CAMV.y * z, BH - BH * z, 0); CAMV.tx = tx; CAMV.ty = ty;
  g.save(); g.translate(tx, ty); g.scale(z, z); try { SCENES[cur].render(dt) } finally { g.restore() }
}
function update(dt) {
  wind = .55 * Math.sin(T * .05) + .3 * Math.sin(T * .13 + 2);
  X = SCENES[cur].ctx; SCENES[cur].update(dt); try { teamStep(dt) } catch (e) {} stepTurn(dt); stepCam(dt);          /* the team's moment is watched for on either camera */
  const n = nightAt(now());
  stepFx(dt);
  stepDaily(dt);
  if (T > nextShoot) { nextShoot = T + rnd(25, 70); if (n > .4) shoot() }
  if (T > nextDeer) { nextDeer = T + rnd(130, 240); deerFly() }
  if (T > nextSwitch && SCENES.length > 1) setCam((cur + 1) % SCENES.length);
}
function camButtons() { for (let i = 0; i < 2; i++) { const b = $('cam' + (i + 1)); if (b) { b.hidden = i >= SCENES.length; b.setAttribute('aria-pressed', String(i === cur)) } } $('cam-label').textContent = SCENES[cur].label }
function setCam(i) {
  nextSwitch = T + CAM_SWITCH_S; if (i === cur || switching || state !== 'live' || !SCENES[i]) return;
  const sc = SCENES[i]; if (!sc.ready()) { nextSwitch = T + 20; sc.load().catch(() => {}); return }
  switching = true; $('static-text').textContent = 'Switching camera'; stat.classList.add('on');
  setTimeout(() => { SCENES[cur].clear(); const xd = xday(now()), was = ALT; if (xd !== XD && ((xd >= 21 && xd <= 24) !== SLF || (xd >= 24) !== NOFR) && !/[?&]day=/.test(location.search)) { try { sessionStorage.setItem('np_back', '1'); location.reload() } catch (e) {} return }          /* the sleigh moves to the front of the tree on Dec 21 and goes home on Dec 25: a screen left on overnight starts afresh at the next change of camera */ if (xd !== XD) { XD = xd; buildTicker(); dpFetch(XD).catch(() => {}); if (XD >= 22 && !A.elvesp) loadImg('elvesp' + SFX + '.webp?r=1&').then(im => { A.elvesp = im }).catch(() => {}); if (XD >= 25 && !A.elvesr) loadImg('elvesr' + SFX + '.webp?r=1&').then(im => { A.elvesr = im }).catch(() => {}) } try { if (dpApply()) setProps() } catch (e) {} try { if (stable && stable.dpNow) stable.dpNow() } catch (e) {}
      if (cur === 1 && i === 0 && santaAt < 1e8 && !stable.chairEmpty()) santaAt = Math.max(santaAt, T + 75);          /* somebody was just seen reading in the house: the visitor does not walk into the square for a good minute */
      if (i !== 0) altLoad().then(() => { if (ALT !== was) buildTicker() });          // a screen left on overnight: the new day, and the square's new centre-piece, arrive behind a camera change
    cur = i; skyEv.length = 0; fwFlash.length = 0; fwE.length = 0; fwShow = 0; later.length = 0; fly.length = 0; fsp.length = 0; turning.length = 0; camReset(); X = sc.ctx; prints.length = 0; breaths.length = 0; sc.populate(); if (sc.arrive) sc.arrive(); sc.update(.01); camButtons(); snd.chime(PENT[5], 0, .4, .05); setTimeout(() => { stat.classList.remove('on'); switching = false }, 260) }, 240);
}

/* ---------- sound: wind, chimes and bells, all made in the browser ---------- */
const PENT = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
const snd = { c: null, on: true,
  init() { if (this.c) { this.c.resume && this.c.resume(); return }
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = this.c = new AC(); this.m = c.createGain(); this.m.gain.value = this.on ? .7 : 0; this.m.connect(c.destination);
      const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5 }
      const s = c.createBufferSource(); s.buffer = buf; s.loop = true; this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.frequency.value = 420; this.bp.Q.value = .5;
      this.wg = c.createGain(); this.wg.gain.value = .08; s.connect(this.bp); this.bp.connect(this.wg); this.wg.connect(this.m); s.start();
      this.mg = c.createGain(); this.mg.gain.value = 1; this.mg.connect(this.m); const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); dl.delayTime.value = .33; fb.gain.value = .3; wet.gain.value = .24; this.mg.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(this.m) } catch (e) { this.c = null } },
  note(midi, when, sec) { if (!this.c) return; try { const c = this.c, t = c.currentTime + Math.max(0, when), f = 440 * Math.pow(2, (midi - 69) / 12), ring = Math.max(1.3, Math.min(3.2, sec * 2.2)), gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(.085, t + .004); gn.gain.exponentialRampToValueAtTime(.0001, t + ring); gn.connect(this.mg);
      [[1, 1], [2, .32], [4.02, .1], [.5, .22]].forEach(([k, v]) => { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f * k; og.gain.setValueAtTime(v, t); if (k > 1) og.gain.exponentialRampToValueAtTime(v * .08, t + ring * .45); o.connect(og); og.connect(gn); o.start(t); o.stop(t + ring + .05) }) } catch (e) {} },
  shake(when, vol) { if (!this.c) return; try { const c = this.c, t = c.currentTime + Math.max(0, when), gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + .004); gn.gain.exponentialRampToValueAtTime(.0001, t + .13); gn.connect(this.mg); [3050, 3620, 4310, 5170].forEach(fq => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = fq; o.connect(gn); o.start(t); o.stop(t + .16) }) } catch (e) {} },
  sleep() { try { this.c && this.c.suspend() } catch (e) {} },
  set(on) { this.on = on; if (this.c) this.m.gain.setTargetAtTime(on ? .7 : 0, this.c.currentTime, .05) },
  gust(t) { if (!this.c) return; const n = this.c.currentTime; this.wg.gain.setTargetAtTime(.08 + .05 * Math.sin(t * .21) + (this.wb || 0), n, .6); this.bp.frequency.setTargetAtTime(400 + 190 * Math.sin(t * .13), n, .6) },
  chime(f, when, dur, vol) { if (!this.c) return; try { const c = this.c, t = c.currentTime + (when || 0), gn = c.createGain(); gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + .006); gn.gain.exponentialRampToValueAtTime(.0001, t + dur); gn.connect(this.m);
      [[1, 1], [2.76, .35], [5.4, .12]].forEach(([k, v]) => { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f * k; og.gain.value = v; o.connect(og); og.connect(gn); o.start(t); o.stop(t + dur + .05) }) } catch (e) {} },
  arp() { for (let i = 0; i < 8; i++) this.chime(PENT[i + 1], i * .3, 1.4, .045) },
  jingle(dur, vol) { const n = Math.floor(dur / .17); for (let i = 0; i < n; i++) this.chime(3100 + (i % 2) * 380, i * .17, .11, vol * Math.sin(Math.PI * i / n)) },
  bells(k) { for (let i = 0; i < k; i++) this.chime(392, i * 1.5, 3.2, .07) } };

/* ---------- Christmas music: old carols (all long out of copyright), played like a music box, made in the browser ---------- */
const CAROLS = [
  { name: "Jingle Bells", bpm: 200, tr: 5, bells: 1, n: 'E5q E5q E5h E5q E5q E5h E5q G5q C5q. D5e E5w F5q F5q F5q. F5e F5q E5q E5q E5e E5e E5q D5q D5q E5q D5h G5h E5q E5q E5h E5q E5q E5h E5q G5q C5q. D5e E5w F5q F5q F5q. F5e F5q E5q E5q E5e E5e G5q G5q F5q D5q C5w G4q E5q D5q C5q G4h. G4e G4e G4q E5q D5q C5q A4w A4q F5q E5q D5q B4w G5q G5q F5q D5q E5w G4q E5q D5q C5q G4w G4q E5q D5q C5q A4h. A4q A4q F5q E5q D5q G5q G5q G5q G5q A5q G5q F5q D5q C5h G5h E5q E5q E5h E5q E5q E5h E5q G5q C5q. D5e E5w F5q F5q F5q. F5e F5q E5q E5q E5e E5e E5q D5q D5q E5q D5h G5h E5q E5q E5h E5q E5q E5h E5q G5q C5q. D5e E5w F5q F5q F5q. F5e F5q E5q E5q E5e E5e G5q G5q F5q D5q C5w' },
  { name: "Deck the Halls", bpm: 164, tr: 12, bells: 1, n: 'G4q. F4e E4q D4q C4q D4q E4q C4q D4e E4e F4e D4e E4q. D4e C4q B3q C4h G4q. F4e E4q D4q C4q D4q E4q C4q D4e E4e F4e D4e E4q. D4e C4q B3q C4h D4q. E4e F4q D4q E4q. F4e G4q D4q E4e F#4e G4q A4e B4e C5q B4q A4q G4h G4q. F4e E4q D4q C4q D4q E4q C4q A4e A4e A4e A4e G4q. F4e E4q D4q C4h' },
  { name: "Silent Night", bpm: 88, tr: 7, bells: 0, n: 'G4q. A4e G4q E4h. G4q. A4e G4q E4h. D5h D5q B4h. C5h C5q G4h. A4h A4q C5q. B4e A4q G4q. A4e G4q E4h. A4h A4q C5q. B4e A4q G4q. A4e G4q E4h. D5h D5q F5q. D5e B4q C5h. E5h. C5q G4q E4q G4q. F4e D4q C4h. rh.' },
  { name: "Joy to the World", bpm: 100, tr: 14, bells: 0, n: 'C5q B4e. A4s G4q. F4e E4q D4q C4q. G4e A4q. A4e B4q. B4e C5q. C5e C5e B4e A4e G4e G4e. F4s E4e C5e C5e B4e A4e G4e G4e. F4s E4e E4e E4e E4e E4e E4s F4s G4q. F4s E4s D4e D4e D4e D4s E4s F4q. E4s D4s C4e C5q A4e G4e. F4s E4e F4e E4q D4q C4h' },
  { name: "We Wish You a Merry Christmas", bpm: 172, tr: 5, bells: 1, n: 'G4q C5q C5e D5e C5e B4e A4q A4q A4q D5q D5e E5e D5e C5e B4q G4q G4q E5q E5e F5e E5e D5e C5q A4q G4e G4e A4q D5q B4q C5h G4q C5q C5q C5q B4h B4q C5q B4q A4q G4h D5q E5q D5q C5q G5q G4q G4e G4e A4q D5q B4q C5h G4q C5q C5e D5e C5e B4e A4q A4q A4q D5q D5e E5e D5e C5e B4q G4q G4q E5q E5e F5e E5e D5e C5q A4q G4e G4e A4q D5q B4q C5h' },
  { name: "O Christmas Tree", bpm: 104, tr: 3, bells: 0, n: 'G4q C5e. C5s C5q. D5e E5e. E5s E5q. E5e D5e E5e F5q B4q D5q C5q G4q C5e. C5s C5q. D5e E5e. E5s E5q. E5e D5e E5e F5q B4q D5q C5q re G5e G5e E5e A5q. G5e G5e F5e F5q. F5e F5e D5e G5q. F5e F5e E5e E5q G4q C5e. C5s C5q. D5e E5e. E5s E5q. E5e D5e E5e F5q B4q D5q C5q' },
  { name: "The First Noel", bpm: 112, tr: 14, bells: 0, n: 'E4e D4e C4q. D4e E4e F4e G4h A4e B4e C5q B4q A4q G4h A4e B4e C5q B4q A4q G4q A4q B4q C5q G4q F4q E4h E4e D4e C4q. D4e E4e F4e G4h A4e B4e C5q B4q A4q G4h A4e B4e C5q B4q A4q G4q A4q B4q C5q G4q F4q E4h E4e D4e C4q. D4e E4e F4e G4h C5e B4e A4h A4q G4h. C5q B4q A4q G4q A4q B4q C5q G4q F4q E4h' },
  { name: "Hark! The Herald Angels Sing", bpm: 118, tr: 3, bells: 0, n: 'G4q C5q C5q. B4e C5q E5q E5q D5q G5q G5q G5q. F5e E5q D5q E5h G4q C5q C5q. B4e C5q E5q E5q D5q G5q D5q D5q. B4e B4q A4q G4h G5q G5q G5q C5q F5q E5q E5q D5q G5q G5q G5q C5q F5q E5q E5q D5q A5q A5q A5q G5q F5q E5q F5h D5q E5e F5e G5q. C5e C5q D5q E5h A5q. A5e A5q G5q F5q E5q F5h D5q E5e F5e G5q. C5e C5q D5q C5h' },
  { name: "Angels We Have Heard on High", bpm: 122, tr: 17, bells: 0, n: 'E4q E4q E4q G4q G4q. F4e E4h E4q D4q E4q G4q E4q. D4e C4h E4q E4q E4q G4q G4q. F4e E4h E4q D4q E4q G4q E4q. D4e C4h G4h A4e G4e F4e E4e F4h G4e F4e E4e D4e E4h F4e E4e D4e C4e D4q. G3e G3h C4q D4q E4q F4q E4h D4h G4h A4e G4e F4e E4e F4h G4e F4e E4e D4e E4h F4e E4e D4e C4e D4q. G3e G3h C4q D4q E4q F4q E4h D4h C4w' },
  { name: "Good King Wenceslas", bpm: 128, tr: 19, bells: 1, n: 'C4q C4q C4q D4q C4q C4q G3h A3q G3q A3q B3q C4h C4h C4q C4q C4q D4q C4q C4q G3h A3q G3q A3q B3q C4h C4h G4q F4q E4q D4q E4q D4q C4h A3q G3q A3q B3q C4h C4h G3q G3q A3q B3q C4q C4q D4h G4q F4q E4q D4q C4h F4h C4w' },
  { name: "Away in a Manger", bpm: 100, tr: 17, bells: 0, n: 'G4q G4q. F4e E4q E4q D4q C4q C4q B3q A3q G3h G3q G3q. A3e G3q G3q D4q B3q A3q G3q C4q E4h G4q G4q. F4e E4q E4q D4q C4q C4q B3q A3q G3h G3q F4q. E4e D4q E4q D4q C4q D4q A3q B3q C4h' }
];
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, BEATS = { w: 4, h: 2, q: 1, e: .5, s: .25 };
function parseTune(str) { const o = []; for (const tk of str.split(' ')) { const m = /^(r|[A-G][#b]?\d)([whqes])(\.?)$/.exec(tk); if (!m) continue; const p = m[1]; o.push([p === 'r' ? -1 : 12 * (+p[p.length - 1] + 1) + SEMI[p[0]] + (p[1] === '#' ? 1 : p[1] === 'b' ? -1 : 0), BEATS[m[2]] * (m[3] ? 1.5 : 1)]) } return o }
const music = { q: null, i: 0, at: 0, pos: 0, song: null, order: [], last: -1, timer: 0,
  lead(name, times) { const i = CAROLS.findIndex(c => c.name === name); if (i < 0) return; this.leadQ = []; for (let k = 0; k < times; k++) this.leadQ.push(i); this.leadAt = null; if (this.song) this.i = 1e9 },
  get leadDone() { return this.leadAt != null && !!snd.c && snd.c.currentTime >= this.leadAt },
  next() { if (this.leadQ) { if (this.leadQ.length) { this.last = this.leadQ.pop(); this.song = CAROLS[this.last]; this.q = this.song.q || (this.song.q = parseTune(this.song.n)); this.i = 0; this.pos = 0; return } this.leadQ = null; this.leadAt = this.at }
    if (!this.order.length) { this.order = CAROLS.map((_, i) => i); for (let i = this.order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = this.order[i]; this.order[i] = this.order[j]; this.order[j] = t } if (this.order[this.order.length - 1] === this.last) this.order.reverse() }
    this.last = this.order.pop(); this.song = CAROLS[this.last]; this.q = this.song.q || (this.song.q = parseTune(this.song.n)); this.i = 0; this.pos = 0 },
  tick() { const c = snd.c; if (!c || !snd.on || c.state !== 'running' || state !== 'live') { this.at = 0; return }
    const now = c.currentTime; if (this.at < now) this.at = now + .4;
    while (this.at < now + 1.6) {
      if (!this.song || this.i >= this.q.length) { const first = !this.song, ld = this.leadQ && this.leadQ.length; this.next(); if (!first) this.at += ld ? 1.4 : 6; continue }
      const sg = this.song, nt = this.q[this.i++], spb = 60 / sg.bpm, sec = nt[1] * spb;
      if (nt[0] >= 0) snd.note(nt[0] + sg.tr, this.at - now, sec);
      if (sg.bells) for (let b = Math.ceil(this.pos - 1e-6); b < this.pos + nt[1] - 1e-6; b++) snd.shake(this.at - now + (b - this.pos) * spb, b % 2 ? .008 : .014);
      this.pos += nt[1]; this.at += sec;
    } },
  start() { if (!this.timer) this.timer = setInterval(() => this.tick(), 250) } };

/* ---------- readouts ---------- */
let hudAcc = 1, builtDay = -1, lastHour = -1;
function daysToXmas() { const n = now(), y = n.getFullYear(); let x = new Date(y, 11, 25); if (n >= new Date(y, 11, 26)) x = new Date(y + 1, 11, 25); return (x - n) / 864e5 }
function buildTicker() {
  const d = daysToXmas(), sleeps = Math.max(0, Math.ceil(d)), pct = Math.round((sleighShown() + 1) * 10);
  let base = d <= 0 ? ['Merry Christmas from the North Pole', 'Sleigh is home safe', 'Reindeer are having a long nap', 'Cocoa for everyone']
    : [sleeps + (sleeps === 1 ? ' sleep' : ' sleeps') + ' until Christmas', 'Sleigh loading: ' + pct + '% full', 'Now playing on North Pole Radio: the old carols', 'Reindeer flight practice over the mountains', 'Flight school: jumps today, rooftops next week', 'Stable report: all eight tucked in by midnight', 'Tree lights checked by the night crew', 'Skating rink open all day', 'The Ferris wheel is turning up on the hill', 'The big clock on the tower is counting down to Christmas', 'Cocoa supply: plenty', 'Weather: snow, then more snow'];
  if (XD >= 17) for (let i = base.length - 1; i >= 0; i--) if (/flight school: jumps/i.test(base[i]) || (XD >= 24 && /flight practice|flight school/i.test(base[i]))) base.splice(i, 1);          /* the training course is packed away from Christmas Eve */
  if (d > 0 && ALT === 3) base.unshift('The elves are hard at work at the toy bench in the square'); else if (d > 0 && ALT === 2) base.unshift('The giant snow globe is in the square today');
  if (XD >= 7 && XD <= 24) base.unshift('New today: ' + DAILY[XD][1], 'More lights on the trees and new decorations went up today');
  if (XD >= 21) { const i = base.indexOf('Skating rink open all day'); if (i >= 0) base[i] = XD >= 24 ? 'Carols and dancing round the big tree all day' : 'The elves are loading the big sleigh' }          /* Dec 21: the rink is gone and the square is cleared; the singing waits for Christmas Eve */
  for (let i = base.length - 1; i >= 0; i--) if ((XD >= 18 && /Ferris wheel/.test(base[i])) || (XD >= 21 && /flight practice|flight school/i.test(base[i]))) base.splice(i, 1);          /* the fair is over from Dec 18; no practice flying from Dec 21 */          /* the rink is gone from Dec 23 */
  if (BIGDAY[XD]) base.unshift('New this morning: ' + BIGDAY[XD]);
  if (d > 0 && STORY.ticker.length) base.unshift(...STORY.ticker);
  const items = ['Nice List update: new names were added today', ...base];
  const el = $('tick-in'); el.textContent = ''; for (let pass = 0; pass < 2; pass++) items.forEach(t => { const s = document.createElement('span'); s.textContent = t; if (pass) s.setAttribute('aria-hidden', 'true'); el.appendChild(s) });
  el.style.animationDuration = clamp(items.reduce((a, t) => a + t.length + 6, 0) * .19, 60, 260) + 's';
}
function hud() {
  const n = now(); $('clock').textContent = n.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  $('date').textContent = n.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  $('temp').textContent = String(Math.round(-22 + 3 * Math.sin(T / 37) + 1.5 * Math.sin(T / 11))).replace('-', '−') + '°F · Wind ' + Math.round(4 + Math.abs(wind) * 9) + ' mph';
  const d = daysToXmas(); $('count').style.visibility = cur === 0 && cdS && d > 0 && d < 25 ? 'hidden' : '';          /* on the Town Square the tower carries the countdown, so the corner one rests; it stays on the reindeer camera, and comes back if the tower's numbers did not load */
  if (d <= 0) $('count').textContent = 'Merry Christmas!'; else { const s = Math.floor(d * 86400), p = v => String(v).padStart(2, '0'); $('count').textContent = 'Christmas in ' + Math.floor(s / 86400) + 'd ' + p(Math.floor(s % 86400 / 3600)) + 'h ' + p(Math.floor(s % 3600 / 60)) + 'm ' + p(s % 60) + 's' }
  if (n.getDate() !== builtDay) { const first = builtDay < 0; builtDay = n.getDate(); sleighLv = sleighLevel(n); sleighSync(); buildTicker() }
  if (n.getHours() !== lastHour) { if (lastHour >= 0 && state === 'live') snd.bells(((n.getHours() + 11) % 12) + 1); lastHour = n.getHours() }
  snd.gust(T);
}

/* ---------- tap to connect, live, and resting ---------- */
const APPMODE = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || (window.matchMedia && matchMedia('(display-mode: fullscreen)').matches));
let perfN = 0, perfT = 0, stayOn = false, frozen = false, state = 'standby', last = 0, lastInput = Date.now(), wl = null;
const stat = $('static'), gate = $('gate'), goBtn = $('go');
const lockOn = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').then(l => { wl = l }).catch(() => {}) } catch (e) {} };
const lockOff = () => { try { wl && wl.release() } catch (e) {} wl = null };
function still() { if (!ready) return; sleighLv = sleighLevel(now()); sleighSync(); X = C1; townRender(0) }
let badFrames = 0;
function frame(ts) {
  if (state !== 'live') return; requestAnimationFrame(frame);
  const el = ts - last; if (el < (tier > 1 ? 46 : 30) || frozen) return; last = ts; const dtR = Math.min(.5, el / 1000);
  try { let rem = dtR; while (rem > 1e-4) { const d = Math.min(.1, rem); T += d; update(d); rem -= d } render(Math.min(.2, dtR)); badFrames = 0 }
  catch (e) { g.setTransform(Q, 0, 0, Q, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (++badFrames > 40) { badFrames = 0; try { SCENES[cur].populate() } catch (e2) {} } }
  hudAcc += dtR; if (hudAcc >= .5) { hudAcc = 0; hud() }
  if (++perfN > 30) { perfT += Math.min(el, 300); if (perfN >= 120) { const slow = perfT / 90 > 56; perfN = 0; perfT = 0; if (slow && !easeOff()) perfN = -1e9 } }          // under about 18 frames a second: ease off a step and measure again
  if (Date.now() - lastInput > IDLE_MS && !document.fullscreenElement && !stayOn && !APPMODE) rest();          // full screen, or opened from the home screen: it is a display and stays on
}
function connect(auto) { if (auto === true) gcEvent('auto-connect', 'Opened already connected'); else gcEvent('tap-to-connect', 'Tap to connect');
  if (state !== 'standby') return; state = 'connecting'; snd.init(); pollStory();
  if (santaDays(now()) && !santaSheet) loadImg('santa' + SFX + '.webp?v=24').then(i => { santaSheet = i }).catch(() => {}); goBtn.hidden = true; $('dial').hidden = false;
  const txt = $('dial-text'), bar = $('dial-bar'), steps = ['Finding the satellite…', 'Pointing at the North Pole…', 'Signal locked']; bar.style.width = '0'; const t0 = performance.now();
  steps.slice(0, 2).forEach((s, i) => setTimeout(() => { if (state !== 'connecting') return; txt.textContent = s; bar.style.width = ((i + 1) / 3 * 100) + '%'; snd.chime(PENT[2 + i * 2], 0, .5, .06) }, i * 850 + 30));
  loadAll().then(altLoad).then(fwLoad).then(hcLoad).then(cdLoad).then(() => { mvLoad(); setTimeout(() => { if (state !== 'connecting') return; txt.textContent = steps[2]; bar.style.width = '100%'; snd.chime(PENT[6], 0, .5, .06); setTimeout(goLive, 900) }, Math.max(0, 1750 - (performance.now() - t0))) })
    .catch(() => { state = 'standby'; txt.textContent = 'The signal dropped. Tap to try again.'; goBtn.textContent = 'Tap to connect'; goBtn.hidden = false });
}
function goLive() {
  state = 'live'; fwOnce = false; SESS++; perfN = 0; perfT = 0; music.start(); app.classList.remove('off'); gate.hidden = true; lastInput = Date.now(); last = performance.now(); cur = 0; X = C1; switching = false; camReset(); prints.length = 0; breaths.length = 0; XD = xday(now()); if (propsDirty) { propsDirty = false; setProps() } buildTicker(); populate(); santaAt = santaDays(now()) ? T + (eve ? rnd(125, 140) : SQC() ? rnd(80, 95) : rnd(10, 15)) : 1e9;          /* once the square is cleared the gathering comes first, and on Christmas Eve the whole carol */ stepActors(.01); camButtons(); nextSwitch = T + CAM_SWITCH_S; if (stable) stable.load().catch(() => {});
  tree.mode = 0; tree.L = 1; tree.next = T + 14; nextShoot = T + 12; nextDeer = T + rnd(75, 140); builtDay = -1; hud(); lockOn();
  $('static-text').textContent = ''; stat.classList.add('on'); setTimeout(() => stat.classList.remove('on'), 380); requestAnimationFrame(frame);
}
function rest() {
  if (state !== 'live') return; state = 'resting'; $('static-text').textContent = 'Camera resting'; stat.classList.add('on');
  setTimeout(() => { state = 'standby'; app.classList.add('off'); skyEv.length = 0; fwFlash.length = 0; fwE.length = 0; fwShow = 0; for (const sc of SCENES) sc.clear(); cur = 0; stat.classList.remove('on'); lockOff(); snd.sleep();
    $('gate-note').textContent = 'The camera took a rest. Tap to see what the North Pole is up to now.'; goBtn.textContent = 'Tap to reconnect'; goBtn.hidden = false; $('dial').hidden = true; gate.hidden = false; still(); goBtn.focus() }, 2200);
}
let storyT = 0;
let STORY_URL = /(^|\.)github\.io$|^localhost$|^127\./.test(location.hostname) ? '' : 'https://northpolecam-live.github.io/story.js';
let propsDirty = false;          // things the story file puts down or takes away wait until nobody is watching
function pollStory() {
  clearTimeout(storyT); storyT = setTimeout(pollStory, 10 * 60 * 1000);
  try { const sc = document.createElement('script'); sc.src = (STORY_URL || 'story.js') + '?t=' + Math.floor(Date.now() / 60000); sc.onload = () => { sc.remove(); const s = window.NP_STORY; if (s && String(s.updated || '') !== STORY.updated && applyStory(s)) { propsDirty = true; if (state !== 'live') { propsDirty = false; setProps() } buildTicker() } }; sc.onerror = () => { sc.remove(); if (STORY_URL) { STORY_URL = ''; pollStory() } }; document.head.appendChild(sc) } catch (e) {}
}
let idleT = 0; const touch = () => { lastInput = Date.now(); app.classList.remove('quiet'); clearTimeout(idleT); idleT = setTimeout(() => app.classList.add('quiet'), 4500) };
['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(e => window.addEventListener(e, touch, { passive: true }));
const goFull = () => { try { const p = app.requestFullscreen && !document.fullscreenElement ? app.requestFullscreen() : null; if (p && p.catch) p.catch(() => {}) } catch (e) {} };
/* Visitor counter (GoatCounter: no cookies, no personal details kept). Runs on the public website only. */
const GCON = location.hostname === 'northpolecam-live.github.io'; let gcSent = false;
if (GCON) { try { const s = document.createElement('script'); s.async = true; s.setAttribute('data-goatcounter', 'https://krosbie.goatcounter.com/count'); s.src = 'https://gc.zgo.at/count.js'; document.head.appendChild(s) } catch (e) {} }
function gcEvent(name, title, n) { if (!GCON || gcSent) return; try { if (window.goatcounter && window.goatcounter.count) { gcSent = true; window.goatcounter.count({ path: name, title: title, event: true }); return } } catch (e) { return } if ((n || 0) < 20) setTimeout(() => gcEvent(name, title, (n || 0) + 1), 500) }
goBtn.addEventListener('click', () => { goFull(); try { localStorage.setItem('np-display', String(Date.now())) } catch (e) {} connect() });
/* The page starts by itself. Sound and full screen still need one click, which every browser insists on: a small note says so until that click. */
const AUTO = /[?&]auto\b/.test(location.search);          // normally the page waits for the tap; ?auto starts it by itself (used in tests)
const hint = $('hint');
document.addEventListener('click', ev => { if (stayOn && state !== 'standby') { snd.init(); if (hint) hint.hidden = true; if (!ev.target.closest('button')) goFull() } });
$('snd').addEventListener('click', () => { snd.init(); snd.set(!snd.on); $('snd').textContent = snd.on ? 'Music on' : 'Music off'; $('snd').setAttribute('aria-pressed', String(!snd.on)) });
const toggleFs = () => { try { if (document.fullscreenElement) document.exitFullscreen(); else { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); p && p.catch && p.catch(() => {}) } } catch (e) {} };
for (let i = 0; i < 2; i++) { const b = $('cam' + (i + 1)); if (b) b.addEventListener('click', () => setCam(i)) }
if (zb) zb.addEventListener('click', () => { if (CAMV.shot) zoomOut(); else if (CAMV.man) manOut(); else zoomIn() });
$('fs').addEventListener('click', toggleFs); if (!document.fullscreenEnabled) $('fs').hidden = true;
document.addEventListener('fullscreenchange', () => $('fs').setAttribute('aria-pressed', String(!!document.fullscreenElement)));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state === 'live') { if (Date.now() - lastInput > IDLE_MS && !document.fullscreenElement && !stayOn && !APPMODE) rest(); else { lockOn(); last = performance.now() } } });
const BACK = (() => { try { const b = sessionStorage.getItem('np_back') === '1'; sessionStorage.removeItem('np_back'); return b } catch (e) { return false } })();          /* reloaded by the page itself overnight: carry straight on, no tap needed */
touch(); loadAll().then(() => { still(); if (AUTO) { stayOn = true; connect(true); if (hint) hint.hidden = false } else if (BACK) connect(true) }).catch(() => {});
window.__np = { get ov() { let n = 0; const L = []; for (const d of visitors) { if (d.kind !== 'deer' || d.state === 'gone' || d.air > 0) continue; const hx = Math.cos(d.h), hy = Math.sin(d.h); for (const e of elves) { if (e.state === 'gone' || e.riv || e.z > .3) continue; const ex = e.x - d.x, ey = e.y - d.y, t = ex * hx + ey * hy, l = -ex * hy + ey * hx; if (Math.abs(t) < .75 && Math.abs(l) < .32) { n++; L.push([e.state, !!e.busy, !!e.temp, d.team || 0]) } } } return { n, L: L.slice(0, 4) } }, get team() { return { ph: teamPhase, at: +(teamAt - T).toFixed(1), n: visitors.filter(d => d.team).length, idle: visitors.filter(d => d.team && d.state === 'idle').length, air: visitors.filter(d => d.team && d.air > 0 && d.state === 'idle').length, tt: ttr ? [ttr.phase, +ttr.t.toFixed(1), ttr.d.team] : null, gold: +AGOLD.toFixed(2), shim: +shimT.toFixed(1) } }, get eve() { return eve ? [eve.ph, +eve.t.toFixed(1), eve.who.length] : null }, get song() { return music.song ? music.song.name : null }, get alt() { return ALT }, get evc() { return stable && stable.evc ? stable.evc() : null }, get santaIn() { return santaAt < 1e8 ? +(santaAt - T).toFixed(0) : null }, get party() { const c = {}; for (const e of elves) if (e.party) c[e.party] = (c[e.party] || 0) + 1; return c }, BQ, boatVisit, boatsOK, reds, tsparks, xmPlace, xmOK, isWalk, spareN: () => spare(elves).length, get sqdbg() { return { santaDue: santaDue(), sqNext: +(sqNext - T).toFixed(1), spare: spare(elves).length, walkR: [8.7, 9.2, 12.4].map(r => { let n = 0; for (let i = 0; i < 48; i++) if (isWalk(CX + r * Math.cos(i * TAU / 48), CY + r * Math.sin(i * TAU / 48))) n++; return n }), choir: SQ_CH.map(ch => [[-1.65, -.55], [0, .5]].map(q => { const p = ch.at(q[0], q[1]); return isWalk(p[0], p[1]) ? 1 : 0 })), log: dirT.log.slice(-8) } }, get dp() { return { on: Object.keys(dpOn), bulbs: BU.length } }, get xm() { return xm ? { ph: xm.ph, t: +xm.t.toFixed(1), full: xm.full, last: xm.last, who: xm.who.length } : null }, get xmGone() { return xmGone }, get sq() { return { ring: sqring.now ? sqring.now.phase : -1, choir: sqchoir.now ? sqchoir.now.phase : -1, tring: tring.now ? tring.now.phase : -1 } }, get nElves() { return elves.filter(e => e.state !== 'gone').length }, get cd() { return { shown: cdShown, prev: cdPrev, flip: cdFlip, ok: !!cdS, dust: cdDust.length, dig: cdDig, corner: $('count').style.visibility !== 'hidden' } }, CDB, get mkt() { return mkt }, get hdo() { return hdo }, get HSD() { return HSD }, RIV, sealUp, riverPts, sealPts, set freeze(v) { frozen = v }, set night(v) { forceNight = v }, set date(v) { forceDate = v; builtDay = -1 }, SEEN, altStop, get altU() { return fwU }, get fw() { return fwS }, tapAt, CAMV, zoomIn, zoomOut, perches, exits: () => SCENES.map(sc => sc.ctx.EXITS.map(ex => ex.out.concat([ex.gate]).map(p => { const o = {}; sc.ctx.proj(p[0], p[1], 0, o); return [p[0], p[1], Math.round(o.x), Math.round(o.y), seenAt(sc.ctx, p[0], p[1], .8) ? 1 : 0] }))), get alt() { return ALT }, set alt(v) { forceAlt = v; return altLoad() }, altLoad, ALTS, get state() { return state }, get ready() { return ready }, get mvReady() { return !!A.elvesm }, tree, deerFly, shoot, elves, skaters, step(n, dt) { for (let i = 0; i < n; i++) { T += dt; update(dt) } render(dt) }, sim(n, dt) { for (let i = 0; i < n; i++) { T += dt; update(dt) } }, EXITS, SPOTS, SLEIGH_SPOTS, proj, route, K1, SLOT1, STORY, applyStory, setProps, buildTicker, visitors, startVisit, get santa() { return santa }, santaNow() { santaAt = T }, get play() { return tplay.now }, prints, breaths, playNow() { tplay.soon() }, ev(k) { return SCENES[cur].dir.now(k) }, acts: () => cur === 0 ? acts : stable.acts2, fly, DAILY, fly, skyEv, tconvoy, thares, tring, troll, tbell, xlT, get hillT() { return hillT }, get dsp1() { return DSP1 }, get XD() { return XD }, xseen, tplay, tparade, carol, dirT, hikers, hikeStart, TRAIL, benchers, bstack, get bcour() { return bcour }, set bcourNext(v) { bcourNext = v }, BN, seenAt, C1, cars, get fx() { return { flareT, gustT, chimeT, expressT, later: later.length } }, balls: tplay.balls, get tprops() { return tprops }, stable, setCam, music, CAROLS, get cam() { return cur }, get T() { return T }, set T(v) { T = v }, get tier() { return tier }, set tier(v) { tier = v }, get res() { return resI }, LITE };
/* keep a copy on the device, so a tap still connects when the Wi-Fi is slow or drops */
try { if ('serviceWorker' in navigator && (/\.github\.io$/.test(location.hostname) || /[?&]sw\b/.test(location.search))) navigator.serviceWorker.register('sw.js').catch(() => {}) } catch (e) {}
})();
