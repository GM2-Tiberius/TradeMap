/*
  TradeMap - app logic
  1. Index recipes by reagent (usedIn) and by output (madeBy).
  2. Focus view: selected item in the middle, what it crafts flows right, what it is made from flows left.
  3. Whole map view: every recipe for the enabled professions as one force graph.
  4. Side panel lists the same recipes as text, with every item name clickable.
  5. State (item, mode, depth, professions) lives in the URL hash so links can be shared.
*/
(function () {
  'use strict';

  const D = window.GLS_CRAFT_DATA;
  const $ = (s) => document.querySelector(s);
  if (!D || typeof d3 === 'undefined') {
    document.body.innerHTML = '<p style="padding:40px">Could not load ' +
      (D ? 'the D3 library (check your connection).' : 'data/recipes.js. Run tools/build_data.py first.') + '</p>';
    return;
  }

  // ---------- Data indexes ----------
  const ITEMS = D.items;
  const PROFS = D.professions;
  const RECIPES = D.recipes;
  const PROF_IDS = Object.keys(PROFS).sort((a, b) => PROFS[a].n.localeCompare(PROFS[b].n));
  const usedIn = new Map();
  const madeBy = new Map();
  const recipeById = new Map();
  const push = (m, k, v) => { const a = m.get(k); if (a) { if (!a.includes(v)) a.push(v); } else m.set(k, [v]); };

  RECIPES.forEach((r) => {
    r.p = String(r.p);
    recipeById.set(r.id, r);
    r.r.forEach(([it]) => push(usedIn, it, r));
    if (r.o) push(madeBy, r.o[0], r);
  });

  const outKey = (r) => (r.o ? 'i' + r.o[0] : 's' + r.id);
  const keyKind = (k) => k[0];
  const keyId = (k) => +k.slice(1);
  const itemName = (id) => (ITEMS[id] ? ITEMS[id].n : 'Item ' + id);
  const itemQ = (id) => (ITEMS[id] ? ITEMS[id].q : 1);
  const keyName = (k) => (keyKind(k) === 'i' ? itemName(keyId(k)) : (recipeById.get(keyId(k)) || {}).n || k);
  const keyQ = (k) => (keyKind(k) === 'i' ? itemQ(keyId(k)) : 2);
  const usesOf = (k) => (keyKind(k) === 'i' ? usedIn.get(keyId(k)) || [] : []);
  const sourcesOf = (k) => (keyKind(k) === 'i' ? madeBy.get(keyId(k)) || [] : [recipeById.get(keyId(k))].filter(Boolean));
  const profColor = (p) => (PROFS[p] ? PROFS[p].c : '#5b5f66');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- State ----------
  const state = {
    sel: null,
    picked: false,
    panel: null,
    expanded: new Set(),
    mode: 'uses',
    depth: 1,
    view: 'focus',
    profs: new Set(PROF_IDS),
  };

  // No professions selected means no filter: show everything.
  const profOn = (r) => state.profs.size === 0 || state.profs.has(r.p);
  const allOn = () => state.profs.size === PROF_IDS.length;

  function writeHash(push) {
    const h = [];
    if (state.sel && state.picked) h.push((keyKind(state.sel) === 'i' ? 'item=' : 'spell=') + keyId(state.sel));
    if (state.mode !== 'uses') h.push('m=' + state.mode);
    if (state.depth !== 1) h.push('d=' + state.depth);
    if (state.view === 'whole') h.push('v=whole');
    if (state.profs.size !== PROF_IDS.length) h.push('p=' + [...state.profs].join('.'));
    const s = '#' + h.join('&');
    if (s === location.hash) return;
    if (push) history.pushState(null, '', s); else history.replaceState(null, '', s);
  }

  function readHash() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (q.get('item') && ITEMS[q.get('item')]) { state.sel = 'i' + q.get('item'); state.picked = true; }
    else if (q.get('spell') && recipeById.has(+q.get('spell'))) { state.sel = 's' + q.get('spell'); state.picked = true; }
    state.mode = ['uses', 'source', 'both'].includes(q.get('m')) ? q.get('m') : 'uses';
    state.depth = q.get('d') === '2' ? 2 : 1;
    state.view = q.get('v') === 'whole' || !(q.get('item') || q.get('spell')) ? 'whole' : 'focus';
    if (q.has('p')) state.profs = new Set(q.get('p').split('.').filter((p) => PROFS[p]));
  }

  function defaultSel() {
    const linen = Object.keys(ITEMS).find((id) => ITEMS[id].n === 'Linen Cloth');
    if (linen) return 'i' + linen;
    let best = null; let n = -1;
    usedIn.forEach((v, k) => { if (v.length > n) { n = v.length; best = k; } });
    return best !== null ? 'i' + best : null;
  }

  // ---------- Search ----------
  const searchList = Object.keys(ITEMS).map((id) => ({
    id: +id, n: ITEMS[id].n, l: ITEMS[id].n.toLowerCase(), u: (usedIn.get(+id) || []).length,
  }));
  const searchEl = $('#search');
  const resultsEl = $('#results');
  let resultIdx = 0;
  let results = [];

  function runSearch() {
    const q = searchEl.value.trim().toLowerCase();
    if (!q) { resultsEl.hidden = true; return; }
    results = searchList
      .map((it) => {
        let s = -1;
        if (it.l === q) s = 0;
        else if (it.l.startsWith(q)) s = 1;
        else if (it.l.includes(' ' + q)) s = 2;
        else if (it.l.includes(q)) s = 3;
        return [s, it];
      })
      .filter((x) => x[0] >= 0)
      .sort((a, b) => a[0] - b[0] || b[1].u - a[1].u || a[1].n.localeCompare(b[1].n))
      .slice(0, 30)
      .map((x) => x[1]);
    resultIdx = 0;
    resultsEl.innerHTML = results.length
      ? results.map((it, i) => '<li data-i="' + i + '" class="' + (i === 0 ? 'act' : '') + '"><span class="q' + itemQ(it.id) + '">' +
          esc(it.n) + '</span><span class="cnt">' + (it.u ? 'used in ' + it.u : 'crafted') + '</span></li>').join('')
      : '<li class="none">No matching item</li>';
    resultsEl.hidden = false;
  }

  function pickResult(i) {
    const it = results[i];
    if (!it) return;
    resultsEl.hidden = true;
    searchEl.value = '';
    searchEl.blur();
    select('i' + it.id);
  }

  searchEl.addEventListener('input', runSearch);
  searchEl.addEventListener('keydown', (e) => {
    if (resultsEl.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      resultIdx = Math.max(0, Math.min(results.length - 1, resultIdx + (e.key === 'ArrowDown' ? 1 : -1)));
      resultsEl.querySelectorAll('li').forEach((li, i) => li.classList.toggle('act', i === resultIdx));
      const act = resultsEl.querySelector('.act');
      if (act) act.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { pickResult(resultIdx); }
    else if (e.key === 'Escape') { resultsEl.hidden = true; }
  });
  resultsEl.addEventListener('mousedown', (e) => {
    const li = e.target.closest('li[data-i]');
    if (li) { e.preventDefault(); pickResult(+li.dataset.i); }
  });
  searchEl.addEventListener('blur', () => setTimeout(() => { resultsEl.hidden = true; }, 100));
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== searchEl) { e.preventDefault(); searchEl.focus(); }
  });

  // ---------- Controls ----------
  function bindSeg(id, key, parse) {
    const el = $(id);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      state[key] = parse(b.dataset.v);
      if (state.view === 'whole') state.view = 'focus';
      resetExpansion();
      render(false);
    });
  }
  bindSeg('#mode', 'mode', (v) => v);
  bindSeg('#depth', 'depth', (v) => +v);

  $('#back').addEventListener('click', () => { state.view = 'whole'; render(true); });
  $('#wholemap').addEventListener('click', () => {
    state.view = state.view === 'whole' ? 'focus' : 'whole';
    render(true);
  });
  $('#profAll').addEventListener('click', () => { state.profs = new Set(PROF_IDS); render(false); });
  $('#profNone').addEventListener('click', () => { state.profs = new Set(); render(false); });

  $('#profs').addEventListener('click', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    const p = c.dataset.p;
    if (allOn()) state.profs = new Set([p]);
    else if (state.profs.has(p)) state.profs.delete(p);
    else state.profs.add(p);
    render(false, false, state.view === 'focus');
  });

  // Children of a node in one direction: +1 = what it crafts, -1 = what it is made from.
  function childKeys(k, side) {
    const out = [];
    if (side > 0) usesOf(k).filter(profOn).forEach((r) => out.push(outKey(r)));
    else sourcesOf(k).filter(profOn).forEach((r) => r.r.forEach(([id]) => out.push('i' + id)));
    return [...new Set(out)];
  }

  // Root starts open; "2 steps" also opens every direct child.
  function resetExpansion() {
    state.expanded = new Set(state.sel ? [state.sel] : []);
    state.panel = null;
    if (state.depth === 2 && state.sel) {
      const sides = state.mode === 'both' ? [1, -1] : state.mode === 'uses' ? [1] : [-1];
      sides.forEach((s) => childKeys(state.sel, s).forEach((k) => state.expanded.add(k)));
    }
  }

  function select(key) {
    if (!key) return;
    state.sel = key;
    state.picked = true;
    state.view = 'focus';
    resetExpansion();
    render(true);
  }

  // Same click opens and closes a node's recipes in place.
  function toggle(key) {
    state.panel = key;
    const opening = !state.expanded.has(key);
    if (opening) state.expanded.add(key); else state.expanded.delete(key);
    render(false, false, true);
    if (opening) fit(true);
  }

  const onHash = () => { readHash(); if (!state.sel) state.sel = defaultSel(); resetExpansion(); render(false, true); };
  window.addEventListener('hashchange', onHash);
  window.addEventListener('popstate', onHash);

  // ---------- Graph setup ----------
  const svg = d3.select('#graph');
  const root = svg.append('g');
  const gLinks = root.append('g');
  const gQty = root.append('g');
  const gNodes = root.append('g');
  svg.append('defs').append('marker')
    .attr('id', 'arrow').attr('viewBox', '0 -4 8 8').attr('refX', 8).attr('refY', 0)
    .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto')
    .append('path').attr('d', 'M0,-4L8,0L0,4').attr('fill', '#777');

  const zoom = d3.zoom().scaleExtent([0.05, 4]).on('zoom', (e) => root.attr('transform', e.transform));
  svg.call(zoom).on('dblclick.zoom', null);
  $('#zin').addEventListener('click', () => svg.transition().duration(200).call(zoom.scaleBy, 1.3));
  $('#zout').addEventListener('click', () => svg.transition().duration(200).call(zoom.scaleBy, 1 / 1.3));
  $('#zfit').addEventListener('click', () => fit(true));

  let sim = null;
  let curNodes = [];
  const tip = $('#tip');

  function fit(animate) {
    if (!curNodes.length) return;
    const box = svg.node().getBoundingClientRect();
    const pad = 60;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    curNodes.forEach((n) => {
      const lw = n.labelW || 0;
      x0 = Math.min(x0, n.x - n.r - (n.side < 0 ? lw : 0));
      x1 = Math.max(x1, n.x + n.r + (n.side >= 0 ? lw : 0));
      y0 = Math.min(y0, n.y - n.r - 16);
      y1 = Math.max(y1, n.y + n.r + 8);
    });
    const w = Math.max(1, x1 - x0); const h = Math.max(1, y1 - y0);
    // Item view never shrinks below readable text: long lists start at the top and scroll.
    const minK = state.view === 'focus' ? 1 : 0.05;
    const fitK = Math.min(1.6, (box.width - pad * 2) / w, (box.height - pad * 2) / h);
    const k = Math.max(minK, fitK);
    const ty = fitK < minK ? pad - k * y0 : box.height / 2 - k * (y0 + h / 2);
    const t = d3.zoomIdentity.translate(box.width / 2 - k * (x0 + w / 2), ty).scale(k);
    (animate ? svg.transition().duration(400) : svg).call(zoom.transform, t);
  }

  // Node color: profession of the recipe that makes it (first enabled maker), gray for raw materials.
  function nodeProf(key, viaRecipe) {
    if (viaRecipe) return viaRecipe.p;
    const makers = sourcesOf(key).filter(profOn);
    return makers.length ? makers[0].p : null;
  }

  function nodeRadius(key) {
    const n = usesOf(key).length + sourcesOf(key).length;
    return Math.min(18, 5 + Math.sqrt(n) * 2);
  }

  // ---------- Focus graph ----------
  const NODE_CAP = 700;

  function buildFocus() {
    const nodes = new Map();
    const links = new Map();
    let capped = false;
    const center = state.sel;

    const addNode = (key, depth, side, recipe, parent) => {
      let n = nodes.get(key);
      if (!n) {
        if (nodes.size >= NODE_CAP) { capped = true; return null; }
        n = { key, depth, side, parent, prof: nodeProf(key, recipe), r: Math.max(7, nodeRadius(key)) };
        nodes.set(key, n);
      }
      return n;
    };
    const addLink = (s, t, r, qty) => {
      const k = s + '>' + t + '>' + r.id;
      if (!links.has(k)) links.set(k, { source: s, target: t, recipe: r, qty });
    };

    const c = addNode(center, 0, 0, null);
    c.r = 16;
    c.center = true;

    const sides = state.mode === 'both' ? [1, -1] : state.mode === 'uses' ? [1] : [-1];
    // Walk outward from the root, opening only nodes the user has expanded.
    sides.forEach((side) => {
      let frontier = [center];
      const walked = new Set([center]);
      while (frontier.length) {
        const next = [];
        frontier.forEach((k) => {
          if (!state.expanded.has(k)) return;
          const d = nodes.get(k).depth + 1;
          const recs = (side > 0 ? usesOf(k) : sourcesOf(k)).filter(profOn);
          recs.forEach((r) => {
            if (side > 0) {
              const ok = outKey(r);
              if (!addNode(ok, d, side, r, k)) return;
              const q = (r.r.find((x) => 'i' + x[0] === k) || [0, 1])[1];
              addLink(k, ok, r, q);
              if (!walked.has(ok)) { walked.add(ok); next.push(ok); }
            } else {
              r.r.forEach(([rid, cnt]) => {
                const rk = 'i' + rid;
                if (!addNode(rk, d, side, null, k)) return;
                addLink(rk, k, r, cnt);
                if (!walked.has(rk)) { walked.add(rk); next.push(rk); }
              });
            }
          });
        });
        frontier = next;
      }
    });
    // Mark which nodes can open (+) or are open (-).
    nodes.forEach((n) => {
      const dirs = n.center ? sides : [n.side];
      n.kids = dirs.some((s) => childKeys(n.key, s).length > 0);
      n.open = state.expanded.has(n.key);
    });
    return { nodes: [...nodes.values()], links: [...links.values()], capped };
  }

  // ---------- Whole map ----------
  function buildWhole() {
    const nodes = new Map();
    const links = [];
    const deg = new Map();
    const add = (k) => {
      if (!nodes.has(k)) nodes.set(k, { key: k, depth: 0, side: 1, prof: null, r: 4 });
      deg.set(k, (deg.get(k) || 0) + 1);
      return nodes.get(k);
    };
    RECIPES.filter(profOn).forEach((r) => {
      const o = outKey(r);
      add(o).prof = r.p;
      r.r.forEach(([rid, cnt]) => { add('i' + rid); links.push({ source: 'i' + rid, target: o, recipe: r, qty: cnt }); });
    });
    const arr = [...nodes.values()];
    arr.forEach((n) => {
      if (!n.prof) n.prof = nodeProf(n.key, null);
      n.r = Math.min(16, 3 + Math.sqrt(deg.get(n.key)) * 1.6);
      n.deg = deg.get(n.key);
    });
    const ranked = arr.slice().sort((a, b) => b.deg - a.deg);
    const showN = Math.min(80, Math.ceil(arr.length * 0.12));
    ranked.slice(0, showN).forEach((n) => { n.label = true; });
    if (state.sel && nodes.has(state.sel)) { nodes.get(state.sel).center = true; nodes.get(state.sel).label = true; }
    return { nodes: arr, links, capped: false };
  }

  // ---------- Draw ----------
  function edgePath(d) {
    const sx = d.source.x; const sy = d.source.y; const tx = d.target.x; const ty = d.target.y;
    if (state.view === 'whole') return 'M' + sx + ',' + sy + 'L' + tx + ',' + ty;
    const mx = (sx + tx) / 2;
    return 'M' + sx + ',' + sy + 'C' + mx + ',' + sy + ' ' + mx + ',' + ty + ' ' + tx + ',' + ty;
  }

  // Item view layout: one column per step, children grouped beside their parent,
  // sorted by profession then name, never overlapping.
  function layoutFocus(nodes, byKey) {
    const GAP = 30;
    const COLX = 320;
    const profName = (n) => (n.prof && PROFS[n.prof] ? PROFS[n.prof].n : '~');
    const cols = new Map();
    nodes.forEach((n) => {
      const c = n.center ? 0 : n.side * n.depth;
      if (!cols.has(c)) cols.set(c, []);
      cols.get(c).push(n);
      n.x = c * COLX;
      n.y = 0;
    });
    [...cols.keys()].filter((c) => c !== 0).sort((a, b) => Math.abs(a) - Math.abs(b)).forEach((c) => {
      const list = cols.get(c);
      list.forEach((n) => { const par = byKey.get(n.parent); n.py = par ? par.y : 0; });
      list.sort((a, b) => a.py - b.py || profName(a).localeCompare(profName(b)) || keyName(a.key).localeCompare(keyName(b.key)));
      const groups = new Map();
      list.forEach((n) => { if (!groups.has(n.parent)) groups.set(n.parent, []); groups.get(n.parent).push(n); });
      groups.forEach((g) => g.forEach((n, i) => { n.want = n.py + (i - (g.length - 1) / 2) * GAP; }));
      let prev = null;
      let drift = 0;
      list.forEach((n) => {
        n.y = prev ? Math.max(n.want, prev.y + Math.max(GAP, prev.r + n.r + 8)) : n.want;
        drift += n.y - n.want;
        prev = n;
      });
      const shift = drift / list.length;
      list.forEach((n) => { n.y -= shift; });
    });
  }

  function draw(graph) {
    if (sim) sim.stop();
    const whole = state.view === 'whole';
    const { nodes, links } = graph;
    curNodes = nodes;
    const byKey = new Map(nodes.map((n) => [n.key, n]));
    links.forEach((l) => { l.source = byKey.get(l.source); l.target = byKey.get(l.target); });

    if (whole) {
      nodes.forEach((n) => { n.x = (Math.random() - 0.5) * 800; n.y = (Math.random() - 0.5) * 800; });
      sim = d3.forceSimulation(nodes).stop()
        .force('link', d3.forceLink(links).distance(45).strength(0.4))
        .force('charge', d3.forceManyBody().strength(-70).distanceMax(500))
        .force('collide', d3.forceCollide((n) => n.r + 2))
        .force('x', d3.forceX(0).strength(0.03))
        .force('y', d3.forceY(0).strength(0.03));
      const ticks = nodes.length > 1500 ? 220 : 320;
      for (let i = 0; i < ticks; i++) sim.tick();
    } else {
      sim = null;
      layoutFocus(nodes, byKey);
    }

    // Links
    const link = gLinks.selectAll('path').data(links, (d) => d.source.key + '>' + d.target.key + '>' + d.recipe.id)
      .join('path')
      .attr('class', 'edge')
      .attr('stroke', (d) => profColor(d.recipe.p))
      .attr('stroke-width', whole ? 1 : (d) => Math.min(4, 1 + Math.log2(d.qty + 1)))
      .attr('marker-end', whole ? 'url(#arrow)' : null);

    // Quantity labels on focus links
    // Quantity sits on the line right where it meets the item it belongs to.
    links.forEach((l) => { l.child = l.target.depth > l.source.depth || l.source.center ? l.target : l.source; });
    const qty = gQty.selectAll('text').data(whole ? [] : links.filter((l) => l.qty > 1))
      .join('text').attr('class', 'qty').attr('text-anchor', 'middle').text((d) => '×' + d.qty);

    // Nodes
    const node = gNodes.selectAll('g.node').data(nodes, (d) => d.key)
      .join((enter) => {
        const g = enter.append('g');
        g.append('circle');
        g.append('text');
        g.append('text').attr('class', 'tog');
        return g;
      })
      .attr('class', (d) => 'node' + (d.center ? ' center' : '') + (d.prof ? '' : ' base'));
    node.select('circle').attr('r', (d) => d.r).attr('fill', (d) => (d.prof ? profColor(d.prof) : null));
    node.select('text.tog').attr('text-anchor', 'middle').attr('dy', 4)
      .text((d) => (whole || !d.kids ? '' : d.open ? '\u2212' : '+'));
    node.select('text:not(.tog)')
      .attr('class', (d) => 'q' + keyQ(d.key))
      .attr('text-anchor', (d) => (d.center ? 'middle' : d.side < 0 ? 'end' : 'start'))
      .attr('dx', (d) => (d.center ? 0 : d.side < 0 ? -(d.r + 5) : d.r + 5))
      .attr('dy', (d) => (d.center ? -(d.r + 8) : 4))
      .text((d) => (whole && !d.label ? '' : (keyKind(d.key) === 's' ? '✦ ' : '') + keyName(d.key)));
    node.each(function (d) { const t = this.querySelector('text:not(.tog)'); d.labelW = t.textContent ? t.getComputedTextLength() : 0; });

    function paint() {
      link.attr('d', edgePath);
      qty.attr('x', (d) => (d.child === d.target ? d.target.x - d.target.r - 14 : d.source.x + d.source.r + 14))
        .attr('y', (d) => d.child.y - 5);
      node.attr('transform', (d) => 'translate(' + d.x + ',' + d.y + ')');
    }
    paint();
    if (sim) sim.on('tick', paint);

    // Interaction
    const neighbors = new Map();
    links.forEach((l) => {
      push(neighbors, l.source.key, l.target.key);
      push(neighbors, l.target.key, l.source.key);
    });

    node.on('mouseenter', (e, d) => {
      const nb = new Set(neighbors.get(d.key) || []); nb.add(d.key);
      node.classed('dim', (n) => !nb.has(n.key));
      link.classed('dim', (l) => l.source.key !== d.key && l.target.key !== d.key);
      if (whole) node.select('text:not(.tog)').text((n) => (n.label || nb.has(n.key) ? keyName(n.key) : ''));
      showTip(e, d);
    }).on('mousemove', (e) => moveTip(e))
      .on('mouseleave', () => {
        node.classed('dim', false); link.classed('dim', false);
        if (whole) node.select('text:not(.tog)').text((n) => (n.label ? keyName(n.key) : ''));
        tip.hidden = true;
      })
      .on('click', (e, d) => {
        e.stopPropagation();
        tip.hidden = true;
        if (whole) select(d.key);
        else if (d.kids) toggle(d.key);
        else { state.panel = d.key; renderPanel(); }
      });

    if (whole) {
      node.call(d3.drag()
        .on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.2).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
        .on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));
    } else {
      node.call(d3.drag().on('drag', (e, d) => { d.x = e.x; d.y = e.y; paint(); }));
    }
  }

  function showTip(e, d) {
    const k = d.key;
    const makers = sourcesOf(k);
    const uses = usesOf(k);
    let html = '<div class="t q' + keyQ(k) + '">' + esc(keyName(k)) + '</div>';
    if (makers.length) {
      html += makers.slice(0, 3).map((r) => '<div class="d"><span style="color:' + profColor(r.p) + '">' +
        esc(PROFS[r.p] ? PROFS[r.p].n : r.p) + '</span> ' + r.s[0] + ' &middot; ' +
        r.r.map(([id, c]) => c + 'x ' + esc(itemName(id))).join(', ') + '</div>').join('');
    } else {
      html += '<div class="d">Not crafted (gathered, dropped or vendor)</div>';
    }
    if (keyKind(k) === 'i') html += '<div class="d">Used in ' + uses.length + ' recipe' + (uses.length === 1 ? '' : 's') + '</div>';
    tip.innerHTML = html;
    tip.hidden = false;
    moveTip(e);
  }

  function moveTip(e) {
    const box = $('#graphwrap').getBoundingClientRect();
    let x = e.clientX - box.left + 14;
    let y = e.clientY - box.top + 14;
    if (x + 300 > box.width) x -= 330;
    if (y + tip.offsetHeight > box.height) y -= tip.offsetHeight + 28;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  // ---------- Side panel ----------
  function itemLink(id, cls) {
    return '<span class="it q' + itemQ(id) + (cls ? ' ' + cls : '') + '" data-k="i' + id + '">' + esc(itemName(id)) + '</span>';
  }

  function skillHtml(s) {
    return '<span class="skill"><span class="o">' + s[0] + '</span> ' +
      (s[1] ? '<span class="g">' + s[1] + '</span> ' : '') + (s[2] ? '<span class="x">' + s[2] + '</span>' : '') + '</span>';
  }

  function recipeHtml(r, selKey) {
    const out = r.o
      ? itemLink(r.o[0], 'i' + r.o[0] === selKey ? 'sel' : '') + (r.o[1] > 1 ? ' <span class="none">x' + r.o[1] + '</span>' : '')
      : '<span class="it ench" data-k="s' + r.id + '">' + esc(r.n) + '</span>';
    const reag = r.r.map(([id, c]) => c + 'x ' + itemLink(id, 'i' + id === selKey ? 'sel' : '')).join(', ');
    return '<div class="rec"><div class="top"><div>' + out + '</div>' + skillHtml(r.s) + '</div><div class="reag">' + reag + '</div></div>';
  }

  function groupHtml(recs, selKey) {
    const shown = recs.filter(profOn);
    const hidden = recs.length - shown.length;
    if (!recs.length) return '<div class="none">None</div>';
    const byProf = {};
    shown.forEach((r) => { (byProf[r.p] = byProf[r.p] || []).push(r); });
    let html = Object.keys(byProf).sort((a, b) => PROFS[a].n.localeCompare(PROFS[b].n)).map((p) =>
      '<h3><span class="dot" style="background:' + profColor(p) + '"></span>' + esc(PROFS[p].n) +
      ' <span class="none">(' + byProf[p].length + ')</span></h3>' +
      byProf[p].sort((a, b) => a.s[0] - b.s[0] || a.n.localeCompare(b.n)).map((r) => recipeHtml(r, selKey)).join('')).join('');
    if (hidden) html += '<div class="none" style="margin-top:8px">' + hidden + ' more hidden by profession filters</div>';
    return html;
  }

  function renderPanel() {
    const p = $('#panel');
    if (state.view === 'whole') {
      const recs = RECIPES.filter(profOn);
      p.innerHTML = '<h1>Whole map</h1><div class="meta">' + recs.length + ' recipes for the enabled professions. ' +
        'Hover a node to see its connections, click it to focus on it.</div>' +
        '<h2>Recipes per profession</h2>' + PROF_IDS.filter((id) => state.profs.has(id)).map((id) =>
        '<h3><span class="dot" style="background:' + profColor(id) + '"></span>' + esc(PROFS[id].n) +
        ' <span class="none">(' + RECIPES.filter((r) => r.p === id).length + ')</span></h3>').join('');
      return;
    }
    const k = state.panel || state.sel;
    if (!k) { p.innerHTML = '<div class="none">Search for an item to begin.</div>'; return; }
    const uses = usesOf(k);
    const srcs = sourcesOf(k);
    let html = (k !== state.sel
      ? '<button class="btn center-btn" data-center="' + k + '">Center map on this item</button>' : '') +
      '<h1 class="q' + keyQ(k) + '">' + (keyKind(k) === 's' ? '✦ ' : '') + esc(keyName(k)) + '</h1>';
    if (keyKind(k) === 'i') {
      html += '<div class="meta">Used in ' + uses.length + ' recipe' + (uses.length === 1 ? '' : 's') +
        ' &middot; ' + (srcs.length ? 'crafted by ' + srcs.length : 'not crafted') + '</div>';
      html += '<h2>Used to craft</h2>' + groupHtml(uses, k);
      html += '<h2>Made by</h2>' + (srcs.length ? groupHtml(srcs, k) : '<div class="none">Not crafted: gathered, dropped or bought.</div>');
    } else {
      html += '<div class="meta">Enchant (creates no item)</div><h2>Recipe</h2>' + groupHtml(srcs, k);
    }
    p.innerHTML = html;
    p.scrollTop = 0;
  }

  $('#panel').addEventListener('click', (e) => {
    const c = e.target.closest('[data-center]');
    if (c) { select(c.dataset.center); return; }
    const t = e.target.closest('[data-k]');
    if (t) select(t.dataset.k);
  });

  // ---------- Chips, toggles, footer ----------
  function renderChips() {
    const counts = {};
    if (state.view === 'whole' || !state.sel) {
      RECIPES.forEach((r) => { counts[r.p] = (counts[r.p] || 0) + 1; });
    } else {
      const recs = [];
      if (state.mode !== 'source') recs.push(...usesOf(state.sel));
      if (state.mode !== 'uses') recs.push(...sourcesOf(state.sel));
      recs.forEach((r) => { counts[r.p] = (counts[r.p] || 0) + 1; });
    }
    $('#profs').innerHTML = PROF_IDS.map((id) =>
      '<span class="chip' + (state.profs.size === 0 || state.profs.has(id) ? '' : ' off') + '" data-p="' + id + '" title="' + esc(PROFS[id].n) + '">' +
      '<span class="dot" style="background:' + profColor(id) + '"></span>' + esc(PROFS[id].n) +
      ' <span class="n">' + (counts[id] || 0) + '</span></span>').join('');
  }

  function renderToggles() {
    document.querySelectorAll('#mode button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.mode));
    document.querySelectorAll('#depth button').forEach((b) => b.classList.toggle('on', +b.dataset.v === state.depth));
    $('#wholemap').classList.toggle('on', state.view === 'whole');
    $('#back').hidden = state.view === 'whole';
    $('#wholemap').hidden = state.view === 'whole' && !state.picked;
    $('#wholemap').textContent = state.view === 'whole' ? 'Back to item' : 'Whole map';
  }

  function renderFooter() {
    const m = D.meta || {};
    $('#foot').innerHTML = (m.sample ? '<span class="warn">SAMPLE DATA - run tools/build_data.py on your Forever client tables for the full set.</span> ' : '') +
      RECIPES.length + ' recipes &middot; ' + Object.keys(ITEMS).length + ' items' +
      (m.build ? ' &middot; client ' + esc(m.build) : '') + (m.generated ? ' &middot; built ' + esc(m.generated) : '') +
      ' &middot; press / to search';
  }

  // ---------- Render ----------
  function render(pushHistory, fromHash, keepView) {
    if (!fromHash) writeHash(pushHistory);
    renderToggles();
    renderChips();
    renderPanel();
    const empty = $('#empty');
    const whole = state.view === 'whole';
    if (whole) {
      empty.hidden = false;
      empty.textContent = 'Building map...';
      setTimeout(() => {
        const g = buildWhole();
        empty.hidden = g.nodes.length > 0;
        empty.textContent = 'No professions enabled.';
        draw(g);
        fit(false);
      }, 20);
      return;
    }
    const g = buildFocus();
    draw(g);
    const only = g.nodes.length <= 1;
    empty.hidden = !only && !g.capped;
    if (only && !state.expanded.has(state.sel)) {
      empty.textContent = 'Click ' + keyName(state.sel) + ' to open it again, or use \u2190 Back to map.';
    } else if (only) {
      const dir = state.mode === 'uses' ? 'is not used in any recipe' : state.mode === 'source' ? 'is not crafted' : 'has no recipes';
      empty.textContent = keyName(state.sel) + ' ' + dir + ' for the enabled professions.';
    } else if (g.capped) {
      empty.textContent = '';
      empty.hidden = true;
    }
    if (!keepView) fit(false);
  }

  readHash();
  if (!state.sel) state.sel = defaultSel();
  resetExpansion();
  renderFooter();
  render(false);
  window.addEventListener('resize', () => fit(false));
})();
