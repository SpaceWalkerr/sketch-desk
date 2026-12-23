// Design checks: fixed rules that read a board and report common system design problems.
// They need no AI model. The page's "Quick check" button pins them, and the Design
// Reviewer agent reads them (website_run_design_checks) as facts to build its review on.
// No DOM, so the Node tests import it too.
import { LIMITS } from "./board.js";

const REPLICATED = /replica|standby|cluster|shard|multi-?az|failover/i;
const ORDER = { risk: 0, suggestion: 1, strength: 2 };

export class DesignChecks {
  static MAX = 8;

  /**
   * Check a board against every rule.
   *
   * :param board: The Board. It is not changed.
   * :return: Up to MAX findings, risks first: [{rule, severity, node?, text}]. Each one,
   *   without its rule, is a valid review note.
   */
  static run(board) {
    const nodes = board.nodes.filter((n) => n.kind !== "note");
    const of = (...kinds) => nodes.filter((n) => kinds.includes(n.kind));
    const into = (id) => board.edges.filter((e) => e.to === id).map((e) => ({ edge: e, node: board.node(e.from) }));
    const outOf = (id) => board.edges.filter((e) => e.from === id).map((e) => ({ edge: e, node: board.node(e.to) }));
    const found = [];
    const add = (rule, severity, node, text) => found.push({ rule, severity, ...(node ? { node: node.id } : {}), text: DesignChecks.clip(text) });

    const databases = of("database");
    const queues = of("queue");
    const caches = of("cache");
    const gateways = of("gateway");
    const people = new Set(["user", "client"]);

    for (const db of databases) {
      const direct = into(db.id).find((x) => people.has(x.node.kind));
      if (direct) {
        add("client-to-database", "risk", db, `${direct.node.label} reaches this database directly. Put a service in between, so access rules and credentials stay on the server.`);
      }
      const users = new Set(into(db.id).map((x) => x.node.id));
      const copied = REPLICATED.test(db.label)
        || [...into(db.id), ...outOf(db.id)].some((x) => x.node.kind === "database");
      if (users.size && !copied) {
        add("single-database", "risk", db, `Drawn as one database with no replica, so it is a single point of failure for ${users.size === 1 ? into(db.id)[0].node.label : `the ${users.size} components using it`}. Add a replica with failover.`);
      }
      const writers = into(db.id).filter((x) => x.node.kind === "service");
      if (writers.length >= 3) {
        add("shared-database", "suggestion", db, `${writers.length} services use this database, so a schema change can break all of them. Give each its own data, or put one service in front.`);
      }
    }
    for (const queue of queues) {
      if (!outOf(queue.id).length) {
        add("queue-no-consumer", "risk", queue, "Nothing reads from this queue, so messages would pile up. Add the worker or service that consumes them.");
      } else if (!into(queue.id).length) {
        add("queue-no-producer", "suggestion", queue, "Nothing publishes to this queue. Add an arrow from the component that does.");
      }
    }
    const exposed = of("service").filter((s) => into(s.id).some((x) => people.has(x.node.kind)));
    if (exposed.length && !gateways.length) {
      add("no-gateway", "suggestion", exposed[0], "Clients call this service directly. A load balancer or API gateway in front lets you run several instances and rate-limit traffic.");
    }
    const reader = databases.find((db) => into(db.id).some((x) => x.node.kind === "service"));
    if (reader && !caches.length) {
      add("no-cache", "suggestion", reader, "Every read reaches this database. If some data is read far more than it changes, a cache in front would take that load.");
    }
    for (const external of of("external")) {
      const caller = into(external.id).find((x) => x.edge.style !== "dashed" && x.node.kind !== "queue");
      if (caller) {
        add("sync-external", "suggestion", external, `${caller.node.label} waits on this outside service. Plan a timeout, retries and a fallback, or move the call behind a queue.`);
      }
    }
    if (nodes.length > 1) {
      const loose = nodes.filter((n) => !into(n.id).length && !outOf(n.id).length);
      if (loose.length) {
        add("not-connected", "suggestion", loose[0], `${loose.length === 1 ? "This node has" : `This and ${loose.length - 1} more have`} no arrows, so the data flow is unclear. Connect it or remove it.`);
      }
    }

    const buffered = queues.find((q) => into(q.id).length && outOf(q.id).length);
    if (buffered) {
      add("async-work", "strength", buffered, "Slow work goes through a queue, so a traffic spike or a slow consumer does not block the request.");
    }
    const fronted = gateways.find((g) => into(g.id).some((x) => people.has(x.node.kind)) && outOf(g.id).length);
    if (fronted) {
      add("has-gateway", "strength", fronted, "Clients enter through one front door, so you can add instances behind it without changing them.");
    }
    return DesignChecks.pick(found);
  }

  /**
   * Risks first, then suggestions, keeping room for one strength.
   */
  static pick(found) {
    const sorted = found.map((f, i) => ({ f, i })).sort((a, b) => ORDER[a.f.severity] - ORDER[b.f.severity] || a.i - b.i).map((x) => x.f);
    if (sorted.length <= DesignChecks.MAX) {
      return sorted;
    }
    const strength = sorted.find((f) => f.severity === "strength");
    const problems = sorted.filter((f) => f.severity !== "strength");
    return strength ? [...problems.slice(0, DesignChecks.MAX - 1), strength] : problems.slice(0, DesignChecks.MAX);
  }

  static clip(text) {
    return text.length <= LIMITS.noteText ? text : `${text.slice(0, LIMITS.noteText - 1)}…`;
  }
}
