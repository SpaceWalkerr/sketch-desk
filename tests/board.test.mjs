// Tests for the DOM-free parts of Sketch Desk: the board rules, layout, share links and
// the diagram service that partner sites call. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { Board, LIMITS } from "../site/js/board.js";
import { Share } from "../site/js/share.js";
import { DiagramService } from "../site/js/diagram-service.js";
import { NODE_W, NODE_H } from "../site/js/layout.js";
import { STARTERS } from "../site/js/starters.js";

const PAGE = "https://sketch.example/";

function sample() {
  const board = new Board();
  const result = board.applyChanges({
    title: "Shop",
    add_nodes: [
      { id: "user", label: "User", kind: "user" },
      { id: "api", label: "API", kind: "service", group: "Backend" },
      { id: "db", label: "Orders DB", kind: "database", group: "Backend" },
    ],
    add_edges: [{ from: "user", to: "api", label: "HTTPS" }, { from: "api", to: "db" }],
  });
  assert.equal(result.ok, true);
  return board;
}

function overlaps(board) {
  const hits = [];
  for (const [i, a] of board.nodes.entries()) {
    for (const b of board.nodes.slice(i + 1)) {
      if (Math.abs(a.x - b.x) < NODE_W && Math.abs(a.y - b.y) < NODE_H) {
        hits.push(`${a.id}/${b.id}`);
      }
    }
  }
  return hits;
}

test("a batch of changes adds nodes, arrows and groups, and lays them out", () => {
  const board = sample();
  assert.equal(board.title, "Shop");
  assert.deepEqual(board.nodes.map((n) => n.id), ["user", "api", "db"]);
  assert.deepEqual(board.groups(), [{ name: "Backend", nodes: ["api", "db"] }]);
  assert.ok(board.node("user").x < board.node("api").x && board.node("api").x < board.node("db").x);
  assert.deepEqual(overlaps(board), []);
});

test("a batch with one bad part changes nothing", () => {
  const board = sample();
  const before = JSON.stringify(board.toData());
  for (const bad of [
    { add_nodes: [{ id: "Cache", label: "x", kind: "cache" }] },
    { add_nodes: [{ id: "api", label: "dup", kind: "service" }] },
    { add_nodes: [{ id: "c", label: "ok", kind: "spaceship" }] },
    { add_nodes: [{ id: "c", label: " ", kind: "cache" }] },
    { add_nodes: [{ id: "c", label: "x".repeat(LIMITS.label + 1), kind: "cache" }] },
    { add_nodes: [{ id: "c", label: "Cache", kind: "cache" }], add_edges: [{ from: "c", to: "nowhere" }] },
    { add_edges: [{ from: "api", to: "api" }] },
    { add_edges: [{ from: "user", to: "api" }] },
    { remove_nodes: ["ghost"] },
    { remove_edges: [{ from: "db", to: "user" }] },
    { update_nodes: [{ id: "ghost", label: "x" }] },
    { title: "" },
  ]) {
    const result = board.applyChanges(bad);
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.match(result.reason, /^Nothing changed: /);
    assert.equal(JSON.stringify(board.toData()), before, JSON.stringify(bad));
  }
});

test("removing a node removes its arrows and notes", () => {
  const board = sample();
  assert.equal(board.setNotes([{ node: "db", severity: "risk", text: "One database, no replica." }]).ok, true);
  const result = board.applyChanges({ remove_nodes: ["db"] });
  assert.equal(result.ok, true);
  assert.equal(result.summary.removed_edges, 1);
  assert.equal(board.edges.length, 1);
  assert.equal(board.notes.length, 0);
});

test("updates change label, kind and group, and an empty group removes it", () => {
  const board = sample();
  assert.equal(board.applyChanges({ update_nodes: [{ id: "db", label: "Orders  Postgres ", kind: "database", group: "" }] }).ok, true);
  const db = board.node("db");
  assert.equal(db.label, "Orders Postgres");
  assert.equal(db.group, undefined);
});

test("limits: at most 60 nodes", () => {
  const board = new Board();
  const nodes = Array.from({ length: LIMITS.nodes + 1 }, (_, i) => ({ id: `n${i}`, label: `Node ${i}`, kind: "service" }));
  assert.equal(board.applyChanges({ add_nodes: nodes }).ok, false);
  assert.equal(board.applyChanges({ add_nodes: nodes.slice(0, LIMITS.nodes) }).ok, true);
  assert.deepEqual(overlaps(board), []);
});

test("review notes are checked", () => {
  const board = sample();
  assert.equal(board.setNotes([{ node: "ghost", severity: "risk", text: "x" }]).ok, false);
  assert.equal(board.setNotes([{ severity: "bad", text: "x" }]).ok, false);
  assert.equal(board.setNotes([{ severity: "risk", text: "" }]).ok, false);
  assert.equal(board.setNotes(Array.from({ length: LIMITS.notes + 1 }, () => ({ severity: "risk", text: "x" }))).ok, false);
  assert.equal(board.setNotes([{ severity: "strength", text: "Clear flow." }]).ok, true);
});

