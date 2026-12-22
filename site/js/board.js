// The board model: nodes, edges, groups and review notes, with every rule the page, the
// assistant and partner sites share. It has no DOM, so the action bridge and the Node
// tests import it too.
import { Layout } from "./layout.js";

/**
 * The kinds of node a diagram can hold, with the words and colours the page shows.
 */
export const KINDS = {
  user: { label: "User", fill: "#fff7ed", stroke: "#c2410c" },
  client: { label: "Client app", fill: "#eff6ff", stroke: "#1d4ed8" },
  gateway: { label: "Gateway / LB", fill: "#f5f3ff", stroke: "#6d28d9" },
  service: { label: "Service", fill: "#ecfdf5", stroke: "#047857" },
  worker: { label: "Worker / job", fill: "#f0fdfa", stroke: "#0f766e" },
  database: { label: "Database", fill: "#fefce8", stroke: "#a16207" },
  cache: { label: "Cache", fill: "#fff1f2", stroke: "#be123c" },
  queue: { label: "Queue / stream", fill: "#fdf4ff", stroke: "#a21caf" },
  storage: { label: "Object storage", fill: "#f8fafc", stroke: "#475569" },
  external: { label: "External service", fill: "#f1f5f9", stroke: "#334155" },
  note: { label: "Note", fill: "#fffbeb", stroke: "#b45309" },
};

export const KIND_IDS = Object.keys(KINDS);

/**
 * The board's limits. The action schemas use the same numbers.
 */
export const LIMITS = {
  nodes: 60,
  edges: 120,
  id: 40,
  label: 60,
  group: 40,
  edgeLabel: 40,
  title: 80,
  notes: 12,
  noteText: 240,
};

export const SEVERITIES = ["risk", "suggestion", "strength"];

/**
 * One diagram. Every operation checks its whole input first and returns
 * {ok: false, reason, field} without changing anything when it refuses.
 */
export class Board {
  static ID_RE = /^[a-z][a-z0-9_-]*$/;

  constructor() {
    this.title = "Untitled diagram";
    this.direction = "LR";
    this.nodes = [];
    this.edges = [];
    this.notes = [];
  }

