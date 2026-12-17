// Explainers: simple, familiar examples shown as vertical org charts.

const renderLabel = (n) => `${n} render${n === 1 ? '' : 's'}`;
const runLabel = (n) => `ran ${n} time${n === 1 ? '' : 's'}`;

const setText = (el, text) => {
  if (el && el.textContent !== text) el.textContent = text;
};

const setNote = (el, html) => {
  if (el && el.innerHTML !== html) el.innerHTML = html;
};

const setActive = (el, active, muted = false) => {
  if (!el) return;
  el.classList.toggle('is-active', active);
  el.classList.toggle('is-muted', muted);
  if (!active) el.classList.remove('is-rendering');
};

const restartFlash = (el) => {
  el.classList.remove('is-rendering');
  void el.offsetWidth;
  el.classList.add('is-rendering');
  clearTimeout(el._renderTimer);
  el._renderTimer = setTimeout(() => el.classList.remove('is-rendering'), 600);
};

const flashActive = (root) => {
  root.querySelectorAll('.org-node.is-active').forEach(restartFlash);
};

class SignalGraphDemo extends HTMLElement {
  constructor() {
    super();
    this.count = 0;
    this.firstName = 'Ada';
    this.lastName = 'Lovelace';
    this.effectRuns = 1;
    this.last = null;
  }

