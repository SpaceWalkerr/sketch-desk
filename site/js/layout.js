// Layered auto-layout for a board: arrows flow left to right (LR) or top to bottom (TB).
// No DOM, so the bridge and the tests use it too.

export const NODE_W = 168;
export const NODE_H = 64;

export class Layout {
  static RANK_GAP = { LR: 250, TB: 150 };
  static ORDER_GAP = { LR: 110, TB: 210 };

  /**
   * Place every node of the board. Ranks follow the longest path from the sources,
   * cycles are broken by depth-first order, and nodes in a rank are ordered by the
   * mean position of their neighbours, so arrows cross less.
   *
   * :param board: The Board to place, changed in place.
   */
  static apply(board) {
    const ids = board.nodes.map((n) => n.id);
    if (!ids.length) {
      return;
    }
    const out = new Map(ids.map((id) => [id, []]));
    const inc = new Map(ids.map((id) => [id, []]));
    // Notes float beside what they annotate, so they take no part in ranking.
    const isNote = new Set(board.nodes.filter((n) => n.kind === "note").map((n) => n.id));
    const edges = board.edges.filter((e) => !isNote.has(e.from) && !isNote.has(e.to));
    const acyclic = Layout.breakCycles(ids.filter((id) => !isNote.has(id)), edges);
    for (const [from, to] of acyclic) {
      out.get(from).push(to);
      inc.get(to).push(from);
    }
    const rank = new Map();
    const visit = (id, stack = new Set()) => {
      if (rank.has(id)) {
        return rank.get(id);
      }
      stack.add(id);
      let r = 0;
      for (const parent of inc.get(id)) {
        if (!stack.has(parent)) {
          r = Math.max(r, visit(parent, stack) + 1);
        }
      }
      stack.delete(id);
      rank.set(id, r);
      return r;
    };
    for (const id of ids) {
      if (!isNote.has(id)) {
        visit(id);
      }
    }
    // Pull sources forward next to what they feed, so a lone client is not far away.
    for (const id of ids) {
      if (!isNote.has(id) && inc.get(id).length === 0 && out.get(id).length) {
        const next = Math.min(...out.get(id).map((child) => rank.get(child)));
        rank.set(id, Math.max(0, next - 1));
      }
    }
    const layers = [];
    for (const id of ids) {
      if (isNote.has(id)) {
        continue;
      }
      const r = rank.get(id);
      (layers[r] ||= []).push(id);
    }
    const position = new Map();
    const index = () => {
      for (const layer of layers) {
        (layer || []).forEach((id, i) => position.set(id, i));
      }
    };
    index();
    const mean = (list) => (list.length ? list.reduce((s, id) => s + position.get(id), 0) / list.length : null);
    for (let sweep = 0; sweep < 6; sweep += 1) {
      const down = sweep % 2 === 0;
      const order = down ? layers.keys() : [...layers.keys()].reverse();
      for (const r of order) {
        const layer = layers[r];
        if (!layer) {
          continue;
        }
        const score = new Map(layer.map((id) => {
          const m = mean(down ? inc.get(id) : out.get(id));
          return [id, m === null ? position.get(id) : m];
        }));
        layer.sort((a, b) => score.get(a) - score.get(b) || position.get(a) - position.get(b));
        // Keep each group's nodes next to each other, so group boxes do not overlap.
        const groupOf = (id) => board.node(id).group || "";
        const groupScore = new Map();
        for (const id of layer) {
          const g = groupOf(id);
          const members = layer.filter((other) => groupOf(other) === g);
          groupScore.set(id, g ? members.reduce((s, m) => s + score.get(m), 0) / members.length : score.get(id));
        }
        layer.sort((a, b) => groupScore.get(a) - groupScore.get(b) || groupOf(a).localeCompare(groupOf(b)) || score.get(a) - score.get(b));
        layer.forEach((id, i) => position.set(id, i));
      }
    }
    const dir = board.direction === "TB" ? "TB" : "LR";
    // Each group gets its own band across the flow, as wide as its biggest layer, so
    // group boxes never overlap. Ungrouped nodes share one band. Bands are ordered by
    // the mean position of their nodes, so arrows stay short.
    const groupOf = (id) => board.node(id).group || "";
    const bands = new Map();
    for (const layer of layers) {
      if (!layer) {
        continue;
      }
      const counts = new Map();
      for (const id of layer) {
        const g = groupOf(id);
        counts.set(g, (counts.get(g) || 0) + 1);
        const band = bands.get(g) || { size: 0, sum: 0, n: 0 };
        band.sum += position.get(id) / layer.length;
        band.n += 1;
        bands.set(g, band);
      }
      for (const [g, count] of counts) {
        bands.get(g).size = Math.max(bands.get(g).size, count);
      }
    }
    const order = [...bands.keys()].sort((a, b) => bands.get(a).sum / bands.get(a).n - bands.get(b).sum / bands.get(b).n);
    let start = 0;
    for (const g of order) {
      bands.get(g).start = start;
      // Room for the dashed group box between bands.
      start += bands.get(g).size + (order.length > 1 ? 0.45 : 0);
    }
    const widest = start;
    // The ranks each group's box spans. A layer of ungrouped nodes outside every span
    // is centred, so an entry chain such as user → app → gateway lines up with the middle.
    const spans = new Map();
    for (const [r, layer] of layers.entries()) {
      for (const id of layer || []) {
        const g = groupOf(id);
        if (g) {
          const span = spans.get(g) || [r, r];
          spans.set(g, [Math.min(span[0], r), Math.max(span[1], r)]);
        }
      }
    }
    const coveredRank = (r) => [...spans.values()].some(([a, b]) => r >= a && r <= b);
    for (const [r, layer] of layers.entries()) {
      if (!layer) {
        continue;
      }
      if (layer.every((id) => !groupOf(id)) && !coveredRank(r)) {
        const offset = (widest - (order.length > 1 ? 0.45 : 0) - layer.length) / 2;
        layer.forEach((id, i) => {
          const node = board.node(id);
          const along = r * Layout.RANK_GAP[dir];
          const across = Math.round((i + offset) * Layout.ORDER_GAP[dir]);
          node.x = dir === "LR" ? along : across;
          node.y = dir === "LR" ? across : along;
        });
        continue;
      }
      for (const g of order) {
        const members = layer.filter((id) => groupOf(id) === g);
        const band = bands.get(g);
        const offset = band.start + (band.size - members.length) / 2;
        members.forEach((id, i) => {
          const node = board.node(id);
          const along = r * Layout.RANK_GAP[dir];
          const across = Math.round((i + offset) * Layout.ORDER_GAP[dir]);
          node.x = dir === "LR" ? along : across;
          node.y = dir === "LR" ? across : along;
        });
      }
    }
    Layout.placeNotes(board, isNote, dir, widest);
  }