test("cycles and notes lay out without overlaps, in both directions", () => {
  for (const direction of ["LR", "TB"]) {
    const board = new Board();
    const result = board.applyChanges({
      direction,
      add_nodes: [
        { id: "a", label: "A", kind: "service" }, { id: "b", label: "B", kind: "service" },
        { id: "c", label: "C", kind: "database" }, { id: "n1", label: "Note one", kind: "note" },
        { id: "n2", label: "Note two", kind: "note" }, { id: "n3", label: "Loose note", kind: "note" },
      ],
      add_edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a" }, { from: "n1", to: "b" }, { from: "n2", to: "b" }],
    });
    assert.equal(result.ok, true);
    assert.deepEqual(overlaps(board), [], direction);
  }
});

function groupBoxesOverlap(board) {
  const boxes = board.groups().map((g) => {
    const ns = g.nodes.map((id) => board.node(id));
    return { name: g.name, x0: Math.min(...ns.map((n) => n.x)) - 22, y0: Math.min(...ns.map((n) => n.y)) - 34, x1: Math.max(...ns.map((n) => n.x + NODE_W)) + 22, y1: Math.max(...ns.map((n) => n.y + NODE_H)) + 22, ids: new Set(g.nodes) };
  });
  const hits = [];
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) {
        hits.push(`${a.name}/${b.name}`);
      }
    }
    for (const n of board.nodes) {
      if (!a.ids.has(n.id) && n.x < a.x1 && a.x0 < n.x + NODE_W && n.y < a.y1 && a.y0 < n.y + NODE_H) {
        hits.push(`${a.name} covers ${n.id}`);
      }
    }
  }
  return hits;
}

test("every starter example loads and lays out cleanly", () => {
  for (const starter of STARTERS) {
    const board = new Board();
    const result = board.applyChanges({ title: starter.title, direction: starter.direction, add_nodes: starter.nodes, add_edges: starter.edges });
    assert.equal(result.ok, true, starter.title);
    assert.deepEqual(overlaps(board), [], starter.title);
    assert.deepEqual(groupBoxesOverlap(board), [], starter.title);
  }
});

test("share links round-trip the whole diagram, positions included", async () => {
  const board = sample();
  board.moveNode("db", 999, 333);
  const link = await Share.link(board.toData(), PAGE + "#old");
  assert.equal(link.ok, true);
  assert.ok(link.url.startsWith(`${PAGE}#b=`));
  const data = await Share.read(new URL(link.url).hash);
  const made = Board.fromData(data);
  assert.equal(made.ok, true);
  assert.deepEqual(made.board.nodes, board.nodes);
  assert.deepEqual(made.board.edges, board.edges);
  assert.equal(made.board.title, "Shop");
  assert.equal(await Share.read("#b=not-base64!!"), null);
  assert.equal(await Share.read("#something"), null);
});

test("a tampered share link is checked like any change", async () => {
  const bad = { title: "x", direction: "LR", nodes: [{ id: "BAD", label: "x", kind: "service", x: 0, y: 0 }], edges: [] };
  assert.equal(Board.fromData(bad).ok, false);
});

test("render_diagram returns a link and Mermaid, and refuses bad input", async () => {
  const result = await DiagramService.render({
    title: "Chat app",
    nodes: [{ id: "app", label: "App", kind: "client" }, { id: "ws", label: "WebSocket server" }, { id: "redis", label: "Redis pub/sub", kind: "queue" }],
    edges: [{ from: "app", to: "ws", label: "WS" }, { from: "ws", to: "redis", style: "dashed" }],
  }, PAGE);
  assert.equal(result.ok, true);
  assert.deepEqual(result.counts, { nodes: 3, edges: 2 });
  assert.match(result.mermaid, /^flowchart LR/);
  assert.match(result.mermaid, /ws -\.-> redis/);
  const opened = Board.fromData(await Share.read(new URL(result.share_url).hash));
  assert.equal(opened.ok, true);
  assert.equal(opened.board.node("ws").kind, "service");
  const refused = await DiagramService.render({ title: "x", nodes: [{ id: "a", label: "A" }], edges: [{ from: "a", to: "b" }] }, PAGE);
  assert.equal(refused.ok, false);
});

test("render_diagram's schema uses only keywords the runtime accepts", () => {
  const allowed = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "format", "title", "description", "default"]);
  const walk = (schema, depth) => {
    assert.ok(depth <= 8, "schema deeper than 8");
    for (const [key, value] of Object.entries(schema)) {
      assert.ok(allowed.has(key) || key.startsWith("x-"), `keyword ${key}`);
      if (key === "additionalProperties") {
        assert.equal(value, false);
      }
    }
    for (const child of Object.values(schema.properties || {})) {
      walk(child, depth + 1);
    }
    if (schema.items) {
      walk(schema.items, depth + 1);
    }
  };
  walk(DiagramService.inputSchema(["service"]), 1);
});
