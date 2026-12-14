// Chart of the distribution of the total: exact convolution of uniform distributions.

export function distribution(valueLists) {
  let min = 0, probs = [1];
  for (const vals of valueLists) {
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const p = 1 / vals.length;
    const kernel = new Float64Array(hi - lo + 1);
    vals.forEach((v) => { kernel[v - lo] += p; });
    const out = new Float64Array(probs.length + kernel.length - 1);
    for (let i = 0; i < probs.length; i++) {
      const a = probs[i];
      if (!a) continue;
      for (let j = 0; j < kernel.length; j++) out[i + j] += a * kernel[j];
    }
    probs = out;
    min += lo;
  }
  return { min, probs: Array.from(probs) };
}

const fmtPct = (p) => {
  const v = p * 100;
  if (v > 0 && v < 0.01) return '<0,01%';
  const digits = v >= 10 ? 1 : v >= 1 ? 1 : 2;
  return v.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }) + '%';
};

export class ProbChart {
  constructor(canvas, info) {
    this.canvas = canvas;
    this.info = info;
    this.ctx = canvas.getContext('2d');
    this.dist = null;
    this.prev = null;
    this.result = null;
    this.hover = null;
    this.t = 1;
    this.anim = 0;
    const css = getComputedStyle(document.documentElement);
    this.colors = {
      bar: css.getPropertyValue('--chart-bar').trim() || 'rgba(255,255,255,0.32)',
      tail: css.getPropertyValue('--chart-tail').trim() || 'rgba(240,190,90,0.5)',
      hit: css.getPropertyValue('--chart-hit').trim() || '#f0be5a',
      text: css.getPropertyValue('--text-muted').trim() || 'rgba(255,255,255,0.6)',
    };
    const onPointer = (e) => {
      if (!this.dist) return;
      const r = canvas.getBoundingClientRect();
      const i = Math.floor(((e.clientX - r.left) / r.width) * this.dist.probs.length);
      this.hover = Math.max(0, Math.min(this.dist.probs.length - 1, i)) + this.dist.min;
      this.draw();
    };
    const clear = () => { this.hover = null; this.draw(); };
    canvas.addEventListener('pointerdown', onPointer);
    canvas.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') onPointer(e); });
    canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') clear(); });
    canvas.addEventListener('pointerleave', clear);
    canvas.addEventListener('pointercancel', clear);
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  setDistribution(dist) {
    this.prev = this.dist ? { ...this.dist, view: this._heights(this.dist) } : null;
    this.dist = dist;
    this.result = null;
    this.hover = null;
    this._animate();
  }

  setResult(value) {
    this.result = value;
    this.draw();
  }

  _heights(d) {
    const max = Math.max(...d.probs);
    return d.probs.map((p) => p / max);
  }

  _animate() {
    cancelAnimationFrame(this.anim);
    const t0 = performance.now(), dur = 380;
    const step = (now) => {
      const x = Math.min(1, (now - t0) / dur);
      this.t = 1 - Math.pow(1 - x, 3);
      this.draw();
      if (x < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  draw() {
    const { canvas, ctx } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const d = this.dist;
    if (!d) { this.info.textContent = 'The distribution of the total appears after a throw'; return; }

    const N = d.probs.length;
    const target = this._heights(d);
    const prev = this.prev;
    const topPad = 14, base = h - 2;
    const bw = w / N;
    const gap = bw > 6 ? 2 : bw > 3 ? 1 : 0;
    const mark = this.hover ?? this.result;

    for (let i = 0; i < N; i++) {
      let ht = target[i];
      if (prev && this.t < 1) {
        const j = Math.min(prev.view.length - 1, Math.floor(((i + 0.5) / N) * prev.view.length));
        ht = prev.view[j] + (ht - prev.view[j]) * this.t;
      } else if (!prev && this.t < 1) {
        ht *= this.t;
      }
      const v = d.min + i;
      const bh = Math.max(1, ht * (base - topPad));
      const x = i * bw + gap / 2, bwid = Math.max(0.6, bw - gap);
      ctx.fillStyle = mark == null ? this.colors.bar
        : v === mark ? this.colors.hit
        : v > mark && this.hover == null ? this.colors.tail
        : this.colors.bar;
      const r = Math.min(4, bwid / 2, bh);
      ctx.beginPath();
      if (ctx.roundRect && r > 0.5) ctx.roundRect(x, base - bh, bwid, bh, [r, r, 0, 0]);
      else ctx.rect(x, base - bh, bwid, bh);
      ctx.fill();
    }

    ctx.font = '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = this.colors.text;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(String(d.min), 2, 0);
    ctx.textAlign = 'right';
    ctx.fillText(String(d.min + N - 1), w - 2, 0);
    if (mark != null && N > 1) {
      const x = (mark - d.min + 0.5) * bw;
      ctx.textAlign = x < 30 ? 'left' : x > w - 30 ? 'right' : 'center';
      ctx.fillStyle = this.colors.hit;
      ctx.fillText(String(mark), x, 0);
    }

    const pAt = (v) => d.probs[v - d.min] || 0;
    const pGe = (v) => d.probs.slice(v - d.min).reduce((a, b) => a + b, 0);
    if (mark != null) {
      const label = this.hover != null ? `${mark}` : `result ${mark}`;
      this.info.textContent = `${label} · chance ${fmtPct(pAt(mark))} · ≥${mark}: ${fmtPct(pGe(mark))}`;
    } else {
      const mean = d.probs.reduce((a, p, i) => a + p * (d.min + i), 0);
      this.info.textContent = `range ${d.min}–${d.min + N - 1} · mean ${mean.toLocaleString('en-US', { maximumFractionDigits: 1 })}`;
    }
  }
}