  /**
   * Notes go next to the node they point at, or in a row after the diagram.
   */
  static placeNotes(board, isNote, dir, widest) {
    // Notes sit in a band after the diagram (below it for LR, right of it for TB), lined
    // up with the node they point at, stacked when two share a spot.
    const placed = board.nodes.filter((n) => !isNote.has(n.id));
    const maxX = Math.max(0, ...placed.map((n) => n.x));
    const maxY = Math.max(0, ...placed.map((n) => n.y));
    const taken = [];
    let spare = 0;
    for (const note of board.nodes.filter((n) => isNote.has(n.id))) {
      const link = board.edges.find((e) => e.from === note.id || e.to === note.id);
      const target = link ? board.node(link.from === note.id ? link.to : link.from) : null;
      let x;
      let y;
      if (target && !isNote.has(target.id)) {
        x = dir === "LR" ? target.x : maxX + NODE_W + 90;
        y = dir === "LR" ? maxY + NODE_H + 70 : target.y;
      } else {
        x = dir === "LR" ? spare * (NODE_W + 30) : maxX + NODE_W + 90;
        y = dir === "LR" ? maxY + NODE_H + 70 : spare * (NODE_H + 30);
        spare += 1;
      }
      while (taken.some((t) => Math.abs(t.x - x) < NODE_W + 10 && Math.abs(t.y - y) < NODE_H + 10)) {
        if (dir === "LR") {
          y += NODE_H + 24;
        } else {
          x += NODE_W + 30;
        }
      }
      note.x = x;
      note.y = y;
      taken.push({ x, y });
    }
    void widest;
  }

  /**
   * Return the edges as [from, to] pairs with each back edge of a depth-first search
   * reversed, so the graph has no cycle.
   */
  static breakCycles(ids, edges) {
    const adj = new Map(ids.map((id) => [id, []]));
    for (const e of edges) {
      if (adj.has(e.from) && adj.has(e.to)) {
        adj.get(e.from).push(e.to);
      }
    }
    const state = new Map();
    const back = new Set();
    const dfs = (id) => {
      state.set(id, 1);
      for (const next of adj.get(id)) {
        if (state.get(next) === 1) {
          back.add(`${id}\u0000${next}`);
        } else if (!state.has(next)) {
          dfs(next);
        }
      }
      state.set(id, 2);
    };
    for (const id of ids) {
      if (!state.has(id)) {
        dfs(id);
      }
    }
    const pairs = [];
    for (const e of edges) {
      if (!adj.has(e.from) || !adj.has(e.to)) {
        continue;
      }
      pairs.push(back.has(`${e.from}\u0000${e.to}`) ? [e.to, e.from] : [e.from, e.to]);
    }
    return pairs;
  }
}
