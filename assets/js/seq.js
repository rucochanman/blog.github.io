/*
  seq.js — 文章を時間軸のマス目に並べて「再生」する

  書き方（記事の Markdown にそのまま HTML で書く）:

    <div class="seq" data-bpm="120">ゆきて_かえりし_物語</div>

    <div class="seq" data-div="1">
      <div>ドン_タン_</div>          ← 子要素ごとに 1 トラック（同じクロックで同時に進む）
      <div>[大河]ドラマ</div>
    </div>

    <div class="seq">ふる{雨|ame}の_おと</div>   ← 「雨」のマスで assets/seq/ame.png のコマ送りを再生

  記号:
    1 文字        = 1 ステップ（空白・改行は無視）
    _             = 休符（何も出ないが、1 ステップぶん時間は進む）
    [ ... ]       = 括弧の中をまとめて 1 ステップ
    {文字|名前}    = 手描きのコマ送り。画像が無いとき・読み上げでは「文字」が使われる
    {文字|名前*8}  = コマ送りを 8 ステップかけて再生（省略時は data-anim-steps）
    {|名前}        = 文字なしでコマ送りだけ
    ~             = 直前のマスを 1 ステップぶん のばす（か~~ = 「か」が 3 ステップ続く。マスの幅も広がる）
    |             = 区切り。data-order と組み合わせて、書いた順と違う順で再生する

  再生の順番を変える:
    <div class="seq" data-order="2 1 3">終わりと|始まりと|を</div>
      → 並びは「終わりと始まりとを」のまま、「始まりと」「終わりと」「を」の順に光る
    区切り | が無いときは 1 マスずつ数える。同じ番号を何度書いてもよい
      <div class="seq" data-order="1 2 3 2 3">すいす</div>   → す・い・す・い・す
    複数トラックのときは、行（子要素）ごとに data-order を書く

  複数トラックの進み方（3 通り）:
    何も書かない          全トラックが同じ速さで進み、それぞれ自分の長さで回る。
                          長さが違えば周回ごとにずれていく（ポリメーター）
    data-poly="true"      全トラックが同じ時間で一周する。3 文字の行と 4 文字の行なら
                          頭だけが揃う（ポリリズム）。マスの幅も時間に合わせて変わる
    トラックに data-div    その行だけ 1 拍の割り方を変える（例：3 = 3 連符）
      <div class="seq"><div data-div="3">はやくはやく</div><div>ゆっくり</div></div>

  コマ画像:
    1 枚の PNG に、正方形のコマを左から右へ横一列に並べたもの（seq-prototype/strip.html で作れる）。
    コマ数は「横幅 ÷ 高さ」で自動的に数える。
    置き場所は assets/seq/（名前.png）。拡張子付きの名前（drop.svg など）も書ける。

  data 属性（すべて省略可）:
    data-bpm="120"          テンポ（1 拍の速さ）
    data-div="2"            1 拍を何ステップに割るか（2 = 8 分音符刻み）
    data-beats="4"          何ステップごとを拍の頭とするか（マスに is-beat が付く。今は見た目には出さない）
    data-mode="trail"       trail = 過ぎたマスは残る / gate = 今のマスだけ光る
    data-loop="false"       くりかえしを最初から切っておく
    data-sound="true"       音を最初から鳴らす（既定は無音）
    data-poly="true"        全トラックを同じ時間で一周させる（ポリリズム）
    data-anim-steps="4"     コマ送り 1 回にかけるステップ数（テンポを変えると速さも変わる）
    data-sprite-scale="1.6" コマ画像をマスの高さの何倍で描くか（マスからはみ出してよい）
    data-sprites="..."      コマ画像の置き場所（既定は seq.js と同じ assets の下の seq/）
    data-order="2 1 3"      再生の順番（上の説明）
    data-autoplay="true"    画面に入ったら自動で始める（「動きを減らす」設定の読者には自動で始めない）
    data-controls="false"   操作部を出さない（マス目を押すと再生・停止）
    data-controls="play tempo"  出す操作だけを並べる（play = ▶、tempo = テンポ、loop = くりかえし、sound = 音）。
                            ▶ はいつも出る。省略時は全部
    data-idle="hide"        鳴っていないマスを見せない（既定は薄く見せる＝楽譜が最初からそこにある）。
                            trail では、鳴ったマスはくっきり残る
    data-fade="3"           再生が終わって（止めて）3 秒たったら、残った文字を静かに消す（trail のとき）
    data-sprite-rest="last" 止まっているときのコマ画像を最後のコマにする（既定は最初のコマ）。
                            最初のコマから動きが始まる絵（灯りがつく、など）で、再生前は消えた絵を見せたいとき
    data-flat="true"        のばしたマス（~）の幅を広げない
    data-rests="hide"       休符（_）の横棒を出さない。トラック（子要素）ごとにも書ける
                              <div data-rests="hide">[on]___[off]___</div>
    data-fit="true"         複数トラックが横にはみ出すとき、横スクロールにせず縮めて収める（スマホ向け）。
                            まず字を 0.8 倍まで小さくし、それでも入らなければマスを 1.5 字ぶんまで詰めて収める。
                            マスを詰めると長いラベルは隣にはみ出すので、ラベルが短い（on / off など）ときに使う
*/
(function () {
  'use strict';

  var REST = '_';
  var HOLD = '~';
  var BAR = '|';
  var EPS = 1e-9;

  // コマ画像の既定の置き場所：.../assets/js/seq.js → .../assets/seq/
  var SPRITE_BASE = (function () {
    var s = document.currentScript;
    return s && s.src ? s.src.replace(/js\/seq\.js(\?.*)?$/, 'seq/') : 'assets/seq/';
  })();

  /* ---------- 記法の解釈 ---------- */

  function parse(text) {
    var chars = Array.from(String(text).replace(/\s+/g, ''));
    var steps = [];
    var seg = 0; // 区切り | で数える、何番目のまとまりか
    function add(st) {
      st.hold = 1;  // 何ステップ続くか
      st.seg = seg;
      steps.push(st);
    }
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var j, body;
      if (ch === '[') {
        j = chars.indexOf(']', i + 1);
        if (j === -1) j = chars.length; // 閉じ忘れは最後までを 1 マスにする
        body = chars.slice(i + 1, j).join('');
        add(body ? { text: body, rest: false } : { text: '', rest: true });
        i = j;
      } else if (ch === '{') {
        j = chars.indexOf('}', i + 1);
        if (j === -1) j = chars.length;
        body = chars.slice(i + 1, j).join('');
        add(parseSprite(body));
        i = j;
      } else if (ch === REST) {
        add({ text: '', rest: true });
      } else if (ch === HOLD) {
        // 直前のマスをのばす（まとまりの先頭に書かれたら休符として数える）
        if (steps.length && steps[steps.length - 1].seg === seg) steps[steps.length - 1].hold++;
        else add({ text: '', rest: true });
      } else if (ch === BAR) {
        seg++;
      } else {
        add({ text: ch, rest: false });
      }
    }
    return steps;
  }

  // 再生の順番：マスの番号を、鳴らす順に並べたもの。order が無ければ書いた順
  function makePlan(steps, order) {
    var all = steps.map(function (_, i) { return i; });
    var nums = String(order || '').split(/[\s,]+/).filter(Boolean).map(Number);
    if (!nums.length) return all;
    var barred = steps.some(function (s) { return s.seg > 0; });
    var groups = [];
    steps.forEach(function (s, i) {
      var g = barred ? s.seg : i; // 区切りが無ければ 1 マスずつ
      (groups[g] = groups[g] || []).push(i);
    });
    var plan = [];
    nums.forEach(function (n) {
      if (groups[n - 1]) plan = plan.concat(groups[n - 1]);
    });
    return plan.length ? plan : all;
  }

  // 「文字|名前*長さ」
  function parseSprite(body) {
    var bar = body.indexOf('|');
    var text = bar >= 0 ? body.slice(0, bar) : body;
    var m = bar >= 0 ? body.slice(bar + 1).match(/^([\w.-]+)(?:\*(\d+(?:\.\d+)?))?$/) : null;
    if (!m) return text ? { text: text, rest: false } : { text: '', rest: true }; // 名前が無い・書き間違い → ふつうの文字
    return { text: text, rest: false, sprite: m[1], len: m[2] ? Number(m[2]) : null };
  }

  function readTracks(el) {
    if (el.children.length) {
      return Array.prototype.map.call(el.children, function (c) {
        return { text: c.textContent, div: Number(c.dataset.div) || 0, order: c.dataset.order,
                 rests: c.dataset.rests || el.dataset.rests };
      });
    }
    return [{ text: el.textContent, div: 0, order: el.dataset.order, rests: el.dataset.rests }];
  }

  /* ---------- コマ画像 ---------- */

  var sprites = {};

  function spriteUrl(base, name) {
    return base + name + (/\.\w+$/.test(name) ? '' : '.png');
  }

  function loadSprite(url) {
    if (sprites[url]) return sprites[url];
    var sp = { url: url, frames: 1, ready: false, waiting: [] };
    sprites[url] = sp;
    var img = new Image();
    img.onload = function () {
      sp.frames = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));
      sp.ready = true;
      sp.waiting.forEach(function (f) { f(sp); });
      sp.waiting = [];
    };
    img.onerror = function () {
      if (window.console) console.warn('seq: コマ画像が読めません ' + url);
    };
    img.src = url;
    return sp;
  }

  function whenReady(sp, f) {
    if (sp.ready) f(sp);
    else sp.waiting.push(f);
  }

  function setFrame(st, f) {
    if (!st.info || !st.info.ready) return;
    var n = st.info.frames;
    st.layer.style.backgroundPosition = (n > 1 ? (f / (n - 1)) * 100 : 0) + '% 0';
  }

  /* ---------- 音（出力先の 1 つ。文字の表示と同じ時計で鳴らす） ---------- */

  var ctx = null;
  var master = null;

  function audio() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    return ctx;
  }

  function wakeAudio() {
    var ac = audio();
    if (ac && ac.state !== 'running') ac.resume();
  }

  var SCALE = [0, 2, 4, 7, 9]; // ペンタトニック：どの文字が来ても濁らない

  function note(text, track, t, dur) {
    var deg = text.codePointAt(0) % 10; // 文字コードから音高を決める（同じ文字は同じ音）
    var semi = SCALE[deg % 5] + 12 * Math.floor(deg / 5) - 12 * track;
    var freq = 261.63 * Math.pow(2, semi / 12);
    var len = Math.min(dur * 0.9, 0.4);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = track % 2 ? 'square' : 'triangle';
    o.frequency.value = freq;
    var peak = track % 2 ? 0.12 : 0.3;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  /* ---------- 1 つのシーケンス ----------

    時間は「位置」で数える。位置 1 = 基準の 1 ステップ（テンポと data-div で決まる長さ）。
    各トラックのマスは「位置いくつで鳴るか」が決まっていて（timing）、
    ふつうは 1 マス = 位置 1、ポリリズムでは 1 マス = 位置 4/3 のようになる。
    位置 → 時刻の換算（timeOf）を 1 か所に持つので、途中でテンポを変えてもトラック同士はずれない。
  */

  var LOOKAHEAD = 0.12; // 秒。この先までを予約しておく
  var TICK = 25;        // ミリ秒。予約係が起きる間隔

  function Seq(el) {
    var self = this;
    var d = el.dataset;
    this.el = el;
    this.bpm = clamp(Number(d.bpm) || 120, 30, 300);
    this.div = Math.max(1, Number(d.div) || 2);
    this.beats = Math.max(1, Number(d.beats) || 4);
    this.mode = d.mode === 'gate' ? 'gate' : 'trail';
    this.loop = d.loop !== 'false';
    this.sound = d.sound === 'true';
    this.poly = d.poly === 'true';
    this.animSteps = Math.max(0.25, Number(d.animSteps) || 4);
    this.spriteBase = d.sprites || SPRITE_BASE;
    this.flat = d.flat === 'true';
    this.autoplay = d.autoplay === 'true';
    this.restLast = d.spriteRest === 'last';
    this.hide = d.idle === 'hide';
    this.fade = Math.max(0, Number(d.fade) || 0);
    this.fitWidth = d.fit === 'true';
    // 操作部：bare = 出さない（マス目を押して再生・停止）、parts = 出す操作
    var ALL = ['play', 'tempo', 'loop', 'sound'];
    this.bare = d.controls === 'false';
    this.parts = this.bare ? [] : !d.controls ? ALL : ['play'].concat(String(d.controls).split(/[\s,]+/).filter(function (p) {
      return p !== 'play' && ALL.indexOf(p) >= 0;
    }));
    if (this.autoplay && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // 動きを減らす設定の読者には勝手に始めない。自分で始められるよう ▶ は必ず出す
      this.autoplay = false;
      if (this.bare) {
        this.bare = false;
        this.parts = ['play'];
      }
    }

    var raw = readTracks(el)
      .map(function (t) { return { steps: parse(t.text), div: t.div, order: t.order, rests: t.rests }; })
      .filter(function (t) { return t.steps.length; });
    if (!raw.length) return;
    this.tracks = raw.map(function (t) { return t.steps; });
    this.noRestMarks = raw.map(function (t) { return t.rests === 'hide'; });
    // 再生の順番（マスの番号の列）と、その順で数えた各マスの始まり（ステップ数の累計。最後の値が一周の長さ）
    this.plans = raw.map(function (t) { return makePlan(t.steps, t.order); });
    this.offs = this.plans.map(function (plan, ti) {
      var off = [0];
      plan.forEach(function (i) { off.push(off[off.length - 1] + self.tracks[ti][i].hold); });
      return off;
    });
    var total = this.offs.map(function (off) { return off[off.length - 1]; });
    var longest = Math.max.apply(null, total);

    // 各トラックの 1 ステップの長さ = num / den（基準ステップ何個ぶんか）
    this.timing = raw.map(function (t, ti) {
      if (self.poly) return { num: longest, den: total[ti] };  // 全トラックが同じ時間で一周
      if (t.div > 0) return { num: self.div, den: t.div };     // この行だけ割り方を変える
      return { num: 1, den: 1 };
    });
    // 一周の長さ：いちばん長くかかるトラックに合わせる
    var laps = this.plans.map(function (plan, ti) { return self.posOf(ti, plan.length); });
    this.cycle = Math.max.apply(null, laps);
    // 横スクロールで追いかけるトラック（いちばん長くかかる行）
    this.followTrack = laps.indexOf(this.cycle);

    this.playing = false;
    this.anims = [];
    this.draw = this.draw.bind(this);
    this.render();
    if (this.autoplay) this.watch();
  }

  // トラック ti で k 番目（周回をまたぐ通し番号）に鳴るマスの位置
  Seq.prototype.posOf = function (ti, k) {
    var t = this.timing[ti];
    var off = this.offs[ti];
    var n = off.length - 1;
    var lap = Math.floor(k / n);
    return (lap * off[n] + off[k - lap * n]) * t.num / t.den;
  };

  // 画面に入ったら自動で始める（最初の 1 回だけ）。
  // 自動で始まるブロックが続けて並んでいるときは、前のブロック（1 回きりのもの）が終わるのを待って、上から順に始める
  var autos = [];

  Seq.prototype.watch = function () {
    if (!('IntersectionObserver' in window)) return;
    var self = this;
    var timer = null;
    var io;
    this.auto = 'idle'; // idle = 画面の外 / armed = 画面に入って出番待ち / done = 済み
    autos.push(this);
    function done() {
      self.auto = 'done';
      io.disconnect();
    }
    function attempt() {
      if (self.auto !== 'armed') return;
      if (self.playing) { done(); return; } // 読者が先に押していた
      var waiting = autos.slice(0, autos.indexOf(self)).some(function (o) {
        return o.auto === 'armed' || (o.playing && !o.loop);
      });
      if (waiting) { timer = setTimeout(attempt, 200); return; }
      done();
      self.start();
    }
    io = new IntersectionObserver(function (entries) {
      var e = entries[entries.length - 1];
      if (e.isIntersecting && e.intersectionRatio >= 0.6) {
        if (self.auto === 'idle') {
          self.auto = 'armed';
          timer = setTimeout(attempt, 400);
        }
      } else if (self.auto === 'armed') {
        self.auto = 'idle';
        clearTimeout(timer);
      }
    }, { threshold: [0, 0.6, 1] });
    io.observe(this.grid);
  };

  Seq.prototype.render = function () {
    var self = this;
    var el = this.el;
    var multi = this.tracks.length > 1;
    var widest = 1;
    this.tracks.forEach(function (t) {
      t.forEach(function (s) { widest = Math.max(widest, Array.from(s.text).length); });
    });

    el.textContent = '';
    el.classList.add('seq--ready', 'seq--' + this.mode);
    if (this.hide) el.classList.add('seq--hide');
    if (multi) el.classList.add('seq--multi');
    var hasSprites = this.tracks.some(function (t) { return t.some(function (s) { return !!s.sprite; }); });
    if (hasSprites) el.classList.add('seq--has-sprites');
    // マスの幅 = 時間の長さ。まとめたマスがあれば一番広いマスに揃える
    this.widest = widest;
    el.style.setProperty('--seq-cell', widest);
    if (el.dataset.spriteScale) el.style.setProperty('--seq-sprite-scale', Number(el.dataset.spriteScale));

    // 読み上げ用：記号を除いた本文
    var sr = h('p', 'seq__sr');
    sr.textContent = this.tracks.map(function (t) {
      return t.map(function (s) { return s.text; }).join('');
    }).join(' / ');
    el.appendChild(sr);

    this.grid = h('div', 'seq__tracks');
    this.grid.setAttribute('aria-hidden', 'true');
    this.cells = this.tracks.map(function (steps, ti) {
      var row = h('div', 'seq__track' + (self.noRestMarks[ti] ? ' seq__track--no-rests' : ''));
      var tm = self.timing[ti];
      // 速さの違う行は、マスの幅も時間に比例させる（縦に揃う＝同時に鳴る）
      if (tm.num !== tm.den) row.style.setProperty('--seq-ratio', tm.num / tm.den);
      var plan = self.plans[ti];
      var cells = steps.map(function (s, i) {
        // 拍の頭かどうかは、そのマスが（最初に）鳴る位置で決める
        var j = plan.indexOf(i);
        var beat = j < 0 ? 0.5 : self.posOf(ti, j) / self.beats;
        var onBeat = Math.abs(beat - Math.round(beat)) < 1e-6;
        var c = h('span', 'seq__step' + (s.rest ? ' is-rest' : '') + (onBeat ? ' is-beat' : ''));
        if (s.hold > 1 && !self.flat) {
          // のばしたマス：幅 = 時間の長さ
          c.classList.add('is-hold');
          c.style.setProperty('--seq-hold', s.hold);
        }
        if (s.sprite) self.makeSprite(c, s);
        else c.textContent = s.text;
        row.appendChild(c);
        return c;
      });
      self.grid.appendChild(row);
      return cells;
    });
    el.appendChild(this.grid);

    // 操作部
    var ui = h('div', 'seq__controls');

    this.btn = h('button', 'seq__play');
    this.btn.type = 'button';
    this.btn.addEventListener('click', function () { self.playing ? self.stop() : self.start(); });
    ui.appendChild(this.btn);

    if (this.bare) {
      // 操作部なし：マス目を押すと再生・停止。ボタンはキーボードと読み上げのために残し、ふだんは隠す
      el.classList.add('seq--bare');
      ui.classList.add('seq__controls--hidden');
      this.grid.addEventListener('click', function () { self.playing ? self.stop() : self.start(); });
    }
    var has = function (p) { return self.parts.indexOf(p) >= 0; };

    var tempo = h('label', 'seq__tempo');
    var range = h('input');
    range.type = 'range';
    range.min = 30;
    range.max = 300;
    range.value = this.bpm;
    var out = h('output');
    out.textContent = this.bpm;
    range.addEventListener('input', function () {
      self.setBpm(Number(range.value));
      out.textContent = self.bpm;
    });
    tempo.appendChild(document.createTextNode('テンポ'));
    tempo.appendChild(range);
    tempo.appendChild(out);
    if (has('tempo')) ui.appendChild(tempo);

    if (has('loop')) ui.appendChild(toggle('くりかえし', this.loop, function (on) { self.setLoop(on); }));
    if (has('sound')) {
      ui.appendChild(toggle('音', this.sound, function (on) {
        self.sound = on;
        if (on) wakeAudio(); // 再生中に音を入れた場合も、このクリックで音声を起こす
      }));
    }

    el.appendChild(ui);
    this.updateButton();

    if (this.fitWidth && multi) {
      var pending = false;
      window.addEventListener('resize', function () { // 画面の回転・ウィンドウの幅の変更
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; self.fitToWidth(); });
      });
      this.fitToWidth();
    }
  };

  // data-fit：マス目が横にはみ出すとき、横スクロールにせず縮めて収める。
  // マスの幅も余白も em で決まっているので、字の大きさを s 倍すると全体の幅もちょうど s 倍になる
  Seq.prototype.fitToWidth = function () {
    var self = this;
    var g = this.grid;
    g.style.fontSize = '';
    g.style.removeProperty('--seq-cell');
    // マス目全体の幅（いちばん右のマスの右端 ＋ 右の余白）。scrollWidth は右の余白の数え方がブラウザで違うので使わない
    function need() {
      var right = 0;
      self.cells.forEach(function (cs) {
        var c = cs[cs.length - 1];
        right = Math.max(right, c.offsetLeft + c.offsetWidth);
      });
      return right + parseFloat(getComputedStyle(g).paddingRight);
    }
    var have = g.clientWidth;
    var s = have / need();
    if (s >= 1) return;
    if (s < 0.8) {
      // 字を小さくするだけでは読みにくくなる：先にマスを 1.5 字ぶんまで詰める
      g.style.setProperty('--seq-cell', Math.min(this.widest, 1.5));
      s = Math.min(1, have / need());
    }
    if (s < 1) g.style.fontSize = Math.max(0.5, Math.floor(s * 1000) / 1000) + 'em';
    g.scrollLeft = 0;
  };

  // コマ送りのマス：文字（画像が来るまでの代わり）と、コマ画像の層を重ねる
  Seq.prototype.makeSprite = function (cell, st) {
    cell.classList.add('has-sprite');
    var ch = h('span', 'seq__char');
    ch.textContent = st.text;
    var layer = h('span', 'seq__sprite');
    cell.appendChild(ch);
    cell.appendChild(layer);
    st.layer = layer;
    st.info = loadSprite(spriteUrl(this.spriteBase, st.sprite));
    st.restLast = this.restLast;
    whenReady(st.info, function (info) {
      layer.style.backgroundImage = 'url("' + info.url + '")';
      layer.style.backgroundSize = (info.frames * 100) + '% 100%';
      cell.classList.add('sprite-ready');
      setFrame(st, restFrame(st));
    });
  };

  // 止まっているときに見せるコマ
  function restFrame(st) {
    return st.restLast && st.info && st.info.ready ? st.info.frames - 1 : 0;
  }

  /* ---------- 時計 ---------- */

  // 基準の 1 ステップの秒数
  Seq.prototype.stepDur = function () {
    return 60 / this.bpm / this.div;
  };

  // トラック ti の 1 マスの秒数
  Seq.prototype.cellDur = function (ti) {
    return this.stepDur() * this.timing[ti].num / this.timing[ti].den;
  };

  Seq.prototype.timeOf = function (pos) {
    return this.timeAnchor + (pos - this.posAnchor) * this.stepDur();
  };

  Seq.prototype.posAt = function (time) {
    return this.posAnchor + (time - this.timeAnchor) / this.stepDur();
  };

  // テンポを変える：今の位置を基点に取り直してから速さを変える（トラック同士の関係は保たれる）
  Seq.prototype.setBpm = function (bpm) {
    if (!this.playing) {
      this.bpm = bpm;
      return;
    }
    var now = this.clock();
    this.posAnchor = this.posAt(now);
    this.timeAnchor = now;
    this.bpm = bpm;
    // 予約済みでまだ表示していないマスも、新しい速さの時刻に直す（順番が入れ替わらないように）
    var self = this;
    this.queue.forEach(function (ev) { ev.time = self.timeOf(ev.pos); });
  };

  Seq.prototype.setLoop = function (on) {
    this.loop = on;
    if (!this.playing) return;
    if (on) {
      this.endPos = null;
      this.endTime = null;
      if (!this.wrap) {
        this.wrap = true;
        // 1 回きりで先に終わっていた短いトラックを、今の位置まで早送りして合流させる
        for (var ti = 0; ti < this.tracks.length; ti++) {
          while (this.posOf(ti, this.next[ti]) < this.front - EPS) this.next[ti]++;
        }
      }
    } else {
      // 今の周回の終わりで止める
      this.endPos = Math.max(1, Math.ceil((this.front - EPS) / this.cycle)) * this.cycle;
    }
  };

  Seq.prototype.start = function () {
    if (this.sound) wakeAudio(); // クリック中に起こさないと Safari / iOS で鳴らない
    // 表示の時計はふつうの時計。音声の時計は、音声が止められていると 0 のまま進まないので使わない
    this.clock = function () { return performance.now() / 1000; };
    clearTimeout(this.fadeTimer);
    this.el.classList.remove('seq--clearing');
    this.reset();
    this.playing = true;
    this.wrap = this.loop;
    this.endPos = this.loop ? null : this.cycle;
    this.endTime = null;
    this.posAnchor = 0;
    this.timeAnchor = this.clock() + 0.06;
    this.front = 0;                                           // ここまで予約済み（位置）
    this.next = this.tracks.map(function () { return 0; });   // 各トラックの次に予約するマス（通し番号）
    this.cur = this.tracks.map(function () { return -1; });   // 各トラックで今光っているマス
    this.queue = [];
    this.timer = setInterval(this.schedule.bind(this), TICK);
    this.schedule();
    this.raf = requestAnimationFrame(this.draw);
    this.updateButton();
  };

  Seq.prototype.stop = function () {
    this.playing = false;
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    this.queue = [];
    var trail = this.mode === 'trail';
    this.anims.forEach(function (a) { finishAnim(a, trail); });
    this.anims = [];
    this.cells.forEach(function (cells) {
      cells.forEach(function (c) {
        if (c.classList.contains('is-now')) {
          c.classList.remove('is-now');
          if (trail) c.classList.add('is-past');
        }
      });
    });
    this.updateButton();
    // 残った文字を、しばらくしてから静かに消す
    if (this.fade && trail) {
      var self = this;
      clearTimeout(this.fadeTimer);
      this.fadeTimer = setTimeout(function () {
        self.el.classList.add('seq--clearing');
        self.reset();
        self.fadeTimer = setTimeout(function () { self.el.classList.remove('seq--clearing'); }, 1500);
      }, this.fade * 1000);
    }
  };

  Seq.prototype.reset = function () {
    var self = this;
    this.anims = [];
    this.cells.forEach(function (cells, ti) {
      cells.forEach(function (c, i) {
        c.classList.remove('is-now', 'is-past', 'is-playing');
        var st = self.tracks[ti][i];
        if (st.sprite) setFrame(st, restFrame(st));
      });
    });
    this.grid.scrollLeft = 0;
  };

  // 予約係：少し先までのマスを「何秒に、どのトラックの何番」と決めておく（音はここで予約）
  Seq.prototype.schedule = function () {
    if (this.endTime !== null) return;
    var now = this.clock();
    var limit = this.posAt(now + LOOKAHEAD);
    var ending = this.endPos !== null && limit >= this.endPos - EPS;
    if (ending) limit = this.endPos;
    var audible = this.sound && ctx && ctx.state === 'running';

    for (var ti = 0; ti < this.tracks.length; ti++) {
      var steps = this.tracks[ti];
      var plan = this.plans[ti];
      var n = plan.length;
      for (;;) {
        var k = this.next[ti];
        if (!this.wrap && k > n) break;
        var pos = this.posOf(ti, k);
        if (pos >= limit - EPS) break;
        var time = this.timeOf(pos);
        // j = この周回の何番目か、i = どのマスか。1 回きりのとき、最後のマスの次は「消す」だけの合図（i = -1）
        var j = k % n;
        var i = !this.wrap && k === n ? -1 : plan[j];
        this.queue.push({ ti: ti, k: k, j: j, i: i, pos: pos, time: time });
        if (audible && i >= 0) {
          var s = steps[i];
          // 表示の時刻を音声の時計に換算して予約する
          var at = ctx.currentTime + (time - now);
          if (!s.rest && (s.text || s.sprite) && at >= ctx.currentTime) note(s.text || s.sprite, ti, at, this.cellDur(ti) * s.hold);
        }
        this.next[ti]++;
      }
    }
    this.queue.sort(function (a, b) { return a.time - b.time; });
    // タブが裏にある間は描画係が止まり、予約だけがたまっていく。古いものは捨てる（戻ったとき次の周回で元に戻る）
    if (this.queue.length > 256) this.queue.splice(0, this.queue.length - 256);
    this.front = limit;
    if (ending) this.endTime = this.timeOf(this.endPos);
  };

  // 描画係：予約された時刻を過ぎたマスを画面に反映し、コマ送りを進める
  Seq.prototype.draw = function () {
    var now = this.clock();
    while (this.queue.length && this.queue[0].time <= now) this.show(this.queue.shift());
    this.animate(now);
    if (this.endTime !== null && !this.queue.length && now >= this.endTime && !this.anims.length) {
      this.stop();
      return;
    }
    this.raf = requestAnimationFrame(this.draw);
  };

  Seq.prototype.show = function (ev) {
    var trail = this.mode === 'trail';
    var cells = this.cells[ev.ti];
    var steps = this.tracks[ev.ti];
    var prev = this.cur[ev.ti];
    if (prev >= 0) {
      cells[prev].classList.remove('is-now');
      if (trail) cells[prev].classList.add('is-past');
    }
    this.cur[ev.ti] = ev.i;
    if (ev.i < 0) return;
    if (ev.j === 0 && ev.k > 0 && trail) {
      // 周回の頭：前の周の跡を消してから書き直す（まだ動いているコマ送りはそのまま）
      cells.forEach(function (c, j) {
        if (c.classList.contains('is-playing')) return;
        c.classList.remove('is-past');
        if (steps[j].sprite) setFrame(steps[j], restFrame(steps[j]));
      });
    }
    cells[ev.i].classList.add('is-now');
    if (steps[ev.i].sprite) this.trigger(cells[ev.i], steps[ev.i], ev.pos, ev.ti);
    if (ev.ti === this.followTrack) this.follow(cells[ev.i]);
  };

  // コマ送りを始める。長さはマスの数で決まるので、テンポに合わせて速さが変わる。
  // 秒ではなく「位置」で数えるので、再生中にテンポを変えても、コマ送りは次の周回とちょうどつながる
  Seq.prototype.trigger = function (cell, st, pos, ti) {
    this.anims = this.anims.filter(function (a) { return a.cell !== cell; });
    cell.classList.add('is-playing');
    setFrame(st, 0);
    var t = this.timing[ti];
    this.anims.push({ cell: cell, st: st, start: pos, len: (st.len || this.animSteps) * t.num / t.den });
  };

  Seq.prototype.animate = function (now) {
    var trail = this.mode === 'trail';
    var pos = this.posAt(now);
    this.anims = this.anims.filter(function (a) {
      var p = (pos - a.start) / a.len;
      if (p >= 1) {
        finishAnim(a, trail);
        return false;
      }
      if (a.st.info.ready) setFrame(a.st, Math.floor(p * a.st.info.frames));
      return true;
    });
  };

  // コマ送りの終わり：trail は最後のコマを残し、gate は最初のコマに戻す
  function finishAnim(a, trail) {
    a.cell.classList.remove('is-playing');
    if (a.st.info.ready) setFrame(a.st, trail ? a.st.info.frames - 1 : restFrame(a.st));
  }

  // 複数トラック（横スクロール）のとき、再生位置が見えるように追いかける
  Seq.prototype.follow = function (c) {
    var g = this.grid;
    if (g.scrollWidth <= g.clientWidth) return;
    var left = c.offsetLeft; // .seq__tracks は position: relative なので、そこからの距離
    if (left < g.scrollLeft || left + c.offsetWidth > g.scrollLeft + g.clientWidth) {
      g.scrollLeft = left - g.clientWidth / 3;
    }
  };

  Seq.prototype.updateButton = function () {
    this.btn.textContent = this.playing ? '■' : '▶';
    this.btn.setAttribute('aria-label', this.playing ? '停止' : '再生');
    this.el.classList.toggle('is-running', this.playing);
  };

  /* ---------- 小道具 ---------- */

  function h(tag, cls) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    return e;
  }

  function toggle(label, on, cb) {
    var l = h('label', 'seq__toggle');
    var box = h('input');
    box.type = 'checkbox';
    box.checked = on;
    box.addEventListener('change', function () { cb(box.checked); });
    l.appendChild(box);
    l.appendChild(document.createTextNode(label));
    return l;
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function init(root) {
    var list = (root || document).querySelectorAll('.seq:not(.seq--ready)');
    Array.prototype.forEach.call(list, function (el) { new Seq(el); });
  }

  window.Seq = { init: init, parse: parse, makePlan: makePlan };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(); });
  } else {
    init();
  }
})();
