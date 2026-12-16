// Explainers v3.1 — fair comparison with React Compiler (2026)

class ReactCascadeDemo extends HTMLElement {
  constructor() {
    super();
    this.count = 0;
    this.renders = { app: 1, counter: 1, big: 1, decoration: 1 };
    this.memoDecoration = false;
    this.compilerOn = true; // default ON in 2026 — fair comparison
  }

  connectedCallback() { this.render(); }

  flash(id) {
    const el = this.querySelector(`[data-node="${id}"]`);
    if (!el) return;
    el.classList.remove('is-flashing');
    void el.offsetWidth;
    el.classList.add('is-flashing');
    setTimeout(() => el.classList.remove('is-flashing'), 800);
  }

  increment() {
    this.count += 1;
    this.renders.counter += 1;
    this.renders.big += 1;

    const shouldSkipDecoration = this.compilerOn || this.memoDecoration;
    if (!shouldSkipDecoration) this.renders.decoration += 1;

    this.querySelector('[data-count-display]').textContent = String(this.count);
    this.querySelector('[data-big-count]').textContent = String(this.count);
    this.querySelector('[data-renders="counter"]').textContent = `${this.renders.counter} renders`;
    this.querySelector('[data-renders="big"]').textContent = `${this.renders.big} renders`;
    this.querySelector('[data-renders="decoration"]').textContent = `${this.renders.decoration} renders`;

    this.flash('counter');
    this.flash('big');
    if (!shouldSkipDecoration) this.flash('decoration');
    else {
      const dec = this.querySelector('[data-node="decoration"]');
      dec?.classList.add('is-skipped');
      setTimeout(() => dec?.classList.remove('is-skipped'), 500);
    }
  }

  toggleMemo(e) {
    this.memoDecoration = e.target.checked;
    this.querySelector('[data-memo-badge]').textContent = this.memoDecoration ? 'memo' : 'no memo';
  }

