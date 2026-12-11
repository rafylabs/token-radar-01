(function () {
  'use strict';
  var data = window.__RADAR__;
  var root = document.getElementById('board');
  if (!root) return;
  if (!data || !Array.isArray(data.rows) || !data.model || !Array.isArray(data.live)) {
    root.setAttribute('aria-busy', 'false');
    var loading = root.querySelector('[role="status"]');
    if (loading) {
      loading.querySelector('h1').textContent = 'Snapshot unavailable.';
      loading.querySelector('p:last-of-type').textContent = 'Regenerate the output and open its dashboard folder. The data.js file must be beside that folder.';
    }
    return;
  }

  var state = { query: '', category: 'all', chain: 'all', watchOnly: false, sort: 'rank', direction: 1, selected: null, limit: 100 };
  var bySlug = new Map(data.rows.map(function (row) { return [row.slug, row]; }));
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
  var whole = new Intl.NumberFormat('en-US');
  var sortLabels = { rank: 'Rank', implied_value_usd: 'Implied value', tvl_usd: 'TVL', change_7d: '7d change', age_days: 'Listing age' };

  function usd(n) { return n == null ? '—' : money.format(n); }
  function shortUsd(n) { return n == null ? '—' : '$' + compact.format(n); }
  function pct(n) { return n == null ? 'Unknown' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function age(n) { return n == null ? 'Unknown' : n >= 365 ? (n / 365).toFixed(1) + 'y' : n + 'd'; }
  function multiplier(n) { return n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + '×'; }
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
  function anchor(label, target) {
    var a = node('a', '', label); a.href = target; return a;
  }
  function metric(label, value, note) {
    var box = node('div', 'metric');
    box.append(node('span', '', label), node('b', '', value), node('small', '', note));
    return box;
  }
  function sectionHead(kicker, title, note) {
    var head = node('div', 'section-head');
    var labels = node('div');
    labels.append(node('div', 'section-kicker', kicker), node('h2', '', title));
    if (note) labels.append(node('p', '', note));
    head.append(labels);
    return head;
  }
  function setup() {
    root.textContent = '';
    var wrap = node('div', 'wrap');
    var mast = node('header', 'mast');
    var brand = node('div', 'brand');
    var name = node('span', '', 'Token Radar'); name.append(node('small', '', '/ 01'));
    var sigil = node('span', 'sigil'); sigil.setAttribute('aria-hidden', 'true');
    brand.append(sigil, name);
    var stamp = node('div', 'stamp');
    stamp.append(node('span', '', 'SNAPSHOT / ' + data.as_of), node('span', 'local-label', 'OFFLINE RESEARCH'));
    mast.append(brand, stamp);

    var hero = node('section', 'hero');
    var copy = node('div');
    var h1 = node('h1', '', 'Before the ticker. '); h1.append(node('span', '', 'Follow the signal.'));
    copy.append(node('div', 'eyebrow', 'The pre-token research board'), h1,
      node('p', 'hero-copy', 'Compare ' + whole.format(data.rows.length) + ' protocols by a consistent TVL-based estimate. Inspect the assumptions, follow the capital, and build an activity plan with the costs in view.'));
    var thesis = node('aside', 'thesis');
    thesis.append(node('span', 'badge pretoken', 'No token recorded'),
      node('p', '', 'Candidates have no token symbol or token ID in the snapshot. This is a research signal; token issuance and rewards are unconfirmed.'),
      anchor('Compare with token benchmarks ↗', '#benchmarks'));
    hero.append(copy, thesis);

    var metrics = node('section', 'metrics'); metrics.setAttribute('aria-label', 'Snapshot overview');
    var covered = data.rows.filter(function (r) { return r.watchlist; }).length;
    var tvl = data.rows.reduce(function (sum, r) { return sum + r.tvl_usd; }, 0);
    metrics.append(metric('Watchlist coverage', covered + ' / ' + data.watchlist_size, 'High-TVL candidates tracked'),
      metric('Combined protocol TVL', shortUsd(tvl), 'Gross sum; may overlap across protocols'),
      metric('Early discoveries', whole.format(data.early_size), 'Below the ' + shortUsd(data.floor_usd) + ' watchlist floor'),
      metric('Token benchmarks', data.live.length, 'Separate market comparison set'));
    wrap.append(mast, hero, metrics, boardSection(), modelSection(), benchmarkSection());
    var footer = node('footer', 'foot');
    footer.append(node('span', '', 'SOURCE / ' + data.source + ' · ' + data.as_of), node('span', '', 'Frozen snapshot · No network requests · Estimates are not price targets'));
    wrap.append(footer); root.append(wrap); root.setAttribute('aria-busy', 'false');
    drawBoard();
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !state.selected) return;
      var panel = document.getElementById('detail');
      var table = document.getElementById('table-wrap');
      if (panel.contains(document.activeElement) || table.contains(document.activeElement)) {
        e.preventDefault(); closeDetail(true);
      }
    });
  }

  function field(label, control, cls) {
    var f = node('div', 'field ' + (cls || ''));
    var l = node('label', '', label); l.htmlFor = control.id;
    f.append(l, control); return f;
  }
  function select(id, label, options, handler) {
    var s = node('select'); s.id = id;
    options.forEach(function (o) { var op = node('option', '', o.label); op.value = o.value; s.append(op); });
    s.addEventListener('change', function () { handler(s.value); state.limit = 100; drawBoard(); });
    return field(label, s, 'select-field');
  }
  function resetFilters() {
    state.query = ''; state.category = 'all'; state.chain = 'all'; state.watchOnly = false; state.limit = 100;
    document.getElementById('search').value = '';
    document.getElementById('category').value = 'all';
    document.getElementById('chain').value = 'all';
    document.getElementById('watchlist').checked = false;
    drawBoard(); document.getElementById('search').focus();
  }
  function boardSection() {
    var section = node('section'); section.id = 'radar-section';
    var head = sectionHead('01 / Opportunity radar', 'Pre-token watch', 'Select a protocol to inspect its valuation and activity plan.');
    head.querySelector('h2').className = 'board-title';
    head.querySelector('h2').append(node('span', 'badge pretoken', data.rows.length + ' candidates'));
    head.append(anchor('View methodology ↗', '#methodology'));
    var toolbar = node('div', 'toolbar'); toolbar.setAttribute('role', 'search'); toolbar.setAttribute('aria-label', 'Filter protocols');
    var search = node('input'); search.id = 'search'; search.type = 'search'; search.placeholder = 'Name, chain, category…';
    search.addEventListener('input', function () { state.query = search.value.toLowerCase().trim(); state.limit = 100; drawBoard(); });
    var categories = Array.from(new Set(data.rows.map(function (r) { return r.category || 'Uncategorized'; }))).sort();
    var chains = Array.from(new Set(data.rows.flatMap(function (r) { return r.chains; }))).sort();
    var toggle = node('label', 'toggle');
    var check = node('input'); check.type = 'checkbox'; check.id = 'watchlist';
    check.addEventListener('change', function () { state.watchOnly = check.checked; state.limit = 100; drawBoard(); });
    toggle.append(check, document.createTextNode('Watchlist only'));
    toolbar.append(field('SEARCH PROTOCOLS', search, 'search-field'),
      select('category', 'CATEGORY', [{ value: 'all', label: 'All categories' }].concat(categories.map(function (c) { return { value: c, label: c }; })), function (v) { state.category = v; }),
      select('chain', 'CHAIN', [{ value: 'all', label: 'All chains' }].concat(chains.map(function (c) { return { value: c, label: c }; })), function (v) { state.chain = v; }),
      toggle, button('Reset', resetFilters, 'reset'));
    var meta = node('div', 'table-meta');
    var count = node('span'); count.id = 'shown'; count.setAttribute('role', 'status'); count.setAttribute('aria-live', 'polite');
    var legend = node('span', '', 'ROW BAR / '); legend.append(node('strong', '', 'Implied value ÷ TVL'), document.createTextNode(' · full track = 1×'));
    meta.append(count, legend);
    var tableWrap = node('div', 'table-wrap'); tableWrap.id = 'table-wrap';
    tableWrap.tabIndex = 0; tableWrap.setAttribute('role', 'region'); tableWrap.setAttribute('aria-label', 'Ranked protocol table; scroll for more rows and columns');
    var bottom = node('div', 'board-bottom');
    bottom.append(node('span', '', 'Enter or Space to inspect · Esc to close'));
    var more = button('Show more', function () { state.limit += 100; drawBoard(); }, 'more'); more.id = 'show-more'; bottom.append(more);
    var detail = node('section', 'detail'); detail.id = 'detail'; detail.hidden = true; detail.tabIndex = -1;
    detail.setAttribute('aria-labelledby', 'detail-title');
    section.append(head, toolbar, meta, tableWrap, bottom, detail); return section;
  }
  function filtered() {
    return data.rows.filter(function (r) {
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Uncategorized') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      return !state.query || [r.name, r.slug, r.category || '', r.chains.join(' ')].join(' ').toLowerCase().includes(state.query);
    }).sort(function (a, b) {
      var av = a[state.sort], bv = b[state.sort];
      if (av == null || bv == null) return av == null && bv == null ? a.rank - b.rank : av == null ? 1 : -1;
      return av === bv ? a.rank - b.rank : (av < bv ? -1 : 1) * state.direction;
    });
  }
  function sortable(label, key) {
    var th = node('th', key === 'rank' ? 'rank' : 'num'); th.scope = 'col';
    var active = state.sort === key;
    th.setAttribute('aria-sort', active ? state.direction === 1 ? 'ascending' : 'descending' : 'none');
    var b = button(label, function () {
      if (state.sort === key) state.direction *= -1;
      else { state.sort = key; state.direction = key === 'rank' ? 1 : -1; }
      drawBoard();
    });
    b.dataset.sort = key;
    b.setAttribute('aria-label', 'Sort by ' + sortLabels[key] + (active ? (state.direction === 1 ? ', currently ascending' : ', currently descending') : ''));
    var mark = node('span', 'sort-mark', active ? state.direction === 1 ? '↑' : '↓' : '↕'); mark.setAttribute('aria-hidden', 'true');
    b.append(mark); th.append(b); return th;
  }
  function categoryClass(category) {
    if (/lend|cdp|collateral/i.test(category)) return 'credit';
    if (/dex|perp|derivative/i.test(category)) return 'market';
    if (/yield|curator|allocator|restak/i.test(category)) return 'yield';
    if (/rwa/i.test(category)) return 'real';
    return '';
  }
  function tableRows() { return Array.from(document.querySelectorAll('#table-wrap tbody tr')); }
  function focusRow(slug) {
    var row = tableRows().find(function (tr) { return tr.dataset.slug === slug; });
    if (row) row.focus({ preventScroll: true });
    else document.getElementById('table-wrap').focus({ preventScroll: true });
  }
  function drawBoard() {
    var target = document.getElementById('table-wrap'); if (!target) return;
    var active = document.activeElement;
    var focusSort = target.contains(active) && active.dataset ? active.dataset.sort : null;
    var focusSlug = target.contains(active) && active.dataset ? active.dataset.slug : null;
    var list = filtered(); var visible = list.slice(0, state.limit);
    if (state.selected && !list.some(function (r) { return r.slug === state.selected; })) closeDetail(false);
    document.getElementById('shown').textContent = whole.format(visible.length) + ' of ' + whole.format(list.length) + ' candidates · ' + sortLabels[state.sort] + (state.direction === 1 ? ' ↑' : ' ↓');
    var more = document.getElementById('show-more');
    more.hidden = visible.length >= list.length;
    more.textContent = 'Show ' + Math.min(100, list.length - visible.length) + ' more';
    if (more.hidden && active === more) target.focus({ preventScroll: true });
    target.textContent = '';
    if (!visible.length) {
      var empty = node('div', 'empty');
      empty.append(node('b', '', 'No matching protocols'), node('p', '', 'Try a broader search or reset the category, chain and watchlist filters.'), button('Reset filters', resetFilters, 'reset'));
      target.append(empty); return;
    }
    var table = node('table');
    var caption = node('caption', 'sr-only', 'Pre-token candidates. Values are model estimates. The compact row bar shows implied value as a proportion of protocol TVL. Select a row with Enter or Space for details.');
    var thead = node('thead'); var hr = node('tr');
    var protocolHead = node('th', '', 'Protocol / set'); protocolHead.scope = 'col';
    var categoryHead = node('th', '', 'Category'); categoryHead.scope = 'col';
    hr.append(sortable('Rank', 'rank'), protocolHead, categoryHead, sortable('TVL', 'tvl_usd'), sortable('7d TVL', 'change_7d'), sortable('Listed', 'age_days'), sortable('Implied value', 'implied_value_usd'));
    thead.append(hr); var body = node('tbody');
    visible.forEach(function (r) {
      var tr = node('tr'); tr.tabIndex = 0; tr.dataset.slug = r.slug;
      tr.setAttribute('aria-selected', state.selected === r.slug ? 'true' : 'false');
      tr.setAttribute('aria-controls', 'detail'); tr.setAttribute('aria-expanded', state.selected === r.slug ? 'true' : 'false');
      tr.setAttribute('aria-label', 'Rank ' + r.rank + ': ' + r.name + '. Inspect value and activity plan.');
      tr.addEventListener('click', function () { showDetail(r.slug); });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetail(r.slug); }
      });
      var protocol = node('td', 'protocol');
      var sub = node('div', 'protocol-meta');
      sub.append(node('span', 'badge ' + (r.watchlist ? '' : 'early'), r.watchlist ? 'Watchlist' : 'Early find'), node('span', '', r.chains.slice(0, 2).join(', ') || 'Chain unspecified'));
      if (r.chains.length > 2) sub.append(node('span', '', '+' + (r.chains.length - 2)));
      protocol.append(node('b', '', r.name), sub);
      var category = node('td'); category.append(node('span', 'category ' + categoryClass(r.category || ''), r.category || 'Uncategorized'));
      var tvlCell = node('td', 'num', shortUsd(r.tvl_usd)); tvlCell.title = usd(r.tvl_usd);
      var growth = node('td', 'num ' + (r.change_7d == null || r.change_7d === 0 ? 'neutral' : r.change_7d > 0 ? 'good' : 'bad'));
      var glyph = node('span', 'change-glyph', r.change_7d == null ? '—' : r.change_7d > 0 ? '▲' : r.change_7d < 0 ? '▼' : '·'); glyph.setAttribute('aria-hidden', 'true');
      growth.append(glyph, document.createTextNode(r.change_7d == null ? 'n/a' : pct(r.change_7d)));
      var ageCell = node('td', 'num neutral', age(r.age_days));
      ageCell.title = r.age_days == null ? 'Listing date unavailable; model assumes ' + data.model.unknown_age_days + ' days' : r.age_days + ' days since index listing; not protocol launch age';
      var value = node('td', 'num value'); value.append(node('b', '', shortUsd(r.implied_value_usd))); value.title = usd(r.implied_value_usd);
      var ratio = r.tvl_usd > 0 ? r.implied_value_usd / r.tvl_usd : null;
      var mini = node('div', 'ratio-mini');
      var rail = node('span', 'value-rail'); rail.setAttribute('aria-hidden', 'true');
      var fill = node('span', 'value-fill'); fill.style.width = ratio == null ? '0%' : Math.min(100, ratio * 100) + '%'; rail.append(fill);
      mini.append(rail, node('span', '', ratio == null ? 'TVL n/a' : ratio.toFixed(2) + '× TVL'));
      value.append(mini);
      tr.append(node('td', 'rank', r.rank), protocol, category, tvlCell, growth, ageCell, value); body.append(tr);
    });
    table.append(caption, thead, body); target.append(table);
    if (focusSort) {
      var next = Array.from(target.querySelectorAll('th button')).find(function (b) { return b.dataset.sort === focusSort; });
      if (next) next.focus({ preventScroll: true });
    } else if (focusSlug) focusRow(focusSlug);
  }

  function factor(list, label, value, explanation) {
    var item = node('div', 'factor'); var amount = node('dd', '', value);
    item.append(node('dt', '', label), amount, node('p', '', explanation)); list.append(item); return amount;
  }
  function planStep(text) {
    var li = node('li'); var separator = text.indexOf(' · ');
    var label = separator < 0 ? 'Activity' : text.slice(0, separator);
    var content = separator < 0 ? text : text.slice(separator + 3);
    var costAt = content.indexOf(' Cost: '); var timeAt = content.indexOf(' Time: ');
    li.append(node('span', 'step-label', label), node('p', 'step-copy', costAt < 0 ? content : content.slice(0, costAt)));
    if (costAt >= 0) {
      var budget = node('div', 'step-budget');
      budget.append(node('span', '', content.slice(costAt + 1, timeAt < 0 ? content.length : timeAt)));
      if (timeAt >= 0) budget.append(node('span', '', content.slice(timeAt + 1)));
      li.append(budget);
    }
    return li;
  }
  function showDetail(slug) {
    var row = bySlug.get(slug); if (!row) return;
    state.selected = slug;
    var panel = document.getElementById('detail'); panel.hidden = false; panel.textContent = '';
    var top = node('div', 'detail-top'); var heading = node('div');
    var title = node('h3', '', row.name); title.id = 'detail-title';
    heading.append(node('div', 'eyebrow', 'Rank ' + row.rank + ' / ' + data.rows.length + ' · ' + (row.watchlist ? 'Watchlist' : 'Early discovery')), title,
      node('p', 'detail-meta', (row.category || 'Uncategorized') + ' · ' + (row.chains.join(', ') || 'Chain unspecified') + ' · ' + row.slug));
    var summary = node('div', 'detail-summary');
    var value = node('div', 'detail-value');
    value.append(node('span', '', 'Implied protocol value'), node('b', '', usd(row.implied_value_usd)), node('span', 'badge pretoken', 'No token recorded'));
    var close = button('Close ×', function () { closeDetail(true); }, 'close'); close.setAttribute('aria-label', 'Close protocol detail');
    summary.append(value, close); top.append(heading, summary);
    var grid = node('div', 'detail-grid'); var calc = node('div');
    calc.append(node('h4', '', 'Why this valuation'));
    var list = node('dl', 'factor-list'); var b = row.breakdown;
    factor(list, '01 / TVL input', usd(row.tvl_usd), 'Capital recorded in the snapshot; TVL is a starting proxy for protocol activity.');
    factor(list, '02 / Base TVL weight', multiplier(b.base), 'The model starts at ' + (b.base * 100).toFixed(0) + '% of TVL, before category, momentum and listing-age adjustments.');
    factor(list, '03 / Category prior', multiplier(b.category_multiplier), (row.category || 'Uncategorized') + (Object.prototype.hasOwnProperty.call(data.model.category, row.category) ? ' uses an explicit category weight.' : ' uses the default category weight.') + ' This is an assumption about capture potential, not observed token revenue.');
    var growthNote = row.change_7d == null ? '7d TVL change is unavailable; the model uses 0% (a neutral 1× factor).' : 'Raw 7d TVL change: ' + pct(row.change_7d) + '. ' + (row.change_7d === b.growth_pct ? 'No clamp applied.' : 'Clamped to ' + pct(b.growth_pct) + ' for this calculation.');
    growthNote += ' Formula: 1 + (' + pct(b.growth_pct) + ' ÷ 100) × ' + data.model.growth_weight + '.';
    // growth_pct is stored in percentage points; the displayed formula keeps its numeric input explicit.
    growthNote = growthNote.replace('(' + pct(b.growth_pct) + ' ÷ 100)', '(' + b.growth_pct + ' ÷ 100)');
    factor(list, '04 / TVL momentum', multiplier(b.growth_multiplier), growthNote).title = String(b.growth_multiplier);
    var ageNote = row.age_days == null ? 'Listing age is unavailable; the model substitutes ' + data.model.unknown_age_days + ' days.' : whole.format(row.age_days) + ' days since index listing; this is not a verified launch date.';
    ageNote += ' The factor rises from ' + multiplier(data.model.maturity_floor) + ' to ' + multiplier(data.model.maturity_floor + data.model.maturity_range) + ' over ' + whole.format(data.model.maturity_days) + ' days.';
    factor(list, '05 / Listing maturity', multiplier(b.maturity_multiplier), ageNote).title = String(b.maturity_multiplier);
    var equation = node('div', 'equation');
    equation.append(node('code', '', usd(row.tvl_usd) + ' × ' + [b.base, b.category_multiplier, b.growth_multiplier, b.maturity_multiplier].map(function (n) { return n.toFixed(4).replace(/0+$/, '').replace(/\.$/, ''); }).join(' × ')), node('b', '', '= ' + usd(row.implied_value_usd)));
    var ratio = row.tvl_usd > 0 ? row.implied_value_usd / row.tvl_usd : null;
    calc.append(list, equation, node('p', 'model-note', (ratio == null ? 'Value/TVL is undefined at zero TVL.' : 'Effective value / TVL: ' + ratio.toFixed(4) + '×.') + ' Rank is the order of modeled values across all candidates, independent of your filters. Factors above are displayed rounded; the estimate uses their full precision, rounded to a whole dollar and bounded to $1–$100T.'));
    var plan = node('div'); plan.append(node('h4', '', 'Activity plan / estimated cost + time'));
    var steps = node('ol', 'steps');
    row.farm_steps.forEach(function (text) {
      if (text.indexOf('Planning total · ') === 0) return;
      steps.append(planStep(text));
    });
    plan.append(steps);
    var total = row.farm_steps.find(function (text) { return text.indexOf('Planning total · ') === 0; });
    if (total) {
      var totalBox = node('div', 'plan-total'); totalBox.append(node('b', '', 'Planning total'), document.createTextNode(total.slice('Planning total · '.length))); plan.append(totalBox);
    }
    plan.append(node('p', 'model-note', 'Activities depend on current product support and eligibility. Review official terms before acting; this snapshot does not verify rewards or future token issuance.'));
    grid.append(calc, plan); panel.append(top, grid); drawBoardSelection();
    panel.focus({ preventScroll: true });
    panel.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
  function closeDetail(restoreFocus) {
    var slug = state.selected; state.selected = null;
    document.getElementById('detail').hidden = true; drawBoardSelection();
    if (restoreFocus) focusRow(slug);
  }
  function drawBoardSelection() {
    tableRows().forEach(function (tr) {
      var selected = tr.dataset.slug === state.selected;
      tr.setAttribute('aria-selected', selected ? 'true' : 'false');
      tr.setAttribute('aria-expanded', selected ? 'true' : 'false');
    });
  }

  function modelSection() {
    var section = node('section'); section.id = 'methodology';
    var head = sectionHead('02 / Methodology', 'Same inputs. Visible assumptions.', 'The ranking is a research framework, not a forecast of token price or launch probability.');
    var panel = node('div', 'model'); var left = node('div');
    left.append(node('div', 'formula', 'Value = TVL × base × category × momentum × maturity'),
      node('p', '', 'Base: ' + multiplier(data.model.base) + '. Momentum = 1 + (7d change ÷ 100) × ' + data.model.growth_weight + ', with change clamped to ' + data.model.growth_min + '%…' + data.model.growth_max + '%. Unknown change uses 0%. Listing maturity rises from ' + multiplier(data.model.maturity_floor) + ' to ' + multiplier(data.model.maturity_floor + data.model.maturity_range) + ' over ' + whole.format(data.model.maturity_days) + ' days; unknown age uses ' + data.model.unknown_age_days + ' days.'));
    var weights = node('div', 'weights');
    Object.keys(data.model.category).sort().forEach(function (key) { weights.append(node('span', 'weight', key + ' ' + multiplier(data.model.category[key]))); });
    weights.append(node('span', 'weight', 'Other ' + multiplier(data.model.default_category))); left.append(weights);
    var right = node('div');
    right.append(node('h3', '', 'Read the estimate in context'),
      node('p', '', 'Exchange, credit, chain and real-world asset categories receive higher capture priors. Curators and yield aggregators receive lower weights because value may accrue to their underlying strategies. These choices are explicit model assumptions.'),
      node('p', '', 'The green row bar compares implied value with TVL on a fixed 1× track. It shows the model’s effective multiple, not confidence or expected return. Open any protocol to see the actual inputs, missing-data defaults and activity budget.'),
      node('p', '', 'Token status comes only from the snapshot’s symbol and token-ID fields. No token recorded does not establish a token launch or reward entitlement. Token benchmarks below are a separate comparison set.'));
    panel.append(left, right); section.append(head, panel); return section;
  }
  function benchmarkSection() {
    var section = node('section'); section.id = 'benchmarks';
    var head = sectionHead('03 / Market context', 'Token benchmarks', 'Token identifiers are recorded for these protocols. Market cap / TVL is a snapshot observation, distinct from the candidate estimates.');
    head.append(node('span', 'badge live', 'Token recorded'));
    var grid = node('div', 'bench-grid');
    data.live.forEach(function (p) {
      var item = node('article', 'bench'); var top = node('div', 'bench-top');
      top.append(node('b', '', p.name), node('span', 'badge live', p.symbol || 'Token')); item.append(top);
      var ratio = node('div', 'bench-ratio', p.mcap_tvl == null ? 'n/a' : p.mcap_tvl.toFixed(2) + '×'); ratio.append(node('small', '', 'MCAP / TVL'));
      item.append(ratio, node('span', '', p.category || 'Uncategorized'), node('span', '', shortUsd(p.mcap_usd) + ' market cap · ' + shortUsd(p.tvl_usd) + ' TVL')); grid.append(item);
    });
    if (!data.live.length) grid.append(node('p', 'detail-meta', 'No token benchmarks are available in this snapshot.'));
    section.append(head, grid); return section;
  }
  setup();
})();
