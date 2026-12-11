(function () {
  'use strict';
  var data = window.__RADAR__;
  var root = document.getElementById('board');
  if (!data || !root) return;
  var state = { query: '', category: 'all', chain: 'all', watchOnly: false, sort: 'implied_value_usd', direction: -1, selected: null, limit: 100 };
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

  function usd(n) { return n == null ? '—' : money.format(n); }
  function shortUsd(n) { return n == null ? '—' : '$' + compact.format(n); }
  function pct(n) { return n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function age(n) { return n == null ? 'Unknown' : n >= 365 ? (n / 365).toFixed(1) + 'y' : n + 'd'; }
  function node(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = String(text);
    return e;
  }
  function button(label, action, cls) {
    var b = node('button', cls || '', label);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }
  function metric(label, value) {
    var box = node('div', 'metric'); box.append(node('span', '', label), node('b', '', value)); return box;
  }
  function setup() {
    root.textContent = '';
    var wrap = node('div', 'wrap');
    var mast = node('header', 'mast');
    var brand = node('div', 'brand'); brand.append(node('span', 'sigil', '⌁'), node('span', '', 'Token Radar / 01'));
    var stamp = node('div', 'stamp'); stamp.append(node('span', '', 'SNAPSHOT ' + data.as_of), node('span', '', 'LOCAL MODEL'));
    mast.append(brand, stamp);
    var hero = node('section', 'hero');
    var copy = node('div', '');
    copy.append(node('div', 'eyebrow', 'Launch watch · DefiLlama protocol index'), node('h1', '', 'Find the signal before the ticker.'),
      node('p', 'hero-copy', 'A ranked radar for ' + data.watchlist_size + ' high-TVL protocols where DefiLlama records no token, plus ' + data.early_size + ' smaller early finds. The estimate is a transparent TVL-based thesis, not a price target or launch promise.'));
    var thesis = node('aside', 'thesis');
    thesis.append(node('b', '', 'THE VALUE THESIS'), node('p', '', 'Protocol TVL is a starting proxy, not token value. Category capture potential, recent TVL momentum and time on the index adjust the estimate. Already-token protocols stay out of the ranking and act as a market sanity check.'));
    hero.append(copy, thesis);
    var metrics = node('section', 'metrics');
    metrics.append(metric('WATCHLIST COVERAGE', data.watchlist_size + ' / ' + data.watchlist_size), metric('RANKED RADAR', data.rows.length), metric('EARLY FINDS BELOW FLOOR', data.early_size), metric('LIVE BENCHMARKS', data.live.length));
    wrap.append(mast, hero, metrics, modelSection(), boardSection(), benchmarkSection());
    var footer = node('footer', 'foot', 'Source snapshot: ' + data.source + ' · Frozen as of ' + data.as_of + '. No network requests are made by this page.');
    wrap.append(footer);
    root.append(wrap);
    root.setAttribute('aria-busy', 'false');
    drawBoard();
  }

  function modelSection() {
    var section = node('section', '');
    var head = node('div', 'section-head');
    var labels = node('div', ''); labels.append(node('div', 'section-kicker', 'Method / 01'), node('h2', '', 'A value model you can audit'));
    head.append(labels, node('span', 'section-kicker', 'Same arithmetic for every row'));
    var panel = node('div', 'model');
    var formula = node('div', 'formula');
    formula.append(node('div', '', 'implied = TVL × base × category × growth × maturity'),
      node('p', '', 'Growth is clamped to ' + data.model.growth_min + '%…' + data.model.growth_max + '%. Maturity rises from ' + data.model.maturity_floor.toFixed(2) + ' to ' + (data.model.maturity_floor + data.model.maturity_range).toFixed(2) + ' over ' + Math.round(data.model.maturity_days / 365) + ' years. Unknown listing age uses ' + data.model.unknown_age_days + ' days.'));
    var weights = node('div', 'weights');
    Object.keys(data.model.category).sort().forEach(function (key) { weights.append(node('span', 'weight', key + ' ' + data.model.category[key].toFixed(2) + '×')); });
    weights.append(node('span', 'weight', 'Other ' + data.model.default_category.toFixed(2) + '×'));
    formula.append(weights);
    var right = node('div', '');
    right.append(node('div', 'section-kicker', 'Why these weights'), node('p', '', 'Higher capture weights go to exchange, credit, derivatives, real-world asset and chain activity, where a token can plausibly coordinate access, fees or security. Lower weights go to curators, allocators and yield aggregation, where value may accrue to underlying strategies instead. These are explicit priors, not facts about future token economics.'), node('p', '', 'The radar is pre-token only: “no token” means DefiLlama records no token in this snapshot; it does not establish that a protocol has none or will launch one.'));
    panel.append(formula, right); section.append(head, panel); return section;
  }

  function field(label, control) {
    var f = node('div', 'field'); var l = node('label', '', label); l.htmlFor = control.id; f.append(l, control); return f;
  }
  function select(id, label, options, current, handler) {
    var s = document.createElement('select'); s.id = id;
    options.forEach(function (o) { var op = node('option', '', o.label); op.value = o.value; op.selected = o.value === current; s.append(op); });
    s.addEventListener('change', function () { handler(s.value); drawBoard(); });
    return field(label, s);
  }
  function boardSection() {
    var section = node('section', '');
    var head = node('div', 'section-head'); var title = node('div', '');
    title.append(node('div', 'section-kicker', 'Ranked board / 02'), node('h2', '', 'Pre-token watch')); 
    head.append(title, node('p', '', 'Select a row to inspect its estimate and practical activity plan.'));
    var toolbar = node('div', 'toolbar');
    var search = document.createElement('input'); search.id = 'search'; search.type = 'search'; search.placeholder = 'Name, slug, chain or category'; search.setAttribute('aria-label', 'Search protocols');
    search.addEventListener('input', function () { state.query = search.value.toLowerCase().trim(); state.limit = 100; drawBoard(); });
    var categories = Array.from(new Set(data.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
    var chains = Array.from(new Set(data.rows.flatMap(function (r) { return r.chains; }))).sort();
    var toggle = document.createElement('label'); toggle.className = 'toggle';
    var check = document.createElement('input'); check.type = 'checkbox'; check.checked = state.watchOnly;
    check.addEventListener('change', function () { state.watchOnly = check.checked; state.limit = 100; drawBoard(); });
    toggle.append(check, document.createTextNode('Watchlist only'));
    toolbar.append(field('SEARCH', search),
      select('category', 'CATEGORY', [{ value: 'all', label: 'All categories' }].concat(categories.map(function (c) { return { value: c, label: c }; })), state.category, function (v) { state.category = v; state.limit = 100; }),
      select('chain', 'CHAIN', [{ value: 'all', label: 'All chains' }].concat(chains.map(function (c) { return { value: c, label: c }; })), state.chain, function (v) { state.chain = v; state.limit = 100; }), toggle);
    var count = node('span', 'shown', ''); count.id = 'shown'; toolbar.append(count);
    var tableWrap = node('div', 'table-wrap'); tableWrap.id = 'table-wrap';
    var detail = node('section', 'detail'); detail.id = 'detail'; detail.hidden = true;
    section.append(head, toolbar, tableWrap, detail); section.id = 'radar-section'; return section;
  }
  function filtered() {
    return data.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.query) {
        var hay = [r.name, r.slug, r.category || '', r.chains.join(' ')].join(' ').toLowerCase();
        if (!hay.includes(state.query)) return false;
      }
      return true;
    }).sort(function (a, b) {
      var av = a[state.sort], bv = b[state.sort];
      if (state.sort === 'age_days') { av = av == null ? Infinity : av; bv = bv == null ? Infinity : bv; }
      if (state.sort === 'change_7d') { av = av == null ? -Infinity : av; bv = bv == null ? -Infinity : bv; }
      return av === bv ? a.rank - b.rank : av < bv ? state.direction : -state.direction;
    });
  }
  function sortable(label, key) {
    var th = node('th', ''); var b = button(label + (state.sort === key ? (state.direction < 0 ? ' ↓' : ' ↑') : ''), function () {
      if (state.sort === key) state.direction *= -1; else { state.sort = key; state.direction = -1; }
      drawBoard();
    }); th.append(b); return th;
  }
  function drawBoard() {
    var target = document.getElementById('table-wrap');
    if (!target) return;
    var list = filtered(); var visible = list.slice(0, state.limit);
    var count = document.getElementById('shown'); if (count) count.textContent = visible.length + ' / ' + list.length + ' protocols';
    target.textContent = '';
    if (!visible.length) { target.append(node('div', 'empty', 'No protocols match these filters.')); return; }
    var table = document.createElement('table');
    var caption = node('caption', 'section-kicker', 'Pre-token estimates ranked by the same transparent value formula.'); caption.style.cssText = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
    var thead = document.createElement('thead'); var hr = document.createElement('tr');
    ['#','Protocol'].forEach(function (x) { hr.append(node('th', '', x)); });
    hr.append(sortable('TVL', 'tvl_usd'), sortable('7d', 'change_7d'), sortable('Age', 'age_days'), sortable('Implied value', 'implied_value_usd'), node('th', '', 'Set'));
    thead.append(hr); var body = document.createElement('tbody');
    visible.forEach(function (r) {
      var tr = node('tr', ''); tr.tabIndex = 0; tr.setAttribute('aria-selected', state.selected === r.slug ? 'true' : 'false');
      tr.addEventListener('click', function () { showDetail(r.slug); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetail(r.slug); } });
      var num = node('td', 'rank', String(r.rank));
      var p = node('td', 'protocol'); p.append(node('b', '', r.name), node('small', '', (r.category || 'Uncategorized') + ' · ' + (r.chains.slice(0, 2).join(', ') || 'chain not specified')));
      var growth = node('td', 'num ' + (r.change_7d == null ? '' : r.change_7d >= 0 ? 'good' : 'bad'), pct(r.change_7d));
      var set = node('td', ''); set.append(node('span', 'badge ' + (r.watchlist ? '' : 'early'), r.watchlist ? 'watchlist' : 'early find'));
      tr.append(num, p, node('td', 'num', shortUsd(r.tvl_usd)), growth, node('td', 'num', age(r.age_days)), node('td', 'num value', shortUsd(r.implied_value_usd)), set);
      body.append(tr);
    });
    table.append(caption, thead, body); target.append(table);
    if (visible.length < list.length) target.append(button('Show ' + Math.min(100, list.length - visible.length) + ' more', function () { state.limit += 100; drawBoard(); }, 'close'));
    if (state.selected) showDetail(state.selected, false);
  }
  function showDetail(slug, scroll) {
    var row = data.rows.find(function (r) { return r.slug === slug; }); if (!row) return;
    state.selected = slug; var panel = document.getElementById('detail'); panel.hidden = false; panel.textContent = '';
    var top = node('div', 'detail-top'); var heading = node('div', '');
    heading.append(node('div', 'section-kicker', 'RANK ' + row.rank + ' · ' + (row.watchlist ? 'WATCHLIST' : 'EARLY FIND')), node('h3', '', row.name), node('div', 'detail-meta', (row.category || 'Uncategorized') + ' · ' + (row.chains.join(', ') || 'chain not specified') + ' · ' + row.slug));
    top.append(heading, button('Close', function () { state.selected = null; panel.hidden = true; drawBoard(); }, 'close'));
    var grid = node('div', 'detail-grid'); var calc = node('div', ''); calc.append(node('h4', '', 'Value breakdown'));
    var eq = node('div', 'equation');
    [['TVL input', usd(row.tvl_usd)], ['Base multiple', row.breakdown.base.toFixed(2) + '×'], ['Category · ' + (row.category || 'Other'), row.breakdown.category_multiplier.toFixed(2) + '×'], ['Growth · ' + pct(row.breakdown.growth_pct), row.breakdown.growth_multiplier.toFixed(3) + '×'], ['Maturity · ' + age(row.age_days), row.breakdown.maturity_multiplier.toFixed(3) + '×'], ['Implied value', usd(row.implied_value_usd)]].forEach(function (pair) { var line = node('div', ''); line.append(node('span', '', pair[0]), node('b', '', pair[1])); eq.append(line); });
    calc.append(eq, node('p', 'detail-meta', 'A snapshot-derived estimate only. It is not a forecast or a claim about future token issuance.'));
    var plan = node('div', ''); plan.append(node('h4', '', 'Activity plan · cost + time')); var steps = document.createElement('ol'); steps.className = 'steps';
    row.farm_steps.forEach(function (text) { steps.append(node('li', '', text)); }); plan.append(steps);
    grid.append(calc, plan); panel.append(top, grid);
    drawBoardSelection();
    if (scroll !== false) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function drawBoardSelection() {
    document.querySelectorAll('#table-wrap tbody tr').forEach(function (tr) {
      var row = data.rows.find(function (r) { return r.rank === Number(tr.firstChild.textContent); });
      tr.setAttribute('aria-selected', row && row.slug === state.selected ? 'true' : 'false');
    });
  }
  function benchmarkSection() {
    var section = node('section', ''); var head = node('div', 'section-head'); var title = node('div', '');
    title.append(node('div', 'section-kicker', 'Sanity check / 03'), node('h2', '', 'Live token benchmarks'));
    head.append(title, node('p', '', 'Already-token protocols are excluded from the radar ranking. Market cap ÷ TVL is observed, not forecast.'));
    var grid = node('div', 'bench-grid');
    data.live.forEach(function (p) { var item = node('article', 'bench'); item.append(node('b', '', p.name), node('span', '', (p.category || 'Other') + ' · mcap / TVL ' + (p.mcap_tvl == null ? 'n/a' : p.mcap_tvl.toFixed(2) + '×')), node('span', '', shortUsd(p.mcap_usd) + ' cap / ' + shortUsd(p.tvl_usd) + ' TVL')); grid.append(item); });
    section.append(head, grid); return section;
  }
  setup();
})();