  toggleCompiler(e) {
    this.compilerOn = e.target.checked;
    const badge = this.querySelector('[data-compiler-badge]');
    const decNode = this.querySelector('[data-node="decoration"]');
    if (this.compilerOn) {
      badge.textContent = 'Compiler ON — auto memo';
      decNode?.classList.add('is-compiler');
    } else {
      badge.textContent = 'Compiler OFF — raw React';
      decNode?.classList.remove('is-compiler');
    }
  }

  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-title">React — who re-renders in 2026?</span>
          <div style="display:flex;gap:0.75rem;align-items:center">
            <label class="explainer-toggle">
              <input type="checkbox" data-action="compiler-toggle" ${this.compilerOn ? 'checked' : ''}> React Compiler
            </label>
            <label class="explainer-toggle">
              <input type="checkbox" data-action="memo-toggle"> memo(Decoration)
            </label>
          </div>
        </div>
        <div class="explainer-body">
          <div class="tree">
            <div class="node" data-node="app">
              <span class="node-label">App</span>
              <span class="node-meta">1 render — state never flows up</span>
            </div>
            <div class="tree-children">
              <div class="node" data-node="counter">
                <span class="node-label">Counter</span>
                <span class="node-value">count = <span data-count-display>${this.count}</span></span>
                <span class="node-meta" data-renders="counter">${this.renders.counter} renders</span>
                <button data-action="increment" data-variant="primary" type="button">Increment</button>
              </div>
              <div class="tree-children">
                <div class="node" data-node="big">
                  <span class="node-label">BigCountNumber</span>
                  <span class="node-value">{ count: <span data-big-count>${this.count}</span> }</span>
                  <span class="node-meta" data-renders="big">${this.renders.big} renders</span>
                </div>
                <div class="node" data-node="decoration">
                  <span class="node-label">Decoration</span>
                  <span class="node-value">⛵️ no props</span>
                  <span class="node-meta" data-renders="decoration">${this.renders.decoration} renders</span>
                  <span class="node-meta" data-memo-badge>no memo</span>
                  <span class="node-meta" data-compiler-badge>${this.compilerOn ? 'Compiler ON — auto memo' : 'Compiler OFF — raw React'}</span>
                </div>
              </div>
            </div>
          </div>
          <p class="explainer-caption">With Compiler ON (2026 default), Decoration is skipped automatically — no manual memo needed. Counter and BigCountNumber still re-render because count changed. Raw React without Compiler re-renders Decoration too. That's the gap Compiler closes.</p>
        </div>
      </div>
    `;
    this.querySelector('[data-action="increment"]')?.addEventListener('click', () => this.increment());
    this.querySelector('[data-action="memo-toggle"]')?.addEventListener('change', (e) => this.toggleMemo(e));
    this.querySelector('[data-action="compiler-toggle"]')?.addEventListener('change', (e) => this.toggleCompiler(e));
  }
}

class SignalGraphDemo extends HTMLElement {
  constructor() {
    super();
    this.state = { count: 0, firstName: 'Ada', lastName: 'Lovelace', firstToggle: false, lastToggle: false };
    this.computed = { doubled: 0, fullName: 'Ada Lovelace' };
    this.effectRuns = 1;
    this.calc();
  }
  calc() { this.computed.doubled = this.state.count * 2; this.computed.fullName = `${this.state.firstName} ${this.state.lastName}`; }
  connectedCallback() { this.render(); }
  flash(id) { const el = this.querySelector(`[data-graph="${id}"]`); if (!el) return; el.classList.remove('is-flashing'); void el.offsetWidth; el.classList.add('is-flashing'); setTimeout(() => el.classList.remove('is-flashing'), 800); }
  incCount() {
    this.state.count += 1; this.calc(); this.effectRuns += 1;
    this.querySelector('[data-val="count"]').textContent = this.state.count;
    this.querySelector('[data-val="doubled"]').textContent = this.computed.doubled;
    this.querySelector('[data-val="effect-runs"]').textContent = `${this.effectRuns} runs`;
    this.querySelector('[data-val="effect-preview"]').textContent = `count=${this.state.count} doubled=${this.computed.doubled}`;
    this.flash('count'); this.flash('doubled'); this.flash('effect');
  }
  toggleFirst() {
    this.state.firstToggle = !this.state.firstToggle; this.state.firstName = this.state.firstToggle ? 'Grace' : 'Ada'; this.calc();
    this.querySelector('[data-val="firstName"]').textContent = this.state.firstName;
    this.querySelector('[data-val="fullName"]').textContent = this.computed.fullName;
    this.flash('firstName'); this.flash('fullName');
  }
  toggleLast() {
    this.state.lastToggle = !this.state.lastToggle; this.state.lastName = this.state.lastToggle ? 'Hopper' : 'Lovelace'; this.calc();
    this.querySelector('[data-val="lastName"]').textContent = this.state.lastName;
    this.querySelector('[data-val="fullName"]').textContent = this.computed.fullName;
    this.flash('lastName'); this.flash('fullName');
  }
  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-title">Signals — only what read it updates</span>
        </div>
        <div class="explainer-body">
          <div class="graph">
            <div class="graph-row">
              <div class="graph-node" data-graph="count"><span class="graph-node-type">signal</span><span class="graph-node-value">count = <span data-val="count">${this.state.count}</span></span></div>
              <span class="graph-edge">→</span>
              <div class="graph-node" data-graph="doubled"><span class="graph-node-type">computed</span><span class="graph-node-value">doubled = <span data-val="doubled">${this.computed.doubled}</span></span><span class="graph-node-desc">count * 2</span></div>
              <span class="graph-edge">→</span>
              <div class="graph-node" data-graph="effect"><span class="graph-node-type">effect</span><span class="graph-node-value" data-val="effect-runs">${this.effectRuns} runs</span><span class="graph-node-desc" data-val="effect-preview">count=${this.state.count} doubled=${this.computed.doubled}</span></div>
            </div>
            <div class="graph-row">
              <div class="graph-node" data-graph="firstName"><span class="graph-node-type">signal</span><span class="graph-node-value"><span data-val="firstName">${this.state.firstName}</span></span></div>
              <div class="graph-node" data-graph="lastName"><span class="graph-node-type">signal</span><span class="graph-node-value"><span data-val="lastName">${this.state.lastName}</span></span></div>
              <span class="graph-edge">→</span>
              <div class="graph-node" data-graph="fullName"><span class="graph-node-type">computed</span><span class="graph-node-value" data-val="fullName">${this.computed.fullName}</span><span class="graph-node-desc">first + last</span></div>
            </div>
            <div class="controls">
              <button data-action="inc" data-variant="primary" type="button">count ++</button>
              <button data-action="first" data-variant="tertiary" type="button">toggle firstName</button>
              <button data-action="last" data-variant="tertiary" type="button">toggle lastName</button>
            </div>
          </div>
          <p class="explainer-caption">Write triggers only dependents. Changing count never touches fullName because it never read count. No VDOM diff, no component re-run — just the graph.</p>
        </div>
      </div>
    `;
    this.querySelector('[data-action="inc"]')?.addEventListener('click', () => this.incCount());
    this.querySelector('[data-action="first"]')?.addEventListener('click', () => this.toggleFirst());
    this.querySelector('[data-action="last"]')?.addEventListener('click', () => this.toggleLast());
  }
}

