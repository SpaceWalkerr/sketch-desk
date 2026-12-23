// Tests for the fixed design rules and the reload draft. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Board, LIMITS } from "../site/js/board.js";
import { DesignChecks } from "../site/js/checks.js";
import { Draft } from "../site/js/draft.js";
import { STARTERS } from "../site/js/starters.js";

function board(nodes, edges) {
  const b = new Board();
  const result = b.applyChanges({
    add_nodes: nodes.map(([id, kind, label = id]) => ({ id, kind, label })),
    add_edges: edges.map(([from, to, style]) => ({ from, to, style })),
  });
  assert.equal(result.ok, true, result.reason);
  return b;
}
const rules = (b) => DesignChecks.run(b).map((f) => f.rule);

test("a client that reaches a database directly is a risk on that database", () => {
  const found = DesignChecks.run(board([["app", "client"], ["db", "database"]], [["app", "db"]]));
  const hit = found.find((f) => f.rule === "client-to-database");
  assert.equal(hit.severity, "risk");
  assert.equal(hit.node, "db");
});

test("a single database is a risk until it has a replica", () => {
  const one = board([["api", "service"], ["db", "database"]], [["api", "db"]]);
  assert.ok(rules(one).includes("single-database"));
  const two = board([["api", "service"], ["db", "database"], ["db2", "database"]], [["api", "db"], ["db", "db2"]]);
  assert.ok(!rules(two).includes("single-database"));
  const named = board([["api", "service"], ["db", "database", "Postgres cluster"]], [["api", "db"]]);
  assert.ok(!rules(named).includes("single-database"));
});

test("queues need a reader, and a working queue is a strength", () => {
  assert.ok(rules(board([["api", "service"], ["q", "queue"]], [["api", "q"]])).includes("queue-no-consumer"));
  const good = rules(board([["api", "service"], ["q", "queue"], ["w", "worker"]], [["api", "q"], ["q", "w"]]));
  assert.ok(good.includes("async-work") && !good.includes("queue-no-consumer"));
});

test("a dashed call to an outside service is not reported as blocking", () => {
  const nodes = [["api", "service"], ["pay", "external"]];
  assert.ok(rules(board(nodes, [["api", "pay"]])).includes("sync-external"));
  assert.ok(!rules(board(nodes, [["api", "pay", "dashed"]])).includes("sync-external"));
});

test("findings are valid review notes, risks first, and the board is not changed", () => {
  for (const starter of STARTERS) {
    const b = new Board();
    b.applyChanges({ title: starter.title, add_nodes: starter.nodes, add_edges: starter.edges });
    const before = JSON.stringify(b.toData());
    const found = DesignChecks.run(b);
    assert.equal(JSON.stringify(b.toData()), before);
    assert.ok(found.length > 0 && found.length <= DesignChecks.MAX);
    const order = found.map((f) => ["risk", "suggestion", "strength"].indexOf(f.severity));
    assert.deepEqual(order, [...order].sort());
    assert.equal(b.setNotes(found.map(({ rule, ...note }) => note)).ok, true);
  }
});

test("a big board with long labels stays inside the note limits and keeps a strength", () => {
  const long = (s) => s.padEnd(LIMITS.label, "x");
  const nodes = [["app", "client", long("app")], ["q", "queue"], ["w", "worker"]];
  const edges = [["app", "q"], ["q", "w"]];
  for (let i = 0; i < 12; i += 1) {
    nodes.push([`db${i}`, "database", long(`db${i}`)]);
    edges.push(["app", `db${i}`]);
  }
  const b = board(nodes, edges);
  const found = DesignChecks.run(b);
  assert.equal(found.length, DesignChecks.MAX);
  assert.equal(found.at(-1).severity, "strength");
  assert.equal(b.setNotes(found.map(({ rule, ...note }) => note)).ok, true);
});

test("only the reviewer gets the checks tool, and the manifest offers it", async () => {
  const network = JSON.parse(await readFile(new URL("../site/sketch_desk.network.json", import.meta.url)));
  const holders = network.tools.filter((a) => a.tools?.includes("website_run_design_checks")).map((a) => a.name);
  assert.deepEqual(holders, ["design_reviewer"]);
  const manifest = JSON.parse(await readFile(new URL("../site/agent-manifest.json", import.meta.url)));
  assert.ok(manifest.actions.agentTools.includes("run_design_checks"));
});

test("the draft brings back the board with its notes, and a bad or empty draft is ignored", () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) };
  const b = board([["api", "service"], ["db", "database"]], [["api", "db"]]);
  b.moveNode("db", 777, 55);
  b.setNotes([{ node: "db", severity: "risk", text: "One database." }]);
  Draft.save(b, storage);
  assert.deepEqual(Draft.load(storage).toData(), b.toData());
  Draft.save(new Board(), storage);
  assert.equal(Draft.load(storage), null);
  storage.setItem(Draft.KEY, "{broken");
  assert.equal(Draft.load(storage), null);
});
