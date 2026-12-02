// Kleine DOM-Helfer und gemeinsame Bausteine. Texte aus der API werden immer als
// Textknoten eingefügt (nie als HTML).
import { formatCountdown, formatDateDE, localISODate, msUntilLocalMidnight } from './day.js';
import { formatEuro } from './format.js';

export const $ = (sel, root = document) => root.querySelector(sel);

/** h('div', { class: 'x', onclick: fn, style: { '--i': 2 } }, 'Text', kind) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style' && typeof value === 'object') {
      for (const [name, v] of Object.entries(value)) el.style.setProperty(name, String(v));
    } else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Wie el.replaceChildren(), überspringt aber null/false (statt „null“ als Text einzufügen). */
export function fill(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter((c) => c != null && c !== false));
}

const ICONS = {
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 8.5v7M11 8.5v7M13.5 8.5v7M16.5 8.5v7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/>',
  external: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
};

export function icon(name, size = 20) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

let toastTimer = 0;
export function toast(message, ms = 2400) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('toast--show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('toast--show'), ms);
}

/** Kurze Meldung für Screenreader. */
export function announce(message) {
  const el = $('#sr');
  el.textContent = '';
  requestAnimationFrame(() => (el.textContent = message));
  setTimeout(() => (el.textContent = message), 60);
}

export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth; // Animation neu starten
  el.classList.add('shake');
}

export const RESULT_LABEL = { win: 'TREFFER', near: 'NAH', far: 'WEIT' };
export const RESULT_SPOKEN = { win: 'Treffer', near: 'nah dran', far: 'weit daneben' };

export function chip(result, small = false) {
  return h('span', { class: `chip chip--${result}${small ? ' chip--sm' : ''}` }, RESULT_LABEL[result]);
}

export function bonHead(ctx, modeLabel) {
  return h(
    'header',
    { class: 'bon-head' },
    h('div', { class: 'bon-title' }, `*** BON #${ctx.number} ***`),
    h('div', { class: 'bon-sub' }, `${formatDateDE(ctx.date)} · ${modeLabel}`)
  );
}

export function productCard(p) {
  const img = h('img', {
    src: p.img,
    alt: p.name,
    width: 220,
    height: 220,
    decoding: 'async',
    referrerpolicy: 'no-referrer',
  });
  const box = h('div', { class: 'product-img' }, img);
  img.addEventListener('error', () => {
    img.remove();
    box.classList.add('is-missing');
  });
  const meta = [p.size, p.pack, p.cat].filter(Boolean).join(' · ');
  return h(
    'figure',
    { class: 'product' },
    box,
    h(
      'figcaption',
      null,
      p.brand && h('div', { class: 'product-brand' }, p.brand),
      h('div', { class: 'product-name' }, p.name),
      meta && h('div', { class: 'product-meta' }, meta)
    )
  );
}

export function shopLink(p) {
  return h(
    'a',
    { class: 'shop-link', href: p.url, target: '_blank', rel: 'noopener noreferrer' },
    'Bei shop.billa.at ansehen',
    icon('external', 15)
  );
}

export function depositNote(p) {
  return p.pfand ? h('p', { class: 'result-note' }, `zzgl. ${formatEuro(p.pfand)} Pfand`) : null;
}

export function standLine(day) {
  const when = day.checked ? formatDateDE(localISODate(new Date(day.checked)), { weekday: false }) : '';
  return h(
    'p',
    { class: 'stand' },
    `Normalpreise lt. shop.billa.at${when ? `, Stand ${when}` : ''} · ohne Aktionen & Pfand · ohne Gewähr`
  );
}

export function messageBlock(title, text, ...extra) {
  return h('div', { class: 'message' }, h('strong', null, title), text, ...extra);
}

// ---------- Countdown bis Mitternacht ----------

const countdowns = new Set();
let newDayReady = false;

function paintCountdown(el) {
  if (newDayReady) {
    if (el.dataset.ready) return;
    el.dataset.ready = '1';
    el.replaceChildren(
      h('span', null, 'Neue Produkte sind da!'),
      h('button', { class: 'btn btn-ghost btn-small', type: 'button', onclick: () => location.reload() }, 'Jetzt laden')
    );
    return;
  }
  const text = formatCountdown(msUntilLocalMidnight());
  if (!el.firstChild) el.append(h('span', null, 'Nächstes Spiel in'), h('strong', null, text));
  else el.lastChild.textContent = text;
}

export function countdownEl() {
  const el = h('div', { class: 'countdown', role: 'timer' });
  countdowns.add(el);
  paintCountdown(el);
  return el;
}

export function tickCountdowns() {
  for (const el of countdowns) {
    if (!el.isConnected) countdowns.delete(el);
    else paintCountdown(el);
  }
}

export function markNewDay() {
  newDayReady = true;
  tickCountdowns();
}

/** Zahl von a nach b „hochzählen“ (Kassa-Auflösung). Endet garantiert beim Zielwert. */
export function countUp(el, from, to, ms = 650) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    el.textContent = formatEuro(to);
  };
  if (reduce || from === to) return finish();
  const t0 = performance.now();
  const step = (now) => {
    if (done) return;
    const t = Math.min(1, (now - t0) / ms);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = formatEuro(Math.round(from + (to - from) * eased));
    if (t < 1) requestAnimationFrame(step);
    else finish();
  };
  el.textContent = formatEuro(from);
  requestAnimationFrame(step);
  setTimeout(finish, ms + 100); // falls rAF pausiert (Hintergrund-Tab)
}

export const prefersFinePointer = () => matchMedia('(pointer: fine)').matches;

/** Kassendisplay + „Scannen“-Knopf. Gemeinsam für Klassik und Kassa. */
export function priceForm({ label, buttonText = 'Scannen', onSubmit }) {
  const input = h('input', {
    class: 'display-input',
    id: 'guess-input',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: 'off',
    spellcheck: 'false',
    enterkeyhint: 'go',
    placeholder: '0,00',
    maxlength: 10,
    'aria-label': 'Dein Preis-Tipp in Euro',
  });
  const labelEl = h('span', { class: 'display-label', 'aria-hidden': 'true' }, label);
  const display = h(
    'label',
    { class: 'display', for: 'guess-input' },
    labelEl,
    h('span', { class: 'display-cur', 'aria-hidden': 'true' }, '€'),
    input
  );
  const button = h('button', { class: 'btn', type: 'submit' }, icon('scan', 22), buttonText);
  const form = h('form', { class: 'guess-form', novalidate: true }, display, button);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onSubmit();
  });
  // Nur Ziffern, Komma und Punkt zulassen
  input.addEventListener('input', () => {
    const clean = input.value.replace(/[^\d.,]/g, '');
    if (clean !== input.value) input.value = clean;
  });
  return { form, input, display, labelEl, button };
}
