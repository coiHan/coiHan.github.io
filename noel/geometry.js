/* 粒子几何：一份粒子，三种形态 —— 圣诞树 ⇄ 太阳系 ⇄ 地球星环（近景蓝星 + 北极光 + 金色记忆星环 + 月球）。
 *
 * 每个粒子有：
 *   aTree     树形位置
 *   aScatter  太阳系位置（行星/卫星上是相对行星中心的局部偏移）
 *   aOrbit    [公转半径, 初相位, 公转角速度, 自转/模式]  公转半径=0 表示日心坐标系
 *   aSolar    太阳系颜色
 *   aLove     地球特写形态位置（地球本体、极光幕布、金色星环、月球）
 *   aLoveMeta [earthPart, param, colorCode, earthFlag]
 *             earthPart: 0 3D地球本体与云层/大气  1 舞动极光幕布  2 金色记忆星环  3 月球与环绕星尘
 *
 * role：0 枝叶→行星/小行星带/柯伊伯带  1/2 星尘带→八大行星轨道  3/4/5 挂饰→卫星/彗星/亮星
 *       6 树顶星→太阳  7 地面→黄道刻度盘  8 飘雪  9 星空  10 流星
 */
(function () {
  'use strict';
  var NA = (window.NoelApp = window.NoelApp || {});

  var H0 = -2.15, TH = 4.5, TIERS = 8.5, RMAX = 1.85;
  var STAR_Y = 2.58, FLOOR_Y = -2.3;
  var TAU = Math.PI * 2;
  var PS = 1.25;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function baseR(h) { return RMAX * Math.pow(Math.max(1 - h, 0), 0.86); }
  function tierF(h) { var u = (h * TIERS) % 1; return 1 - 0.42 * u; }
  function surfaceR(h, th) {
    return baseR(h) * tierF(h) * (1 + 0.12 * Math.sin(th * 5 + Math.floor(h * TIERS) * 1.7));
  }
  function droop(f, S) { return 0.16 * f * f * (0.4 + 0.6 * S / RMAX); }

  var PLN = {
    mercury: { R: 0.08, orb: 1.25, spd: 0.52, w: 0.30, a0: 0.6 },
    venus:   { R: 0.14, orb: 1.72, spd: 0.38, w: 0.20, a0: 2.3 },
    earth:   { R: 0.17, orb: 2.30, spd: 0.29, w: 1.00, a0: 4.1 },
    mars:    { R: 0.12, orb: 2.88, spd: 0.23, w: 0.90, a0: 5.4 },
    jupiter: { R: 0.36, orb: 4.35, spd: 0.145, w: 1.60, a0: 1.2 },
    saturn:  { R: 0.29, orb: 5.55, spd: 0.105, w: 1.40, a0: 3.3 },
    uranus:  { R: 0.20, orb: 6.60, spd: 0.075, w: 0.80, a0: 5.9 },
    neptune: { R: 0.19, orb: 7.45, spd: 0.058, w: 0.90, a0: 2.7 }
  };
  var ORB = [1.25, 1.72, 2.30, 2.88, 4.35, 5.55, 6.60, 7.45];

  NA.EARTH = { orb: PLN.earth.orb, a0: PLN.earth.a0, spd: PLN.earth.spd, R: PLN.earth.R * PS, tilt: 0.19 };
  // 地球彩蛋记忆星环倾角与半径（供 3D 卡片投影与粒子环严丝合缝对齐）
  NA.MEMORY_RING = { radius: 3.58, tiltX: 0.27, tiltZ: -0.13, speed: 0.14 };

  var BUCKETS = [
    ['mercury', 180], ['venus', 380], ['earth', 680], ['mars', 360], ['belt', 2040],
    ['jupiter', 1650], ['saturn', 1100], ['satring', 2100], ['uranus', 560], ['urring', 120],
    ['neptune', 580], ['kuiper', 3250]
  ];
  var BUCKET_TOTAL = 13000;

  function build(quality) {
    quality = quality || 1;
    var rnd = mulberry32(20241225);
    function gauss() {
      var u = Math.max(rnd(), 1e-6), v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
    }

    var nF = Math.round(13000 * quality);
    var nR = Math.round(1700 * quality);
    var nO = Math.round(260 * Math.max(quality, 0.7));
    var nS = 1200;
    var nFl = Math.round(2100 * quality);
    var nSn = Math.round(1100 * quality);
    var nSt = 1350;
    var nMet = 6, TRAIL = 40;
    var N = nF + nR * 2 + nO + nS + nFl + nSn + nSt + nMet * TRAIL;

    var tree = new Float32Array(N * 3);
    var scat = new Float32Array(N * 3);
    var meta = new Float32Array(N * 4);
    var role = new Float32Array(N);
    var orbit = new Float32Array(N * 4);
    var scol = new Float32Array(N * 3);
    var love = new Float32Array(N * 3);
    var lmeta = new Float32Array(N * 4);   // [earthPart, param, colorCode, earthFlag]
    var idx = 0;

    function put(x, y, z, r, size, mix, phase, spd) {
      var i = idx++;
      tree[i * 3] = x; tree[i * 3 + 1] = y; tree[i * 3 + 2] = z;
      scat[i * 3] = x; scat[i * 3 + 1] = y; scat[i * 3 + 2] = z;
      love[i * 3] = x; love[i * 3 + 1] = y; love[i * 3 + 2] = z;
      role[i] = r;
      meta[i * 4] = size;
      meta[i * 4 + 1] = phase === undefined ? rnd() : phase;
      meta[i * 4 + 2] = mix;
      meta[i * 4 + 3] = spd === undefined ? rnd() : spd;
      scol[i * 3] = 1; scol[i * 3 + 1] = 1; scol[i * 3 + 2] = 1;
    }
    function sol(sx, sy, sz, o0, o1, o2, o3, c) {
      var i = idx - 1;
      scat[i * 3] = sx; scat[i * 3 + 1] = sy; scat[i * 3 + 2] = sz;
      orbit[i * 4] = o0; orbit[i * 4 + 1] = o1; orbit[i * 4 + 2] = o2; orbit[i * 4 + 3] = o3;
      scol[i * 3] = c[0]; scol[i * 3 + 1] = c[1]; scol[i * 3 + 2] = c[2];
    }
    function setEarthScene(i, x, y, z, part, param, cCode) {
      love[i * 3] = x; love[i * 3 + 1] = y; love[i * 3 + 2] = z;
      lmeta[i * 4] = part;
      lmeta[i * 4 + 1] = param;
      lmeta[i * 4 + 2] = cCode;
    }

    function sphere(R) {
      var z = 2 * rnd() - 1, a = rnd() * TAU, s = Math.sqrt(1 - z * z);
      var rad = rnd() < 0.82 ? R * (0.94 + 0.06 * rnd()) : R * Math.sqrt(rnd()) * 0.9;
      return { x: s * Math.cos(a) * rad, y: z * rad, z: s * Math.sin(a) * rad, lat: z, lon: a };
    }

    // ---------- 地球特写场景采样器 ----------
    // 1. 细腻 3D 近景蓝星（海洋 + 大陆 + 夜间金色城市微光 + 云带 + 冰蓝大气晕）
    function sampleCloseEarth() {
      var z = 2 * rnd() - 1, lon = rnd() * TAU, s = Math.sqrt(1 - z * z);
      var layer = rnd(), R = 1.62, cCode = 0.12;
      if (layer < 0.72) {
        // 地表（海洋 / 大陆 / 极地冰盖 / 海岸金光）
        var land =
          Math.sin(lon * 2.0 + z * 2.8) * Math.cos(lon * 1.4 - z * 2.1) +
          0.45 * Math.sin(lon * 4.2 + z * 3.5 + 1.1) +
          0.25 * Math.cos(lon * 6.0 - z * 4.0);
        if (Math.abs(z) > 0.87) {
          cCode = 0.76 + 0.1 * rnd();           // 极地冰盖
        } else if (land > 0.34) {
          cCode = (land < 0.46 && rnd() < 0.38)
            ? (0.54 + 0.10 * rnd())             // 海岸金色灯火
            : (0.34 + 0.18 * rnd());            // 翠绿/暖棕大陆
        } else {
          cCode = 0.04 + 0.24 * (0.5 + 0.5 * land); // 深蓝海洋
        }
        R = 1.62 * (0.985 + 0.015 * rnd());
      } else if (layer < 0.88) {
        // 丝缕状云带（略高于地表）
        var cl = Math.sin(lon * 3.0 + Math.sin(z * 5.0) * 1.6) + 0.5 * Math.cos(lon * 5.0 - z * 4.0);
        R = 1.68 + 0.02 * rnd();
        cCode = cl > 0.1 ? (0.72 + 0.13 * rnd()) : (0.14 + 0.1 * rnd());
      } else {
        // 柔和冰蓝大气边缘层
        R = 1.74 + Math.abs(gauss()) * 0.055;
        cCode = 0.88 + 0.12 * rnd();
      }
      return [s * Math.cos(lon) * R, z * R, s * Math.sin(lon) * R, lon / TAU, cCode];
    }

    // 2. 舞动的北极光幕布（环绕地球北极上空并优雅延展成丝绸光带）
    function sampleAurora() {
      var u = rnd(), a = u * TAU;
      var ribbon = rnd() < 0.5 ? 1 : -1;
      var rBase = 1.78 + 1.55 * Math.pow(rnd(), 0.8) + 0.28 * Math.sin(a * 2.0 + ribbon);
      var hCurtain = rnd();
      var yBase = (ribbon > 0 ? 0.92 : -1.15) + 0.28 * Math.sin(a * 3.0 + ribbon * 1.4);
      var y = yBase + (ribbon > 0 ? 1 : -1) * hCurtain * (0.95 + 0.35 * Math.sin(a * 2.0));
      var x = Math.cos(a) * rBase + gauss() * 0.05;
      var z = Math.sin(a) * rBase + gauss() * 0.05;
      // colorCode: 0 = 底部翡翠绿, 0.5 = 冰青, 1 = 顶端紫罗兰/玫瑰金
      var cCode = Math.max(0, Math.min(1, hCurtain * 0.85 + 0.15 * rnd()));
      return [x, y, z, a, cCode];
    }

    // 3. 倾斜的金色记忆星环（与两张悬浮法式插画明信片的 3D 轨道完全重合）
    var MR = NA.MEMORY_RING;
    var cxM = Math.cos(MR.tiltX), sxM = Math.sin(MR.tiltX);
    var czM = Math.cos(MR.tiltZ), szM = Math.sin(MR.tiltZ);
    function tiltMemRing(x, y, z) {
      // 先绕 X 倾角，再绕 Z 倾角
      var y1 = y * cxM - z * sxM, z1 = y * sxM + z * cxM;
      var x2 = x * czM - y1 * szM, y2 = x * szM + y1 * czM;
      return [x2, y2, z1];
    }
    function sampleMemoryRing(crisp) {
      var a = rnd() * TAU;
      var r;
      if (crisp) {
        var bandPick = rnd();
        if (bandPick < 0.45) r = MR.radius + gauss() * 0.025;          // 主卡片轨道线
        else if (bandPick < 0.78) r = MR.radius - 0.38 + gauss() * 0.03;
        else r = MR.radius + 0.44 + gauss() * 0.035;
      } else {
        r = 2.45 + 1.65 * rnd();
      }
      var x = Math.cos(a) * r, y = gauss() * (crisp ? 0.015 : 0.045), z = Math.sin(a) * r;
      var tp = tiltMemRing(x, y, z);
      return [tp[0], tp[1], tp[2], a / TAU, crisp ? (0.65 + 0.35 * rnd()) : (0.25 + 0.45 * rnd())];
    }

    // 4. 伴随地球的柔和银月 + 周围细碎梦境微尘
    function sampleEarthMoon(isMoon) {
      if (isMoon) {
        var s = sphere(0.24);
        var mx = -3.6 + s.x, my = 1.45 + s.y, mz = -1.6 + s.z;
        var crater = 0.72 + 0.28 * Math.sin(s.lon * 4 + s.lat * 5);
        return [mx, my, mz, 1.0, crater];
      }
      var rad = 2.1 + 3.2 * Math.pow(rnd(), 0.7);
      var a = rnd() * TAU, y = gauss() * 1.15;
      return [Math.cos(a) * rad, y, Math.sin(a) * rad, 0.0, rnd()];
    }

    function planetColor(name, lat, lon) {
      var v = 0.9 + 0.2 * rnd(), c;
      switch (name) {
        case 'mercury': c = [0.72, 0.66, 0.58]; break;
        case 'venus':
          c = [1.0, 0.88, 0.62]; v *= 0.88 + 0.12 * Math.sin(lat * 7 + lon * 2); break;
        case 'earth': {
          var land = Math.sin(lon * 2 + lat * 3.1) * Math.sin(lon * 3.3 - lat * 2.2) + 0.5 * Math.sin(lon * 5 + 1.3);
          if (Math.abs(lat) > 0.88) c = [0.95, 0.98, 1.0];
          else if (rnd() < 0.22) c = [0.96, 0.98, 1.0];
          else if (land > 0.35) c = [0.28, 0.76, 0.46];
          else c = [0.10, 0.52, 1.0];
          break;
        }
        case 'mars':
          if (Math.abs(lat) > 0.9) c = [0.95, 0.95, 1.0];
          else if (Math.sin(lon * 3 + lat * 2) > 0.45) c = [0.6, 0.26, 0.16];
          else c = [0.92, 0.40, 0.22];
          break;
        case 'jupiter': {
          var band = Math.sin(lat * 10 + Math.sin(lon * 3) * 0.3);
          if (lat > -0.42 && lat < -0.2 && Math.cos(lon - 1.0) > 0.9) c = [0.88, 0.32, 0.22];
          else if (band > 0.4) c = [0.98, 0.88, 0.72];
          else if (band > -0.2) c = [0.80, 0.56, 0.36];
          else c = [0.68, 0.38, 0.26];
          break;
        }
        case 'saturn': c = Math.sin(lat * 14) > 0.1 ? [0.96, 0.84, 0.58] : [0.82, 0.68, 0.46]; break;
        case 'uranus': c = [0.55, 0.90, 0.95]; break;
        default: c = Math.sin(lat * 8) > 0.5 ? [0.36, 0.52, 1.0] : [0.22, 0.38, 1.0];
      }
      return [c[0] * v, c[1] * v, c[2] * v];
    }

    function planetPt(name) {
      var P = PLN[name], s = sphere(P.R * PS), c = planetColor(name, s.lat, s.lon);
      sol(s.x, s.y, s.z, P.orb, P.a0, P.spd, P.w, c);
      if (name === 'earth') lmeta[(idx - 1) * 4 + 3] = 1.0;
    }

    function ringPt(name, r0, r1, tilt, col) {
      var P = PLN[name], rr = (r0 + (r1 - r0) * rnd()) * PS, a = rnd() * TAU;
      var x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      var ct = Math.cos(tilt), st = Math.sin(tilt);
      var v = 0.85 + 0.3 * rnd();
      sol(x * ct, x * st, z, P.orb, P.a0, P.spd, 0, [col[0] * v, col[1] * v, col[2] * v]);
    }

    // ---- 枝叶 → 行星/星带 → 近景地球 + 极光 ----
    var cum = [], acc = 0, bi;
    for (bi = 0; bi < BUCKETS.length; bi++) { acc += BUCKETS[bi][1]; cum.push(acc / BUCKET_TOTAL); }
    for (var i = 0; i < nF; i++) {
      var h = Math.min(1 - Math.pow(rnd(), 0.62), 0.985);
      var th = rnd() * TAU;
      var S = surfaceR(h, th);
      var f = rnd() < 0.82 ? 0.86 + 0.14 * rnd() : Math.pow(rnd(), 0.5) * 0.86;
      var rr = S * f;
      var mix = Math.max(0, Math.min(1, f * 0.85 + (rnd() - 0.5) * 0.16 + h * 0.1));
      put(Math.cos(th) * rr, H0 + h * TH - droop(f, S), Math.sin(th) * rr, 0, 0.034 + 0.03 * rnd() + 0.012 * mix, mix);
      var curI = idx - 1;

      var u0 = (i + 0.5) / nF;
      bi = 0; while (bi < cum.length - 1 && u0 > cum[bi]) bi++;
      var name = BUCKETS[bi][0];
      if (name === 'belt') {
        var rb = 3.32 + 0.4 * rnd(), ab = rnd() * TAU, vb = 0.7 + 0.5 * rnd();
        sol(Math.cos(ab) * rb, gauss() * 0.05, Math.sin(ab) * rb, 0, 0, 0.07, 0, [0.85 * vb, 0.70 * vb, 0.45 * vb]);
      } else if (name === 'kuiper') {
        var rk = 8.1 + 2.1 * Math.pow(rnd(), 1.2), ak = rnd() * TAU, vk = 0.55 + 0.5 * rnd();
        var warm = rnd() < 0.15;
        sol(Math.cos(ak) * rk, gauss() * 0.18, Math.sin(ak) * rk, 0, 0, 0.025,
          0, warm ? [1.0 * vk, 0.8 * vk, 0.55 * vk] : [0.6 * vk, 0.72 * vk, 0.95 * vk]);
      } else if (name === 'satring') {
        if (rnd() < 0.65) ringPt('saturn', 0.41, 0.55, 0.45, [1.0, 0.90, 0.68]);
        else ringPt('saturn', 0.59, 0.78, 0.45, [0.85, 0.72, 0.52]);
      } else if (name === 'urring') {
        ringPt('uranus', 0.30, 0.34, 1.35, [0.7, 0.95, 1.0]);
      } else {
        planetPt(name);
      }

      var lp = rnd(), ep;
      if (lp < 0.68) {
        ep = sampleCloseEarth();
        setEarthScene(curI, ep[0], ep[1], ep[2], 0, ep[3], ep[4]);
      } else {
        ep = sampleAurora();
        setEarthScene(curI, ep[0], ep[1], ep[2], 1, ep[3], ep[4]);
      }
    }

    // ---- 星尘带 → 八大行星轨道 → 金色记忆星环 ----
    var wsum = 0, k;
    for (k = 0; k < ORB.length; k++) wsum += ORB[k];
    for (var bd = 0; bd < 2; bd++) {
      for (i = 0; i < nR; i++) {
        var t = rnd();
        var hh = 0.025 + 0.94 * t;
        var ang = 5.5 * TAU * t + bd * Math.PI;
        var r = baseR(hh) * 1.14 + 0.05 + gauss() * 0.03;
        put(Math.cos(ang) * r, H0 + hh * TH + gauss() * 0.03, Math.sin(ang) * r, 1 + bd, 0.04 + 0.034 * rnd(), t);
        var rIdx = idx - 1;
        var pr = rnd() * wsum;
        k = 0; while (k < ORB.length - 1 && pr > ORB[k]) { pr -= ORB[k]; k++; }
        var oR = ORB[k] + gauss() * 0.01, oa = t * TAU, fk = k / 7;
        sol(Math.cos(oa) * oR, gauss() * 0.008, Math.sin(oa) * oR, 0, 0, 0, 0,
          [1.0 - 0.25 * fk, 0.80 + 0.06 * fk, 0.45 + 0.4 * fk]);
        var mr = sampleMemoryRing(true);
        setEarthScene(rIdx, mr[0], mr[1], mr[2], 2, mr[3], mr[4]);
      }
    }

    // ---- 挂饰 → 卫星/彗星/亮星 → 飘浮柔光星尘 ----
    var PE = PLN.earth, PJ = PLN.jupiter;
    var jMoon = [
      { r: 0.60, w: 3.2, c: [1.0, 0.85, 0.40] }, { r: 0.78, w: 2.2, c: [1.0, 0.95, 0.85] },
      { r: 1.00, w: 1.4, c: [0.85, 0.80, 0.75] }, { r: 1.28, w: 0.9, c: [0.75, 0.70, 0.66] }
    ];
    for (i = 0; i < nO; i++) {
      var u = (i + 0.5) / nO;
      var ho = 0.06 + 0.84 * Math.pow(u, 1.5);
      var tho = i * 2.39996323;
      var So = surfaceR(ho, tho);
      var ro = So * (0.97 + 0.08 * rnd());
      put(Math.cos(tho) * ro, H0 + ho * TH - droop(1, So) - 0.04, Math.sin(tho) * ro, 3 + (i % 3), 0.12 + 0.085 * rnd(), rnd());
      var oIdx = idx - 1;
      var ph = rnd() * TAU;
      if (u < 0.077) {
        sol(0.42 * PS + gauss() * 0.015, gauss() * 0.015, gauss() * 0.015, PE.orb, PE.a0, PE.spd, 2.4, [0.92, 0.92, 0.95]);
      } else if (u < 0.323) {
        var jm = jMoon[Math.min(3, Math.floor((u - 0.077) / 0.0615))];
        sol(Math.cos(ph) * jm.r * 0.9 + gauss() * 0.015, gauss() * 0.02, Math.sin(ph) * jm.r * 0.9 + gauss() * 0.015,
          PJ.orb, PJ.a0, PJ.spd, jm.w, jm.c);
      } else if (u < 0.40) {
        sol(gauss() * 0.03, gauss() * 0.03, gauss() * 0.03, 5.0, 2.0, 0.12, -1, [0.92, 0.98, 1.0]);
      } else if (u < 0.63) {
        var tt = rnd(), sp = 0.02 + 0.07 * tt;
        sol(tt * 1.2 + gauss() * sp, gauss() * 0.04 * tt, -(tt * tt * 0.55) + gauss() * sp, 5.0, 2.0, 0.12, -1,
          [0.7 - 0.35 * tt, 0.95 - 0.35 * tt, 1.0]);
      } else {
        var rs = 3 + 7 * rnd(), as = rnd() * TAU, ys = (rnd() < 0.5 ? -1 : 1) * (0.8 + 2.2 * rnd());
        var warmS = rnd() < 0.5;
        sol(Math.cos(as) * rs, ys, Math.sin(as) * rs, 0, 0, 0.02, 0, warmS ? [1.0, 0.9, 0.65] : [0.8, 0.9, 1.0]);
      }
      var md = sampleEarthMoon(false);
      setEarthScene(oIdx, md[0], md[1], md[2], 3, md[3], md[4]);
    }

    // ---- 树顶星 → 太阳 → 温柔银月 + 极光星冠 ----
    var OR = 0.3, IR = 0.125, V = [];
    for (i = 0; i < 10; i++) {
      var a = Math.PI / 2 + i * Math.PI / 5;
      var rv = i % 2 === 0 ? OR : IR;
      V.push([Math.cos(a) * rv, Math.sin(a) * rv]);
    }
    function dir3() {
      var d = [gauss(), gauss(), gauss()], l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
      return [d[0] / l, d[1] / l, d[2] / l];
    }
    for (i = 0; i < nS; i++) {
      var kk = Math.floor(rnd() * 10), k2 = (kk + 1) % 10, pick = rnd();
      var px, py, pz, sz, mx, sc, sr = 0, d3;
      if (pick < 0.6) {
        var aa = Math.sqrt(rnd()), bb = rnd();
        px = aa * ((1 - bb) * V[kk][0] + bb * V[k2][0]);
        py = aa * ((1 - bb) * V[kk][1] + bb * V[k2][1]);
        pz = (rnd() * 2 - 1) * 0.075 * (1 - aa);
        sz = 0.05 + 0.04 * rnd(); mx = 0.5 + 0.3 * (1 - aa);
        d3 = dir3(); sr = 0.66 * 1.1 * (0.93 + 0.07 * rnd());
        sc = [1.0, 0.70 + 0.2 * rnd(), 0.32 + 0.2 * rnd()];
      } else if (pick < 0.78) {
        var te = rnd();
        px = V[kk][0] * (1 - te) + V[k2][0] * te;
        py = V[kk][1] * (1 - te) + V[k2][1] * te;
        pz = (rnd() * 2 - 1) * 0.012;
        sz = 0.05 + 0.025 * rnd(); mx = 1.0;
        d3 = dir3(); sr = 0.66 * 0.55 * Math.sqrt(rnd());
        sc = [1.0, 0.95, 0.72];
      } else {
        d3 = dir3();
        var rad = Math.abs(gauss()) * 0.32;
        px = d3[0] * rad; py = d3[1] * rad; pz = d3[2] * rad;
        sz = 0.13 + 0.09 * rnd(); mx = 0.14;
        d3 = dir3(); sr = 0.8 + Math.abs(gauss()) * 0.35;
        sc = [1.0, 0.55 + 0.1 * rnd(), 0.22];
      }
      put(px, STAR_Y + py, pz, 6, sz, mx);
      var sIdx = idx - 1;
      sol(d3[0] * sr, d3[1] * sr, d3[2] * sr, 0, 0, 0.1, 0, sc);
      if (i < nS * 0.45) {
        var mn = sampleEarthMoon(true);
        setEarthScene(sIdx, mn[0], mn[1], mn[2], 3, mn[3], mn[4]);
      } else {
        var au = sampleAurora();
        setEarthScene(sIdx, au[0], au[1], au[2], 1, au[3], au[4]);
      }
    }

    // ---- 倒影地面 → 黄道刻度盘 → 星环外围微尘 ----
    for (i = 0; i < nFl; i++) {
      var thf = rnd() * TAU, rf;
      if (rnd() < 0.55) rf = 0.55 + Math.floor(rnd() * 13) * 0.3 + gauss() * 0.014;
      else rf = 3.8 * Math.pow(rnd(), 1.4);
      put(Math.cos(thf) * rf, FLOOR_Y + gauss() * 0.01, Math.sin(thf) * rf, 7, 0.026 + 0.022 * rnd(), Math.min(rf / 4.6, 1));
      var fIdx = idx - 1;
      var pk2 = rnd(), ra, aa2 = rnd() * TAU, cc = 0.7 + 0.3 * rnd(), bright = 1;
      if (pk2 < 0.38) ra = 8.2;
      else if (pk2 < 0.72) ra = 9.2;
      else {
        var tk = Math.floor(rnd() * 24);
        aa2 = tk * TAU / 24 + gauss() * 0.0015;
        ra = 9.2 + rnd() * (tk % 6 === 0 ? 0.6 : 0.28); bright = 1.25;
      }
      sol(Math.cos(aa2) * ra, gauss() * 0.008, Math.sin(aa2) * ra, 0, 0, 0.01, 0, [0.9 * cc * bright, 0.85 * cc * bright, 0.7 * cc * bright]);
      var mr2 = sampleMemoryRing(false);
      setEarthScene(fIdx, mr2[0], mr2[1], mr2[2], 2, mr2[3], mr2[4]);
    }

    // ---- 飘雪 ----
    for (i = 0; i < nSn; i++) {
      var ths = rnd() * TAU, rs3 = 6 * Math.sqrt(rnd());
      put(Math.cos(ths) * rs3, -3 + rnd() * 8, Math.sin(ths) * rs3, 8, 0.022 + 0.04 * rnd(), rnd());
    }

    // ---- 星空 ----
    for (i = 0; i < nSt; i++) {
      var dd = dir3(), rs2 = 18 + 16 * rnd();
      put(dd[0] * rs2, dd[1] * rs2, dd[2] * rs2, 9, 0.06 + 0.12 * Math.pow(rnd(), 2), rnd());
      var tc = rnd(), starC = tc < 0.55 ? [0.75, 0.85, 1.0] : (tc < 0.85 ? [1.0, 0.88, 0.6] : [1.0, 0.7, 0.8]);
      sol(dd[0] * rs2, dd[1] * rs2, dd[2] * rs2, 0, 0, 0, 0, starC);
    }

    // ---- 流星 ----
    for (var mI = 0; mI < nMet; mI++) {
      var mph = rnd(), msp = rnd();
      var sx = -2 + 11 * rnd(), sy = 2.6 + 4.2 * rnd(), dep = 15 + 4 * rnd();
      var dx = -(6 + 4 * rnd()), dy = -(2.2 + 1.8 * rnd());
      for (var j = 0; j < TRAIL; j++) {
        put(sx, sy, dep, 10, 0.07, j / (TRAIL - 1), mph, msp);
        sol(dx, dy, 0, 0, 0, 0, 0, [1, 1, 1]);
      }
    }

    return { count: N, tree: tree, scatter: scat, meta: meta, role: role, orbit: orbit, solar: scol, love: love, loveMeta: lmeta };
  }

  NA.buildGeometry = build;
})();