  /**
   * Make a board from plain data, such as a share link, checking it like any change.
   *
   * :param data: {title, direction, nodes, edges}.
   * :return: {ok: true, board} or a refusal.
   */
  static fromData(data) {
    const board = new Board();
    const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
    const result = board.applyChanges({
      title: typeof data?.title === "string" && data.title.trim() ? data.title : undefined,
      direction: data?.direction === "TB" ? "TB" : "LR",
      add_nodes: nodes.map((n) => ({ id: n.id, label: n.label, kind: n.kind, group: n.group || undefined })),
      add_edges: Array.isArray(data?.edges) ? data.edges : [],
      layout: !nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y)),
    });
    if (!result.ok) {
      return result;
    }
    if (nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))) {
      for (const node of board.nodes) {
        const source = nodes.find((n) => n.id === node.id);
        node.x = Math.round(source.x);
        node.y = Math.round(source.y);
      }
    }
    return { ok: true, board };
  }

  /**
   * A deep copy of the board as plain JSON data.
   */
  toData() {
    return {
      title: this.title,
      direction: this.direction,
      nodes: this.nodes.map((n) => ({ ...n })),
      edges: this.edges.map((e) => ({ ...e })),
      notes: this.notes.map((n) => ({ ...n })),
    };
  }

  /**
   * Restore a copy made by toData(), for undo and redo.
   */
  restore(data) {
    this.title = data.title;
    this.direction = data.direction;
    this.nodes = data.nodes.map((n) => ({ ...n }));
    this.edges = data.edges.map((e) => ({ ...e }));
    this.notes = data.notes.map((n) => ({ ...n }));
  }

  node(id) {
    return this.nodes.find((n) => n.id === id) || null;
  }

  edge(from, to) {
    return this.edges.find((e) => e.from === from && e.to === to) || null;
  }

  /**
   * The groups on the board, each with the ids of its nodes.
   */
  groups() {
    const groups = new Map();
    for (const node of this.nodes) {
      if (node.group) {
        if (!groups.has(node.group)) {
          groups.set(node.group, []);
        }
        groups.get(node.group).push(node.id);
      }
    }
    return [...groups].map(([name, nodes]) => ({ name, nodes }));
  }

  /**
   * Apply a batch of changes all at once, or none of them.
   *
   * Order: title and direction, removed edges, removed nodes (with their edges), updated
   * nodes, added nodes, added edges, then layout.
   *
   * :param changes: The validated arguments of website_apply_board_changes.
   * :return: {ok: true, summary} or {ok: false, reason, field}.
   */
  applyChanges(changes) {
    const draft = new Board();
    draft.restore(this.toData());
    const problems = [];
    const summary = { added_nodes: 0, updated_nodes: 0, removed_nodes: 0, added_edges: 0, removed_edges: 0 };
    const text = (value, max, label) => {
      if (typeof value !== "string" || !value.trim()) {
        problems.push(`${label} is empty`);
        return null;
      }
      const clean = value.trim().replace(/\s+/g, " ");
      if (clean.length > max) {
        problems.push(`${label} is longer than ${max} characters`);
        return null;
      }
      return clean;
    };

    if (changes.title !== undefined) {
      const title = text(changes.title, LIMITS.title, "The title");
      if (title) {
        draft.title = title;
      }
    }
    if (changes.direction !== undefined) {
      if (changes.direction !== "LR" && changes.direction !== "TB") {
        problems.push('direction must be "LR" or "TB"');
      } else {
        draft.direction = changes.direction;
      }
    }
    for (const ref of changes.remove_edges || []) {
      if (!draft.edge(ref.from, ref.to)) {
        problems.push(`there is no arrow from "${ref.from}" to "${ref.to}"`);
        continue;
      }
      draft.edges = draft.edges.filter((e) => !(e.from === ref.from && e.to === ref.to));
      summary.removed_edges += 1;
    }
    for (const id of changes.remove_nodes || []) {
      if (!draft.node(id)) {
        problems.push(`there is no node "${id}"`);
        continue;
      }
      const before = draft.edges.length;
      draft.nodes = draft.nodes.filter((n) => n.id !== id);
      draft.edges = draft.edges.filter((e) => e.from !== id && e.to !== id);
      draft.notes = draft.notes.filter((n) => n.node !== id);
      summary.removed_nodes += 1;
      summary.removed_edges += before - draft.edges.length;
    }
    for (const update of changes.update_nodes || []) {
      const node = draft.node(update.id);
      if (!node) {
        problems.push(`there is no node "${update.id}" to update`);
        continue;
      }
      if (update.label !== undefined) {
        const label = text(update.label, LIMITS.label, `The label of "${update.id}"`);
        if (label) {
          node.label = label;
        }
      }
      if (update.kind !== undefined) {
        if (!KIND_IDS.includes(update.kind)) {
          problems.push(`"${update.kind}" is not a node kind`);
        } else {
          node.kind = update.kind;
        }
      }
      if (update.group !== undefined) {
        if (update.group === "" || update.group === null) {
          delete node.group;
        } else {
          const group = text(update.group, LIMITS.group, `The group of "${update.id}"`);
          if (group) {
            node.group = group;
          }
        }
      }
      summary.updated_nodes += 1;
    }
    const added = [];
    for (const spec of changes.add_nodes || []) {
      const id = typeof spec.id === "string" ? spec.id.trim() : "";
      if (!id || id.length > LIMITS.id || !Board.ID_RE.test(id)) {
        problems.push(`node id "${spec.id}" must start with a lowercase letter and use only a-z, 0-9, _ or -, up to ${LIMITS.id} characters`);
        continue;
      }
      if (draft.node(id)) {
        problems.push(`a node "${id}" already exists; use update_nodes to change it`);
        continue;
      }
      const label = text(spec.label, LIMITS.label, `The label of "${id}"`);
      const kind = spec.kind === undefined ? "service" : spec.kind;
      if (!KIND_IDS.includes(kind)) {
        problems.push(`"${kind}" is not a node kind`);
        continue;
      }
      let group;
      if (spec.group !== undefined && spec.group !== "") {
        group = text(spec.group, LIMITS.group, `The group of "${id}"`);
        if (!group) {
          continue;
        }
      }
      if (!label) {
        continue;
      }
      const node = { id, label, kind, x: 0, y: 0 };
      if (group) {
        node.group = group;
      }
      draft.nodes.push(node);
      added.push(node);
      summary.added_nodes += 1;
    }
    for (const spec of changes.add_edges || []) {
      if (!draft.node(spec.from) || !draft.node(spec.to)) {
        const missing = draft.node(spec.from) ? spec.to : spec.from;
        problems.push(`an arrow names "${missing}", which is not a node`);
        continue;
      }
      if (spec.from === spec.to) {
        problems.push(`an arrow cannot go from "${spec.from}" to itself`);
        continue;
      }
      if (draft.edge(spec.from, spec.to)) {
        problems.push(`there is already an arrow from "${spec.from}" to "${spec.to}"`);
        continue;
      }
      const edge = { from: spec.from, to: spec.to, style: spec.style === "dashed" ? "dashed" : "solid" };
      if (spec.label !== undefined && spec.label !== "") {
        const label = text(spec.label, LIMITS.edgeLabel, `The label of the arrow ${spec.from} → ${spec.to}`);
        if (!label) {
          continue;
        }
        edge.label = label;
      }
      draft.edges.push(edge);
      summary.added_edges += 1;
    }
    if (draft.nodes.length > LIMITS.nodes) {
      problems.push(`a board holds at most ${LIMITS.nodes} nodes`);
    }
    if (draft.edges.length > LIMITS.edges) {
      problems.push(`a board holds at most ${LIMITS.edges} arrows`);
    }
    if (problems.length) {
      const shown = problems.slice(0, 6).join("; ");
      return { ok: false, reason: `Nothing changed: ${shown}${problems.length > 6 ? `; and ${problems.length - 6} more` : ""}.` };
    }
    const layout = changes.layout === undefined ? added.length > 0 || changes.direction !== undefined : changes.layout;
    if (layout) {
      Layout.apply(draft);
    }
    this.restore(draft.toData());
    return { ok: true, summary };
  }

  /**
   * Replace the review notes.
   *
   * :param notes: [{node?, severity, text}].
   * :return: {ok: true} or a refusal.
   */
  setNotes(notes) {
    const problems = [];
    const clean = [];
    if (notes.length > LIMITS.notes) {
      problems.push(`at most ${LIMITS.notes} notes`);
    }
    for (const note of notes) {
      if (note.node !== undefined && note.node !== "" && !this.node(note.node)) {
        problems.push(`there is no node "${note.node}"`);
        continue;
      }
      if (!SEVERITIES.includes(note.severity)) {
        problems.push(`severity must be one of ${SEVERITIES.join(", ")}`);
        continue;
      }
      const text = typeof note.text === "string" ? note.text.trim().replace(/\s+/g, " ") : "";
      if (!text || text.length > LIMITS.noteText) {
        problems.push(`each note needs text of 1 to ${LIMITS.noteText} characters`);
        continue;
      }
      const item = { severity: note.severity, text };
      if (note.node) {
        item.node = note.node;
      }
      clean.push(item);
    }
    if (problems.length) {
      return { ok: false, reason: `No notes were added: ${problems.slice(0, 6).join("; ")}.` };
    }
    this.notes = clean;
    return { ok: true };
  }

  /**
   * Move one node, as the visitor's drag does.
   */
  moveNode(id, x, y) {
    const node = this.node(id);
    if (!node || !Number.isFinite(x) || !Number.isFinite(y)) {
      return { ok: false, reason: `There is no node "${id}".` };
    }
    node.x = Math.round(x);
    node.y = Math.round(y);
    return { ok: true };
  }

  /**
   * Plain facts about the board for the model: no positions, which it does not need.
   */
  describe() {
    const incoming = new Map(this.nodes.map((n) => [n.id, 0]));
    const outgoing = new Map(this.nodes.map((n) => [n.id, 0]));
    for (const edge of this.edges) {
      outgoing.set(edge.from, outgoing.get(edge.from) + 1);
      incoming.set(edge.to, incoming.get(edge.to) + 1);
    }
    return {
      title: this.title,
      direction: this.direction,
      nodes: this.nodes.map((n) => ({
        id: n.id,
        label: n.label,
        kind: n.kind,
        ...(n.group ? { group: n.group } : {}),
        arrows_in: incoming.get(n.id),
        arrows_out: outgoing.get(n.id),
      })),
      edges: this.edges.map((e) => ({ from: e.from, to: e.to, ...(e.label ? { label: e.label } : {}), style: e.style })),
      groups: this.groups(),
      review_notes: this.notes.map((n) => ({ ...n })),
      counts: { nodes: this.nodes.length, edges: this.edges.length },
    };
  }

  /**
   * The diagram as Mermaid text, for people who want to paste it into docs.
   */
  toMermaid() {
    const quote = (s) => `"${s.replace(/"/g, "'")}"`;
    const shape = (n) => {
      const label = quote(n.label);
      switch (n.kind) {
        case "database": return `${n.id}[(${label})]`;
        case "queue": return `${n.id}[[${label}]]`;
        case "user": return `${n.id}((${label}))`;
        case "cache": return `${n.id}{{${label}}}`;
        case "note": return `${n.id}>${label}]`;
        default: return `${n.id}[${label}]`;
      }
    };
    const lines = [`flowchart ${this.direction}`];
    const grouped = new Set();
    for (const group of this.groups()) {
      lines.push(`  subgraph ${quote(group.name)}`);
      for (const id of group.nodes) {
        lines.push(`    ${shape(this.node(id))}`);
        grouped.add(id);
      }
      lines.push("  end");
    }
    for (const node of this.nodes) {
      if (!grouped.has(node.id)) {
        lines.push(`  ${shape(node)}`);
      }
    }
    for (const edge of this.edges) {
      const arrow = edge.style === "dashed" ? "-.->" : "-->";
      lines.push(edge.label ? `  ${edge.from} ${arrow}|${quote(edge.label)}| ${edge.to}` : `  ${edge.from} ${arrow} ${edge.to}`);
    }
    return lines.join("\n");
  }
}
