/*
 * Codec SSTV autonome (MIT) pour IC-7300 CAT Control Desk.
 * Paramètres de modes issus des spécifications publiques N7CXI / SSTV.
 * Aucun code du portage PiRO/slowrx (AGPL) n'est copié ici.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SstvCodec = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const MODES = {
    M1: { name: 'Martin M1', sync: 0.004862, porch: 0.000572, septr: 0.000572, pixel: 0.0004576, line: 0.446446, width: 320, lines: 256, color: 'GBR' },
    M2: { name: 'Martin M2', sync: 0.004862, porch: 0.000572, septr: 0.000572, pixel: 0.0002288, line: 0.2267986, width: 320, lines: 256, color: 'GBR' },
    S1: { name: 'Scottie S1', sync: 0.009, porch: 0.0015, septr: 0.0015, pixel: 0.000432, line: 0.42822, width: 320, lines: 256, color: 'GBR' },
    S2: { name: 'Scottie S2', sync: 0.009, porch: 0.0015, septr: 0.0015, pixel: 0.0002752, line: 0.277692, width: 320, lines: 256, color: 'GBR' },
    SDX: { name: 'Scottie DX', sync: 0.009, porch: 0.0015, septr: 0.0015, pixel: 0.00108, line: 1.0503, width: 320, lines: 256, color: 'GBR' },
    R36: { name: 'Robot 36', sync: 0.009, porch: 0.003, septr: 0.006, pixel: 0.0001375, line: 0.150, width: 320, lines: 240, color: 'YUV' },
    R72: { name: 'Robot 72', sync: 0.009, porch: 0.003, septr: 0.006, pixel: 0.000215625, line: 0.300, width: 320, lines: 240, color: 'YUV' },
    PD90: { name: 'PD-90', sync: 0.020, porch: 0.00208, septr: 0, pixel: 0.000532, line: 0.70304, width: 320, lines: 256, color: 'YUV' },
    PD120: { name: 'PD-120', sync: 0.020, porch: 0.00208, septr: 0, pixel: 0.00019, line: 0.50848, width: 640, lines: 496, color: 'YUV' },
    PD180: { name: 'PD-180', sync: 0.020, porch: 0.00208, septr: 0, pixel: 0.000286, line: 0.75424, width: 640, lines: 496, color: 'YUV' },
  };
  const VIS_CODES = {
    0x2c: 'M1', 0x28: 'M2', 0x3c: 'S1', 0x38: 'S2', 0x4c: 'SDX',
    0x08: 'R36', 0x0c: 'R72', 0x63: 'PD90', 0x5f: 'PD120', 0x60: 'PD180',
  };
  const VIS_OF = Object.fromEntries(Object.entries(VIS_CODES).map(([c, id]) => [id, Number(c)]));
  const F_SYNC = 1200, F_BLACK = 1500, F_WHITE = 2300, F_LEADER = 1900;
  const F_ONE = 1100, F_ZERO = 1300;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const clip255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const lumToFreq = (v) => F_BLACK + ((F_WHITE - F_BLACK) * v) / 255;
  const freqToLum = (f) => clip255(((f - F_BLACK) * 255) / (F_WHITE - F_BLACK));
  const isPd = (id) => id.startsWith('PD');
  const isScottie = (id) => id === 'S1' || id === 'S2' || id === 'SDX';
  const isRobot = (id) => id === 'R36' || id === 'R72';

  function channelLayout(id) {
    const m = MODES[id];
    const start = [0, 0, 0, 0], len = [0, 0, 0, 0];
    if (isRobot(id)) {
      len[0] = m.pixel * m.width * 2;
      len[1] = len[2] = m.pixel * m.width;
      start[0] = m.sync + m.porch;
      start[1] = start[0] + len[0] + m.septr;
      start[2] = start[1];
    } else if (isScottie(id)) {
      len[0] = len[1] = len[2] = m.pixel * m.width;
      start[0] = m.septr;
      start[1] = start[0] + len[0] + m.septr;
      start[2] = start[1] + len[1] + m.sync + m.porch;
    } else if (isPd(id)) {
      len[0] = len[1] = len[2] = len[3] = m.pixel * m.width;
      start[0] = m.sync + m.porch;
      start[1] = start[0] + len[0];
      start[2] = start[1] + len[1];
      start[3] = start[2] + len[2];
    } else {
      len[0] = len[1] = len[2] = m.pixel * m.width;
      start[0] = m.sync + m.porch;
      start[1] = start[0] + len[0] + m.septr;
      start[2] = start[1] + len[1] + m.septr;
    }
    return { start, len };
  }

  function rgbToYuv(r, g, b) {
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    return [clip255(y), clip255((r - y) / 1.4 + 127.5), clip255((b - y) / 1.78 + 127.5)];
  }

  function toRgb(color, c0, c1, c2) {
    if (color === 'RGB') return [c0, c1, c2];
    if (color === 'GBR') return [c2, c0, c1];
    if (color === 'YUV') return [
      clip255((100 * c0 + 140 * c1 - 17850) / 100),
      clip255((100 * c0 - 71 * c1 - 33 * c2 + 13260) / 100),
      clip255((100 * c0 + 178 * c2 - 22695) / 100),
    ];
    return [c0, c0, c0];
  }

  function visSegments(id) {
    const code = VIS_OF[id];
    if (code === undefined) throw new Error('Mode SSTV sans code VIS : ' + id);
    const segs = [[F_LEADER, 0.3], [F_SYNC, 0.01], [F_LEADER, 0.3], [F_SYNC, 0.03]];
    let ones = 0;
    for (let b = 0; b < 7; b++) {
      const bit = (code >> b) & 1;
      ones += bit;
      segs.push([bit ? F_ONE : F_ZERO, 0.03]);
    }
    segs.push([ones % 2 ? F_ONE : F_ZERO, 0.03]);
    segs.push([F_SYNC, 0.03]);
    return segs;
  }

  function planesFor(id, rgb, width, height) {
    const m = MODES[id];
    const W = m.width, H = m.lines;
    const planes = [new Float64Array(W * H), new Float64Array(W * H), new Float64Array(W * H)];
    for (let y = 0; y < H; y++) {
      const sy = Math.min(height - 1, Math.floor((y * height) / H));
      for (let x = 0; x < W; x++) {
        const sx = Math.min(width - 1, Math.floor((x * width) / W));
        const o = (sy * width + sx) * 3;
        const r = rgb[o], g = rgb[o + 1], b = rgb[o + 2];
        const i = y * W + x;
        if (m.color === 'YUV') {
          const [Y, V, U] = rgbToYuv(r, g, b);
          planes[0][i] = Y; planes[1][i] = V; planes[2][i] = U;
        } else if (m.color === 'GBR') {
          planes[0][i] = g; planes[1][i] = b; planes[2][i] = r;
        } else if (m.color === 'RGB') {
          planes[0][i] = r; planes[1][i] = g; planes[2][i] = b;
        } else planes[0][i] = 0.299 * r + 0.587 * g + 0.114 * b;
      }
    }
    return planes;
  }

  function encodeSstv(rgb, width, height, id, opts = {}) {
    const m = MODES[id];
    if (!m) throw new Error('Mode SSTV inconnu : ' + id);
    const sampleRate = Number(opts.sampleRate) || 12000;
    const amplitude = Number.isFinite(opts.amplitude) ? opts.amplitude : 0.45;
    const planes = planesFor(id, rgb, width, height);
    const { start, len } = channelLayout(id);
    const head = [...visSegments(id), ...(isScottie(id) ? [[F_SYNC, m.sync]] : [])];
    const headSec = head.reduce((s, [, d]) => s + d, 0);
    const periods = isPd(id) ? m.lines / 2 : m.lines;
    const totalSec = headSec + periods * m.line;
    const total = Math.ceil(totalSec * sampleRate);
    const out = new Float32Array(total);
    let phase = 0;
    let seg = 0;
    let segEnd = head.length ? head[0][1] : 0;
    const syncAt = isScottie(id) ? start[1] + len[1] : 0;
    const freqAt = (p, t) => {
      if (t >= syncAt && t < syncAt + m.sync) return F_SYNC;
      if (isPd(id)) {
        for (let c = 0; c < 4; c++) {
          if (t >= start[c] && t < start[c] + len[c]) {
            const x = Math.min(m.width - 1, Math.floor(((t - start[c]) / len[c]) * m.width));
            const y0 = 2 * p;
            if (c === 0) return lumToFreq(planes[0][y0 * m.width + x]);
            if (c === 3) return lumToFreq(planes[0][(y0 + 1) * m.width + x]);
            const pl = planes[c];
            return lumToFreq((pl[y0 * m.width + x] + pl[(y0 + 1) * m.width + x]) / 2);
          }
        }
        return F_BLACK;
      }
      if (isRobot(id)) {
        const y = p;
        if (t >= start[0] && t < start[0] + len[0]) {
          return lumToFreq(planes[0][y * m.width + Math.min(m.width - 1, Math.floor(((t - start[0]) / len[0]) * m.width))]);
        }
        const ch = y % 2 === 0 ? 1 : 2;
        if (t >= start[1] && t < start[1] + len[ch]) {
          return lumToFreq(planes[ch][y * m.width + Math.min(m.width - 1, Math.floor(((t - start[1]) / len[ch]) * m.width))]);
        }
        return t >= start[1] - 0.0015 && t < start[1] ? F_LEADER : F_BLACK;
      }
      for (let c = 0; c < 3; c++) {
        if (t >= start[c] && t < start[c] + len[c]) {
          return lumToFreq(planes[c][p * m.width + Math.min(m.width - 1, Math.floor(((t - start[c]) / len[c]) * m.width))]);
        }
      }
      return F_BLACK;
    };
    for (let n = 0; n < total; n++) {
      const t = n / sampleRate;
      let f;
      if (t < headSec) {
        while (t >= segEnd && seg < head.length - 1) segEnd += head[++seg][1];
        f = head[seg][0];
      } else {
        const tv = t - headSec;
        const p = Math.min(periods - 1, Math.floor(tv / m.line));
        f = freqAt(p, tv - p * m.line);
      }
      out[n] = Math.sin(phase) * amplitude;
      phase += (2 * Math.PI * f) / sampleRate;
      if (phase > Math.PI * 2) phase -= Math.PI * 2;
    }
    return { samples: out, sampleRate, mode: id, durationSec: total / sampleRate, width: m.width, height: m.lines };
  }

  /** Démodulation FM par transformée de Hilbert (phase instantanée). */
  class FmDemod {
    constructor(sampleRate = 48000) {
      this.sr = sampleRate;
      let N = Math.round(sampleRate * 0.0026) | 1;
      N = Math.max(31, Math.min(255, N));
      this.N = N;
      this.mid = (N - 1) / 2;
      this.buf = new Float64Array(N);
      this.pos = 0;
      this.h = new Float64Array(N);
      let sum = 0;
      for (let k = -this.mid; k <= this.mid; k++) {
        let v = 0;
        if (k !== 0 && Math.abs(k) % 2 === 1) v = 2 / (Math.PI * k);
        const win = 0.54 - 0.46 * Math.cos((2 * Math.PI * (k + this.mid)) / (N - 1));
        this.h[k + this.mid] = v * win;
        sum += Math.abs(v * win);
      }
      this.prev = 0;
      this.first = true;
      this.count = 0;
    }
    push(x) {
      this.buf[this.pos] = x;
      this.pos = (this.pos + 1) % this.N;
      this.count++;
      if (this.count < this.N) return null;
      let q = 0;
      for (let i = 0; i < this.N; i++) {
        q += this.buf[(this.pos + i) % this.N] * this.h[i];
      }
      const iSample = this.buf[(this.pos + this.mid) % this.N];
      const p = Math.atan2(-q, iSample);
      if (this.first) { this.prev = p; this.first = false; return null; }
      let d = p - this.prev;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.prev = p;
      return (d * this.sr) / (Math.PI * 2);
    }
  }

  class SstvDecoder {
    constructor(opts = {}) {
      this.sampleRate = Number(opts.sampleRate) || 48000;
      this.onImage = typeof opts.onImage === 'function' ? opts.onImage : () => {};
      this.onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : () => {};
      this.onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
      this.lineStartOffset = Number(opts.lineStartOffset) || 0;
      this.demod = new FmDemod(this.sampleRate);
      this.decimation = Math.max(1, Math.round(this.sampleRate / 12000));
      this.decCount = 0;
      this.freq = []; // 12 kHz
      this.block = 0;
      this.blockAcc = 0;
      this.blockCount = 0;
      this.state = 'leader1';
      this.leader = 0;
      this.visStart = -1;
      this.mode = null;
      this.videoStart = -1;
      this.image = null;
      this.done = false;
      this.blockFreq = [];
    }

    reset() {
      this.demod = new FmDemod(this.sampleRate);
      this.decCount = 0; this.freq = []; this.blockAcc = 0; this.blockCount = 0;
      this.state = 'leader1'; this.leader = 0; this.visStart = -1;
      this.mode = null; this.videoStart = -1; this.image = null; this.done = false;
      this.blockFreq = [];
    }

    pushSamples(samples) {
      if (this.done) return;
      for (let i = 0; i < samples.length; i++) {
        const f = this.demod.push(samples[i]);
        if (f === null) continue;
        this.decCount++;
        if (this.decCount % this.decimation !== 0) continue;
        const sf = Math.max(500, Math.min(3500, f));
        this.freq.push(sf);
        this.blockAcc += sf;
        this.blockCount++;
        if (this.blockCount >= 120) {
          const avg = this.blockAcc / this.blockCount;
          this.blockAcc = 0; this.blockCount = 0;
          this.blockFreq.push(avg);
          this._visBlock(this.blockFreq.length - 1, avg);
        }
      }
      if (this.mode && !this.done) this._tryDecode();
    }

    _near(f, target, tol) { return Math.abs(f - target) <= tol; }

    _visBlock(index, f) {
      if (this.mode) return;
      if (this.state === 'leader1') {
        if (this._near(f, F_LEADER, 300)) this.leader++;
        else this.leader = 0;
        if (this.leader >= 20) { this.state = 'break'; this.leader = 0; }
      } else if (this.state === 'break') {
        if (this._near(f, F_SYNC, 250)) { this.state = 'leader2'; this.leader = 0; }
        else if (!this._near(f, F_LEADER, 300)) { this.state = 'leader1'; this.leader = 0; }
      } else if (this.state === 'leader2') {
        if (this._near(f, F_LEADER, 300)) this.leader++;
        else if (this._near(f, F_SYNC, 250) && this.leader >= 20) {
          this.state = 'start';
          this.visStart = index * 0.01;
        } else if (!this._near(f, F_LEADER, 300)) { this.state = 'leader1'; this.leader = 0; }
      } else if (this.state === 'start') {
        // le premier bloc 1200 est le start bit ; les 8 bits suivants
        // commencent 30 ms après. Lecture sur les blocs centraux.
        const bitStart = Math.round(this.visStart / 0.01) + 3;
        if (index < bitStart + 24) return;
        const bits = [];
        for (let k = 0; k < 8; k++) {
          const bi = bitStart + k * 3 + 1;
          const bf = this.blockFreq[bi];
          if (bf === undefined) return;
          if (this._near(bf, F_ONE, 150)) bits.push(1);
          else if (this._near(bf, F_ZERO, 150)) bits.push(0);
          else { this._resetVis(); return; }
        }
        let code = 0;
        for (let k = 0; k < 7; k++) code |= bits[k] << k;
        let parity = bits.slice(0, 7).reduce((a, b) => a ^ b, 0);
        if (code === VIS_OF.M1) { /* noop */ }
        const id = VIS_CODES[code];
        if (parity === bits[7] && id) {
          this.mode = id;
          this.videoStart = this.visStart + 0.30;
          this.onStatus({ state: 'receiving', mode: id, name: MODES[id].name });
          this._findSync();
        } else {
          this._resetVis();
        }
      }
    }

    _resetVis() { this.state = 'leader1'; this.leader = 0; this.visStart = -1; }

    _findSync() {
      const m = MODES[this.mode];
      const startAt = Math.ceil(this.videoStart * 12000);
      let run = 0;
      for (let i = Math.max(0, startAt); i < this.freq.length; i++) {
        if (this._near(this.freq[i], F_SYNC, 180)) run++;
        else {
          if (run >= Math.max(3, Math.round(m.sync * 12000 * 0.45))) {
            const syncStart = (i - run) / 12000;
            let lineStart = syncStart;
            if (isScottie(this.mode)) {
              const { start, len } = channelLayout(this.mode);
              lineStart = syncStart - (start[1] + len[1]) + m.sync * 0.5;
            }
            lineStart += this.lineStartOffset;
            if (lineStart < this.videoStart - 0.005) continue;
            this.lineStart = lineStart;
            this.onStatus({ state: 'sync', mode: this.mode, start: lineStart });
            return;
          }
          run = 0;
        }
      }
    }

    _tryDecode() {
      if (!this.mode || this.lineStart === undefined) {
        this._findSync();
        return;
      }
      const m = MODES[this.mode];
      const periods = isPd(this.mode) ? m.lines / 2 : m.lines;
      const end = this.lineStart + periods * m.line;
      if (this.freq.length / 12000 < end - 0.01) {
        const prog = clamp((this.freq.length / 12000 - this.lineStart) / (periods * m.line), 0, 1);
        this.onProgress({ mode: this.mode, progress: prog });
        return;
      }
      this._decodeImage();
    }

    _freqAt(sec) {
      const i = Math.round(sec * 12000);
      if (i < 0 || i >= this.freq.length) return F_BLACK;
      return this.freq[i];
    }

    _decodeImage() {
      const id = this.mode, m = MODES[id];
      const W = m.width, H = m.lines;
      const rgb = new Uint8ClampedArray(W * H * 3);
      const { start, len } = channelLayout(id);
      const get = (base, p, t) => freqToLum(this._freqAt(base + p * m.line + t));
      const put = (x, y, r, g, b) => {
        const o = (y * W + x) * 3;
        rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b;
      };
      if (isPd(id)) {
        for (let p = 0; p < H / 2; p++) {
          for (let x = 0; x < W; x++) {
            const c = [];
            for (let ch = 0; ch < 4; ch++) c[ch] = get(this.lineStart, p, start[ch] + (x + 0.5) * m.pixel);
            const y0 = 2 * p, y1 = y0 + 1;
            const out0 = toRgb('YUV', c[0], (c[1] + c[1]) / 2, (c[2] + c[2]) / 2);
            const out1 = toRgb('YUV', c[3], c[1], c[2]);
            put(x, y0, ...out0); put(x, y1, ...out1);
          }
        }
      } else if (isRobot(id)) {
        // Robot envoie Y + une chrominance alternée par ligne. On stocke
        // les deux plans et on emprunte la chrominance manquante à la ligne
        // voisine, au lieu de la remplacer par du gris.
        const Yp = new Float64Array(W * H);
        const Vp = new Float64Array(W * H).fill(128);
        const Up = new Float64Array(W * H).fill(128);
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            Yp[y * W + x] = get(this.lineStart, y, start[0] + (x + 0.5) * (len[0] / W));
            const chroma = get(this.lineStart, y, start[1] + (x + 0.5) * (len[1] / W));
            if (y % 2 === 0) Vp[y * W + x] = chroma; else Up[y * W + x] = chroma;
          }
        }
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const i = y * W + x;
            const v = y % 2 === 0 ? Vp[i] : Vp[Math.max(0, (y - 1) * W + x)];
            const u = y % 2 === 0
              ? Up[Math.min(H - 1, (y + 1) * W + x)]
              : Up[i];
            put(x, y, ...toRgb('YUV', Yp[i], v, u));
          }
        }
      } else if (isScottie(id)) {
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const c = [0, 0, 0];
            for (let ch = 0; ch < 3; ch++) c[ch] = get(this.lineStart, y, start[ch] + (x + 0.5) * (len[ch] / W));
            put(x, y, ...toRgb('GBR', c[0], c[1], c[2]));
          }
        }
      } else {
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const c = [0, 0, 0];
            for (let ch = 0; ch < 3; ch++) c[ch] = get(this.lineStart, y, start[ch] + (x + 0.5) * (len[ch] / W));
            put(x, y, ...toRgb(m.color, c[0], c[1], c[2]));
          }
        }
      }
      this.done = true;
      this.onProgress({ mode: id, progress: 1 });
      this.onImage({ mode: id, name: m.name, width: W, height: H, rgb, complete: true });
      this.onStatus({ state: 'done', mode: id, name: m.name });
    }
  }

  return { MODES, VIS_CODES, VIS_OF, encodeSstv, SstvDecoder, channelLayout, freqToLum, lumToFreq, isPd, isScottie, isRobot };
});
