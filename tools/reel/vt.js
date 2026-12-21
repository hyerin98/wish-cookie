(() => {
  const rRAF = window.requestAnimationFrame.bind(window), rPerf = performance.now.bind(performance), rDate = Date.now, rSI = window.setInterval, rCI = window.clearInterval;
  const base = rPerf(), dBase = rDate();
  let now = 0, seq = 1;
  const timers = new Map(); let rafs = [];
  performance.now = () => base + now;
  Date.now = () => dBase + now;
  window.setTimeout = (fn, ms = 0, ...a) => { const id = seq++; timers.set(id, { t: now + Math.max(0, +ms || 0), fn, a }); return id; };
  window.setInterval = (fn, ms = 0, ...a) => { const id = seq++; timers.set(id, { t: now + Math.max(1, +ms || 0), fn, a, iv: Math.max(1, +ms || 0) }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestAnimationFrame = (cb) => { const id = seq++; rafs.push([id, cb]); return id; };
  window.cancelAnimationFrame = (id) => { rafs = rafs.filter((r) => r[0] !== id); };
  const anims = () => { try { return document.getAnimations(); } catch (e) { return []; } };
  // 실제 브라우저 프레임(rAF) 안에서 한 틱을 돌려야 WebGL 캔버스가 화면에 반영돼요
  const step = (ms) => new Promise((res) => rRAF(() => { stepInner(ms).then(res); }));
  async function stepInner(ms) {
    const target = now + ms;
    for (;;) {
      let best = null;
      for (const [id, t] of timers) if (t.t <= target && (!best || t.t < best[1].t)) best = [id, t];
      if (!best) break;
      const [id, t] = best; now = Math.max(now, t.t);
      if (t.iv) t.t = now + t.iv; else timers.delete(id);
      try { typeof t.fn === 'function' ? t.fn(...t.a) : eval(t.fn); } catch (e) { console.error('vt timer', e); }
      await null; await null;
    }
    now = target;
    const list = rafs; rafs = [];
    for (const [, cb] of list) { try { cb(base + now); } catch (e) { console.error('vt raf', e); } }
    await null; await null; await null;
    for (const a of anims()) {
      try {
        if (a.__vt === 'done') continue;
        if (a.__vt === undefined) { if (a.playState === 'finished') { a.__vt = 'done'; continue; } a.__vt = 0; a.pause(); }
        a.__vt += ms; a.currentTime = a.__vt;
      } catch (e) {}
    }
  }
  let pump = rSI(() => { step(16); }, 16);
  window.__vt = { step, stopPump() { rCI(pump); pump = 0;  }, get now() { return now; } };
})();