  connectedCallback() {
    this.render();
    this.update();
  }

  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-label">Signal graph</span>
        </div>
        <div class="explainer-body">
          <div class="demo-split">
            <div class="demo-panel">
              <h3 class="demo-panel-title">Count</h3>
              <div class="org">
                <div class="org-node" data-graph="count">
                  <span class="org-node-label">
                    <span class="org-node-name">count</span>
                    <span class="org-node-detail">= <span data-val="count">0</span></span>
                  </span>
                  <span class="org-node-meta">signal</span>
                </div>
                <div class="org-children" style="--n:1">
                  <div class="org-branch">
                    <div class="org-node" data-graph="doubled">
                      <span class="org-node-label">
                        <span class="org-node-name">doubled</span>
                        <span class="org-node-detail">= <span data-val="doubled">0</span></span>
                      </span>
                      <span class="org-node-meta">computed</span>
                    </div>
                    <div class="org-children" style="--n:1">
                      <div class="org-branch">
                        <div class="org-node" data-graph="effect">
                          <span class="org-node-label">
                            <span class="org-node-name">log</span>
                            <span class="org-node-detail" data-val="effect-runs">${runLabel(this.effectRuns)}</span>
                          </span>
                          <span class="org-node-meta">effect</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="demo-panel">
              <h3 class="demo-panel-title">Name</h3>
              <div class="org-merge">
                <div class="org-merge-top">
                  <div class="org-merge-branch">
                    <div class="org-node" data-graph="firstName">
                      <span class="org-node-label">
                        <span class="org-node-name">firstName</span>
                        <span class="org-node-detail">= <span data-val="firstName">${this.firstName}</span></span>
                      </span>
                      <span class="org-node-meta">signal</span>
                    </div>
                  </div>
                  <div class="org-merge-branch">
                    <div class="org-node" data-graph="lastName">
                      <span class="org-node-label">
                        <span class="org-node-name">lastName</span>
                        <span class="org-node-detail">= <span data-val="lastName">${this.lastName}</span></span>
                      </span>
                      <span class="org-node-meta">signal</span>
                    </div>
                  </div>
                </div>
                <div class="org-node" data-graph="fullName">
                  <span class="org-node-label">
                    <span class="org-node-name">fullName</span>
                    <span class="org-node-detail">= <span data-val="fullName">${this.firstName} ${this.lastName}</span></span>
                  </span>
                  <span class="org-node-meta">computed</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="controls">
          <button type="button" data-action="count" data-variant="primary">Change count</button>
          <button type="button" data-action="name" data-variant="tertiary">Change first name</button>
        </div>
        <p class="demo-note" role="status" data-note></p>
      </div>
    `;

    this.querySelector('[data-action="count"]').addEventListener('click', () => {
      this.count += 1;
      this.effectRuns += 1;
      this.last = 'count';
      this.update(true);
    });

    this.querySelector('[data-action="name"]').addEventListener('click', () => {
      this.firstName = this.firstName === 'Ada' ? 'Grace' : 'Ada';
      this.last = 'name';
      this.update(true);
    });
  }

  update(flash = false) {
    const fullName = `${this.firstName} ${this.lastName}`;
    setText(this.querySelector('[data-val="count"]'), String(this.count));
    setText(this.querySelector('[data-val="doubled"]'), String(this.count * 2));
    setText(this.querySelector('[data-val="effect-runs"]'), runLabel(this.effectRuns));
    setText(this.querySelector('[data-val="firstName"]'), this.firstName);
    setText(this.querySelector('[data-val="lastName"]'), this.lastName);
    setText(this.querySelector('[data-val="fullName"]'), fullName);

    const nodes = {
      count: this.querySelector('[data-graph="count"]'),
      doubled: this.querySelector('[data-graph="doubled"]'),
      effect: this.querySelector('[data-graph="effect"]'),
      firstName: this.querySelector('[data-graph="firstName"]'),
      lastName: this.querySelector('[data-graph="lastName"]'),
      fullName: this.querySelector('[data-graph="fullName"]'),
    };

    for (const node of Object.values(nodes)) setActive(node, false);

    if (this.last === 'count') {
      for (const key of ['count', 'doubled', 'effect']) setActive(nodes[key], true);
      for (const key of ['firstName', 'lastName', 'fullName']) setActive(nodes[key], false, true);
    } else if (this.last === 'name') {
      for (const key of ['count', 'doubled', 'effect']) setActive(nodes[key], false, true);
      setActive(nodes.firstName, true);
      setActive(nodes.fullName, true);
    }

    const note = this.querySelector('[data-note]');
    if (this.last === 'count') {
      setNote(note, `<code>count</code> is now ${this.count}, so <code>doubled</code> is ${this.count * 2} and <code>log</code> ran ${this.effectRuns} times. <code>fullName</code> was not recomputed.`);
    } else if (this.last === 'name') {
      setNote(note, `<code>firstName</code> changed to ${this.firstName}, so <code>fullName</code> is ${fullName}. The count path stayed quiet.`);
    } else {
      setNote(note, 'Change <code>count</code> or <code>firstName</code> to see which path updates.');
    }

    if (flash) flashActive(this);
  }
}

class ReactCascadeDemo extends HTMLElement {
  constructor() {
    super();
    this.count = 0;
    this.renders = { counter: 1, display: 1, note: 1 };
    this.compilerOn = true;
    this.last = 'initial';
  }

  connectedCallback() {
    this.render();
    this.update();
  }

  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-label">React cascade</span>
          <label class="explainer-toggle">
            <input type="checkbox" data-action="compiler"${this.compilerOn ? ' checked' : ''}>
            React Compiler
          </label>
        </div>
        <div class="explainer-body">
          <div class="org">
            <div class="org-node" data-node="counter">
              <span class="org-node-label">
                <span class="org-node-name">Counter</span>
                <span class="org-node-detail">count = <span data-val="count">${this.count}</span></span>
              </span>
              <span class="org-node-meta" data-renders="counter">${renderLabel(this.renders.counter)}</span>
            </div>
            <div class="org-children" style="--n:2">
              <div class="org-branch">
                <div class="org-node" data-node="display">
                  <span class="org-node-label">
                    <span class="org-node-name">CountDisplay</span>
                    <span class="org-node-detail">count = <span data-val="display-count">${this.count}</span></span>
                  </span>
                  <span class="org-node-meta" data-renders="display">${renderLabel(this.renders.display)}</span>
                </div>
              </div>
              <div class="org-branch">
                <div class="org-node" data-node="note">
                  <span class="org-node-label">
                    <span class="org-node-name">StaticNote</span>
                    <span class="org-node-detail">no props</span>
                  </span>
                  <span class="org-node-meta" data-renders="note">${renderLabel(this.renders.note)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="controls">
          <button type="button" data-action="increment" data-variant="primary">Increment count</button>
        </div>
        <p class="demo-note" role="status" data-note></p>
      </div>
    `;

    this.querySelector('[data-action="increment"]').addEventListener('click', () => {
      this.count += 1;
      this.renders.counter += 1;
      this.renders.display += 1;
      if (!this.compilerOn) this.renders.note += 1;
      this.last = 'increment';
      this.update(true);
    });

