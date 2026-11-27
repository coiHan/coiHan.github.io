/* 主题：全部颜色为 0–1 的 RGB，渲染时在 GPU 里平滑过渡，无需重建粒子。 */
(function () {
  'use strict';
  var NA = (window.NoelApp = window.NoelApp || {});

  // 与着色器里的 uniform 名称一一对应：u_<key>
  var KEYS = [
    'bgTop', 'bgBottom', 'bgGlow',
    'treeCore', 'treeMid', 'treeTip',
    'ribbonA', 'ribbonB',
    'ornA', 'ornB', 'ornC',
    'star', 'snow', 'floor'
  ];

  var THEMES = [
    {
      id: 'noel', label: '经典', en: 'Classic Noël',
      swatch: ['#ff5b4a', '#1e8a47'], accent: '#ff7a5c', accentRgb: '255, 122, 92',
      colors: {
        bgTop: [0.02, 0.01, 0.016], bgBottom: [0.056, 0.016, 0.014], bgGlow: [0.42, 0.11, 0.06],
        treeCore: [0.02, 0.30, 0.10], treeMid: [0.10, 0.56, 0.20], treeTip: [0.78, 0.96, 0.56],
        ribbonA: [1.0, 0.26, 0.20], ribbonB: [1.0, 0.82, 0.40],
        ornA: [1.0, 0.18, 0.15], ornB: [1.0, 0.80, 0.30], ornC: [1.0, 0.95, 0.90],
        star: [1.0, 0.86, 0.42], snow: [1.0, 1.0, 1.0], floor: [1.0, 0.46, 0.26]
      }
    },
    {
      id: 'aurora', label: '冰雪', en: 'Frozen Aurora',
      swatch: ['#9fe3ff', '#2a6fd0'], accent: '#7fd6ff', accentRgb: '127, 214, 255',
      colors: {
        bgTop: [0.008, 0.016, 0.05], bgBottom: [0.016, 0.05, 0.09], bgGlow: [0.10, 0.36, 0.62],
        treeCore: [0.04, 0.24, 0.54], treeMid: [0.20, 0.60, 0.88], treeTip: [0.82, 0.97, 1.0],
        ribbonA: [0.44, 0.86, 1.0], ribbonB: [0.86, 0.72, 1.0],
        ornA: [0.58, 0.90, 1.0], ornB: [1.0, 1.0, 1.0], ornC: [0.72, 0.56, 1.0],
        star: [0.82, 0.96, 1.0], snow: [0.92, 0.98, 1.0], floor: [0.50, 0.84, 1.0]
      }
    },
    {
      id: 'champagne', label: '黑金', en: 'Champagne Noir',
      swatch: ['#f6d58a', '#1f6b45'], accent: '#f3c76a', accentRgb: '243, 199, 106',
      colors: {
        bgTop: [0.014, 0.012, 0.022], bgBottom: [0.034, 0.024, 0.012], bgGlow: [0.36, 0.25, 0.09],
        treeCore: [0.03, 0.34, 0.18], treeMid: [0.40, 0.66, 0.32], treeTip: [1.0, 0.84, 0.48],
        ribbonA: [1.0, 0.78, 0.38], ribbonB: [1.0, 0.94, 0.74],
        ornA: [1.0, 0.76, 0.28], ornB: [1.0, 0.93, 0.78], ornC: [1.0, 0.24, 0.20],
        star: [1.0, 0.86, 0.46], snow: [1.0, 0.96, 0.88], floor: [1.0, 0.74, 0.34]
      }
    },
    {
      id: 'rosequartz', label: '粉金', en: 'Rose Quartz',
      swatch: ['#ffb3d1', '#d4a35a'], accent: '#ff9cc4', accentRgb: '255, 156, 196',
      colors: {
        bgTop: [0.03, 0.012, 0.032], bgBottom: [0.064, 0.026, 0.042], bgGlow: [0.50, 0.20, 0.36],
        treeCore: [0.44, 0.12, 0.36], treeMid: [0.90, 0.42, 0.62], treeTip: [1.0, 0.84, 0.76],
        ribbonA: [1.0, 0.76, 0.50], ribbonB: [1.0, 0.56, 0.82],
        ornA: [1.0, 0.80, 0.46], ornB: [1.0, 0.62, 0.82], ornC: [1.0, 0.95, 0.92],
        star: [1.0, 0.87, 0.72], snow: [1.0, 0.94, 0.96], floor: [1.0, 0.62, 0.72]
      }
    }
  ];

  function stateFromTheme(theme) {
    var s = {};
    KEYS.forEach(function (k) { s[k] = theme.colors[k].slice(); });
    return s;
  }

  // 就地插值：cur 向 target 靠近 alpha
  function lerpState(cur, target, alpha) {
    var delta = 0;
    KEYS.forEach(function (k) {
      for (var i = 0; i < 3; i++) {
        var d = target[k][i] - cur[k][i];
        cur[k][i] += d * alpha;
        delta += Math.abs(d);
      }
    });
    return delta;
  }

  NA.THEME_KEYS = KEYS;
  NA.THEMES = THEMES;
  NA.stateFromTheme = stateFromTheme;
  NA.lerpState = lerpState;
})();