class FieldSubscriptionDemo extends HTMLElement {
  constructor() { super(); this.store = { count: 0, name: 'Ada' }; this.renders = { count: 1, name: 1, broad: 1 }; }
  connectedCallback() { this.render(); }
  flashPanel(id) { const el = this.querySelector(`[data-panel="${id}"]`); if (!el) return; el.classList.remove('is-flashing'); void el.offsetWidth; el.classList.add('is-flashing'); setTimeout(() => el.classList.remove('is-flashing'), 800); }
  incCount() {
    this.store.count += 1; this.renders.count += 1; this.renders.broad += 1;
    this.querySelector('[data-val="store-count"]').textContent = this.store.count;
    this.querySelector('[data-renders="field-count"]').textContent = `${this.renders.count} renders`;
    this.querySelector('[data-renders="broad"]').textContent = `${this.renders.broad} renders`;
    this.flashPanel('count'); this.flashPanel('broad');
  }
  toggleName() {
    this.store.name = this.store.name === 'Ada' ? 'Grace' : 'Ada'; this.renders.name += 1; this.renders.broad += 1;
    this.querySelector('[data-val="store-name"]').textContent = this.store.name;
    this.querySelector('[data-renders="field-name"]').textContent = `${this.renders.name} renders`;
    this.querySelector('[data-renders="broad"]').textContent = `${this.renders.broad} renders`;
    this.flashPanel('name'); this.flashPanel('broad');
  }
  render() {
    this.innerHTML = `
      <div class="explainer">
        <div class="explainer-header">
          <span class="explainer-title">Store — field vs broad (even with Compiler)</span>
        </div>
        <div class="explainer-body">
          <div class="compare-grid">
            <div class="compare-panel">
              <div class="compare-panel-header">Field-level (Signalry)</div>
              <div class="compare-panel-body">
                <div class="graph-node" data-panel="count"><span class="graph-node-type">reads store.count</span><span class="graph-node-value">Count = <span data-val="store-count">${this.store.count}</span></span><span class="graph-node-desc" data-renders="field-count">${this.renders.count} renders</span></div>
                <div class="graph-node" data-panel="name"><span class="graph-node-type">reads store.name</span><span class="graph-node-value">Name = <span data-val="store-name">${this.store.name}</span></span><span class="graph-node-desc" data-renders="field-name">${this.renders.name} renders</span></div>
                <p class="compare-note">count change doesn't flash Name.</p>
              </div>
            </div>
            <div class="compare-panel">
              <div class="compare-panel-header">Broad subscription — Compiler can't fix</div>
              <div class="compare-panel-body">
                <div class="graph-node" data-panel="broad"><span class="graph-node-type">reads whole store</span><span class="graph-node-value">Any write re-renders</span><span class="graph-node-desc" data-renders="broad">${this.renders.broad} renders</span></div>
                <p class="compare-note">Compiler memoizes computations, not subscription granularity. Every subscriber still wakes.</p>
              </div>
            </div>
          </div>
          <div class="controls">
            <button data-action="inc-count" data-variant="primary" type="button">count ++</button>
            <button data-action="toggle-name" data-variant="tertiary" type="button">toggle name</button>
          </div>
          <p class="explainer-caption">Compiler auto-memoizes derived values, but it doesn't change that <code>getState()</code> subscribers wake on any field. Field signals solve granularity, not just memoization.</p>
        </div>
      </div>
    `;
    this.querySelector('[data-action="inc-count"]')?.addEventListener('click', () => this.incCount());
    this.querySelector('[data-action="toggle-name"]')?.addEventListener('click', () => this.toggleName());
  }
}

if (!customElements.get('react-cascade-demo')) customElements.define('react-cascade-demo', ReactCascadeDemo);
if (!customElements.get('signal-graph-demo')) customElements.define('signal-graph-demo', SignalGraphDemo);
if (!customElements.get('field-subscription-demo')) customElements.define('field-subscription-demo', FieldSubscriptionDemo);