    this.querySelector('[data-action="compiler"]').addEventListener('change', (event) => {
      this.compilerOn = event.currentTarget.checked;
      this.last = 'toggle';
      this.update(true);
    });
  }

  update(flash = false) {
    this.querySelector('[data-action="compiler"]').checked = this.compilerOn;
    setText(this.querySelector('[data-val="count"]'), String(this.count));
    setText(this.querySelector('[data-val="display-count"]'), String(this.count));
    setText(this.querySelector('[data-renders="counter"]'), renderLabel(this.renders.counter));
    setText(this.querySelector('[data-renders="display"]'), renderLabel(this.renders.display));
    setText(this.querySelector('[data-renders="note"]'), renderLabel(this.renders.note));

    const nodes = {
      counter: this.querySelector('[data-node="counter"]'),
      display: this.querySelector('[data-node="display"]'),
      note: this.querySelector('[data-node="note"]'),
    };
    for (const node of Object.values(nodes)) setActive(node, false);

    if (this.last === 'increment') {
      setActive(nodes.counter, true);
      setActive(nodes.display, true);
      if (this.compilerOn) setActive(nodes.note, false, true);
      else setActive(nodes.note, true);
    }

    const note = this.querySelector('[data-note]');
    if (this.last === 'increment') {
      setNote(note, this.compilerOn
        ? 'React Compiler is on: <code>Counter</code> and <code>CountDisplay</code> rendered; <code>StaticNote</code> was skipped.'
        : 'React Compiler is off: <code>Counter</code>, <code>CountDisplay</code>, and <code>StaticNote</code> all rendered.');
    } else if (this.last === 'toggle') {
      setNote(note, this.compilerOn
        ? 'React Compiler is on. Increment the count: StaticNote will be skipped.'
        : 'React Compiler is off. Increment the count: StaticNote will render too.');
    } else {
      setNote(note, 'Increment the count, then toggle React Compiler to compare render counts.');
    }

    if (flash) flashActive(this);
  }
}

class ReactVsSignalryDemo extends HTMLElement {
  constructor() {
    super();
    this.count = 0;
  }

  connectedCallback() {
    this.render();
    this.update();
  }

  panel(side) {
    const title = side === 'react' ? 'React + Compiler' : 'Signalry';
    const valueKey = side === 'react' ? 'react-count' : 'signalry-count';
    return `
      <div class="demo-panel">
        <h3 class="demo-panel-title">${title}</h3>
        <div class="org">
          <div class="org-node" data-node="${side}-app">
            <span class="org-node-name">App</span>
            <span class="org-node-meta" data-renders="${side}-app"></span>
          </div>
          <div class="org-children" style="--n:2">
            <div class="org-branch">
              <div class="org-node" data-node="${side}-layout">
                <span class="org-node-name">Layout</span>
                <span class="org-node-meta" data-renders="${side}-layout"></span>
              </div>
              <div class="org-children" style="--n:1">
                <div class="org-branch">
                  <div class="org-node" data-node="${side}-counttext">
                    <span class="org-node-label">
                      <span class="org-node-name">CountText</span>
                      <span class="org-node-detail">count = <span data-val="${valueKey}">0</span></span>
                    </span>
                    <span class="org-node-meta" data-renders="${side}-counttext"></span>
                  </div>
                </div>
              </div>
            </div>
            <div class="org-branch">
              <div class="org-node" data-node="${side}-sidebar">
                <span class="org-node-name">Sidebar</span>
                <span class="org-node-meta" data-renders="${side}-sidebar"></span>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  }

  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-label">React vs Signalry</span>
        </div>
        <div class="explainer-body">
          <div class="demo-split">
            ${this.panel('react')}
            ${this.panel('signalry')}
          </div>
        </div>
        <div class="controls">
          <button type="button" data-action="increment" data-variant="primary">Increment count</button>
        </div>
        <p class="demo-note" role="status" data-note></p>
      </div>
    `;

    this.querySelector('[data-action="increment"]').addEventListener('click', () => {
      this.count += 1;
      this.update(true);
    });
  }

