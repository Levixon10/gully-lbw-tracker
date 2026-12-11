// DOM helpers and a tiny screen router.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const handlers = new Map(); // name -> { enter, leave }
let current = 'home';

export function registerScreen(name, { enter, leave } = {}) {
  handlers.set(name, { enter, leave });
}

export async function go(name, arg) {
  if (!document.getElementById(`screen-${name}`)) return;
  const prev = current;
  await handlers.get(prev)?.leave?.(name);
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === `screen-${name}`));
  current = name;
  try {
    await handlers.get(name)?.enter?.(arg, prev);
  } catch (err) {
    console.error(err);
    toast(err.message || String(err), 5000);
  }
}

export const currentScreen = () => current;

let toastTimer = 0;
export function toast(msg, ms = 2600) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.toggle('show', false), ms);
}

/** Wire every [data-go] button to the router. */
export function wireNavigation() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go);
  });
}

/** Size a canvas's backing store to its CSS box (times devicePixelRatio). */
export function fitCanvas(canvas, w, h) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Largest w x h box with the given aspect ratio that fits in the viewport. */
export function containBox(aspect, maxW = innerWidth, maxH = innerHeight) {
  let w = maxW, h = w / aspect;
  if (h > maxH) { h = maxH; w = h * aspect; }
  return { w: Math.floor(w), h: Math.floor(h) };
}
