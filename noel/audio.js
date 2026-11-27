/* 背景音乐引擎：默认静音；内置 80s 暖冬风 Web Audio 八音盒 + 柔和合成器铺底（零外链依赖），
 * 也支持通过 ?bgm=./last-christmas.mp3 或 window.NoelApp.BGM_SRC 加载本地自定义音频。 */
(function () {
  'use strict';
  var NA = (window.NoelApp = window.NoelApp || {});

  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // 80s 暖冬流行经典四和弦进行：Cmaj7 → Am7 → Dm9 → G13（108 BPM，每步半拍 = 八分音符）
  var BPM = 108;
  var STEP = 60 / BPM / 2; // ~0.2778s per 8th note

  // 4 小节 × 8 个八分音符 = 32 步（两组 32 步交替，共 64 步 / 8 小节抒情乐句）
  var CHORDS = [
    [60, 64, 67, 71], // Cmaj7
    [57, 60, 64, 67], // Am7
    [62, 65, 69, 72], // Dm7/9
    [55, 59, 62, 65]  // G7
  ];
  var BASS = [48, 45, 50, 43]; // C3, A2, D3, G2

  // 抒情怀旧冬夜八音盒旋律（MIDI 音高，0 为休止）
  var MELODY = [
    // Phrase A (bars 1–4): 温暖起句
    76, 0, 76, 74, 72, 0, 67, 0,
    72, 0, 74, 76, 72, 0, 69, 0,
    74, 0, 74, 72, 69, 0, 65, 0,
    71, 0, 72, 74, 71, 0, 67, 0,
    // Phrase B (bars 5–8): 副歌感扬起与温柔回落
    79, 0, 76, 74, 76, 0, 72, 0,
    76, 0, 74, 72, 71, 0, 69, 0,
    77, 0, 76, 74, 72, 0, 69, 0,
    74, 0, 72, 71, 72, 0, 0,  0
  ];

  // 轻柔星光琶音点缀
  var ARP = [
    67, 71, 76, 71, 67, 71, 76, 71,
    64, 67, 72, 67, 64, 67, 72, 67,
    65, 69, 72, 69, 65, 69, 74, 69,
    62, 65, 71, 65, 62, 67, 71, 67
  ];

  var DEFAULT_BGM = './assets/bgm.mp3';

  function createAudio(customSrc) {
    var src = customSrc === 'synth' ? '' : (customSrc || NA.BGM_SRC || DEFAULT_BGM);
    var playing = false;

    // ---------- 模式 1：MP3 背景音乐（默认 ./assets/bgm.mp3，支持平滑淡入淡出与循环）----------
    if (src) {
      var el = new Audio(src);
      el.loop = true;
      el.preload = 'none';
      el.volume = 0;
      var fadeRaf = 0;
      function fadeTo(target, cb) {
        cancelAnimationFrame(fadeRaf);
        var start = el.volume, t0 = performance.now(), dur = 500;
        function tick(now) {
          var p = Math.min(1, (now - t0) / dur);
          el.volume = Math.max(0, Math.min(1, start + (target - start) * p));
          if (p < 1) fadeRaf = requestAnimationFrame(tick);
          else if (cb) cb();
        }
        fadeRaf = requestAnimationFrame(tick);
      }
      return {
        isPlaying: function () { return playing; },
        setPlaying: function (on) {
          on = !!on;
          if (on === playing) return playing;
          playing = on;
          if (on) {
            var p = el.play();
            if (p && p.then) {
              p.then(function () { if (playing) fadeTo(0.72); }).catch(function () { playing = false; });
            } else {
              fadeTo(0.72);
            }
          } else {
            fadeTo(0, function () { if (!playing) el.pause(); });
          }
          return playing;
        },
        toggle: function () { return this.setPlaying(!playing); }
      };
    }

    // ---------- 模式 2：内置零依赖 Web Audio 暖冬八音盒 + 80s 合成器铺底 ----------
    var ctx = null, master = null, bus = null, delayL = null, delayR = null;
    var timer = 0, stepIdx = 0, nextTime = 0;

    function initCtx() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);

      // 主总线 + 立体声回声延迟（营造梦幻冬夜空间感）
      bus = ctx.createGain();
      bus.gain.value = 0.85;
      bus.connect(master);

      delayL = ctx.createDelay(1.0);
      delayR = ctx.createDelay(1.0);
      delayL.delayTime.value = STEP * 1.5;
      delayR.delayTime.value = STEP * 2.0;
      var fbL = ctx.createGain(), fbR = ctx.createGain();
      fbL.gain.value = 0.28; fbR.gain.value = 0.25;
      var dFilter = ctx.createBiquadFilter();
      dFilter.type = 'lowpass'; dFilter.frequency.value = 2200;
      var wet = ctx.createGain(); wet.gain.value = 0.32;

      bus.connect(dFilter);
      dFilter.connect(delayL);
      delayL.connect(fbL); fbL.connect(delayR);
      delayR.connect(fbR); fbR.connect(delayL);
      delayL.connect(wet); delayR.connect(wet);
      wet.connect(master);
      return true;
    }

    function playBell(midi, time, dur, vol) {
      var f = midiToFreq(midi);
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      var g = ctx.createGain();
      o1.type = 'sine'; o1.frequency.setValueAtTime(f, time);
      o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 2.0, time);
      var g2 = ctx.createGain(); g2.gain.value = 0.16;
      o1.connect(g); o2.connect(g2); g2.connect(g);
      g.connect(bus);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      o1.start(time); o2.start(time);
      o1.stop(time + dur + 0.03); o2.stop(time + dur + 0.03);
    }

    function playPad(chord, time, dur) {
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(980, time);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.085, time + 0.45);
      g.gain.setValueAtTime(0.075, time + dur - 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      flt.connect(g); g.connect(master);
      for (var i = 0; i < chord.length; i++) {
        var o = ctx.createOscillator();
        o.type = i % 2 === 0 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(midiToFreq(chord[i]), time);
        o.detune.setValueAtTime((i - 1.5) * 4.5, time);
        o.connect(flt);
        o.start(time); o.stop(time + dur + 0.05);
      }
    }

    function playBass(midi, time, dur) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(midiToFreq(midi), time);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.11, time + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      o.connect(g); g.connect(master);
      o.start(time); o.stop(time + dur + 0.04);
    }

    function scheduleStep(idx, time) {
      var bar = Math.floor((idx % 32) / 8);
      var beat = idx % 8;
      if (beat === 0) playPad(CHORDS[bar], time, STEP * 8.2);
      if (beat === 0 || beat === 3 || beat === 6) playBass(BASS[bar], time, STEP * 2.2);
      var mel = MELODY[idx % MELODY.length];
      if (mel > 0) playBell(mel, time, STEP * 4.4, 0.16);
      var arp = ARP[idx % ARP.length];
      if (arp > 0 && beat % 2 === 1) playBell(arp + 12, time, STEP * 2.1, 0.045);
    }

    function scheduler() {
      if (!playing || !ctx) return;
      while (nextTime < ctx.currentTime + 0.18) {
        scheduleStep(stepIdx++, nextTime);
        nextTime += STEP;
      }
    }

    return {
      isPlaying: function () { return playing; },
      setPlaying: function (on) {
        on = !!on;
        if (on === playing) return playing;
        if (on) {
          if (!initCtx()) return false;
          playing = true;
          if (ctx.state === 'suspended') ctx.resume();
          var now = ctx.currentTime;
          master.gain.cancelScheduledValues(now);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
          master.gain.linearRampToValueAtTime(0.45, now + 0.6);
          nextTime = now + 0.05;
          scheduler();
          timer = setInterval(scheduler, 60);
        } else {
          playing = false;
          clearInterval(timer);
          if (ctx && master) {
            var t = ctx.currentTime;
            master.gain.cancelScheduledValues(t);
            master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
            master.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
          }
        }
        return playing;
      },
      toggle: function () { return this.setPlaying(!playing); }
    };
  }

  NA.createAudio = createAudio;
})();