  update(flash = false) {
    const n = this.count;
    const reactRenders = renderLabel(n + 1);

    for (const key of ['app', 'layout', 'counttext']) setText(this.querySelector(`[data-renders="react-${key}"]`), reactRenders);
    setText(this.querySelector('[data-renders="react-sidebar"]'), renderLabel(1));
    setText(this.querySelector('[data-renders="signalry-app"]'), renderLabel(1));
    setText(this.querySelector('[data-renders="signalry-layout"]'), renderLabel(1));
    setText(this.querySelector('[data-renders="signalry-counttext"]'), reactRenders);
    setText(this.querySelector('[data-renders="signalry-sidebar"]'), renderLabel(1));
    setText(this.querySelector('[data-val="react-count"]'), String(n));
    setText(this.querySelector('[data-val="signalry-count"]'), String(n));

    const react = ['app', 'layout', 'counttext', 'sidebar'].reduce((nodes, key) => {
      nodes[key] = this.querySelector(`[data-node="react-${key}"]`);
      return nodes;
    }, {});
    const signalry = ['app', 'layout', 'counttext', 'sidebar'].reduce((nodes, key) => {
      nodes[key] = this.querySelector(`[data-node="signalry-${key}"]`);
      return nodes;
    }, {});

    for (const node of [...Object.values(react), ...Object.values(signalry)]) setActive(node, false);

    if (n > 0) {
      for (const key of ['app', 'layout', 'counttext']) setActive(react[key], true);
      setActive(react.sidebar, false, true);
      setActive(signalry.counttext, true);
      for (const key of ['app', 'layout', 'sidebar']) setActive(signalry[key], false, true);
    }

    const note = this.querySelector('[data-note]');
    setNote(note, n === 0
      ? 'On React, <code>count</code> lives in <code>App</code> and is passed down. On Signalry, only <code>CountText</code> reads it.'
      : `Both CountText nodes show count = ${n}. React re-rendered <code>App</code>, <code>Layout</code>, and <code>CountText</code>; Signalry re-rendered only <code>CountText</code>.`);

    if (flash) flashActive(this);
  }
}

class FieldSubscriptionDemo extends HTMLElement {
  constructor() {
    super();
    this.mode = 'whole';
    this.count = 0;
    this.name = 'Ada';
    this.renders = { count: 1, name: 1 };
    this.last = null;
  }

