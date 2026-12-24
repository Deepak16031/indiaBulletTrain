// Losing the graphics context: phones take it away when memory runs short or the tab was hidden for long. Drawing pauses, a line of text says so,
// and once the browser gives the context back every module listed in ctx.restore rebuilds what only the GPU held (baked maps, terrain pictures).
// If it never comes back, or 3D is not available at all, the text offers to load the page again. ctx.bus: 'context' -> 'lost' | 'back' | 'failed'.
let box = null;
export function notice(text, button) {
  if (!text) { box?.remove(); box = null; return; }
  if (!box) { box = document.createElement('div'); box.id = 'notice'; box.setAttribute('role', 'alert'); box.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;box-sizing:border-box;text-align:center;background:rgba(6,19,29,.95);color:#fff;font:500 18px/1.4 var(--face,sans-serif)'; document.body.append(box); }
  const p = document.createElement('p'); p.style.cssText = 'margin:0;max-width:24em'; p.textContent = text; box.replaceChildren(p);
  if (button) { const b = document.createElement('button'); b.type = 'button'; b.textContent = button; b.style.cssText = 'font:600 17px/1 var(--face,sans-serif);min-height:48px;padding:0 22px;border:0;border-radius:4px;background:#ffc91f;color:#000;cursor:pointer'; b.onclick = () => location.reload(); box.append(b); }
}
export function guardContext(ctx, canvas) {
  let lost = false, was = false, timer = 0, run = 0; const gl = ctx.renderer.getContext();
  const failed = () => { notice('The 3D view could not be brought back.', 'Load the page again'); ctx.bus.emit('context', 'failed'); };
  // counts only while the page is on screen: a hidden tab gets its context back when it returns
  const wait = () => { clearTimeout(timer); if (lost && !document.hidden) timer = setTimeout(failed, 8000); };
  const stop = () => { if (lost) return; lost = true; run++; was = !!ctx.paused; ctx.paused = true; notice('Restoring the 3D view'); ctx.bus.emit('context', 'lost'); wait(); };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); });
  canvas.addEventListener('webglcontextrestored', async () => {
    const me = run; clearTimeout(timer); timer = setTimeout(failed, 20000); if (ctx.mobile) ctx.quality.lod = Math.max(.6, ctx.quality.lod * .85); // it was probably memory: ask for less
    try { for (const f of ctx.restore) await f(); } catch (e) { if (me !== run) return; console.error('context', e); clearTimeout(timer); failed(); return; }
    if (me !== run || gl.isContextLost()) return; clearTimeout(timer); lost = false; ctx.paused = was; notice(null); ctx.bus.emit('context', 'back');
  });
  // some browsers take the context from a hidden tab without any event
  document.addEventListener('visibilitychange', () => { if (!document.hidden && gl.isContextLost()) { stop(); wait(); } });
}
