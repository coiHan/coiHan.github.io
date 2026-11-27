(function () {
  'use strict';
  var NA = (window.NoelApp = window.NoelApp || {});
  var FOV = 45 * Math.PI / 180;
  var TAU = Math.PI * 2;

  function perspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = 2 * far * near * nf; out[15] = 0;
  }
  function lookAt(out, ex, ey, ez, cx, cy, cz) {
    var zx = ex - cx, zy = ey - cy, zz = ez - cz;
    var zl = Math.sqrt(zx * zx + zy * zy + zz * zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    var xx = zz, xy = 0, xz = -zx;
    var xl = Math.sqrt(xx * xx + xz * xz) || 1; xx /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * ex + xy * ey + xz * ez);
    out[13] = -(yx * ex + yy * ey + yz * ez);
    out[14] = -(zx * ex + zy * ey + zz * ez);
    out[15] = 1;
  }
  function multiply(out, a, b) {
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var s = 0;
      for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
  }
  function q5(x) { return x * x * x * (x * (6 * x - 15) + 10); }

  function createRenderer(canvas, initialTheme) {
    var gl = null;
    try {
      var opts = { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
      gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    } catch (e) { gl = null; }
    if (!gl) return null;

    var S = NA.SHADERS;
    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) + '\n' + src);
      return sh;
    }
    function program(vs, fs, attribs) {
      var p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      (attribs || []).forEach(function (n, i) { gl.bindAttribLocation(p, i, n); });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return { p: p, u: {} };
    }
    function U(prog, name) {
      if (!(name in prog.u)) prog.u[name] = gl.getUniformLocation(prog.p, name);
      return prog.u[name];
    }

    var pSky, pPart, pBright, pBlur, pComp;
    try {
      pSky = program(S.quadVert, S.skyFrag, ['aPos']);
      pPart = program(S.particleVert, S.particleFrag, ['aTree', 'aScatter', 'aMeta', 'aRole', 'aOrbit', 'aSolar', 'aLove', 'aLoveMeta']);
      pBright = program(S.quadVert, S.brightFrag, ['aPos']);
      pBlur = program(S.quadVert, S.blurFrag, ['aPos']);
      pComp = program(S.quadVert, S.compositeFrag, ['aPos']);
    } catch (err) {
      console.error('[Noel] shader error', err);
      return null;
    }

    var maxPoint = 64;
    try { maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64; } catch (e2) { /* ignore */ }

    var small = Math.min(window.innerWidth, window.innerHeight) < 700;
    var geo = NA.buildGeometry(small ? 0.6 : 1);
    function buf(data) {
      var b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return b;
    }
    var bTree = buf(geo.tree), bScat = buf(geo.scatter), bMeta = buf(geo.meta), bRole = buf(geo.role);
    var bOrbit = buf(geo.orbit), bSolar = buf(geo.solar), bLove = buf(geo.love), bLMeta = buf(geo.loveMeta);
    var bQuad = buf(new Float32Array([-1, -1, 3, -1, -1, 3]));

    function makeTarget(w, h) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex: tex, fbo: fbo, w: w, h: h, ok: ok };
    }
    function freeTarget(t) { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } }

    var T = { scene: null, a: null, b: null };
    var useBloom = true;
    var W = 1, Hh = 1, dpr = 1;
    var needResize = true;

    function resize() {
      needResize = false;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var w = Math.max(2, Math.floor(canvas.clientWidth * dpr));
      var h = Math.max(2, Math.floor(canvas.clientHeight * dpr));
      if (w === W && h === Hh && T.scene) return;
      W = w; Hh = h; canvas.width = w; canvas.height = h;
      freeTarget(T.scene); freeTarget(T.a); freeTarget(T.b);
      T.scene = makeTarget(w, h);
      T.a = makeTarget(Math.max(2, w >> 1), Math.max(2, h >> 1));
      T.b = makeTarget(Math.max(2, w >> 1), Math.max(2, h >> 1));
      useBloom = T.scene.ok && T.a.ok && T.b.ok;
      if (!useBloom) console.warn('[Noel] FBO incomplete, bloom disabled');
    }
    function flagResize() { needResize = true; }
    window.addEventListener('resize', flagResize);
    var ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(flagResize); ro.observe(canvas); }

    // ---------- 状态 ----------
    var cur = NA.stateFromTheme(initialTheme);
    var target = NA.stateFromTheme(initialTheme);
    var yaw = 0.3, pitch = 0.14, zoom = 1;
    var tYaw = yaw, tPitch = pitch, tZoom = zoom;
    var yawVel = 0, lastOrbitT = 0, dragging = false;
    var lastInteract = -1e9, autoGain = 0;

    // 3 种场景模式：'tree' | 'solar' | 'earth'
    var mode = 'tree';
    var morph = 0, morphT = 0;
    var love = 0, loveT = 0;
    var earthHover = 0, earthHoverT = 0;
    var cardAngle = 0.42;
    var cardsPaused = false;
    var overlayCb = null;

    var raf = 0, last = performance.now(), t0 = last, curTime = 0;
    var destroyed = false;
    var mProj = new Float32Array(16), mView = new Float32Array(16), mVP = new Float32Array(16);

    function setThemeUniforms(prog) {
      NA.THEME_KEYS.forEach(function (k) {
        var loc = U(prog, 'u_' + k);
        if (loc) gl.uniform3fv(loc, cur[k]);
      });
    }

    function drawTri() {
      gl.bindBuffer(gl.ARRAY_BUFFER, bQuad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (var i = 1; i < 8; i++) gl.disableVertexAttribArray(i);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function bindTex(unit, tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); }
    function attr(i, b, n) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0);
    }

    function projectWorld(wx, wy, wz) {
      var cx = mVP[0] * wx + mVP[4] * wy + mVP[8] * wz + mVP[12];
      var cy = mVP[1] * wx + mVP[5] * wy + mVP[9] * wz + mVP[13];
      var cw = mVP[3] * wx + mVP[7] * wy + mVP[11] * wz + mVP[15];
      if (cw <= 0.1) return { x: -999, y: -999, depth: 999, visible: false };
      var nx = cx / cw, ny = cy / cw;
      var cwCss = canvas.clientWidth, chCss = canvas.clientHeight;
      var vz = -(mView[2] * wx + mView[6] * wy + mView[10] * wz + mView[14]);
      return {
        x: (nx * 0.5 + 0.5) * cwCss,
        y: (0.5 - ny * 0.5) * chCss,
        w: cw,
        depth: vz,
        visible: nx >= -1.25 && nx <= 1.25 && ny >= -1.25 && ny <= 1.25
      };
    }

    function getEarthScreenPos() {
      var E = NA.EARTH;
      if (!E || morph < 0.72 || love > 0.15) return { x: -999, y: -999, r: 0, visible: false };
      var ang = E.a0 + curTime * E.spd;
      var ex = Math.cos(ang) * E.orb, ez = Math.sin(ang) * E.orb;
      var ct = Math.cos(E.tilt), st = Math.sin(E.tilt);
      var p = projectWorld(ex, -st * ez, ct * ez);
      if (!p.visible) return { x: -999, y: -999, r: 0, visible: false };
      var rad = (E.R * (canvas.clientHeight / (2 * Math.tan(FOV / 2)))) / p.w;
      return { x: p.x, y: p.y, r: rad, visible: true };
    }

    // 计算绕地球记忆星环公转的六张动漫明信片的精确 3D 屏幕坐标
    function computeMemoryCards(lEase) {
      var MR = NA.MEMORY_RING;
      var cxM = Math.cos(MR.tiltX), sxM = Math.sin(MR.tiltX);
      var czM = Math.cos(MR.tiltZ), szM = Math.sin(MR.tiltZ);
      var centerP = projectWorld(0, 0, 0);
      var count = 6;
      var out = [];
      for (var i = 0; i < count; i++) {
        var ang = cardAngle + (i * TAU) / count;
        var x0 = Math.cos(ang) * MR.radius;
        var y0 = Math.sin(curTime * 0.8 + i * 1.15) * 0.18;
        var z0 = Math.sin(ang) * MR.radius;
        var y1 = y0 * cxM - z0 * sxM, z1 = y0 * sxM + z0 * cxM;
        var wx = x0 * czM - y1 * szM, wy = x0 * szM + y1 * czM, wz = z1;
        var p = projectWorld(wx, wy, wz);
        var relDepth = centerP.depth - p.depth;
        var scale = Math.max(0.58, Math.min(1.06, 10.6 / Math.max(5.0, p.depth)));
        var baseTilt = (i % 2 === 0 ? -3.8 : 3.8);
        out.push({
          x: p.x, y: p.y,
          scale: scale * (0.7 + 0.3 * lEase),
          depth: p.depth,
          inFront: relDepth >= -0.2,
          tiltDeg: baseTilt + Math.sin(curTime * 0.65 + i * 1.3) * 1.6,
          alpha: Math.max(0, Math.min(1, (lEase - 0.32) / 0.56)) * (relDepth >= -0.2 ? 1.0 : 0.66),
          visible: p.visible && lEase > 0.34
        });
      }
      return out;
    }

    function render(time) {
      curTime = time;
      var aspect = W / Hh;
      var ease = q5(morph);
      var lEase = q5(love);
      var treeDist = Math.max(10.8, 8.2 / aspect);
      var solDist = Math.max(15.8, 19.2 / aspect);
      var earthDist = Math.max(11.6, 11.4 / aspect);
      var baseD = treeDist + (solDist - treeDist) * ease;
      var dist = (baseD + (earthDist - baseD) * lEase) * zoom;
      var pe = Math.max(-0.12, Math.min(1.38, pitch + 0.44 * ease * (1 - lEase)));
      var cp = Math.cos(pe);
      lookAt(mView, Math.sin(yaw) * cp * dist, Math.sin(pe) * dist, Math.cos(yaw) * cp * dist, 0, 0, 0);
      perspective(mProj, FOV, aspect, 0.1, 80);
      multiply(mVP, mProj, mView);

      gl.bindFramebuffer(gl.FRAMEBUFFER, useBloom ? T.scene.fbo : null);
      gl.viewport(0, 0, W, Hh);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

      // 夜空
      gl.useProgram(pSky.p);
      setThemeUniforms(pSky);
      gl.uniform1f(U(pSky, 'uAspect'), aspect);
      gl.uniform1f(U(pSky, 'uTime'), time);
      gl.uniform1f(U(pSky, 'uMorph'), ease);
      gl.uniform1f(U(pSky, 'uLove'), lEase);
      drawTri();

      // 粒子
      gl.useProgram(pPart.p);
      setThemeUniforms(pPart);
      gl.uniformMatrix4fv(U(pPart, 'uViewProj'), false, mVP);
      gl.uniformMatrix4fv(U(pPart, 'uView'), false, mView);
      gl.uniformMatrix4fv(U(pPart, 'uProj'), false, mProj);
      gl.uniform1f(U(pPart, 'uTime'), time);
      gl.uniform1f(U(pPart, 'uMorph'), morph);
      gl.uniform1f(U(pPart, 'uLove'), love);
      gl.uniform1f(U(pPart, 'uEarthHover'), earthHover);
      gl.uniform1f(U(pPart, 'uPointScale'), Hh / (2 * Math.tan(FOV / 2)));
      gl.uniform1f(U(pPart, 'uPixelRatio'), dpr);
      gl.uniform1f(U(pPart, 'uMaxPointSize'), Math.min(maxPoint, 44 * dpr));
      attr(0, bTree, 3); attr(1, bScat, 3); attr(2, bMeta, 4); attr(3, bRole, 1);
      attr(4, bOrbit, 4); attr(5, bSolar, 3); attr(6, bLove, 3); attr(7, bLMeta, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, geo.count);
      gl.disable(gl.BLEND);

      if (useBloom) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.a.fbo);
        gl.viewport(0, 0, T.a.w, T.a.h);
        gl.useProgram(pBright.p);
        bindTex(0, T.scene.tex);
        gl.uniform1i(U(pBright, 'uTex'), 0);
        drawTri();

        gl.useProgram(pBlur.p);
        gl.uniform1i(U(pBlur, 'uTex'), 0);
        var strides = [1.4, 2.8];
        for (var s = 0; s < strides.length; s++) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, T.b.fbo);
          bindTex(0, T.a.tex);
          gl.uniform2f(U(pBlur, 'uDir'), strides[s] / T.a.w, 0);
          drawTri();
          gl.bindFramebuffer(gl.FRAMEBUFFER, T.a.fbo);
          bindTex(0, T.b.tex);
          gl.uniform2f(U(pBlur, 'uDir'), 0, strides[s] / T.a.h);
          drawTri();
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, Hh);
        gl.useProgram(pComp.p);
        bindTex(0, T.scene.tex); bindTex(1, T.a.tex);
        gl.uniform1i(U(pComp, 'uScene'), 0);
        gl.uniform1i(U(pComp, 'uBloom'), 1);
        gl.uniform1f(U(pComp, 'uBloomStrength'), 0.55);
        gl.uniform1f(U(pComp, 'uExposure'), 1.05);
        gl.uniform1f(U(pComp, 'uTime'), time);
        drawTri();
        gl.activeTexture(gl.TEXTURE0);
      }

      if (overlayCb) overlayCb(computeMemoryCards(lEase), lEase);
    }

    function frame(now) {
      if (destroyed) return;
      raf = requestAnimationFrame(frame);
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (needResize) resize();

      var idle = (now - lastInteract) / 1000;
      var wantAuto = (dragging || idle < 3 || cardsPaused) ? 0 : (mode === 'earth' ? 0.45 : 1);
      autoGain += (wantAuto - autoGain) * (1 - Math.exp(-dt * 1.5));
      tYaw += autoGain * 0.18 * dt;
      if (dragging) {
        if (now - lastOrbitT > 100) yawVel = 0;
      } else {
        tYaw += yawVel * dt;
        yawVel *= Math.exp(-dt * 3);
      }
      var k = 1 - Math.exp(-dt * 7.5);
      yaw += (tYaw - yaw) * k;
      pitch += (tPitch - pitch) * k;
      zoom += (tZoom - zoom) * k;

      var stepM = dt / 2.6;
      if (morph < morphT) morph = Math.min(morphT, morph + stepM);
      else if (morph > morphT) morph = Math.max(morphT, morph - stepM);

      var stepL = dt / 2.3;
      if (love < loveT) love = Math.min(loveT, love + stepL);
      else if (love > loveT) love = Math.max(loveT, love - stepL);

      if (mode === 'earth' && !cardsPaused) {
        cardAngle += dt * NA.MEMORY_RING.speed;
      }

      earthHover += (earthHoverT - earthHover) * (1 - Math.exp(-dt * 10));
      NA.lerpState(cur, target, 1 - Math.exp(-5.0 * dt));
      render((now - t0) / 1000);
    }

    function setMode(next, instant) {
      if (next === 'love') next = 'earth';
      mode = next;
      if (next === 'tree') {
        morphT = 0; loveT = 0;
        if (instant) { morph = 0; love = 0; }
      } else if (next === 'solar') {
        morphT = 1; loveT = 0;
        if (instant) { morph = 1; love = 0; }
      } else if (next === 'earth') {
        morphT = 1; loveT = 1;
        cardAngle = 0.38;
        tYaw = Math.round(tYaw / TAU) * TAU;
        tPitch = 0.12;
        tZoom = 1;
        yawVel = 0;
        if (instant) { morph = 1; love = 1; yaw = tYaw; pitch = tPitch; }
      }
      earthHoverT = 0;
      lastInteract = performance.now();
    }

    function onVisible() { if (!document.hidden) last = performance.now(); }
    document.addEventListener('visibilitychange', onVisible);
    function onLost(e) { e.preventDefault(); }
    function onRestored() { location.reload(); }
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    resize();
    raf = requestAnimationFrame(frame);

    return {
      setTheme: function (theme) { target = NA.stateFromTheme(theme); },
      getMode: function () { return mode; },
      setMode: setMode,
      enterEarth: function () { setMode('earth', false); },
      enterLove: function () { setMode('earth', false); },
      toggleMorph: function () {
        if (mode === 'tree') setMode('solar', false);
        else if (mode === 'earth') setMode('solar', false);
        else setMode('tree', false);
      },
      setMorph: function (scattered, instant) { setMode(scattered ? 'solar' : 'tree', instant); },
      isScattered: function () { return mode !== 'tree'; },
      setOverlayUpdater: function (fn) { overlayCb = fn; },
      setCardsPaused: function (v) { cardsPaused = !!v; },
      getEarthScreenPos: getEarthScreenPos,
      hitTestEarth: function (clientX, clientY) {
        if (mode !== 'solar') return false;
        var p = getEarthScreenPos();
        if (!p.visible) return false;
        var rect = canvas.getBoundingClientRect();
        var dx = (clientX - rect.left) - p.x;
        var dy = (clientY - rect.top) - p.y;
        var hitR = Math.max(38, p.r * 2.6);
        return (dx * dx + dy * dy) <= hitR * hitR;
      },
      setEarthHover: function (v) { earthHoverT = v ? 1 : 0; },
      orbitBy: function (dyaw, dpitch) {
        var now = performance.now();
        tYaw += dyaw;
        tPitch = Math.max(-0.10, Math.min(1.25, tPitch + dpitch));
        var dtv = Math.max(0.008, (now - lastOrbitT) / 1000);
        yawVel = yawVel * 0.5 + (dyaw / dtv) * 0.5;
        lastOrbitT = now; lastInteract = now;
      },
      setDragging: function (v) { dragging = !!v; lastInteract = performance.now(); },
      zoomBy: function (delta) {
        tZoom = Math.max(0.55, Math.min(1.7, tZoom * Math.exp(delta)));
        lastInteract = performance.now();
      },
      resetCamera: function () {
        tYaw = Math.round(tYaw / TAU) * TAU + (mode === 'earth' ? 0 : 0.3);
        tPitch = mode === 'earth' ? 0.12 : 0.14;
        tZoom = 1; yawVel = 0; lastInteract = performance.now();
      },
      notifyInteract: function () { lastInteract = performance.now(); },
      destroy: function () {
        destroyed = true; cancelAnimationFrame(raf);
        window.removeEventListener('resize', flagResize);
        document.removeEventListener('visibilitychange', onVisible);
        if (ro) ro.disconnect();
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
      }
    };
  }

  NA.createRenderer = createRenderer;
})();