  connectedCallback() {
    this.render();
    this.update();
  }

  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-label">Field subscriptions</span>
          <div class="demo-modes" role="group" aria-label="Subscription mode">
            <button type="button" data-mode="whole" aria-pressed="true">Whole store</button>
            <button type="button" data-mode="selector" aria-pressed="false">Selector</button>
            <button type="button" data-mode="field" aria-pressed="false">Field signal</button>
          </div>
        </div>
        <div class="explainer-body">
          <div class="org">
            <div class="org-node">
              <span class="org-node-label">
                <span class="org-node-name">store</span>
                <span class="org-node-detail">count, name</span>
              </span>
            </div>
            <div class="org-children" style="--n:2">
              <div class="org-branch">
                <div class="org-node" data-field="count">
                  <span class="org-node-label">
                    <span class="org-node-name">CountDisplay</span>
                    <span class="org-node-detail">count = <span data-val="count">0</span></span>
                  </span>
                  <span class="org-node-meta" data-meta="count"></span>
                </div>
              </div>
              <div class="org-branch">
                <div class="org-node" data-field="name">
                  <span class="org-node-label">
                    <span class="org-node-name">NameDisplay</span>
                    <span class="org-node-detail">name = <span data-val="name">Ada</span></span>
                  </span>
                  <span class="org-node-meta" data-meta="name"></span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="controls">
          <button type="button" data-action="count" data-variant="primary">Increment count</button>
          <button type="button" data-action="name" data-variant="tertiary">Change name</button>
        </div>
        <p class="demo-note" role="status" data-note></p>
      </div>
    `;

    this.querySelectorAll('[data-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        this.mode = button.dataset.mode;
        this.renders = { count: 1, name: 1 };
        this.last = null;
        this.update();
      });
    });

    this.querySelector('[data-action="count"]').addEventListener('click', () => {
      this.count += 1;
      this.last = 'count';
      this.renders.count += 1;
      if (this.mode === 'whole') this.renders.name += 1;
      this.update(true);
    });

    this.querySelector('[data-action="name"]').addEventListener('click', () => {
      this.name = this.name === 'Ada' ? 'Grace' : 'Ada';
      this.last = 'name';
      this.renders.name += 1;
      if (this.mode === 'whole') this.renders.count += 1;
      this.update(true);
    });
  }

  update(flash = false) {
    setText(this.querySelector('[data-val="count"]'), String(this.count));
    setText(this.querySelector('[data-val="name"]'), this.name);

    this.querySelectorAll('[data-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.mode === this.mode));
    });

    for (const field of ['count', 'name']) {
      const row = this.querySelector(`[data-field="${field}"]`);
      const changed = this.last === field;
      const active = this.last !== null && (this.mode === 'whole' || changed);
      const muted = this.last !== null && !active;
      setActive(row, active, muted);

      let meta = renderLabel(this.renders[field]);
      if (this.last !== null && !changed) {
        if (this.mode === 'selector') meta += ' · selector ran';
        else if (this.mode === 'field') meta += ' · not woken';
      }
      setText(this.querySelector(`[data-meta="${field}"]`), meta);
    }

    const note = this.querySelector('[data-note]');
    if (this.last === null) {
      const modeNotes = {
        whole: 'Both components subscribe to the whole store, so any write re-renders both.',
        selector: 'Both selectors run on every write, but only the component whose field changed re-renders.',
        field: 'Each component reads one field signal, so a write wakes only the component that read it.',
      };
      setNote(note, modeNotes[this.mode]);
      return;
    }

    if (this.mode === 'whole') {
      const value = this.last === 'count' ? `Count is now ${this.count}` : `Name is now ${this.name}`;
      setNote(note, `${value}. Both <code>CountDisplay</code> and <code>NameDisplay</code> re-rendered because they subscribe to the whole store.`);
    } else if (this.mode === 'selector') {
      const active = this.last === 'count' ? 'CountDisplay' : 'NameDisplay';
      const quiet = this.last === 'count' ? 'NameDisplay' : 'CountDisplay';
      const value = this.last === 'count' ? `Count is now ${this.count}` : `Name is now ${this.name}`;
      setNote(note, `${value}. Only <code>${active}</code> re-rendered; <code>${quiet}</code>'s selector ran and saw no change.`);
    } else {
      const active = this.last === 'count' ? 'CountDisplay' : 'NameDisplay';
      const quiet = this.last === 'count' ? 'NameDisplay' : 'CountDisplay';
      const field = this.last === 'count' ? 'count' : 'name';
      const value = this.last === 'count' ? `Count is now ${this.count}` : `Name is now ${this.name}`;
      setNote(note, `${value}. Only <code>${active}</code> re-rendered; <code>${quiet}</code> never read <code>${field}</code>.`);
    }

    if (flash) flashActive(this);
  }
}

const RESTAURANT_SCREENS = [
  { id: 'kitchen', name: 'Kitchen', needed: true },
  { id: 'drinks', name: 'Drinks', needed: false },
  { id: 'billing', name: 'Billing', needed: false },
  { id: 'table', name: 'Table 4', needed: true },
];

class RestaurantSystem extends HTMLElement {
  constructor() {
    super();
    this.step = 0;
    this.compilerOn = true;
  }

  connectedCallback() {
    this.render();
    this.update();
  }

