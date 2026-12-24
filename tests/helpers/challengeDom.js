// Minimal DOM/event doubles for lifecycle tests, not a rendering/browser test.
export class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.id = '';
    this.className = '';
    this.children = [];
    this.style = {};
    this.disabled = false;
    this.dataset = {};
    this.attrs = {};
    this.type = '';
    this.value = '';
    this.checked = false;
    this.handlers = new Map();
    this.classList = {
      contains: (name) => this.className.split(/\s+/).includes(name),
      add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), ...names])].join(' '); },
      remove: (...names) => { this.className = this.className.split(/\s+/).filter((n) => !names.includes(n)).join(' '); },
      toggle: (name, force) => {
        const add = force ?? !this.classList.contains(name);
        if (add) this.classList.add(name); else this.classList.remove(name);
        return add;
      },
    };
  }
  set innerHTML(value) {
    this.html = value;
    this.text = '';
    this.children = [];
    // UI templates look up IDs; visual layout and HTML parsing are intentionally
    // outside the scope of these mocks.
    for (const match of value.matchAll(/<(\w+)\b([^>]*)>/g)) {
      const id = match[2].match(/\bid="([^"]+)"/);
      if (!id) continue;
      const child = new Element(match[1]);
      child.id = id[1];
      child.className = match[2].match(/\bclass="([^"]+)"/)?.[1] ?? '';
      this.appendChild(child);
    }
  }
  get innerHTML() { return this.html ?? ''; }
  set textContent(value) { this.text = String(value); this.html = ''; this.children = []; }
  get textContent() { return (this.text ?? this.html ?? '') + this.children.map((c) => c.textContent).join(''); }
  append(...nodes) { for (const node of nodes) this.appendChild(node); }
  appendChild(node) { node.parent = this; this.children.push(node); return node; }
  get firstChild() { return this.children[0]; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  matches(selector) {
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    if (selector.startsWith('.')) return selector.slice(1).split('.').every((n) => this.classList.contains(n));
    return this.tagName === selector.toUpperCase();
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [ ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector) ]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.handlers.get(type)?.delete(fn); }
  dispatch(type, data = {}) {
    for (const fn of [...(this.handlers.get(type) ?? [])]) fn({ target: this, currentTarget: this, preventDefault() {}, ...data });
  }
  setAttribute(name, value) { this.attrs[name] = String(value); if (name === 'id') this.id = String(value); }
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }
  click() { if (!this.disabled) return this.onclick?.(); }
  scrollIntoView() {}
}

export function installDom(t) {
  const doc = new Element('document');
  doc.cleanups = [];
  doc.hidden = false;
  doc.createElement = (tag) => new Element(tag);
  doc.getElementById = (id) => doc.querySelector(`#${id}`);
  const ids = [
    'challenge-overlay', 'ch-body', 'ch-title', 'ch-close',
    'btn-collection', 'col-close', 'btn-build', 'btn-cam-reset', 'btn-sound', 'btn-mic',
    'collection-overlay', 'collection-grid', 'collection-count', 'creature-detail',
    'mic-overlay', 'mic-body', 'mic-dialog-close', 'modal-overlay', 'modal-close', 'modal-title', 'modal-body',
    'hud', 'res-shards', 'res-notes', 'objective-banner', 'toast-area', 'btn-interact',
    'compass', 'compass-arrow', 'compass-label',
  ];
  for (const id of ids) {
    const element = new Element(id.startsWith('btn-') || id.endsWith('-close') ? 'button' : 'div');
    element.id = id;
    if (id.endsWith('-overlay')) element.classList.add('hidden');
    doc.appendChild(element);
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
  t.after(() => {
    for (const cleanup of doc.cleanups) cleanup();
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else delete globalThis.document;
  });
  return doc;
}

export function installClock(t) {
  let now = 0;
  let id = 0;
  const timers = new Map();
  t.mock.method(globalThis, 'setTimeout', (fn, ms = 0) => { const key = ++id; timers.set(key, { fn, at: now + ms }); return key; });
  t.mock.method(globalThis, 'clearTimeout', (key) => timers.delete(key));
  t.mock.method(performance, 'now', () => now);
  t.mock.method(Date, 'now', () => now);
  return {
    now: () => now,
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at;
        timers.delete(next[0]);
        next[1].fn();
      }
      now = end;
    },
  };
}

export function fakeTracker() {
  return {
    active: false, stops: 0, onPitch: () => {},
    async start() { this.active = true; return true; },
    stop() { this.active = false; this.stops++; },
    isActive() { return this.active; },
    isHealthy() { return this.active; },
  };
}