  rows(side) {
    return RESTAURANT_SCREENS.map(({ id, name }) => `
      <div class="org-branch" role="listitem">
        <div class="org-node" data-${side}="${id}">
          <span class="org-node-name">${name}</span>
          <span class="org-node-meta"></span>
        </div>
      </div>`).join('');
  }

  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-label">Restaurant system</span>
          <label class="explainer-toggle">
            <input type="checkbox" data-action="compiler"${this.compilerOn ? ' checked' : ''}>
            React Compiler
          </label>
        </div>
        <div class="demo-stack">
          <div class="demo-panel">
            <h3 class="demo-panel-title">React</h3>
            <div class="org">
              <div class="org-node" data-react="restaurant">
                <span class="org-node-name">Restaurant</span>
                <span class="org-node-meta"></span>
              </div>
              <div class="org-children" role="list" style="--n:4">${this.rows('react')}</div>
            </div>
          </div>
          <div class="demo-panel">
            <h3 class="demo-panel-title">Signals</h3>
            <div class="org">
              <div class="org-node" data-signals="orders">
                <span class="org-node-name">orders</span>
                <span class="org-node-meta"></span>
              </div>
              <div class="org-children" role="list" style="--n:4">${this.rows('signals')}</div>
            </div>
          </div>
        </div>
        <div class="controls">
          <button type="button" data-action="next" data-variant="primary" class="demo-next"></button>
          <button type="button" data-action="back" data-variant="tertiary">Back</button>
        </div>
        <p class="demo-note" role="status" data-note></p>
      </div>
    `;

    this.querySelector('[data-action="next"]').addEventListener('click', () => {
      this.step = (this.step + 1) % 4;
      this.update(true);
    });

    this.querySelector('[data-action="back"]').addEventListener('click', () => {
      if (this.step === 0) return;
      const back = this.querySelector('[data-action="back"]');
      const hadFocus = document.activeElement === back;
      this.step -= 1;
      this.update(true);
      if (hadFocus && back.disabled) this.querySelector('[data-action="next"]').focus();
    });

    this.querySelector('[data-action="compiler"]').addEventListener('change', (event) => {
      this.compilerOn = event.currentTarget.checked;
      this.update(true);
    });
  }

  setNode(side, id, meta, active, muted) {
    const el = this.querySelector(`[data-${side}="${id}"]`);
    if (!el) return;
    setText(el.querySelector('.org-node-meta'), meta);
    setActive(el, active, muted);
  }

  update(flash = false) {
    const step = this.step;
    const rootActive = step === 1 || step === 2;
    const rootMuted = step === 0 || step === 3;

    this.setNode('react', 'restaurant',
      ['state owner', 'state updated', 'component ran', 'component ran'][step],
      rootActive, rootMuted);
    this.setNode('signals', 'orders',
      ['signal', 'value updated', 'notified 2', 'notified 2'][step],
      rootActive, rootMuted);

    for (const { id, needed } of RESTAURANT_SCREENS) {
      let reactMeta;
      let reactActive;
      let reactMuted;
      let signalsMeta;
      let signalsActive;
      let signalsMuted;

      if (step < 2) {
        reactMeta = signalsMeta = 'waiting';
        reactActive = signalsActive = false;
        reactMuted = signalsMuted = true;
      } else if (needed) {
        reactMeta = step === 2 ? 'ran' : 'screen updated';
        signalsMeta = step === 2 ? 'notified' : 'screen updated';
        reactActive = signalsActive = true;
        reactMuted = signalsMuted = false;
      } else {
        reactMeta = this.compilerOn ? 'skipped' : 'ran, no change';
        reactActive = step === 2 && !this.compilerOn;
        reactMuted = !reactActive;
        signalsMeta = 'not subscribed';
        signalsActive = false;
        signalsMuted = true;
      }

      this.setNode('react', id, reactMeta, reactActive, reactMuted);
      this.setNode('signals', id, signalsMeta, signalsActive, signalsMuted);
    }

    this.querySelector('[data-action="next"]').textContent =
      ['Place order', 'Run code', 'Update screens', 'Start over'][step];
    this.querySelector('[data-action="back"]').disabled = step === 0;

    const note = this.querySelector('[data-note]');
    const text = this.statusText();
    if (note.textContent !== text) note.textContent = text;

    if (flash) flashActive(this);
  }

  statusText() {
    if (this.step === 0) return 'Place an order to start.';
    if (this.step === 1) return 'Order saved. Run the code to see which parts update.';
    if (this.step === 2) {
      return this.compilerOn
        ? 'React ran Restaurant, Kitchen and Table 4. Signals notified Kitchen and Table 4.'
        : 'React ran all five components. Signals notified Kitchen and Table 4.';
    }

    return this.compilerOn
      ? 'Kitchen and Table 4 screens updated in both. React skipped Drinks and Billing.'
      : 'Kitchen and Table 4 screens updated in both. React ran Drinks and Billing with no change.';
  }
}

const defineOnce = (name, constructor) => {
  if (!customElements.get(name)) customElements.define(name, constructor);
};

defineOnce('signal-graph-demo', SignalGraphDemo);
defineOnce('react-cascade-demo', ReactCascadeDemo);
defineOnce('react-vs-signalry-demo', ReactVsSignalryDemo);
defineOnce('field-subscription-demo', FieldSubscriptionDemo);
defineOnce('restaurant-system', RestaurantSystem);
